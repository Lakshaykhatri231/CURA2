import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CircleDashed, FileSignature, HelpCircle, Pencil, Plus, ShieldAlert, ShieldCheck, Trash2, X } from 'lucide-react'
import type { Medication, MedicationFlag, Patient, Prescription } from '@/types'
import { actions, useDB } from '@/services/store'
import { medicationFlags, prescriptionIssues } from '@/services/clinicalEngine'
import { FlowStepper } from '@/components/consultation/StatusPill'
import { FlagLine } from '@/components/Provenance'
import { Highlighted, HighlightLegend } from '@/components/Highlighted'
import { EvidenceChips } from '@/components/consultation/EvidenceChips'
import { ReportViewer } from '@/components/consultation/ReportViewer'
import { EmptyState } from '@/components/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { AutoTextarea, Input, Label } from '@/components/ui/field'
import { useToast } from '@/components/ui/toast'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate } from '@/utils/dates'
import { uid } from '@/utils/ids'
import { cn } from '@/utils/cn'

const FREQUENCIES = ['1-0-0 (Once daily)', '0-0-1 (At night)', '1-0-1 (Twice daily)', '1-1-1 (Three times daily)', '1-1-1-1 (Four times daily)', 'SOS (When needed)', 'Once weekly']
const DURATIONS = ['3 days', '5 days', '7 days', '10 days', '2 weeks', '1 month', '3 months', 'Continue']
type MedField = 'name' | 'dosage' | 'frequency' | 'duration' | 'instructions'

function recompute(m: Medication, patient: Patient, editedField?: MedField): Medication {
  const carried = (m.flags ?? []).filter((f) => f.carried && f.field !== editedField)
  return { ...m, flags: medicationFlags(m, patient, carried) }
}

function MedRowView({ m, index }: { m: Medication; index: number }) {
  const flags = m.flags ?? []
  const missing = (f: MedField) => flags.some((x) => x.field === f && x.level === 'missing')
  const cell = (f: MedField, v: string) =>
    missing(f) ? (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-dashed border-alert-line bg-alert-bg/50 px-1.5 py-0.5 text-[12px] font-medium text-alert">
        <CircleDashed className="size-3" /> Not stated
      </span>
    ) : (
      <span>{v || '—'}</span>
    )
  return (
    <li className="py-4">
      <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,1.5fr)_0.8fr_1.3fr_0.8fr]">
        <div className="text-[15px] font-semibold text-ink">
          <span className="mr-2 font-mono text-[12px] font-normal text-faint">{index + 1}.</span>
          {m.name || <span className="text-alert">Unnamed medication</span>}
        </div>
        <div className="text-[14px] text-ink-2">{cell('dosage', m.dosage)}</div>
        <div className="text-[14px] text-ink-2">{cell('frequency', m.frequency)}</div>
        <div className="text-[14px] text-ink-2">{cell('duration', m.duration)}</div>
      </div>
      {m.instructions && (
        <div className="mt-1 pl-6 text-[13px] text-muted">
          <Highlighted text={m.instructions} keys={false} />
        </div>
      )}
      {flags.filter((f) => f.level !== 'missing').length > 0 && (
        <div className="mt-2 space-y-1 pl-6">
          {flags
            .filter((f) => f.level !== 'missing')
            .map((f) => (
              <FlagLine key={f.message} level={f.level} message={f.message} />
            ))}
        </div>
      )}
    </li>
  )
}

