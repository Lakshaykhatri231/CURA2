import { cn } from '@/utils/cn'
import { initials } from '@/utils/ids'

const TONES = ['bg-brand-100 text-brand-900', 'bg-[#ece3d3] text-[#5b4524]', 'bg-[#dfe7ef] text-[#24435f]', 'bg-[#eadfe4] text-[#5a2f43]', 'bg-[#e3e8dc] text-[#3b4a2a]']

export function PatientAvatar({ name, id, size = 'md', className }: { name: string; id: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const tone = TONES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-[0.02em]',
        size === 'sm' && 'size-8 text-[11.5px]',
        size === 'md' && 'size-10 text-[13px]',
        size === 'lg' && 'size-14 text-[17px]',
        tone,
        className,
      )}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}
