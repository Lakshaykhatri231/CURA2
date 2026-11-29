/**
 * Visit briefing: what the doctor should pick up from last time.
 * Every question is built from a specific record and cites it. Nothing is
 * suggested that the record does not support.
 */
import type { CuraDB, LabReport, Patient, Prescription } from '@/types'
import { patientRecords } from './store'
import { SYMPTOMS, findTerm, normalise } from './lexicon'
import { formatDate, relativeDays } from '@/utils/dates'
import { formatLabValue, isAbnormal, direction } from '@/utils/labs'

export interface OpeningQuestion {
  id: string
  question: string
  why: string
  sourceRef: string
  sourceLabel: string
}

/** What to ask about for each investigation, and which result lines answer it. */
const FOCUS: Record<string, { ask: string; tests: string[]; short: string }> = {
  'Complete blood count (CBC)': { ask: 'platelet and WBC counts', tests: ['Platelet count', 'Total WBC count', 'Haemoglobin'], short: 'CBC' },
  'Dengue NS1 antigen': { ask: 'dengue NS1 result', tests: ['Dengue NS1 antigen'], short: 'dengue NS1' },
  'Malaria parasite test': { ask: 'malaria result', tests: ['Malaria antigen (Pv/Pf)'], short: 'malaria test' },
  HbA1c: { ask: 'HbA1c (sugar) levels', tests: ['HbA1c'], short: 'HbA1c' },
  'Lipid profile': { ask: 'cholesterol levels', tests: ['LDL cholesterol', 'Total cholesterol', 'Triglycerides'], short: 'lipid profile' },
  'Thyroid profile': { ask: 'TSH levels', tests: ['TSH'], short: 'thyroid profile' },
  'Kidney function test': { ask: 'creatinine levels', tests: ['Serum creatinine'], short: 'kidney function test' },
}

const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

function reportsAfter(labs: LabReport[], iso: string, testNames: string[]) {
  return labs.filter((l) => l.date > iso && l.tests.some((t) => testNames.includes(t.name)))
}

