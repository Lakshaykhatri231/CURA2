import { Fragment } from 'react'
import { highlightClinical, TONE_CLASS } from '@/services/highlight'
import { cn } from '@/utils/cn'

/** Renders text with clinical keywords coloured: red = needs attention, green = reassuring. */
export function Highlighted({ text, className, keys = true }: { text: string; className?: string; keys?: boolean }) {
  const runs = highlightClinical(text)
  return (
    <span className={className}>
      {runs.map((r, i) =>
        r.tone && (keys || r.tone !== 'key') ? (
          <mark key={i} className={TONE_CLASS[r.tone]} data-tone={r.tone}>
            {r.text}
          </mark>
        ) : (
          <Fragment key={i}>{r.text}</Fragment>
        ),
      )}
    </span>
  )
}

export function HighlightLegend({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted', className)}>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-alert" aria-hidden="true" /> Red: needs attention
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-ok" aria-hidden="true" /> Green: sign of recovery
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="font-semibold text-ink">Bold</span> medicine, dose, duration
      </span>
    </div>
  )
}
