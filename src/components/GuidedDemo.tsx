import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { CheckCircle2, GripVertical, X, Mic, Pause, Play, PlayCircle, RotateCcw, SkipForward, Square } from 'lucide-react'
import { MOMENTS, nextKeyMoment, pauseGuidedDemo, resumeGuidedDemo, startGuidedDemo, stopGuidedDemo, useGuidedDemo } from '@/services/guidedDemo'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

/** "Start guided demo": runs one full OPD visit on its own and highlights each key moment. */
export function StartDemoButton({ className, size = 'lg' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const navigate = useNavigate()
  const { active } = useGuidedDemo()
  return (
    <Button size={size} variant="secondary" className={className} disabled={active} onClick={() => void startGuidedDemo(navigate)} data-testid="start-guided-demo">
      <PlayCircle /> Start guided demo
    </Button>
  )
}

const INVITE_KEY = 'cura.demoCard'
const invited = () => {
  try {
    return !!sessionStorage.getItem(INVITE_KEY)
  } catch {
    return true
  }
}
const rememberInvite = () => {
  try {
    sessionStorage.setItem(INVITE_KEY, '1')
  } catch {
    /* private mode */
  }
}

/** A small card on the Overview, once per visit: "Try the demo first". */
export function DemoInvite() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { active } = useGuidedDemo()
  const [open, setOpen] = useState(false)
  const onOverview = pathname === '/app' || pathname === '/app/'

  useEffect(() => {
    if (!onOverview || active || invited()) return
    const id = setTimeout(() => setOpen(true), 1200)
    return () => clearTimeout(id)
  }, [onOverview, active])
  useEffect(() => {
    if (active || !onOverview) setOpen(false)
    if (active) rememberInvite()
  }, [active, onOverview])

  const close = () => {
    rememberInvite()
    setOpen(false)
  }
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="no-print fixed bottom-5 right-5 z-[60] w-[min(320px,calc(100vw-40px))] rounded-2xl border border-line bg-surface p-4 pl-5 shadow-lift"
          aria-labelledby="demo-invite-title"
          data-testid="demo-invite"
        >
          <button type="button" onClick={close} className="absolute right-2 top-2 grid size-7 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink" aria-label="Close">
            <X className="size-3.5" />
          </button>
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">New here?</div>
          <div id="demo-invite-title" className="mt-1 text-[17px] font-semibold tracking-[-0.01em] text-ink">
            Try the demo first
          </div>
          <p className="mt-1 text-[13.5px] leading-snug text-ink-2">Watch one OPD visit play out in two minutes, voiced in Hinglish, with every key moment highlighted.</p>
          <div className="mt-3.5 flex items-center gap-3">
            <Button
              size="sm"
              className="h-9 px-4"
              onClick={() => {
                close()
                void startGuidedDemo(navigate)
              }}
            >
              <PlayCircle /> Start the demo
            </Button>
            <button type="button" onClick={close} className="text-[13px] text-muted hover:text-ink">
              Not now
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}

type Box = { top: number; left: number; width: number; height: number }

