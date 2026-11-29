import { useState } from 'react'
import { Check, Lightbulb } from 'lucide-react'
import type { OpeningQuestion } from '@/services/visitBriefing'
import { cn } from '@/utils/cn'

/** "Start with these": follow-ups suggested from the last visit, each with its source. */
export function OpeningQuestions({ questions, storageKey, onSource, className }: { questions: OpeningQuestion[]; storageKey: string; onSource?: (ref: string) => void; className?: string }) {
  const [asked, setAsked] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  if (!questions.length) return null
  const toggle = (id: string) => {
    const next = asked.includes(id) ? asked.filter((x) => x !== id) : [...asked, id]
    setAsked(next)
    sessionStorage.setItem(storageKey, JSON.stringify(next))
  }
  return (
    <section className={cn('rounded-xl border border-line bg-surface', className)} aria-label="Suggested opening questions" data-testid="opening-questions">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold">
          <Lightbulb className="size-4 text-warn" aria-hidden="true" /> Start with these
        </h2>
        <span className="text-[11.5px] text-muted">From the last visit and records</span>
      </div>
      <ol className="divide-y divide-line">
        {questions.map((q, i) => {
          const done = asked.includes(q.id)
          return (
            <li key={q.id} className="flex gap-3 px-4 py-3">
              <button
                onClick={() => toggle(q.id)}
                className={cn(
                  'mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border text-[10.5px] font-semibold transition-colors',
                  done ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong text-muted hover:border-brand-600',
                )}
                aria-label={done ? 'Mark as not asked' : 'Mark as asked'}
                aria-pressed={done}
              >
                {done ? <Check className="size-3" /> : i + 1}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn('text-[13.5px] leading-snug text-ink', done && 'text-muted line-through decoration-line-strong')}>{q.question}</p>
                <p className="mt-1 text-[12px] leading-snug text-muted">
                  {q.why}{' '}
                  <button onClick={() => onSource?.(q.sourceRef)} className="rounded-[4px] bg-info-bg px-1 py-px font-mono text-[10.5px] text-info hover:underline">
                    {q.sourceLabel}
                  </button>
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
