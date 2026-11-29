import { motion } from 'framer-motion'
import { Mic, MicOff, Pause } from 'lucide-react'
import { cn } from '@/utils/cn'

type MicState = 'ready' | 'listening' | 'paused' | 'demo'

const SIZES = {
  md: { box: 220, btn: 112, icon: 'size-10' },
  xl: { box: 460, btn: 172, icon: 'size-14' },
}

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
  size = 'md',
}: {
  state: MicState
  /** 0–1 microphone level (0 when not listening) */
  level: number
  supported: boolean
  onToggle: () => void
  disabled?: boolean
  size?: keyof typeof SIZES
}) {
  const live = state === 'listening'
  const demo = state === 'demo'
  const pulsing = live || demo
  const ringColor = live ? 'bg-rec' : 'bg-brand'
  const s = SIZES[size]
  const circle = { width: s.btn, height: s.btn }
  const reach = size === 'xl' ? 2.5 : 1.95

  return (
    <div className="relative grid place-items-center" style={{ width: s.box, height: s.box }}>
      {/* Soft glow that breathes with the voice */}
      <motion.span
        aria-hidden="true"
        className={cn('absolute rounded-full blur-3xl', live ? 'bg-rec/25' : state === 'paused' ? 'bg-[#e8c98f]/30' : 'bg-brand-200/45')}
        style={{ width: s.btn * 1.9, height: s.btn * 1.9 }}
        animate={live ? { scale: 1 + level * 0.5, opacity: 0.9 } : { scale: [1, 1.12, 1], opacity: [0.6, 0.95, 0.6] }}
        transition={live ? { duration: 0.12 } : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      />
      {/* Expanding pulse rings */}
      {pulsing &&
        [0, 1, 2, 3].map((i) => (
          <motion.span
            key={`${state}-${i}`}
            aria-hidden="true"
            className={cn('absolute rounded-full', ringColor)}
            style={circle}
            initial={{ scale: 1, opacity: 0.28 }}
            animate={{ scale: live ? reach + level * 0.4 : reach * 0.82, opacity: 0 }}
            transition={{ duration: live ? 2.6 : 3.4, repeat: Infinity, delay: i * (live ? 0.65 : 0.85), ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      {/* Level ring: grows with the voice */}
      {live && (
        <span
          aria-hidden="true"
          className="absolute rounded-full border-2 border-rec/40 transition-transform duration-100 ease-out"
          style={{ ...circle, transform: `scale(${1.08 + level * 0.36})` }}
        />
      )}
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
        style={circle}
        className={cn(
          'relative inline-flex items-center justify-center rounded-full text-white ring-1 ring-inset ring-white/15 transition-[background-color,box-shadow,transform] duration-200 hover:scale-[1.02] active:scale-[0.96] disabled:opacity-60',
          live
            ? 'bg-rec shadow-[0_24px_60px_-14px_rgb(194_65_45/0.7),inset_0_2px_0_rgb(255_255_255/0.18)]'
            : state === 'paused'
              ? 'bg-[#a8731d] shadow-[0_24px_60px_-16px_rgb(138_90_18/0.6),inset_0_2px_0_rgb(255_255_255/0.18)]'
              : 'bg-brand shadow-[0_24px_60px_-14px_rgb(30_74_60/0.6),inset_0_2px_0_rgb(255_255_255/0.16)] hover:bg-brand-700',
        )}
        aria-label={live ? 'Pause listening' : demo ? 'Pause demo transcript' : state === 'paused' ? 'Resume listening' : 'Start listening'}
        aria-pressed={live}
        data-testid="mic-button"
      >
        {pulsing ? <Pause className={s.icon} strokeWidth={1.6} /> : supported ? <Mic className={s.icon} strokeWidth={1.6} /> : <MicOff className={s.icon} strokeWidth={1.6} />}
      </button>
    </div>
  )
}
