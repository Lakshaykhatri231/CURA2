export type Gender = 'Male' | 'Female' | 'Other'

export interface Patient {
  id: string
  name: string
  age: number
  gender: Gender
  phone: string
  city: string
  bloodGroup: string
  conditions: string[]
  allergies: string[]
  /** Free-text clinical context worth knowing at a glance */
  notes?: string
  createdAt: string
}

export interface VitalsRecord {
  id: string
  patientId: string
  date: string
  systolic?: number
  diastolic?: number
  pulse?: number
  tempF?: number
  spo2?: number
  weightKg?: number
  fastingGlucose?: number
  recordedBy: string
  consultationId?: string
}

export interface LabTest {
  name: string
  value: number
  unit: string
  low?: number
  high?: number
}

export interface LabReport {
  id: string
  patientId: string
  date: string
  title: string
  lab: string
  tests: LabTest[]
}

export interface Medication {
  id: string
  name: string
  dosage: string
  frequency: string
  duration: string
  instructions: string
  /** Safety or completeness flags raised by Cura for the doctor to resolve */
  flags?: MedicationFlag[]
}

export interface MedicationFlag {
  level: 'missing' | 'uncertain' | 'alert'
  field?: keyof Pick<Medication, 'name' | 'dosage' | 'frequency' | 'duration' | 'instructions'>
  message: string
  /** Raised while drafting from the note (e.g. dose carried over); clears once the doctor edits that field */
  carried?: boolean
}

export interface Doctor {
  name: string
  qualification: string
  registration: string
  clinic: string
  address: string
  phone: string
}

export type PrescriptionStatus = 'draft' | 'approved'

export interface Prescription {
  id: string
  patientId: string
  consultationId?: string
  date: string
  status: PrescriptionStatus
  medications: Medication[]
  advice: string
  investigations?: string
  precautions: string
  followUp: string
  diagnosis: string
  approvedAt?: string
  doctor: Doctor
}

export type NoteSectionKey =
  | 'chiefComplaint'
  | 'hpi'
  | 'medicalHistory'
  | 'symptoms'
  | 'examination'
  | 'assessment'
  | 'plan'
  | 'followUp'

/** captured = heard in this consultation; records = pulled from the patient's file */
export type NoteProvenance = 'captured' | 'records' | 'missing' | 'uncertain' | 'edited'

export interface NoteSection {
  key: NoteSectionKey
  title: string
  content: string
  provenance: NoteProvenance
  hint?: string
  sources?: string[]
}

export interface ClinicalNote {
  generatedAt: string
  engine: 'local-demo'
  sections: NoteSection[]
}

export type Speaker = 'Doctor' | 'Patient'

export interface TranscriptSegment {
  id: string
  speaker: Speaker
  text: string
  at: string
  lang: SpeechLang
  /** true when the line came from the bundled sample consultation rather than a microphone */
  demo?: boolean
}

export type SpeechLang = 'en-IN' | 'hi-IN'

export type ConsultationStatus = 'in-progress' | 'notes-review' | 'rx-review' | 'completed'

export interface Consultation {
  id: string
  patientId: string
  date: string
  type: 'OPD' | 'Follow-up' | 'Review'
  status: ConsultationStatus
  chiefComplaint: string
  diagnosis: string[]
  summary: string
  followUp?: string
  prescriptionId?: string
  transcript?: TranscriptSegment[]
  note?: ClinicalNote
  /** record = part of the seeded historical file; cura = documented with Cura */
  origin: 'record' | 'cura'
  inputMode?: 'microphone' | 'demo'
  completedAt?: string
}

export interface CuraDB {
  version: number
  seededAt: string
  patients: Patient[]
  consultations: Consultation[]
  prescriptions: Prescription[]
  labReports: LabReport[]
  vitals: VitalsRecord[]
}

export interface TimelineEvent {
  id: string
  date: string
  kind: 'consultation' | 'prescription' | 'lab' | 'vitals'
  title: string
  detail: string
  refId: string
  origin?: 'record' | 'cura'
}
