import { motion } from 'framer-motion'
import { Mic, MicOff, Pause } from 'lucide-react'
import { cn } from '@/utils/cn'

type MicState = 'ready' | 'listening' | 'paused' | 'demo'

/**
 * The one control on the consultation screen. Concentric rings pulse out of
 * it while listening, and their size follows the real microphone level.
 */
export function MicButton({
  state,
  level,
  supported,
  onToggle,
  disabled,
}: {
  state: MicState
  /** 0–1 microphone level (0 when not listening) */
  level: number
  supported: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  const live = state === 'listening'
  const demo = state === 'demo'
  const pulsing = live || demo
  const ringColor = live ? 'bg-rec' : demo ? 'bg-ink-2' : 'bg-brand'

  return (
    <div className="relative grid size-[220px] place-items-center">
      {/* Expanding pulse rings */}
      {pulsing &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={`${state}-${i}`}
            aria-hidden="true"
            className={cn('absolute size-[112px] rounded-full', ringColor)}
            initial={{ scale: 1, opacity: 0.32 }}
            animate={{ scale: live ? 1.95 + level * 0.35 : 1.6, opacity: 0 }}
            transition={{ duration: live ? 2.1 : 3, repeat: Infinity, delay: i * (live ? 0.7 : 1), ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      {/* Level ring: grows with the voice */}
      {live && (
        <span
          aria-hidden="true"
          className="absolute size-[112px] rounded-full border-2 border-rec/40 transition-transform duration-100 ease-out"
          style={{ transform: `scale(${1.08 + level * 0.32})` }}
        />
      )}
      {state === 'paused' && <span aria-hidden="true" className="absolute size-[128px] rounded-full border-2 border-dashed border-[#c99a4a]" />}
      {state === 'ready' && (
        <motion.span
          aria-hidden="true"
          className="absolute size-[112px] rounded-full border border-brand/30"
          animate={{ scale: [1, 1.12, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <button
        onClick={onToggle}
        disabled={disabled}
        className={cn(
          'relative inline-flex size-[112px] items-center justify-center rounded-full text-white transition-[background-color,box-shadow,transform] duration-200 active:scale-[0.96] disabled:opacity-60',
          live
            ? 'bg-rec shadow-[0_18px_44px_-12px_rgb(194_65_45/0.65)]'
            : state === 'paused'
              ? 'bg-[#a8731d] shadow-[0_18px_44px_-14px_rgb(138_90_18/0.55)]'
              : demo
                ? 'bg-ink-2'
                : 'bg-brand shadow-[0_18px_44px_-12px_rgb(30_74_60/0.55)] hover:bg-brand-700',
        )}
        aria-label={live ? 'Pause listening' : demo ? 'Pause demo transcript' : state === 'paused' ? 'Resume listening' : 'Start listening'}
        aria-pressed={live}
      >
        {pulsing ? <Pause className="size-10" strokeWidth={1.75} /> : supported ? <Mic className="size-10" strokeWidth={1.75} /> : <MicOff className="size-10" strokeWidth={1.75} />}
      </button>
    </div>
  )
}
