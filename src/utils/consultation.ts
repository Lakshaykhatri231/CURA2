import type { Consultation, ConsultationStatus } from '@/types'

export const STATUS_LABEL: Record<ConsultationStatus, string> = {
  'in-progress': 'Consultation in progress',
  'notes-review': 'Clinical notes awaiting review',
  'rx-review': 'Prescription draft awaiting approval',
  completed: 'Completed',
}

/** A clinical note can be opened: Cura's own, or the record of a finished past visit. */
export function hasNotes(c: Pick<Consultation, 'note' | 'status'>) {
  return !!c.note || c.status === 'completed'
}

export function consultationHref(c: Pick<Consultation, 'id' | 'status' | 'prescriptionId'>) {
  if (c.status === 'rx-review') return `/app/consultations/${c.id}/prescription`
  if (c.status === 'completed' && c.prescriptionId) return `/app/prescriptions/${c.prescriptionId}`
  return `/app/consultations/${c.id}`
}
