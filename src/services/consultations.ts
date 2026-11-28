/**
 * Consultation workflow: the business rules that move a consultation from
 * live capture → notes → prescription draft → approved record.
 */
import type { Consultation, Prescription, TranscriptSegment } from '@/types'
import { actions, getDB } from './store'
import { buildPrescriptionDraft, generateClinicalNote, vitalsFromExtraction } from './clinicalEngine'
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

export function appendTranscript(consultationId: string, seg: Omit<TranscriptSegment, 'id' | 'at'>) {
  const c = getDB().consultations.find((x) => x.id === consultationId)
  if (!c) return
  const next: TranscriptSegment = { ...seg, id: uid('seg'), at: new Date().toISOString() }
  actions.patchConsultation(consultationId, {
    transcript: [...(c.transcript ?? []), next],
    inputMode: seg.demo ? 'demo' : c.inputMode === 'demo' ? 'demo' : 'microphone',
  })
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
export function generateNotes(consultationId: string) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  if (!c || !patient) throw new Error('Consultation not found')
  const { note, extraction } = generateClinicalNote(patient, c.transcript ?? [], db, c.date)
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
