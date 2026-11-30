export type CallStatus = 'waiting' | 'consulting' | 'completed' | 'skipped';

export interface QueuePatient {
  id: string;
  name: string;
  age: number;
  sex: 'M' | 'F' | 'O';
  city?: string;
  allergies: { substance: string; reaction: string }[];
  conditions?: string[];
  /** Optional extra info for the details modal (pre-formatted strings). */
  lastVisit?: string;
  lastVitals?: string;
}

export interface QueueEntry {
  token: number;
  patientId: string;
  arrivedAt: string; // ISO
  status: CallStatus;
  calledAt?: string;
  completedAt?: string;
  consultationId?: string;
  /** called into the room but the consultation has not started yet */
  walkingIn?: boolean;
  /** label in the Completed list instead of Done/Skipped */
  note?: string;
}

export interface QueueState {
  entries: QueueEntry[];
  paused: boolean;
  /** seconds between ending a consultation and auto-calling the next token */
  delaySec: number;
  /** demo speed: 5 s delay instead of delaySec */
  demoSpeed: boolean;
  /** epoch ms when the next patient will be called automatically */
  countdownEndsAt: number | null;
  countdownRemainingMs: number | null;
  room: string;
}

export interface Announcement {
  token: number;
  name: string;
  room: string;
  at: number;
}
