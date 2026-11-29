/**
 * Cura local clinical engine (demonstration).
 *
 * A deterministic, rule-based extractor that turns a consultation transcript
 * into a structured clinical note and a prescription draft. It only ever
 * reports what was said in the consultation or what exists in the patient's
 * record. Anything it cannot find is flagged as missing — never invented.
 */
import type {
  ClinicalNote,
  CuraDB,
  Evidence,
  LabReport,
  Medication,
  MedicationFlag,
  NoteSection,
  Patient,
  Prescription,
  TranscriptSegment,
  VitalsRecord,
} from '@/types'
import {
  ADVICE,
  CLINICAL_WORDS,
  DRUGS,
  SMALL_TALK_WORDS,
  INVESTIGATIONS,
  NUMBER_WORD,
  SYMPTOMS,
  UNIT_WORD,
  findTerm,
  formatSpan,
  matchAllDrugs,
  matchDrug,
  normalise,
  toNumber,
  type DrugDef,
} from './lexicon'
import { patientRecords } from './store'
import { formatDate } from '@/utils/dates'
import { direction, formatLabValue, isAbnormal, referenceRange } from '@/utils/labs'
import { uid } from '@/utils/ids'
import { DEMO_DOCTOR } from '@/data/seed'

/* ------------------------------------------------------------------ */
/* Extraction                                                          */
/* ------------------------------------------------------------------ */

export interface ExtractedMed {
  def: DrugDef
  dosage: string
  frequency: string
  duration: string
  instructions: string
  context: 'plan' | 'history' | 'mentioned' | 'stop' | 'avoid'
  sentence: string
  doseAssumedUnit?: boolean
}

export interface ExtractedVitals {
  tempF?: number
  systolic?: number
  diastolic?: number
  pulse?: number
  spo2?: number
  weightKg?: number
  glucose?: number
}

export interface Extraction {
  symptoms: string[]
  negatives: string[]
  complaintDuration?: string
  reportedMaxTemp?: { value: number; atNight: boolean }
  persistence: boolean
  vitals: ExtractedVitals
  meds: ExtractedMed[]
  investigations: string[]
  advice: string[]
  precautions: string[]
  followUp?: string
  assessment: string[]
  examination: string[]
  /** Citations for every extracted fact, keyed by fact (e.g. "sym:Fever", "vital:bp") */
  evidence: Record<string, Evidence[]>
}

interface Sentence {
  speaker: TranscriptSegment['speaker']
  text: string
  norm: string
  segId: string
  /** 1-based line number in the full transcript (T1, T2…) */
  segIndex: number
  correctionNote?: string
}

const NUM = `\\d+(?:\\.\\d+)?|${NUMBER_WORD}`

const RE = {
  span: new RegExp(`(?:^|[^a-z])(?<pre>pichle|pichhle|since|for|from|last|past|पिछले)?\\s*(?<n>${NUM})\\s*(?<u>${UNIT_WORD})(?<post>\\s*(?:se|से|now|back|ago))?(?![a-z])`, 'g'),
  bp: /(?:\bbp\b|b\.p\.?|blood pressure)\s*(?:is|hai|of|was|:|-|reading)?\s*(\d{2,3})\s*\/\s*(\d{2,3})/,
  pulse: /(?:pulse rate|pulse|heart rate|\bhr\b|nadi|नाड़ी)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3})(?!\s*\/)/,
  temp: /(?:temperature|\btemp\b|tapman|तापमान)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3}(?:\.\d+)?)(?!\s*(?:tak|तक))/,
  reportedTemp: /(\d{2,3}(?:\.\d)?)\s*(?:degree\s*)?(?:tak|तक)/,
  spo2: /(?:spo2|sp o2|spo 2|saturation|oxygen saturation|oxygen)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3})/,
  weight: /(?:weight|wazan|vajan|वजन)\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3}(?:\.\d)?)/,
  glucose: /(?:sugar|glucose|\brbs\b|\bfbs\b|grbs)\s*(?:level)?\s*(?:is|hai|of|was|:|-)?\s*(\d{2,3})/,
  dose: /(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ml|gm|g|iu|units?|puffs?|sachets?)(?![a-z])/,
  bareStrength: /^\s*(\d{2,4})(?![\d.]|\s*(?:mg|mcg|ml|g|iu|din|days?|times))/,
  duration: new RegExp(`(?:for|x|till|tak)?\\s*(?<n>${NUM})\\s*(?<u>din|dino|dinon|days?|दिन|hafte|hafton|weeks?|हफ्ते|mahine|months?|महीने)(?![a-z])`),
  strongPlan: /\b(continue|continued|start|starting|shuru|chalu|add|switch|increase|decrease|reduce|give|giving|de do|dijiye|dena|lena|lijiye|lete rahiye|take|prescribing|i will prescribe|rx)\b/,
  stop: /\b(stop|discontinue|band kar|band karo|band kar do|mat lo|mat lijiye)\b/,
  history: /\b(pehle|pahle|previously|earlier|before this|was given|were given|had given|already|li thi|liya tha|li hai|di thi|diya tha|ki thi|kiya tha|tha|thi|was on|has been on|le rahe|le raha|le rahi|took)\b/,
  weakPlan: /\b(prescribe|advise|advised|tablet|tab|syrup|capsule|cap|inhaler|sachet|mg)\b/,
  order: /\b(test|tests|done|karwa|karwao|karao|karwaiye|get|order|check|investigation|investigations|send|jaanch|janch|repeat)\b/,
  resultTalk: /\b(report|reports|result|results|aa gayi|aa gaya|aayi|came|negative|positive|lakh)\b/,
  avoid: /\b(avoid|avoiding|bachiye|bachein)\b/,
  persistence: /(abhi bhi|abhi tak|still|persist|persisting|not improv|no improvement|theek nahi|kam nahi|nahi utar|nahi ja raha|nahi gaya|अभी भी)/,
  negAfter: /^\s*(?:bhi\s+)?(?:nahi|nahin|nhi|nahee|na|नहीं|नही)\b/,
  negBefore: /(?:\bno|\bnot|\bdenies|\bdenied|\bwithout|\bkoi)\s+(?:\w+\s+)?$/,
  negException: /^\s*(?:nahi|nahin|nhi)\s+(?:utar|ja|jaa|ruk|kam|gaya|gayi|ho raha)/,
  dx: /\b(diagnosis|impression|provisional|likely|suspect|suspected|probably|looks like|seems like|could be|lagta hai|lag raha hai|shayad|consistent with|case of)\b/,
  exam: /\b(on examination|examination|auscultation|chest (?:is )?clear|tonsils?|abdomen (?:is )?soft|tenderness|tender|pallor|icterus|lymph nodes?|wheeze heard|crepitations|crackles|congested|no organomegaly|air entry)\b/,
  precaution: /\b(avoid|don't|do not|mat khana|mat khaiye|parhez|return immediately|turant aana|turant aaiye|emergency|come immediately)\b/,
  followUp: /\b(follow[- ]?up|followup|review|revisit|come back|dobara|fir se|phir se|wapas|aana|aaiye|dikhana|dikhaiye)\b|दोबारा/,
  night: /(raat|night|रात)/,
}

