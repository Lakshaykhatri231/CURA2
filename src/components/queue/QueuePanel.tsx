import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { ArrowRight, BellRing, Check, Clock3, DoorOpen, Footprints, History, MonitorPlay, Plus, Stethoscope, UserPlus, Users, X } from 'lucide-react'
import type { CuraDB, QueueEntry } from '@/types'
import { addWalkIn, CALL_DELAY_SECONDS, nextWaiting, startFromQueue } from '@/services/queue'
import { OPD_ROOM } from '@/data/seed'
import { useQueueCaller } from './QueueCaller'
import { minutesSince, useNow } from '@/hooks/useNow'
import { cn } from '@/utils/cn'

const EASE = [0.22, 1, 0.36, 1] as const
const SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const

/** The token number. Shares a layoutId, so it glides from card to card as the queue moves. */
function Token({ token, size, tone }: { token: number; size: 'side' | 'live'; tone: 'glow' | 'outline' | 'dim' }) {
  return (
    <motion.span
      layoutId={`q-token-${token}`}
      transition={SPRING}
      className={cn(
        'tabular inline-block font-mono font-semibold leading-none tracking-[-0.04em]',
        size === 'live' ? 'text-[112px] sm:text-[132px]' : 'text-[48px] sm:text-[64px]',
        tone === 'glow' && 'q-glow-text',
        tone === 'outline' && 'q-outline-text',
        tone === 'dim' && 'text-white/25',
      )}
    >
      {token}
    </motion.span>
  )
}

function Eyebrow({ icon, children, live }: { icon: ReactNode; children: ReactNode; live?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-neon/80 [&_svg]:size-3.5">
      {live ? (
        <span className="relative flex size-2">
          <span className="absolute inset-0 animate-ping rounded-full bg-neon/70" />
          <span className="relative size-2 rounded-full bg-neon shadow-[0_0_10px_var(--color-neon)]" />
        </span>
      ) : (
        icon
      )}
      {children}
    </div>
  )
}

