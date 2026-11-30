/**
 * Consultation workflow: the business rules that move a consultation from
 * live capture → notes → prescription draft → approved record.
 */
import type { Consultation, Prescription, TranscriptSegment } from '@/types'
import { actions, getDB } from './store'
import { buildPrescriptionDraft, extract, generateClinicalNote, isOffTopic, keyFindings, vitalsFromExtraction } from './clinicalEngine'
import { detectCorrection, undoCorrection } from './corrections'
import { draftNoteWithGemini } from './aiNotes'
import { parseVoiceCommand } from './voiceCommands'
import { uid } from '@/utils/ids'

export function startConsultation(patientId: string): string {
  const db = getDB()
  const existing = db.consultations.find((c) => c.patientId === patientId && c.status !== 'completed')
  if (existing) return existing.id
  const id = `CON-${patientId.slice(4)}-${Date.now().toString(36).slice(-5).toUpperCase()}`
  const c: Consultation = {
    id,
    patientId,
    date: new Date().toISOString(),
    type: 'OPD',
    status: 'in-progress',
    chiefComplaint: '',
    diagnosis: [],
    summary: '',
    transcript: [],
    origin: 'cura',
  }
  actions.upsertConsultation(c)
  return id
}

/**
 * Add a final line to the transcript. On the way in, Cura:
 *  - recognises voice commands ("Cura, report kholo"),
 *  - marks small talk so it stays out of the note,
 *  - applies a self-correction to an earlier line ("nahi nahi, 4 din").
 */
export function appendTranscript(consultationId: string, seg: Omit<TranscriptSegment, 'id' | 'at'>) {
  const c = getDB().consultations.find((x) => x.id === consultationId)
  if (!c) return undefined
  const transcript = c.transcript ?? []
  const command = parseVoiceCommand(seg.text)
  const next: TranscriptSegment = {
    ...seg,
    id: uid('seg'),
    at: new Date().toISOString(),
    ...(command ? { kind: 'command' as const, command: command.name } : { kind: 'speech' as const, offTopic: isOffTopic(seg.text, transcript[transcript.length - 1]) }),
  }
  const fix = command ? undefined : detectCorrection(transcript, next)
  const updated = fix
    ? transcript.map((s) => (s.id === fix.segId ? { ...s, text: fix.text, originalText: fix.originalText, corrections: [...(s.corrections ?? []), fix.correction], offTopic: false } : s))
    : transcript
  actions.patchConsultation(consultationId, {
    transcript: [...updated, { ...next, offTopic: fix ? false : next.offTopic }],
    inputMode: seg.demo ? 'demo' : c.inputMode === 'demo' ? 'demo' : 'microphone',
  })
  return { segment: next, command, correction: fix }
}

export function undoTranscriptCorrection(consultationId: string, segId: string, correctionAt: string) {
  const c = getDB().consultations.find((x) => x.id === consultationId)
  const seg = c?.transcript?.find((s) => s.id === segId)
  const corr = seg?.corrections?.find((x) => x.at === correctionAt)
  if (!c || !seg || !corr) return
  updateTranscriptSegment(consultationId, segId, undoCorrection(seg, corr))
}

export function updateTranscriptSegment(consultationId: string, segId: string, patch: Partial<TranscriptSegment>) {
  const c = getDB().consultations.find((x) => x.id === consultationId)
  if (!c) return
  actions.patchConsultation(consultationId, {
    transcript: (c.transcript ?? []).map((s) => (s.id === segId ? { ...s, ...patch } : s)),
  })
}

export function removeTranscriptSegment(consultationId: string, segId: string) {
  const c = getDB().consultations.find((x) => x.id === consultationId)
  if (!c) return
  actions.patchConsultation(consultationId, { transcript: (c.transcript ?? []).filter((s) => s.id !== segId) })
}

/** End capture and generate the structured note. */
export async function generateNotes(consultationId: string, opts: { gemini?: boolean } = {}) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  if (!c || !patient) throw new Error('Consultation not found')
  const generated = generateClinicalNote(patient, c.transcript ?? [], db, c.date, c.id)
  const { extraction } = generated
  let note = generated.note
  if (opts.gemini) {
    try {
      note = await draftNoteWithGemini(patient, c.transcript ?? [], getDB(), c.id, note)
    } catch (err) {
      note = { ...note, fallbackReason: err instanceof Error ? err.message : 'Gemini request failed' }
    }
  }
  const complaint = note.sections.find((s) => s.key === 'chiefComplaint')?.content.replace(/\.$/, '') ?? ''
  actions.patchConsultation(consultationId, { note, status: 'notes-review', chiefComplaint: complaint })
  const v = vitalsFromExtraction(extraction, patient.id, c.id, c.date)
  if (v) actions.upsertVitals(v)
  return note
}

/** Notes confirmed by the doctor → build (or rebuild) the prescription draft. */
export function createPrescriptionDraft(consultationId: string): Prescription {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  if (!c?.note || !patient) throw new Error('Clinical note not found')
  const existing = c.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId && p.status === 'draft') : undefined
  const rx = buildPrescriptionDraft(patient, c.id, c.note, existing?.id)
  const reports = db.labReports.filter((r) => r.consultationId === c.id)
  rx.findings = keyFindings(extract(c.transcript ?? []), reports)
  rx.evidence = c.note.sections.find((s) => s.key === 'assessment')?.evidence
  actions.upsertPrescription(rx)
  const assessment = c.note.sections.find((s) => s.key === 'assessment')?.content.trim()
  const hpi = c.note.sections.find((s) => s.key === 'hpi')?.content.trim()
  actions.patchConsultation(consultationId, {
    status: 'rx-review',
    prescriptionId: rx.id,
    diagnosis: assessment ? assessment.split(/;\s*|\n/).filter(Boolean) : [],
    summary: hpi ?? '',
  })
  return rx
}
