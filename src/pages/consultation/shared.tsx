import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, Check, EyeOff, Mic, Pencil, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import type { Consultation, Patient, TranscriptSegment } from '@/types'
import { actions } from '@/services/store'
import { removeTranscriptSegment, undoTranscriptCorrection, updateTranscriptSegment } from '@/services/consultations'
import { COMMAND_LABEL } from '@/services/voiceCommands'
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
  step: 0 | 1
  elapsed?: number
  onDiscard: () => void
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
        <Button variant="ghost" size="sm" onClick={onDiscard} className="text-muted">
          <Trash2 /> Discard
        </Button>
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

/** Text with each auto-corrected value shown as ~~old~~ → new. */
export function CorrectedText({ seg }: { seg: TranscriptSegment }) {
  const corrections = seg.corrections ?? []
  if (!corrections.length) return <>{seg.text}</>
  const parts: ReactNode[] = []
  let rest = seg.text
  let key = 0
  for (const c of corrections) {
    const at = rest.indexOf(c.to)
    if (at < 0) continue
    parts.push(rest.slice(0, at))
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
  parts.push(rest)
  return <>{parts}</>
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
  return (
    <motion.li
      layout="position"
      id={`tline-${seg.id}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="group -mx-2 flex gap-3 rounded-md px-2 py-2.5"
      data-offtopic={offTopic || undefined}
      data-command={command || undefined}
    >
      <div className="w-[68px] shrink-0 pt-0.5">
        <button
          disabled={!editable || command}
          onClick={() => updateTranscriptSegment(consultationId, seg.id, { speaker: seg.speaker === 'Doctor' ? 'Patient' : 'Doctor' })}
          className={cn('text-[10.5px] font-semibold uppercase tracking-[0.08em] disabled:cursor-default', seg.speaker === 'Doctor' ? 'text-brand-700' : 'text-[#8a5a12]', editable && !command && 'hover:underline')}
          title={editable ? 'Switch speaker' : undefined}
        >
          {seg.speaker}
        </button>
        <div className="tabular text-[10.5px] text-faint">
          <span className="font-mono">T{index}</span> · {formatTime(seg.at)}
        </div>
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
          <>
            <p className={cn('text-[14.5px] leading-relaxed', command ? 'italic text-muted' : offTopic ? 'text-muted' : 'text-ink')}>
              <CorrectedText seg={seg} />
              {seg.demo && (
                <Badge tone="draft" size="sm" className="ml-2 align-middle">
                  Demo text
                </Badge>
              )}
            </p>
            {(command || offTopic || (seg.corrections?.length ?? 0) > 0) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {command && (
                  <Badge tone="brand" size="sm" data-testid="command-chip">
                    <Mic /> Voice command · {seg.command ? COMMAND_LABEL[seg.command] : ''}
                  </Badge>
                )}
                {offTopic && (
                  <>
                    <Badge tone="outline" size="sm" data-testid="offtopic-tag">
                      <EyeOff /> Off-topic · left out of notes
                    </Badge>
                    {editable && (
                      <button onClick={() => updateTranscriptSegment(consultationId, seg.id, { includeOverride: true })} className="text-[11.5px] font-medium text-brand-700 hover:underline">
                        Include
                      </button>
                    )}
                  </>
                )}
                {seg.corrections?.map((c) => (
                  <span key={c.at} className="inline-flex items-center gap-1.5">
                    <Badge tone="warn" size="sm" title={`${c.field}: “${c.from}” → “${c.to}”`} data-testid="autocorrect-badge">
                      <Sparkles /> Auto-corrected by T{byIndex(c.bySegId) ?? '?'}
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
              <button onClick={() => updateTranscriptSegment(consultationId, seg.id, { includeOverride: false })} className="mt-1 text-[11.5px] text-muted hover:underline">
                Small talk included by you · leave it out again
              </button>
            )}
          </>
        )}
      </div>
      {editable && !editing && !command && (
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