const FREQUENCIES: [RegExp, string][] = [
  [/\b(four times|qid|char baar|chaar baar|4 times)\b/, '1-1-1-1 (Four times daily)'],
  [/\b(three times|thrice|tds|tid|teen baar|3 times|din mein teen)\b|1-1-1/, '1-1-1 (Three times daily)'],
  [/\b(twice|two times|bd|bid|do baar|2 times|subah shaam|morning and night|morning and evening)\b|1-0-1/, '1-0-1 (Twice daily)'],
  [/\b(at night|bedtime|hs|raat ko|sone se pehle)\b|0-0-1/, '0-0-1 (At night)'],
  [/\b(sos|when needed|as needed|if needed|zarurat|zaroorat|prn|only if)\b/, 'SOS (When needed)'],
  [/\b(once a day|once daily|od|ek baar|daily|roz|every day|once)\b|1-0-0/, '1-0-0 (Once daily)'],
  [/\b(once weekly|once a week|weekly|hafte mein ek)\b/, 'Once weekly'],
]

const INSTRUCTIONS: [RegExp, string][] = [
  [/(after food|after meals|after meal|khana khane ke baad|khane ke baad|food ke baad)/, 'After food'],
  [/(before food|before meals|empty stomach|khali pet|khane se pehle)/, 'Before food, on an empty stomach'],
  [/(with water|paani ke saath|pani ke saath)/, 'With water'],
  [/(in 1 litre|in one litre|1 litre water|ek litre)/, 'Dissolve in 1 litre of clean water'],
]

/** Voice commands and small talk never reach the clinical note. */
export function isExcluded(seg: TranscriptSegment) {
  return seg.kind === 'command' || (!!seg.offTopic && !seg.includeOverride)
}

function splitSentences(segments: TranscriptSegment[]): Sentence[] {
  const out: Sentence[] = []
  const indexOf = new Map(segments.map((s, i) => [s.id, i + 1]))
  segments.forEach((seg, i) => {
    if (isExcluded(seg)) return
    const correctionNote = seg.corrections?.length
      ? seg.corrections.map((c) => `Auto-corrected “${c.from}” → “${c.to}” (patient corrected it in T${indexOf.get(c.bySegId) ?? '?'})`).join('; ')
      : undefined
    for (const raw of seg.text.split(/(?<=[.?!।])\s+|\n+/)) {
      const text = raw.trim()
      if (text) out.push({ speaker: seg.speaker, text, norm: normalise(text), segId: seg.id, segIndex: i + 1, correctionNote })
    }
  })
  return out
}

function cite(s: Sentence, claim: string, tone?: Evidence['tone']): Evidence {
  return { claim, kind: 'transcript', ref: s.segId, quote: s.text, segIndex: s.segIndex, tone, note: s.correctionNote }
}

/* ------------------------------------------------------------------ */
/* Small talk detection                                                */
/* ------------------------------------------------------------------ */

const hasAny = (norm: string, words: string[]) => words.some((w) => findTerm(norm, w) >= 0)

/** Any sign that a line is about the patient's health. */
export function hasClinicalSignal(text: string) {
  const norm = normalise(text)
  if (SYMPTOMS.some((d) => hasAny(norm, d.terms))) return true
  if (matchAllDrugs(norm).length) return true
  if (INVESTIGATIONS.some((d) => hasAny(norm, d.terms))) return true
  if (ADVICE.some((d) => hasAny(norm, d.terms))) return true
  if (hasAny(norm, CLINICAL_WORDS)) return true
  if (RE.bp.test(norm) || RE.pulse.test(norm) || RE.temp.test(norm) || RE.spo2.test(norm) || RE.glucose.test(norm)) return true
  if (new RegExp(`(?:${NUM})\\s*(?:${UNIT_WORD})(?![a-z])`).test(norm)) return true
  return RE.dx.test(norm) || RE.exam.test(norm) || RE.followUp.test(norm) || RE.persistence.test(norm) || RE.precaution.test(norm)
}

/**
 * Off-topic = no clinical signal at all. Short replies to a clinical question
 * ("Haan, roz") stay in. Conservative by design: when in doubt, keep the line.
 */
export function isOffTopic(text: string, previous?: TranscriptSegment) {
  if (hasClinicalSignal(text)) return false
  const norm = normalise(text)
  const words = norm.split(/\s+/).filter(Boolean).length
  const smallTalk = hasAny(norm, SMALL_TALK_WORDS)
  const answersClinicalQuestion = !!previous && previous.kind !== 'command' && !previous.offTopic && /\?\s*$/.test(previous.text) && hasClinicalSignal(previous.text)
  if (answersClinicalQuestion && !smallTalk) return false
  return smallTalk || words <= 12
}

