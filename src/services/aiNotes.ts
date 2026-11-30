/**
 * Clinical notes drafted by Gemini, checked against the transcript.
 *
 * The local rule-based engine always runs first. Gemini then rewrites the
 * consultation into clinical sections, and must cite the transcript line (T#)
 * behind every statement. Before anything is shown, Cura:
 *  - drops citations to lines that do not exist or were left out (small talk, commands),
 *  - flags any section that has text but no valid citation,
 *  - flags an assessment the doctor did not dictate,
 *  - flags medicines whose names are not in the transcript, and keeps medicines
 *    the doctor said to avoid or stop out of the prescription,
 *  - keeps report values and medical history from the records, never from the model.
 * Medicines that were never said and have no source line are left out.
 * Anything flagged is shown for the doctor to confirm. If Gemini fails, the
 * local draft is used unchanged.
 */
import type { ClinicalNote, CuraDB, Evidence, NoteSection, NoteSectionKey, Patient, TranscriptSegment } from '@/types'
import { extract, isExcluded, medLine } from './clinicalEngine'
import { currentTreatment } from './visitBriefing'
import { geminiJSON } from './ai'
import { formatLabValue, isAbnormal, direction } from '@/utils/labs'

interface Cite {
  line: number
  claim: string
}
interface Sec {
  text: string
  citations: Cite[]
}
interface Item {
  text: string
  lines: number[]
}
interface Med {
  name: string
  dose: string
  frequency: string
  duration: string
  instructions: string
  lines: number[]
}
interface GeminiNote {
  chiefComplaint: Sec
  hpi: Sec
  symptoms: Sec
  examination: Sec
  assessment: Sec
  followUp: Sec
  plan: { investigations: Item[]; medications: Med[]; advice: Item[]; precautions: Item[] }
}

const cite = { type: 'object', properties: { line: { type: 'integer' }, claim: { type: 'string', description: 'A 1–4 word label, e.g. "Fever 4 days"' } }, required: ['line', 'claim'] }
const sec = (description: string) => ({
  type: 'object',
  description,
  properties: { text: { type: 'string' }, citations: { type: 'array', items: cite } },
  required: ['text', 'citations'],
})
const item = { type: 'object', properties: { text: { type: 'string' }, lines: { type: 'array', items: { type: 'integer' } } }, required: ['text', 'lines'] }
const med = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    dose: { type: 'string', description: 'e.g. "650 mg", "1 sachet"; empty if not stated' },
    frequency: { type: 'string', description: 'Indian notation, e.g. "1-0-1 (Twice daily)", "1-1-1 (Three times daily)", "0-0-1 (At night)", "SOS (As needed)"; empty if not stated' },
    duration: { type: 'string', description: 'e.g. "5 days"; empty if not stated' },
    instructions: { type: 'string', description: 'e.g. "After food"; empty if not stated' },
    lines: { type: 'array', items: { type: 'integer' } },
  },
  required: ['name', 'dose', 'frequency', 'duration', 'instructions', 'lines'],
}

export const NOTE_SCHEMA = {
  type: 'object',
  properties: {
    chiefComplaint: sec('One sentence: the main complaint and its duration.'),
    hpi: sec('History of present illness in 2–4 sentences.'),
    symptoms: sec('One symptom per line starting with "• ", then "Denies: …" for negatives.'),
    examination: sec('Vitals and examination findings stated in the consultation, one per line. Do not repeat report values.'),
    assessment: sec('The impression or diagnosis exactly as the doctor stated it. Empty if the doctor did not state one.'),
    followUp: sec('When to come back and what for. Empty if not stated.'),
    plan: {
      type: 'object',
      properties: {
        investigations: { type: 'array', items: item },
        medications: { type: 'array', items: med },
        advice: { type: 'array', items: item },
        precautions: { type: 'array', items: item },
      },
      required: ['investigations', 'medications', 'advice', 'precautions'],
    },
  },
  required: ['chiefComplaint', 'hpi', 'symptoms', 'examination', 'assessment', 'followUp', 'plan'],
}

const SYSTEM = `You are a clinical scribe for an outpatient (OPD) doctor in India. You turn a doctor–patient conversation into a clinical note.
The conversation may be in English, Hindi (Devanagari or Latin script) or Hinglish. Write the note in clear clinical English.

Hard rules:
- Use only what is said in the TRANSCRIPT. Never add symptoms, findings, diagnoses, doses, frequencies or durations that were not said.
- If something was not said, leave that field empty. Empty is correct; guessing is wrong.
- Every statement must cite the transcript line number(s) it comes from (the number after T).
- Assessment: only the doctor's own stated impression or diagnosis, cited to the doctor's line. Do not infer one.
- Medications: only medicines the doctor prescribed or told the patient to continue today. Medicines to avoid or stop go in precautions or advice, never in medications. Medicines taken before but not continued are history, not medications.
- If a line was corrected, use the corrected value.
- Patient background and REPORTS are context only; do not copy report values into the note.`

