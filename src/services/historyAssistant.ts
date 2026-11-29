/**
 * Medical-history retrieval (local demonstration).
 * Parses a natural-language question into an intent, then answers ONLY from the
 * selected patient's records, returning the exact records it used as sources.
 * If the records don't contain the answer, it says so.
 */
import type { CuraDB, LabReport, LabTest, Patient, VitalsRecord } from '@/types'
import { patientRecords } from './store'
import { daysBetween, formatDate, formatShortDate } from '@/utils/dates'
import { normalise, toNumber } from './lexicon'

export interface AnswerSource {
  id: string
  label: string
  date: string
  kind: 'consultation' | 'prescription' | 'lab' | 'vitals' | 'profile'
}

export interface ChartSpec {
  title: string
  unit: string
  series: { key: string; label: string; color: string }[]
  data: Record<string, number | string>[]
  reference?: { value: number; label: string }
}

export interface TableSpec {
  columns: string[]
  rows: { cells: string[]; flag?: 'up' | 'down' | 'high' | 'low' | 'normal' }[]
}

export interface AssistantAnswer {
  id: string
  query: string
  at: string
  intent: string
  found: boolean
  text: string
  bullets?: string[]
  chart?: ChartSpec
  table?: TableSpec
  sources: AnswerSource[]
}

const SERIES_1 = '#0f7b5f'
const SERIES_2 = '#c86a1e'

export const SUGGESTED_QUESTIONS = [
  "Show me the patient's blood pressure trend over the last six months.",
  'What medications were prescribed previously?',
  'When was the last consultation?',
  "Summarise the patient's medical history.",
  'Compare the last two blood reports.',
]

/* ---------- helpers ---------- */

function windowDays(q: string): number | undefined {
  const m = /(?:last|past|pichle|previous)\s*(\d+|[a-z]+)?\s*(months?|weeks?|days?|years?|mahine|hafte|din|saal)/.exec(q)
  if (!m) return undefined
  const n = m[1] ? (toNumber(m[1]) ?? 1) : 1
  const unit = m[2]!
  if (/^(month|mahine)/.test(unit)) return n * 31
  if (/^(week|hafte)/.test(unit)) return n * 7
  if (/^(year|saal)/.test(unit)) return n * 366
  return n
}

function withinWindow<T extends { date: string }>(items: T[], days?: number) {
  if (!days) return items
  const cutoff = Date.now() - days * 86_400_000
  return items.filter((i) => new Date(i.date).getTime() >= cutoff)
}

function flagOf(t: LabTest): 'high' | 'low' | 'normal' {
  if (t.high !== undefined && t.value > t.high) return 'high'
  if (t.low !== undefined && t.value < t.low) return 'low'
  return 'normal'
}

