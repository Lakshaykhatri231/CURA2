import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, EyeOff, Mic } from 'lucide-react'
import type { Consultation, CuraDB, Evidence, NoteSectionKey, Patient } from '@/types'
import { actions } from '@/services/store'
import { createPrescriptionDraft } from '@/services/consultations'
import { COMMAND_LABEL } from '@/services/voiceCommands'
import { NoteEditor, needsAttention } from '@/components/consultation/NoteEditor'
import { PatientContextPanel } from '@/components/consultation/PatientContextPanel'
import { ReportViewer } from '@/components/consultation/ReportViewer'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/toast'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { ConsultHeader, CorrectedText, DiscardDialog } from './shared'

export function NotesReview({ c, patient, db }: { c: Consultation; patient: Patient; db: CuraDB }) {
  const navigate = useNavigate()
  const toast = useToast()
  const note = c.note!
  const [discardOpen, setDiscardOpen] = useState(false)
  const [backOpen, setBackOpen] = useState(false)
  const [showTranscript, setShowTranscript] = useState(true)
  const [reportId, setReportId] = useState<string>()
  const listRef = useRef<HTMLUListElement>(null)
  const flagged = note.sections.filter(needsAttention)
  const transcript = c.transcript ?? []
  const excluded = note.excluded

  const onChange = (key: NoteSectionKey, content: string) => {
    actions.patchConsultation(c.id, {
      note: {
        ...note,
        sections: note.sections.map((s) => (s.key === key ? { ...s, content, provenance: 'edited', hint: s.provenance === 'records' ? 'Edited by doctor. Originally pulled from records.' : undefined } : s)),
      },
    })
  }

  /** Jump to the cited transcript line, or open the cited record. */
  const onCite = (e: Evidence) => {
    if (e.kind === 'transcript') {
      setShowTranscript(true)
      requestAnimationFrame(() => {
        const el = document.getElementById(`nline-${e.ref}`)
        const box = listRef.current
        if (!el || !box) return
        box.scrollTo({ top: el.offsetTop - box.offsetTop - 40, behavior: 'smooth' })
        el.classList.remove('flash')
        void el.offsetWidth
        el.classList.add('flash')
      })
      return
    }
    if (e.kind === 'lab' && db.labReports.some((r) => r.id === e.ref)) {
      setReportId(e.ref)
      return
    }
    window.open(`/app/patients/${patient.id}?focus=${encodeURIComponent(e.ref)}`, '_blank', 'noopener')
  }

  const proceed = () => {
    try {
      createPrescriptionDraft(c.id)
      navigate(`/app/consultations/${c.id}/prescription`)
    } catch {
      toast({ tone: 'warn', title: 'Could not create the prescription draft' })
    }
  }

  const cited = note.sections.reduce((n, s) => n + (s.evidence?.length ?? 0), 0)

  return (
    <div>
      <ConsultHeader patient={patient} phase="review" step={1} onDiscard={() => setDiscardOpen(true)} token={c.queueToken} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-xl border border-line bg-surface shadow-soft" aria-label="Clinical note">
          <div className="border-b border-line px-6 py-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="draft">Draft</Badge>
              <span className="text-[13px] text-muted">
                Generated {formatTime(note.generatedAt)} from {transcript.length} transcript lines{c.inputMode === 'demo' ? ' (demo text)' : ''} · local demo engine
              </span>
            </div>
            <h2 className="display mt-3 text-[32px]">Clinical note for {patient.name}</h2>
            <p className="mt-1 text-[13.5px] text-ink-2">
              Every section is editable. Cura only wrote what was said or what is on record, and cites it: click a <span className="rounded-[4px] bg-brand-50 px-1 font-mono text-[11px] text-brand-700">T4</span> chip to see the line it came from.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-1 text-ink-2" data-testid="citation-count">
                {cited} citations across {note.sections.filter((s) => s.evidence?.length).length} sections
              </span>
              {excluded && (excluded.offTopic > 0 || excluded.commands > 0) && (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-1 text-ink-2" data-testid="excluded-count">
                  <EyeOff className="size-3.5 text-muted" aria-hidden="true" />
                  Left out {excluded.offTopic} off-topic line{excluded.offTopic === 1 ? '' : 's'} and {excluded.commands} voice command{excluded.commands === 1 ? '' : 's'}
                </span>
              )}
            </div>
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
            <NoteEditor note={note} onChange={onChange} onCite={onCite} />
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
              <span className="text-[13.5px] font-semibold">Transcript · source of every citation</span>
              <ChevronDown className={cn('size-4 text-muted transition-transform', showTranscript && 'rotate-180')} />
            </button>
            {showTranscript && (
              <ul ref={listRef} className="relative max-h-[440px] divide-y divide-line overflow-y-auto border-t border-line px-2 scrollbar-thin" data-testid="notes-transcript">
                {transcript.map((s, i) => {
                  const left = s.kind === 'command' || (s.offTopic && !s.includeOverride)
                  return (
                    <li key={s.id} id={`nline-${s.id}`} className={cn('rounded-md px-2 py-2 text-[13px] leading-relaxed', left && 'text-muted')}>
                      <span className="mr-1.5 font-mono text-[10.5px] text-faint">T{i + 1}</span>
                      <span className={cn('mr-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]', s.speaker === 'Doctor' ? 'text-brand-700' : 'text-warn')}>{s.speaker}</span>
                      <CorrectedText seg={s} />
                      {s.demo && <span className="ml-1 text-[10.5px] text-warn">(demo)</span>}
                      {s.kind === 'command' && (
                        <Badge tone="brand" size="sm" className="ml-1.5">
                          <Mic /> {s.command ? COMMAND_LABEL[s.command] : 'Command'}
                        </Badge>
                      )}
                      {s.kind !== 'command' && s.offTopic && !s.includeOverride && (
                        <Badge tone="outline" size="sm" className="ml-1.5">
                          <EyeOff /> Left out
                        </Badge>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          <PatientContextPanel patient={patient} db={db} />
        </div>
      </div>

      <ReportViewer report={reportId ? db.labReports.find((r) => r.id === reportId) : undefined} db={db} onClose={() => setReportId(undefined)} />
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