function transcriptBlock(transcript: TranscriptSegment[]) {
  return transcript
    .map((s, i) => {
      if (isExcluded(s)) return null
      const fix = s.corrections?.length ? ` [corrected: ${s.corrections.map((c) => `${c.from} → ${c.to}`).join(', ')}]` : ''
      return `T${i + 1} ${s.speaker}: ${s.text}${fix}`
    })
    .filter(Boolean)
    .join('\n')
}

function buildPrompt(patient: Patient, transcript: TranscriptSegment[], db: CuraDB, consultationId: string) {
  // Minimum necessary context: no name, phone, city or health ID leaves the device
  const meds = currentTreatment(patient, db)
    .filter((m) => m.status === 'ongoing')
    .map((m) => `${m.name} ${m.dosage} ${m.frequency}`.trim())
  const reports = db.labReports
    .filter((r) => r.consultationId === consultationId)
    .map((r) => `${r.title}: ${r.tests.map((t) => `${t.name} ${formatLabValue(t)}${isAbnormal(t) ? ` (${direction(t)})` : ''}`).join('; ')}`)
  return [
    `PATIENT: ${patient.age} y, ${patient.gender}. Known conditions: ${patient.conditions.join(', ') || 'none recorded'}. Allergies: ${patient.allergies.join(', ') || 'none recorded'}. Current medicines: ${meds.join(', ') || 'none recorded'}.`,
    reports.length ? `REPORTS received today:\n${reports.join('\n')}` : 'REPORTS received today: none',
    `TRANSCRIPT (small talk and voice commands already removed):\n${transcriptBlock(transcript)}`,
  ].join('\n\n')
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ')
const toneOf = (claim: string): Evidence['tone'] =>
  /\b(negative|normal|improv|controlled|resolved|better|stable)/i.test(claim) ? 'good' : /\b(low|high|raised|persist|severe|worse|positive|bleed|allerg|avoid)/i.test(claim) ? 'danger' : undefined

/**
 * Ask Gemini for the note and merge it with the local draft.
 * Throws if Gemini is unreachable or returns nothing usable.
 */
export async function draftNoteWithGemini(
  patient: Patient,
  transcript: TranscriptSegment[],
  db: CuraDB,
  consultationId: string,
  local: ClinicalNote,
): Promise<ClinicalNote> {
  const included = transcript.filter((s) => !isExcluded(s))
  if (!included.length) throw new Error('Nothing to send: every line was small talk or a command.')
  const { model, result } = await geminiJSON<GeminiNote>(SYSTEM, buildPrompt(patient, transcript, db, consultationId), NOTE_SCHEMA)
  if (!result || typeof result !== 'object' || !result.plan) throw new Error('Gemini returned an unexpected shape.')

  const lineOk = (n: number) => Number.isInteger(n) && n >= 1 && n <= transcript.length && !isExcluded(transcript[n - 1]!)
  const evidenceFor = (n: number, claim: string): Evidence => {
    const seg = transcript[n - 1]!
    return {
      claim: claim.trim() || `Line T${n}`,
      kind: 'transcript',
      ref: seg.id,
      quote: seg.text,
      segIndex: n,
      tone: toneOf(claim),
      note: seg.corrections?.length ? `Auto-corrected: ${seg.corrections.map((c) => `${c.from} → ${c.to}`).join(', ')}` : undefined,
    }
  }
  const cites = (s: Sec | undefined) => (s?.citations ?? []).filter((c) => lineOk(c.line)).map((c) => evidenceFor(c.line, c.claim))
  const fromLines = (lines: number[] | undefined, claim: string) => (lines ?? []).filter(lineOk).map((n) => evidenceFor(n, claim))
  const recordEvidence = (sec: NoteSection | undefined) => (sec?.evidence ?? []).filter((e) => e.kind !== 'transcript')

  const spoken = norm(included.map((s) => s.text).join(' '))
  const x = extract(transcript)
  const notPrescribed = new Set(x.meds.filter((m) => m.context === 'avoid' || m.context === 'stop').map((m) => norm(m.def.name).trim()))

  const sections: NoteSection[] = local.sections.map((loc) => {
    if (loc.key === 'medicalHistory') return loc // from the records only
    if (loc.key === 'plan') return planSection(loc)
    const g = result[loc.key as Exclude<NoteSectionKey, 'medicalHistory' | 'plan'>] as Sec | undefined
    let text = (g?.text ?? '').trim()
    let ev = cites(g)
    if (loc.key === 'examination') {
      // Report values come straight from the lab record, never from the model
      const reportLines = loc.content.split('\n').filter((l) => /\(LAB-[^)]+\):/.test(l))
      text = [text, ...reportLines].filter(Boolean).join('\n')
    }
    if (!text) {
      // Gemini found nothing here. Keep the local draft if it found something.
      return loc.content.trim() ? { ...loc, hint: loc.hint ?? 'Gemini left this empty; this is the local engine’s draft. Check it.' } : loc
    }
    ev = [...ev, ...recordEvidence(loc)]
    const transcriptCites = ev.filter((e) => e.kind === 'transcript')
    let provenance: NoteSection['provenance'] = 'captured'
    let hint: string | undefined
    if (loc.key === 'assessment') {
      const byDoctor = transcriptCites.some((e) => transcript[(e.segIndex ?? 0) - 1]?.speaker === 'Doctor')
      if (!byDoctor) {
        provenance = 'uncertain'
        hint = 'Gemini could not point to where you said this. Cura does not infer diagnoses: confirm or delete it.'
      } else hint = 'Your dictated impression, worded by Gemini. Supporting evidence is cited below.'
    } else if (!transcriptCites.length && loc.key !== 'examination') {
      provenance = 'uncertain'
      hint = 'No source line was cited for this. Check it against the transcript.'
    }
    return { ...loc, content: text, provenance, hint, evidence: dedupe(ev) }
  })

  function planSection(loc: NoteSection): NoteSection {
    const p = result.plan
    const out: string[] = []
    const ev: Evidence[] = []
    const flags: string[] = []
    const items = (title: string, list: Item[] | undefined) => {
      const rows = (list ?? []).filter((i) => i.text?.trim())
      if (!rows.length) return
      out.push(title, ...rows.map((i) => `• ${i.text.trim()}`), '')
      for (const i of rows) ev.push(...fromLines(i.lines, i.text.trim().split(/[,.;]/)[0]!.slice(0, 40)))
    }
    items('Investigations', p.investigations)

    const precautions = [...(p.precautions ?? [])]
    const meds: string[] = []
    let incomplete = false
    for (const m of p.medications ?? []) {
      const name = m.name?.trim()
      if (!name) continue
      const key = norm(name).trim()
      if ([...notPrescribed].some((n) => key.includes(n) || n.includes(key))) {
        // The doctor said to avoid or stop it: never a prescription line
        if (!precautions.some((pr) => norm(pr.text).includes(key))) precautions.push({ text: `Avoid ${name}`, lines: m.lines })
        flags.push(`${name} moved to precautions (you said to avoid or stop it)`)
        continue
      }
      const first = key.split(/\s+/)[0] ?? ''
      const grounded = first.length < 3 || spoken.includes(first.slice(0, Math.min(first.length, 6)))
      const notes: string[] = []
      const cited = fromLines(m.lines, name)
      if (!grounded && !cited.length) {
        // Never said and no source line: treat as made up, do not prescribe
        flags.push(`left out ${name}: it was never said in the consultation`)
        continue
      }
      if (!grounded) notes.push('name not found word-for-word in the transcript, confirm')
      if (!cited.length) notes.push('no source line, confirm')
      if (!m.dose || !m.frequency || !m.duration) incomplete = true
      meds.push(medLine({ name, dosage: m.dose?.trim() ?? '', frequency: m.frequency?.trim() ?? '', duration: m.duration?.trim() ?? '', instructions: m.instructions?.trim() ?? '' }, notes.join('; ') || undefined))
      ev.push(...cited)
      if (notes.length) flags.push(`${name}: ${notes.join('; ')}`)
    }
    if (meds.length) out.push('Medications', ...meds, '')
    items('Advice', p.advice)
    items('Precautions', precautions)
    const content = out.join('\n').trim()
    if (!content) return loc.content.trim() ? { ...loc, hint: 'Gemini found no plan; this is the local engine’s draft. Check it.' } : loc
    const uncertain = incomplete || flags.length > 0
    return {
      ...loc,
      content,
      provenance: uncertain ? 'uncertain' : 'captured',
      hint: flags.length ? `Check: ${flags.join(' · ')}.` : incomplete ? 'Some medication details were not dictated. They are flagged in the prescription draft.' : undefined,
      evidence: dedupe([...ev, ...recordEvidence(loc)]),
    }
  }

  return { ...local, generatedAt: new Date().toISOString(), engine: 'gemini', model, sections }
}

function dedupe(ev: Evidence[]) {
  const seen = new Set<string>()
  return ev.filter((e) => {
    const k = `${e.ref}|${e.claim}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