export function openingQuestions(patient: Patient, db: CuraDB): OpeningQuestion[] {
  const all = patientRecords(db, patient.id)
  // Questions are about what happened before today's visit: ignore reports handed over during an open consultation
  const open = new Set(all.consultations.filter((c) => c.status !== 'completed').map((c) => c.id))
  const r = { ...all, labReports: all.labReports.filter((l) => !l.consultationId || !open.has(l.consultationId)) }
  const visits = r.consultations.filter((c) => c.status === 'completed')
  const last = visits[0]
  const out: OpeningQuestion[] = []
  if (!last) return out

  // 1. Pick up the last complaint
  const sym = SYMPTOMS.find((d) => d.terms.some((t) => findTerm(normalise(last.chiefComplaint), t) >= 0))
  out.push({
    id: 'last-complaint',
    question: sym ? `Is the ${sym.label.toLowerCase()} better since the last visit?` : `How have things been since the last visit?`,
    why: `Last visit ${relativeDays(last.date)} (${formatDate(last.date)}): ${last.chiefComplaint}.${last.followUp ? ` Plan: ${last.followUp}.` : ''}`,
    sourceRef: last.id,
    sourceLabel: `Visit ${formatDate(last.date)}`,
  })

  // 2. Tests asked for at the most recent visit that ordered any: are the results in?
  const covered = new Set<string>()
  for (const v of visits.slice(0, 3)) {
    const ordered = (v.investigations ?? []).filter((t) => FOCUS[t])
    if (!ordered.length) continue
    const pending = ordered.filter((t) => !reportsAfter(r.labReports, v.date, FOCUS[t]!.tests).length)
    const done = ordered.filter((t) => !pending.includes(t))
    ordered.forEach((t) => FOCUS[t]!.tests.forEach((n) => covered.add(n)))
    if (pending.length) {
      out.push({
        id: `pending-${v.id}`,
        question: `Did you get the ${joinAnd(pending.map((t) => FOCUS[t]!.short))} done? How are the ${joinAnd(pending.map((t) => FOCUS[t]!.ask))}?`,
        why: `Asked for at the visit on ${formatDate(v.date)}. No report on file yet.`,
        sourceRef: v.id,
        sourceLabel: `Visit ${formatDate(v.date)}`,
      })
    }
    for (const t of done) {
      const rep = reportsAfter(r.labReports, v.date, FOCUS[t]!.tests)[0]!
      const vals = rep.tests.filter((x) => FOCUS[t]!.tests.includes(x.name))
      out.push({
        id: `result-${v.id}-${t}`,
        question: `${FOCUS[t]!.ask[0]!.toUpperCase()}${FOCUS[t]!.ask.slice(1)} came back ${vals.some(isAbnormal) ? 'outside range' : 'within range'}. Any symptoms since?`,
        why: `${rep.title} (${formatDate(rep.date)}): ${vals.map((x) => `${x.name} ${formatLabValue(x)}`).join(' · ')}`,
        sourceRef: rep.id,
        sourceLabel: rep.id,
      })
    }
    break
  }

  // 3. Abnormal values on the latest panel that nobody has asked about yet
  const latest = r.labReports[0]
  if (latest) {
    const abnormal = latest.tests.filter((t) => isAbnormal(t) && !covered.has(t.name)).slice(0, 2)
    if (abnormal.length && !out.some((q) => q.sourceRef === latest.id)) {
      const sugar = abnormal.some((t) => /hba1c|glucose/i.test(t.name))
      out.push({
        id: `abnormal-${latest.id}`,
        question: sugar
          ? `How are the sugar levels at home? HbA1c was ${formatLabValue(latest.tests.find((t) => t.name === 'HbA1c') ?? abnormal[0]!)} on the last panel.`
          : `How are the ${abnormal[0]!.name} levels now? It was ${direction(abnormal[0]!)} on the last report.`,
        why: `${latest.title} (${formatDate(latest.date)}): ${abnormal.map((t) => `${t.name} ${formatLabValue(t)} (${direction(t)})`).join(' · ')}`,
        sourceRef: latest.id,
        sourceLabel: latest.id,
      })
    }
  }

  // 4. Adherence to the medicines they are on
  const current = currentTreatment(patient, db).filter((m) => m.status === 'ongoing' && m.longTerm)
  if (current.length) {
    out.push({
      id: 'adherence',
      question: `Taking ${joinAnd(current.map((m) => m.name))} regularly? Any side effects?`,
      why: `Ongoing since ${formatDate(current[current.length - 1]!.since)} · ${current.map((m) => `${m.name} ${m.dosage}`).join(', ')}`,
      sourceRef: current[0]!.rxId,
      sourceLabel: current[0]!.rxId,
    })
  }

  // 5. Home BP for hypertensive patients who log it
  if (patient.conditions.some((c) => /hypertension/i.test(c))) {
    const bp = r.vitals.find((v) => v.systolic)
    if (bp)
      out.push({
        id: 'home-bp',
        question: 'What have the home BP readings been this week?',
        why: `Last recorded BP ${bp.systolic}/${bp.diastolic} mmHg on ${formatDate(bp.date)}.`,
        sourceRef: bp.id,
        sourceLabel: `Vitals ${formatDate(bp.date)}`,
      })
  }

  return out.slice(0, 5)
}

/* ------------------------------------------------------------------ */

export interface ScreenQuestion {
  id: string
  question: string
  /** What on the record this question is about */
  why: string
}

/**
 * "Have you noticed…?" questions to ask as the patient sits down. Each one
 * comes from a condition on record or the last visit's complaint, so nothing
 * is suggested that the record does not support.
 */
const SCREENS: { id: string; match: RegExp; question: string }[] = [
  { id: 'fever-warning', match: /fever|bukhar|pyrexia/i, question: 'Have you noticed any bleeding gums, red spots on the skin or black stools?' },
  { id: 'fever-hydration', match: /fever|bukhar|pyrexia/i, question: 'Any vomiting, belly pain, or dizziness when you stand up?' },
  { id: 'fever-source', match: /fever|bukhar|pyrexia/i, question: 'Any cough, burning while passing urine, or shivering with the fever?' },
  { id: 'diabetes', match: /diabet/i, question: 'Have you noticed more thirst, passing urine often, or tingling in the feet?' },
  { id: 'hypertension', match: /hypertension/i, question: 'Any morning headaches, dizziness or chest discomfort lately?' },
  { id: 'thyroid', match: /thyroid/i, question: 'Any change in weight, tiredness, hair fall or feeling cold?' },
  { id: 'anaemia', match: /anaemia|anemia/i, question: 'Do you get breathless on stairs, or feel your heart racing?' },
  { id: 'asthma', match: /asthma/i, question: 'Is the cough or wheeze waking you at night? How often is the inhaler needed?' },
  { id: 'gerd', match: /gerd|acidity|reflux/i, question: 'Any burning in the chest after meals, or sour taste at night?' },
  { id: 'knees', match: /knee|osteoarthritis|joint/i, question: 'Any swelling, redness or locking of the knees? Pain on the stairs?' },
  { id: 'kidney', match: /kidney|renal/i, question: 'Any swelling of the feet or face, or a change in how much urine you pass?' },
  { id: 'rhinitis', match: /rhinitis|allerg/i, question: 'Sneezing or a blocked nose in the mornings? Anything that sets it off?' },
]

