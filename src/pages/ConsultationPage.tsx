import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  FlaskConical,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
  UserRound,
  Stethoscope,
} from 'lucide-react'
import type { Consultation, CuraDB, NoteSectionKey, Patient, Speaker, SpeechLang, TranscriptSegment } from '@/types'
import { actions, useDB } from '@/services/store'
import { appendTranscript, createPrescriptionDraft, generateNotes, removeTranscriptSegment, updateTranscriptSegment } from '@/services/consultations'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { useAudioLevel } from '@/hooks/useAudioLevel'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { SAMPLE_CONSULTATION, SPEAKING_PROMPTS } from '@/data/sampleConsultation'
import { PatientContextPanel } from '@/components/consultation/PatientContextPanel'
import { LiveInsights } from '@/components/consultation/LiveInsights'
import { NoteEditor, needsAttention } from '@/components/consultation/NoteEditor'
import { FlowStepper, StatusPill, type CapturePhase } from '@/components/consultation/StatusPill'
import { Waveform } from '@/components/Waveform'
import { EmptyState } from '@/components/EmptyState'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/toast'
import { formatDuration, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

type LangKey = 'en' | 'hinglish' | 'hi'
const LANGS: { key: LangKey; label: string; sr: SpeechLang; hint: string }[] = [
  { key: 'en', label: 'English', sr: 'en-IN', hint: 'English (India)' },
  { key: 'hinglish', label: 'Hinglish', sr: 'en-IN', hint: 'Recognised through English (India)' },
  { key: 'hi', label: 'हिन्दी', sr: 'hi-IN', hint: 'Hindi (India), Devanagari output' },
]

const GEN_STEPS = ['Reading the transcript', 'Identifying symptoms, vitals and medications', 'Matching against patient records', 'Structuring the clinical note', 'Flagging missing information']

/* ------------------------------------------------------------------ */

export function ConsultationPage() {
  const { consultationId = '' } = useParams()
  const db = useDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  useDocumentTitle(patient ? `Consultation · ${patient.name}` : 'Consultation')

  if (!c || !patient)
    return (
      <EmptyState
        icon={Stethoscope}
        title="Consultation not found"
        body="It may have been discarded, or the demo data was reset."
        action={
          <Link to="/app/consultations/new" className={buttonVariants({ size: 'sm' })}>
            Start a new consultation
          </Link>
        }
      />
    )
  if (c.status === 'rx-review') return <Navigate to={`/app/consultations/${c.id}/prescription`} replace />
  if (c.status === 'completed') return <Navigate to={c.prescriptionId ? `/app/prescriptions/${c.prescriptionId}` : `/app/patients/${patient.id}`} replace />
  if (c.status === 'notes-review' && c.note) return <NotesReview c={c} patient={patient} db={db} />
  return <LiveCapture c={c} patient={patient} db={db} />
}

/* ------------------------------------------------------------------ */

function ConsultHeader({ patient, phase, step, elapsed, onDiscard }: { patient: Patient; phase: CapturePhase; step: 0 | 1; elapsed?: number; onDiscard: () => void }) {
  return (
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Link to={`/app/patients/${patient.id}`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {patient.name.split(' ')[0]}’s profile
        </Link>
        <span className="h-4 w-px bg-line" aria-hidden="true" />
        <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{step === 0 ? 'Live consultation' : 'Clinical notes'}</h1>
        <StatusPill phase={phase} />
        {elapsed !== undefined && <span className="tabular font-mono text-[13px] text-muted">{formatDuration(elapsed)}</span>}
      </div>
      <div className="flex items-center gap-4">
        <FlowStepper current={step} />
        <Button variant="ghost" size="sm" onClick={onDiscard} className="text-muted">
          <Trash2 /> Discard
        </Button>
      </div>
    </header>
  )
}

function DiscardDialog({ open, onClose, c, patient }: { open: boolean; onClose: () => void; c: Consultation; patient: Patient }) {
  const navigate = useNavigate()
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Discard this consultation?"
      description="The transcript, notes and any prescription draft will be deleted. Nothing is added to the patient record."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep consultation
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              actions.discardConsultation(c.id)
              navigate(`/app/patients/${patient.id}`)
            }}
          >
            Discard
          </Button>
        </>
      }
    />
  )
}

