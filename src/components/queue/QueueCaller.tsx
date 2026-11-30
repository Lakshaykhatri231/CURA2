import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BellRing, Pause, Play, X } from 'lucide-react'
import { useDB } from '@/services/store'
import { callDelaySeconds, cancelNextCall, nextWaiting, pauseQueue, resumeQueue } from '@/services/queue'
import { AnnouncementBand, callNextPatient, useQueueRuntime } from '@/components/opd-queue'
import { useHotkeys } from '@/hooks/useHotkeys'
import { useToast } from '../ui/toast'

/**
 * Lives in the workspace shell so it survives navigation:
 *  - the OPD queue kit's runtime (auto-call clock, audio unlock, Ctrl/Cmd + Shift + B),
 *  - the hall announcement that drops in on every call,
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
      <AnnouncementBand className="no-print lg:left-[232px]" />

      {/* Countdown to the next call, off the queue board (the board shows its own ring) */}
      <AnimatePresence>
        {pending && next && !onBoard && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="no-print fixed inset-x-0 bottom-5 z-40 mx-auto w-[min(520px,calc(100%-2rem))] overflow-hidden rounded-2xl bg-[#0c1714] text-[#ece9e0] shadow-[0_24px_60px_-18px_rgb(0_0_0/0.6)] ring-1 ring-white/10 lg:translate-x-[116px]"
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
                    className="fill-none stroke-[#ecbd5c] transition-[stroke-dashoffset] duration-300 ease-linear"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 21}
                    strokeDashoffset={2 * Math.PI * 21 * (1 - fraction)}
                  />
                </svg>
                <span className="tabular absolute inset-0 flex items-center justify-center font-mono text-[15px] font-semibold">{Math.ceil(remaining / 1000)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ecbd5c]">{paused ? 'Queue paused' : 'Calling next'}</div>
                <div className="mt-0.5 truncate text-[14.5px] font-medium">
                  <span className="font-mono">{String(next.token).padStart(3, '0')}</span> · {nextPatient?.name}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={fire} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#ece9e0] px-3 text-[13px] font-semibold text-[#0c1714] transition-colors hover:bg-white">
                  <BellRing className="size-3.5" /> Call now
                </button>
                <button
                  onClick={paused ? resumeQueue : pauseQueue}
                  className="inline-flex size-9 items-center justify-center rounded-lg text-[#aab5af] transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={paused ? 'Resume queue' : 'Pause queue'}
                  title={paused ? 'Resume' : 'Pause'}
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button onClick={cancelNextCall} className="inline-flex size-9 items-center justify-center rounded-lg text-[#aab5af] transition-colors hover:bg-white/10 hover:text-white" aria-label="Cancel the automatic call" title="Cancel">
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
