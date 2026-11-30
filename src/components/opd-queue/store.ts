// Queue state for the OPD queue kit, read from Cura's record store (src/services/store.ts).
// The kit shipped a zustand store with seeded data; here the same state shape and actions are
// derived from the app's own queue, so the display board, nurse station and consultations stay in sync.
import { useSyncExternalStore } from 'react';
import type { CuraDB, QueueEntry as DBQueueEntry } from '@/types';
import { actions, getDB, subscribeDB } from '@/services/store';
import { addWalkIn, CALL_DELAY_SECONDS, callNext, completeRoom, pauseQueue, resumeQueue, roomEntry, setDemoSpeed, skipEntry } from '@/services/queue';
import { OPD_ROOM } from '@/data/seed';
import type { Announcement, QueueEntry, QueuePatient, QueueState } from './types';

export interface QueueStore {
  queue: QueueState;
  patients: QueuePatient[];
  /** the hall announcement currently on screen */
  announcement: Announcement | null;
  /** play the chime + spoken call */
  speaker: boolean;

  load: (data: { queue?: QueueState; patients?: QueuePatient[] }) => void;
  setAnnouncement: (a: Announcement | null) => void;
  setSpeaker: (on: boolean) => void;

  /** completes whoever is in the room and moves the next waiting token in */
  queueCallNext: () => QueueEntry | null;
  /** completes the patient in the room and starts the auto-call countdown */
  queueCompleteActive: () => void;
  queueSkip: (token: number) => void;
  queuePause: () => void;
  queueResume: () => void;
  queueDemoSpeed: (on: boolean) => void;
  /** attach your own consultation id to a token */
  queueSetConsultation: (token: number, consultationId: string) => void;
  /** add a patient to the end of the line */
  queueAdd: (patient: QueuePatient) => number;
  reset: () => void;
}

/* ---------- the app's records → the kit's shape ---------- */

const SEX = { Male: 'M', Female: 'F', Other: 'O' } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function toPatients(db: CuraDB): QueuePatient[] {
  return db.patients.map((p) => {
    const visit = db.consultations.filter((c) => c.patientId === p.id && c.status === 'completed').sort((a, b) => b.date.localeCompare(a.date))[0];
    const v = db.vitals.filter((x) => x.patientId === p.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    const vitals = v && [v.systolic && v.diastolic && `BP ${v.systolic}/${v.diastolic}`, v.pulse && `HR ${v.pulse}`, v.spo2 && `SpO₂ ${v.spo2}%`].filter(Boolean).join(' · ');
    return {
      id: p.id,
      name: p.name,
      age: p.age,
      sex: SEX[p.gender] ?? 'O',
      city: p.city,
      allergies: p.allergies.map((a) => ({ substance: a, reaction: '' })),
      conditions: p.conditions,
      lastVisit: visit ? day(visit.date) : undefined,
      lastVitals: vitals || undefined,
    };
  });
}

function toEntry(db: CuraDB, e: DBQueueEntry, room: DBQueueEntry | undefined): QueueEntry {
  const inRoom = e.token === room?.token;
  const finished = e.completedAt ?? db.consultations.find((c) => c.id === e.consultationId)?.completedAt;
  return {
    token: e.token,
    patientId: e.patientId,
    arrivedAt: e.arrivedAt,
    calledAt: e.calledAt,
    completedAt: e.status === 'done' ? finished ?? e.calledAt : undefined,
    consultationId: e.consultationId,
    status: e.status === 'waiting' ? 'waiting' : inRoom ? 'consulting' : e.status === 'done' ? 'completed' : 'skipped',
    walkingIn: inRoom && e.status === 'called',
    // called earlier but never came in
    note: !inRoom && e.status === 'called' ? 'Called' : undefined,
  };
}

function toQueue(db: CuraDB): QueueState {
  const room = roomEntry(db);
  const p = db.pendingCall;
  const running = p && p.pausedRemaining === undefined;
  return {
    room: OPD_ROOM,
    paused: !!db.queuePaused,
    delaySec: CALL_DELAY_SECONDS,
    demoSpeed: !!db.queueDemoSpeed,
    countdownEndsAt: running ? new Date(p.dueAt).getTime() : null,
    countdownRemainingMs: p?.pausedRemaining ?? null,
    entries: db.queue.map((e) => toEntry(db, e, room)),
  };
}

/* ---------- a tiny external store: the record store + what only this screen holds ---------- */

const SPEAKER_KEY = 'cura.queue.speaker';
let local = {
  announcement: null as Announcement | null,
  speaker: typeof localStorage === 'undefined' || localStorage.getItem(SPEAKER_KEY) !== 'off',
};
const localListeners = new Set<() => void>();
const setLocal = (patch: Partial<typeof local>) => {
  local = { ...local, ...patch };
  localListeners.forEach((l) => l());
};

const ops = {
  load: () => { /* data comes from the record store */ },
  setAnnouncement: (announcement: Announcement | null) => setLocal({ announcement }),
  setSpeaker: (speaker: boolean) => {
    try { localStorage.setItem(SPEAKER_KEY, speaker ? 'on' : 'off'); } catch { /* storage unavailable */ }
    setLocal({ speaker });
  },
  queueCallNext: (): QueueEntry | null => {
    const call = callNext();
    if (!call) return null;
    const db = getDB();
    const e = db.queue.find((q) => q.token === call.token);
    return e ? toEntry(db, e, e) : null;
  },
  queueCompleteActive: () => completeRoom(),
  queueSkip: (token: number) => skipEntry(token),
  queuePause: () => pauseQueue(),
  queueResume: () => resumeQueue(),
  queueDemoSpeed: (on: boolean) => setDemoSpeed(on),
  queueSetConsultation: (token: number, consultationId: string) => actions.patchQueueEntry(token, { consultationId }),
  queueAdd: (patient: QueuePatient) => addWalkIn(patient.id) ?? getDB().queue.find((q) => q.patientId === patient.id)?.token ?? 0,
  reset: () => actions.resetDemo(),
};

let snap: QueueStore | null = null;
let snapDb: CuraDB | null = null;
let snapLocal = local;

function getState(): QueueStore {
  const db = getDB();
  if (snap && snapDb === db && snapLocal === local) return snap;
  snapDb = db;
  snapLocal = local;
  snap = { queue: toQueue(db), patients: toPatients(db), announcement: local.announcement, speaker: local.speaker, ...ops };
  return snap;
}

function subscribe(cb: () => void) {
  const off = subscribeDB(cb);
  localListeners.add(cb);
  return () => { off(); localListeners.delete(cb); };
}

export function useQueueStore(): QueueStore;
export function useQueueStore<T>(select: (s: QueueStore) => T): T;
export function useQueueStore<T>(select?: (s: QueueStore) => T) {
  const s = useSyncExternalStore(subscribe, getState, getState);
  return select ? select(s) : s;
}
useQueueStore.getState = getState;

