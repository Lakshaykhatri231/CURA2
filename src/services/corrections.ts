/**
 * Live self-corrections.
 *
 * When someone restates a value ("Nahi nahi, galti se bola — 4 din ho gaye"),
 * the earlier line is patched in place so the transcript, live insights and
 * the clinical note all agree. The original wording is kept, the change is
 * shown to the doctor, and it can be undone.
 */
import type { TranscriptCorrection, TranscriptSegment } from '@/types'
import { NUMBER_WORD, UNIT_WORD, normalise } from './lexicon'

const CUE = /(nahi nahi|nahin nahin|nhi nhi|galti se|galat bola|sorry|actually|i mean|matlab|correction|not \d|nahi,? \d|माफ़|गलती से|नहीं नहीं)/i

/** How far back a correction may reach, in lines. */
const LOOKBACK = 6

interface FieldMatch {
  field: string
  /** Exact substring in the original (non-normalised) text */
  raw: string
  value: string
  unit?: string
}

const NUM = `\\d+(?:\\.\\d+)?|${NUMBER_WORD}`

const FIELDS: { field: string; re: () => RegExp; value: (m: RegExpExecArray) => string; unit?: (m: RegExpExecArray) => string }[] = [
  {
    field: 'Duration',
    re: () => new RegExp(`(?<![a-z\\d.])(${NUM})\\s*(${UNIT_WORD})(?![a-z])`, 'gi'),
    value: (m) => m[1]!.toLowerCase(),
    unit: (m) => unitFamily(m[2]!),
  },
  {
    field: 'Temperature',
    re: () => /(?:temperature|temp|tapman|तापमान)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3}(?:\.\d+)?)/gi,
    value: (m) => m[1]!,
  },
  {
    field: 'Blood pressure',
    re: () => /(?:\bbp\b|blood pressure)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3}\s*(?:\/|by)\s*\d{2,3})/gi,
    value: (m) => m[1]!.replace(/\s*by\s*/i, '/').replace(/\s+/g, ''),
  },
  {
    field: 'Pulse',
    re: () => /(?:pulse|heart rate|nadi)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3})(?!\s*(?:\/|by))/gi,
    value: (m) => m[1]!,
  },
  {
    field: 'Dose',
    re: () => /(\d+(?:\.\d+)?)\s*(mg|mcg|ml)(?![a-z])/gi,
    value: (m) => m[1]!,
    unit: (m) => m[2]!.toLowerCase(),
  },
]

function unitFamily(u: string) {
  const n = normalise(u)
  if (/^(din|dino|dinon|days?|दिन)$/.test(n)) return 'day'
  if (/^(hafte|hafton|weeks?|हफ्ते|सप्ताह)$/.test(n)) return 'week'
  if (/^(mahine|mahino|months?|महीने)$/.test(n)) return 'month'
  return 'hour'
}

function matches(text: string): FieldMatch[] {
  const out: FieldMatch[] = []
  for (const f of FIELDS) {
    const re = f.re()
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) out.push({ field: f.field, raw: m[0].trim(), value: f.value(m), unit: f.unit?.(m) })
  }
  return out
}

export interface CorrectionResult {
  segId: string
  text: string
  originalText: string
  correction: TranscriptCorrection
}

/**
 * Compare a new line with the recent ones. Returns the patch for an earlier
 * line when the new line clearly restates the same field with a new value.
 * A restatement needs a correction cue ("nahi nahi", "sorry", "actually"…),
 * so routine updates like a second BP reading are never rewritten.
 */
export function detectCorrection(transcript: TranscriptSegment[], next: TranscriptSegment): CorrectionResult | undefined {
  if (next.kind === 'command') return undefined
  if (!CUE.test(normalise(next.text))) return undefined
  const fresh = matches(next.text)
  if (!fresh.length) return undefined

  const recent = transcript.filter((s) => s.kind !== 'command' && s.id !== next.id).slice(-LOOKBACK).reverse()
  for (const f of fresh) {
    for (const seg of recent) {
      const old = matches(seg.text).find((o) => o.field === f.field && (o.unit ?? '') === (f.unit ?? '') && o.value !== f.value)
      if (!old) continue
      // Replace only the number, keep the speaker's own wording around it
      const replacedRaw = old.raw.replace(old.value === old.raw ? old.raw : new RegExp(escape(old.value), 'i'), f.value)
      const at = seg.text.indexOf(old.raw)
      if (at < 0) continue
      const text = seg.text.slice(0, at) + replacedRaw + seg.text.slice(at + old.raw.length)
      return {
        segId: seg.id,
        text,
        originalText: seg.originalText ?? seg.text,
        correction: { field: f.field, from: old.raw, to: replacedRaw, bySegId: next.id, at: new Date().toISOString() },
      }
    }
  }
  return undefined
}

/** Put the earlier wording back. */
export function undoCorrection(seg: TranscriptSegment, c: TranscriptCorrection): Pick<TranscriptSegment, 'text' | 'corrections' | 'originalText'> {
  const at = seg.text.indexOf(c.to)
  const text = at >= 0 ? seg.text.slice(0, at) + c.from + seg.text.slice(at + c.to.length) : (seg.originalText ?? seg.text)
  const corrections = (seg.corrections ?? []).filter((x) => x !== c && !(x.at === c.at && x.to === c.to))
  return { text, corrections, originalText: corrections.length ? seg.originalText : undefined }
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
