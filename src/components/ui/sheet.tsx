import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

/**
 * A floating panel that slides in from one side of the screen. It does not
 * block the page behind it, so the microphone stays in reach while it is open.
 */
export function Sheet({
  open,
  onClose,
  side,
  title,
  icon,
  meta,
  children,
  className,
  testId,
}: {
  open: boolean
  onClose: () => void
  side: 'left' | 'right'
  title: string
  icon?: ReactNode
  meta?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const dx = side === 'left' ? -28 : 28
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.aside
          role="complementary"
          aria-labelledby={titleId}
          data-testid={testId}
          initial={{ opacity: 0, x: dx, scale: 0.985 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: dx * 0.7, scale: 0.99 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            'no-print fixed bottom-4 top-4 z-[38] flex w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[22px] border border-line/80 bg-surface/95 shadow-[0_30px_80px_-24px_rgb(15_42_33/0.35),0_2px_6px_rgb(15_42_33/0.05)] backdrop-blur-xl',
            side === 'left' ? 'left-4 origin-left' : 'right-4 origin-right',
            className,
          )}
        >
          <header className="flex items-center gap-2.5 border-b border-line/70 px-5 py-3.5">
            {icon && <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-sunken text-ink-2">{icon}</span>}
            <h2 id={titleId} className="min-w-0 flex-1 truncate text-[14.5px] font-semibold tracking-[-0.01em] text-ink">
              {title}
            </h2>
            {meta}
            <button onClick={onClose} className="-mr-1.5 grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink" aria-label={`Close ${title}`}>
              <X className="size-4" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</div>
        </motion.aside>
      )}
    </AnimatePresence>,
    document.body,
  )
}