/** The highlight ring, its caption and the demo's own controls. Shown only while the demo runs. */
export function GuidedDemoOverlay() {
  const { active, caption, spot, intro, notice, done, paused } = useGuidedDemo()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  // The controls can be dragged anywhere on screen, out of the way of what is behind them
  const drag = useDragControls()
  const bounds = useRef<HTMLDivElement>(null)

  // "Try the demo first" on the homepage opens /app?demo=1
  useEffect(() => {
    if (pathname.startsWith('/app') && new URLSearchParams(search).get('demo') === '1' && !active) void startGuidedDemo(navigate)
  }, [pathname, search, active, navigate])
  const [box, setBox] = useState<Box>()

  // Follow the highlighted element as panels slide and the page scrolls
  useEffect(() => {
    if (!spot) return setBox(undefined)
    let raf = 0
    const tick = () => {
      const el = document.querySelector(spot.selector)
      if (el) {
        const r = el.getBoundingClientRect()
        const top = Math.max(6, r.top - 8)
        const height = Math.min(innerHeight - 12, r.bottom + 8) - top
        setBox((b) => (b && b.top === top && b.left === r.left - 8 && b.width === r.width + 16 && b.height === height ? b : { top, left: r.left - 8, width: r.width + 16, height }))
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [spot])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stopGuidedDemo()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  if (!active) return null
  // Caption card goes under the ring when there is room, otherwise above it, otherwise at the bottom
  const below = box && box.top + box.height + 190 < innerHeight
  const above = box && !below && box.top > 200
  const cardLeft = box ? Math.min(Math.max(16, box.left), innerWidth - 400) : 16

  return (
    <div className="no-print" data-testid="guided-demo">
      <AnimatePresence>
        {spot && box && (
          <motion.div key={spot.n} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="pointer-events-none fixed inset-0 z-[200]">
            <div
              className="absolute rounded-[18px] ring-[3px] ring-brand-500 transition-[top,left,width,height] duration-300 ease-out"
              style={{ ...box, boxShadow: '0 0 0 9999px rgb(10 25 20 / 0.55)' }}
            >
              <span className="absolute -inset-1.5 animate-pulse rounded-[22px] ring-4 ring-brand-200/60" />
            </div>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className={cn('absolute w-[min(384px,calc(100vw-32px))] rounded-2xl bg-surface p-4 shadow-lift', !below && !above && 'bottom-24')}
              style={below ? { top: box.top + box.height + 14, left: cardLeft } : above ? { top: box.top - 14, left: cardLeft, transform: 'translateY(-100%)' } : { left: cardLeft }}
              role="status"
              aria-live="polite"
            >
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
                Key moment {spot.n} of {MOMENTS}
              </div>
              <div className="mt-1 text-[16px] font-semibold tracking-[-0.01em] text-ink">{spot.title}</div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{spot.body}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Opening card: what the demo is about to show */}
      <AnimatePresence>
        {intro && (
          <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="fixed inset-0 z-[200] grid place-items-center bg-[rgb(10_25_20/0.55)] p-4">
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[460px] rounded-2xl bg-surface p-6 shadow-lift"
              role="dialog"
              aria-labelledby="demo-intro-title"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
                <PlayCircle className="size-4" aria-hidden="true" /> Guided demo
              </div>
              <h2 id="demo-intro-title" className="mt-2 text-[22px] font-semibold tracking-[-0.015em] text-ink">
                One OPD visit, start to finish
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
                Watch Dr. Menon see token 21: a Hinglish conversation, the clinical note, the prescription and the health record. Cura clicks through on its own and highlights the {MOMENTS} key moments.
              </p>
              <ul className="mt-4 space-y-1.5 text-[13px] text-ink-2">
                <li>· Turn the sound on: the conversation is voiced.</li>
                <li>· Demo data is reset to the start of the day.</li>
                <li>· Press Stop or Esc at any time.</li>
              </ul>
              <div className="mt-5 h-1 overflow-hidden rounded-full bg-sunken">
                <motion.div className="h-full bg-brand-600" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 5, ease: 'linear' }} />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Short notices between moments */}
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice.title}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 top-[84px] z-[200] mx-auto flex w-fit max-w-[calc(100vw-32px)] items-center gap-3 rounded-2xl bg-ink px-5 py-3.5 text-paper shadow-lift"
            role="status"
            aria-live="polite"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600">
              <Mic className="size-4" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">{notice.title}</span>
              <span className="block text-[13px] text-paper/75">{notice.body}</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Closing card */}
      <AnimatePresence>
        {done && (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="fixed inset-0 z-[220] grid place-items-center bg-[rgb(10_25_20/0.55)] p-4">
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[460px] rounded-2xl bg-surface p-6 shadow-lift"
              role="dialog"
              aria-modal="true"
              aria-labelledby="demo-done-title"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
                <CheckCircle2 className="size-4" aria-hidden="true" /> Guided demo ended
              </div>
              <h2 id="demo-done-title" className="mt-2 text-[22px] font-semibold tracking-[-0.015em] text-ink">
                One visit, from queue to health record
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-2">
                Ramesh Kumar Sharma’s prescription is signed and synced, and token 22, Priya Nair, has been called in. You saw all {MOMENTS} key moments.
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" onClick={() => void startGuidedDemo(navigate)}>
                  <RotateCcw /> Watch again
                </Button>
                <Button onClick={stopGuidedDemo} data-autofocus>
                  Close
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The demo's own controls, out of the way of the consultation dock */}
      <div ref={bounds} className="pointer-events-none fixed inset-3 z-[209]" aria-hidden="true" />
      {!done && (
        <motion.div
          drag
          dragControls={drag}
          dragListener={false}
          dragMomentum={false}
          dragElastic={0}
          dragConstraints={bounds}
          className="fixed bottom-5 left-5 z-[210] flex max-w-[calc(100vw-40px)] items-center gap-1.5 rounded-full border border-line/80 bg-surface/95 py-1.5 pl-3.5 pr-1.5 shadow-lift backdrop-blur" role="region" aria-label="Guided demo controls">
          <button
            type="button"
            onPointerDown={(e) => drag.start(e)}
            className="-ml-2 grid h-8 w-5 shrink-0 cursor-grab touch-none place-items-center rounded-full text-faint hover:text-ink-2 active:cursor-grabbing"
            aria-label="Drag to move the demo controls"
            title="Drag to move"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
          <span className="relative flex size-2 shrink-0" aria-hidden="true">
            {!paused && <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/60" />}
            <span className={cn('relative size-2 rounded-full', paused ? 'bg-warn' : 'bg-brand-500')} />
          </span>
          <span className="mr-1 min-w-0 max-w-[150px] truncate text-[13px] text-ink-2 xl:max-w-[175px]" aria-live="polite" title={caption}>
            <span className="font-semibold text-ink">{paused ? 'Paused' : 'Guided demo'}</span> · {caption}
          </span>
          <button
            type="button"
            onClick={paused ? resumeGuidedDemo : pauseGuidedDemo}
            className={cn('grid size-8 shrink-0 place-items-center rounded-full border hover:border-line-strong hover:bg-paper', paused ? 'border-brand-600 text-brand-700' : 'border-line text-ink')}
            aria-label={paused ? 'Resume the demo' : 'Pause the demo'}
            title={paused ? 'Resume' : 'Pause'}
            data-testid="demo-pause"
          >
            {paused ? <Play className="size-3.5 fill-current" aria-hidden="true" /> : <Pause className="size-3.5 fill-current" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={nextKeyMoment}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-medium text-ink hover:border-line-strong hover:bg-paper"
            title="Skip to the next key moment (stops the conversation if it is playing)"
            data-testid="demo-next"
          >
            <SkipForward className="size-3 fill-current" aria-hidden="true" /> Next<span className="sr-only"> key moment</span>
          </button>
          <button type="button" onClick={stopGuidedDemo} className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-paper hover:bg-brand-900" aria-label="Stop the demo" title="Stop (Esc)">
            <Square className="size-3 fill-current" aria-hidden="true" />
          </button>
        </motion.div>
      )}
    </div>
  )
}