export function screeningQuestions(patient: Patient, db: CuraDB): ScreenQuestion[] {
  const last = patientRecords(db, patient.id).consultations.find((c) => c.status === 'completed')
  const sources = [
    ...(last ? [{ text: last.chiefComplaint, why: `Last visit ${formatDate(last.date)}: ${last.chiefComplaint}` }] : []),
    ...patient.conditions.map((c) => ({ text: c, why: `On record: ${c}` })),
  ]
  const out: ScreenQuestion[] = []
  for (const src of sources)
    for (const s of SCREENS) if (s.match.test(src.text) && !out.some((q) => q.id === s.id)) out.push({ id: s.id, question: s.question, why: src.why })
  if (!out.length) out.push({ id: 'general', question: 'Anything new since the last visit: fever, pain, breathlessness or weight change?', why: 'A general check for every visit' })
  return out.slice(0, 5)
}

/* ------------------------------------------------------------------ */

export interface TreatmentItem {
  name: string
  dosage: string
  frequency: string
  since: string
  endsAt?: string
  status: 'ongoing' | 'ended'
  longTerm: boolean
  rxId: string
}

function durationDays(d: string) {
  const m = /(\d+)\s*(day|week|month)/i.exec(d)
  if (!m) return /continue|ongoing/i.test(d) ? 3650 : 0
  const n = Number(m[1])
  return /week/i.test(m[2]!) ? n * 7 : /month/i.test(m[2]!) ? n * 30 : n
}

/** What the patient is on now (from approved prescriptions), with how long. */
export function currentTreatment(patient: Patient, db: CuraDB, now = new Date()): TreatmentItem[] {
  const rxs = patientRecords(db, patient.id).prescriptions.filter((p) => p.status === 'approved')
  const byName = new Map<string, { latest: Prescription; first: Prescription }>()
  for (const rx of rxs) {
    for (const m of rx.medications) {
      const prev = byName.get(m.name)
      if (!prev) byName.set(m.name, { latest: rx, first: rx })
      else prev.first = rx // list is newest first
    }
  }
  const items: TreatmentItem[] = []
  for (const [name, { latest, first }] of byName) {
    const med = latest.medications.find((m) => m.name === name)!
    const days = durationDays(med.duration)
    const end = new Date(new Date(latest.date).getTime() + days * 86_400_000)
    items.push({
      name,
      dosage: med.dosage,
      frequency: med.frequency,
      since: first.date,
      endsAt: end.toISOString(),
      status: end >= now ? 'ongoing' : 'ended',
      longTerm: days >= 28,
      rxId: latest.id,
    })
  }
  // Ongoing first, then the most recent course that ended
  const ongoing = items.filter((i) => i.status === 'ongoing').sort((a, b) => a.since.localeCompare(b.since))
  const ended = items.filter((i) => i.status === 'ended').sort((a, b) => (b.endsAt ?? '').localeCompare(a.endsAt ?? ''))
  return [...ongoing, ...ended.slice(0, 1)]
}

/** Diagnoses currently under treatment (from the most recent long-term plan). */
export function underTreatmentFor(patient: Patient, db: CuraDB) {
  const r = patientRecords(db, patient.id)
  const visit = r.consultations.find(
    (c) => c.status === 'completed' && c.prescriptionId && r.prescriptions.find((p) => p.id === c.prescriptionId)?.medications.some((m) => durationDays(m.duration) >= 28),
  )
  return visit ? { diagnoses: visit.diagnosis, consultationId: visit.id, date: visit.date } : undefined
}
