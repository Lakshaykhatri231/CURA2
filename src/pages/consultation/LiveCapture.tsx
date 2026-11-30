import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  History,
  Loader2,
  MessageCircleQuestion,
  MessagesSquare,
  Play,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Stethoscope,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import type { Consultation, CuraDB, Patient, Speaker, SpeechLang } from '@/types'
import { actions } from '@/services/store'
import { appendTranscript, generateNotes } from '@/services/consultations'
import { deliverDemoReport } from '@/services/reports'
import { queueEntryFor, scheduleNextCall } from '@/services/queue'
import { openingQuestions, screeningQuestions } from '@/services/visitBriefing'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { useSarvamDictation } from '@/hooks/useSarvamDictation'
import { useAI } from '@/services/ai'
import { useAudioLevel } from '@/hooks/useAudioLevel'
import { useSampleAudio } from '@/hooks/useSampleAudio'
import { useHotkeys } from '@/hooks/useHotkeys'
import { SAMPLE_CONSULTATION } from '@/data/sampleConsultation'
import { PatientContextPanel } from '@/components/consultation/PatientContextPanel'
import { LiveInsights } from '@/components/consultation/LiveInsights'
import { MicButton } from '@/components/consultation/MicButton'
import { AskFirst } from '@/components/consultation/AskFirst'
import { Popover } from '@/components/ui/popover'
import { Sheet } from '@/components/ui/sheet'
import { ReportViewer } from '@/components/consultation/ReportViewer'
import { ReportArrivalBanner } from '@/components/consultation/ReportArrivalBanner'
import type { CapturePhase } from '@/components/consultation/StatusPill'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { formatDuration } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { DiscardDialog, MarkLegend, TranscriptLine } from './shared'

type LangKey = 'en' | 'hinglish' | 'hi'
const LANGS: { key: LangKey; label: string; sr: SpeechLang; hint: string }[] = [
  { key: 'en', label: 'English', sr: 'en-IN', hint: 'English (India)' },
  { key: 'hinglish', label: 'Hinglish', sr: 'en-IN', hint: 'Recognised through English (India)' },
  { key: 'hi', label: 'हिन्दी', sr: 'hi-IN', hint: 'Hindi (India), Devanagari output' },
]

const GEN_STEPS = [
  'Reading the transcript',
  'Leaving out small talk and voice commands',
  'Identifying symptoms, vitals and medications',
  'Matching against patient records and today’s reports',
  'Linking every fact to its source',
  'Flagging missing information',
]
const GEMINI_STEPS = [
  'Reading the transcript',
  'Leaving out small talk and voice commands',
  'Matching against patient records and today’s reports',
  'Drafting the note with Gemini',
  'Checking every line Gemini cites against the transcript',
  'Flagging anything unconfirmed',
]
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const HOLD_MS = 400

type Panel = 'history' | 'ask' | 'insights'

