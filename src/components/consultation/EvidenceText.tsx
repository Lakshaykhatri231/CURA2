import { Fragment, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FlaskConical, MessageSquareQuote, Pill, UserRound, FileText, Activity, CornerDownRight } from 'lucide-react'
import type { Evidence, Speaker } from '@/types'
import { evidenceRuns } from '@/services/evidenceSpans'
import { markTranscript, MARK_STYLE } from '@/services/transcriptMarks'
import { formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

export type LineInfo = { index: number; speaker: Speaker; at: string }

const ICON = { transcript: MessageSquareQuote, lab: FlaskConical, prescription: Pill, consultation: FileText, vitals: Activity, profile: UserRound } as const
const TAG = { transcript: 'T', lab: 'lab', prescription: 'Rx', consultation: 'visit', vitals: 'vitals', profile: 'profile' } as const
const SOURCE = { lab: 'Lab report', prescription: 'Prescription', consultation: 'Past visit', vitals: 'Vitals', profile: 'Patient profile' } as const

/** The words from the transcript, with symptoms, times, doses and values coloured as in the live transcript. */
function Quote({ text }: { text: string }) {
  return (
    <>
      {markTranscript(text).map((r, i) =>
        r.mark ? (
          <mark key={i} className={cn('tm', MARK_STYLE[r.mark].cls)}>
            {r.text}
          </mark>
        ) : (
          <Fragment key={i}>{r.text}</Fragment>
        ),
      )}
    </>
  )
}

/**
 * A note section's text with every cited fact highlighted. Each highlight
 * carries the transcript line it came from; hover to read it, click to jump
 * to it in the transcript.
 */
export function EvidenceText({
  content,
  evidence,
  line,
  onOpen,
  onHover,
}: {
  content: string
  evidence?: Evidence[]
  /** Look up a transcript line by its id */
  line: (ref: string) => LineInfo | undefined
  onOpen?: (e: Evidence) => void
  onHover?: (e: Evidence[] | undefined) => void
}) {
  const [hover, setHover] = useState<number>()
  const runs = evidenceRuns(content, evidence)

  return (
    <>
      {runs.map((r, i) => {
        if (!r.evidence) return <Fragment key={i}>{r.text}</Fragment>
        const evs = r.evidence
        const first = evs.find((e) => e.kind === 'transcript') ?? evs[0]!
        const tone = evs.find((e) => e.tone)?.tone
        const lines = [...new Set(evs.filter((e) => e.kind === 'transcript').map((e) => e.segIndex))].filter(Boolean) as number[]
        const open = hover === i
        return (
          <span
            key={i}
            className="relative"
            onMouseEnter={() => {
              setHover(i)
              onHover?.(evs)
            }}
            onMouseLeave={() => {
              setHover(undefined)
              onHover?.(undefined)
            }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpen?.(first)
              }}
              className={cn('ev-mark', tone === 'danger' && 'ev-mark--danger', tone === 'good' && 'ev-mark--good', open && 'ev-mark--on')}
              data-testid="evidence-mark"
              aria-label={`${r.text}: from ${lines.length ? lines.map((n) => `line T${n}`).join(', ') : first.ref}. Show the source.`}
            >
              {r.text}
              <sup className="ev-ref">{lines.length ? lines.slice(0, 2).map((n) => `T${n}`).join(',') + (lines.length > 2 ? '…' : '') : TAG[first.kind]}</sup>
            </button>

            <AnimatePresence>
              {open && (
                <motion.span
                  role="tooltip"
                  initial={{ opacity: 0, y: 4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 2 }}
                  transition={{ duration: 0.16 }}
                  className="absolute left-0 top-full z-30 mt-2 block w-[340px] max-w-[80vw] rounded-xl border border-line bg-surface p-3 text-left text-[13px] font-normal leading-relaxed text-ink shadow-lift"
                >
                  {evs.slice(0, 3).map((e, k) => {
                    const Icon = ICON[e.kind]
                    const info = e.kind === 'transcript' ? line(e.ref) : undefined
                    return (
                      <span key={`${e.ref}-${k}`} className={cn('block', k > 0 && 'mt-2.5 border-t border-line pt-2.5')}>
                        <span className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                          <Icon className="size-3" />
                          {info ? (
                            <>
                              {info.speaker} said · <span className="font-mono normal-case tracking-normal text-brand-700">T{info.index}</span> · <span className="normal-case tracking-normal">{formatTime(info.at)}</span>
                            </>
                          ) : e.kind === 'transcript' ? (
                            `Line T${e.segIndex}`
                          ) : (
                            <>
                              {SOURCE[e.kind]} · <span className="font-mono normal-case tracking-normal">{e.ref}</span>
                            </>
                          )}
                        </span>
                        <span className="block rounded-lg bg-paper px-2.5 py-1.5 text-[13px]">
                          {e.kind === 'transcript' ? (
                            <>
                              “<Quote text={e.quote} />”
                            </>
                          ) : (
                            e.quote
                          )}
                        </span>
                        {e.note && <span className="mt-1 block text-[11.5px] text-warn">{e.note}</span>}
                      </span>
                    )
                  })}
                  {evs.length > 3 && <span className="mt-2 block text-[11.5px] text-muted">and {evs.length - 3} more</span>}
                  <span className="mt-2.5 flex items-center gap-1 text-[11.5px] font-medium text-brand-700">
                    <CornerDownRight className="size-3" /> Click to see it in the {first.kind === 'transcript' ? 'transcript' : 'record'}
                  </span>
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        )
      })}
    </>
  )
}