/* ------------------------------------------------------------------ */

function TranscriptLine({ seg, consultationId, editable }: { seg: TranscriptSegment; consultationId: string; editable: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(seg.text)
  const save = () => {
    const t = draft.trim()
    if (t && t !== seg.text) updateTranscriptSegment(consultationId, seg.id, { text: t })
    if (!t) removeTranscriptSegment(consultationId, seg.id)
    setEditing(false)
  }
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="group flex gap-3 py-2.5">
      <div className="w-[68px] shrink-0 pt-0.5">
        <button
          disabled={!editable}
          onClick={() => updateTranscriptSegment(consultationId, seg.id, { speaker: seg.speaker === 'Doctor' ? 'Patient' : 'Doctor' })}
          className={cn('text-[10.5px] font-semibold uppercase tracking-[0.08em] disabled:cursor-default', seg.speaker === 'Doctor' ? 'text-brand-700' : 'text-[#8a5a12]', editable && 'hover:underline')}
          title={editable ? 'Switch speaker' : undefined}
        >
          {seg.speaker}
        </button>
        <div className="tabular text-[10.5px] text-faint">{formatTime(seg.at)}</div>
      </div>
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex items-start gap-2">
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  save()
                }
                if (e.key === 'Escape') {
                  setDraft(seg.text)
                  setEditing(false)
                }
              }}
              className="field min-h-[60px] text-[14px]"
            />
            <Button size="icon" variant="subtle" onClick={save} aria-label="Save line">
              <Check />
            </Button>
          </div>
        ) : (
          <p className="text-[14.5px] leading-relaxed text-ink">
            {seg.text}
            {seg.demo && (
              <Badge tone="draft" size="sm" className="ml-2 align-middle">
                Demo text
              </Badge>
            )}
          </p>
        )}
      </div>
      {editable && !editing && (
        <div className="flex shrink-0 items-start gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button onClick={() => setEditing(true)} className="rounded p-1 text-faint hover:bg-sunken hover:text-ink" aria-label="Correct this line">
            <Pencil className="size-3.5" />
          </button>
          <button onClick={() => removeTranscriptSegment(consultationId, seg.id)} className="rounded p-1 text-faint hover:bg-sunken hover:text-alert" aria-label="Delete this line">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      )}
    </motion.li>
  )
}

/* ------------------------------------------------------------------ */

