import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BellRing, Monitor, Pause, Play, Radio, X } from 'lucide-react'
import { getDB, useDB } from '@/services/store'
import { callDelaySeconds, cancelNextCall, nextWaiting, pauseQueue, resumeQueue, startFromQueue } from '@/services/queue'
import { callSystemStatus, displayOnline } from '@/services/callSystem'
import { callNextPatient, useQueueRuntime, useQueueStore, type Announcement } from '@/components/opd-queue'
import { useHotkeys } from '@/hooks/useHotkeys'
import { useToast } from '../ui/toast'
import { Button } from '../ui/button'

/**
 * Lives in the workspace shell so it survives navigation:
 *  - the OPD queue kit's runtime (auto-call clock, audio unlock, Ctrl/Cmd + Shift + B),
 *  - the full-screen "Now calling" screen on every call,
 *  - the N shortcut ("bring next patient"),
 *  - a countdown dock while the doctor is away from the queue board.
 */
export function QueueCaller({ children }: { children: ReactNode }) {
  const db = useDB()
  const toast = useToast()
  const location = useLocation()
  const [now, setNow] = useState(() => Date.now())
  const pending = db.pendingCall
  const next = nextWaiting(db)
  const onBoard = location.pathname === '/app' || location.pathname === '/app/'

  useQueueRuntime()

  // Every call (button, shortcut, auto-call) shows the "Now calling" screen
  const navigate = useNavigate()
  const announcement = useQueueStore((s) => s.announcement)
  const [calling, setCalling] = useState<Announcement>()
  useEffect(() => {
    if (announcement && Date.now() - announcement.at < 3000) setCalling(announcement)
  }, [announcement])
  useEffect(() => {
    if (!calling) return
    const id = setTimeout(() => setCalling(undefined), 5200)
    return () => clearTimeout(id)
  }, [calling])
  const startCalled = (token: number) => {
    setCalling(undefined)
    const entry = getDB().queue.find((q) => q.token === token)
    if (entry) navigate(`/app/consultations/${startFromQueue(entry)}`)
  }

  const fire = () => {
    if (!callNextPatient()) toast({ tone: 'info', title: 'No one waiting' })
  }
  useHotkeys([{ combo: 'KeyN', down: fire }])

  useEffect(() => {
    if (!pending || pending.pausedRemaining !== undefined) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [pending])

  const remaining = pending ? (pending.pausedRemaining ?? Math.max(0, new Date(pending.dueAt).getTime() - now)) : 0
  const fraction = remaining / (callDelaySeconds(db) * 1000)
  const paused = pending?.pausedRemaining !== undefined
  const nextPatient = next && db.patients.find((p) => p.id === next.patientId)

  return (
    <>
      {children}

      {/* Now calling: the token flips in, the call goes out to the hall */}
      <AnimatePresence>
        {calling && (
          <motion.div
            key={calling.at}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-brand-950/85 p-6 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCalling(undefined)}
            data-testid="calling-overlay"
          >
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <motion.span
                  key={i}
                  className="absolute left-1/2 top-[38%] -ml-[110px] -mt-[110px] size-[220px] rounded-full border border-brand-200/40"
                  initial={{ scale: 0.6, opacity: 0.8 }}
                  animate={{ scale: 4, opacity: 0 }}
                  transition={{ duration: 3.2, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }}
                />
              ))}
            </div>
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex w-full max-w-lg flex-col items-center text-center text-paper"
              onClick={(e) => e.stopPropagation()}
              role="status"
              aria-live="assertive"
            >
              <motion.div
                initial={{ rotateX: -95, opacity: 0 }}
                animate={{ rotateX: 0, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 800, transformOrigin: '50% 0%' }}
                className="grid h-[200px] w-[240px] place-items-center rounded-3xl bg-paper text-brand-950 shadow-[0_40px_90px_-30px_rgb(0_0_0/0.7)]"
              >
                <div>
                  <div className="text-[12px] font-semibold uppercase tracking-[0.26em] text-brand-700">Token</div>
                  <div className="tabular mt-1 font-mono text-[88px] font-semibold leading-none">{String(calling.token).padStart(3, '0')}</div>
                </div>
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.5 }}>
                <div className="mt-8 text-[12px] font-semibold uppercase tracking-[0.2em] text-brand-200">Now calling</div>
                <div className="display mt-2 text-[34px] leading-none text-white">{calling.name}</div>
                <div className="mt-3 inline-flex items-center gap-1.5 text-[15px] text-brand-100">
                  <ArrowRight className="size-4" /> Please come to {calling.room}
                </div>
              </motion.div>
              <motion.ul
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: 0.35, delayChildren: 1.1 } } }}
                className="mt-7 flex flex-wrap justify-center gap-2 text-[12.5px]"
              >
                {[
                  { Icon: BellRing, text: 'Chime played' },
                  { Icon: Monitor, text: displayOnline() ? 'On the waiting-room screen' : 'Sent to the waiting-room screen' },
                  { Icon: Radio, text: callSystemStatus.connected ? 'Sent to the call system' : 'Announced in English and Hindi' },
                ].map(({ Icon, text }) => (
                  <motion.li key={text} variants={{ hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0 } }} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-brand-50">
                    <Icon className="size-3.5" aria-hidden="true" /> {text}
                  </motion.li>
                ))}
              </motion.ul>
              <div className="mt-8 flex justify-center gap-2">
                <Button onClick={() => startCalled(calling.token)} className="bg-paper text-brand-950 shadow-none hover:bg-white">
                  Start consultation <ArrowRight />
                </Button>
                <Button variant="ghost" className="text-brand-100 hover:bg-white/10 hover:text-white" onClick={() => setCalling(undefined)}>
                  Later
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Countdown to the next call, off the queue board (the board shows its own ring) */}
      <AnimatePresence>
        {pending && next && !onBoard && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="no-print fixed inset-x-0 bottom-5 z-40 mx-auto w-[min(520px,calc(100%-2rem))] overflow-hidden rounded-2xl bg-brand-950 text-[#f3f1ea] shadow-[0_24px_60px_-18px_rgb(0_0_0/0.6)] ring-1 ring-white/10 lg:translate-x-[116px]"
            role="status"
            data-testid="next-countdown"
          >
            <div className="flex items-center gap-4 px-4 py-3.5">
              <div className="relative size-12 shrink-0">
                <svg viewBox="0 0 48 48" className="size-12 -rotate-90" aria-hidden="true">
                  <circle cx="24" cy="24" r="21" className="fill-none stroke-white/10" strokeWidth="3.5" />
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    className="fill-none stroke-[#e6c88c] transition-[stroke-dashoffset] duration-300 ease-linear"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 21}
                    strokeDashoffset={2 * Math.PI * 21 * (1 - fraction)}
                  />
                </svg>
                <span className="tabular absolute inset-0 flex items-center justify-center font-mono text-[15px] font-semibold">{Math.ceil(remaining / 1000)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e6c88c]">{paused ? 'Queue paused' : 'Calling next'}</div>
                <div className="mt-0.5 truncate text-[14.5px] font-medium">
                  <span className="font-mono">{String(next.token).padStart(3, '0')}</span> · {nextPatient?.name}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={fire} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f3f1ea] px-3 text-[13px] font-semibold text-brand-950 transition-colors hover:bg-white">
                  <BellRing className="size-3.5" /> Call now
                </button>
                <button
                  onClick={paused ? resumeQueue : pauseQueue}
                  className="inline-flex size-9 items-center justify-center rounded-lg text-[#a9beb3] transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={paused ? 'Resume queue' : 'Pause queue'}
                  title={paused ? 'Resume' : 'Pause'}
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button onClick={cancelNextCall} className="inline-flex size-9 items-center justify-center rounded-lg text-[#a9beb3] transition-colors hover:bg-white/10 hover:text-white" aria-label="Cancel the automatic call" title="Cancel">
                  <X className="size-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
