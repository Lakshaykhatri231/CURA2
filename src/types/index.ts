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
  /** Fictional demo health ID shown for the simulated ABDM-style sync */
  abha?: string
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
  /** For tests reported as a result rather than a number (e.g. Dengue NS1) */
  qualitative?: 'Negative' | 'Positive'
}

export interface LabReport {
  id: string
  patientId: string
  date: string
  title: string
  lab: string
  tests: LabTest[]
  /** Set when a nurse hands the report to the doctor during a consultation */
  deliveredBy?: string
  deliveredAt?: string
  consultationId?: string
  seen?: boolean
  /** true when the values are the bundled sample result (demo) */
  demo?: boolean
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
  /** Key results and vitals from this consultation, shown highlighted */
  findings?: string
  /** Evidence behind the diagnosis, carried over from the clinical note */
  evidence?: Evidence[]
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

export type EvidenceKind = 'transcript' | 'lab' | 'prescription' | 'consultation' | 'vitals' | 'profile'

/** One citation: a claim in the note and the exact place it came from */
export interface Evidence {
  claim: string
  kind: EvidenceKind
  /** Transcript segment id, or record id (RX-…, LAB-…, CON-…, VIT-…) */
  ref: string
  /** The words in the transcript, or the value in the record */
  quote: string
  /** 1-based transcript line number (T1, T2…) */
  segIndex?: number
  /** e.g. "low", "negative" — used to colour the chip */
  tone?: 'danger' | 'good'
  /** Extra context, e.g. that the line was auto-corrected */
  note?: string
}

export interface NoteSection {
  key: NoteSectionKey
  title: string
  content: string
  provenance: NoteProvenance
  hint?: string
  sources?: string[]
  evidence?: Evidence[]
}

export interface ClinicalNote {
  generatedAt: string
  /** Who drafted it: the local rule-based engine, or Gemini (checked against the transcript) */
  engine: 'local-demo' | 'gemini'
  /** Gemini model version, when engine is 'gemini' */
  model?: string
  /** Why Gemini was not used, when it was configured but failed */
  fallbackReason?: string
  sections: NoteSection[]
  /** Lines left out of the note */
  excluded?: { offTopic: number; commands: number }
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
  /** A voice command to Cura ("Cura, report kholo"); never part of the note */
  kind?: 'speech' | 'command'
  command?: VoiceCommandName
  /** Small talk, left out of the note unless the doctor includes it */
  offTopic?: boolean
  includeOverride?: boolean
  /** Text before Cura applied a later correction */
  originalText?: string
  corrections?: TranscriptCorrection[]
}

export type VoiceCommandName = 'open-report' | 'close-report'

export interface TranscriptCorrection {
  field: string
  from: string
  to: string
  /** The later line that corrected this one */
  bySegId: string
  at: string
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
  /** Tests ordered at this visit */
  investigations?: string[]
  queueToken?: number
}

export type QueueStatus = 'waiting' | 'called' | 'in-consultation' | 'done' | 'skipped'

export interface QueueEntry {
  token: number
  patientId: string
  status: QueueStatus
  arrivedAt: string
  calledAt?: string
  completedAt?: string
  consultationId?: string
  visitReason: string
}

export interface CallEvent {
  id: string
  token: number
  patientId: string
  patientName: string
  room: string
  at: string
}

export interface PendingCall {
  dueAt: string
  afterConsultationId?: string
  /** Remaining ms when paused */
  pausedRemaining?: number
}

export type SyncKind = 'consultation' | 'lab'

export interface SyncRecord {
  id: string
  kind: SyncKind
  refId: string
  patientId: string
  bundleId: string
  ackId: string
  sha256: string
  bytes: number
  status: 'synced'
  at: string
  payload: unknown
}

export interface CuraDB {
  version: number
  seededAt: string
  patients: Patient[]
  consultations: Consultation[]
  prescriptions: Prescription[]
  labReports: LabReport[]
  vitals: VitalsRecord[]
  queue: QueueEntry[]
  pendingCall?: PendingCall
  lastCall?: CallEvent
  /** No one is called automatically while the queue is paused */
  queuePaused?: boolean
  /** Demo speed: 5 s between ending a consultation and the next call */
  queueDemoSpeed?: boolean
  syncLog: SyncRecord[]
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
