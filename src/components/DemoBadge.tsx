import { FlaskConical } from 'lucide-react'
import { cn } from '@/utils/cn'

export function DemoBadge({ className, label = 'Demo mode · fictional data' }: { className?: string; label?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-dashed border-warn-line bg-warn-bg px-2.5 py-1 text-[11.5px] font-medium text-warn', className)}>
      <FlaskConical className="size-3" aria-hidden="true" />
      {label}
    </span>
  )
}
