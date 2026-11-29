import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import type { CuraDB, Patient } from '@/types'
import { patientRecords } from '@/services/store'
import { currentTreatment, underTreatmentFor } from '@/services/visitBriefing'
import { PatientAvatar } from '../PatientAvatar'
import { Highlighted } from '../Highlighted'
import { formatShortDate, relativeDays } from '@/utils/dates'
import { formatLabValue, isAbnormal } from '@/utils/labs'
import { cn } from '@/utils/cn'

function since(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000))
  if (days >= 14) return `${Math.round(days / 7)} wks`
  return `${days} d`
}

function ends(iso?: string) {
  if (!iso) return ''
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000)
  if (days < 0) return `ended ${relativeDays(iso)}`
  if (days === 0) return 'ends today'
  return `${days} d left`
}

export function PatientContextPanel({ patient, db, className }: { patient: Patient; db: CuraDB; className?: string }) {
  const r = patientRecords(db, patient.id)
  const visits = r.consultations.filter((c) => c.status === 'completed').slice(0, 3)
  const bp = r.vitals.find((v) => v.systolic)
  const treatment = currentTreatment(patient, db)
  const under = underTreatmentFor(patient, db)
  const latestLab = r.labReports[0]
  const abnormal = latestLab?.tests.filter(isAbnormal) ?? []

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
        {(treatment.length > 0 || under) && (
          <div data-testid="current-treatment">
            <div className="eyebrow mb-1.5 !text-[10px]">Current treatment</div>
            {under && (
              <div className="mb-2 text-[12.5px] leading-snug text-ink-2">
                Under treatment for <Highlighted text={under.diagnoses.join('; ')} keys={false} />
              </div>
            )}
            <ul className="space-y-1.5">
              {treatment.map((m) => (
                <li key={m.name} className="leading-snug">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cn('font-medium', m.status === 'ended' ? 'text-muted' : 'text-ink')}>
                      {m.name} <span className="font-normal text-ink-2">{m.dosage}</span>
                    </span>
                    <span className={cn('shrink-0 text-[11px]', m.status === 'ongoing' ? 'text-ok' : 'text-faint')}>{m.status === 'ongoing' ? (m.longTerm ? `since ${since(m.since)}` : ends(m.endsAt)) : ends(m.endsAt)}</span>
                  </div>
                  <div className="text-[11.5px] text-muted">
                    {m.frequency}
                    {m.status === 'ended' && ' · last course'}
                  </div>
                </li>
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
            <div className="text-ink-2">{abnormal.length ? abnormal.map((t) => `${t.name} ${formatLabValue(t)}`).join(' · ') : 'All within range'}</div>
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
