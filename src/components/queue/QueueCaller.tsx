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

      {/* Countdown to the next call: a dark dock at the foot of the screen */}
      <AnimatePresence>
        {pending && next && !calling && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="no-print fixed inset-x-0 bottom-5 z-40 mx-auto w-[min(560px,calc(100%-2rem))] overflow-hidden rounded-2xl bg-brand-950 text-paper shadow-[0_24px_60px_-18px_rgb(15_42_33/0.6)] ring-1 ring-white/10"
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
                    className="fill-none stroke-brand-200 transition-[stroke-dashoffset] duration-300 ease-linear"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 21}
                    strokeDashoffset={2 * Math.PI * 21 * (1 - fraction)}
                  />
                </svg>
                <span className="tabular absolute inset-0 flex items-center justify-center font-mono text-[15px] font-semibold">{Math.ceil(remaining / 1000)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-200">{paused ? 'Next call on hold' : 'Calling the next patient'}</div>
                <div className="mt-0.5 truncate text-[14.5px] font-medium text-white">
                  <span className="font-mono">Token {next.token}</span> · {nextPatient?.name}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={fire} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-paper px-3 text-[13px] font-medium text-brand-950 transition-colors hover:bg-white">
                  <BellRing className="size-3.5" /> Call now
                </button>
                <button
                  onClick={paused ? resumeNextCall : pauseNextCall}
                  className="inline-flex size-9 items-center justify-center rounded-lg text-brand-100 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={paused ? 'Resume the countdown' : 'Hold the countdown'}
                  title={paused ? 'Resume' : 'Hold'}
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
                <button onClick={cancelNextCall} className="inline-flex size-9 items-center justify-center rounded-lg text-brand-100 transition-colors hover:bg-white/10 hover:text-white" aria-label="Cancel the automatic call" title="Cancel">
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="h-0.5 bg-white/10">
              <div className="h-full bg-brand-200 transition-[width] duration-300 ease-linear" style={{ width: `${(1 - fraction) * 100}%` }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Calling animation */}
      <AnimatePresence>
        {calling && (
          <motion.div
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-brand-950/85 p-6 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setArrived(calling)
              setCalling(undefined)
            }}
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
            >
              <motion.div
                initial={{ rotateX: -95, opacity: 0 }}
                animate={{ rotateX: 0, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 800, transformOrigin: '50% 0%' }}
                className="token-slip grid h-[200px] w-[220px] place-items-center rounded-3xl bg-paper text-brand-950 shadow-[0_40px_90px_-30px_rgb(0_0_0/0.7)]"
              >
                <div>
                  <div className="text-[12px] font-semibold uppercase tracking-[0.26em] text-brand-700">Token</div>
                  <div className="tabular mt-1 font-mono text-[96px] font-semibold leading-none">{calling.token}</div>
                </div>
              </motion.div>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7, duration: 0.5 }}>
                <div className="mt-8 text-[12px] font-semibold uppercase tracking-[0.2em] text-brand-200">Now calling</div>
                <div className="display mt-2 text-[34px] leading-none text-white">{calling.patientName}</div>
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
                <Button onClick={() => start(calling)} className="bg-paper text-brand-950 shadow-none hover:bg-white">
                  Start consultation <ArrowRight />
                </Button>
                <Button
                  variant="ghost"
                  className="text-brand-100 hover:bg-white/10 hover:text-white"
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
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="no-print fixed inset-x-0 bottom-5 z-40 mx-auto flex w-[min(520px,calc(100%-2rem))] items-center gap-4 rounded-2xl bg-brand-950 px-4 py-3.5 text-paper shadow-[0_24px_60px_-18px_rgb(15_42_33/0.6)] ring-1 ring-white/10"
            data-testid="on-the-way"
          >
            <span className="tabular grid h-12 w-14 shrink-0 place-items-center rounded-lg bg-paper font-mono text-[20px] font-semibold text-brand-950">{arrived.token}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14.5px] font-medium text-white">{arrived.patientName}</div>
              <div className="text-[12.5px] text-brand-200">On the way to {arrived.room}</div>
            </div>
            <button onClick={() => start(arrived)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-paper px-3 text-[13px] font-medium text-brand-950 transition-colors hover:bg-white">
              Start <ArrowRight className="size-3.5" />
            </button>
            <button onClick={() => setArrived(undefined)} className="inline-flex size-9 items-center justify-center rounded-lg text-brand-100 hover:bg-white/10 hover:text-white" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </QueueContext.Provider>
  )
}
