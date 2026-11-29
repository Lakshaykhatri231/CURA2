import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, Check, ExternalLink, Plus } from 'lucide-react'
import type { CuraDB, QueueStatus } from '@/types'
import { addWalkIn, nextWaiting, startFromQueue } from '@/services/queue'
import { OPD_ROOM } from '@/data/seed'
import { useQueueCaller } from './QueueCaller'
import { Button } from '../ui/button'
import { Badge } from '../ui/badge'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

const STATUS: Record<QueueStatus, { label: string; tone: 'neutral' | 'brand' | 'ok' | 'warn' | 'info' | 'outline' }> = {
  waiting: { label: 'Waiting', tone: 'neutral' },
  called: { label: 'Called in', tone: 'info' },
  'in-consultation': { label: 'With doctor', tone: 'brand' },
  done: { label: 'Seen', tone: 'ok' },
  skipped: { label: 'Skipped', tone: 'outline' },
}

export function QueuePanel({ db }: { db: CuraDB }) {
  const { bringNext } = useQueueCaller()
  const navigate = useNavigate()
  const [walkIn, setWalkIn] = useState('')
  const queue = [...db.queue].sort((a, b) => a.token - b.token)
  const next = nextWaiting(db)
  const waiting = queue.filter((q) => q.status === 'waiting').length
  const notQueued = db.patients.filter((p) => !queue.some((q) => q.patientId === p.id && q.status !== 'done' && q.status !== 'skipped'))

  return (
    <section className="rounded-xl border border-line bg-surface" aria-label="Today's OPD queue" data-testid="queue-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold">Today’s OPD queue</h2>
          <p className="text-[12.5px] text-muted">
            {OPD_ROOM} · {waiting} waiting · the next token is called {next ? 'automatically 30 s after a consultation ends' : 'when someone joins'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a href="/display" target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-700 hover:underline">
            Waiting-room display <ExternalLink className="size-3" />
          </a>
          <Button onClick={bringNext} disabled={!next}>
            <BellRing /> Bring next patient <span className="kbd ml-1 !border-white/30 !bg-white/10 !text-white max-sm:hidden">N</span>
          </Button>
        </div>
      </div>
      <ol className="divide-y divide-line">
        {queue.map((q) => {
          const p = db.patients.find((x) => x.id === q.patientId)
          const s = STATUS[q.status]
          const isNext = next?.token === q.token
          return (
            <li key={q.token} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3', q.status === 'done' && 'opacity-60')} data-token={q.token}>
              <span
                className={cn(
                  'tabular grid size-10 shrink-0 place-items-center rounded-lg font-mono text-[15px] font-semibold',
                  q.status === 'called' || q.status === 'in-consultation' ? 'bg-brand text-white' : isNext ? 'bg-brand-50 text-brand-900 ring-1 ring-brand-200' : 'bg-sunken text-ink-2',
                )}
              >
                {q.token}
              </span>
              <div className="min-w-0 flex-1 basis-[60%] sm:basis-auto">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14px] font-medium">{p?.name}</span>
                  {isNext && (
                    <Badge tone="warn" size="sm">
                      Next
                    </Badge>
                  )}
                </div>
                <div className="truncate text-[12.5px] text-muted">
                  {q.visitReason} · arrived {formatTime(q.arrivedAt)}
                </div>
              </div>
              <div className="flex items-center gap-3 max-sm:w-full max-sm:pl-14">
              <Badge tone={s.tone} size="sm">
                {q.status === 'done' && <Check />}
                {s.label}
              </Badge>
              {(q.status === 'called' || q.status === 'in-consultation') && (
                <Button
                  size="sm"
                  variant={q.status === 'called' ? 'primary' : 'secondary'}
                  onClick={() => navigate(`/app/consultations/${startFromQueue(q)}`)}
                >
                  {q.status === 'called' ? 'Start consultation' : 'Continue'}
                </Button>
              )}
              </div>
            </li>
          )
        })}
      </ol>
      {notQueued.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          <label htmlFor="walk-in" className="text-[12.5px] text-muted">
            Add walk-in
          </label>
          <select id="walk-in" value={walkIn} onChange={(e) => setWalkIn(e.target.value)} className="field !h-8 !w-auto !py-0 text-[13px]">
            <option value="">Choose patient…</option>
            {notQueued.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="secondary"
            disabled={!walkIn}
            onClick={() => {
              addWalkIn(walkIn)
              setWalkIn('')
            }}
          >
            <Plus /> Add to queue
          </Button>
        </div>
      )}
    </section>
  )
}
