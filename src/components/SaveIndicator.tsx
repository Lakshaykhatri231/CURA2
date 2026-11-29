import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { onSave } from '@/services/store'
import { cn } from '@/utils/cn'

/** "Saving… / Saved to record": shows every write to the patient record store. */
export function SaveIndicator({ className }: { className?: string }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  useEffect(() => {
    let t1: ReturnType<typeof setTimeout> | undefined
    let t2: ReturnType<typeof setTimeout> | undefined
    const off = onSave(() => {
      clearTimeout(t1)
      clearTimeout(t2)
      setState('saving')
      t1 = setTimeout(() => setState('saved'), 450)
      t2 = setTimeout(() => setState('idle'), 3200)
    })
    return () => {
      off()
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [])
  return (
    <div className={cn('inline-flex items-center gap-1.5 text-[12px]', state === 'idle' ? 'text-muted' : 'text-ok', className)} role="status" aria-live="polite" data-testid="save-indicator">
      {state === 'saving' ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <span className="relative flex size-2">
          {state === 'saved' && <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok/60" />}
          <span className={cn('relative inline-flex size-2 rounded-full', state === 'idle' ? 'bg-ok/50' : 'bg-ok')} />
        </span>
      )}
      {state === 'saving' ? 'Saving…' : state === 'saved' ? (
        <span className="inline-flex items-center gap-1">
          Saved to patient record <Check className="size-3" aria-hidden="true" />
        </span>
      ) : (
        'All changes saved'
      )}
    </div>
  )
}
