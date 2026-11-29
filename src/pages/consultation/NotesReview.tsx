import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, EyeOff, History, Maximize2, MessagesSquare, Mic, X } from 'lucide-react'
import type { Consultation, CuraDB, Evidence, NoteSectionKey, Patient } from '@/types'
import { actions } from '@/services/store'
import { createPrescriptionDraft } from '@/services/consultations'
import { buildPrescriptionDraft, extract, keyFindings } from '@/services/clinicalEngine'
import { COMMAND_LABEL } from '@/services/voiceCommands'
import { NoteEditor, needsAttention } from '@/components/consultation/NoteEditor'
import { PatientContextPanel } from '@/components/consultation/PatientContextPanel'
import { ReportViewer } from '@/components/consultation/ReportViewer'
import { RxSheet } from '@/components/RxPaper'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { useHotkeys } from '@/hooks/useHotkeys'
import { consultationHref } from '@/utils/consultation'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'
import { ConsultHeader, CorrectedText, DiscardDialog } from './shared'

/**
 * The clinical note, with the prescription it turns into on the right.
 * `readOnly` once the prescription has been drafted or approved.
 */
export function NotesReview({ c, patient, db, readOnly = false }: { c: Consultation; patient: Patient; db: CuraDB; readOnly?: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const note = c.note!
  const [discardOpen, setDiscardOpen] = useState(false)
  const [backOpen, setBackOpen] = useState(false)
  const [panel, setPanel] = useState<'transcript' | 'history'>()
  const [rxOpen, setRxOpen] = useState(false)
  const [reportId, setReportId] = useState<string>()
  const listRef = useRef<HTMLUListElement>(null)
  const flagged = note.sections.filter(needsAttention)
  const transcript = useMemo(() => c.transcript ?? [], [c.transcript])
  const excluded = note.excluded

  // The prescription: the saved one once drafted, otherwise built live from the note as it is edited
  const saved = c.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId) : undefined
  const reports = useMemo(() => db.labReports.filter((r) => r.consultationId === c.id), [db.labReports, c.id])
  const findings = useMemo(() => keyFindings(extract(transcript), reports), [transcript, reports])
  const rx = useMemo(() => {
    if (readOnly && saved) return saved
    const d = buildPrescriptionDraft(patient, c.id, note, c.prescriptionId ?? 'RX-PREVIEW')
    d.findings = findings
    return d
  }, [readOnly, saved, patient, c.id, c.prescriptionId, note, findings])
  const rxStatus = saved?.status === 'approved' && readOnly ? 'approved' : 'draft'
  const rxDate = rxStatus === 'approved' ? (saved?.approvedAt ?? saved?.date ?? c.date) : new Date().toISOString()

  useHotkeys([
    { combo: 'KeyT', down: () => setPanel((p) => (p === 'transcript' ? undefined : 'transcript')) },
    { combo: 'KeyH', down: () => setPanel((p) => (p === 'history' ? undefined : 'history')) },
  ])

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
      setPanel('transcript')
      setTimeout(() => {
        const el = document.getElementById(`nline-${e.ref}`)
        if (!el) return
        // Scroll only the panel, not the page behind it
        const box = el.closest<HTMLElement>('.overflow-y-auto')
        if (box) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2 + el.offsetHeight / 2, behavior: 'smooth' })
        el.classList.remove('flash')
        void el.offsetWidth
        el.classList.add('flash')
      }, 120)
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


  return (
    <div>
      <ConsultHeader patient={patient} phase={readOnly ? (c.status === 'completed' ? 'completed' : 'review') : 'review'} onDiscard={readOnly ? undefined : () => setDiscardOpen(true)} token={c.queueToken} step={c.status === 'completed' ? 3 : c.status === 'rx-review' ? 2 : 1} />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
        {/* ---------- The clinical note ---------- */}
        <section className="rounded-2xl border border-line bg-surface shadow-soft" aria-label="Clinical note">
          <div className="border-b border-line px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={readOnly ? 'outline' : 'draft'}>{readOnly ? (c.status === 'completed' ? 'Signed off' : 'Locked for prescription') : 'Draft'}</Badge>
                <span className="text-[12.5px] text-muted">
                  Generated {formatTime(note.generatedAt)} from {transcript.length} lines{c.inputMode === 'demo' ? ' (demo text)' : ''}
                </span>
                {note.engine === 'gemini' ? (
                  <Badge tone="brand" size="sm">
                    <span title={`Drafted by ${note.model ?? 'Gemini'}; every line checked against the transcript`}>Drafted by Gemini · checked against transcript</span>
                  </Badge>
                ) : note.fallbackReason ? (
                  <Badge tone="warn" size="sm">
                    <span title={note.fallbackReason}>Gemini unavailable · local engine used</span>
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <PanelButton icon={<MessagesSquare />} label="Transcript" hotkey="T" count={transcript.length} active={panel === 'transcript'} onClick={() => setPanel((p) => (p === 'transcript' ? undefined : 'transcript'))} />
                <PanelButton icon={<History />} label="History" hotkey="H" active={panel === 'history'} onClick={() => setPanel((p) => (p === 'history' ? undefined : 'history'))} />
              </div>
            </div>
            <h2 className="display mt-4 text-[30px]">Clinical note for {patient.name}</h2>
            {excluded && (excluded.offTopic > 0 || excluded.commands > 0) && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] text-muted" data-testid="excluded-count">
                <EyeOff className="size-3.5" aria-hidden="true" />
                Left out {excluded.offTopic} off-topic line{excluded.offTopic === 1 ? '' : 's'} and {excluded.commands} voice command{excluded.commands === 1 ? '' : 's'}
              </p>
            )}
            {!readOnly && flagged.length > 0 && (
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
            <NoteEditor note={note} onChange={onChange} onCite={onCite} readOnly={readOnly} />
          </div>
          <div className="sticky bottom-0 flex flex-col-reverse gap-2 rounded-b-2xl border-t border-line bg-surface/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
            {readOnly ? (
              <>
                <Link to={`/app/patients/${patient.id}`} className={buttonVariants({ variant: 'ghost' })}>
                  Back to {patient.name.split(' ')[0]}’s profile
                </Link>
                <Link to={consultationHref(c)} className={buttonVariants({ size: 'lg' })}>
                  {c.status === 'completed' ? 'Open the signed prescription' : 'Back to the prescription'} <ArrowRight />
                </Link>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setBackOpen(true)}>
                  <Mic /> Add more to transcript
                </Button>
                <Button size="lg" onClick={proceed}>
                  Continue to prescription <ArrowRight />
                </Button>
              </>
            )}
          </div>
        </section>

        {/* ---------- The prescription it becomes ---------- */}
        <aside className="xl:sticky xl:top-6" aria-label="Prescription" data-testid="notes-rx-preview">
          <div className="mb-3 flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold">Prescription</h2>
              {rxStatus === 'approved' ? (
                <Badge tone="brand" size="sm">
                  Signed
                </Badge>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                  <span className="relative flex size-2">
                    {!readOnly && <span className="absolute inset-0 animate-ping rounded-full bg-brand-400/60" />}
                    <span className="relative size-2 rounded-full bg-brand-500" />
                  </span>
                  {readOnly ? 'Draft' : 'Live preview'}
                </span>
              )}
            </div>
            <button onClick={() => setRxOpen(true)} className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-sunken hover:text-ink">
              <Maximize2 className="size-3.5" /> Full size
            </button>
          </div>
          <button onClick={() => setRxOpen(true)} className="group block w-full text-left" aria-label="Open the prescription full size">
            <div className="rx-preview pointer-events-none transition-transform duration-300 group-hover:-translate-y-0.5" style={{ zoom: 0.6 }}>
              <RxSheet rx={rx} patient={patient} date={rxDate} status={rxStatus} />
            </div>
          </button>
          {!readOnly && <p className="mt-4 px-1 text-[12px] leading-relaxed text-muted">Written from the Treatment plan and Follow-up sections. It changes as you edit the note, and you can still change it on the next step.</p>}
        </aside>
      </div>

      {/* ---------- Overlays ---------- */}
      <Sheet open={panel === 'transcript'} onClose={() => setPanel(undefined)} side="right" title="Transcript" icon={<MessagesSquare className="size-4" />} meta={<span className="text-[11.5px] text-muted">source of every citation</span>} testId="notes-transcript-sheet">
        <ul ref={listRef} className="divide-y divide-line px-3 py-2" data-testid="notes-transcript">
          {transcript.map((s, i) => {
            const left = s.kind === 'command' || (s.offTopic && !s.includeOverride)
            return (
              <li key={s.id} id={`nline-${s.id}`} className={cn('rounded-md px-2 py-2.5 text-[13.5px] leading-relaxed', left && 'text-muted')}>
                <span className="mr-1.5 font-mono text-[10.5px] text-faint">T{i + 1}</span>
                <span className={cn('mr-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]', s.speaker === 'Doctor' ? 'text-brand-700' : 'text-warn')}>{s.speaker}</span>
                <CorrectedText seg={s} marked={!left} />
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
      </Sheet>
      <Sheet open={panel === 'history'} onClose={() => setPanel(undefined)} side="right" title="History & medication" icon={<History className="size-4" />} testId="notes-history-sheet">
        <PatientContextPanel patient={patient} db={db} className="rounded-none border-0 bg-transparent" />
      </Sheet>

      <RxOverlay open={rxOpen} onClose={() => setRxOpen(false)}>
        <RxSheet rx={rx} patient={patient} date={rxDate} status={rxStatus} />
      </RxOverlay>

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
      {!readOnly && <DiscardDialog open={discardOpen} onClose={() => setDiscardOpen(false)} c={c} patient={patient} />}
    </div>
  )
}

function PanelButton({ icon, label, hotkey, count, active, onClick }: { icon: React.ReactNode; label: string; hotkey: string; count?: number; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={`${label} (${hotkey})`}
      className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors [&_svg]:size-3.5', active ? 'border-ink bg-ink text-paper' : 'border-line text-ink-2 hover:border-line-strong hover:text-ink')}
    >
      {icon}
      {label}
      {count !== undefined && <span className={cn('tabular text-[11px]', active ? 'text-paper/70' : 'text-muted')}>{count}</span>}
    </button>
  )
}

/** The prescription at full size, over the page. */
function RxOverlay({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  useHotkeys([{ combo: 'Escape', down: () => open && onClose() }])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 overflow-y-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Prescription, full size">
          <div className="fixed inset-0 bg-brand-950/45 backdrop-blur-sm" onClick={onClose} />
          <button onClick={onClose} className="fixed right-5 top-5 z-10 grid size-10 place-items-center rounded-full bg-surface text-ink shadow-lift hover:bg-paper" aria-label="Close">
            <X className="size-4" />
          </button>
          <motion.div
            initial={{ y: 30, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto my-12 w-[min(860px,calc(100%-2rem))]"
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
