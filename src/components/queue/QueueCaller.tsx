import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BellRing, Monitor, Pause, Play, Radio, X } from 'lucide-react'
import type { CallEvent } from '@/types'
import { useDB, getDB } from '@/services/store'
import { CALL_DELAY_SECONDS, callNext, cancelNextCall, nextWaiting, pauseNextCall, resumeNextCall, startFromQueue } from '@/services/queue'
import { callSystemStatus, displayOnline, playChime, speakCall } from '@/services/callSystem'
import { useHotkeys } from '@/hooks/useHotkeys'
import { Button } from '../ui/button'
import { useToast } from '../ui/toast'

interface Ctx {
  bringNext: () => void
}
const QueueContext = createContext<Ctx>({ bringNext: () => {} })
export const useQueueCaller = () => useContext(QueueContext)

/**
 * Lives in the workspace shell so it survives navigation:
 *  - the 30-second countdown that starts when a consultation ends,
 *  - the "calling the next token" animation,
 *  - the N shortcut ("bring next patient").
 */
export function QueueCaller({ children }: { children: ReactNode }) {
  const db = useDB()
  const toast = useToast()
  const navigate = useNavigate()
  const [calling, setCalling] = useState<CallEvent>()
  const [arrived, setArrived] = useState<CallEvent>()
  const [now, setNow] = useState(() => Date.now())
  const pending = db.pendingCall
  const next = nextWaiting(db)

  const fire = useCallback(() => {
    const call = callNext()
    if (!call) {
      toast({ tone: 'info', title: 'Nobody is waiting', body: 'The OPD queue is empty.' })
      return
    }
    playChime()
    // The waiting-room display announces it; speak here only if no display is open
    if (!displayOnline()) setTimeout(() => speakCall(call), 900)
    setArrived(undefined)
    setCalling(call)
  }, [toast])

  // Countdown tick
  useEffect(() => {
    if (!pending || pending.pausedRemaining !== undefined) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [pending])

  const remaining = pending ? (pending.pausedRemaining ?? Math.max(0, new Date(pending.dueAt).getTime() - now)) : 0
  useEffect(() => {
    if (pending && pending.pausedRemaining === undefined && remaining <= 0) fire()
  }, [pending, remaining, fire])

  // The calling animation settles into an "on the way" card
  useEffect(() => {
    if (!calling) return
    const id = setTimeout(() => {
      setArrived(calling)
      setCalling(undefined)
    }, 5200)
    return () => clearTimeout(id)
  }, [calling])

  useHotkeys([{ combo: 'KeyN', down: fire }])

  const start = (call: CallEvent) => {
    const entry = getDB().queue.find((q) => q.token === call.token)
    setArrived(undefined)
    setCalling(undefined)
    if (!entry) return
    const id = startFromQueue(entry)
    navigate(`/app/consultations/${id}`)
  }

  const value = useMemo(() => ({ bringNext: fire }), [fire])
  const nextPatient = next && db.patients.find((p) => p.id === next.patientId)
  const fraction = remaining / (CALL_DELAY_SECONDS * 1000)
  const paused = pending?.pausedRemaining !== undefined

  return (
    <QueueContext.Provider value={value}>
      {children}

      {/* Countdown to the next call */}
      <AnimatePresence>
        {pending && next && !calling && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="no-print fixed bottom-5 right-5 z-40 w-[340px] rounded-xl border border-line bg-surface p-4 shadow-lift"
            role="status"
            data-testid="next-countdown"
          >
            <div className="flex items-start gap-3.5">
              <div className="relative size-14 shrink-0">
                <svg viewBox="0 0 56 56" className="size-14 -rotate-90" aria-hidden="true">
                  <circle cx="28" cy="28" r="24" className="fill-none stroke-sunken" strokeWidth="4" />
                  <circle
                    cx="28"
                    cy="28"
                    r="24"
                    className="fill-none stroke-brand-600 transition-[stroke-dashoffset] duration-300 ease-linear"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 24}
                    strokeDashoffset={2 * Math.PI * 24 * (1 - fraction)}
                  />
                </svg>
                <span className="tabular absolute inset-0 flex items-center justify-center font-mono text-[15px] font-semibold text-ink">{Math.ceil(remaining / 1000)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-medium text-muted">{paused ? 'Next call paused' : 'Calling the next patient in'}</div>
                <div className="mt-0.5 truncate text-[14.5px] font-semibold text-ink">
                  Token {next.token} · {nextPatient?.name}
                </div>
                <div className="truncate text-[12px] text-muted">{next.visitReason}</div>
              </div>
              <button onClick={cancelNextCall} className="-mr-1 -mt-1 rounded-md p-1 text-faint hover:bg-sunken hover:text-ink" aria-label="Cancel the automatic call">
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" onClick={fire} className="flex-1">
                <BellRing /> Call now
              </Button>
              <Button size="sm" variant="secondary" onClick={paused ? resumeNextCall : pauseNextCall}>
                {paused ? <Play /> : <Pause />} {paused ? 'Resume' : 'Hold'}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Calling animation */}
      <AnimatePresence>
        {calling && (
          <motion.div
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-brand-950/40 p-6 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setArrived(calling)
              setCalling(undefined)
            }}
            data-testid="calling-overlay"
          >
            <motion.div
              initial={{ scale: 0.92, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface p-8 text-center shadow-lift"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative mx-auto mb-6 grid size-40 place-items-center">
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="absolute size-28 rounded-full border-2 border-brand-500"
                    initial={{ scale: 0.9, opacity: 0.7 }}
                    animate={{ scale: 1.65, opacity: 0 }}
                    transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: 'easeOut' }}
                    aria-hidden="true"
                  />
                ))}
                <motion.div
                  initial={{ rotateX: 90 }}
                  animate={{ rotateX: 0 }}
                  transition={{ delay: 0.15, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className="relative grid size-28 place-items-center rounded-2xl bg-brand text-white shadow-[0_20px_50px_-15px_rgb(30_74_60/0.7)]"
                  style={{ transformPerspective: 600 }}
                >
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-brand-100">Token</div>
                    <div className="tabular font-mono text-[46px] font-semibold leading-none">{calling.token}</div>
                  </div>
                </motion.div>
              </div>
              <div className="eyebrow">Calling the next patient</div>
              <div className="display mt-2 text-[34px]">{calling.patientName}</div>
              <div className="mt-1 inline-flex items-center gap-1.5 text-[14px] text-ink-2">
                <ArrowRight className="size-4 text-brand-600" /> Please come to {calling.room}
              </div>
              <motion.ul initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.5, delayChildren: 0.8 } } }} className="mx-auto mt-6 max-w-xs space-y-1.5 text-left text-[12.5px]">
                {[
                  { Icon: BellRing, text: 'Chime played' },
                  { Icon: Monitor, text: displayOnline() ? 'Shown on the waiting-room display' : 'Sent to the waiting-room display' },
                  { Icon: Radio, text: callSystemStatus.connected ? 'Sent to the hospital call system' : 'Hardware not connected (simulated display)' },
                ].map(({ Icon, text }) => (
                  <motion.li key={text} variants={{ hidden: { opacity: 0, x: -6 }, show: { opacity: 1, x: 0 } }} className="flex items-center gap-2 text-ink-2">
                    <Icon className="size-3.5 text-brand-600" aria-hidden="true" /> {text}
                  </motion.li>
                ))}
              </motion.ul>
              <div className="mt-7 flex justify-center gap-2">
                <Button onClick={() => start(calling)}>
                  Start consultation <ArrowRight />
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setArrived(calling)
                    setCalling(undefined)
                  }}
                >
                  Later
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Called patient on the way */}
      <AnimatePresence>
        {arrived && !calling && !pending && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="no-print fixed bottom-5 right-5 z-40 flex w-[340px] items-center gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4 shadow-lift"
            data-testid="on-the-way"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand font-mono text-[18px] font-semibold text-white">{arrived.token}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-brand-950">{arrived.patientName}</div>
              <div className="text-[12px] text-brand-700">On the way to {arrived.room}</div>
            </div>
            <Button size="sm" onClick={() => start(arrived)}>
              Start
            </Button>
            <button onClick={() => setArrived(undefined)} className="rounded-md p-1 text-brand-700 hover:bg-brand-100" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </QueueContext.Provider>
  )
}
