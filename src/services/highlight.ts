/**
 * Clinical keyword highlighting.
 * danger = needs attention (red) · good = sign of recovery / reassuring (green)
 * key = medicine, dose, duration (bold). Purely lexical: it colours words
 * that are already there and never changes the text.
 */
import { DRUGS, escapeRe } from './lexicon'

export type Tone = 'danger' | 'good' | 'key'
export interface Run {
  text: string
  tone?: Tone
}

const DANGER = [
  'uncontrolled', 'not controlled', 'worsening', 'worse', 'severe', 'high', 'raised', 'elevated', 'low', 'positive',
  'abnormal', 'outside range', 'bleeding', 'bleeding gums', 'breathlessness', 'chest pain', 'persistent vomiting', 'rash',
  'return immediately', 'emergency', 'come immediately', 'immediately', 'allergy', 'allergic', 'avoid', 'do not', "don't",
  'stop', 'persists', 'persist', 'persisting', 'not improving', 'no improvement', 'thrombocytopenia', 'deficiency', 'infection',
  'kam', 'zyada', 'danger', 'warning', 'alert',
]

const GOOD = [
  'improving', 'improved', 'improvement', 'controlled', 'well controlled', 'normal', 'within range', 'within normal limits',
  'negative', 'resolved', 'stable', 'recovered', 'recovering', 'better', 'settled', 'clear', 'no wheeze', 'healthy',
  'achhi baat', 'theek', 'on target', 'close to target', 'near target', 'tolerating',
]

const KEY_PATTERNS = [
  `\\b\\d+(?:\\.\\d+)?\\s?(?:mg|mcg|ml|g|iu|units?|puffs?)\\b`,
  `\\b\\d-\\d-\\d(?:-\\d)?\\b`,
  `\\b(?:for|x|×)\\s?\\d+\\s?(?:days?|weeks?|months?)\\b`,
  `\\bafter \\d+\\s?(?:days?|weeks?|months?)\\b`,
]

function alt(words: string[]) {
  return [...words].sort((a, b) => b.length - a.length).map(escapeRe).join('|')
}

const DRUG_WORDS = DRUGS.flatMap((d) => [d.name.split(/[ (+]/)[0]!, ...d.aliases.filter((a) => a.length > 4)])

const RE = new RegExp(
  `(?<danger>(?<![a-z])(?:${alt(DANGER)})(?![a-z]))|(?<good>(?<![a-z])(?:${alt(GOOD)})(?![a-z]))|(?<key>${KEY_PATTERNS.join('|')}|(?<![a-z])(?:${alt(DRUG_WORDS)})(?![a-z]))`,
  'gi',
)

/** "not controlled" / "no improvement" must not light up green */
const NEGATED_GOOD = /(not|no|nahi|never)\s+$/i

export function highlightClinical(text: string): Run[] {
  const runs: Run[] = []
  let last = 0
  for (const m of text.matchAll(RE)) {
    const start = m.index!
    if (start > last) runs.push({ text: text.slice(last, start) })
    let tone: Tone = m.groups!.danger ? 'danger' : m.groups!.good ? 'good' : 'key'
    if (tone === 'good' && NEGATED_GOOD.test(text.slice(Math.max(0, start - 8), start))) tone = 'danger'
    runs.push({ text: m[0], tone })
    last = start + m[0].length
  }
  if (last < text.length) runs.push({ text: text.slice(last) })
  return runs
}

export const TONE_CLASS: Record<Tone, string> = {
  danger: 'hl-danger',
  good: 'hl-good',
  key: 'hl-key',
}
