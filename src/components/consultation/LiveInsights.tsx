import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Activity, FlaskConical, Pill, ShieldAlert, Stethoscope, CalendarClock, History, EyeOff } from 'lucide-react'
import type { CuraDB, Patient, TranscriptSegment } from '@/types'
import { allergyFlags, extract, formatVitals } from '@/services/clinicalEngine'
import { patientRecords } from '@/services/store'
import { formatShortDate } from '@/utils/dates'
import { direction, formatLabValue } from '@/utils/labs'
import { cn } from '@/utils/cn'

function Row({ icon: Icon, label, children }: { icon: typeof Activity; label: string; children: React.ReactNode }) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 py-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="text-[11.5px] font-medium text-muted">{label}</div>
        <div className="mt-0.5 text-[13.5px] leading-snug text-ink">{children}</div>
      </div>
    </motion.div>
  )
}

/** What Cura has recognised so far, recomputed from the transcript on every line. */
export function LiveInsights({ transcript, patient, db, consultationId }: { transcript: TranscriptSegment[]; patient: Patient; db: CuraDB; consultationId?: string }) {
  const x = useMemo(() => extract(transcript), [transcript])
  const vitals = formatVitals(x.vitals)
  const planMeds = x.meds.filter((m) => m.context !== 'history' && m.context !== 'stop' && m.context !== 'avoid')
  const historyMeds = x.meds.filter((m) => m.context === 'history')
  const alerts = planMeds.flatMap((m) => allergyFlags(m.def.name, patient).filter((f) => f.level === 'alert').map((f) => ({ med: m.def.name, msg: f.message })))
  const rx = patientRecords(db, patient.id).prescriptions.filter((p) => p.status === 'approved')
  const offTopic = transcript.filter((t) => t.kind !== 'command' && t.offTopic && !t.includeOverride).length
  const commands = transcript.filter((t) => t.kind === 'command').length
  // Reports handed over during this visit, once the doctor has opened them
  const reports = consultationId ? db.labReports.filter((r) => r.consultationId === consultationId && r.seen) : []
  const empty = !x.symptoms.length && !vitals && !x.meds.length && !x.investigations.length && !x.followUp && !reports.length

  if (empty)
    return (
      <p className="py-3 text-[13px] leading-relaxed text-muted">
        Nothing yet
      </p>
    )

  return (
    <div className="divide-y divide-line">
      {alerts.map((a) => (
        <div key={a.med} className="my-2 flex gap-2 rounded-md border border-alert-line bg-alert-bg px-3 py-2 text-[13px] text-alert">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">{a.med}:</span> {a.msg}
          </span>
        </div>
      ))}
      {x.symptoms.length > 0 && (
        <Row icon={Stethoscope} label="Symptoms">
          {x.symptoms.join(', ')}
          {x.complaintDuration && <span className="text-muted"> · {x.complaintDuration}</span>}
          {x.negatives.length > 0 && <div className="text-[12.5px] text-muted">Denies {x.negatives.join(', ').toLowerCase()}</div>}
        </Row>
      )}
      {vitals && (
        <Row icon={Activity} label="Vitals">
          <span className="tabular">{vitals}</span>
        </Row>
      )}
      {reports.map((r) => {
        const flagged = r.tests.filter((t) => direction(t) !== 'normal')
        const normal = r.tests.filter((t) => direction(t) === 'normal')
        return (
          <Row key={r.id} icon={FlaskConical} label={`From the report · ${r.title}`}>
            {flagged.map((t) => {
              const d = direction(t)
              const bad = d === 'low' || d === 'high' || d === 'positive'
              return (
                <div key={t.name}>
                  {t.name} <span className="tabular">{formatLabValue(t)}</span>
                  {!t.qualitative && <span className={cn('ml-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]', bad ? 'text-alert' : 'text-ok')}>{d}</span>}
                  {t.qualitative && <span className={cn('ml-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]', bad ? 'text-alert' : 'text-ok')}>{bad ? 'positive' : 'clear'}</span>}
                </div>
              )
            })}
            {normal.length > 0 && <div className="text-[12.5px] text-muted">Normal: {normal.map((t) => t.name).join(', ')}</div>}
          </Row>
        )
      })}
      {historyMeds.length > 0 && (
        <Row icon={History} label="Previous treatment mentioned">
          {historyMeds.map((m) => {
            const match = rx.find((p) => p.medications.some((pm) => pm.name === m.def.name))
            const med = match?.medications.find((pm) => pm.name === m.def.name)
            return (
              <div key={m.def.name}>
                {m.def.name}
                {match && med ? (
                  <span className="text-[12.5px] text-muted">
                    {' '}
                    · on record {formatShortDate(match.date)}: {med.dosage}, {med.duration}
                  </span>
                ) : (
                  <span className="text-[12.5px] text-muted"> · no matching record</span>
                )}
              </div>
            )
          })}
        </Row>
      )}
      {planMeds.length > 0 && (
        <Row icon={Pill} label="Medications">
          {planMeds.map((m) => (
            <div key={m.def.name}>
              {m.def.name}{' '}
              <span className="text-[12.5px] text-muted">{[m.dosage, m.frequency.split(' (')[0], m.duration].filter(Boolean).join(' · ') || 'details not yet stated'}</span>
            </div>
          ))}
        </Row>
      )}
      {x.investigations.length > 0 && (
        <Row icon={FlaskConical} label="Investigations">
          {x.investigations.join(', ')}
        </Row>
      )}
      {x.followUp && (
        <Row icon={CalendarClock} label="Follow-up">
          {x.followUp}
        </Row>
      )}
      {(offTopic > 0 || commands > 0) && (
        <div className="flex items-center gap-2 py-2.5 text-[12px] text-muted" data-testid="left-out">
          <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
          Left out of the note: {[offTopic && `${offTopic} small-talk line${offTopic === 1 ? '' : 's'}`, commands && `${commands} voice command${commands === 1 ? '' : 's'}`].filter(Boolean).join(', ')}
        </div>
      )}
    </div>
  )
}
