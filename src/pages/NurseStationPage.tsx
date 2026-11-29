import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, FlaskConical, Send, Stethoscope } from 'lucide-react'
import type { LabTest } from '@/types'
import { useDB } from '@/services/store'
import { extract } from '@/services/clinicalEngine'
import { INVESTIGATIONS } from '@/services/lexicon'
import { deliverReport, pendingTests, reportTitle, sampleResultsFor } from '@/services/reports'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { Logo } from '@/components/Logo'
import { DemoBadge } from '@/components/DemoBadge'
import { Popover } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Label } from '@/components/ui/field'
import { SAMPLE_NURSE, SAMPLE_RESULTS } from '@/data/sampleReports'
import { formatTime } from '@/utils/dates'
import { isAbnormal } from '@/utils/labs'
import { cn } from '@/utils/cn'

/**
 * Nurse station (simulated device). A nurse picks the patient who is with the
 * doctor and hands over a report. It appears on the doctor's screen at once,
 * where the doctor can open it by voice ("Cura, report kholo").
 */
export function NurseStationPage() {
  useDocumentTitle('Nurse station')
  const db = useDB()
  const live = db.consultations.filter((c) => c.status === 'in-progress').sort((a, b) => b.date.localeCompare(a.date))
  const [cid, setCid] = useState<string>()
  const selected = live.find((c) => c.id === cid) ?? live[0]
  const patient = selected && db.patients.find((p) => p.id === selected.patientId)
  const orderedNow = useMemo(() => (selected ? extract(selected.transcript ?? []).investigations : []), [selected])
  const pending = selected ? pendingTests(selected.id, orderedNow) : []
  const [chosen, setChosen] = useState<string[]>([])
  const tests = chosen.length ? chosen : pending.filter((t) => SAMPLE_RESULTS[t])
  const [values, setValues] = useState<LabTest[]>()
  const [edited, setEdited] = useState(false)
  const [nurse, setNurse] = useState(SAMPLE_NURSE)
  const [sent, setSent] = useState<{ title: string; at: string }>()

  const fill = () => {
    setValues(sampleResultsFor(tests))
    setEdited(false)
  }
  const send = () => {
    if (!selected || !values?.length) return
    const r = deliverReport({ consultationId: selected.id, tests, results: values, by: nurse.trim() || 'Nurse', demo: !edited })
    setSent({ title: r.title, at: r.deliveredAt! })
    setValues(undefined)
    setChosen([])
  }
  const toggle = (t: string) => {
    const base = chosen.length ? chosen : tests
    setChosen(base.includes(t) ? base.filter((x) => x !== t) : [...base, t])
    setValues(undefined)
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Logo to="/app" />
            <span className="h-5 w-px bg-line" />
            <span className="text-[15px] font-semibold">Nurse station</span>
          </div>
          <Popover
            label="About this device"
            align="end"
            className="w-[300px]"
            trigger={({ open, toggle, id }) => (
              <button onClick={toggle} aria-expanded={open} aria-controls={id} className="rounded-full">
                <DemoBadge label="Simulated device" />
              </button>
            )}
          >
            <p className="text-[12.5px] leading-relaxed text-ink-2">Open this in a second tab or window on the same computer. Reports reach the doctor’s tab instantly. The prototype has no server, so other devices can’t connect yet.</p>
          </Popover>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-5 py-6">
        <AnimatePresence>
          {sent && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3 rounded-xl border border-brand-200 bg-ok-bg px-4 py-3 text-[14px] text-ok"
              role="status"
              data-testid="nurse-sent"
            >
              <CheckCircle2 className="size-5 shrink-0" />
              <span>
                <span className="font-semibold">{sent.title}</span> sent to the doctor at {formatTime(sent.at)}. It is on their screen now.
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {!selected || !patient ? (
          <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
            <Stethoscope className="mx-auto size-6 text-muted" />
            <h1 className="mt-3 text-[17px] font-semibold">No consultation in progress</h1>
            <p className="mx-auto mt-1 max-w-sm text-[14px] text-muted">
              When the doctor starts a consultation, the patient appears here so you can hand over their reports.
            </p>
            <Link to="/app" className="mt-4 inline-block text-[13.5px] font-medium text-brand-700 hover:underline">
              Open the doctor’s workspace
            </Link>
          </div>
        ) : (
          <>
            <section className="rounded-xl border border-line bg-surface p-5">
              <div className="eyebrow mb-2">With the doctor now</div>
              <div className="flex flex-wrap gap-2">
                {live.map((c) => {
                  const p = db.patients.find((x) => x.id === c.patientId)
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setCid(c.id)
                        setChosen([])
                        setValues(undefined)
                      }}
                      className={cn('rounded-lg border px-3 py-2 text-left text-[13.5px]', c.id === selected.id ? 'border-brand-600 bg-brand-50' : 'border-line hover:bg-paper')}
                    >
                      <div className="font-medium">{p?.name}</div>
                      <div className="text-[12px] text-muted">
                        {c.queueToken !== undefined ? `Token ${c.queueToken} · ` : ''}
                        {p?.id}
                      </div>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="rounded-xl border border-line bg-surface p-5">
              <h1 className="text-[16px] font-semibold">Hand over a report for {patient.name}</h1>
              <p className="mt-0.5 text-[13px] text-muted">Tests asked for at the last visit or in this consultation are listed first.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[...new Set([...pending, ...INVESTIGATIONS.map((i) => i.label)])]
                  .filter((t) => SAMPLE_RESULTS[t])
                  .map((t) => {
                    const on = tests.includes(t)
                    return (
                      <button
                        key={t}
                        onClick={() => toggle(t)}
                        aria-pressed={on}
                        className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px]', on ? 'border-brand-600 bg-brand-50 font-medium text-brand-900' : 'border-line text-ink-2 hover:bg-paper')}
                      >
                        <FlaskConical className="size-3.5" />
                        {t}
                        {pending.includes(t) && (
                          <Badge tone="warn" size="sm">
                            Pending
                          </Badge>
                        )}
                      </button>
                    )
                  })}
              </div>

              {!values ? (
                <Button className="mt-5" onClick={fill} disabled={!tests.length}>
                  Fill sample result
                </Button>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="overflow-hidden rounded-lg border border-line">
                    <table className="w-full text-[13.5px]">
                      <thead className="bg-paper text-left text-[11.5px] uppercase tracking-[0.06em] text-muted">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Test</th>
                          <th className="px-3 py-2 font-semibold">Result</th>
                          <th className="px-3 py-2 font-semibold">Unit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {values.map((t, i) => (
                          <tr key={t.name}>
                            <td className="px-3 py-2 font-medium">{t.name}</td>
                            <td className="px-3 py-2">
                              {t.qualitative ? (
                                <select
                                  className="field !h-8 !w-auto !py-0"
                                  value={t.qualitative}
                                  aria-label={`${t.name} result`}
                                  onChange={(e) => {
                                    setEdited(true)
                                    setValues(values.map((v, j) => (j === i ? { ...v, qualitative: e.target.value as 'Negative' | 'Positive' } : v)))
                                  }}
                                >
                                  <option>Negative</option>
                                  <option>Positive</option>
                                </select>
                              ) : (
                                <input
                                  type="number"
                                  className={cn('field !h-8 !w-32 !py-0', isAbnormal(t) && 'text-alert')}
                                  value={t.value}
                                  aria-label={`${t.name} value`}
                                  onChange={(e) => {
                                    setEdited(true)
                                    setValues(values.map((v, j) => (j === i ? { ...v, value: Number(e.target.value) } : v)))
                                  }}
                                />
                              )}
                            </td>
                            <td className="px-3 py-2 text-muted">{t.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="max-w-xs">
                    <Label htmlFor="nurse-name">Handed over by</Label>
                    <Input id="nurse-name" value={nurse} onChange={(e) => setNurse(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button size="lg" onClick={send} data-testid="nurse-send">
                      <Send /> Send {reportTitle(tests)} to the doctor
                    </Button>
                    <span className="text-[12px] text-muted">{edited ? 'Values entered at the nurse station.' : 'Sample values: marked as demo on the doctor’s screen.'}</span>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

      </main>
    </div>
  )
}
