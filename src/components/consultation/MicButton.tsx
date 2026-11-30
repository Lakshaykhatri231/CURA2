import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Mic, MicOff, Pause } from 'lucide-react'
import { cn } from '@/utils/cn'

type MicState = 'ready' | 'listening' | 'paused' | 'demo'

const SIZES = {
  md: { box: 240, btn: 112, icon: 'size-10', bars: 48, reach: 30 },
  xl: { box: 480, btn: 172, icon: 'size-14', bars: 72, reach: 74 },
}

/** A soft, speech-like wave for the demo, where there is no microphone to listen to. */
function useDemoVoice(active: boolean, count = 28) {
  const [levels, setLevels] = useState<number[]>(() => Array(count).fill(0))
  const t0 = useRef(0)
  useEffect(() => {
    if (!active) {
      setLevels(Array(count).fill(0))
      return
    }
    let frame = 0
    let last = 0
    t0.current = performance.now()
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick)
      if (t - last < 60) return
      last = t
      const s = (t - t0.current) / 1000
      // Syllables: a fast beat inside slower phrases, with short pauses between them
      const phrase = Math.max(0, Math.sin(s * 1.3) * 0.6 + Math.sin(s * 0.47) * 0.5 + 0.25)
      const syllable = 0.55 + 0.45 * Math.abs(Math.sin(s * 9.5))
      setLevels(Array.from({ length: count }, (_, i) => Math.min(1, phrase * syllable * (1 - i / count) * (0.75 + Math.random() * 0.5))))
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, count])
  return levels
}

/**
 * The one control on the consultation screen. While it listens it turns
 * green, and a ring of bars round it stretches with the voice: the louder
 * the speech, the longer the bars and the brighter the glow.
 */
export function MicButton({
  state,
  level,
  levels,
  supported,
  onToggle,
  disabled,
  size = 'md',
}: {
  state: MicState
  /** 0–1 overall microphone level (0 when not listening) */
  level: number
  /** Per-band levels from the microphone, 0–1 */
  levels?: number[]
  supported: boolean
  onToggle: () => void
  disabled?: boolean
  size?: keyof typeof SIZES
}) {
  const live = state === 'listening'
  const demo = state === 'demo'
  const active = live || demo
  const s = SIZES[size]
  const fake = useDemoVoice(demo)
  // The voiced sample passes its own levels; the typed sample uses a speech-like wave
  const bands = live ? (levels ?? []) : demo ? (levels ?? fake) : []
  const loud = active ? Math.max(live ? level : 0, bands.length ? bands.reduce((a, b) => a + b, 0) / bands.length * 1.8 : 0) : 0
  const voice = Math.min(1, loud)
  const circle = { width: s.btn, height: s.btn }
  const radius = s.btn / 2 + 14

  return (
    <div className="relative grid place-items-center" style={{ width: s.box, height: s.box }}>
      {/* Glow that swells with the voice */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute rounded-full blur-3xl transition-[transform,opacity,background-color] duration-150 ease-out',
          active ? 'bg-[#5dffb4]/40' : state === 'paused' ? 'bg-[#e8c98f]/30' : 'bg-brand-200/45',
          !active && 'animate-[q-breathe_3.4s_ease-in-out_infinite]',
        )}
        style={{ width: s.btn * 2, height: s.btn * 2, transform: `scale(${1 + voice * 0.55})`, opacity: active ? 0.55 + voice * 0.45 : undefined }}
      />

      {/* Ring of bars: each one follows a band of the voice */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {Array.from({ length: s.bars }, (_, i) => {
          const t = i / s.bars
          const mirror = t < 0.5 ? t * 2 : (1 - t) * 2
          const v = bands.length ? (bands[Math.min(bands.length - 1, Math.floor(mirror * (bands.length - 1)))] ?? 0) : 0
          const len = active ? 4 + v * s.reach : 3
          return (
            <span
              key={i}
              className={cn('absolute left-1/2 top-1/2 w-[3px] origin-top rounded-full transition-[height,opacity,background-color] duration-100 ease-out', active ? 'bg-brand-600' : 'bg-brand-600/25')}
              style={{
                marginLeft: -1.5,
                height: len,
                opacity: active ? 0.35 + v * 0.65 : 1,
                transform: `rotate(${t * 360}deg) translateY(${radius}px)`,
                backgroundImage: active ? 'linear-gradient(to bottom, #2f6d58, #5dffb4)' : undefined,
              }}
            />
          )
        })}
      </div>

      {/* Slow pulse rings while it listens */}
      {active &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={`${state}-${i}`}
            aria-hidden="true"
            className="absolute rounded-full border-2 border-brand-500/40"
            style={circle}
            initial={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: (radius + s.reach) / (s.btn / 2), opacity: 0 }}
            transition={{ duration: 2.8, repeat: Infinity, delay: i * 0.93, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      {state === 'paused' && (
        <motion.span
          aria-hidden="true"
          className="absolute rounded-full border-2 border-dashed border-[#c99a4a]"
          style={{ width: s.btn * 1.16, height: s.btn * 1.16 }}
          animate={{ rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
        />
      )}
      {state === 'ready' &&
        [0, 1].map((i) => (
          <motion.span
            key={i}
            aria-hidden="true"
            className="absolute rounded-full border border-brand/30"
            style={circle}
            animate={{ scale: [1, 1.5], opacity: [0.7, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, delay: i * 1.6, ease: 'easeOut' }}
          />
        ))}

      <button
        onClick={onToggle}
        disabled={disabled}
        style={{ ...circle, transform: `scale(${1 + voice * 0.07})` }}
        className={cn(
          'relative inline-flex items-center justify-center rounded-full text-white ring-1 ring-inset ring-white/15 transition-[background-color,box-shadow,transform] duration-150 ease-out hover:brightness-110 active:scale-[0.96] disabled:opacity-60',
          active
            ? 'bg-[radial-gradient(circle_at_35%_30%,#3f8569,#1e4a3c_70%)] shadow-[0_0_0_5px_rgb(93_255_180/0.28),0_24px_60px_-14px_rgb(30_74_60/0.7),inset_0_2px_0_rgb(255_255_255/0.18)]'
            : state === 'paused'
              ? 'bg-[#a8731d] shadow-[0_24px_60px_-16px_rgb(138_90_18/0.6),inset_0_2px_0_rgb(255_255_255/0.18)]'
              : 'bg-brand shadow-[0_24px_60px_-14px_rgb(30_74_60/0.6),inset_0_2px_0_rgb(255_255_255/0.16)]',
        )}
        aria-label={live ? 'Pause listening' : demo ? 'Pause conversation' : state === 'paused' ? 'Resume listening' : 'Start listening'}
        aria-pressed={live}
        data-testid="mic-button"
      >
        {active ? (
          <span className="relative grid place-items-center">
            <Mic className={s.icon} strokeWidth={1.6} />
            <Pause className="absolute -bottom-1 -right-3 size-5 rounded-full bg-[#5dffb4] p-1 text-[#0f2a21]" strokeWidth={3} />
          </span>
        ) : supported ? (
          <Mic className={s.icon} strokeWidth={1.6} />
        ) : (
          <MicOff className={s.icon} strokeWidth={1.6} />
        )}
      </button>
    </div>
  )
}