function clauses(norm: string) {
  return norm.split(/,|;|\bbut\b|\blekin\b|\bparantu\b|\bwhile\b|\bwhereas\b/)
}

function isNegated(clause: string, index: number, length: number) {
  const after = clause.slice(index + length, index + length + 20)
  if (RE.negException.test(after)) return false
  const before = clause.slice(Math.max(0, index - 16), index)
  return RE.negAfter.test(after) || RE.negBefore.test(before)
}

function frequencyOf(text: string) {
  return FREQUENCIES.find(([re]) => re.test(text))?.[1] ?? ''
}

function instructionsOf(text: string) {
  return INSTRUCTIONS.filter(([re]) => re.test(text))
    .map(([, v]) => v)
    .join('. ')
}

function durationOf(text: string) {
  const m = RE.duration.exec(text)
  const n = m?.groups?.n ? toNumber(m.groups.n) : undefined
  return m && n !== undefined ? formatSpan(n, m.groups!.u!) : ''
}

function doseOf(text: string, aliasEnd: number): { dosage: string; assumed?: boolean } {
  const m = RE.dose.exec(text)
  if (m) {
    const unit = m[2]!.replace(/^gm$/, 'g').replace(/^units?$/, 'units').replace(/^puffs?$/, 'puff(s)').replace(/^sachets?$/, 'sachet')
    return { dosage: `${m[1]!.replace(',', '.')} ${unit}` }
  }
  const bare = RE.bareStrength.exec(text.slice(aliasEnd))
  if (bare) return { dosage: `${bare[1]} mg`, assumed: true }
  return { dosage: '' }
}

function classify(norm: string): ExtractedMed['context'] {
  if (RE.avoid.test(norm)) return 'avoid'
  if (RE.stop.test(norm)) return 'stop'
  if (RE.strongPlan.test(norm)) return 'plan'
  if (RE.history.test(norm)) return 'history'
  if (RE.weakPlan.test(norm)) return 'plan'
  return 'mentioned'
}

function inRange(v: number | undefined, lo: number, hi: number) {
  return v !== undefined && v >= lo && v <= hi ? v : undefined
}

