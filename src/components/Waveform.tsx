import { cn } from '@/utils/cn'

interface Props {
  levels: number[]
  mode: 'live' | 'idle' | 'paused' | 'demo'
  className?: string
}

/**
 * Microphone level bars. In `live` mode they mirror real mic input.
 * In `demo` mode nothing is being recorded, so the bars stay flat and dotted.
 */
export function Waveform({ levels, mode, className }: Props) {
  return (
    <div className={cn('flex h-14 items-center justify-center gap-[3px]', className)} aria-hidden="true">
      {levels.map((l, i) => {
        const center = 1 - Math.abs(i - (levels.length - 1) / 2) / (levels.length / 2)
        const h = mode === 'live' ? 4 + l * 52 * (0.55 + center * 0.45) : mode === 'paused' ? 4 : 3
        return (
          <span
            key={i}
            className={cn(
              'w-[3px] rounded-full transition-[height,background-color] duration-100 ease-out',
              mode === 'live' ? 'bg-brand-600' : mode === 'paused' ? 'bg-warn/50' : mode === 'demo' ? 'bg-line-strong' : 'bg-line-strong/70',
              mode === 'demo' && i % 2 === 1 && 'opacity-0',
            )}
            style={{ height: `${h}px` }}
          />
        )
      })}
    </div>
  )
}
