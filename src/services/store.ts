/**
 * Local-first record store.
 * The prototype has no backend: records live in localStorage so that the whole
 * journey survives a refresh. Every read/write is scoped by patientId.
 */
import { useSyncExternalStore } from 'react'
import type { CallEvent, Consultation, CuraDB, LabReport, Patient, PendingCall, Prescription, QueueEntry, SyncRecord, TimelineEvent, VitalsRecord } from '@/types'
import { createSeedDB, createTodayQueue, DB_VERSION } from '@/data/seed'
import { isAbnormal } from '@/utils/labs'
import { AUTO_CALL } from './queueConfig'

const KEY = 'cura.db'
const listeners = new Set<() => void>()
let cache: CuraDB | null = null

function load(): CuraDB {
  if (cache) return cache
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (raw) {
      const parsed = JSON.parse(raw) as CuraDB
      if (parsed.version === DB_VERSION) {
        cache = freshenQueue(scrubLabels(parsed))
        // A countdown left over from when automatic calling was on
        if (!AUTO_CALL && cache.pendingCall) cache = { ...cache, pendingCall: undefined }
        return cache
      }
    }
  } catch {
    /* corrupted storage — fall through to a fresh seed */
  }
  cache = createSeedDB()
  persist(cache)
  seedSyncHistoryLater()
  return cache
}

/** Fill in the sync history of the seed records (async: it encrypts and hashes each bundle). */
function seedSyncHistoryLater() {
  setTimeout(() => void import('./healthSync').then((m) => m.seedSyncHistory()), 0)
}

/** Records saved before the "demo"/"sample" wording was dropped: rename it in place. */
const OLD_REGISTRATION = /^Reg\. No\. (DEMO|SAMPLE)-00000.*$/
function scrubLabels(db: CuraDB): CuraDB {
  const labs = /Demo Diagnostics|\(demo\)/.test(JSON.stringify(db.labReports))
  const rxs = db.prescriptions.some((p) => OLD_REGISTRATION.test(p.doctor?.registration ?? ''))
  if (!labs && !rxs) return db
  return {
    ...db,
    labReports: labs
      ? db.labReports.map((r) => ({ ...r, lab: r.lab?.replace('Demo Diagnostics', 'City Diagnostics'), deliveredBy: r.deliveredBy?.replace(' (demo)', '') }))
      : db.labReports,
    prescriptions: rxs
      ? db.prescriptions.map((p) => (OLD_REGISTRATION.test(p.doctor?.registration ?? '') ? { ...p, doctor: { ...p.doctor, registration: 'Reg. No. 48213' } } : p))
      : db.prescriptions,
  }
}

const sameDay = (a: string, b: Date) => new Date(a).toDateString() === b.toDateString()

/** The OPD queue is a "today" list: start a fresh one on a new day. */
function freshenQueue(db: CuraDB): CuraDB {
  const now = new Date()
  if (db.queue?.length && sameDay(db.queue[0]!.arrivedAt, now)) return db
  return { ...db, queue: createTodayQueue(now), pendingCall: undefined, syncLog: db.syncLog ?? [] }
}

const saveListeners = new Set<(at: number) => void>()
/** Notified after every write to the record store (drives the "Saved" indicator). */
export function onSave(cb: (at: number) => void) {
  saveListeners.add(cb)
  return () => {
    saveListeners.delete(cb)
  }
}

function persist(db: CuraDB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
  } catch {
    /* storage full or unavailable — the session still works in memory */
  }
}

