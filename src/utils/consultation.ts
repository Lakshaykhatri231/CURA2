import type { Consultation, ConsultationStatus } from '@/types'

export const STATUS_LABEL: Record<ConsultationStatus, string> = {
  'in-progress': 'Consultation in progress',
  'notes-review': 'Clinical notes awaiting review',
  'rx-review': 'Prescription draft awaiting approval',
  completed: 'Completed',
}

export function consultationHref(c: Pick<Consultation, 'id' | 'status' | 'prescriptionId'>) {
  if (c.status === 'rx-review') return `/app/consultations/${c.id}/prescription`
  if (c.status === 'completed' && c.prescriptionId) return `/app/prescriptions/${c.prescriptionId}`
  return `/app/consultations/${c.id}`
}
