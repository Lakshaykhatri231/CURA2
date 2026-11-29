import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, ChevronRight, FileText, FlaskConical, HeartPulse, Mic, Pill, ShieldAlert, Stethoscope, UserX } from 'lucide-react'
import { useDB, patientRecords, timeline } from '@/services/store'
import { startConsultation } from '@/services/consultations'
import { PatientAvatar } from '@/components/PatientAvatar'
import { HistoryAssistant } from '@/components/HistoryAssistant'
import { ClinicalTimeline } from '@/components/ClinicalTimeline'
import { TrendChart } from '@/components/TrendChart'
import { OpeningQuestions } from '@/components/consultation/OpeningQuestions'
import { openingQuestions } from '@/services/visitBriefing'
import { direction, formatLabValue, isAbnormal, referenceRange } from '@/utils/labs'
import { EmptyState } from '@/components/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatShortDate, relativeDays } from '@/utils/dates'
import { consultationHref, STATUS_LABEL } from '@/utils/consultation'
import { cn } from '@/utils/cn'
import type { VitalsRecord } from '@/types'

const TABS = [
  { key: 'timeline', label: 'Timeline', Icon: FileText },
  { key: 'consultations', label: 'Consultations', Icon: Stethoscope },
  { key: 'prescriptions', label: 'Prescriptions', Icon: Pill },
  { key: 'labs', label: 'Lab reports', Icon: FlaskConical },
  { key: 'vitals', label: 'Vitals', Icon: HeartPulse },
] as const
type TabKey = (typeof TABS)[number]['key']


function VitalStat({ label, value, unit, prev, date, lowerIsBetter }: { label: string; value?: string; unit: string; prev?: number; date?: string; lowerIsBetter?: boolean }) {
  const current = value ? Number(value.split('/')[0]) : undefined
  const delta = current !== undefined && prev !== undefined ? current - prev : undefined
  return (
    <div className="px-5 py-4">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="tabular text-[22px] font-semibold tracking-[-0.02em] text-ink">{value ?? '—'}</span>
        {value && <span className="text-[12px] text-muted">{unit}</span>}
      </div>
      <div className="mt-0.5 text-[11.5px] text-muted">
        {date ? formatShortDate(date) : 'Not recorded'}
        {delta !== undefined && delta !== 0 && (
          <span className={cn('ml-1.5 font-medium', lowerIsBetter ? (delta < 0 ? 'text-ok' : 'text-warn') : 'text-ink-2')}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(Math.round(delta * 10) / 10)} vs previous
          </span>
        )}
      </div>
    </div>
  )
}