function rangeText(t: LabTest) {
  if (t.low !== undefined && t.high !== undefined) return `${t.low}–${t.high}`
  if (t.high !== undefined) return `< ${t.high}`
  if (t.low !== undefined) return `> ${t.low}`
  return '—'
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

function vitalSource(v: VitalsRecord): AnswerSource {
  return { id: v.id, label: `Vitals · ${v.recordedBy}`, date: v.date, kind: 'vitals' }
}
function labSource(l: LabReport): AnswerSource {
  return { id: l.id, label: l.title, date: l.date, kind: 'lab' }
}

const LAB_ALIASES: [RegExp, string][] = [
  [/hba1c|a1c|glycated|glycosylated/, 'HbA1c'],
  [/haemoglobin|hemoglobin|\bhb\b|anaemia|anemia/, 'Haemoglobin'],
  [/\btsh\b|thyroid/, 'TSH'],
  [/free t4|\bt4\b/, 'Free T4'],
  [/creatinine|kidney|renal/, 'Serum creatinine'],
  [/egfr|gfr/, 'eGFR'],
  [/\bldl\b|bad cholesterol/, 'LDL cholesterol'],
  [/\bhdl\b/, 'HDL cholesterol'],
  [/cholesterol|lipid/, 'Total cholesterol'],
  [/triglyceride/, 'Triglycerides'],
  [/ferritin|iron/, 'Ferritin'],
  [/vitamin d|vit d/, 'Vitamin D (25-OH)'],
  [/eosinophil/, 'Eosinophils'],
  [/urea/, 'Blood urea'],
  [/platelet/, 'Platelets'],
  [/\bmcv\b/, 'MCV'],
]

const VITAL_ALIASES: { re: RegExp; key: keyof VitalsRecord; label: string; unit: string }[] = [
  { re: /weight|wazan|vajan/, key: 'weightKg', label: 'Weight', unit: 'kg' },
  { re: /pulse|heart rate|\bhr\b/, key: 'pulse', label: 'Pulse', unit: '/min' },
  { re: /spo2|oxygen|saturation/, key: 'spo2', label: 'SpO₂', unit: '%' },
  { re: /temperature|\btemp\b|fever/, key: 'tempF', label: 'Temperature', unit: '°F' },
  { re: /sugar|glucose/, key: 'fastingGlucose', label: 'Fasting glucose', unit: 'mg/dL' },
]

/* ---------- intents ---------- */

type Ctx = { patient: Patient; db: CuraDB; q: string; days?: number; base: Omit<AssistantAnswer, 'intent' | 'found' | 'text' | 'sources'> }

function notFound(ctx: Ctx, intent: string, text: string): AssistantAnswer {
  return { ...ctx.base, intent, found: false, text, sources: [] }
}

function bpTrend(ctx: Ctx): AssistantAnswer {
  const { vitals } = patientRecords(ctx.db, ctx.patient.id)
  const readings = withinWindow(vitals, ctx.days)
    .filter((v) => v.systolic && v.diastolic)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (!readings.length) return notFound(ctx, 'bp-trend', `No blood pressure readings are recorded for ${ctx.patient.name}${ctx.days ? ' in that period' : ''}.`)
  const first = readings[0]!
  const last = readings[readings.length - 1]!
  const ds = last.systolic! - first.systolic!
  const dd = last.diastolic! - first.diastolic!
  const months = Math.max(1, Math.round(daysBetween(first.date, last.date) / 30))
  const direction = ds < 0 ? 'decreased' : ds > 0 ? 'increased' : 'remained unchanged'
  const text =
    readings.length === 1
      ? `Only one BP reading is on record: ${last.systolic}/${last.diastolic} mmHg on ${formatDate(last.date)}.`
      : `Blood pressure has ${direction} from ${first.systolic}/${first.diastolic} mmHg (${formatShortDate(first.date)}) to ${last.systolic}/${last.diastolic} mmHg (${formatShortDate(last.date)}), a change of ${ds > 0 ? '+' : ''}${ds}/${dd > 0 ? '+' : ''}${dd} mmHg across ${readings.length} readings over ${months} month${months > 1 ? 's' : ''}.`
  const rx = patientRecords(ctx.db, ctx.patient.id).prescriptions.filter((p) => p.status === 'approved')
  const bpMeds = new Set<string>()
  for (const p of rx) for (const m of p.medications) if (/amlodipine|telmisartan|losartan|ramipril|metoprolol|atenolol/i.test(m.name)) bpMeds.add(`${m.name} ${m.dosage}`)
  return {
    ...ctx.base,
    intent: 'bp-trend',
    found: true,
    text,
    bullets: bpMeds.size ? [`Antihypertensives on record: ${[...bpMeds].join(', ')}.`] : undefined,
    chart: {
      title: 'Blood pressure',
      unit: 'mmHg',
      series: [
        { key: 'systolic', label: 'Systolic', color: SERIES_1 },
        { key: 'diastolic', label: 'Diastolic', color: SERIES_2 },
      ],
      data: readings.map((r) => ({ date: r.date, label: formatShortDate(r.date), systolic: r.systolic!, diastolic: r.diastolic! })),
    },
    sources: readings.map(vitalSource),
  }
}

function vitalTrend(ctx: Ctx, spec: (typeof VITAL_ALIASES)[number]): AssistantAnswer {
  const { vitals } = patientRecords(ctx.db, ctx.patient.id)
  const readings = withinWindow(vitals, ctx.days)
    .filter((v) => typeof v[spec.key] === 'number')
    .sort((a, b) => a.date.localeCompare(b.date))
  // Fasting glucose also lives in lab reports
  if (!readings.length && spec.key === 'fastingGlucose') return labTrend(ctx, 'Fasting glucose')
  if (!readings.length) return notFound(ctx, 'vital-trend', `No ${spec.label.toLowerCase()} readings are recorded for ${ctx.patient.name}.`)
  const first = readings[0]!
  const last = readings[readings.length - 1]!
  const a = first[spec.key] as number
  const b = last[spec.key] as number
  return {
    ...ctx.base,
    intent: 'vital-trend',
    found: true,
    text:
      readings.length === 1
        ? `One ${spec.label.toLowerCase()} reading on record: ${fmt(b)} ${spec.unit} on ${formatDate(last.date)}.`
        : `${spec.label} went from ${fmt(a)} ${spec.unit} (${formatShortDate(first.date)}) to ${fmt(b)} ${spec.unit} (${formatShortDate(last.date)}) across ${readings.length} readings.`,
    chart: {
      title: spec.label,
      unit: spec.unit,
      series: [{ key: 'value', label: spec.label, color: SERIES_1 }],
      data: readings.map((r) => ({ date: r.date, label: formatShortDate(r.date), value: r[spec.key] as number })),
    },
    sources: readings.map(vitalSource),
  }
}

function labTrend(ctx: Ctx, testName: string): AssistantAnswer {
  const { labReports } = patientRecords(ctx.db, ctx.patient.id)
  const points = withinWindow(labReports, ctx.days)
    .map((l) => ({ l, t: l.tests.find((t) => t.name === testName && !t.qualitative) }))
    .filter((p): p is { l: LabReport; t: LabTest } => !!p.t)
    .sort((a, b) => a.l.date.localeCompare(b.l.date))
  if (!points.length) return notFound(ctx, 'lab-trend', `${testName} has not been tested in ${ctx.patient.name}'s records${ctx.days ? ' in that period' : ''}.`)
  const first = points[0]!
  const last = points[points.length - 1]!
  const unit = last.t.unit
  const status = flagOf(last.t)
  const text =
    points.length === 1
      ? `${testName} was ${fmt(last.t.value)} ${unit} on ${formatDate(last.l.date)} (reference ${rangeText(last.t)}), ${status === 'normal' ? 'within range' : `${status}`}.`
      : `${testName} changed from ${fmt(first.t.value)} to ${fmt(last.t.value)} ${unit} between ${formatShortDate(first.l.date)} and ${formatShortDate(last.l.date)}. Latest value is ${status === 'normal' ? 'within' : status === 'high' ? 'above' : 'below'} the reference range (${rangeText(last.t)}).`
  const ref = last.t.high ?? last.t.low
  return {
    ...ctx.base,
    intent: 'lab-trend',
    found: true,
    text,
    chart:
      points.length > 1
        ? {
            title: testName,
            unit,
            series: [{ key: 'value', label: testName, color: SERIES_1 }],
            data: points.map((p) => ({ date: p.l.date, label: formatShortDate(p.l.date), value: p.t.value })),
            reference: ref !== undefined ? { value: ref, label: last.t.high !== undefined ? `Upper limit ${ref}` : `Lower limit ${ref}` } : undefined,
          }
        : undefined,
    sources: points.map((p) => labSource(p.l)),
  }
}

function compareReports(ctx: Ctx): AssistantAnswer {
  const { labReports } = patientRecords(ctx.db, ctx.patient.id)
  if (labReports.length < 2)
    return notFound(
      ctx,
      'compare-labs',
      labReports.length
        ? `Only one lab report is on record (${labReports[0]!.title}, ${formatDate(labReports[0]!.date)}), so there is nothing to compare.`
        : `No lab reports are on record for ${ctx.patient.name}.`,
    )
  const [latest, previous] = [labReports[0]!, labReports[1]!]
  const rows: TableSpec['rows'] = []
  const improved: string[] = []
  const worsened: string[] = []
  for (const t of latest.tests) {
    const prev = previous.tests.find((p) => p.name === t.name)
    if (!prev || t.qualitative || prev.qualitative) continue
    const delta = t.value - prev.value
    const nowFlag = flagOf(t)
    const prevFlag = flagOf(prev)
    if (prevFlag !== 'normal' && nowFlag === 'normal') improved.push(t.name)
    if (prevFlag === 'normal' && nowFlag !== 'normal') worsened.push(t.name)
    rows.push({
      cells: [t.name, `${fmt(prev.value)}`, `${fmt(t.value)}`, `${delta > 0 ? '+' : ''}${fmt(delta)}`, `${rangeText(t)} ${t.unit}`],
      flag: nowFlag !== 'normal' ? nowFlag : delta === 0 ? 'normal' : delta > 0 ? 'up' : 'down',
    })
  }
  const abnormal = latest.tests.filter((t) => flagOf(t) !== 'normal').map((t) => `${t.name} ${fmt(t.value)} ${t.unit} (${flagOf(t)})`)
  const bullets = [
    improved.length ? `Back within range: ${improved.join(', ')}.` : '',
    worsened.length ? `Newly outside range: ${worsened.join(', ')}.` : '',
    abnormal.length ? `Still outside range on the latest report: ${abnormal.join('; ')}.` : 'All values on the latest report are within range.',
  ].filter(Boolean)
  return {
    ...ctx.base,
    intent: 'compare-labs',
    found: true,
    text: `Comparing ${previous.title} (${formatDate(previous.date)}) with ${latest.title} (${formatDate(latest.date)}): ${rows.length} tests appear on both reports.`,
    bullets,
    table: { columns: ['Test', formatShortDate(previous.date), formatShortDate(latest.date), 'Change', 'Reference'], rows },
    sources: [labSource(previous), labSource(latest)],
  }
}

function medications(ctx: Ctx): AssistantAnswer {
  const all = patientRecords(ctx.db, ctx.patient.id).prescriptions.filter((p) => p.status === 'approved')
  const rx = withinWindow(all, ctx.days)
  if (!rx.length) return notFound(ctx, 'medications', `No approved prescriptions are on record for ${ctx.patient.name}${ctx.days ? ' in that period' : ''}.`)
  const current = /(current|currently|now|abhi|present|ongoing|active)/.test(ctx.q)
  const list = current ? rx.slice(0, 1) : rx
  const names = new Set(list.flatMap((p) => p.medications.map((m) => m.name)))
  return {
    ...ctx.base,
    intent: 'medications',
    found: true,
    text: current
      ? `The most recent approved prescription (${list[0]!.id}, ${formatDate(list[0]!.date)}) lists ${list[0]!.medications.length} medication${list[0]!.medications.length === 1 ? '' : 's'}.`
      : `${rx.length} prescription${rx.length === 1 ? '' : 's'} on record${ctx.days ? ' in that period' : ''}, covering ${names.size} distinct medication${names.size === 1 ? '' : 's'}.`,
    table: {
      columns: ['Date', 'Medication', 'Dose', 'Frequency', 'Duration'],
      rows: list.flatMap((p) => p.medications.map((m) => ({ cells: [formatShortDate(p.date), m.name, m.dosage, m.frequency, m.duration] }))),
    },
    sources: list.map((p) => ({ id: p.id, label: `Prescription · ${p.diagnosis.split(';')[0]}`, date: p.date, kind: 'prescription' as const })),
  }
}

function lastConsultation(ctx: Ctx): AssistantAnswer {
  const c = patientRecords(ctx.db, ctx.patient.id).consultations.find((x) => x.status === 'completed')
  if (!c) return notFound(ctx, 'last-consultation', `No completed consultations are on record for ${ctx.patient.name}.`)
  const rx = c.prescriptionId ? ctx.db.prescriptions.find((p) => p.id === c.prescriptionId) : undefined
  return {
    ...ctx.base,
    intent: 'last-consultation',
    found: true,
    text: `The last consultation was on ${formatDate(c.date)}, ${daysBetween(c.date, new Date().toISOString())} days ago (${c.type}).`,
    bullets: [
      `Complaint: ${c.chiefComplaint}.`,
      `Diagnosis: ${c.diagnosis.join('; ') || 'not recorded'}.`,
      c.summary ? `Summary: ${c.summary}` : '',
      rx ? `Prescribed: ${rx.medications.map((m) => `${m.name} ${m.dosage} ${m.frequency.split(' ')[0]} × ${m.duration}`).join('; ')}.` : 'No prescription issued.',
      c.followUp ? `Follow-up: ${c.followUp}.` : '',
    ].filter(Boolean),
    sources: [
      { id: c.id, label: `Consultation · ${c.chiefComplaint}`, date: c.date, kind: 'consultation' },
      ...(rx ? [{ id: rx.id, label: 'Prescription', date: rx.date, kind: 'prescription' as const }] : []),
    ],
  }
}

function allergies(ctx: Ctx): AssistantAnswer {
  const a = ctx.patient.allergies
  return {
    ...ctx.base,
    intent: 'allergies',
    found: true,
    text: a.length ? `${ctx.patient.name} has ${a.length} recorded allerg${a.length === 1 ? 'y' : 'ies'}: ${a.join('; ')}.` : `No known drug allergies are recorded for ${ctx.patient.name}.`,
    sources: [{ id: ctx.patient.id, label: 'Patient profile · allergies', date: ctx.patient.createdAt, kind: 'profile' }],
  }
}

function diagnoses(ctx: Ctx): AssistantAnswer {
  const cons = withinWindow(patientRecords(ctx.db, ctx.patient.id).consultations.filter((c) => c.status === 'completed'), ctx.days)
  if (!cons.length) return notFound(ctx, 'diagnoses', 'No diagnoses are on record for that period.')
  return {
    ...ctx.base,
    intent: 'diagnoses',
    found: true,
    text: `Known conditions: ${ctx.patient.conditions.join(', ') || 'none recorded'}. Diagnoses recorded across ${cons.length} consultation${cons.length === 1 ? '' : 's'}:`,
    table: { columns: ['Date', 'Complaint', 'Diagnosis'], rows: cons.map((c) => ({ cells: [formatShortDate(c.date), c.chiefComplaint, c.diagnosis.join('; ')] })) },
    sources: cons.map((c) => ({ id: c.id, label: `Consultation · ${c.chiefComplaint}`, date: c.date, kind: 'consultation' as const })),
  }
}

function labList(ctx: Ctx): AssistantAnswer {
  const labs = withinWindow(patientRecords(ctx.db, ctx.patient.id).labReports, ctx.days)
  if (!labs.length) return notFound(ctx, 'labs', `No lab reports are on record for ${ctx.patient.name}${ctx.days ? ' in that period' : ''}.`)
  return {
    ...ctx.base,
    intent: 'labs',
    found: true,
    text: `${labs.length} lab report${labs.length === 1 ? '' : 's'} on record.`,
    bullets: labs.map((l) => {
      const ab = l.tests.filter((t) => flagOf(t) !== 'normal')
      return `${formatDate(l.date)}, ${l.title}: ${ab.length ? ab.map((t) => `${t.name} ${fmt(t.value)} ${t.unit} (${flagOf(t)})`).join(', ') : 'all values within range'}.`
    }),
    sources: labs.map(labSource),
  }
}

function followUps(ctx: Ctx): AssistantAnswer {
  const c = patientRecords(ctx.db, ctx.patient.id).consultations.filter((x) => x.status === 'completed' && x.followUp)
  if (!c.length) return notFound(ctx, 'follow-up', 'No follow-up instructions are recorded.')
  return {
    ...ctx.base,
    intent: 'follow-up',
    found: true,
    text: `Most recent follow-up instruction (${formatDate(c[0]!.date)}): ${c[0]!.followUp}.`,
    bullets: c.slice(1, 4).map((x) => `${formatDate(x.date)}: ${x.followUp}`),
    sources: c.slice(0, 4).map((x) => ({ id: x.id, label: `Consultation · ${x.chiefComplaint}`, date: x.date, kind: 'consultation' as const })),
  }
}

function summary(ctx: Ctx): AssistantAnswer {
  const { patient, db } = ctx
  const r = patientRecords(db, patient.id)
  const cons = r.consultations.filter((c) => c.status === 'completed')
  const sources: AnswerSource[] = [{ id: patient.id, label: 'Patient profile', date: patient.createdAt, kind: 'profile' }]
  const bullets: string[] = []
  if (cons.length) {
    const first = cons[cons.length - 1]!
    bullets.push(`${cons.length} consultation${cons.length === 1 ? '' : 's'} on record between ${formatShortDate(first.date)} and ${formatShortDate(cons[0]!.date)}.`)
  }
  const bp = r.vitals.filter((v) => v.systolic && v.diastolic)
  if (bp.length > 1) {
    const a = bp[bp.length - 1]!
    const b = bp[0]!
    bullets.push(`BP ${a.systolic}/${a.diastolic} → ${b.systolic}/${b.diastolic} mmHg (${formatShortDate(a.date)} to ${formatShortDate(b.date)}).`)
    sources.push(vitalSource(a), vitalSource(b))
  }
  if (r.labReports.length) {
    const latest = r.labReports[0]!
    const prev = r.labReports[1]
    const ab = latest.tests.filter((t) => flagOf(t) !== 'normal')
    const changes = prev
      ? latest.tests
          .filter((t) => prev.tests.some((p) => p.name === t.name && p.value !== t.value))
          .slice(0, 3)
          .map((t) => `${t.name} ${fmt(prev.tests.find((p) => p.name === t.name)!.value)} → ${fmt(t.value)}`)
      : []
    bullets.push(
      `Latest labs (${formatShortDate(latest.date)}): ${ab.length ? `${ab.map((t) => `${t.name} ${fmt(t.value)} ${t.unit}`).join(', ')} outside range` : 'all within range'}${changes.length ? `. Since previous: ${changes.join(', ')}` : ''}.`,
    )
    sources.push(labSource(latest))
  }
  const longTerm = new Map<string, string>()
  for (const p of r.prescriptions.filter((x) => x.status === 'approved'))
    for (const m of p.medications) if (/(week|month|continue)/i.test(m.duration) && !longTerm.has(m.name)) longTerm.set(m.name, `${m.name} ${m.dosage}`)
  if (longTerm.size) bullets.push(`Long-term medications: ${[...longTerm.values()].join(', ')}.`)
  const last = cons[0]
  if (last) {
    bullets.push(`Last visit ${formatShortDate(last.date)}: ${last.chiefComplaint}. ${last.diagnosis.join('; ')}.`)
    sources.push({ id: last.id, label: `Consultation · ${last.chiefComplaint}`, date: last.date, kind: 'consultation' })
  }
  return {
    ...ctx.base,
    intent: 'summary',
    found: true,
    text: `${patient.age}-year-old ${patient.gender.toLowerCase()} with ${patient.conditions.length ? patient.conditions.join(', ').toLowerCase() : 'no chronic conditions recorded'}. ${patient.allergies.length ? `Allergy: ${patient.allergies.join('; ')}.` : 'No known drug allergies.'}`,
    bullets,
    sources,
  }
}

/* ---------- router ---------- */

export function askHistory(patient: Patient, db: CuraDB, query: string): AssistantAnswer {
  const q = normalise(query)
  const ctx: Ctx = {
    patient,
    db,
    q,
    days: windowDays(q),
    base: { id: `ans_${Date.now().toString(36)}`, query: query.trim(), at: new Date().toISOString() },
  }

  if (/(compar|tulna|difference|versus|\bvs\b)/.test(q) && /(report|lab|blood|test)/.test(q)) return compareReports(ctx)
  if (/(\bbp\b|b\.p|blood pressure|pressure)/.test(q)) return bpTrend(ctx)
  for (const [re, name] of LAB_ALIASES) if (re.test(q)) return labTrend(ctx, name)
  for (const spec of VITAL_ALIASES) if (spec.re.test(q) && /(trend|change|chang|history|over|readings?|kitna|how)/.test(q)) return vitalTrend(ctx, spec)
  if (/(allerg)/.test(q)) return allergies(ctx)
  if (/(medication|medicine|prescri|drug|dawai|dawa|tablet|\bmeds\b|\brx\b)/.test(q)) return medications(ctx)
  if (/(last|previous|recent|pichli|latest).{0,20}(consult|visit|appointment|checkup)|kab aaye|when did .* (come|visit)|last seen/.test(q)) return lastConsultation(ctx)
  if (/(follow)/.test(q)) return followUps(ctx)
  if (/(diagnos|condition|bimari|disease|problems?)/.test(q)) return diagnoses(ctx)
  if (/(summar|overview|history|saar|brief|background)/.test(q)) return summary(ctx)
  if (/(lab|report|test|blood)/.test(q)) return labList(ctx)
  for (const spec of VITAL_ALIASES) if (spec.re.test(q)) return vitalTrend(ctx, spec)

  return notFound(
    ctx,
    'unknown',
    "I couldn't match that question to anything I can look up in this patient's records. You can ask about blood pressure or other vitals, lab values, medications, past visits, allergies, follow-ups, or ask for a summary.",
  )
}
