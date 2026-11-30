import { Sparkles } from 'lucide-react'
import { setAIEnabled, useAI } from '@/services/ai'
import { cn } from '@/utils/cn'

/**
 * Which AI providers the server has keys for, and a switch to fall back to
 * the local engine. Without keys it says "key not set" and what is used instead.
 */
export function AIStatus({ className }: { className?: string }) {
  const { status, enabled } = useAI()
  const any = status.sarvam || status.gemini
  if (!any)
    return (
      <div className={cn('text-[12px]', className)} data-testid="ai-status">
        <div className="flex items-center gap-1.5 font-medium text-ink-2">
          <Sparkles className="size-3.5 text-muted" aria-hidden="true" /> AI
        </div>
        <ul className="mt-1 space-y-0.5 text-muted">
          <li>Sarvam · key not set, browser speech used</li>
          <li>Gemini · key not set, local notes used</li>
        </ul>
      </div>
    )
  const dot = (on: boolean) => <span className={cn('inline-block size-1.5 rounded-full', on ? 'bg-ok' : 'bg-line-strong')} aria-hidden="true" />
  return (
    <div className={cn('text-[12px]', className)} data-testid="ai-status">
      <div className="flex items-center gap-1.5 font-medium text-ink-2">
        <Sparkles className="size-3.5 text-brand-600" aria-hidden="true" /> AI
        {(
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Use AI providers"
            onClick={() => setAIEnabled(!enabled)}
            className={cn('ml-auto inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors', enabled ? 'bg-brand-600' : 'bg-line-strong')}
          >
            <span className={cn('size-3 rounded-full bg-white shadow transition-transform', enabled && 'translate-x-3')} />
          </button>
        )}
      </div>
      {(
        <ul className={cn('mt-1 space-y-0.5 text-muted', !enabled && 'opacity-60')}>
          <li className="flex items-center gap-1.5" title={status.models.stt ?? undefined}>
            {dot(enabled && status.sarvam)} Sarvam · speech {status.sarvam ? '' : '· key not set'}
          </li>
          <li className="flex items-center gap-1.5" title={status.models.notes ?? undefined}>
            {dot(enabled && status.gemini)} Gemini · notes {status.gemini ? '' : '· key not set'}
          </li>
          {!enabled && <li>Off: using the local engine</li>}
        </ul>
      )}
    </div>
  )
}
