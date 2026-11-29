import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUp, CornerDownRight, FileSearch, Loader2, Mic, MicOff, Sparkles } from 'lucide-react'
import type { CuraDB, Patient } from '@/types'
import { askHistory, SUGGESTED_QUESTIONS, type AnswerSource, type AssistantAnswer } from '@/services/historyAssistant'
import { useSpeechRecognition } from '@/hooks/useSpeechRecognition'
import { TrendChart } from './TrendChart'
import { Badge } from './ui/badge'
import { formatShortDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

const KIND_LABEL: Record<AnswerSource['kind'], string> = {
  consultation: 'Visit',
  prescription: 'Rx',
  lab: 'Lab',
  vitals: 'Vitals',
  profile: 'Profile',
}

function SourceList({ sources, onSource }: { sources: AnswerSource[]; onSource?: (id: string) => void }) {
  if (!sources.length) return null
  return (
    <div className="mt-3">
      <div className="eyebrow mb-1.5 !text-[10px]">Sources · {sources.length}</div>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((s) => (
          <button
            key={s.id + s.date}
            onClick={() => onSource?.(s.id)}
            className="group inline-flex items-center gap-1.5 rounded-[5px] border border-line bg-paper px-1.5 py-0.5 text-[11.5px] text-ink-2 transition-colors hover:border-brand-200 hover:bg-brand-50"
            title={s.label}
          >
            <span className="font-semibold text-brand-700">{KIND_LABEL[s.kind]}</span>
            <span className="tabular text-muted">{formatShortDate(s.date)}</span>
            <span className="hidden font-mono text-[10.5px] text-faint sm:inline">{s.id}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function AnswerCard({ a, onSource }: { a: AssistantAnswer; onSource?: (id: string) => void }) {
  return (
    <motion.article initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="py-4">
      <div className="mb-2 flex items-start gap-2 text-[13.5px] text-ink-2">
        <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" />
        <span className="font-medium text-ink">{a.query}</span>
      </div>
      <div className={cn('rounded-lg px-4 py-3', a.found ? 'bg-paper' : 'border border-dashed border-line-strong bg-transparent')}>
        {!a.found && (
          <Badge tone="neutral" size="sm" className="mb-2">
            <FileSearch /> Not found in records
          </Badge>
        )}
        <p className="text-[14px] leading-relaxed text-ink">{a.text}</p>
        {a.bullets && a.bullets.length > 0 && (
          <ul className="mt-2 space-y-1 text-[13.5px] leading-relaxed text-ink-2">
            {a.bullets.map((b) => (
              <li key={b} className="flex gap-2">
                <span className="mt-[9px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
                {b}
              </li>
            ))}
          </ul>
        )}
        {a.chart && <TrendChart spec={a.chart} className="mt-3" />}
        {a.table && (
          <div className="mt-3 overflow-x-auto rounded-md border border-line bg-surface scrollbar-thin">
            <table className="w-full min-w-[420px] text-[12.5px]">
              <thead className="bg-paper text-left text-muted">
                <tr>
                  {a.table.columns.map((c, i) => (
                    <th key={c} className={cn('px-3 py-2 font-medium', i > 0 && a.intent === 'compare-labs' && i < 4 && 'text-right')}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.table.rows.map((r, ri) => (
                  <tr key={ri} className="border-t border-line">
                    {r.cells.map((c, ci) => (
                      <td
                        key={ci}
                        className={cn(
                          'px-3 py-1.5 text-ink-2',
                          ci === 0 && 'font-medium text-ink',
                          a.intent === 'compare-labs' && ci > 0 && ci < 4 && 'tabular text-right',
                          a.intent === 'compare-labs' && ci === 2 && (r.flag === 'high' || r.flag === 'low') && 'font-semibold text-alert',
                        )}
                      >
                        {c}
                        {a.intent === 'compare-labs' && ci === 2 && (r.flag === 'high' || r.flag === 'low') && (
                          <span className="ml-1 text-[10.5px] font-semibold uppercase">{r.flag === 'high' ? 'H' : 'L'}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <SourceList sources={a.sources} onSource={onSource} />
      </div>
    </motion.article>
  )
}

export function HistoryAssistant({ patient, db, onSource, className, bare }: { patient: Patient; db: CuraDB; onSource?: (id: string) => void; className?: string; /** Inside a titled panel: no frame or heading */ bare?: boolean }) {
  const storageKey = `cura.assistant.${patient.id}`
  const [answers, setAnswers] = useState<AssistantAnswer[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) ?? '[]') as AssistantAnswer[]
    } catch {
      return []
    }
  })
  const [query, setQuery] = useState('')
  const [thinking, setThinking] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const pendingVoice = useRef(false)
  const queryRef = useRef(query)
  queryRef.current = query

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(answers.slice(-8)))
  }, [answers, storageKey])

  const ask = (q: string) => {
    const text = q.trim()
    if (!text || thinking) return
    setThinking(true)
    setQuery('')
    // A short, honest pause: retrieval is local and instant, but an instant swap reads as a glitch
    setTimeout(() => {
      setAnswers((s) => [...s, askHistory(patient, db, text)])
      setThinking(false)
      requestAnimationFrame(() => {
        const list = listRef.current
        const last = list?.querySelector('article:last-of-type') as HTMLElement | null
        if (list && last) list.scrollTo({ top: last.offsetTop - 8, behavior: 'smooth' })
      })
    }, 380)
  }

  const speech = useSpeechRecognition({
    lang: 'en-IN',
    onFinal: (t) => {
      setQuery((q) => `${q} ${t}`.trim())
      pendingVoice.current = true
    },
  })

  // When dictation ends with a captured question, submit it
  useEffect(() => {
    if (!speech.listening && pendingVoice.current) {
      pendingVoice.current = false
      if (queryRef.current.trim()) ask(queryRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.listening])

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (speech.listening) speech.stop()
    ask(query)
  }

  const firstName = patient.name.split(' ')[0]

  return (
    <section className={cn('flex flex-col', bare ? 'h-full' : 'rounded-xl border border-line bg-surface shadow-soft', className)} aria-label="Medical history assistant">
      <header className={cn('flex items-center justify-between gap-3 border-b border-line px-5 py-3.5', bare && 'hidden')}>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex size-7 items-center justify-center rounded-md bg-brand-50 text-brand-700">
            <Sparkles className="size-3.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Ask about {firstName}'s history</h2>
            <p className="text-[11.5px] text-muted">Answers only from this patient's records · local demo engine</p>
          </div>
        </div>
      </header>

      <div ref={listRef} className={cn('relative min-h-[120px] flex-1 overflow-y-auto px-5 scrollbar-thin', !bare && 'max-h-[560px]')}>
        {answers.length === 0 && !thinking ? (
          <div className="py-5">
            <p className="mb-3 text-[13px] text-muted">Speak or type a question. For example:</p>
            <div className="flex flex-col gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => ask(q)}
                  className="group flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2 text-left text-[13px] text-ink-2 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-900"
                >
                  <span>{q}</span>
                  <ArrowUp className="size-3.5 rotate-45 text-faint transition-colors group-hover:text-brand-600" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {answers.map((a) => (
              <AnswerCard key={a.id} a={a} onSource={onSource} />
            ))}
          </div>
        )}
        <AnimatePresence>
          {thinking && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 py-4 text-[13px] text-muted">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Searching {firstName}'s records…
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <form onSubmit={onSubmit} className="border-t border-line p-3">
        {speech.error && <p className="mb-2 px-1 text-[12px] text-alert">{speech.error}</p>}
        {answers.length > 0 && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {SUGGESTED_QUESTIONS.slice(1).map((q) => (
              <button key={q} type="button" onClick={() => ask(q)} className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[11.5px] text-ink-2 hover:border-brand-200 hover:bg-brand-50">
                {q.replace(/\.$/, '').replace("the patient's ", '')}
              </button>
            ))}
          </div>
        )}
        <div className={cn('flex items-center gap-2 rounded-lg border bg-paper px-2 py-1.5 transition-colors', speech.listening ? 'border-brand-500 ring-3 ring-brand-100' : 'border-line focus-within:border-brand-600 focus-within:ring-3 focus-within:ring-brand-100')}>
          <button
            type="button"
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
            className={cn(
              'relative inline-flex size-8 shrink-0 items-center justify-center rounded-md transition-colors',
              speech.listening ? 'bg-brand text-paper' : 'text-ink-2 hover:bg-sunken',
            )}
            aria-label={speech.listening ? 'Stop dictating question' : 'Ask by voice'}
            title={speech.supported ? 'Ask by voice' : 'Voice input is not supported in this browser'}
          >
            {speech.listening && <span className="absolute inset-0 animate-ping rounded-md bg-brand/30" aria-hidden="true" />}
            {speech.supported ? <Mic className="relative size-4" /> : <MicOff className="size-4 text-faint" />}
          </button>
          <input
            value={speech.listening && speech.interim ? `${query} ${speech.interim}`.trim() : query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={speech.listening ? 'Listening…' : `e.g. "How has ${firstName}'s BP changed over six months?"`}
            className="h-8 min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-faint focus:outline-none"
            aria-label="Question about the patient's history"
          />
          <button
            type="submit"
            disabled={!query.trim() || thinking}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-paper transition-opacity disabled:opacity-30"
            aria-label="Ask"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>
    </section>
  )
}
