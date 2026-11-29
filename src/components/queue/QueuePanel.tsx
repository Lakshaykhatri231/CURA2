import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { ArrowRight, BellRing, Check, Clock3, DoorOpen, Footprints, MonitorPlay, Plus, Stethoscope, UserPlus, X } from 'lucide-react'
import type { CuraDB, QueueEntry } from '@/types'
import { addWalkIn, CALL_DELAY_SECONDS, nextWaiting, startFromQueue } from '@/services/queue'
import { OPD_ROOM } from '@/data/seed'
import { useQueueCaller } from './QueueCaller'
import { Button } from '../ui/button'
import { minutesSince, useNow } from '@/hooks/useNow'
import { cn } from '@/utils/cn'

const EASE = [0.22, 1, 0.36, 1] as const

/** A token printed like a paper queue slip: the number, with a notch on each side. */
function TokenSlip({ token, tone = 'paper', size = 'md' }: { token: number; tone?: 'paper' | 'brand' | 'ghost'; size?: 'sm' | 'md' | 'xl' }) {
  return (
    <motion.span
      layoutId={`token-${token}`}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className={cn(
        'token-slip tabular relative inline-flex shrink-0 flex-col items-center justify-center font-mono font-semibold leading-none',
        size === 'sm' && 'h-9 w-11 rounded-md text-[14px]',
        size === 'md' && 'h-12 w-14 rounded-lg text-[19px]',
        size === 'xl' && 'h-[120px] w-[132px] rounded-2xl text-[56px]',
        tone === 'paper' && 'bg-surface text-ink shadow-[0_1px_0_var(--color-line-strong),0_0_0_1px_var(--color-line)]',
        tone === 'brand' && 'bg-paper text-brand-950 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)]',
        tone === 'ghost' && 'bg-sunken text-muted',
      )}
    >
      {size === 'xl' && <span className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-700">Token</span>}
      {token}
    </motion.span>
  )
}

function WalkIn({ db, onDone }: { db: CuraDB; onDone: () => void }) {
  const [id, setId] = useState('')
  const free = db.patients.filter((p) => !db.queue.some((q) => q.patientId === p.id && q.status !== 'done' && q.status !== 'skipped'))
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="flex flex-wrap items-center gap-2">
      <label htmlFor="walk-in" className="sr-only">
        Patient to add
      </label>
      <select id="walk-in" value={id} onChange={(e) => setId(e.target.value)} className="field !h-8 !w-auto !py-0 text-[13px]" autoFocus>
        <option value="">{free.length ? 'Choose a patient…' : 'Everyone is already in the queue'}</option>
        {free.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        disabled={!id}
        onClick={() => {
          addWalkIn(id)
          onDone()
        }}
      >
        <Plus /> Add
      </Button>
      <Button size="sm" variant="ghost" onClick={onDone} aria-label="Cancel">
        <X />
      </Button>
    </motion.div>
  )
}

export function QueuePanel({ db }: { db: CuraDB }) {
  const { bringNext } = useQueueCaller()
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const pending = db.pendingCall
  const now = useNow(pending && pending.pausedRemaining === undefined ? 250 : 15_000)

  const queue = [...db.queue].sort((a, b) => a.token - b.token)
  const name = (q: QueueEntry) => db.patients.find((p) => p.id === q.patientId)?.name ?? 'Patient'
  const inRoom = queue.find((q) => q.status === 'in-consultation') ?? queue.filter((q) => q.status === 'called').at(-1)
  const waiting = queue.filter((q) => q.status === 'waiting')
  const seen = queue.filter((q) => q.status === 'done' || q.status === 'skipped')
  const next = nextWaiting(db)

  const remaining = pending ? (pending.pausedRemaining ?? Math.max(0, new Date(pending.dueAt).getTime() - now)) : 0
  const fraction = pending ? remaining / (CALL_DELAY_SECONDS * 1000) : 0
  const avgWait = waiting.length ? Math.round(waiting.reduce((s, q) => s + (now - new Date(q.arrivedAt).getTime()), 0) / waiting.length / 60_000) : 0

  const open = (q: QueueEntry) => navigate(`/app/consultations/${startFromQueue(q)}`)

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-soft" aria-label="Today's OPD queue" data-testid="queue-panel">
      {/* Head */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-700">
            <DoorOpen className="size-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold leading-tight">OPD queue · {OPD_ROOM}</h2>
            <p className="text-[12.5px] text-muted">
              {waiting.length} waiting{waiting.length > 0 && ` · average wait ${avgWait} min`} · {seen.length} seen today
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-[12px] font-medium text-brand-900" title="When you end a consultation, Cura calls the next token by itself">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/60" />
              <span className="relative size-2 rounded-full bg-brand-600" />
            </span>
            Auto-call · {CALL_DELAY_SECONDS} s after each consultation
          </span>
          <a
            href="/display"
            target="_blank"
            rel="noopener"
            className="inline-flex size-8 items-center justify-center rounded-md border border-line text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
            aria-label="Open the waiting-room display"
            title="Waiting-room display"
          >
            <MonitorPlay className="size-4" />
          </a>
          <Button size="sm" variant="secondary" onClick={bringNext} disabled={!next}>
            <BellRing /> Call next <span className="kbd ml-0.5 max-sm:hidden">N</span>
          </Button>
        </div>
      </div>

      <LayoutGroup>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          {/* In the room */}
          <div className="queue-stage relative overflow-hidden bg-brand-950 px-6 py-7 text-paper sm:px-8">
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-brand-600/25 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <div className="mb-5 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-200">{inRoom ? (inRoom.status === 'called' ? 'Called in' : 'In the room') : pending ? 'Next call' : 'Room'}</span>
                {inRoom?.status === 'in-consultation' && (
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-brand-100">
                    <Clock3 className="size-3.5" /> {minutesSince(inRoom.calledAt ?? inRoom.arrivedAt, now)}
                  </span>
                )}
              </div>

              <AnimatePresence mode="popLayout" initial={false}>
                {inRoom ? (
                  <motion.div key={`in-${inRoom.token}`} className="flex items-center gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <TokenSlip token={inRoom.token} tone="brand" size="xl" />
                    <div className="min-w-0">
                      <div className="display truncate text-[34px] leading-[1.05] text-white">{name(inRoom)}</div>
                      <div className="mt-1 truncate text-[13.5px] text-brand-100">{inRoom.visitReason}</div>
                      <div className="mt-3 flex items-center gap-2 text-[12.5px] text-brand-200">
                        {inRoom.status === 'called' ? (
                          <>
                            <Footprints className="size-3.5" /> Walking in · called {minutesSince(inRoom.calledAt, now)} ago
                          </>
                        ) : (
                          <>
                            <Stethoscope className="size-3.5" /> With the doctor
                          </>
                        )}
                      </div>
                      <Button size="sm" onClick={() => open(inRoom)} className="mt-4 bg-paper text-brand-950 shadow-none hover:bg-white">
                        {inRoom.status === 'called' ? 'Start consultation' : 'Continue consultation'} <ArrowRight />
                      </Button>
                    </div>
                  </motion.div>
                ) : pending && next ? (
                  <motion.div key="countdown" className="flex items-center gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <div className="relative grid size-[120px] shrink-0 place-items-center">
                      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden="true">
                        <circle cx="60" cy="60" r="54" className="fill-none stroke-white/10" strokeWidth="6" />
                        <circle
                          cx="60"
                          cy="60"
                          r="54"
                          className="fill-none stroke-brand-200 transition-[stroke-dashoffset] duration-300 ease-linear"
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 54}
                          strokeDashoffset={2 * Math.PI * 54 * (1 - fraction)}
                        />
                      </svg>
                      <span className="tabular font-mono text-[40px] font-semibold text-white">{Math.ceil(remaining / 1000)}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="display text-[30px] leading-[1.05] text-white">{pending.pausedRemaining !== undefined ? 'Call on hold' : 'Room is free'}</div>
                      <div className="mt-1 text-[13.5px] text-brand-100">
                        Token {next.token}, {name(next)}, is called {pending.pausedRemaining !== undefined ? 'when you resume' : `in ${Math.ceil(remaining / 1000)} s`}
                      </div>
                      <Button size="sm" onClick={bringNext} className="mt-4 bg-paper text-brand-950 shadow-none hover:bg-white">
                        <BellRing /> Call now
                      </Button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="free" className="flex items-center gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <span className="grid h-[120px] w-[132px] shrink-0 place-items-center rounded-2xl border border-dashed border-white/20 text-brand-200">
                      <DoorOpen className="size-10" strokeWidth={1.25} />
                    </span>
                    <div>
                      <div className="display text-[30px] leading-[1.05] text-white">Room is free</div>
                      <div className="mt-1 text-[13.5px] text-brand-100">{next ? `Token ${next.token}, ${name(next)}, is next.` : 'Nobody is waiting.'}</div>
                      {next && (
                        <Button size="sm" onClick={bringNext} className="mt-4 bg-paper text-brand-950 shadow-none hover:bg-white">
                          <BellRing /> Call token {next.token}
                        </Button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Up next */}
          <div className="px-5 py-5 sm:px-6">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[13px] font-semibold text-ink">Up next</h3>
              <span className="text-[12px] text-muted">{waiting.length ? 'In token order' : ''}</span>
            </div>
            {waiting.length === 0 ? (
              <p className="py-8 text-center text-[13.5px] text-muted">The waiting room is empty.</p>
            ) : (
              <ol className="relative">
                <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line" aria-hidden="true" />
                <AnimatePresence initial={false}>
                  {waiting.map((q, i) => (
                    <motion.li
                      key={q.token}
                      layout
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.35, ease: EASE }}
                      className={cn('relative flex items-center gap-4 rounded-xl px-0.5 py-2.5', i === 0 && 'bg-gradient-to-r from-brand-50 to-transparent')}
                      data-token={q.token}
                    >
                      <TokenSlip token={q.token} tone={i === 0 ? 'paper' : 'ghost'} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-medium text-ink">{name(q)}</span>
                          {i === 0 && <span className="rounded-full bg-brand px-2 py-px text-[10.5px] font-semibold text-paper">Next</span>}
                        </div>
                        <div className="truncate text-[12.5px] text-muted">{q.visitReason}</div>
                      </div>
                      <span className="tabular shrink-0 pr-2 text-right text-[12px] text-muted">
                        waiting
                        <span className="block font-medium text-ink-2">{minutesSince(q.arrivedAt, now)}</span>
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
          </div>
        </div>
      </LayoutGroup>

      {/* Seen today + walk-in */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper/60 px-5 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted">
          <span>Seen today</span>
          {seen.length ? (
            <span className="flex flex-wrap gap-1.5">
              {seen.map((q) => (
                <span key={q.token} className="tabular inline-flex items-center gap-1 rounded-md bg-ok-bg px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-ok" title={name(q)}>
                  <Check className="size-3" /> {q.token}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-faint">none yet</span>
          )}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {adding ? (
            <WalkIn key="form" db={db} onDone={() => setAdding(false)} />
          ) : (
            <motion.button key="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-700 hover:underline">
              <UserPlus className="size-3.5" /> Add a walk-in
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