export function extract(segments: TranscriptSegment[]): Extraction {
  const sentences = splitSentences(segments)
  const positive = new Set<string>()
  const negative = new Set<string>()
  const vitals: ExtractedVitals = {}
  const meds: ExtractedMed[] = []
  const investigations = new Set<string>()
  const advice = new Set<string>()
  const precautions: string[] = []
  const assessment: string[] = []
  const examination: string[] = []
  let complaintDuration: string | undefined
  let reportedMaxTemp: Extraction['reportedMaxTemp']
  let followUp: string | undefined
  let persistence = false
  const evidence: Record<string, Evidence[]> = {}
  const add = (key: string, e: Evidence, replace = false) => {
    if (replace) evidence[key] = []
    const list = (evidence[key] ??= [])
    if (!list.some((x) => x.ref === e.ref && x.claim === e.claim)) list.push(e)
  }

  for (const s of sentences) {
    const { norm } = s
    const drugs = matchAllDrugs(norm)
    let sentenceHasSymptom = false

    // Symptoms and negatives, clause by clause
    for (const clause of clauses(norm)) {
      for (const def of SYMPTOMS) {
        for (const term of def.terms) {
          const i = findTerm(clause, term)
          if (i < 0) continue
          if (isNegated(clause, i, term.length)) {
            negative.add(def.label)
            add(`neg:${def.label}`, cite(s, `Denies ${def.label.toLowerCase()}`, 'good'))
          } else {
            positive.add(def.label)
            sentenceHasSymptom = true
            add(`sym:${def.label}`, cite(s, def.label))
          }
          break
        }
      }
    }

    if (RE.persistence.test(norm)) {
      persistence = true
      add('persistence', cite(s, 'Symptoms persisting', 'danger'))
    }

    // Onset / duration of the presenting complaint
    if (sentenceHasSymptom && !complaintDuration && drugs.length === 0) {
      for (const m of norm.matchAll(RE.span)) {
        const g = m.groups!
        if (!g.pre && !g.post) continue
        const n = toNumber(g.n!)
        if (n !== undefined) {
          complaintDuration = formatSpan(n, g.u!)
          add('duration', cite(s, `Duration: ${complaintDuration}`))
          break
        }
      }
    }

    // Patient-reported peak temperature ("102 tak jaata hai")
    if (!reportedMaxTemp && SYMPTOMS[0]!.terms.some((t) => findTerm(norm, t) >= 0)) {
      const m = RE.reportedTemp.exec(norm)
      const v = m ? inRange(Number(m[1]), 95, 108) : undefined
      if (v) {
        reportedMaxTemp = { value: v, atNight: RE.night.test(norm) }
        add('reportedTemp', cite(s, `Fever up to ${v}°F${reportedMaxTemp.atNight ? ' at night' : ''}`, 'danger'))
      }
    }

    // Measured vitals
    const bp = RE.bp.exec(norm)
    if (bp) {
      vitals.systolic = inRange(Number(bp[1]), 60, 260) ?? vitals.systolic
      vitals.diastolic = inRange(Number(bp[2]), 30, 160) ?? vitals.diastolic
      if (vitals.systolic && vitals.diastolic)
        add('vital:bp', cite(s, `BP ${vitals.systolic}/${vitals.diastolic} mmHg`, vitals.systolic >= 140 || vitals.diastolic >= 90 ? 'danger' : undefined), true)
    }
    const pulse = RE.pulse.exec(norm)
    if (pulse) {
      vitals.pulse = inRange(Number(pulse[1]), 30, 220) ?? vitals.pulse
      if (vitals.pulse) add('vital:pulse', cite(s, `Pulse ${vitals.pulse}/min`, vitals.pulse > 100 ? 'danger' : undefined), true)
    }
    const temp = RE.temp.exec(norm)
    if (temp) {
      let v = Number(temp[1])
      if (v >= 34 && v <= 43) v = Math.round((v * 9) / 5 + 32) // dictated in °C
      vitals.tempF = inRange(v, 93, 108) ?? vitals.tempF
      if (vitals.tempF) add('vital:temp', cite(s, `Temp ${vitals.tempF}°F`, vitals.tempF >= 99.5 ? 'danger' : undefined), true)
    }
    const spo2 = RE.spo2.exec(norm)
    if (spo2) {
      vitals.spo2 = inRange(Number(spo2[1]), 50, 100) ?? vitals.spo2
      if (vitals.spo2) add('vital:spo2', cite(s, `SpO₂ ${vitals.spo2}%`, vitals.spo2 < 94 ? 'danger' : undefined), true)
    }
    const weight = RE.weight.exec(norm)
    if (weight) {
      vitals.weightKg = inRange(Number(weight[1]), 2, 250) ?? vitals.weightKg
      if (vitals.weightKg) add('vital:weight', cite(s, `Weight ${vitals.weightKg} kg`), true)
    }
    const glucose = RE.glucose.exec(norm)
    if (glucose) {
      vitals.glucose = inRange(Number(glucose[1]), 30, 600) ?? vitals.glucose
      if (vitals.glucose) add('vital:glucose', cite(s, `Blood glucose ${vitals.glucose} mg/dL`, vitals.glucose > 180 ? 'danger' : undefined), true)
    }

    // Medications
    const context = classify(norm)
    drugs.forEach((d, i) => {
      const end = drugs[i + 1]?.index ?? norm.length
      const segment = norm.slice(d.index, end)
      const scope = drugs.length === 1 ? norm.slice(d.index) : segment
      const dose = doseOf(segment, d.alias.length)
      add(`med:${medKey(d.def.name, context)}`, cite(s, `${d.def.name}${dose.dosage ? ` ${dose.dosage}` : ''}${context === 'history' ? ' (taken before)' : context === 'avoid' ? ' (avoid)' : context === 'stop' ? ' (stop)' : ''}`, context === 'avoid' || context === 'stop' ? 'danger' : undefined))
      meds.push({
        def: d.def,
        dosage: dose.dosage,
        doseAssumedUnit: dose.assumed,
        frequency: frequencyOf(scope),
        duration: durationOf(scope),
        instructions: instructionsOf(drugs.length === 1 ? norm : segment),
        context,
        sentence: s.text,
      })
    })

    // Investigations
    for (const def of INVESTIGATIONS) {
      if (def.terms.some((t) => findTerm(norm, t) >= 0) && (def.unambiguous || RE.order.test(norm))) {
        // "Report aa gayi?" / "NS1 negative hai" is talk about a result, not a new order
        if (RE.resultTalk.test(norm) && !RE.order.test(norm)) continue
        if (!RE.history.test(norm) || RE.order.test(norm)) {
          investigations.add(def.label)
          add(`inv:${def.label}`, cite(s, def.label))
        }
      }
    }

    // Advice (only when the doctor says it)
    if (s.speaker === 'Doctor') {
      for (const def of ADVICE)
        if (def.terms.some((t) => findTerm(norm, t) >= 0)) {
          advice.add(def.label)
          add(`adv:${def.label}`, cite(s, def.label))
        }
      if (RE.precaution.test(norm)) {
        precautions.push(s.text)
        add('precaution', cite(s, 'Precaution', 'danger'))
      }
      if (RE.dx.test(norm)) {
        assessment.push(s.text)
        add('dx', cite(s, 'Assessment as dictated'))
      }
      if (RE.exam.test(norm)) {
        examination.push(s.text)
        add('exam', cite(s, 'Examination finding'))
      }
    }

    // Follow-up
    if (!followUp && RE.followUp.test(norm)) {
      const m = new RegExp(`(?<n>${NUM})\\s*(?<u>${UNIT_WORD})`).exec(norm)
      const n = m?.groups?.n ? toNumber(m.groups.n) : undefined
      if (m && n !== undefined) {
        followUp = `Follow up after ${formatSpan(n, m.groups!.u!)}`
        const tests = INVESTIGATIONS.filter((d) => d.terms.some((t) => findTerm(norm, t) >= 0)).map((d) => /\(([^)]+)\)$/.exec(d.label)?.[1] ?? d.label)
        if (tests.length) followUp += ` with ${/repeat/.test(norm) ? 'repeat ' : ''}${joinAnd(tests)}`
        else if (/report/.test(norm)) followUp += ' with investigation reports'
        add('followUp', cite(s, followUp))
      }
    }
  }

  // A symptom that was both affirmed and denied stays affirmed
  for (const p of positive) negative.delete(p)

  // Keep the latest mention of each drug per context
  const dedup = new Map<string, ExtractedMed>()
  for (const m of meds) {
    const key = medKey(m.def.name, m.context)
    const prev = dedup.get(key)
    dedup.set(key, prev ? mergeMed(prev, m) : m)
  }

  return {
    symptoms: [...positive],
    negatives: [...negative],
    complaintDuration,
    reportedMaxTemp,
    persistence,
    vitals,
    meds: [...dedup.values()],
    investigations: [...investigations],
    advice: [...advice],
    precautions,
    followUp,
    assessment,
    examination,
    evidence,
  }
}

function medKey(name: string, context: ExtractedMed['context']) {
  return `${name}|${context === 'history' ? 'h' : context === 'avoid' ? 'a' : 'p'}`
}