export function PatientProfilePage() {
  const { patientId = '' } = useParams()
  const db = useDB()
  const navigate = useNavigate()
  const patient = db.patients.find((p) => p.id === patientId)
  useDocumentTitle(patient?.name ?? 'Patient')
  const [tab, setTab] = useState<TabKey>('timeline')
  const [highlight, setHighlight] = useState<string | null>(null)

  const [params] = useSearchParams()
  const focus = params.get('focus')
  useEffect(() => {
    if (!focus) return
    setHighlight(focus)
    const t = setTimeout(() => setHighlight(null), 3200)
    return () => clearTimeout(t)
  }, [focus])
  const records = useMemo(() => (patient ? patientRecords(db, patient.id) : undefined), [db, patient])
  const questions = useMemo(() => (patient ? openingQuestions(patient, db) : []), [db, patient])
  const events = useMemo(() => (patient ? timeline(db, patient.id) : []), [db, patient])

  if (!patient || !records) {
    return (
      <EmptyState
        icon={UserX}
        title="Patient not found"
        body="This record doesn’t exist in this browser’s demo data. It may have been removed by a reset."
        action={
          <Link to="/app/patients" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            Back to patients
          </Link>
        }
      />
    )
  }

  const inProgress = records.consultations.find((c) => c.status !== 'completed')
  const vitalsOf = (pick: (v: VitalsRecord) => number | undefined) => records.vitals.filter((v) => pick(v) !== undefined)
  const bp = vitalsOf((v) => v.systolic)
  const pulse = vitalsOf((v) => v.pulse)
  const weight = vitalsOf((v) => v.weightKg)
  const spo2 = vitalsOf((v) => v.spo2)

  const longTerm = new Map<string, { label: string; rxId: string; date: string }>()
  for (const rx of records.prescriptions.filter((p) => p.status === 'approved'))
    for (const m of rx.medications)
      if (/(week|month|continue)/i.test(m.duration) && !longTerm.has(m.name)) longTerm.set(m.name, { label: `${m.name} ${m.dosage}`, rxId: rx.id, date: rx.date })

  const onStart = () => navigate(`/app/consultations/${startConsultation(patient.id)}`)
  const onSource = (id: string) => {
    setTab('timeline')
    setHighlight(id)
    setTimeout(() => setHighlight(null), 2200)
  }
  const bpChart = {
    title: 'Blood pressure',
    unit: 'mmHg',
    series: [
      { key: 'systolic', label: 'Systolic', color: '#0f7b5f' },
      { key: 'diastolic', label: 'Diastolic', color: '#c86a1e' },
    ],
    data: [...bp].reverse().map((v) => ({ date: v.date, label: formatShortDate(v.date), systolic: v.systolic!, diastolic: v.diastolic! })),
  }

  return (
    <div>
      <nav className="mb-5 flex items-center gap-1.5 text-[13px] text-muted" aria-label="Breadcrumb">
        <Link to="/app/patients" className="hover:text-ink">
          Patients
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <span className="text-ink-2">{patient.name}</span>
      </nav>

      {/* Patient header */}
      <header className="flex flex-col gap-6 border-b border-line pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-5">
          <PatientAvatar name={patient.name} id={patient.id} size="lg" />
          <div>
            <h1 className="display text-[40px] sm:text-[46px]">{patient.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-ink-2">
              <span className="font-mono text-[12.5px] text-muted">{patient.id}</span>
              <span>
                {patient.age} years · {patient.gender}
              </span>
              <span>Blood group {patient.bloodGroup}</span>
              <span>{patient.city}</span>
              <span className="text-muted">{patient.phone}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
          {inProgress ? (
            <Link to={consultationHref(inProgress)} className={buttonVariants({ size: 'lg' })}>
              <Mic /> Resume consultation
            </Link>
          ) : (
            <Button size="lg" onClick={onStart} className="min-w-[220px]">
              <Mic /> Start Consultation
            </Button>
          )}
        </div>
      </header>

      {inProgress && (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-dashed border-warn-line bg-warn-bg px-4 py-3 text-[13.5px] text-warn">
          <span>
            <span className="font-semibold">{STATUS_LABEL[inProgress.status]}</span>, started {relativeDays(inProgress.date).toLowerCase()}. It will be added to the record once you approve it.
          </span>
          <Link to={consultationHref(inProgress)} className="inline-flex shrink-0 items-center gap-1 font-medium hover:underline">
            Continue <ArrowRight className="size-3.5" />
          </Link>
        </div>
      )}

      {/* Clinical essentials */}
      <section className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <div className="eyebrow mb-2">Allergies</div>
              {patient.allergies.length ? (
                <ul className="space-y-1">
                  {patient.allergies.map((a) => (
                    <li key={a} className="flex items-start gap-1.5 text-[14px] font-medium text-alert">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {a}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14px] text-ink-2">No known drug allergies</p>
              )}
            </div>
            <div>
              <div className="eyebrow mb-2">Existing conditions</div>
              {patient.conditions.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {patient.conditions.map((c) => (
                    <span key={c} className="rounded-[5px] bg-sunken px-2 py-0.5 text-[13px] text-ink">
                      {c}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-muted">None recorded</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <div className="eyebrow mb-2">Long-term medications</div>
              {longTerm.size ? (
                <div className="flex flex-wrap gap-1.5">
                  {[...longTerm.values()].map((m) => (
                    <Link key={m.label} to={`/app/prescriptions/${m.rxId}`} className="rounded-[5px] border border-line px-2 py-0.5 text-[13px] text-ink-2 hover:border-brand-200 hover:bg-brand-50" title={`From ${m.rxId}, ${formatDate(m.date)}`}>
                      {m.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-muted">None on record</p>
              )}
            </div>
            {patient.notes && (
              <div className="sm:col-span-2">
                <div className="eyebrow mb-1.5">Clinical notes</div>
                <p className="text-[13.5px] text-ink-2">{patient.notes}</p>
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface [&>*:nth-child(2)]:border-t-0 [&>*:nth-child(3)]:border-l-0">
          <VitalStat label="Blood pressure" value={bp[0] ? `${bp[0].systolic}/${bp[0].diastolic}` : undefined} unit="mmHg" date={bp[0]?.date} prev={bp[1]?.systolic} lowerIsBetter />
          <VitalStat label="Pulse" value={pulse[0]?.pulse?.toString()} unit="/min" date={pulse[0]?.date} prev={pulse[1]?.pulse} />
          <VitalStat label="Weight" value={weight[0]?.weightKg?.toString()} unit="kg" date={weight[0]?.date} prev={weight[1]?.weightKg} />
          <VitalStat label="SpO₂" value={spo2[0]?.spo2?.toString()} unit="%" date={spo2[0]?.date} />
        </div>
      </section>

      {/* History + assistant */}
      <div className="mt-8 grid items-start gap-8 xl:grid-cols-[1fr_440px]">
        <section aria-label="Medical history">
          <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
            {TABS.map((t) => {
              const count =
                t.key === 'consultations'
                  ? records.consultations.filter((c) => c.status === 'completed').length
                  : t.key === 'prescriptions'
                    ? records.prescriptions.filter((p) => p.status === 'approved').length
                    : t.key === 'labs'
                      ? records.labReports.length
                      : t.key === 'vitals'
                        ? records.vitals.length
                        : undefined
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13.5px] transition-colors',
                    tab === t.key ? 'border-brand font-medium text-ink' : 'border-transparent text-muted hover:text-ink-2',
                  )}
                >
                  <t.Icon className="size-3.5" aria-hidden="true" />
                  {t.label}
                  {count !== undefined && <span className="tabular text-[11.5px] text-faint">{count}</span>}
                </button>
              )
            })}
          </div>

          {tab === 'timeline' &&
            (events.length ? (
              <ClinicalTimeline events={events} db={db} highlightId={highlight} />
            ) : (
              <EmptyState
                icon={FileText}
                title="No history yet"
                body="Records appear here after the first consultation is approved."
                action={
                  <Button size="sm" onClick={onStart}>
                    <Mic /> Start Consultation
                  </Button>
                }
              />
            ))}

          {tab === 'consultations' && (
            <ul className="space-y-3">
              {records.consultations.filter((c) => c.status === 'completed').length === 0 && <EmptyState icon={Stethoscope} title="No consultations yet" />}
              {records.consultations
                .filter((c) => c.status === 'completed')
                .map((c) => (
                  <li key={c.id} className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-ink">{formatDate(c.date)}</span>
                        <Badge tone="outline" size="sm">
                          {c.type}
                        </Badge>
                        {c.origin === 'cura' && (
                          <Badge tone="brand" size="sm">
                            Documented with Cura
                          </Badge>
                        )}
                      </div>
                      {c.prescriptionId && (
                        <Link to={`/app/prescriptions/${c.prescriptionId}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700 hover:underline">
                          {c.prescriptionId} <ArrowUpRight className="size-3" />
                        </Link>
                      )}
                    </div>
                    <div className="mt-2 text-[14.5px] font-medium">{c.chiefComplaint}</div>
                    <div className="mt-0.5 text-[13px] text-ink-2">{c.diagnosis.join(' · ') || 'Diagnosis not recorded'}</div>
                    {c.summary && <p className="mt-2 text-[13px] leading-relaxed text-muted">{c.summary}</p>}
                    {c.followUp && <p className="mt-2 text-[12.5px] text-ink-2">Follow-up: {c.followUp}</p>}
                  </li>
                ))}
            </ul>
          )}

          {tab === 'prescriptions' && (
            <ul className="space-y-3">
              {records.prescriptions.filter((p) => p.status === 'approved').length === 0 && <EmptyState icon={Pill} title="No prescriptions yet" />}
              {records.prescriptions
                .filter((p) => p.status === 'approved')
                .map((rx) => (
                  <li key={rx.id} className="rounded-lg border border-line bg-surface">
                    <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                      <div className="text-[13px]">
                        <span className="font-medium text-ink">{formatDate(rx.date)}</span>
                        <span className="ml-2 font-mono text-[11.5px] text-muted">{rx.id}</span>
                      </div>
                      <Link to={`/app/prescriptions/${rx.id}`} className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700 hover:underline">
                        Open <ArrowUpRight className="size-3" />
                      </Link>
                    </div>
                    <table className="w-full text-[13px]">
                      <tbody className="divide-y divide-line">
                        {rx.medications.map((m) => (
                          <tr key={m.id}>
                            <td className="px-4 py-2 font-medium text-ink">{m.name}</td>
                            <td className="px-2 py-2 text-ink-2">{m.dosage}</td>
                            <td className="hidden px-2 py-2 text-ink-2 sm:table-cell">{m.frequency}</td>
                            <td className="px-4 py-2 text-right text-muted">{m.duration}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </li>
                ))}
            </ul>
          )}

          {tab === 'labs' && (
            <ul className="space-y-3">
              {records.labReports.length === 0 && <EmptyState icon={FlaskConical} title="No lab reports on record" />}
              {records.labReports.map((l) => (
                <li key={l.id} className="overflow-hidden rounded-lg border border-line bg-surface">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                    <div>
                      <div className="text-[13.5px] font-medium">{l.title}</div>
                      <div className="text-[12px] text-muted">
                        {formatDate(l.date)} · {l.lab}
                      </div>
                    </div>
                    <span className="flex items-center gap-2">
                      {l.deliveredBy && (
                        <Badge tone="info" size="sm">
                          From {l.deliveredBy}
                        </Badge>
                      )}
                      {l.demo && (
                        <Badge tone="draft" size="sm">
                          Sample result
                        </Badge>
                      )}
                      <span className="font-mono text-[11.5px] text-faint">{l.id}</span>
                    </span>
                  </div>
                  <table className="w-full text-[13px]">
                    <thead className="text-left text-[11.5px] text-muted">
                      <tr>
                        <th className="px-4 py-1.5 font-medium">Test</th>
                        <th className="px-2 py-1.5 text-right font-medium">Result</th>
                        <th className="px-4 py-1.5 text-right font-medium">Reference</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {l.tests.map((t) => (
                        <tr key={t.name}>
                          <td className="px-4 py-1.5 text-ink-2">{t.name}</td>
                          <td className={cn('tabular px-2 py-1.5 text-right', isAbnormal(t) ? 'font-semibold text-alert' : t.qualitative ? 'font-semibold text-ok' : 'text-ink')}>
                            {formatLabValue(t)}
                            {isAbnormal(t) && !t.qualitative && <span className="ml-1 text-[10.5px] uppercase">{direction(t) === 'high' ? 'H' : 'L'}</span>}
                          </td>
                          <td className="tabular px-4 py-1.5 text-right text-muted">{referenceRange(t)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </li>
              ))}
            </ul>
          )}

          {tab === 'vitals' && (
            <div className="space-y-4">
              {bp.length > 1 && <TrendChart spec={bpChart} height={220} />}
              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead className="bg-paper text-left text-[11.5px] text-muted">
                    <tr>
                      <th className="px-4 py-2 font-medium">Date</th>
                      <th className="px-2 py-2 text-right font-medium">BP</th>
                      <th className="px-2 py-2 text-right font-medium">Pulse</th>
                      <th className="px-2 py-2 text-right font-medium">Temp</th>
                      <th className="px-2 py-2 text-right font-medium">SpO₂</th>
                      <th className="px-2 py-2 text-right font-medium">Weight</th>
                      <th className="px-4 py-2 font-medium">Recorded by</th>
                    </tr>
                  </thead>
                  <tbody className="tabular divide-y divide-line">
                    {records.vitals.map((v) => (
                      <tr key={v.id}>
                        <td className="px-4 py-1.5 text-ink">{formatDate(v.date)}</td>
                        <td className="px-2 py-1.5 text-right">{v.systolic ? `${v.systolic}/${v.diastolic}` : '—'}</td>
                        <td className="px-2 py-1.5 text-right">{v.pulse ?? '—'}</td>
                        <td className="px-2 py-1.5 text-right">{v.tempF ? `${v.tempF}°F` : '—'}</td>
                        <td className="px-2 py-1.5 text-right">{v.spo2 ? `${v.spo2}%` : '—'}</td>
                        <td className="px-2 py-1.5 text-right">{v.weightKg ? `${v.weightKg} kg` : '—'}</td>
                        <td className="px-4 py-1.5 font-sans text-[12px] text-muted">{v.recordedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {records.vitals.length === 0 && <EmptyState icon={HeartPulse} title="No vitals recorded" />}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-5 xl:sticky xl:top-6">
          {!inProgress && <OpeningQuestions questions={questions.slice(0, 3)} storageKey={`cura.asked.profile.${patient.id}`} onSource={onSource} />}
          <HistoryAssistant key={patient.id} patient={patient} db={db} onSource={onSource} />
        </div>
      </div>
    </div>
  )
}