const wide = () => window.matchMedia('(min-width: 1024px)').matches
const onWide = (cb: () => void) => {
  const m = window.matchMedia('(min-width: 1024px)')
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

export function LiveCapture({ c, patient, db }: { c: Consultation; patient: Patient; db: CuraDB }) {
  const toast = useToast()
  const transcript = useMemo(() => c.transcript ?? [], [c.transcript])
  const [phase, setPhase] = useState<CapturePhase>(transcript.length ? 'paused' : 'ready')
  const [langKey, setLangKey] = useState<LangKey>('hinglish')
  const [speaker, setSpeaker] = useState<Speaker>('Doctor')
  const [elapsed, setElapsed] = useState(0)
  const [genStep, setGenStep] = useState(0)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [openReport, setOpenReport] = useState<{ id: string; voice: boolean }>()
  const [panel, setPanel] = useState<Panel>()
  const isWide = useSyncExternalStore(onWide, wide)
  const lang = LANGS.find((l) => l.key === langKey)!
  const speakerRef = useRef(speaker)
  speakerRef.current = speaker
  const scrollRef = useRef<HTMLDivElement>(null)

  const indexOf = useMemo(() => new Map(transcript.map((s, i) => [s.id, i + 1])), [transcript])
  const questions = useMemo(() => openingQuestions(patient, db), [patient, db])
  const screens = useMemo(() => screeningQuestions(patient, db), [patient, db])
  const reports = useMemo(() => db.labReports.filter((r) => r.consultationId === c.id).sort((a, b) => b.date.localeCompare(a.date)), [db.labReports, c.id])
  const unseen = reports.find((r) => !r.seen)
  const viewing = openReport && db.labReports.find((r) => r.id === openReport.id)

  // Called patient walks in: mark the queue entry
  useEffect(() => {
    const entry = queueEntryFor(db, patient.id)
    if (entry && (entry.status === 'waiting' || entry.status === 'called')) {
      actions.patchQueueEntry(entry.token, { status: 'in-consultation', consultationId: c.id })
      if (c.queueToken === undefined) actions.patchConsultation(c.id, { queueToken: entry.token })
    }
  }, [])

  const ai = useAI()
  const onFinal = useCallback((text: string, who?: Speaker) => {
    appendTranscript(c.id, { speaker: who ?? speakerRef.current, text, lang: lang.sr })
  }, [c.id, lang.sr])
  const browserSpeech = useSpeechRecognition({ lang: lang.sr, onFinal })
  // Sarvam when the server has a key; the speaker is captured when each utterance ends
  const sarvamSpeech = useSarvamDictation<Speaker>({ lang: lang.sr, onFinal, context: () => speakerRef.current })
  const speech = ai.sarvam ? sarvamSpeech : browserSpeech
  const steps = ai.gemini ? GEMINI_STEPS : GEN_STEPS
  // With Sarvam the dictation hook already holds the mic and reports its level
  const audio = useAudioLevel(phase === 'listening' && !ai.sarvam)
  const level = phase === 'listening' ? (ai.sarvam ? sarvamSpeech.level : Math.max(0, ...audio.levels)) : 0
  const busy = phase === 'processing' || phase === 'generating'
  // The voiced sample (npm run sample:audio); without it the sample is typed out
  const { timing, levels: sampleLevels, play: playSample, pause: pauseSample, time: sampleTime, paused: samplePaused } = useSampleAudio()
  const [sampleInterim, setSampleInterim] = useState('')

  /* ---------- reports & voice commands ---------- */

  const showReport = useCallback(
    (voice: boolean, target?: string) => {
      const pool = reports.length ? reports : db.labReports.filter((r) => r.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date))
      const pick = (target && pool.find((r) => r.title.toLowerCase().includes(target))) || pool.find((r) => !r.seen) || pool[0]
      if (!pick) {
        toast({ tone: 'info', title: 'No report yet' })
        return
      }
      if (!pick.seen) actions.markReportSeen(pick.id)
      setOpenReport({ id: pick.id, voice })
    },
    [reports, db.labReports, patient.id, toast],
  )

  // Act on each new voice command exactly once (mic or demo text alike)
  const handled = useRef(new Set(transcript.filter((s) => s.kind === 'command').map((s) => s.id)))
  useEffect(() => {
    for (const s of transcript) {
      if (s.kind !== 'command' || handled.current.has(s.id)) continue
      handled.current.add(s.id)
      if (s.command === 'open-report') showReport(true)
      if (s.command === 'close-report') setOpenReport(undefined)
    }
  }, [transcript, showReport])

  /* ---------- timers ---------- */

  useEffect(() => {
    if (phase !== 'listening' && phase !== 'demo') return
    const id = setInterval(() => setElapsed((e) => e + 250), 250)
    return () => clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (speech.error && phase === 'listening') setPhase(transcript.length ? 'paused' : 'ready')
  }, [speech.error, phase, transcript.length])

  // Sample playback: one sample line at a time. With the voiced sample, each line is
  // shown word by word while it is spoken and lands in the transcript when it ends.
  const demoDone = transcript.filter((s) => s.demo).length
  useEffect(() => {
    if (phase !== 'demo') return
    if (demoDone >= SAMPLE_CONSULTATION.length) {
      setSampleInterim('')
      setPhase('paused')
      toast({ tone: 'info', title: 'Conversation ended' })
      return
    }
    const line = SAMPLE_CONSULTATION[demoDone]!
    const land = () => {
      setSampleInterim('')
      appendTranscript(c.id, { speaker: line.speaker, text: line.text, lang: 'en-IN', demo: true })
      if (line.trigger === 'nurse-report') setTimeout(() => deliverDemoReport(c.id), 1300)
    }

    if (timing) {
      const at = timing.lines[demoDone]!
      const from = demoDone ? timing.lines[demoDone - 1]!.end : 0
      const t0 = sampleTime()
      if (samplePaused()) playSample(t0 < from - 0.05 || t0 > at.end ? from : undefined)
      const words = line.text.split(' ')
      const id = setInterval(() => {
        const t = sampleTime()
        if (t >= at.end) {
          clearInterval(id)
          land()
        } else if (t >= at.start) {
          const n = Math.max(1, Math.ceil((words.length * (t - at.start)) / (at.end - at.start)))
          setSampleInterim(words.slice(0, n).join(' '))
        } else setSampleInterim('')
      }, 60)
      return () => clearInterval(id)
    }

    const prev = SAMPLE_CONSULTATION[demoDone - 1]
    const delay = demoDone === 0 ? 500 : prev?.trigger ? 2600 : /report kholo/i.test(prev?.text ?? '') ? 4200 : 1700
    const id = setTimeout(land, delay)
    return () => clearTimeout(id)
  }, [phase, demoDone, c.id, toast, timing, sampleTime, samplePaused, playSample])

  // Leaving the sample (pause, end, another screen) stops its audio
  useEffect(() => {
    if (phase !== 'demo') {
      pauseSample()
      setSampleInterim('')
    }
  }, [phase, pauseSample])

  useEffect(() => {
    const box = scrollRef.current
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }, [transcript.length, speech.interim, phase])

  /* ---------- controls ---------- */

  const startListening = () => {
    speech.clearError()
    if (!speech.supported) {
      toast({ tone: 'warn', title: 'Speech recognition unavailable', body: 'Use Chrome or Edge.' })
      return
    }
    speech.start()
    setPhase('listening')
  }
  const pause = () => {
    speech.stop()
    setPhase('paused')
  }
  const toggleMic = () => {
    if (busy) return
    if (phase === 'listening' || phase === 'demo') pause()
    else startListening()
  }
  const playDemo = () => {
    speech.stop()
    setPhase('demo')
  }

  const end = () => {
    if (busy) return
    if (!transcript.length) {
      toast({ tone: 'warn', title: 'Nothing captured yet' })
      return
    }
    speech.stop()
    setOpenReport(undefined)
    setPanel(undefined)
    scheduleNextCall(c.id)
    setPhase('processing')
    void (async () => {
      // Sarvam: wait for the last utterance to come back before writing notes
      await Promise.all([ai.sarvam ? sarvamSpeech.flush() : null, sleep(800)])
      setPhase('generating')
      setGenStep(0)
      // With Gemini the last step stays active until the draft is back
      const shown = ai.gemini ? steps.length - 1 : steps.length
      steps.slice(0, shown).forEach((_, i) => setTimeout(() => setGenStep(i + 1), (i + 1) * 380))
      try {
        const [note] = await Promise.all([generateNotes(c.id, { gemini: ai.gemini }), sleep(steps.length * 380 + 350)])
        if (note.fallbackReason) toast({ tone: 'warn', title: 'Gemini unavailable: local engine used', body: note.fallbackReason })
      } catch {
        toast({ tone: 'warn', title: 'Could not generate notes', body: 'Please try again.' })
        setPhase('paused')
      }
    })()
  }

  const togglePanel = (p: Panel) => setPanel((r) => (r === p ? undefined : p))

  // Space: tap toggles, hold = push-to-talk. Ctrl/⌘+Enter ends. D / P set the speaker. H A I open the panels.
  const space = useRef<{ t: number; wasOn: boolean } | null>(null)
  useHotkeys([
    {
      combo: 'Space',
      down: () => {
        if (busy) return
        const on = phase === 'listening' || phase === 'demo'
        space.current = { t: Date.now(), wasOn: on }
        if (!on) startListening()
      },
      up: () => {
        const s = space.current
        space.current = null
        if (!s) return
        if (s.wasOn || Date.now() - s.t > HOLD_MS) pause()
      },
    },
    { combo: 'Mod+Enter', down: end, inFields: true },
    { combo: 'KeyD', down: () => setSpeaker('Doctor') },
    { combo: 'KeyP', down: () => setSpeaker('Patient') },
    { combo: 'KeyH', down: () => !busy && togglePanel('history') },
    { combo: 'KeyA', down: () => !busy && togglePanel('ask') },
    { combo: 'KeyI', down: () => !busy && togglePanel('insights') },
  ])

  const micLabel = {
    ready: 'Ready',
    listening: 'Listening',
    paused: 'Paused',
    demo: 'Playing conversation',
    processing: 'Finalising transcript',
    generating: 'Generating clinical notes',
    review: '',
    completed: '',
  }[phase]

  const listening = phase === 'listening'
  const sampleWho = phase === 'demo' && timing ? SAMPLE_CONSULTATION[demoDone]?.speaker : undefined
  const demoLeft = demoDone < SAMPLE_CONSULTATION.length
  const hasDemoLines = demoDone > 0
  // The transcript docks beside the mic from the moment the consultation starts
  const docked = phase !== 'ready' || transcript.length > 0
  const askTotal = screens.length + questions.length

  const PANELS: Record<Panel, { title: string; icon: ReactNode }> = {
    history: { title: 'History & medication', icon: <History className="size-4" /> },
    ask: { title: 'Ask first', icon: <MessageCircleQuestion className="size-4" /> },
    insights: { title: 'Picked up', icon: <Sparkles className="size-4" /> },
  }
  const panelBody = (p: Panel) =>
    p === 'history' ? (
      <PatientContextPanel patient={patient} db={db} className="rounded-none border-0 bg-transparent" />
    ) : p === 'ask' ? (
      <AskFirst bare screens={screens} followUps={questions} storageKey={`cura.asked.${c.id}`} onSource={(ref) => window.open(`/app/patients/${patient.id}?focus=${encodeURIComponent(ref)}`, '_blank', 'noopener')} />
    ) : (
      <div className="px-5 py-2">
        <LiveInsights transcript={transcript} patient={patient} db={db} consultationId={c.id} />
      </div>
    )

  return (
    <>
      {createPortal(
        <div className="live-stage fixed inset-0 z-[35] flex flex-col overflow-hidden" data-live={listening} data-testid="live-stage">
          {/* ---------- Top bar ---------- */}
          <header className="relative z-30 flex h-[68px] shrink-0 items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                to={`/app/patients/${patient.id}`}
                className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface/70 text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
                aria-label={`Leave the consultation, back to ${patient.name}`}
              >
                <ArrowLeft className="size-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-[15px] font-semibold tracking-[-0.01em]">{patient.name}</h1>
                  {c.queueToken !== undefined && <span className="tabular rounded-md bg-ink px-1.5 py-px font-mono text-[11px] font-semibold text-paper">{c.queueToken}</span>}
                </div>
                <div className="truncate text-[12px] text-muted">
                  {patient.age} y · {patient.gender}
                </div>
              </div>
              {patient.allergies.length > 0 && (
                <span className="hidden items-center gap-1.5 rounded-full bg-alert-bg px-2.5 py-1 text-[12px] font-medium text-alert md:inline-flex" data-testid="allergy-chip">
                  <ShieldAlert className="size-3.5" aria-hidden="true" /> Allergic to {patient.allergies.join(', ')}
                </span>
              )}
            </div>

            <StatusClock phase={phase} elapsed={elapsed} ended={hasDemoLines && !demoLeft && phase === 'paused'} />

            <div className="flex shrink-0 items-center gap-1.5">
              <Popover
                label="Consultation options"
                align="end"
                trigger={({ open, toggle, id }) => (
                  <button
                    onClick={toggle}
                    aria-expanded={open}
                    aria-controls={id}
                    aria-label="Consultation options"
                    className={cn('grid size-9 place-items-center rounded-full border transition-colors', open ? 'border-line-strong bg-surface text-ink' : 'border-line bg-surface/70 text-ink-2 hover:border-line-strong hover:text-ink')}
                  >
                    <SlidersHorizontal className="size-4" />
                  </button>
                )}
              >
                {(close) => (
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.1em] text-muted">Language</div>
                      <div className="grid gap-1" role="radiogroup" aria-label="Recognition language">
                        {LANGS.map((l) => (
                          <button
                            key={l.key}
                            role="radio"
                            aria-checked={langKey === l.key}
                            disabled={busy}
                            onClick={() => setLangKey(l.key)}
                            className={cn('flex items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors', langKey === l.key ? 'bg-brand-50 text-brand-900' : 'hover:bg-paper')}
                          >
                            <span>
                              <span className="font-medium">{l.label}</span>
                              <span className="block text-[11.5px] text-muted">{l.hint}</span>
                            </span>
                            {langKey === l.key && <Check className="size-4 text-brand-700" />}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg border border-line bg-paper p-3">
                      <div className="text-[13px] font-medium text-ink-2">Conversation</div>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="mt-2 w-full"
                        disabled={phase === 'demo' || !demoLeft || busy}
                        onClick={() => {
                          playDemo()
                          close()
                        }}
                      >
                        <Play /> {!demoLeft ? 'Conversation ended' : hasDemoLines ? 'Continue conversation' : 'Play conversation'}
                      </Button>
                    </div>
                    <ul className="space-y-1.5 text-[12px] text-muted" data-testid="hotkey-hints">
                      <Hint label="Start or pause" keys={['Space']} />
                      <Hint label="Push to talk (hold)" keys={['Space']} />
                      <Hint label="Doctor / patient" keys={['D', 'P']} />
                      <Hint label="History · Ask · Picked up" keys={['H', 'A', 'I']} />
                      <Hint label="End consultation" keys={['Ctrl/⌘', 'Enter']} />
                    </ul>
                    <button
                      onClick={() => {
                        close()
                        setDiscardOpen(true)
                      }}
                      className="flex w-full items-center gap-2 border-t border-line pt-3 text-[12.5px] text-muted hover:text-alert"
                    >
                      <Trash2 className="size-3.5" /> Discard this consultation
                    </button>
                  </div>
                )}
              </Popover>
            </div>
          </header>

          {/* Nurse hands over a report: a floating card under the bar */}
          {unseen && (
            <div className="absolute left-1/2 top-[76px] z-20 w-[min(640px,calc(100%-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-info/20 shadow-lift">
              <ReportArrivalBanner report={unseen} onOpen={() => showReport(false)} />
            </div>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* ---------- History, Ask first, Picked up: docked on the left, the mic makes room ---------- */}
            <AnimatePresence initial={false}>
              {isWide && panel && !busy && (
                <motion.aside
                  key="left-dock"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 'min(400px, 30vw)', opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="relative z-10 h-full shrink-0 overflow-hidden"
                  data-testid={`sheet-${panel}`}
                >
                  <div className="flex h-full w-[min(400px,30vw)] flex-col p-3 pr-0">
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-line/80 bg-surface/95 shadow-[0_24px_60px_-28px_rgb(15_42_33/0.4)] backdrop-blur-xl">
                      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
                        <div className="flex items-center gap-2 text-[14px] font-semibold [&_svg]:size-4 [&_svg]:text-brand-700">
                          {PANELS[panel].icon} {PANELS[panel].title}
                        </div>
                        <button onClick={() => setPanel(undefined)} aria-label="Close" className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink">
                          <X className="size-4" />
                        </button>
                      </div>
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div key={panel} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                          {panelBody(panel)}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>

            {/* ---------- The microphone ---------- */}
            <main
              className="relative flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-24"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPanel(undefined)
              }}
            >
              <AnimatePresence mode="wait">
                {busy ? (
                  <motion.div key="busy" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full max-w-sm flex-col items-center">
                    <span className="relative mb-8 inline-flex size-[132px] items-center justify-center rounded-full bg-surface shadow-soft">
                      <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600 [animation-duration:1.4s]" />
                      <Sparkles className="size-8 text-brand-600" />
                    </span>
                    <ol className="w-full space-y-2.5">
                      {(phase === 'processing' ? [ai.sarvam && sarvamSpeech.pending ? 'Waiting for Sarvam to finish the last line' : 'Finalising transcript'] : steps).map((s, i) => {
                        const done = phase === 'generating' && i < genStep
                        const active = phase === 'processing' || i === genStep
                        return (
                          <li key={s} className={cn('flex items-center gap-2.5 text-[14px] transition-colors', done ? 'text-ink' : active ? 'text-ink-2' : 'text-faint')}>
                            {done ? <Check className="size-4 text-brand-600" /> : active ? <Loader2 className="size-4 animate-spin text-brand-500" /> : <span className="size-4 rounded-full border border-line" />}
                            {s}
                          </li>
                        )
                      })}
                    </ol>
                  </motion.div>
                ) : (
                  <motion.div key="mic" layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="flex w-full flex-col items-center">
                    <div className={cn('transition-transform duration-500', docked && !isWide && 'scale-[0.62] -my-24', isWide && panel && 'scale-[0.82]')}>
                      <MicButton size="xl" levels={phase === 'demo' ? (timing ? sampleLevels : undefined) : ai.sarvam ? sarvamSpeech.levels : audio.levels} state={listening ? 'listening' : phase === 'demo' ? 'demo' : phase === 'paused' ? 'paused' : 'ready'} level={level} supported={speech.supported} onToggle={toggleMic} />
                    </div>
                    <p className="sr-only" aria-live="polite">
                      {micLabel}
                    </p>

                    <div className={cn('flex flex-col items-center gap-3', isWide || !docked ? '-mt-16' : 'mt-1')}>
                      {phase !== 'demo' && <SpeakerToggle speaker={speaker} onChange={setSpeaker} />}
                      {phase !== 'demo' && (
                        <p className="text-[11.5px] text-muted" data-testid="stt-engine">
                          {[ai.sarvam ? 'Audio is sent to Sarvam AI' : !ai.status.sarvam && 'Sarvam key not set · browser speech', ai.gemini ? 'Notes by Gemini' : !ai.status.gemini && 'Gemini key not set · local notes'].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {!docked && demoLeft && (
                        <button onClick={playDemo} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3.5 py-1.5 text-[13px] font-medium text-ink-2 transition-colors hover:border-line-strong hover:text-ink">
                          <Play className="size-3.5" /> Play conversation
                        </button>
                      )}
                    </div>

                    {speech.error && (
                      <div className="mt-4 w-full max-w-lg rounded-xl border border-alert-line bg-alert-bg px-4 py-3 text-center text-[13px] text-alert" role="alert">
                        {speech.error}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ---------- Dock: the other panels open from here ---------- */}
              <AnimatePresence>
                {!busy && (
                  <motion.nav
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 24 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
                    aria-label="Consultation panels"
                    className="absolute inset-x-0 bottom-5 z-20 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-0.5 rounded-full border border-line/80 bg-surface/90 p-1.5 shadow-[0_20px_50px_-20px_rgb(15_42_33/0.35)] backdrop-blur-xl sm:gap-1"
                  >
                    <LayoutGroup id="dock">
                      <DockButton icon={<History />} label="History" hotkey="H" active={panel === 'history'} onClick={() => togglePanel('history')} testId="dock-history" />
                      <DockButton icon={<MessageCircleQuestion />} label="Ask first" hotkey="A" count={askTotal || undefined} active={panel === 'ask'} onClick={() => togglePanel('ask')} testId="dock-ask" />
                      <DockButton icon={<Sparkles />} label="Picked up" hotkey="I" active={panel === 'insights'} onClick={() => togglePanel('insights')} testId="dock-insights" />
                    </LayoutGroup>
                    <span className="mx-1 h-6 w-px shrink-0 bg-line" aria-hidden="true" />
                    <button
                      onClick={end}
                      disabled={!transcript.length}
                      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink px-4 text-[13.5px] font-medium text-paper transition-[background-color,transform,opacity] hover:bg-brand-900 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
                      title="End consultation (Ctrl/⌘ + Enter)"
                    >
                      <Square className="size-3 fill-current" /> <span className="sm:hidden">End</span>
                      <span className="hidden sm:inline">End consultation</span>
                    </button>
                  </motion.nav>
                )}
              </AnimatePresence>
            </main>

            {/* ---------- The conversation, docked beside the mic once the consultation starts ---------- */}
            <AnimatePresence initial={false}>
              {docked && (
                <motion.aside
                  key={isWide ? 'transcript-side' : 'transcript-below'}
                  initial={isWide ? { width: 0, height: '100%', opacity: 0 } : { height: 0, width: '100%', opacity: 0 }}
                  animate={isWide ? { width: 'min(480px, 38vw)', height: '100%', opacity: 1 } : { height: '48%', width: '100%', opacity: 1 }}
                  exit={isWide ? { width: 0, opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="relative z-10 shrink-0 overflow-hidden"
                  aria-label="Transcript"
                  data-testid="transcript-panel"
                >
                  <div className="flex h-full flex-col p-3 pt-0 lg:w-[min(480px,38vw)] lg:pl-0 lg:pt-3">
                    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-line/80 bg-surface/95 shadow-[0_24px_60px_-28px_rgb(15_42_33/0.4)] backdrop-blur-xl">
                      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
                        <div className="flex items-center gap-2 text-[14px] font-semibold">
                          <MessagesSquare className="size-4 text-brand-700" /> Transcript
                          {transcript.length > 0 && <span className="tabular rounded-full bg-ink/[0.07] px-1.5 text-[11px] font-semibold text-ink-2">{transcript.length}</span>}
                          {(listening || phase === 'demo') && (
                            <span className="relative ml-0.5 flex size-2">
                              <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/60" />
                              <span className="relative size-2 rounded-full bg-brand-500" />
                            </span>
                          )}
                        </div>
                        <Popover
                          label="Colour key"
                          align="end"
                          trigger={({ open, toggle, id }) => (
                            <button onClick={toggle} aria-expanded={open} aria-controls={id} aria-label="Colour key" className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] text-muted hover:bg-sunken hover:text-ink">
                              <span className="flex -space-x-1" aria-hidden="true">
                                <span className="size-2.5 rounded-full bg-[#f3c995] ring-2 ring-surface" />
                                <span className="size-2.5 rounded-full bg-[#bcd3e8] ring-2 ring-surface" />
                                <span className="size-2.5 rounded-full bg-brand-200 ring-2 ring-surface" />
                              </span>
                              Key
                            </button>
                          )}
                        >
                          <MarkLegend />
                        </Popover>
                      </div>
                      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4 scrollbar-thin" data-testid="sheet-transcript">
                        <ul className="space-y-3.5" data-testid="transcript">
                          {transcript.map((s, i) => (
                            <TranscriptLine key={s.id} seg={s} index={i + 1} consultationId={c.id} editable={!busy} byIndex={(id) => indexOf.get(id)} />
                          ))}
                          {(phase === 'demo' || listening) && (
                            <motion.li initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn('flex items-end gap-2.5', (phase === 'demo' ? (sampleWho ?? 'Doctor') : speaker) === 'Doctor' ? 'flex-row' : 'flex-row-reverse')} data-testid="live-caption">
                              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sunken text-[11px] font-semibold text-muted">{phase === 'demo' ? (sampleWho ? (sampleWho === 'Doctor' ? 'Dr' : 'Pt') : '…') : speaker === 'Doctor' ? 'Dr' : 'Pt'}</span>
                              <p className="max-w-[82%] rounded-2xl bg-sunken px-4 py-2.5 text-[15px] italic leading-relaxed text-muted">
                                {phase === 'demo' ? sampleInterim : speech.interim && listening ? speech.interim : ''}
                                <span className="ml-1 inline-flex gap-0.5 align-middle" aria-hidden="true">
                                  {[0, 1, 2].map((d) => (
                                    <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted/60" style={{ animationDelay: `${d * 120}ms` }} />
                                  ))}
                                </span>
                              </p>
                            </motion.li>
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </div>
        </div>,
        document.body,
      )}

      {/* ---------- Phones: the same panels as overlays ---------- */}
      {(['history', 'ask', 'insights'] as Panel[]).map((p) => (
        <Sheet key={p} className="top-[76px] bottom-24" open={!isWide && panel === p && !busy} onClose={() => setPanel(undefined)} side="left" title={PANELS[p].title} icon={PANELS[p].icon} testId={`sheet-${p}`}>
          {panelBody(p)}
        </Sheet>
      ))}

      <ReportViewer report={viewing} db={db} viaVoice={openReport?.voice} onClose={() => setOpenReport(undefined)} />
      <DiscardDialog open={discardOpen} onClose={() => setDiscardOpen(false)} c={c} patient={patient} />
    </>
  )
}

/* ---------- small parts ---------- */

function StatusClock({ phase, elapsed, ended }: { phase: CapturePhase; elapsed: number; ended?: boolean }) {
  const label = ended ? 'Conversation ended' : { ready: 'Ready', listening: 'Recording', paused: 'Paused', demo: 'Playing conversation', processing: 'Finishing', generating: 'Writing notes', review: 'Review', completed: 'Done' }[phase]
  const live = phase === 'listening'
  return (
    <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2.5 rounded-full border border-line/80 bg-surface/70 py-1.5 pl-3 pr-3.5 backdrop-blur lg:flex" role="status" aria-live="polite">
      <span className="relative flex size-2.5">
        {live && <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/60" />}
        <span className={cn('relative size-2.5 rounded-full', live ? 'bg-brand-500 shadow-[0_0_8px_#5dffb4]' : phase === 'paused' ? 'bg-[#c99a4a]' : phase === 'demo' ? 'bg-brand-500' : 'bg-line-strong')} />
      </span>
      <span className="text-[12.5px] font-medium text-ink-2">{label}</span>
      <span className="tabular font-mono text-[12.5px] text-muted">{formatDuration(elapsed)}</span>
    </div>
  )
}

function SpeakerToggle({ speaker, onChange }: { speaker: Speaker; onChange: (s: Speaker) => void }) {
  return (
    <div className="mt-3 flex rounded-full border border-line/80 bg-surface/70 p-0.5 backdrop-blur" role="radiogroup" aria-label="Who is speaking">
      {(['Doctor', 'Patient'] as Speaker[]).map((s) => (
        <button
          key={s}
          role="radio"
          aria-checked={speaker === s}
          onClick={() => onChange(s)}
          className={cn('relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors', speaker === s ? 'text-ink' : 'text-muted hover:text-ink-2')}
        >
          {speaker === s && <motion.span layoutId="speaker-pill" className="absolute inset-0 rounded-full bg-surface shadow-hairline" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative inline-flex items-center gap-1.5">
            {s === 'Doctor' ? <Stethoscope className="size-3.5" /> : <UserRound className="size-3.5" />}
            {s}
          </span>
        </button>
      ))}
    </div>
  )
}

function DockButton({ icon, label, hotkey, count, live, active, onClick, testId }: { icon: ReactNode; label: string; hotkey: string; count?: number; live?: boolean; active: boolean; onClick: () => void; testId?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={`${label} (${hotkey})`}
      data-testid={testId}
      className={cn('relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-[13.5px] sm:px-3.5 font-medium transition-colors [&_svg]:size-4', active ? 'text-ink' : 'text-ink-2 hover:text-ink')}
    >
      {active && <motion.span layoutId={label === 'History' ? 'dock-active-left' : 'dock-active'} className="absolute inset-0 rounded-full bg-sunken" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
      <span className="relative inline-flex items-center gap-2">
        {icon}
        <span className="hidden sm:inline">{label}</span>
        {count !== undefined && (
          <span className="tabular relative inline-flex min-w-5 items-center justify-center rounded-full bg-ink/[0.07] px-1.5 text-[11px] font-semibold text-ink-2">
            {live && <span className="absolute -right-0.5 -top-0.5 size-2 animate-pulse rounded-full bg-brand-500 ring-2 ring-surface" />}
            {count}
          </span>
        )}
      </span>
    </button>
  )
}

function Hint({ label, keys }: { label: string; keys: string[] }) {
  return (
    <li className="flex items-center justify-between gap-3">
      {label}
      <span className="flex gap-1">
        {keys.map((k) => (
          <span key={k} className="kbd">
            {k}
          </span>
        ))}
      </span>
    </li>
  )
}
