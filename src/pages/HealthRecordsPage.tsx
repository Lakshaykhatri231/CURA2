import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CloudUpload, FileJson, Info, Landmark, Loader2, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { SyncRecord } from '@/types'
import { useDB } from '@/services/store'
import { SIMULATION_NOTICE, syncToNationalRecord } from '@/services/healthSync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/EmptyState'
import { Popover } from '@/components/ui/popover'
import { formatDate, formatTime } from '@/utils/dates'

export function HealthRecordsPage() {
  useDocumentTitle('Health record sync')
  const db = useDB()
  const [open, setOpen] = useState<SyncRecord>()
  const [backfill, setBackfill] = useState<{ done: number; total: number }>()
  const log = db.syncLog
  const synced = new Set(log.map((r) => `${r.kind}:${r.refId}`))
  const unsynced = [
    ...db.consultations.filter((c) => c.status === 'completed' && !synced.has(`consultation:${c.id}`)).map((c) => ({ kind: 'consultation' as const, id: c.id })),
    ...db.labReports.filter((l) => !synced.has(`lab:${l.id}`)).map((l) => ({ kind: 'lab' as const, id: l.id })),
  ]
  const patients = new Set(log.map((r) => r.patientId))
  const bytes = log.reduce((n, r) => n + r.bytes, 0)

  const runBackfill = async () => {
    const items = unsynced
    setBackfill({ done: 0, total: items.length })
    for (const [i, it] of items.entries()) {
      await syncToNationalRecord(it.kind, it.id)
      await new Promise((r) => setTimeout(r, 120))
      setBackfill({ done: i + 1, total: items.length })
    }
    setTimeout(() => setBackfill(undefined), 1200)
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="eyebrow">ABDM-style</p>
            <Popover
              label="About this simulation"
              align="start"
              className="w-[340px]"
              trigger={({ open, toggle, id }) => (
                <button onClick={toggle} aria-expanded={open} aria-controls={id} className="inline-flex items-center gap-1 rounded-full border border-dashed border-warn-line bg-warn-bg px-2 py-0.5 text-[11px] font-medium text-warn" data-testid="sim-notice">
                  <TriangleAlert className="size-3" aria-hidden="true" /> Simulated
                  <Info className="size-3 opacity-70" aria-hidden="true" />
                </button>
              )}
            >
              <div className="space-y-2 text-[12.5px] leading-relaxed text-ink-2">
                <p>Each approved consultation and report is packed as a FHIR document, encrypted, hashed and sent to the patient’s national record through their ABHA number.</p>
                <p className="text-warn">{SIMULATION_NOTICE} ABHA numbers here are fictional. Encryption and hashing run in your browser; nothing leaves this device.</p>
              </div>
            </Popover>
          </div>
          <h1 className="display mt-2 text-[44px]">Health record sync</h1>
        </div>
        <Button onClick={runBackfill} disabled={!unsynced.length || !!backfill} variant="secondary">
          {backfill ? <Loader2 className="animate-spin" /> : <CloudUpload />}
          {backfill ? `Syncing ${backfill.done}/${backfill.total}` : unsynced.length ? `Sync ${unsynced.length} older records` : 'Everything is synced'}
        </Button>
      </header>

      <dl className="grid grid-cols-2 gap-y-6 rounded-xl border border-line bg-surface py-5 md:grid-cols-4">
        {[
          { label: 'Records synced', value: log.length },
          { label: 'Patients linked', value: patients.size },
          { label: 'Waiting to sync', value: unsynced.length },
          { label: 'Encrypted payload', value: `${(bytes / 1024).toFixed(1)} KB` },
        ].map((m, i) => (
          <div key={m.label} className={`flex flex-col justify-between border-line px-6 ${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'md:border-l' : ''}`}>
            <dt className="text-[12.5px] text-muted">{m.label}</dt>
            <dd className="tabular mt-1 text-[30px] font-semibold tracking-[-0.02em]">{m.value}</dd>
          </div>
        ))}
      </dl>

      {log.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState icon={Landmark} title="Nothing synced yet" body="Approve a prescription, or have the nurse send a report, and it appears here." />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[620px] text-[13.5px]" data-testid="sync-table">
            <thead className="border-b border-line bg-paper text-left text-[11.5px] uppercase tracking-[0.06em] text-muted">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Synced</th>
                <th className="px-4 py-2.5 font-semibold">Patient · demo ABHA</th>
                <th className="px-4 py-2.5 font-semibold">Record</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {log.map((r, i) => {
                const p = db.patients.find((x) => x.id === r.patientId)
                return (
                  <motion.tr key={r.id} initial={i === 0 ? { backgroundColor: 'rgba(230,241,234,1)' } : false} animate={{ backgroundColor: 'rgba(230,241,234,0)' }} transition={{ duration: 2 }}>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-2">
                      {formatDate(r.at)} <span className="text-muted">{formatTime(r.at)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/app/patients/${r.patientId}`} className="font-medium hover:underline">
                        {p?.name}
                      </Link>
                      <div className="font-mono text-[11.5px] text-muted">{p?.abha}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.kind === 'lab' ? 'info' : 'brand'} size="sm">
                        {r.kind === 'lab' ? 'Diagnostic report' : 'OP consultation'}
                      </Badge>
                      <div className="mt-0.5 font-mono text-[11.5px] text-muted">{r.refId}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ok">
                        <ShieldCheck className="size-3.5" /> Acknowledged
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>
                        <FileJson /> View bundle
                      </Button>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!open} onClose={() => setOpen(undefined)} title={open ? `FHIR bundle · ${open.bundleId}` : ''} description="What would be shared with the patient’s health record (simulated)." className="max-w-3xl">
        {open && (
          <dl className="mb-3 grid gap-2 text-[12px] sm:grid-cols-2">
            <div className="rounded-lg bg-paper px-3 py-2">
              <dt className="text-muted">Acknowledgement</dt>
              <dd className="font-mono text-ok">{open.ackId}</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-paper px-3 py-2">
              <dt className="text-muted">SHA-256</dt>
              <dd className="truncate font-mono text-ink-2" title={open.sha256}>
                {open.sha256}
              </dd>
            </div>
          </dl>
        )}
        {open && (
          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-line bg-paper p-4 font-mono text-[11.5px] leading-relaxed text-ink-2 scrollbar-thin" data-testid="bundle-json">
            {JSON.stringify(open.payload, null, 2)}
          </pre>
        )}
      </Dialog>
    </div>
  )
}
