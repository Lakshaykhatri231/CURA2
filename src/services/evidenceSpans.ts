import type { Evidence } from '@/types'

/** A piece of note text, with the evidence behind it when it states a cited fact. */
export interface EvidenceRun {
  text: string
  evidence?: Evidence[]
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The words a claim most likely appears as in the note, best first. */
function candidates(claim: string): string[] {
  const out = new Set<string>()
  const c = claim.trim()
  out.add(c)
  const noParen = c.replace(/\s*\([^)]*\)\s*/g, ' ').trim()
  out.add(noParen)
  const afterColon = noParen.includes(':') ? noParen.slice(noParen.indexOf(':') + 1).trim() : ''
  if (afterColon) out.add(afterColon)
  const denies = /^denies\s+(.+)$/i.exec(noParen)
  if (denies) out.add(denies[1]!)
  if (/persist/i.test(noParen)) out.add('persist')
  const upTo = /up to\s+([\d.]+)/i.exec(noParen)
  if (upTo) out.add(upTo[1]!)
  // A drug with its dose: the drug name alone still counts
  const first = noParen.split(/\s+\d/)[0]?.trim()
  if (first && first.length >= 4 && first !== noParen) out.add(first)
  return [...out].filter((x) => x.length >= 2)
}

/**
 * Split a note section into runs, marking each place where a cited fact is
 * stated. Facts that cannot be found in the text are left for the Sources list.
 */
export function evidenceRuns(content: string, evidence: Evidence[] = []): EvidenceRun[] {
  if (!content || !evidence.length) return [{ text: content }]
  const lower = content.toLowerCase()
  const spans: { start: number; end: number; evidence: Evidence[] }[] = []
  const overlaps = (s: number, e: number) => spans.find((x) => s < x.end && e > x.start)

  // Group by claim so one phrase carries every line that supports it
  const byClaim = new Map<string, Evidence[]>()
  for (const ev of evidence) byClaim.set(ev.claim, [...(byClaim.get(ev.claim) ?? []), ev])

  for (const [claim, list] of byClaim) {
    for (const term of candidates(claim)) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(term.toLowerCase())}`, 'giu')
      let m: RegExpExecArray | null
      let placed = false
      while ((m = re.exec(lower))) {
        const start = m.index
        const end = start + m[0].length
        const hit = overlaps(start, end)
        if (!hit) {
          spans.push({ start, end, evidence: list })
          placed = true
          break
        }
        // Same words already marked for another claim: share the mark
        if (hit.start === start && hit.end === end) {
          hit.evidence = [...hit.evidence, ...list]
          placed = true
          break
        }
      }
      if (placed) break
    }
  }

  spans.sort((a, b) => a.start - b.start)
  const runs: EvidenceRun[] = []
  let at = 0
  for (const s of spans) {
    if (s.start > at) runs.push({ text: content.slice(at, s.start) })
    runs.push({ text: content.slice(s.start, s.end), evidence: s.evidence })
    at = s.end
  }
  if (at < content.length) runs.push({ text: content.slice(at) })
  return runs
}

/** Where a quote sits inside a transcript line, so it can be lit up there. */
export function quoteRange(line: string, quote: string): [number, number] | undefined {
  if (!quote) return undefined
  const i = line.indexOf(quote)
  if (i >= 0) return [i, i + quote.length]
  const j = line.toLowerCase().indexOf(quote.toLowerCase())
  return j >= 0 ? [j, j + quote.length] : undefined
}
