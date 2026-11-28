import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import type { CuraDB, Patient } from '@/types'
import { patientRecords } from '@/services/store'
import { PatientAvatar } from '../PatientAvatar'
import { formatShortDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

export function PatientContextPanel({ patient, db, className }: { patient: Patient; db: CuraDB; className?: string }) {
  const r = patientRecords(db, patient.id)
  const visits = r.consultations.filter((c) => c.status === 'completed').slice(0, 3)
  const bp = r.vitals.find((v) => v.systolic)
  const longTerm = new Map<string, string>()
  for (const rx of r.prescriptions.filter((p) => p.status === 'approved'))
    for (const m of rx.medications) if (/(week|month|continue)/i.test(m.duration) && !longTerm.has(m.name)) longTerm.set(m.name, `${m.name} ${m.dosage}`)
  const latestLab = r.labReports[0]
  const abnormal = latestLab?.tests.filter((t) => (t.high !== undefined && t.value > t.high) || (t.low !== undefined && t.value < t.low)) ?? []

  return (
    <aside className={cn('rounded-xl border border-line bg-surface', className)} aria-label="Patient context">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <PatientAvatar name={patient.name} id={patient.id} />
        <div className="min-w-0">
          <Link to={`/app/patients/${patient.id}`} className="block truncate text-[15px] font-semibold hover:underline">
            {patient.name}
          </Link>
          <div className="text-[12.5px] text-muted">
            <span className="font-mono">{patient.id}</span> · {patient.age} y · {patient.gender}
          </div>
        </div>
      </div>
      <div className="space-y-4 p-4 text-[13px]">
        <div>
          <div className="eyebrow mb-1.5 !text-[10px]">Allergies</div>
          {patient.allergies.length ? (
            patient.allergies.map((a) => (
              <div key={a} className="flex items-start gap-1.5 font-medium text-alert">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {a}
              </div>
            ))
          ) : (
            <div className="text-ink-2">No known drug allergies</div>
          )}
        </div>
        <div>
          <div className="eyebrow mb-1.5 !text-[10px]">Conditions</div>
          <div className="text-ink">{patient.conditions.join(', ') || <span className="text-muted">None recorded</span>}</div>
        </div>
        {longTerm.size > 0 && (
          <div>
            <div className="eyebrow mb-1.5 !text-[10px]">Long-term medications</div>
            <ul className="space-y-0.5 text-ink-2">
              {[...longTerm.values()].map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}
        {bp && (
          <div>
            <div className="eyebrow mb-1.5 !text-[10px]">Last BP</div>
            <div className="tabular text-ink">
              {bp.systolic}/{bp.diastolic} mmHg <span className="text-muted">· {formatShortDate(bp.date)}</span>
            </div>
          </div>
        )}
        {latestLab && (
          <div>
            <div className="eyebrow mb-1.5 !text-[10px]">Latest labs · {formatShortDate(latestLab.date)}</div>
            <div className="text-ink-2">{abnormal.length ? abnormal.map((t) => `${t.name} ${t.value} ${t.unit}`).join(' · ') : 'All within range'}</div>
          </div>
        )}
        {visits.length > 0 && (
          <div>
            <div className="eyebrow mb-1.5 !text-[10px]">Recent visits</div>
            <ul className="space-y-2">
              {visits.map((v) => (
                <li key={v.id} className="leading-snug">
                  <span className="tabular text-muted">{formatShortDate(v.date)}</span> <span className="text-ink">{v.chiefComplaint}</span>
                  <div className="text-[12px] text-muted">{v.diagnosis[0]}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  )
}
