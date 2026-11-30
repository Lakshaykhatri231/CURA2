import { Link } from 'react-router-dom'
import { FileText, HeartPulse, Pill, Stethoscope } from 'lucide-react'
import type { CuraDB, Medication } from '@/types'
import { Sheet } from './ui/sheet'
import { Badge } from './ui/badge'
import { buttonVariants } from './ui/button'
import { formatDate, formatTime } from '@/utils/dates'
import { hasNotes } from '@/utils/consultation'

export type RecordRef = { kind: 'consultation' | 'prescription' | 'vitals'; id: string }

const TITLE = { consultation: 'Consultation', prescription: 'Prescription', vitals: 'Vitals' } as const
const ICON = { consultation: Stethoscope, prescription: Pill, vitals: HeartPulse } as const

/** One record from the patient's history, opened over the page. */
export function RecordSheet({ open, onClose, db }: { open?: RecordRef; onClose: () => void; db: CuraDB }) {
  const Icon = open ? ICON[open.kind] : FileText
  return (
    <Sheet open={!!open} onClose={onClose} side="right" title={open ? TITLE[open.kind] : ''} icon={<Icon className="size-4" />} testId="record-sheet">
      {open?.kind === 'consultation' && <ConsultationBody id={open.id} db={db} />}
      {open?.kind === 'prescription' && <PrescriptionBody id={open.id} db={db} />}
      {open?.kind === 'vitals' && <VitalsBody id={open.id} db={db} />}
    </Sheet>
  )
}

function When({ iso }: { iso: string }) {
  return (
    <div className="tabular text-[12.5px] text-muted">
      {formatDate(iso)} · {formatTime(iso)}
    </div>
  )
}

function Label({ children }: { children: string }) {
  return <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</div>
}

function Meds({ meds }: { meds: Medication[] }) {
  if (!meds.length) return <p className="text-[13.5px] text-muted">No medicines.</p>
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {meds.map((m) => (
        <li key={m.id} className="px-3.5 py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[14px] font-medium text-ink">{m.name}</span>
            <span className="shrink-0 text-[12px] text-muted">{m.duration}</span>
          </div>
          <div className="text-[12.5px] text-ink-2">
            {[m.dosage, m.frequency].filter(Boolean).join(' · ')}
          </div>
        </li>
      ))}
    </ul>
  )
}

function ConsultationBody({ id, db }: { id: string; db: CuraDB }) {
  const c = db.consultations.find((x) => x.id === id)
  if (!c) return <p className="p-5 text-[13.5px] text-muted">Not found</p>
  const rx = c.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId) : undefined
  return (
    <div className="space-y-6 p-5">
      <div>
        <When iso={c.date} />
        <h3 className="mt-1 text-[18px] font-semibold leading-snug tracking-[-0.01em] text-ink">{c.chiefComplaint}</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="outline" size="sm">
            {c.type}
          </Badge>
          {c.origin === 'cura' && (
            <Badge tone="brand" size="sm">
              Documented with Cura
            </Badge>
          )}
        </div>
      </div>
      {c.diagnosis.length > 0 && (
        <div>
          <Label>Diagnosis</Label>
          <div className="flex flex-wrap gap-1.5">
            {c.diagnosis.map((d) => (
              <span key={d} className="rounded-lg bg-sunken px-2.5 py-1 text-[13px] text-ink">
                {d}
              </span>
            ))}
          </div>
        </div>
      )}
      {c.summary && (
        <div>
          <Label>Summary</Label>
          <p className="text-[13.5px] leading-relaxed text-ink-2">{c.summary}</p>
        </div>
      )}
      {rx && (
        <div>
          <Label>Prescribed</Label>
          <Meds meds={rx.medications} />
        </div>
      )}
      {c.followUp && (
        <div>
          <Label>Follow-up</Label>
          <p className="text-[13.5px] text-ink-2">{c.followUp}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {hasNotes(c) && (
          <Link to={`/app/consultations/${c.id}/notes`} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            <FileText /> Clinical notes
          </Link>
        )}
        {rx && (
          <Link to={`/app/prescriptions/${rx.id}`} className={buttonVariants({ size: 'sm' })}>
            <Pill /> Open prescription
          </Link>
        )}
      </div>
    </div>
  )
}

function PrescriptionBody({ id, db }: { id: string; db: CuraDB }) {
  const rx = db.prescriptions.find((x) => x.id === id)
  if (!rx) return <p className="p-5 text-[13.5px] text-muted">Not found</p>
  const visit = db.consultations.find((c) => c.id === rx.consultationId || c.prescriptionId === rx.id)
  return (
    <div className="space-y-6 p-5">
      <div>
        <When iso={rx.approvedAt ?? rx.date} />
        <h3 className="mt-1 font-mono text-[15px] font-semibold text-ink">{rx.id}</h3>
        {rx.diagnosis && <p className="mt-1 text-[13.5px] text-ink-2">{rx.diagnosis}</p>}
      </div>
      <div>
        <Label>Medicines</Label>
        <Meds meds={rx.medications} />
      </div>
      {rx.advice && (
        <div>
          <Label>Advice</Label>
          <p className="text-[13.5px] text-ink-2">{rx.advice}</p>
        </div>
      )}
      {rx.followUp && (
        <div>
          <Label>Follow-up</Label>
          <p className="text-[13.5px] text-ink-2">{rx.followUp}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {visit && hasNotes(visit) && (
          <Link to={`/app/consultations/${visit.id}/notes`} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            <FileText /> Clinical notes
          </Link>
        )}
        <Link to={`/app/prescriptions/${rx.id}`} className={buttonVariants({ size: 'sm' })}>
          <Pill /> Open prescription
        </Link>
      </div>
    </div>
  )
}

function VitalsBody({ id, db }: { id: string; db: CuraDB }) {
  const v = db.vitals.find((x) => x.id === id)
  if (!v) return <p className="p-5 text-[13.5px] text-muted">Not found</p>
  const rows: [string, string | undefined][] = [
    ['Blood pressure', v.systolic ? `${v.systolic}/${v.diastolic} mmHg` : undefined],
    ['Pulse', v.pulse ? `${v.pulse} /min` : undefined],
    ['Temperature', v.tempF ? `${v.tempF} °F` : undefined],
    ['SpO₂', v.spo2 ? `${v.spo2} %` : undefined],
    ['Weight', v.weightKg ? `${v.weightKg} kg` : undefined],
  ]
  return (
    <div className="space-y-5 p-5">
      <When iso={v.date} />
      <div className="grid grid-cols-2 gap-2">
        {rows
          .filter(([, val]) => val)
          .map(([k, val]) => (
            <div key={k} className="rounded-xl bg-paper px-3.5 py-3">
              <div className="text-[11.5px] text-muted">{k}</div>
              <div className="tabular mt-0.5 text-[17px] font-semibold text-ink">{val}</div>
            </div>
          ))}
      </div>
      {v.recordedBy && <p className="text-[12.5px] text-muted">Recorded by {v.recordedBy}</p>}
    </div>
  )
}