function LiveCapture({ c, patient, db }: { c: Consultation; patient: Patient; db: CuraDB }) {
  const toast = useToast()
  const transcript = useMemo(() => c.transcript ?? [], [c.transcript])
  const [phase, setPhase] = useState<CapturePhase>(transcript.length ? 'paused' : 'ready')
  const [langKey, setLangKey] = useState<LangKey>('hinglish')
  const [speaker, setSpeaker] = useState<Speaker>('Doctor')
  const [elapsed, setElapsed] = useState(0)
  const [genStep, setGenStep] = useState(0)
  const [discardOpen, setDiscardOpen] = useState(false)
  const lang = LANGS.find((l) => l.key === langKey)!
  const speakerRef = useRef(speaker)
  speakerRef.current = speaker
  const listRef = useRef<HTMLUListElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const onFinal = useCallback(
    (text: string) => appendTranscript(c.id, { speaker: speakerRef.current, text, lang: lang.sr }),
    [c.id, lang.sr],
  )
  const speech = useSpeechRecognition({ lang: lang.sr, onFinal })
  const audio = useAudioLevel(phase === 'listening')
  const busy = phase === 'processing' || phase === 'generating'

  // Timer while capturing
  useEffect(() => {
    if (phase !== 'listening' && phase !== 'demo') return
    const id = setInterval(() => setElapsed((e) => e + 250), 250)
    return () => clearInterval(id)
  }, [phase])

  // Recognition failed (permissions, no mic…) → fall back to a stable state
  useEffect(() => {
    if (speech.error && phase === 'listening') setPhase(transcript.length ? 'paused' : 'ready')
  }, [speech.error, phase, transcript.length])

  // Demo playback: one sample line at a time, clearly labelled as text
  const demoDone = transcript.filter((s) => s.demo).length
  useEffect(() => {
    if (phase !== 'demo') return
    if (demoDone >= SAMPLE_CONSULTATION.length) {
      setPhase('paused')
      toast({ tone: 'info', title: 'Demo transcript complete', body: 'End the consultation to generate clinical notes.' })
      return
    }
    const id = setTimeout(() => {
      const line = SAMPLE_CONSULTATION[demoDone]!
      appendTranscript(c.id, { speaker: line.speaker, text: line.text, lang: 'en-IN', demo: true })
    }, demoDone === 0 ? 500 : 1500)
    return () => clearTimeout(id)
  }, [phase, demoDone, c.id, toast])

  // Keep the newest line in view
  useEffect(() => {
    const box = scrollRef.current
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }, [transcript.length, speech.interim])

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
    if (!transcript.length) {
      toast({ tone: 'warn', title: 'Nothing captured yet', body: 'Speak, or play the demo transcript, before ending.' })
      return
    }
    speech.stop()
    setPhase('processing')
    setTimeout(() => {
      setPhase('generating')
      GEN_STEPS.forEach((_, i) => setTimeout(() => setGenStep(i + 1), (i + 1) * 420))
      setTimeout(() => {
        try {
          generateNotes(c.id)
        } catch {
          toast({ tone: 'warn', title: 'Could not generate notes', body: 'Please try again.' })
          setPhase('paused')
        }
      }, GEN_STEPS.length * 420 + 350)
    }, 900)
  }

  // Space toggles the microphone when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.code !== 'Space' || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) || t.isContentEditable) return
      e.preventDefault()
      toggleMic()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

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
      <ConsultHeader patient={patient} phase={phase} step={0} elapsed={elapsed} onDiscard={() => setDiscardOpen(true)} />

      <div className="grid items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        <PatientContextPanel patient={patient} db={db} className="order-2 xl:order-1" />

        {/* Live consultation */}
        <section className="order-1 overflow-hidden rounded-xl border border-line bg-surface shadow-soft xl:order-2" aria-label="Live consultation">
          {/* Controls bar */}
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
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Microphone stage */}
          <div className="relative flex flex-col items-center px-6 pb-7 pt-9">
            <AnimatePresence mode="wait">
              {busy ? (
                <motion.div key="busy" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex w-full max-w-sm flex-col items-center py-2">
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
                  <div className="relative">
                    {phase === 'listening' && (
                      <>
                        <span className="absolute -inset-4 animate-ping rounded-full bg-rec/10 [animation-duration:2.2s]" aria-hidden="true" />
                        <span
                          className="absolute -inset-2 rounded-full border border-rec/30 transition-transform duration-100"
                          style={{ transform: `scale(${1 + Math.max(...audio.levels) * 0.12})` }}
                          aria-hidden="true"
                        />
                      </>
                    )}
                    <button
                      onClick={toggleMic}
                      className={cn(
                        'relative inline-flex size-[104px] items-center justify-center rounded-full text-white transition-[background-color,box-shadow,transform] duration-200 active:scale-[0.97]',
                        phase === 'listening'
                          ? 'bg-rec shadow-[0_16px_40px_-12px_rgb(194_65_45/0.6)]'
                          : phase === 'paused'
                            ? 'bg-[#a8731d] shadow-[0_16px_40px_-14px_rgb(138_90_18/0.55)]'
                            : phase === 'demo'
                              ? 'bg-ink-2'
                              : 'bg-brand shadow-[0_16px_40px_-12px_rgb(30_74_60/0.55)] hover:bg-brand-700',
                      )}
                      aria-label={phase === 'listening' ? 'Pause listening' : phase === 'demo' ? 'Pause demo transcript' : phase === 'paused' ? 'Resume listening' : 'Start listening'}
                      aria-pressed={phase === 'listening'}
                    >
                      {phase === 'listening' || phase === 'demo' ? <Pause className="size-9" strokeWidth={1.75} /> : speech.supported ? <Mic className="size-9" strokeWidth={1.75} /> : <MicOff className="size-9" strokeWidth={1.75} />}
                    </button>
                  </div>
                  <Waveform levels={audio.levels} mode={phase === 'listening' ? 'live' : phase === 'paused' ? 'paused' : phase === 'demo' ? 'demo' : 'idle'} className="mt-6 w-full max-w-[320px]" />
                  <p className="mt-2 text-[14px] font-medium text-ink">{micLabel}</p>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {phase === 'demo' ? 'No audio is being recorded.' : phase === 'listening' ? `${lang.hint} · Speaker: ${speaker}` : speech.supported ? 'Press Space to start or pause' : 'Speech recognition is not available in this browser'}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {!busy && (
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                {(phase === 'listening' || phase === 'demo') && (
                  <Button variant="secondary" onClick={pause}>
                    <Pause /> Pause
                  </Button>
                )}
                {phase === 'paused' && (
                  <Button variant="secondary" onClick={startListening} disabled={!speech.supported}>
                    <Play /> Resume
                  </Button>
                )}
                <Button onClick={end} disabled={!transcript.length}>
                  <Square className="fill-current" /> End consultation
                </Button>
              </div>
            )}

            {speech.error && !busy && (
              <div className="mt-5 w-full max-w-lg rounded-lg border border-alert-line bg-alert-bg px-4 py-3 text-[13px] text-alert" role="alert">
                {speech.error}
              </div>
            )}
          </div>

          {/* Demo mode */}
          {!busy && (
            <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t border-dashed px-4 py-3', !speech.supported ? 'border-warn-line bg-warn-bg' : 'border-line bg-paper/60')}>
              <div className="flex items-start gap-2 text-[12.5px] text-ink-2">
                <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />
                <span>
                  {speech.supported ? 'No microphone handy? ' : 'This browser has no speech recognition. '}
                  <span className="font-medium">Demo mode</span> types out a sample Hinglish consultation. It is labelled as demo text and is never presented as a recording.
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
                {transcript.length} line{transcript.length === 1 ? '' : 's'} · click a line to correct it
              </span>
            </div>
            <div ref={scrollRef} className="max-h-[420px] overflow-y-auto px-5 pb-4 scrollbar-thin">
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
                </div>
              ) : (
                <ul ref={listRef} className="divide-y divide-line">
                  {transcript.map((s) => (
                    <TranscriptLine key={s.id} seg={s} consultationId={c.id} editable={!busy} />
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

        {/* Clinical information */}
        <aside className="order-3 rounded-xl border border-line bg-surface" aria-label="Clinical information">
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
      <DiscardDialog open={discardOpen} onClose={() => setDiscardOpen(false)} c={c} patient={patient} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function NotesReview({ c, patient, db }: { c: Consultation; patient: Patient; db: CuraDB }) {
  const navigate = useNavigate()
  const toast = useToast()
  const note = c.note!
  const [discardOpen, setDiscardOpen] = useState(false)
  const [backOpen, setBackOpen] = useState(false)
  const [showTranscript, setShowTranscript] = useState(true)
  const flagged = note.sections.filter(needsAttention)

  const onChange = (key: NoteSectionKey, content: string) => {
    actions.patchConsultation(c.id, {
      note: {
        ...note,
        sections: note.sections.map((s) => (s.key === key ? { ...s, content, provenance: 'edited', hint: s.provenance === 'records' ? 'Edited by doctor. Originally pulled from records.' : undefined } : s)),
      },
    })
  }

  const proceed = () => {
    try {
      createPrescriptionDraft(c.id)
      navigate(`/app/consultations/${c.id}/prescription`)
    } catch {
      toast({ tone: 'warn', title: 'Could not create the prescription draft' })
    }
  }

  return (
    <div>
      <ConsultHeader patient={patient} phase="review" step={1} onDiscard={() => setDiscardOpen(true)} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-xl border border-line bg-surface shadow-soft" aria-label="Clinical note">
          <div className="border-b border-line px-6 py-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="draft">Draft</Badge>
              <span className="text-[13px] text-muted">
                Generated {formatTime(note.generatedAt)} from {(c.transcript ?? []).length} transcript lines{c.inputMode === 'demo' ? ' (demo text)' : ''} · local demo engine
              </span>
            </div>
            <h2 className="display mt-3 text-[32px]">Clinical note for {patient.name}</h2>
            <p className="mt-1 text-[13.5px] text-ink-2">Every section is editable. Cura only wrote what was said or what is on record. Anything it could not find is marked.</p>
            {flagged.length > 0 && (
              <div className="mt-4 rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-[13px] text-warn">
                <span className="font-semibold">
                  {flagged.length} section{flagged.length === 1 ? '' : 's'} need{flagged.length === 1 ? 's' : ''} your attention:
                </span>{' '}
                {flagged.map((s, i) => (
                  <span key={s.key}>
                    <a href={`#sec-${s.key}`} className="underline underline-offset-2 hover:no-underline">
                      {s.title}
                    </a>
                    {i < flagged.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="px-6 pb-2">
            <NoteEditor note={note} onChange={onChange} />
          </div>
          <div className="sticky bottom-0 flex flex-col-reverse gap-2 rounded-b-xl border-t border-line bg-surface/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            <Button variant="secondary" onClick={() => setBackOpen(true)}>
              <Mic /> Add more to transcript
            </Button>
            <Button size="lg" onClick={proceed}>
              Generate prescription draft <ArrowRight />
            </Button>
          </div>
        </section>

        <div className="space-y-5 xl:sticky xl:top-6">
          <section className="rounded-xl border border-line bg-surface">
            <button onClick={() => setShowTranscript((s) => !s)} className="flex w-full items-center justify-between px-4 py-3 text-left" aria-expanded={showTranscript}>
              <span className="text-[13.5px] font-semibold">Transcript</span>
              <ChevronDown className={cn('size-4 text-muted transition-transform', showTranscript && 'rotate-180')} />
            </button>
            {showTranscript && (
              <ul className="max-h-[380px] divide-y divide-line overflow-y-auto border-t border-line px-4 scrollbar-thin">
                {(c.transcript ?? []).map((s) => (
                  <li key={s.id} className="py-2 text-[13px] leading-relaxed">
                    <span className={cn('mr-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]', s.speaker === 'Doctor' ? 'text-brand-700' : 'text-warn')}>{s.speaker}</span>
                    {s.text}
                    {s.demo && <span className="ml-1 text-[10.5px] text-warn">(demo)</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <PatientContextPanel patient={patient} db={db} />
        </div>
      </div>

      <Dialog
        open={backOpen}
        onClose={() => setBackOpen(false)}
        title="Add more to the transcript?"
        description="You’ll return to live capture. When you end the consultation again, the note is regenerated from the full transcript, and edits you made here will be replaced."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBackOpen(false)}>
              Stay on notes
            </Button>
            <Button
              onClick={() => {
                actions.patchConsultation(c.id, { status: 'in-progress' })
                setBackOpen(false)
              }}
            >
              Return to capture
            </Button>
          </>
        }
      />
      <DiscardDialog open={discardOpen} onClose={() => setDiscardOpen(false)} c={c} patient={patient} />
    </div>
  )
}
