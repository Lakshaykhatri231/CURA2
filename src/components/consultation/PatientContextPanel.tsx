import { Link } from 'react-router-dom'
import { Activity, FlaskConical, Pill, ShieldAlert } from 'lucide-react'
import type { CuraDB, Patient } from '@/types'
import { patientRecords } from '@/services/store'
import { currentTreatment, underTreatmentFor } from '@/services/visitBriefing'
import { PatientAvatar } from '../PatientAvatar'
import { formatShortDate, relativeDays } from '@/utils/dates'
import { formatLabValue, isAbnormal } from '@/utils/labs'
import { cn } from '@/utils/cn'

function since(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000))
  if (days >= 60) return `${Math.round(days / 30)} months`
  if (days >= 14) return `${Math.round(days / 7)} weeks`
  return `${days} days`
}

/** Share of a course already taken: 0 to 1 */
function progress(sinceIso: string, endIso?: string) {
  if (!endIso) return 1
  const a = new Date(sinceIso).getTime()
  const b = new Date(endIso).getTime()
  return Math.min(1, Math.max(0, (Date.now() - a) / Math.max(1, b - a)))
}

function Heading({ icon: Icon, children }: { icon: typeof Pill; children: string }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">
      <Icon className="size-3.5" aria-hidden="true" /> {children}
    </h3>
  )
}

/** Past history and medication: what the doctor needs before the first question. */
export function PatientContextPanel({ patient, db, className }: { patient: Patient; db: CuraDB; className?: string }) {
  const r = patientRecords(db, patient.id)
  const visits = r.consultations.filter((c) => c.status === 'completed').slice(0, 4)
  const bp = r.vitals.find((v) => v.systolic)
  const treatment = currentTreatment(patient, db)
  const under = underTreatmentFor(patient, db)
  const latestLab = r.labReports[0]
  const abnormal = latestLab?.tests.filter(isAbnormal) ?? []

  return (
    <aside className={cn('overflow-hidden rounded-2xl border border-line bg-surface', className)} aria-label="Past history and medication">
      <div className="flex items-center gap-3 p-4">
        <PatientAvatar name={patient.name} id={patient.id} />
        <div className="min-w-0">
          <Link to={`/app/patients/${patient.id}`} className="block truncate text-[15px] font-semibold hover:underline">
            {patient.name}
          </Link>
          <div className="text-[12.5px] text-muted">
            {patient.age} y · {patient.gender} · <span className="font-mono">{patient.id}</span>
          </div>
        </div>
      </div>

      {patient.allergies.length > 0 && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-xl bg-alert-bg px-3 py-2.5 text-[13px] text-alert">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.1em]">Allergy</div>
            <div className="font-medium">{patient.allergies.join(', ')}</div>
          </div>
        </div>
      )}

      {patient.conditions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-4">
          {patient.conditions.map((c) => (
            <span key={c} className="rounded-full border border-line bg-paper px-2.5 py-1 text-[12px] text-ink-2">
              {c}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-5 border-t border-line p-4 text-[13px]">
        {(treatment.length > 0 || under) && (
          <section data-testid="current-treatment">
            <Heading icon={Pill}>Medication</Heading>
            <ul className="space-y-2">
              {treatment.map((m) => {
                const ongoing = m.status === 'ongoing'
                return (
                  <li key={m.name} className={cn('rounded-xl border px-3 py-2.5', ongoing ? 'border-line bg-surface' : 'border-dashed border-line bg-paper')}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={cn('font-semibold', ongoing ? 'text-ink' : 'text-muted')}>{m.name}</span>
                      <span className="shrink-0 font-mono text-[11.5px] text-ink-2">{m.dosage}</span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span>{m.frequency.replace(/\s*\(.*\)/, '')}</span>
                      <span className={ongoing ? 'text-ok' : ''}>{ongoing ? (m.longTerm ? `for ${since(m.since)}` : 'short course') : `ended ${relativeDays(m.endsAt!).toLowerCase()}`}</span>
                    </div>
                    {ongoing && !m.longTerm && (
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-sunken">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${progress(m.since, m.endsAt) * 100}%` }} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {under && <p className="mt-2 text-[12px] leading-snug text-muted">For {under.diagnoses.join('; ').toLowerCase()}</p>}
          </section>
        )}

        {(bp || latestLab) && (
          <section>
            <Heading icon={Activity}>Last readings</Heading>
            <div className="grid grid-cols-2 gap-2">
              {bp && (
                <div className="rounded-xl bg-paper px-3 py-2">
                  <div className="text-[11px] text-muted">BP · {formatShortDate(bp.date)}</div>
                  <div className="tabular mt-0.5 text-[15px] font-semibold text-ink">
                    {bp.systolic}/{bp.diastolic}
                  </div>
                </div>
              )}
              {latestLab && (
                <div className={cn('rounded-xl px-3 py-2', abnormal.length ? 'bg-alert-bg' : 'bg-ok-bg')}>
                  <div className="text-[11px] text-muted">Labs · {formatShortDate(latestLab.date)}</div>
                  <div className={cn('mt-0.5 text-[12.5px] font-semibold leading-snug', abnormal.length ? 'text-alert' : 'text-ok')}>
                    {abnormal.length ? abnormal.slice(0, 2).map((t) => `${t.name.replace(/ count| cholesterol/i, '')} ${formatLabValue(t)}`).join(', ') : 'All in range'}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {visits.length > 0 && (
          <section>
            <Heading icon={FlaskConical}>Past visits</Heading>
            <ol className="relative space-y-3 pl-4">
              <span className="absolute bottom-1 left-[3px] top-1.5 w-px bg-line" aria-hidden="true" />
              {visits.map((v, i) => (
                <li key={v.id} className="relative leading-snug">
                  <span className={cn('absolute -left-4 top-1.5 size-[7px] rounded-full ring-2 ring-surface', i === 0 ? 'bg-brand-600' : 'bg-line-strong')} aria-hidden="true" />
                  <div className="tabular text-[11.5px] text-muted">
                    {formatShortDate(v.date)} · {relativeDays(v.date).toLowerCase()}
                  </div>
                  <div className="text-ink">{v.chiefComplaint}</div>
                  {v.diagnosis[0] && <div className="text-[12px] text-muted">{v.diagnosis[0]}</div>}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </aside>
  )
}
