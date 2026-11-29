import { CheckCircle2, CircleDot, Loader2, Pause, Sparkles, FileText, FlaskConical } from 'lucide-react'
import { cn } from '@/utils/cn'

export type CapturePhase = 'ready' | 'listening' | 'paused' | 'processing' | 'generating' | 'review' | 'completed' | 'demo'

const MAP: Record<CapturePhase, { label: string; cls: string; Icon: typeof Pause; spin?: boolean; pulse?: boolean }> = {
  ready: { label: 'Ready', cls: 'bg-sunken text-ink-2', Icon: CircleDot },
  listening: { label: 'Listening', cls: 'bg-alert-bg text-rec', Icon: CircleDot, pulse: true },
  demo: { label: 'Playing demo transcript', cls: 'bg-warn-bg text-warn border border-dashed border-warn-line', Icon: FlaskConical },
  paused: { label: 'Paused', cls: 'bg-warn-bg text-warn', Icon: Pause },
  processing: { label: 'Processing', cls: 'bg-info-bg text-info', Icon: Loader2, spin: true },
  generating: { label: 'Generating clinical notes', cls: 'bg-brand-50 text-brand-700', Icon: Sparkles, pulse: true },
  review: { label: 'Review', cls: 'bg-brand-50 text-brand-700', Icon: FileText },
  completed: { label: 'Completed', cls: 'bg-ok-bg text-ok', Icon: CheckCircle2 },
}

export function StatusPill({ phase, className }: { phase: CapturePhase; className?: string }) {
  const m = MAP[phase]
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium', m.cls, className)}>
      <m.Icon className={cn('size-3.5', m.spin && 'animate-spin', m.pulse && 'animate-pulse')} aria-hidden="true" />
      {m.label}
    </span>
  )
}

const STEPS = ['Capture', 'Clinical notes', 'Prescription', 'Approved']

export function FlowStepper({ current }: { current: 0 | 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-[12.5px]" aria-label="Consultation progress">
      {STEPS.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5',
              i < current ? 'text-brand-700' : i === current ? 'font-medium text-ink' : 'text-faint',
            )}
            aria-current={i === current ? 'step' : undefined}
          >
            <span
              className={cn(
                'inline-flex size-5 items-center justify-center rounded-full text-[10.5px] font-semibold',
                i < current ? 'bg-brand-100 text-brand-700' : i === current ? 'bg-brand text-paper' : 'border border-line text-faint',
              )}
            >
              {i < current ? '✓' : i + 1}
            </span>
            <span className={i === current ? 'hidden sm:inline' : 'sr-only'}>{s}</span>
          </span>
          {i < STEPS.length - 1 && <span className={cn('h-px w-5 sm:w-8', i < current ? 'bg-brand-200' : 'bg-line')} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  )
}