function mergeMed(a: ExtractedMed, b: ExtractedMed): ExtractedMed {
  return {
    ...b,
    dosage: b.dosage || a.dosage,
    doseAssumedUnit: b.dosage ? b.doseAssumedUnit : a.doseAssumedUnit,
    frequency: b.frequency || a.frequency,
    duration: b.duration || a.duration,
    instructions: b.instructions || a.instructions,
    context: b.context === 'mentioned' ? a.context : b.context,
  }
}

/* ------------------------------------------------------------------ */
/* Clinical note                                                       */
/* ------------------------------------------------------------------ */

const joinAnd = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

export function formatVitals(v: ExtractedVitals) {
  const parts: string[] = []
  if (v.tempF) parts.push(`Temp ${v.tempF}°F`)
  if (v.systolic && v.diastolic) parts.push(`BP ${v.systolic}/${v.diastolic} mmHg`)
  if (v.pulse) parts.push(`Pulse ${v.pulse}/min`)
  if (v.spo2) parts.push(`SpO₂ ${v.spo2}%`)
  if (v.weightKg) parts.push(`Weight ${v.weightKg} kg`)
  if (v.glucose) parts.push(`Blood glucose ${v.glucose} mg/dL`)
  return parts.join(' · ')
}

function previousPrescriptionFor(db: CuraDB, patientId: string, drugName: string, beforeIso?: string) {
  const { prescriptions } = patientRecords(db, patientId)
  for (const rx of prescriptions) {
    if (rx.status !== 'approved' || (beforeIso && rx.date > beforeIso)) continue
    const med = rx.medications.find((m) => m.name.toLowerCase() === drugName.toLowerCase())
    if (med) return { rx, med }
  }
  return undefined
}

function longTermMedications(db: CuraDB, patientId: string) {
  const { prescriptions } = patientRecords(db, patientId)
  const seen = new Map<string, { label: string; rxId: string }>()
  for (const rx of prescriptions) {
    if (rx.status !== 'approved') continue
    for (const m of rx.medications) {
      if (!/(week|month|continue)/i.test(m.duration)) continue
      if (!seen.has(m.name)) seen.set(m.name, { label: `${m.name} ${m.dosage}, ${m.frequency}`, rxId: rx.id })
    }
  }
  return [...seen.values()]
}

export function medLine(m: { name: string; dosage: string; frequency: string; duration: string; instructions: string }, note?: string) {
  return `• ${[m.name, m.dosage || 'dose not stated', m.frequency || 'frequency not stated', m.duration || 'duration not stated', m.instructions]
    .filter(Boolean)
    .join(' — ')}${note ? ` (${note})` : ''}`
}

export interface GeneratedNote {
  note: ClinicalNote
  extraction: Extraction
}

const pick = (x: Extraction, ...keys: string[]) => keys.flatMap((k) => x.evidence[k] ?? [])
const byPrefix = (x: Extraction, prefix: string) =>
  Object.entries(x.evidence)
    .filter(([k]) => k.startsWith(prefix))
    .flatMap(([, v]) => v)

/** Reports a nurse delivered during this consultation, as cited facts. */
function reportEvidence(reports: LabReport[]): Evidence[] {
  return reports.flatMap((r) =>
    r.tests.map((t) => {
      const dir = direction(t)
      return {
        claim: `${t.name} ${formatLabValue(t)}${dir === 'normal' || dir === 'negative' || dir === 'positive' ? '' : ` (${dir})`}`,
        kind: 'lab' as const,
        ref: r.id,
        quote: `${t.name}: ${formatLabValue(t)} · reference ${referenceRange(t)}`,
        tone: isAbnormal(t) ? ('danger' as const) : dir === 'negative' || dir === 'normal' ? ('good' as const) : undefined,
      }
    }),
  )
}

