import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, Landmark, Loader2, ShieldCheck } from 'lucide-react'
import type { SyncKind, SyncRecord } from '@/types'
import { SYNC_STEPS, syncToNationalRecord } from '@/services/healthSync'
import { cn } from '@/utils/cn'

/**
 * Animated, step-by-step simulated sync to the national health record.
 * `play` paces the steps for the demo; otherwise it shows the stored result.
 */
export function SyncProgress({ kind, refId, abha, play }: { kind: SyncKind; refId: string; abha?: string; play: boolean }) {
  const [step, setStep] = useState(play ? 0 : SYNC_STEPS.length)
  const [record, setRecord] = useState<SyncRecord>()

  useEffect(() => {
    let alive = true
    void syncToNationalRecord(kind, refId, (i) => alive && setStep(i), play ? 650 : 0).then((r) => {
      if (alive && r) setRecord(r)
    })
    return () => {
      alive = false
    }
  }, [kind, refId, play])

  const done = step >= SYNC_STEPS.length
  return (
    <section className="no-print rounded-xl border border-line bg-surface" aria-label="National health record sync" data-testid="sync-progress">
      <div className={cn('flex items-center justify-between gap-3 px-5 py-3.5', !done && 'border-b border-line')}>
        <div className="flex items-center gap-2.5">
          <span className={cn('grid size-8 place-items-center rounded-lg', done ? 'bg-ok-bg text-ok' : 'bg-info-bg text-info')}>
            {done ? <ShieldCheck className="size-4" /> : <Landmark className="size-4" />}
          </span>
          <div>
            <div className="text-[13.5px] font-semibold">{done ? 'Saved to the national health record' : 'Saving to the national health record…'}</div>
            <div className="text-[11.5px] text-muted">ABDM-style sync · simulated · demo ABHA {abha ?? '—'}</div>
          </div>
        </div>
        <span className="rounded-[5px] border border-dashed border-warn-line bg-warn-bg px-1.5 py-0.5 text-[10.5px] font-medium text-warn">Simulation</span>
      </div>
      {!done && (
      <ol className="space-y-1.5 px-5 py-3.5">
        {SYNC_STEPS.map((s, i) => {
          const ok = i < step || done
          const active = i === step && !done
          return (
            <motion.li key={s} initial={false} animate={{ opacity: ok || active ? 1 : 0.45 }} className="flex items-center gap-2.5 text-[13px]">
              {ok ? <Check className="size-4 text-ok" /> : active ? <Loader2 className="size-4 animate-spin text-info" /> : <span className="size-4 rounded-full border border-line" />}
              <span className={ok ? 'text-ink' : 'text-ink-2'}>{s}</span>
            </motion.li>
          )
        })}
      </ol>
      )}
      {done && record && (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-ok-bg/50 px-5 py-3 text-[12px]">
          <span className="font-mono text-ok" data-testid="sync-ack">
            {record.ackId}
          </span>
          <span className="truncate font-mono text-muted" title={record.sha256}>
            SHA-256 {record.sha256.slice(0, 16)}…
          </span>
          <Link to="/app/health-records" className="font-medium text-brand-700 hover:underline">
            View sync log
          </Link>
        </motion.div>
      )}
    </section>
  )
}
