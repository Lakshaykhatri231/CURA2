import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/utils/cn'

export function EmptyState({ icon: Icon, title, body, action, className }: { icon: LucideIcon; title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="mb-4 inline-flex size-11 items-center justify-center rounded-full border border-line bg-paper text-muted">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="text-[15px] font-medium text-ink">{title}</div>
      {body && <div className="mt-1 max-w-sm text-[13.5px] text-muted">{body}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