function commit(mutator: (db: CuraDB) => CuraDB) {
  cache = mutator(load())
  persist(cache)
  listeners.forEach((l) => l())
  const at = Date.now()
  saveListeners.forEach((l) => l(at))
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null
      cb()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function useDB(): CuraDB {
  return useSyncExternalStore(subscribe, load, load)
}

export const getDB = load
/** Listen for any write to the record store (also from other tabs). */
export const subscribeDB = subscribe

/* ---------- selectors (pure) ---------- */

const byDateDesc = <T extends { date: string }>(a: T, b: T) => b.date.localeCompare(a.date)

export function patientRecords(db: CuraDB, patientId: string) {
  return {
    consultations: db.consultations.filter((c) => c.patientId === patientId).sort(byDateDesc),
    prescriptions: db.prescriptions.filter((p) => p.patientId === patientId).sort(byDateDesc),
    labReports: db.labReports.filter((l) => l.patientId === patientId).sort(byDateDesc),
    vitals: db.vitals.filter((v) => v.patientId === patientId).sort(byDateDesc),
  }
}

export function lastVisit(db: CuraDB, patientId: string): string | undefined {
  return db.consultations
    .filter((c) => c.patientId === patientId && c.status === 'completed')
    .sort(byDateDesc)[0]?.date
}

export function activeMedications(db: CuraDB, patientId: string) {
  const latest = db.prescriptions.filter((p) => p.patientId === patientId && p.status === 'approved').sort(byDateDesc)[0]
  return latest ? { prescription: latest, medications: latest.medications } : undefined
}

export function timeline(db: CuraDB, patientId: string): TimelineEvent[] {
  const r = patientRecords(db, patientId)
  const events: TimelineEvent[] = []
  for (const c of r.consultations) {
    if (c.status !== 'completed') continue
    events.push({
      id: `t-${c.id}`,
      date: c.date,
      kind: 'consultation',
      title: c.chiefComplaint,
      detail: c.diagnosis.join(' · ') || 'Diagnosis not recorded',
      refId: c.id,
      origin: c.origin,
    })
  }
  for (const p of r.prescriptions) {
    if (p.status !== 'approved') continue
    events.push({
      id: `t-${p.id}`,
      date: p.approvedAt ?? p.date,
      kind: 'prescription',
      title: `Prescription ${p.id}`,
      detail: p.medications.map((m) => `${m.name} ${m.dosage}`.trim()).join(', ') || 'No medications',
      refId: p.id,
      origin: p.consultationId ? db.consultations.find((c) => c.id === p.consultationId)?.origin : undefined,
    })
  }
  for (const l of r.labReports) {
    const abnormal = l.tests.filter(isAbnormal)
    events.push({
      id: `t-${l.id}`,
      date: l.date,
      kind: 'lab',
      title: l.deliveredBy ? `${l.title} · from ${l.deliveredBy}` : l.title,
      detail: abnormal.length ? `${abnormal.length} outside range: ${abnormal.map((a) => a.name).join(', ')}` : 'All values within range',
      refId: l.id,
    })
  }
  return events.sort(byDateDesc)
}

/* ---------- mutations ---------- */

export const actions = {
  addPatient(p: Patient) {
    commit((db) => ({ ...db, patients: [p, ...db.patients] }))
  },
  upsertConsultation(c: Consultation) {
    commit((db) => {
      const exists = db.consultations.some((x) => x.id === c.id)
      return { ...db, consultations: exists ? db.consultations.map((x) => (x.id === c.id ? c : x)) : [c, ...db.consultations] }
    })
  },
  patchConsultation(id: string, patch: Partial<Consultation>) {
    commit((db) => ({ ...db, consultations: db.consultations.map((c) => (c.id === id ? { ...c, ...patch } : c)) }))
  },
  discardConsultation(id: string) {
    commit((db) => ({
      ...db,
      consultations: db.consultations.filter((c) => c.id !== id),
      prescriptions: db.prescriptions.filter((p) => !(p.consultationId === id && p.status === 'draft')),
      vitals: db.vitals.filter((v) => v.consultationId !== id),
    }))
  },
  upsertPrescription(p: Prescription) {
    commit((db) => {
      const exists = db.prescriptions.some((x) => x.id === p.id)
      return { ...db, prescriptions: exists ? db.prescriptions.map((x) => (x.id === p.id ? p : x)) : [p, ...db.prescriptions] }
    })
  },
  upsertVitals(v: VitalsRecord) {
    commit((db) => {
      const exists = db.vitals.some((x) => x.id === v.id)
      return { ...db, vitals: exists ? db.vitals.map((x) => (x.id === v.id ? v : x)) : [v, ...db.vitals] }
    })
  },
  /** Approve a draft: the only path by which a prescription becomes final. */
  approvePrescription(rxId: string, finalRx: Prescription) {
    const now = new Date().toISOString()
    commit((db) => ({
      ...db,
      prescriptions: db.prescriptions.map((p) => (p.id === rxId ? { ...finalRx, status: 'approved', approvedAt: now } : p)),
      consultations: db.consultations.map((c) =>
        c.id === finalRx.consultationId
          ? {
              ...c,
              status: 'completed',
              completedAt: now,
              diagnosis: finalRx.diagnosis ? finalRx.diagnosis.split(/;\s*/).filter(Boolean) : c.diagnosis,
              followUp: finalRx.followUp || c.followUp,
            }
          : c,
      ),
    }))
  },
  addLabReport(r: LabReport) {
    commit((db) => ({ ...db, labReports: [r, ...db.labReports.filter((x) => x.id !== r.id)] }))
  },
  markReportSeen(id: string) {
    commit((db) => ({ ...db, labReports: db.labReports.map((r) => (r.id === id ? { ...r, seen: true } : r)) }))
  },
  setQueue(queue: QueueEntry[]) {
    commit((db) => ({ ...db, queue }))
  },
  patchQueueEntry(token: number, patch: Partial<QueueEntry>) {
    commit((db) => ({ ...db, queue: db.queue.map((q) => (q.token === token ? { ...q, ...patch } : q)) }))
  },
  setPendingCall(pendingCall: PendingCall | undefined) {
    commit((db) => ({ ...db, pendingCall }))
  },
  setQueueFlags(flags: Pick<CuraDB, 'queuePaused' | 'queueDemoSpeed'>, pendingCall?: PendingCall | null) {
    commit((db) => ({ ...db, ...flags, ...(pendingCall !== undefined ? { pendingCall: pendingCall ?? undefined } : {}) }))
  },
  recordCall(call: CallEvent, queue: QueueEntry[]) {
    commit((db) => ({ ...db, lastCall: call, pendingCall: undefined, queue }))
  },
  appendSync(r: SyncRecord) {
    commit((db) => ({ ...db, syncLog: [r, ...db.syncLog.filter((x) => x.id !== r.id)] }))
  },
  resetDemo() {
    cache = createSeedDB()
    persist(cache)
    listeners.forEach((l) => l())
    seedSyncHistoryLater()
  },
}

export type { LabReport }
