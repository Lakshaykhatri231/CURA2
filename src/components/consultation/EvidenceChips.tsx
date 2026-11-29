import { Database, FileText, FlaskConical, MessageSquareQuote, Pill, Activity, UserRound } from 'lucide-react'
import type { Evidence } from '@/types'
import { cn } from '@/utils/cn'

const ICON = {
  transcript: MessageSquareQuote,
  lab: FlaskConical,
  prescription: Pill,
  consultation: FileText,
  vitals: Activity,
  profile: UserRound,
} as const

export function evidenceLabel(e: Evidence) {
  return e.kind === 'transcript' ? `T${e.segIndex}` : e.kind === 'profile' ? 'Profile' : e.ref
}

/**
 * Citations for one section: each claim with the line or record it came from.
 * Clicking a transcript citation jumps to that line; a record citation opens it.
 */
export function EvidenceChips({
  evidence,
  onCite,
  compact,
  className,
}: {
  evidence: Evidence[]
  onCite?: (e: Evidence) => void
  compact?: boolean
  className?: string
}) {
  if (!evidence.length) return null
  // Group by claim so "Fever" lists every line that supports it once
  const groups = new Map<string, Evidence[]>()
  for (const e of evidence) groups.set(e.claim, [...(groups.get(e.claim) ?? []), e])
  return (
    <div className={cn('mt-2', className)}>
      {!compact && (
        <div className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
          <Database className="size-3" aria-hidden="true" /> Evidence
        </div>
      )}
      <ul className="flex flex-wrap gap-1.5">
        {[...groups.entries()].map(([claim, list]) => {
          const tone = list[0]!.tone
          return (
            <li
              key={claim}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border py-0.5 pl-2 pr-0.5 text-[11.5px]',
                tone === 'danger' ? 'border-alert-line bg-alert-bg/60 text-alert' : tone === 'good' ? 'border-brand-200 bg-ok-bg/70 text-ok' : 'border-line bg-paper text-ink-2',
              )}
            >
              <span className="max-w-[260px] truncate">{claim}</span>
              {list.slice(0, 4).map((e) => {
                const Icon = ICON[e.kind]
                return (
                  <button
                    key={`${e.ref}-${e.claim}`}
                    type="button"
                    onClick={() => onCite?.(e)}
                    title={`${e.quote}${e.note ? `\n${e.note}` : ''}`}
                    data-cite={evidenceLabel(e)}
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded-[4px] px-1 py-px font-mono text-[10.5px] transition-colors',
                      e.kind === 'transcript' ? 'bg-brand-50 text-brand-700 hover:bg-brand-100' : 'bg-info-bg text-info hover:bg-[#d6e3f0]',
                      e.note && 'ring-1 ring-warn-line',
                    )}
                    aria-label={`Source ${evidenceLabel(e)}: ${e.quote}`}
                  >
                    <Icon className="size-2.5" aria-hidden="true" />
                    {evidenceLabel(e)}
                  </button>
                )
              })}
              {list.length > 4 && <span className="px-1 text-[10.5px] text-faint">+{list.length - 4}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