function NeonButton({ children, onClick, disabled, ghost, className }: { children: ReactNode; onClick?: () => void; disabled?: boolean; ghost?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-[13.5px] font-semibold transition-[transform,box-shadow,background-color,color] duration-200 hover:-translate-y-px active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4',
        ghost
          ? 'border border-neon/30 text-neon hover:border-neon/70 hover:bg-neon/10 hover:shadow-[0_0_24px_-6px_var(--color-neon)]'
          : 'bg-neon text-night shadow-[0_0_30px_-6px_var(--color-neon)] hover:shadow-[0_0_44px_-4px_var(--color-neon)]',
        className,
      )}
    >
      {children}
    </button>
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
      <select
        id="walk-in"
        value={id}
        onChange={(e) => setId(e.target.value)}
        className="h-8 rounded-full border border-neon/25 bg-night px-3 text-[12.5px] text-white focus:border-neon/70 focus:outline-none"
        autoFocus
      >
        <option value="">{free.length ? 'Choose a patient…' : 'Everyone is already in the queue'}</option>
        {free.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button
        disabled={!id}
        onClick={() => {
          addWalkIn(id)
          onDone()
        }}
        className="inline-flex h-8 items-center gap-1 rounded-full bg-neon px-3 text-[12.5px] font-semibold text-night disabled:opacity-35"
      >
        <Plus className="size-3.5" /> Add
      </button>
      <button onClick={onDone} aria-label="Cancel" className="grid size-8 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
        <X className="size-4" />
      </button>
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
  // Most recently seen: when they were called in, or when their consultation started
  const seenAt = (q: QueueEntry) => q.calledAt ?? db.consultations.find((c) => c.id === q.consultationId)?.date ?? q.arrivedAt
  const previous = [...seen].sort((a, b) => seenAt(b).localeCompare(seenAt(a)) || b.token - a.token)[0]
  const next = nextWaiting(db)
  const later = waiting.filter((q) => q.token !== next?.token)

  const remaining = pending ? (pending.pausedRemaining ?? Math.max(0, new Date(pending.dueAt).getTime() - now)) : 0
  const fraction = pending ? remaining / (CALL_DELAY_SECONDS * 1000) : 0
  const avgWait = waiting.length ? Math.round(waiting.reduce((s, q) => s + (now - new Date(q.arrivedAt).getTime()), 0) / waiting.length / 60_000) : 0

  const open = (q: QueueEntry) => navigate(`/app/consultations/${startFromQueue(q)}`)

  return (
    <section className="q-deck relative overflow-hidden rounded-[28px] text-white shadow-[0_40px_90px_-40px_rgb(6_20_15/0.9)]" aria-label="Today's OPD queue" data-testid="queue-panel">
      {/* ---------- Head ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 pb-2 pt-6 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-neon/20 bg-neon/10 text-neon shadow-[0_0_24px_-8px_var(--color-neon)]">
            <DoorOpen className="size-[18px]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[16px] font-semibold leading-tight tracking-[-0.01em]">OPD queue · {OPD_ROOM}</h2>
            <p className="tabular text-[12.5px] text-white/55">
              {waiting.length} waiting{waiting.length > 0 && ` · avg ${avgWait} min`} · {seen.length} seen
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-neon/20 bg-neon/[0.07] px-3 py-1.5 text-[12px] font-medium text-neon" title="When you end a consultation, Cura calls the next token by itself">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-ping rounded-full bg-neon/60" />
              <span className="relative size-2 rounded-full bg-neon" />
            </span>
            Auto-call · {CALL_DELAY_SECONDS}s
          </span>
          <a
            href="/display"
            target="_blank"
            rel="noopener"
            className="grid size-9 place-items-center rounded-full border border-white/10 text-white/70 transition-colors hover:border-neon/40 hover:text-neon"
            aria-label="Open the waiting-room display"
            title="Waiting-room display"
          >
            <MonitorPlay className="size-4" />
          </a>
          <NeonButton ghost onClick={bringNext} disabled={!next} className="h-9 px-4">
            <BellRing /> Call next <span className="rounded border border-neon/30 px-1 font-mono text-[10px] max-sm:hidden">N</span>
          </NeonButton>
        </div>
      </div>

      {/* ---------- Previous · Now · Next ---------- */}
      <LayoutGroup id="queue-deck">
        <div className="grid grid-cols-2 items-center gap-3 px-4 pb-5 pt-5 sm:gap-4 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.5fr)_minmax(0,0.85fr)] lg:gap-5">
          {/* Previous */}
          <article className="q-card order-2 flex min-h-[210px] flex-col rounded-[24px] p-4 sm:p-6 lg:min-h-[250px] transition-transform duration-500 lg:order-1 lg:origin-right lg:[transform:perspective(1400px)_rotateY(9deg)] lg:hover:[transform:perspective(1400px)_rotateY(3deg)]" aria-label="Previous patient" data-testid="queue-previous">
            <Eyebrow icon={<History />}>Previous</Eyebrow>
            <AnimatePresence mode="popLayout" initial={false}>
              {previous ? (
                <motion.div key={previous.token} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.45, ease: EASE }} className="mt-auto flex flex-col pt-6">
                  <Token token={previous.token} size="side" tone="dim" />
                  <div className="mt-3 truncate text-[15px] font-semibold text-white/80 sm:text-[17px]">{name(previous)}</div>
                  <div className="truncate text-[12.5px] text-white/45">{previous.visitReason}</div>
                  <div className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11.5px] font-medium text-white/60">
                    <Check className="size-3.5 text-neon/70" /> {previous.status === 'skipped' ? 'Skipped' : 'Seen'}
                    {previous.calledAt && <span className="text-white/35">· {minutesSince(previous.calledAt, now)} ago</span>}
                  </div>
                </motion.div>
              ) : (
                <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-auto pt-6 text-[13px] text-white/35">
                  No one seen yet today.
                </motion.p>
              )}
            </AnimatePresence>
          </article>

          {/* Now */}
          <article className="q-live order-1 col-span-2 flex lg:col-span-1 min-h-[340px] flex-col rounded-[28px] p-7 sm:p-8 lg:order-2" aria-label="Patient in the room" data-testid="queue-current">
            <div className="flex items-center justify-between">
              <Eyebrow icon={<DoorOpen />} live={!!inRoom}>
                {inRoom ? (inRoom.status === 'called' ? 'Called in' : 'In the room') : pending ? 'Calling next' : 'Room'}
              </Eyebrow>
              {inRoom?.status === 'in-consultation' && (
                <span className="tabular inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 py-1 text-[12px] text-white/70">
                  <Clock3 className="size-3.5" /> {minutesSince(inRoom.calledAt ?? inRoom.arrivedAt, now)}
                </span>
              )}
            </div>

            <AnimatePresence mode="popLayout" initial={false}>
              {inRoom ? (
                <motion.div key={`in-${inRoom.token}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.5, ease: EASE }} className="flex flex-1 flex-col items-center justify-center pt-4 text-center">
                  <Token token={inRoom.token} size="live" tone="glow" />
                  <div className="display mt-4 max-w-full truncate text-[34px] leading-[1.05] text-white sm:text-[40px]">{name(inRoom)}</div>
                  <div className="mt-1.5 max-w-full truncate text-[14px] text-white/60">{inRoom.visitReason}</div>
                  <div className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-neon/80">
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
                  <NeonButton onClick={() => open(inRoom)} className="mt-6">
                    {inRoom.status === 'called' ? 'Start consultation' : 'Continue consultation'} <ArrowRight />
                  </NeonButton>
                </motion.div>
              ) : pending && next ? (
                <motion.div key="countdown" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }} className="flex flex-1 flex-col items-center justify-center pt-4 text-center">
                  <div className="relative grid size-[150px] place-items-center">
                    <svg viewBox="0 0 150 150" className="absolute inset-0 -rotate-90 drop-shadow-[0_0_12px_rgb(93_255_180/0.6)]" aria-hidden="true">
                      <circle cx="75" cy="75" r="68" className="fill-none stroke-white/10" strokeWidth="5" />
                      <circle
                        cx="75"
                        cy="75"
                        r="68"
                        className="fill-none stroke-neon transition-[stroke-dashoffset] duration-300 ease-linear"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 68}
                        strokeDashoffset={2 * Math.PI * 68 * (1 - fraction)}
                      />
                    </svg>
                    <span className="q-glow-text tabular font-mono text-[52px] font-semibold">{Math.ceil(remaining / 1000)}</span>
                  </div>
                  <div className="display mt-5 text-[30px] leading-none text-white">{pending.pausedRemaining !== undefined ? 'Call on hold' : 'Room is free'}</div>
                  <div className="mt-2 text-[13.5px] text-white/60">
                    Token {next.token} · {name(next)} {pending.pausedRemaining !== undefined ? 'when you resume' : `in ${Math.ceil(remaining / 1000)}s`}
                  </div>
                  <NeonButton onClick={bringNext} className="mt-6">
                    <BellRing /> Call now
                  </NeonButton>
                </motion.div>
              ) : (
                <motion.div key="free" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col items-center justify-center pt-4 text-center">
                  <span className="q-breathe grid size-[120px] place-items-center rounded-full border border-dashed border-neon/30 text-neon/70">
                    <DoorOpen className="size-11" strokeWidth={1.25} />
                  </span>
                  <div className="display mt-5 text-[30px] leading-none text-white">Room is free</div>
                  <div className="mt-2 text-[13.5px] text-white/60">{next ? `Token ${next.token} · ${name(next)} is next` : 'Nobody is waiting'}</div>
                  {next && (
                    <NeonButton onClick={bringNext} className="mt-6">
                      <BellRing /> Call token {next.token}
                    </NeonButton>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </article>

          {/* Next */}
          <article className="q-card order-3 flex min-h-[210px] flex-col rounded-[24px] p-4 sm:p-6 lg:min-h-[250px] transition-transform duration-500 lg:origin-left lg:[transform:perspective(1400px)_rotateY(-9deg)] lg:hover:[transform:perspective(1400px)_rotateY(-3deg)]" aria-label="Next patient" data-testid="queue-next">
            <Eyebrow icon={<ArrowRight />}>Up next</Eyebrow>
            <AnimatePresence mode="popLayout" initial={false}>
              {next ? (
                <motion.div key={next.token} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.45, ease: EASE }} className="mt-auto flex flex-col pt-6">
                  <Token token={next.token} size="side" tone="outline" />
                  <div className="mt-3 truncate text-[15px] font-semibold text-white sm:text-[17px]">{name(next)}</div>
                  <div className="truncate text-[12.5px] text-white/55">{next.visitReason}</div>
                  <div className="tabular mt-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-neon/20 bg-neon/[0.06] px-2.5 py-1 text-[11.5px] font-medium text-neon/90">
                    <Clock3 className="size-3.5" /> waiting {minutesSince(next.arrivedAt, now)}
                  </div>
                </motion.div>
              ) : (
                <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-auto pt-6 text-[13px] text-white/35">
                  The waiting room is empty.
                </motion.p>
              )}
            </AnimatePresence>
          </article>
        </div>
      </LayoutGroup>

      {/* ---------- Later in the queue · seen · walk-in ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-6 py-4 sm:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-white/45">
          <span className="inline-flex items-center gap-2">
            <Users className="size-3.5" /> After that
            {later.length ? (
              <span className="flex flex-wrap gap-1.5">
                {later.map((q) => (
                  <span key={q.token} className="tabular rounded-full border border-white/10 px-2 py-0.5 font-mono text-[11.5px] font-semibold text-white/75" title={`${name(q)} · ${q.visitReason}`}>
                    {q.token}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-white/30">nobody</span>
            )}
          </span>
          <span className="inline-flex items-center gap-2">
            <Check className="size-3.5" /> Seen
            {seen.length ? (
              <span className="flex flex-wrap gap-1.5">
                {seen.map((q) => (
                  <span key={q.token} className="tabular rounded-full bg-neon/10 px-2 py-0.5 font-mono text-[11.5px] font-semibold text-neon/80" title={name(q)}>
                    {q.token}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-white/30">none yet</span>
            )}
          </span>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {adding ? (
            <WalkIn key="form" db={db} onDone={() => setAdding(false)} />
          ) : (
            <motion.button key="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-neon/90 hover:text-neon">
              <UserPlus className="size-3.5" /> Add a walk-in
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
