import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, FlaskConical, Loader2, Square, Stethoscope, UserRound } from 'lucide-react'
import type { Consultation, CuraDB, Patient, Speaker, SpeechLang } from '@/types'
import { actions } from '@/services/store'
import { appendTranscript, generateNotes } from '@/services/consultations'
import { deliverDemoReport } from '@/services/reports'
import { queueEntryFor, scheduleNextCall } from '@/services/queue'
import { openingQuestions } from '@/services/visitBriefing'
import { COMMAND_EXAMPLES } from '@/services/voiceCommands'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { useAudioLevel } from '@/hooks/useAudioLevel'
import { useHotkeys } from '@/hooks/useHotkeys'
import { SAMPLE_CONSULTATION, SPEAKING_PROMPTS } from '@/data/sampleConsultation'
import { PatientContextPanel } from '@/components/consultation/PatientContextPanel'
import { LiveInsights } from '@/components/consultation/LiveInsights'
import { MicButton } from '@/components/consultation/MicButton'
import { OpeningQuestions } from '@/components/consultation/OpeningQuestions'
import { ReportViewer } from '@/components/consultation/ReportViewer'
import { ReportArrivalBanner } from '@/components/consultation/ReportArrivalBanner'
import type { CapturePhase } from '@/components/consultation/StatusPill'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/utils/cn'
import { ConsultHeader, DiscardDialog, TranscriptLine } from './shared'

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