function MedRowEdit({ m, index, onChange, onRemove, onConfirm }: { m: Medication; index: number; onChange: (field: MedField, value: string) => void; onRemove: () => void; onConfirm: (f: MedicationFlag) => void }) {
  const flagFor = (f: MedField) => (m.flags ?? []).find((x) => x.field === f && x.level === 'missing')
  const field = (f: MedField, label: string, list?: string[], placeholder?: string) => (
    <div>
      <Label htmlFor={`${m.id}-${f}`} className="!mb-1 text-[11.5px]">
        {label}
      </Label>
      <Input
        id={`${m.id}-${f}`}
        value={m[f]}
        list={list ? `${m.id}-${f}-list` : undefined}
        onChange={(e) => onChange(f, e.target.value)}
        placeholder={placeholder}
        aria-invalid={!!flagFor(f)}
        className={cn('h-9 text-[13.5px]', flagFor(f) && 'border-dashed border-alert-line bg-alert-bg/30')}
      />
      {list && (
        <datalist id={`${m.id}-${f}-list`}>
          {list.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </div>
  )
  return (
    <li className="rounded-lg border border-line bg-paper/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-mono text-[12px] text-faint">Medication {index + 1}</span>
        <Button variant="ghost" size="sm" onClick={onRemove} className="text-muted hover:text-alert">
          <Trash2 /> Remove
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-1">{field('name', 'Medication', undefined, 'Generic name')}</div>
        {field('dosage', 'Dose', undefined, 'e.g. 650 mg')}
        {field('frequency', 'Frequency', FREQUENCIES, 'e.g. 1-0-1')}
        {field('duration', 'Duration', DURATIONS, 'e.g. 5 days')}
        <div className="sm:col-span-2 lg:col-span-4">{field('instructions', 'Instructions', undefined, 'e.g. After food')}</div>
      </div>
      {(m.flags ?? []).length > 0 && (
        <div className="mt-3 space-y-1.5">
          {(m.flags ?? []).map((f) => (
            <div key={f.message} className="flex items-start justify-between gap-3">
              <FlagLine level={f.level} message={f.message} />
              {f.level === 'uncertain' && (
                <button onClick={() => onConfirm(f)} className="shrink-0 text-[12px] font-medium text-brand-700 hover:underline">
                  Mark confirmed
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </li>
  )
}

export function PrescriptionReviewPage() {
  const { consultationId = '' } = useParams()
  const db = useDB()
  const navigate = useNavigate()
  const toast = useToast()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  const rx = c?.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId) : undefined
  useDocumentTitle(patient ? `Prescription review · ${patient.name}` : 'Prescription review')
  const [editing, setEditing] = useState(false)
  const [approveOpen, setApproveOpen] = useState(false)
  const [ackFlags, setAckFlags] = useState(false)
  const [ackApprove, setAckApprove] = useState(false)
  const [backOpen, setBackOpen] = useState(false)
  const [reportId, setReportId] = useState<string>()
  const approvingRef = useRef(false)

  if (!c || !patient)
    return (
      <EmptyState
        icon={FileSignature}
        title="Prescription draft not found"
        action={
          <Link to="/app" className={buttonVariants({ size: 'sm', variant: 'secondary' })}>
            Back to overview
          </Link>
        }
      />
    )
  if (rx?.status === 'approved' && approvingRef.current) return null
  if (rx?.status === 'approved') return <Navigate to={`/app/prescriptions/${rx.id}`} replace />
  if (!rx || c.status !== 'rx-review') return <Navigate to={`/app/consultations/${c.id}`} replace />

  const save = (next: Prescription) => actions.upsertPrescription(next)
  const setMed = (id: string, field: MedField, value: string) =>
    save({ ...rx, medications: rx.medications.map((m) => (m.id === id ? recompute({ ...m, [field]: value }, patient, field) : m)) })
  const confirmFlag = (id: string, flag: MedicationFlag) =>
    save({ ...rx, medications: rx.medications.map((m) => (m.id === id ? { ...m, flags: (m.flags ?? []).filter((f) => f.message !== flag.message) } : m)) })
  const addMed = () => {
    const m: Medication = { id: uid('med'), name: '', dosage: '', frequency: '', duration: '', instructions: '' }
    save({ ...rx, medications: [...rx.medications, recompute(m, patient)] })
    setEditing(true)
  }
  const removeMed = (id: string) => save({ ...rx, medications: rx.medications.filter((m) => m.id !== id) })
  const setField = (k: 'diagnosis' | 'advice' | 'precautions' | 'followUp' | 'investigations', v: string) => save({ ...rx, [k]: v })

  const issues = prescriptionIssues(rx)
  const missingCount = issues.medFlags.filter((f) => f.level === 'missing').length
  const uncertain = issues.medFlags.filter((f) => f.level === 'uncertain')
  const alerts = issues.medFlags.filter((f) => f.level === 'alert')
  const diagnosisMissing = !rx.diagnosis.trim()
  const blocking = missingCount + (diagnosisMissing ? 1 : 0) + (rx.medications.length === 0 ? 1 : 0)
  const needsAck = uncertain.length + alerts.length > 0
  const canApprove = blocking === 0 && (!needsAck || ackFlags) && ackApprove

  const note = c.note
  const complaint = note?.sections.find((s) => s.key === 'chiefComplaint')?.content
  const exam = note?.sections.find((s) => s.key === 'examination')?.content

  const approve = () => {
    const final: Prescription = { ...rx, date: new Date().toISOString(), medications: rx.medications.map(({ flags: _f, ...m }) => m) }
    approvingRef.current = true
    actions.approvePrescription(rx.id, final)
    setApproveOpen(false)
    toast({ tone: 'ok', title: 'Prescription approved and saved', body: `Added to ${patient.name}’s record.` })
    navigate(`/app/prescriptions/${rx.id}?approved=1`)
  }

  const docField = (label: string, k: 'investigations' | 'advice' | 'precautions' | 'followUp', placeholder: string) =>
    editing ? (
      <div>
        <Label htmlFor={`rx-${k}`}>{label}</Label>
        <AutoTextarea id={`rx-${k}`} value={rx[k] ?? ''} onChange={(e) => setField(k, e.target.value)} placeholder={placeholder} className="text-[14px]" />
      </div>
    ) : (
      <div>
        <div className="eyebrow mb-1">{label}</div>
        {rx[k]?.trim() ? (
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">
            <Highlighted text={rx[k]!} />
          </p>
        ) : (
          <p className="text-[13.5px] text-faint">None</p>
        )}
      </div>
    )

  return (
    <div>
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setBackOpen(true)} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
            <ArrowLeft className="size-3.5" /> Clinical notes
          </button>
          <span className="h-4 w-px bg-line" aria-hidden="true" />
          <h1 className="text-[19px] font-semibold tracking-[-0.01em]">Prescription review</h1>
          <Badge tone="draft">Draft · not valid until approved</Badge>
        </div>
        <FlowStepper current={2} />
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Draft document */}
        <article className="relative overflow-hidden rounded-xl border border-line bg-surface shadow-soft" aria-label="Prescription draft">
          <div className="pointer-events-none absolute right-6 top-6 select-none rounded border-2 border-dashed border-warn-line px-3 py-1 font-mono text-[13px] font-semibold uppercase tracking-[0.2em] text-warn/70" aria-hidden="true">
            Draft
          </div>
          <div className="border-b border-line px-6 py-6 sm:px-8">
            <div className="eyebrow mb-3">Patient information</div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              {[
                ['Patient', patient.name],
                ['Patient ID', patient.id],
                ['Age / Sex', `${patient.age} y · ${patient.gender}`],
                ['Date', formatDate(new Date().toISOString())],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11.5px] text-muted">{k}</dt>
                  <dd className={cn('text-[14px] text-ink', k === 'Patient' && 'font-semibold', k === 'Patient ID' && 'font-mono text-[13px]')}>{v}</dd>
                </div>
              ))}
            </dl>
            {patient.allergies.length > 0 && (
              <div className="mt-4 flex items-center gap-1.5 text-[13px] font-medium text-alert">
                <ShieldAlert className="size-4" aria-hidden="true" /> Allergies on record: {patient.allergies.join(', ')}
              </div>
            )}
            <div className="mt-5">
              {editing ? (
                <>
                  <Label htmlFor="rx-dx">Diagnosis</Label>
                  <Input id="rx-dx" value={rx.diagnosis} onChange={(e) => setField('diagnosis', e.target.value)} placeholder="Provisional diagnosis or assessment" className={cn(diagnosisMissing && 'border-dashed border-alert-line bg-alert-bg/30')} />
                </>
              ) : (
                <>
                  <div className="eyebrow mb-1">Diagnosis</div>
                  {diagnosisMissing ? (
                    <FlagLine level="missing" message="No diagnosis was dictated. Cura does not infer one. Add it in Edit Prescription." />
                  ) : (
                    <p className="text-[15px] text-ink" data-testid="rx-diagnosis">
                      <Highlighted text={rx.diagnosis} />
                    </p>
                  )}
                  {!diagnosisMissing && rx.evidence && rx.evidence.length > 0 && (
                    <div className="mt-2">
                      <div className="text-[11.5px] font-medium text-muted">Why: evidence from this consultation and today’s reports</div>
                      <EvidenceChips
                        compact
                        className="!mt-1"
                        evidence={rx.evidence}
                        onCite={(e) =>
                          e.kind === 'lab' && db.labReports.some((r) => r.id === e.ref)
                            ? setReportId(e.ref)
                            : toast({ tone: 'info', title: e.kind === 'transcript' ? `Transcript line T${e.segIndex}` : e.ref, body: `“${e.quote}”${e.note ? ` · ${e.note}` : ''}` })
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Rx */}
          <div className="px-6 py-6 sm:px-8">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="display text-[34px] text-brand">Rx</h2>
              {editing && (
                <Button variant="subtle" size="sm" onClick={addMed}>
                  <Plus /> Add medication
                </Button>
              )}
            </div>
            {rx.medications.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center">
                <p className="text-[14px] text-ink-2">No medications were dictated in this consultation.</p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={addMed}>
                  <Plus /> Add medication
                </Button>
              </div>
            ) : editing ? (
              <ul className="space-y-3">
                {rx.medications.map((m, i) => (
                  <MedRowEdit key={m.id} m={m} index={i} onChange={(f, v) => setMed(m.id, f, v)} onRemove={() => removeMed(m.id)} onConfirm={(f) => confirmFlag(m.id, f)} />
                ))}
              </ul>
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,1.5fr)_0.8fr_1.3fr_0.8fr] gap-x-4 border-b border-line pb-2 text-[11.5px] font-medium text-muted sm:grid">
                  <span className="pl-6">Medication</span>
                  <span>Dose</span>
                  <span>Frequency</span>
                  <span>Duration</span>
                </div>
                <ul className="divide-y divide-dashed divide-line">
                  {rx.medications.map((m, i) => (
                    <MedRowView key={m.id} m={m} index={i} />
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Additional information */}
          <div className="grid gap-6 border-t border-line bg-paper/50 px-6 py-6 sm:grid-cols-2 sm:px-8">
            {rx.findings && (
              <div className="sm:col-span-2" data-testid="rx-findings">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="eyebrow">Key findings today</div>
                  <HighlightLegend />
                </div>
                <p className="text-[14px] leading-relaxed text-ink">
                  <Highlighted text={rx.findings} keys={false} />
                </p>
              </div>
            )}
            <div className="sm:col-span-2">
              <div className="eyebrow mb-1">Clinical notes</div>
              <p className="text-[14px] leading-relaxed text-ink">{complaint || 'No chief complaint recorded.'}</p>
              {exam && <p className="mt-1 whitespace-pre-wrap text-[13px] text-ink-2">{exam}</p>}
              <Link to="#" onClick={(e) => { e.preventDefault(); setBackOpen(true) }} className="mt-1 inline-block text-[12.5px] font-medium text-brand-700 hover:underline">
                Edit clinical notes
              </Link>
            </div>
            {docField('Investigations advised', 'investigations', 'e.g. CBC, Dengue NS1')}
            {docField('Advice', 'advice', 'e.g. Plenty of oral fluids')}
            {docField('Precautions', 'precautions', 'e.g. Return immediately if bleeding or breathlessness')}
            {docField('Follow-up', 'followUp', 'e.g. Follow up after 2 days with reports')}
          </div>

          {/* Final actions */}
          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-line bg-surface/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:px-8">
            <Button variant="secondary" size="lg" onClick={() => setEditing((e) => !e)}>
              {editing ? (
                <>
                  <Check /> Done editing
                </>
              ) : (
                <>
                  <Pencil /> Edit Prescription
                </>
              )}
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setAckFlags(false)
                setAckApprove(false)
                setApproveOpen(true)
              }}
              className="sm:min-w-[260px]"
            >
              <FileSignature /> Approve & Save Prescription
            </Button>
          </div>
        </article>

        {/* Review checklist */}
        <aside className="space-y-4 xl:sticky xl:top-6" aria-label="Review checklist">
          <section className="rounded-xl border border-line bg-surface p-5">
            <h2 className="text-[14px] font-semibold">Before you approve</h2>
            <ul className="mt-3 space-y-2.5 text-[13.5px]">
              <li className="flex items-start gap-2">
                {blocking ? <CircleDashed className="mt-0.5 size-4 shrink-0 text-alert" /> : <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />}
                <span className={blocking ? 'text-ink' : 'text-ink-2'}>
                  {blocking ? `${blocking} required detail${blocking === 1 ? '' : 's'} missing` : 'All required details present'}
                </span>
              </li>
              <li className="flex items-start gap-2">
                {alerts.length ? <ShieldAlert className="mt-0.5 size-4 shrink-0 text-alert" /> : <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />}
                <span className={alerts.length ? 'text-ink' : 'text-ink-2'}>{alerts.length ? `${alerts.length} allergy alert${alerts.length === 1 ? '' : 's'}` : 'No conflicts with recorded allergies'}</span>
              </li>
              <li className="flex items-start gap-2">
                {uncertain.length ? <HelpCircle className="mt-0.5 size-4 shrink-0 text-warn" /> : <Check className="mt-0.5 size-4 shrink-0 text-brand-600" />}
                <span className={uncertain.length ? 'text-ink' : 'text-ink-2'}>{uncertain.length ? `${uncertain.length} item${uncertain.length === 1 ? '' : 's'} to confirm` : 'Nothing marked uncertain'}</span>
              </li>
            </ul>
            {(blocking > 0 || needsAck) && (
              <div className="mt-4 space-y-2 border-t border-line pt-4">
                {diagnosisMissing && <FlagLine level="missing" message="Diagnosis is empty." />}
                {rx.medications.length === 0 && <FlagLine level="missing" message="No medications on the prescription." />}
                {issues.medFlags.map((f, i) => (
                  <FlagLine key={i} level={f.level} message={`${f.med}: ${f.message}`} />
                ))}
                {!editing && (
                  <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => setEditing(true)}>
                    <Pencil /> Resolve in Edit Prescription
                  </Button>
                )}
              </div>
            )}
          </section>
          <p className="px-1 text-[12px] leading-relaxed text-muted">
            Cura drafted this from the consultation transcript. Medication details that weren’t dictated are left empty and flagged, never filled in automatically.
          </p>
        </aside>
      </div>

      <ReportViewer report={reportId ? db.labReports.find((r) => r.id === reportId) : undefined} db={db} onClose={() => setReportId(undefined)} />

      {/* Approval */}
      <Dialog
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        title="Approve this prescription?"
        description={`Once approved, it becomes the final prescription for ${patient.name} and is saved to their record and clinical timeline.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproveOpen(false)}>
              Keep reviewing
            </Button>
            <Button onClick={approve} disabled={!canApprove}>
              <FileSignature /> Approve & Save
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-line bg-paper px-4 py-3 text-[13.5px]">
            <div className="font-medium text-ink">{rx.medications.length} medication{rx.medications.length === 1 ? '' : 's'}</div>
            <ul className="mt-1 space-y-0.5 text-ink-2">
              {rx.medications.map((m) => (
                <li key={m.id}>
                  {m.name || 'Unnamed'} {m.dosage} · {m.frequency.split(' (')[0]} · {m.duration}
                </li>
              ))}
            </ul>
          </div>
          {blocking > 0 && (
            <div className="rounded-lg border border-alert-line bg-alert-bg px-4 py-3 text-[13px] text-alert">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <X className="size-4" /> Resolve {blocking} missing detail{blocking === 1 ? '' : 's'} first
              </div>
              {diagnosisMissing && <div>Add a diagnosis.</div>}
              {rx.medications.length === 0 && <div>Add at least one medication.</div>}
              {issues.medFlags
                .filter((f) => f.level === 'missing')
                .map((f, i) => (
                  <div key={i}>
                    {f.med}: {f.message}
                  </div>
                ))}
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setApproveOpen(false)
                  setEditing(true)
                }}
              >
                <Pencil /> Edit Prescription
              </Button>
            </div>
          )}
          {blocking === 0 && needsAck && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-[13px] text-warn">
              <input type="checkbox" checked={ackFlags} onChange={(e) => setAckFlags(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span>
                I have reviewed the {alerts.length + uncertain.length} flagged item{alerts.length + uncertain.length === 1 ? '' : 's'}
                {alerts.length > 0 ? ', including the allergy alert,' : ''} and want to proceed.
              </span>
            </label>
          )}
          {blocking === 0 && (
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-4 py-3 text-[13.5px] text-ink">
              <input type="checkbox" checked={ackApprove} onChange={(e) => setAckApprove(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" data-autofocus />
              <span>
                I, <span className="font-medium">{rx.doctor.name}</span>, have reviewed this prescription and approve it as final.
              </span>
            </label>
          )}
        </div>
      </Dialog>

      <Dialog
        open={backOpen}
        onClose={() => setBackOpen(false)}
        title="Return to clinical notes?"
        description="The prescription draft will be rebuilt from the notes when you continue, so edits made here will be replaced."
        footer={
          <>
            <Button variant="secondary" onClick={() => setBackOpen(false)}>
              Stay here
            </Button>
            <Button
              onClick={() => {
                actions.patchConsultation(c.id, { status: 'notes-review' })
                navigate(`/app/consultations/${c.id}`)
              }}
            >
              Go to notes
            </Button>
          </>
        }
      />
    </div>
  )
}
