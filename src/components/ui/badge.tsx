import type { HTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/utils/cn'

const badgeVariants = cva('inline-flex items-center gap-1 rounded-[5px] font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0', {
  variants: {
    tone: {
      neutral: 'bg-sunken text-ink-2',
      brand: 'bg-brand-50 text-brand-700',
      ok: 'bg-ok-bg text-ok',
      warn: 'bg-warn-bg text-warn',
      alert: 'bg-alert-bg text-alert',
      info: 'bg-info-bg text-info',
      outline: 'border border-line text-muted bg-surface',
      draft: 'border border-dashed border-warn-line bg-warn-bg text-warn',
    },
    size: {
      sm: 'px-1.5 py-0.5 text-[11px]',
      md: 'px-2 py-0.5 text-[12px]',
    },
  },
  defaultVariants: { tone: 'neutral', size: 'md' },
})

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone, size }), className)} {...props} />
}