const HOLD_MS = 400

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
  const lang = LANGS.find((l) => l.key === langKey)!
  const speakerRef = useRef(speaker)
  speakerRef.current = speaker
  const scrollRef = useRef<HTMLDivElement>(null)

  const indexOf = useMemo(() => new Map(transcript.map((s, i) => [s.id, i + 1])), [transcript])
  const questions = useMemo(() => openingQuestions(patient, db), [patient, db])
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

  const onFinal = useCallback((text: string) => {
    appendTranscript(c.id, { speaker: speakerRef.current, text, lang: lang.sr })
  }, [c.id, lang.sr])
  const speech = useSpeechRecognition({ lang: lang.sr, onFinal })
  const audio = useAudioLevel(phase === 'listening')
  const level = phase === 'listening' ? Math.max(0, ...audio.levels) : 0
  const busy = phase === 'processing' || phase === 'generating'

  /* ---------- reports & voice commands ---------- */

  const showReport = useCallback(
    (voice: boolean, target?: string) => {
      const pool = reports.length ? reports : db.labReports.filter((r) => r.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date))
      const pick = (target && pool.find((r) => r.title.toLowerCase().includes(target))) || pool.find((r) => !r.seen) || pool[0]
      if (!pick) {
        toast({ tone: 'info', title: 'No report to open', body: 'Nothing has been delivered for this patient yet.' })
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

  // Demo playback: one sample line at a time, clearly labelled as text
  const demoDone = transcript.filter((s) => s.demo).length
  useEffect(() => {
    if (phase !== 'demo') return
    if (demoDone >= SAMPLE_CONSULTATION.length) {
      setPhase('paused')
      toast({ tone: 'info', title: 'Demo transcript complete', body: 'End the consultation (Ctrl/⌘ + Enter) to generate clinical notes.' })
      return
    }
    const prev = SAMPLE_CONSULTATION[demoDone - 1]
    const delay = demoDone === 0 ? 500 : prev?.trigger ? 2600 : /report kholo/i.test(prev?.text ?? '') ? 4200 : 1700
    const id = setTimeout(() => {
      const line = SAMPLE_CONSULTATION[demoDone]!
      appendTranscript(c.id, { speaker: line.speaker, text: line.text, lang: 'en-IN', demo: true })
      if (line.trigger === 'nurse-report') setTimeout(() => deliverDemoReport(c.id), 1300)
    }, delay)
    return () => clearTimeout(id)
  }, [phase, demoDone, c.id, toast])

  useEffect(() => {
    const box = scrollRef.current
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }, [transcript.length, speech.interim])

  /* ---------- controls ---------- */

  const startListening = () => {
    speech.clearError()
    if (!speech.supported) {
      toast({ tone: 'warn', title: 'Speech recognition unavailable', body: 'Use the demo transcript, or open Cura in Chrome or Edge.' })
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
      toast({ tone: 'warn', title: 'Nothing captured yet', body: 'Speak, or play the demo transcript, before ending.' })
      return
    }
    speech.stop()
    setOpenReport(undefined)
    scheduleNextCall(c.id)
    setPhase('processing')
    setTimeout(() => {
      setPhase('generating')
      GEN_STEPS.forEach((_, i) => setTimeout(() => setGenStep(i + 1), (i + 1) * 380))
      setTimeout(() => {
        try {
          generateNotes(c.id)
        } catch {
          toast({ tone: 'warn', title: 'Could not generate notes', body: 'Please try again.' })
          setPhase('paused')
        }
      }, GEN_STEPS.length * 380 + 350)
    }, 800)
  }

  // Space: tap toggles, hold = push-to-talk. Ctrl/⌘+Enter ends. D / P set the speaker.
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
  ])

  const micLabel = {
    ready: 'Tap to start listening',
    listening: 'Listening. Speak naturally',
    paused: 'Paused. Tap to resume',
    demo: 'Playing the sample consultation as text',
    processing: 'Finalising transcript',
    generating: 'Generating clinical notes',
    review: '',
    completed: '',
  }[phase]

  return (
    <div>
      <ConsultHeader patient={patient} phase={phase} step={0} elapsed={elapsed} onDiscard={() => setDiscardOpen(true)} token={c.queueToken} />

      <div className="grid items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        <PatientContextPanel patient={patient} db={db} className="order-2 xl:order-1" />

        {/* Live consultation */}
        <section className="order-1 overflow-hidden rounded-xl border border-line bg-surface shadow-soft xl:order-2" aria-label="Live consultation">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted">Language</span>
              <div className="flex rounded-md border border-line bg-surface p-0.5" role="radiogroup" aria-label="Recognition language">
                {LANGS.map((l) => (
                  <button
                    key={l.key}
                    role="radio"
                    aria-checked={langKey === l.key}
                    title={l.hint}
                    disabled={busy}
                    onClick={() => setLangKey(l.key)}
                    className={cn('rounded-[5px] px-2.5 py-1 text-[12.5px] transition-colors', langKey === l.key ? 'bg-brand-50 font-medium text-brand-900' : 'text-ink-2 hover:bg-paper')}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted">Speaking</span>
              <div className="flex rounded-md border border-line bg-surface p-0.5" role="radiogroup" aria-label="Current speaker">
                {(['Doctor', 'Patient'] as Speaker[]).map((s) => (
                  <button
                    key={s}
                    role="radio"
                    aria-checked={speaker === s}
                    onClick={() => setSpeaker(s)}
                    className={cn('inline-flex items-center gap-1 rounded-[5px] px-2.5 py-1 text-[12.5px] transition-colors', speaker === s ? 'bg-brand-50 font-medium text-brand-900' : 'text-ink-2 hover:bg-paper')}
                  >
                    {s === 'Doctor' ? <Stethoscope className="size-3" /> : <UserRound className="size-3" />}
                    {s}
                    <span className="kbd ml-0.5 !h-4 !min-w-4 !px-1 !text-[9.5px]">{s[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ReportArrivalBanner report={unseen} onOpen={() => showReport(false)} />

          {/* Microphone stage */}
          <div className="relative flex flex-col items-center px-6 pb-6 pt-4">
            <AnimatePresence mode="wait">
              {busy ? (
                <motion.div key="busy" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full max-w-sm flex-col items-center py-6">
                  <span className="relative mb-6 inline-flex size-[88px] items-center justify-center rounded-full bg-brand-50">
                    <span className="absolute inset-0 animate-spin rounded-full border-2 border-brand-100 border-t-brand-600 [animation-duration:1.4s]" />
                    <Loader2 className="size-6 animate-spin text-brand-600" />
                  </span>
                  <ol className="w-full space-y-2">
                    {(phase === 'processing' ? ['Finalising transcript'] : GEN_STEPS).map((s, i) => {
                      const done = phase === 'generating' && i < genStep
                      const active = phase === 'processing' || i === genStep
                      return (
                        <li key={s} className={cn('flex items-center gap-2.5 text-[13.5px] transition-colors', done ? 'text-ink' : active ? 'text-ink-2' : 'text-faint')}>
                          {done ? <Check className="size-4 text-brand-600" /> : active ? <Loader2 className="size-4 animate-spin text-brand-500" /> : <span className="size-4 rounded-full border border-line" />}
                          {s}
                        </li>
                      )
                    })}
                  </ol>
                </motion.div>
              ) : (
                <motion.div key="mic" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                  <MicButton state={phase === 'listening' ? 'listening' : phase === 'demo' ? 'demo' : phase === 'paused' ? 'paused' : 'ready'} level={level} supported={speech.supported} onToggle={toggleMic} />
                  <p className="-mt-2 text-[14.5px] font-medium text-ink" aria-live="polite">
                    {micLabel}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {phase === 'demo' ? 'No audio is being recorded.' : phase === 'listening' ? `${lang.hint} · Speaker: ${speaker}` : speech.supported ? 'Say “Cura, report kholo” to open a report hands-free' : 'Speech recognition is not available in this browser'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted" data-testid="hotkey-hints">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="kbd">Space</span> start / pause
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      hold <span className="kbd">Space</span> to talk
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="kbd">Ctrl/⌘</span>
                      <span className="kbd">Enter</span> end
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {!busy && (
              <button
                onClick={end}
                disabled={!transcript.length}
                className="mt-5 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Square className="size-3.5 fill-current" /> End consultation
              </button>
            )}

            {speech.error && !busy && (
              <div className="mt-4 w-full max-w-lg rounded-lg border border-alert-line bg-alert-bg px-4 py-3 text-[13px] text-alert" role="alert">
                {speech.error}
              </div>
            )}
          </div>

          {!busy && (
            <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t border-dashed px-4 py-3', !speech.supported ? 'border-warn-line bg-warn-bg' : 'border-line bg-paper/60')}>
              <div className="flex items-start gap-2 text-[12.5px] text-ink-2">
                <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
                <span>
                  {speech.supported ? 'No microphone handy? ' : 'This browser has no speech recognition. '}
                  <span className="font-medium">Demo mode</span> types out a sample Hinglish consultation, including a nurse bringing in a report. It is labelled as demo text and is never presented as a recording.
                </span>
              </div>
              <Button size="sm" variant="secondary" onClick={playDemo} disabled={phase === 'demo' || demoDone >= SAMPLE_CONSULTATION.length}>
                <FlaskConical /> {demoDone > 0 && demoDone < SAMPLE_CONSULTATION.length ? 'Continue demo transcript' : demoDone >= SAMPLE_CONSULTATION.length ? 'Demo transcript played' : 'Play demo transcript'}
              </Button>
            </div>
          )}

          {/* Transcript */}
          <div className="border-t border-line">
            <div className="flex items-center justify-between px-5 pb-1 pt-4">
              <h2 className="text-[13.5px] font-semibold">Live transcript</h2>
              <span className="text-[12px] text-muted">
                {transcript.length} line{transcript.length === 1 ? '' : 's'} · small talk is left out automatically
              </span>
            </div>
            <div ref={scrollRef} className="max-h-[460px] overflow-y-auto px-5 pb-4 scrollbar-thin">
              {transcript.length === 0 && !speech.interim ? (
                <div className="py-6">
                  <p className="text-[13px] text-muted">Nothing captured yet. Try saying:</p>
                  <ul className="mt-2 space-y-1.5">
                    {SPEAKING_PROMPTS.map((p) => (
                      <li key={p} className="border-l-2 border-line pl-3 text-[13.5px] italic text-ink-2">
                        “{p}”
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-[12px] text-muted">Voice commands: {COMMAND_EXAMPLES.map((x) => `“${x}”`).join(' · ')}</p>
                </div>
              ) : (
                <ul className="divide-y divide-line" data-testid="transcript">
                  {transcript.map((s, i) => (
                    <TranscriptLine key={s.id} seg={s} index={i + 1} consultationId={c.id} editable={!busy} byIndex={(id) => indexOf.get(id)} />
                  ))}
                  {speech.interim && phase === 'listening' && (
                    <li className="flex gap-3 py-2.5">
                      <div className="w-[68px] shrink-0 pt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">{speaker}</div>
                      <p className="text-[14.5px] italic leading-relaxed text-muted">
                        {speech.interim}
                        <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-muted align-middle" />
                      </p>
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>
        </section>

        <div className="order-3 space-y-5">
          <OpeningQuestions questions={questions} storageKey={`cura.asked.${c.id}`} onSource={(ref) => window.open(`/app/patients/${patient.id}?focus=${encodeURIComponent(ref)}`, '_blank', 'noopener')} />
          <aside className="rounded-xl border border-line bg-surface" aria-label="Clinical information">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[13.5px] font-semibold">Clinical information</h2>
              <span className="text-[11.5px] text-muted">Detected so far</span>
            </div>
            <div className="px-4 pb-2">
              <LiveInsights transcript={transcript} patient={patient} db={db} />
            </div>
            <div className="border-t border-line px-4 py-3 text-[11.5px] leading-relaxed text-muted">
              Speech is converted to text by your browser’s speech engine. Clinical structuring runs locally in Cura’s rule-based demo engine. No AI service or API key is used.
            </div>
          </aside>
        </div>
      </div>
      <ReportViewer report={viewing} db={db} viaVoice={openReport?.voice} onClose={() => setOpenReport(undefined)} />
      <DiscardDialog open={discardOpen} onClose={() => setDiscardOpen(false)} c={c} patient={patient} />
    </div>
  )
}
