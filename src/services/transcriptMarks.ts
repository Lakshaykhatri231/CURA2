/**
 * Colour-coding for the live transcript. Purely lexical, like highlight.ts:
 * it marks words already in the line (symptoms, medicines, tests, vitals,
 * durations) so a doctor can scan a conversation at a glance. It never
 * changes the text.
 */
import { DRUGS, INVESTIGATIONS, NUMBER_WORD, SYMPTOMS, UNIT_WORD, escapeRe } from './lexicon'

export type Mark = 'symptom' | 'drug' | 'test' | 'vital' | 'time' | 'good' | 'bad'
export interface MarkRun {
  text: string
  mark?: Mark
}

const alt = (xs: string[]) => [...new Set(xs)].filter((x) => x.length > 1).sort((a, b) => b.length - a.length).map(escapeRe).join('|')
const word = (body: string) => `(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`

const SYMPTOM = alt(SYMPTOMS.flatMap((s) => s.terms).filter((t) => t !== 'cold'))
const DRUG = alt(DRUGS.flatMap((d) => [d.name.split(/[ (+]/)[0]!, ...d.aliases]).filter((a) => a.length > 2))
const TEST = alt(INVESTIGATIONS.flatMap((i) => i.terms))
const VITAL = [
  `\\d{2,3}\\s?(?:by|/|बटा)\\s?\\d{2,3}`, // BP 136 by 86
  `(?:temperature|temp|bukhar|pulse|spo2|sugar|saturation)\\s+(?:is\\s+|hai\\s+)?\\d+(?:\\.\\d+)?`,
  `\\d+(?:\\.\\d+)?\\s?(?:lakh|mg|ml|mmhg|°f|°c|%|bpm)`,
].join('|')
const TIME = `(?:\\d+|${NUMBER_WORD})\\s?(?:${UNIT_WORD})`
const GOOD = alt(['negative', 'normal', 'theek', 'better', 'improving', 'achhi baat', 'within range', 'controlled', 'stable'])
const BAD = alt(['kam', 'low', 'high', 'positive', 'bleeding', 'worse', 'severe', 'nahi utra', 'abhi bhi', 'still'])

const RE = new RegExp(
  [
    `(?<vital>${VITAL})`,
    `(?<time>${word(TIME)})`,
    `(?<drug>${word(DRUG)})`,
    `(?<test>${word(TEST)})`,
    `(?<symptom>${word(SYMPTOM)})`,
    `(?<good>${word(GOOD)})`,
    `(?<bad>${word(BAD)})`,
  ].join('|'),
  'giu',
)

export function markTranscript(text: string): MarkRun[] {
  const runs: MarkRun[] = []
  let last = 0
  for (const m of text.matchAll(RE)) {
    const start = m.index!
    if (!m[0]) continue
    if (start > last) runs.push({ text: text.slice(last, start) })
    const g = m.groups!
    const mark = (Object.keys(g) as Mark[]).find((k) => g[k] !== undefined)
    runs.push({ text: m[0], mark })
    last = start + m[0].length
  }
  if (last < text.length) runs.push({ text: text.slice(last) })
  return runs
}

export const MARK_STYLE: Record<Mark, { cls: string; label: string }> = {
  symptom: { cls: 'tm-symptom', label: 'Symptom' },
  drug: { cls: 'tm-drug', label: 'Medicine' },
  test: { cls: 'tm-test', label: 'Test' },
  vital: { cls: 'tm-vital', label: 'Vitals' },
  time: { cls: 'tm-time', label: 'Duration' },
  good: { cls: 'tm-good', label: 'Reassuring' },
  bad: { cls: 'tm-bad', label: 'Needs attention' },
}
