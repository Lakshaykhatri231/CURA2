import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, MessageCircleQuestion } from 'lucide-react'
import type { OpeningQuestion, ScreenQuestion } from '@/services/visitBriefing'
import { cn } from '@/utils/cn'

type Tab = 'check' | 'follow'

/**
 * Questions to ask as the patient sits down: "have you noticed…" checks from
 * the conditions on record, and follow-ups from the last visit. Tap one once
 * it has been asked.
 */
export function AskFirst({
  screens,
  followUps,
  storageKey,
  onSource,
  className,
  bare,
}: {
  screens: ScreenQuestion[]
  followUps: OpeningQuestion[]
  storageKey: string
  onSource?: (ref: string) => void
  className?: string
  /** Inside a panel that already has a title: drop the card frame and heading */
  bare?: boolean
}) {
  const [tab, setTab] = useState<Tab>(screens.length ? 'check' : 'follow')
  const [asked, setAsked] = useState<string[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  const toggle = (id: string) => {
    const next = asked.includes(id) ? asked.filter((x) => x !== id) : [...asked, id]
    setAsked(next)
    sessionStorage.setItem(storageKey, JSON.stringify(next))
  }
  const all = [...screens.map((q) => q.id), ...followUps.map((q) => q.id)]
  const done = all.filter((id) => asked.includes(id)).length
  if (!all.length) return null

  const items =
    tab === 'check'
      ? screens.map((q) => ({ id: q.id, question: q.question, why: q.why, source: undefined as undefined | { ref: string; label: string } }))
      : followUps.map((q) => ({ id: q.id, question: q.question, why: q.why, source: { ref: q.sourceRef, label: q.sourceLabel } }))

  return (
    <section className={cn(!bare && 'overflow-hidden rounded-2xl border border-line bg-surface', className)} aria-label="Questions to ask first" data-testid="opening-questions">
      <div className={cn('flex items-center justify-between gap-3 px-4 pb-3 pt-4', bare && 'hidden')}>
        <h2 className="inline-flex items-center gap-2 text-[14px] font-semibold">
          <span className="grid size-7 place-items-center rounded-lg bg-warn-bg text-warn">
            <MessageCircleQuestion className="size-4" aria-hidden="true" />
          </span>
          Ask first
        </h2>
        <span className="tabular text-[12px] text-muted">
          {done} of {all.length} asked
        </span>
      </div>
      {bare && (
        <p className="tabular mx-4 mb-2 mt-4 text-[12px] text-muted">
          {done} of {all.length} asked · tap a question once you have asked it
        </p>
      )}
      <div className="mx-4 mb-1 h-1 overflow-hidden rounded-full bg-sunken">
        <motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${(done / all.length) * 100}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} />
      </div>

      <div className="mx-4 mt-3 grid grid-cols-2 rounded-lg bg-sunken p-0.5 text-[12.5px]" role="tablist" aria-label="Kind of question">
        {(
          [
            ['check', `Check for · ${screens.length}`],
            ['follow', `Follow up · ${followUps.length}`],
          ] as const
        ).map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={cn('relative rounded-md py-1.5 font-medium transition-colors', tab === key ? 'text-ink' : 'text-muted hover:text-ink-2')}>
            {tab === key && <motion.span layoutId="askfirst-tab" className="absolute inset-0 rounded-md bg-surface shadow-hairline" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.ol key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="space-y-2 p-4">
          {items.length === 0 && <li className="py-4 text-center text-[13px] text-muted">Nothing from the record for this visit.</li>}
          {items.map((q, i) => {
            const isDone = asked.includes(q.id)
            // Say where a question comes from once, not under every question from the same record
            const showWhy = i === 0 || items[i - 1]!.why !== q.why || !!q.source
            return (
              <li key={q.id}>
                <div
                  className={cn(
                    'group flex w-full gap-3 rounded-xl border p-3 text-left transition-colors',
                    isDone ? 'border-transparent bg-paper' : 'border-line bg-surface hover:border-brand-200 hover:bg-brand-50/40',
                  )}
                >
                  <button
                    onClick={() => toggle(q.id)}
                    className={cn(
                      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border transition-all',
                      isDone ? 'scale-100 border-brand-600 bg-brand-600 text-white' : 'border-line-strong text-transparent group-hover:border-brand-500',
                    )}
                    aria-label={isDone ? 'Mark as not asked' : 'Mark as asked'}
                    aria-pressed={isDone}
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[14px] leading-snug transition-colors', isDone ? 'text-muted line-through decoration-line-strong' : 'text-ink')}>{q.question}</p>
                    {showWhy && (
                      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] leading-snug text-muted">
                        {q.why}
                        {q.source && (
                          <button onClick={() => onSource?.(q.source!.ref)} className="rounded-[4px] bg-info-bg px-1 py-px font-mono text-[10.5px] text-info hover:underline">
                            {q.source.label}
                          </button>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </motion.ol>
      </AnimatePresence>
    </section>
  )
}
