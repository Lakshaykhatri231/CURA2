import { Fragment, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Check, EyeOff, Mic, Pencil, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import type { Consultation, Patient, TranscriptSegment } from '@/types'
import { actions } from '@/services/store'
import { removeTranscriptSegment, undoTranscriptCorrection, updateTranscriptSegment } from '@/services/consultations'
import { COMMAND_LABEL } from '@/services/voiceCommands'
import { markTranscript, MARK_STYLE } from '@/services/transcriptMarks'
import { FlowStepper, StatusPill, type CapturePhase } from '@/components/consultation/StatusPill'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { formatDuration, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

export function ConsultHeader({
  patient,
  phase,
  step,
  elapsed,
  onDiscard,
  token,
}: {
  patient: Patient
  phase: CapturePhase
  step: 0 | 1 | 2 | 3
  elapsed?: number
  onDiscard?: () => void
  token?: number
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Link to={`/app/patients/${patient.id}`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {patient.name.split(' ')[0]}’s profile
        </Link>
        <span className="h-4 w-px bg-line" aria-hidden="true" />
        <h1 className="text-[19px] font-semibold tracking-[-0.01em]">{step === 0 ? 'Live consultation' : 'Clinical notes'}</h1>
        {token !== undefined && (
          <Badge tone="outline" size="sm" className="font-mono">
            Token {token}
          </Badge>
        )}
        <StatusPill phase={phase} />
        {elapsed !== undefined && <span className="tabular font-mono text-[13px] text-muted">{formatDuration(elapsed)}</span>}
      </div>
      <div className="flex items-center gap-4">
        <FlowStepper current={step} />
        {onDiscard && (
          <Button variant="ghost" size="sm" onClick={onDiscard} className="text-muted">
            <Trash2 /> Discard
          </Button>
        )}
      </div>
    </header>
  )
}

export function DiscardDialog({ open, onClose, c, patient }: { open: boolean; onClose: () => void; c: Consultation; patient: Patient }) {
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

/** Plain text with symptoms, medicines, tests, vitals and durations colour-coded. */
export function MarkedText({ text }: { text: string }) {
  return (
    <>
      {markTranscript(text).map((r, i) =>
        r.mark ? (
          <mark key={i} className={cn('tm', MARK_STYLE[r.mark].cls)} title={MARK_STYLE[r.mark].label}>
            {r.text}
          </mark>
        ) : (
          <Fragment key={i}>{r.text}</Fragment>
        ),
      )}
    </>
  )
}

/** Text with each auto-corrected value shown as ~~old~~ → new. `marked` colour-codes the rest. */
export function CorrectedText({ seg, marked = false }: { seg: TranscriptSegment; marked?: boolean }) {
  const plain = (t: string) => (marked ? <MarkedText text={t} /> : t)
  const corrections = seg.corrections ?? []
  if (!corrections.length) return <>{plain(seg.text)}</>
  const parts: ReactNode[] = []
  let rest = seg.text
  let key = 0
  for (const c of corrections) {
    const at = rest.indexOf(c.to)
    if (at < 0) continue
    parts.push(<Fragment key={key++}>{plain(rest.slice(0, at))}</Fragment>)
    parts.push(
      <span key={key++} className="whitespace-nowrap">
        <del className="text-faint decoration-alert/70">{c.from}</del>{' '}
        <motion.ins
          initial={{ backgroundColor: 'rgba(251,240,218,1)' }}
          animate={{ backgroundColor: 'rgba(251,240,218,0)' }}
          transition={{ duration: 2.4, delay: 0.3 }}
          className="rounded-[3px] px-0.5 font-semibold text-ink no-underline ring-1 ring-warn-line"
          data-testid="corrected-value"
        >
          {c.to}
        </motion.ins>
      </span>,
    )
    rest = rest.slice(at + c.to.length)
  }
  parts.push(<Fragment key={key++}>{plain(rest)}</Fragment>)
  return <>{parts}</>
}

/** The colour key for the transcript. */
export function MarkLegend({ className }: { className?: string }) {
  const keys = ['symptom', 'time', 'vital', 'drug', 'test', 'bad', 'good'] as const
  return (
    <ul className={cn('grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]', className)}>
      {keys.map((k) => (
        <li key={k} className="flex items-center gap-2">
          <mark className={cn('tm', MARK_STYLE[k].cls)}>{MARK_STYLE[k].label}</mark>
        </li>
      ))}
    </ul>
  )
}

export function TranscriptLine({
  seg,
  index,
  consultationId,
  editable,
  byIndex,
}: {
  seg: TranscriptSegment
  /** 1-based line number (T1, T2…) used by citations */
  index: number
  consultationId: string
  editable: boolean
  byIndex: (segId: string) => number | undefined
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(seg.text)
  const save = () => {
    const t = draft.trim()
    if (t && t !== seg.text) updateTranscriptSegment(consultationId, seg.id, { text: t, corrections: undefined })
    if (!t) removeTranscriptSegment(consultationId, seg.id)
    setEditing(false)
  }
  const command = seg.kind === 'command'
  const offTopic = !command && seg.offTopic && !seg.includeOverride
  const doctor = seg.speaker === 'Doctor'
  const enter = { initial: { opacity: 0, y: 10, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const } }

  /* A voice command to Cura: a quiet system line in the middle */
  if (command)
    return (
      <motion.li layout="position" id={`tline-${seg.id}`} {...enter} className="flex justify-center py-1" data-command>
        <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[12px] text-brand-900" data-testid="command-chip">
          <span className="grid size-4 place-items-center rounded-full bg-brand text-white">
            <Mic className="size-2.5" />
          </span>
          <span className="italic">“{seg.text}”</span>
          <span className="text-brand-700">· {seg.command ? COMMAND_LABEL[seg.command] : 'Command'}</span>
        </span>
      </motion.li>
    )

  /* Small talk: folded away, still readable, one tap to include */
  if (offTopic)
    return (
      <motion.li layout="position" id={`tline-${seg.id}`} {...enter} className={cn('flex py-0.5', doctor ? 'justify-start pl-11' : 'justify-end pr-11')} data-offtopic>
        <div className="flex max-w-[80%] items-start gap-2 rounded-2xl border border-dashed border-line px-3 py-1.5 text-[12.5px] leading-snug text-muted">
          <EyeOff className="mt-0.5 size-3 shrink-0" />
          <span className="min-w-0">
            <span className="italic">{seg.text}</span>
            <span className="ml-1.5 whitespace-nowrap text-faint" data-testid="offtopic-tag">
              · small talk, left out
            </span>
          </span>
          {editable && (
            <button onClick={() => updateTranscriptSegment(consultationId, seg.id, { includeOverride: true })} className="shrink-0 font-medium text-brand-700 hover:underline">
              Include
            </button>
          )}
        </div>
      </motion.li>
    )

  return (
    <motion.li layout="position" id={`tline-${seg.id}`} {...enter} className={cn('group flex items-end gap-2.5', doctor ? 'flex-row' : 'flex-row-reverse')}>
      <button
        disabled={!editable}
        onClick={() => updateTranscriptSegment(consultationId, seg.id, { speaker: doctor ? 'Patient' : 'Doctor' })}
        className={cn(
          'mb-5 grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold transition-transform disabled:cursor-default',
          doctor ? 'bg-brand text-paper' : 'bg-[#f1e3c6] text-[#6b4a12]',
          editable && 'hover:scale-105',
        )}
        title={editable ? 'Switch speaker' : seg.speaker}
        aria-label={`${seg.speaker}${editable ? ', switch speaker' : ''}`}
      >
        {doctor ? 'Dr' : 'Pt'}
      </button>
      <div className={cn('flex min-w-0 max-w-[82%] flex-col', doctor ? 'items-start' : 'items-end')}>
        <div className={cn('mb-1 flex items-center gap-2 px-1 text-[11px] text-faint', !doctor && 'flex-row-reverse')}>
          <span className={cn('font-semibold', doctor ? 'text-brand-700' : 'text-[#8a5a12]')}>{seg.speaker}</span>
          <span className="tabular font-mono">T{index}</span>
          <span className="tabular">{formatTime(seg.at)}</span>
        </div>
        {editing ? (
          <div className="flex w-[min(520px,100%)] items-start gap-2">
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
          <div className={cn('relative flex items-center gap-1', !doctor && 'flex-row-reverse')}>
            <p
              className={cn(
                'rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed text-ink shadow-[0_1px_0_rgb(26_29_27/0.04)]',
                doctor ? 'rounded-bl-md border border-line bg-surface' : 'rounded-br-md bg-[#fbf3e4]',
              )}
            >
              <CorrectedText seg={seg} marked />
            </p>
            {editable && (
              <div className="flex shrink-0 flex-col gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <button onClick={() => setEditing(true)} className="rounded p-1 text-faint hover:bg-sunken hover:text-ink" aria-label="Correct this line">
                  <Pencil className="size-3.5" />
                </button>
                <button onClick={() => removeTranscriptSegment(consultationId, seg.id)} className="rounded p-1 text-faint hover:bg-sunken hover:text-alert" aria-label="Delete this line">
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
        {(seg.corrections?.length ?? 0) > 0 && (
          <div className={cn('mt-1.5 flex flex-wrap items-center gap-1.5 px-1', !doctor && 'justify-end')}>
            {seg.corrections!.map((c) => (
              <span key={c.at} className="inline-flex items-center gap-1.5">
                <Badge tone="warn" size="sm" title={`${c.field}: “${c.from}” → “${c.to}”`} data-testid="autocorrect-badge">
                  <Sparkles /> Corrected by T{byIndex(c.bySegId) ?? '?'}
                </Badge>
                {editable && (
                  <button onClick={() => undoTranscriptCorrection(consultationId, seg.id, c.at)} className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-muted hover:text-ink hover:underline">
                    <RotateCcw className="size-3" /> Undo
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
        {seg.offTopic && seg.includeOverride && editable && (
          <button onClick={() => updateTranscriptSegment(consultationId, seg.id, { includeOverride: false })} className="mt-1 px-1 text-[11.5px] text-muted hover:underline">
            Small talk you included · leave it out again
          </button>
        )}
      </div>
    </motion.li>
  )
}