export function generateClinicalNote(
  patient: Patient,
  transcript: TranscriptSegment[],
  db: CuraDB,
  consultationDate?: string,
  consultationId?: string,
): GeneratedNote {
  const x = extract(transcript)
  const records = patientRecords(db, patient.id)
  const sections: NoteSection[] = []
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
  const todaysReports = consultationId ? records.labReports.filter((r) => r.consultationId === consultationId) : []
  const labEvidence = reportEvidence(todaysReports)
  const symptomEvidence = x.symptoms.flatMap((sym) => x.evidence[`sym:${sym}`] ?? [])

  // 1. Chief complaint
  if (x.symptoms.length) {
    const [first, ...rest] = x.symptoms
    sections.push({
      key: 'chiefComplaint',
      title: 'Chief Complaint',
      content: `${first}${x.complaintDuration ? ` for ${x.complaintDuration}` : ''}${rest.length ? `, with ${joinAnd(rest.map(lower))}` : ''}.`,
      provenance: 'captured',
      hint: x.complaintDuration ? undefined : 'Duration of complaint was not stated.',
      evidence: [...symptomEvidence, ...pick(x, 'duration')],
    })
  } else {
    sections.push({ key: 'chiefComplaint', title: 'Chief Complaint', content: '', provenance: 'missing', hint: 'No presenting complaint was recognised. Add the chief complaint.' })
  }

  // 2. History of present illness
  const hpi: string[] = []
  const hpiSources: string[] = []
  const hpiEvidence: Evidence[] = [...symptomEvidence, ...pick(x, 'duration', 'reportedTemp')]
  if (x.symptoms.length) {
    hpi.push(`${x.symptoms.length > 1 ? `${joinAnd(x.symptoms.map((s, i) => (i ? lower(s) : s)))}` : x.symptoms[0]}${x.complaintDuration ? ` for the past ${x.complaintDuration}` : ''}.`)
  }
  if (x.reportedMaxTemp) {
    hpi.push(`Patient reports fever rising up to ${x.reportedMaxTemp.value}°F${x.reportedMaxTemp.atNight ? ', worse at night' : ''}.`)
  }
  for (const m of x.meds.filter((m) => m.context === 'history')) {
    hpiEvidence.push(...(x.evidence[`med:${medKey(m.def.name, 'history')}`] ?? []))
    const prev = previousPrescriptionFor(db, patient.id, m.def.name, consultationDate)
    if (prev) {
      hpi.push(
        `Previously prescribed ${m.def.name} ${prev.med.dosage}, ${lower(prev.med.frequency)} for ${prev.med.duration} on ${formatDate(prev.rx.date)} (${prev.rx.id}).`,
      )
      hpiSources.push(prev.rx.id)
      hpiEvidence.push({
        claim: `${m.def.name} ${prev.med.dosage} prescribed ${formatDate(prev.rx.date)}`,
        kind: 'prescription',
        ref: prev.rx.id,
        quote: `${prev.med.name} ${prev.med.dosage} · ${prev.med.frequency} · ${prev.med.duration}`,
      })
    } else {
      hpi.push(`Previously took ${m.def.name} (no matching prescription found in Cura records).`)
    }
  }
  if (x.persistence) hpi.push(x.meds.some((m) => m.context === 'history') ? 'Symptoms persist despite this treatment.' : 'Symptoms are not improving.')
  if (x.negatives.length) hpi.push(`Denies ${joinAnd(x.negatives.map(lower))}.`)
  hpiEvidence.push(...pick(x, 'persistence'), ...byPrefix(x, 'neg:'))
  sections.push({
    key: 'hpi',
    title: 'History of Present Illness',
    content: hpi.join(' '),
    provenance: hpi.length ? 'captured' : 'missing',
    hint: hpi.length ? undefined : 'No history of the presenting illness was captured.',
    sources: hpiSources.length ? hpiSources : undefined,
    evidence: hpiEvidence,
  })

  // 3. Relevant medical history — from the record, never from the conversation
  const history: string[] = []
  const historySources: string[] = []
  const historyEvidence: Evidence[] = [
    { claim: `Conditions: ${patient.conditions.join(', ') || 'none recorded'}`, kind: 'profile', ref: patient.id, quote: 'Patient profile' },
    { claim: `Allergies: ${patient.allergies.join(', ') || 'none recorded'}`, kind: 'profile', ref: patient.id, quote: 'Patient profile', tone: patient.allergies.length ? 'danger' : undefined },
  ]
  history.push(`Known conditions: ${patient.conditions.length ? patient.conditions.join(', ') : 'none recorded'}.`)
  history.push(`Allergies: ${patient.allergies.length ? patient.allergies.join(', ') : 'no known drug allergies recorded'}.`)
  const ltm = longTermMedications(db, patient.id)
  if (ltm.length) {
    history.push(`Long-term medications: ${ltm.map((m) => m.label).join('; ')}.`)
    historySources.push(...new Set(ltm.map((m) => m.rxId)))
    for (const m of ltm) historyEvidence.push({ claim: m.label, kind: 'prescription', ref: m.rxId, quote: m.label })
  }
  const lastCompleted = records.consultations.find((c) => c.status === 'completed')
  if (lastCompleted) {
    history.push(`Last visit ${formatDate(lastCompleted.date)}: ${lastCompleted.chiefComplaint} — ${lastCompleted.diagnosis.join(', ') || 'no diagnosis recorded'}.`)
    historySources.push(lastCompleted.id)
    historyEvidence.push({ claim: `Last visit ${formatDate(lastCompleted.date)}`, kind: 'consultation', ref: lastCompleted.id, quote: lastCompleted.summary || lastCompleted.chiefComplaint })
  }
  sections.push({
    key: 'medicalHistory',
    title: 'Relevant Medical History',
    content: history.join('\n'),
    provenance: 'records',
    hint: 'Pulled from the patient record, not from the conversation.',
    sources: historySources,
    evidence: historyEvidence,
  })

  // 4. Symptoms
  const symptomLines = x.symptoms.map((s, i) => `• ${s}${i === 0 && x.complaintDuration ? ` — ${x.complaintDuration}` : ''}`)
  if (x.negatives.length) symptomLines.push(`Denies: ${x.negatives.join(', ')}`)
  sections.push({
    key: 'symptoms',
    title: 'Symptoms',
    content: symptomLines.join('\n'),
    provenance: symptomLines.length ? 'captured' : 'missing',
    hint: symptomLines.length ? undefined : 'No symptoms were recognised in the conversation.',
    evidence: [...symptomEvidence, ...pick(x, 'duration'), ...byPrefix(x, 'neg:')],
  })

  // 5. Examination findings (+ reports handed over during the consultation)
  const vitalsLine = formatVitals(x.vitals)
  const exam = [vitalsLine && `Vitals: ${vitalsLine}`, ...x.examination].filter(Boolean)
  for (const r of todaysReports) {
    exam.push(`${r.title} (${r.id}): ${r.tests.map((t) => `${t.name} ${formatLabValue(t)}${isAbnormal(t) ? ` (${direction(t)})` : ''}`).join(' · ')}`)
  }
  sections.push({
    key: 'examination',
    title: 'Examination Findings',
    content: exam.join('\n'),
    provenance: exam.length ? (x.examination.length || todaysReports.length ? 'captured' : 'uncertain') : 'missing',
    hint: !exam.length
      ? 'No examination findings were dictated. Cura does not assume examination findings.'
      : !x.examination.length
        ? 'Only vitals and reports were captured. Add physical examination findings if examined.'
        : undefined,
    evidence: [...byPrefix(x, 'vital:'), ...pick(x, 'exam'), ...labEvidence],
  })

  // 6. Assessment — the doctor's words, plus the facts that support it
  sections.push({
    key: 'assessment',
    title: 'Assessment',
    content: x.assessment.join(' '),
    provenance: x.assessment.length ? 'captured' : 'missing',
    hint: x.assessment.length
      ? 'Captured from your dictation. Confirm the wording. Supporting evidence is cited below.'
      : 'No diagnosis was dictated. Cura does not infer diagnoses. Add your assessment.',
    evidence: [...pick(x, 'dx'), ...symptomEvidence, ...pick(x, 'duration', 'reportedTemp', 'persistence'), ...byPrefix(x, 'vital:'), ...labEvidence],
  })

  // 7. Treatment plan
  const plan: string[] = []
  const planEvidence: Evidence[] = [...byPrefix(x, 'inv:')]
  if (x.investigations.length) plan.push('Investigations', ...x.investigations.map((i) => `• ${i}`), '')
  const planMeds = x.meds.filter((m) => m.context === 'plan' || m.context === 'mentioned')
  let incomplete = false
  if (planMeds.length) {
    plan.push('Medications')
    for (const m of planMeds) {
      planEvidence.push(...(x.evidence[`med:${medKey(m.def.name, m.context)}`] ?? []).filter((e) => !/\((avoid|stop|taken before)\)$/.test(e.claim)))
      let dosage = m.dosage
      let note: string | undefined
      if (!dosage) {
        const prev = previousPrescriptionFor(db, patient.id, m.def.name, consultationDate)
        if (prev && RE.strongPlan.test(normalise(m.sentence)) && /continue/.test(normalise(m.sentence))) {
          dosage = prev.med.dosage
          note = `dose from ${prev.rx.id}, confirm`
        }
      } else if (m.doseAssumedUnit) note = 'unit assumed, confirm'
      if (m.context === 'mentioned') note = note ? `${note}; mentioned only, confirm` : 'mentioned only, confirm'
      if (!dosage || !m.frequency || !m.duration) incomplete = true
      plan.push(medLine({ name: m.def.name, dosage, frequency: m.frequency, duration: m.duration, instructions: m.instructions }, note))
    }
    plan.push('')
  }
  const stopped = x.meds.filter((m) => m.context === 'stop')
  const adviceLines = [...x.advice, ...stopped.map((m) => `Stop ${m.def.name}`)]
  planEvidence.push(...byPrefix(x, 'adv:'))
  for (const m of stopped) planEvidence.push(...(x.evidence[`med:${medKey(m.def.name, 'stop')}`] ?? []))
  if (adviceLines.length) plan.push('Advice', ...adviceLines.map((a) => `• ${a}`), '')
  if (x.precautions.length) plan.push('Precautions', ...x.precautions.map((p) => `• ${p}`))
  planEvidence.push(...pick(x, 'precaution'))
  sections.push({
    key: 'plan',
    title: 'Treatment Plan',
    content: plan.join('\n').trim(),
    provenance: plan.length ? (incomplete ? 'uncertain' : 'captured') : 'missing',
    hint: !plan.length
      ? 'No treatment plan was dictated.'
      : incomplete
        ? 'Some medication details were not dictated. They are flagged in the prescription draft.'
        : undefined,
    evidence: planEvidence,
  })

  // 8. Follow-up
  sections.push({
    key: 'followUp',
    title: 'Follow-up Instructions',
    content: x.followUp ? `${x.followUp}.` : '',
    provenance: x.followUp ? 'captured' : 'missing',
    hint: x.followUp ? undefined : 'No follow-up interval was dictated.',
    evidence: pick(x, 'followUp'),
  })

  // De-duplicate citations within each section
  for (const sec of sections) {
    if (!sec.evidence) continue
    const seen = new Set<string>()
    sec.evidence = sec.evidence.filter((e) => {
      const k = `${e.ref}|${e.claim}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }

  const excluded = {
    offTopic: transcript.filter((t) => t.kind !== 'command' && t.offTopic && !t.includeOverride).length,
    commands: transcript.filter((t) => t.kind === 'command').length,
  }
  return { note: { generatedAt: new Date().toISOString(), engine: 'local-demo', sections, excluded }, extraction: x }
}

/** Key results and vitals for the prescription, written plainly so they can be highlighted. */
export function keyFindings(x: Extraction, reports: LabReport[]) {
  const parts: string[] = []
  const v = formatVitals(x.vitals)
  if (v) parts.push(v)
  for (const r of reports)
    for (const t of r.tests) {
      const dir = direction(t)
      parts.push(`${t.name} ${formatLabValue(t)}${dir === 'high' || dir === 'low' ? ` (${dir})` : dir === 'normal' ? ' (normal)' : ''}`)
    }
  return parts.join(' · ')
}

export function vitalsFromExtraction(x: Extraction, patientId: string, consultationId: string, date: string): VitalsRecord | undefined {
  const v = x.vitals
  if (!Object.values(v).some((n) => n !== undefined)) return undefined
  return {
    id: `VIT-${consultationId}`,
    patientId,
    consultationId,
    date,
    systolic: v.systolic,
    diastolic: v.diastolic,
    pulse: v.pulse,
    tempF: v.tempF,
    spo2: v.spo2,
    weightKg: v.weightKg,
    fastingGlucose: undefined,
    recordedBy: 'Dictated during consultation (Cura)',
  }
}

/* ------------------------------------------------------------------ */
/* Prescription draft                                                  */
/* ------------------------------------------------------------------ */

function blockLines(text: string, heading: string) {
  const lines = text.split('\n')
  const start = lines.findIndex((l) => l.trim().toLowerCase() === heading.toLowerCase())
  if (start < 0) return []
  const out: string[] = []
  for (const l of lines.slice(start + 1)) {
    const t = l.trim()
    if (!t) continue
    if (!/^[•\-*]/.test(t)) break
    out.push(t.replace(/^[•\-*]\s*/, ''))
  }
  return out
}

export function allergyFlags(name: string, patient: Patient): MedicationFlag[] {
  const def = DRUGS.find((d) => d.name.toLowerCase() === name.toLowerCase()) ?? matchDrug(normalise(name))?.def
  const flags: MedicationFlag[] = []
  const allergyText = patient.allergies.join(' ').toLowerCase()
  if (!allergyText) return flags
  const keys = def ? [def.name.toLowerCase(), ...def.classes] : [name.toLowerCase()]
  const synonyms: Record<string, string[]> = { sulfa: ['sulfa', 'sulfonamide'], sulfonamide: ['sulfa', 'sulfonamide'], nsaid: ['nsaid', 'ibuprofen'] }
  const hit = patient.allergies.find((a) => keys.some((k) => (synonyms[k] ?? [k]).some((s) => a.toLowerCase().includes(s))))
  if (hit) flags.push({ level: 'alert', field: 'name', message: `Allergy on record: ${hit}. Review before prescribing.` })
  if (def?.classes.includes('cephalosporin') && allergyText.includes('penicillin')) {
    flags.push({ level: 'uncertain', field: 'name', message: 'Possible cross-sensitivity with recorded penicillin allergy.' })
  }
  return flags
}

export function medicationFlags(m: Medication, patient: Patient, extra: MedicationFlag[] = []): MedicationFlag[] {
  const flags: MedicationFlag[] = [...extra]
  const known = DRUGS.some((d) => d.name.toLowerCase() === m.name.toLowerCase()) || !!matchDrug(normalise(m.name))
  if (!m.name.trim()) flags.push({ level: 'missing', field: 'name', message: 'Medication name is empty.' })
  else if (!known) flags.push({ level: 'uncertain', field: 'name', message: "Not in Cura's reference list. Verify the name and strength." })
  if (!m.dosage.trim()) flags.push({ level: 'missing', field: 'dosage', message: 'Dose was not dictated.' })
  if (!m.frequency.trim()) flags.push({ level: 'missing', field: 'frequency', message: 'Frequency was not dictated.' })
  if (!m.duration.trim()) flags.push({ level: 'missing', field: 'duration', message: 'Duration was not dictated.' })
  flags.push(...allergyFlags(m.name, patient))
  return flags
}

function parseMedicationLine(line: string, patient: Patient): Medication {
  const parts = line.split(/\s+—\s+/)
  const noteMatch = /\(([^)]*confirm[^)]*)\)\s*$/.exec(line)
  const clean = (s = '') => (/not stated/i.test(s) ? '' : s.replace(/\s*\([^)]*confirm[^)]*\)\s*$/, '').trim())
  let med: Medication
  if (parts.length >= 4) {
    med = {
      id: uid('med'),
      name: clean(parts[0]),
      dosage: clean(parts[1]),
      frequency: clean(parts[2]),
      duration: clean(parts[3]),
      instructions: clean(parts.slice(4).join(' — ')),
    }
  } else {
    const norm = normalise(line)
    const d = matchDrug(norm)
    const name = d?.def.name ?? line.split(/\s+\d|\s+—|,/)[0]!.trim()
    const after = d ? norm.slice(d.index) : norm
    med = {
      id: uid('med'),
      name,
      dosage: doseOf(after, d?.alias.length ?? 0).dosage,
      frequency: frequencyOf(after),
      duration: durationOf(after),
      instructions: instructionsOf(norm),
    }
  }
  const extra: MedicationFlag[] = []
  if (noteMatch) {
    const msg = noteMatch[1]!
    extra.push({
      carried: true,
      level: 'uncertain',
      field: /dose|unit/.test(msg) ? 'dosage' : 'name',
      message: /dose from/.test(msg)
        ? `Dose carried over from previous prescription ${msg.match(/RX-[\w-]+/)?.[0] ?? ''}. Confirm.`.replace('  ', ' ')
        : /unit/.test(msg)
          ? 'Dose unit assumed to be mg. Confirm.'
          : 'Mentioned in conversation but not clearly prescribed. Confirm.',
    })
  }
  med.flags = medicationFlags(med, patient, extra)
  return med
}

export function buildPrescriptionDraft(patient: Patient, consultationId: string, note: ClinicalNote, existingId?: string): Prescription {
  const section = (k: string) => note.sections.find((s) => s.key === k)?.content.trim() ?? ''
  const plan = section('plan')
  const medications = blockLines(plan, 'Medications').map((l) => parseMedicationLine(l, patient))
  const advice = blockLines(plan, 'Advice').join('. ')
  const investigations = blockLines(plan, 'Investigations').join(', ')
  const precautions = [
    patient.allergies.length ? `Known allergy: ${patient.allergies.join(', ')}.` : '',
    ...blockLines(plan, 'Precautions').map((p) => (/[.!?]$/.test(p) ? p : `${p}.`)),
  ]
    .filter(Boolean)
    .join(' ')
  return {
    id: existingId ?? `RX-${patient.id.slice(4)}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    patientId: patient.id,
    consultationId,
    date: new Date().toISOString(),
    status: 'draft',
    medications,
    advice: advice ? `${advice}.` : '',
    investigations,
    precautions,
    followUp: section('followUp'),
    diagnosis: section('assessment'),
    doctor: DEMO_DOCTOR,
  }
}

export function prescriptionIssues(rx: Prescription) {
  const medFlags = rx.medications.flatMap((m) => (m.flags ?? []).map((f) => ({ ...f, med: m.name || 'Unnamed medication' })))
  const docFlags: { level: MedicationFlag['level']; message: string }[] = []
  if (!rx.diagnosis.trim()) docFlags.push({ level: 'missing', message: 'Diagnosis is empty. Add it before approval.' })
  if (!rx.followUp.trim()) docFlags.push({ level: 'missing', message: 'Follow-up instructions are empty.' })
  return { medFlags, docFlags, alerts: medFlags.filter((f) => f.level === 'alert').length }
}
