import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Pill } from 'lucide-react'
import type { Consultation, CuraDB, Patient } from '@/types'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, formatTime } from '@/utils/dates'

/**
 * The clinical note of a visit from the patient's file (not documented with
 * Cura, so it has no transcript to trace). Read-only, laid out like a Cura note.
 */
export function PastVisitNote({ c, patient, db }: { c: Consultation; patient: Patient; db: CuraDB }) {
  const rx = c.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId) : db.prescriptions.find((p) => p.consultationId === c.id)
  const v = db.vitals.find((x) => x.consultationId === c.id)
  const doctor = rx?.doctor

  const vitals = v
    ? [
        v.systolic && v.diastolic && `BP ${v.systolic}/${v.diastolic} mmHg`,
        v.pulse && `Pulse ${v.pulse}/min`,
        v.tempF && `Temp ${v.tempF}°F`,
        v.spo2 && `SpO₂ ${v.spo2}%`,
        v.weightKg && `Weight ${v.weightKg} kg`,
        v.fastingGlucose && `Fasting glucose ${v.fastingGlucose} mg/dL`,
      ].filter(Boolean)
    : []
  const tests = c.investigations?.length ? c.investigations : rx?.investigations ? [rx.investigations] : []
  const followUp = c.followUp || rx?.followUp

  const sections: { title: string; body: ReactNode }[] = []
  if (c.chiefComplaint) sections.push({ title: 'Chief Complaint', body: <p>{c.chiefComplaint}</p> })
  if (vitals.length || rx?.findings)
    sections.push({
      title: 'Examination',
      body: (
        <>
          {vitals.length > 0 && <p>{vitals.join(' · ')}</p>}
          {rx?.findings && <p className={vitals.length ? 'mt-1.5' : ''}>{rx.findings}</p>}
        </>
      ),
    })
  if (c.diagnosis.length || c.summary)
    sections.push({
      title: 'Assessment',
      body: (
        <>
          {c.diagnosis.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {c.diagnosis.map((d) => (
                <span key={d} className="rounded-lg bg-sunken px-2.5 py-1 text-[13.5px] text-ink">
                  {d}
                </span>
              ))}
            </div>
          )}
          {c.summary && <p>{c.summary}</p>}
        </>
      ),
    })
  if (tests.length) sections.push({ title: 'Investigations', body: <p>{tests.join(', ')}</p> })
  if (rx?.medications.length)
    sections.push({
      title: 'Treatment Plan',
      body: (
        <ul className="space-y-2">
          {rx.medications.map((m, i) => (
            <li key={`${m.name}-${i}`} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-ink">
                {m.name} {m.dosage}
              </span>
              <span className="text-ink-2">
                {[m.frequency, m.duration, m.instructions].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      ),
    })
  if (rx?.advice || rx?.precautions)
    sections.push({
      title: 'Advice',
      body: (
        <>
          {rx?.advice && <p>{rx.advice}</p>}
          {rx?.precautions && <p className={rx.advice ? 'mt-1.5' : ''}>{rx.precautions}</p>}
        </>
      ),
    })
  if (followUp) sections.push({ title: 'Follow-up', body: <p>{followUp}</p> })

  return (
    <div className="mx-auto max-w-[900px]">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link to={`/app/patients/${patient.id}`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {patient.name}
        </Link>
        {rx && (
          <Link to={`/app/prescriptions/${rx.id}`} className={buttonVariants({ size: 'sm' })} data-testid="open-prescription">
            <Pill /> Open prescription
          </Link>
        )}
      </div>

      <section className="rounded-2xl border border-line bg-surface shadow-soft" aria-label="Clinical note" data-testid="past-visit-note">
        <div className="border-b border-line px-6 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="outline">{c.type}</Badge>
            <span className="tabular text-[12.5px] text-muted">
              {formatDate(c.date)} · {formatTime(c.date)}
              {doctor ? ` · ${doctor.name}` : ''}
            </span>
          </div>
          <h1 className="display mt-4 text-[26px]">Clinical note for {patient.name}</h1>
        </div>
        <div className="divide-y divide-line px-6">
          {sections.map((s, i) => (
            <section key={s.title} className="py-5" aria-labelledby={`past-${i}`}>
              <div className="mb-2.5 flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-faint">{String(i + 1).padStart(2, '0')}</span>
                <h2 id={`past-${i}`} className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  {s.title}
                </h2>
              </div>
              <div className="text-[14.5px] leading-relaxed text-ink-2">{s.body}</div>
            </section>
          ))}
        </div>
      </section>
    </div>
  )
}
