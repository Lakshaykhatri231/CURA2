/**
 * Today's OPD queue: who is waiting, who is in, and calling the next token.
 */
import type { CallEvent, CuraDB, QueueEntry } from '@/types'
import { actions, getDB } from './store'
import { startConsultation } from './consultations'
import { broadcastCall } from './callSystem'
import { OPD_ROOM } from '@/data/seed'

/** Seconds between ending a consultation and calling the next patient. */
export const CALL_DELAY_SECONDS = 30

export function nextWaiting(db: CuraDB): QueueEntry | undefined {
  return [...db.queue].filter((q) => q.status === 'waiting').sort((a, b) => a.token - b.token)[0]
}

export function queueEntryFor(db: CuraDB, patientId: string) {
  return db.queue.find((q) => q.patientId === patientId && q.status !== 'done' && q.status !== 'skipped')
}

/** Consultation ended: the patient leaves, and the next one is called after a short delay. */
export function scheduleNextCall(consultationId: string) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const entry = c && queueEntryFor(db, c.patientId)
  if (entry) actions.patchQueueEntry(entry.token, { status: 'done', consultationId })
  if (!nextWaiting(getDB())) return
  actions.setPendingCall({ dueAt: new Date(Date.now() + CALL_DELAY_SECONDS * 1000).toISOString(), afterConsultationId: consultationId })
}

export function pauseNextCall() {
  const p = getDB().pendingCall
  if (!p || p.pausedRemaining !== undefined) return
  actions.setPendingCall({ ...p, pausedRemaining: Math.max(0, new Date(p.dueAt).getTime() - Date.now()) })
}

export function resumeNextCall() {
  const p = getDB().pendingCall
  if (!p || p.pausedRemaining === undefined) return
  actions.setPendingCall({ dueAt: new Date(Date.now() + p.pausedRemaining).toISOString(), afterConsultationId: p.afterConsultationId })
}

export function cancelNextCall() {
  actions.setPendingCall(undefined)
}

/** Call the next waiting token in. Returns the call, or undefined if nobody is waiting. */
export function callNext(): CallEvent | undefined {
  const db = getDB()
  const next = nextWaiting(db)
  if (!next) {
    actions.setPendingCall(undefined)
    return undefined
  }
  const patient = db.patients.find((p) => p.id === next.patientId)
  const now = new Date().toISOString()
  const call: CallEvent = {
    id: `call-${Date.now().toString(36)}`,
    token: next.token,
    patientId: next.patientId,
    patientName: patient?.name ?? 'Patient',
    room: OPD_ROOM,
    at: now,
  }
  // A previously called patient who has not come in yet stays "called" (late arrivals can still be seen)
  const queue = db.queue.map((q) => (q.token === next.token ? { ...q, status: 'called' as const, calledAt: now } : q))
  actions.recordCall(call, queue)
  broadcastCall(call)
  return call
}

/** The called patient walks in: open (or resume) their consultation. */
export function startFromQueue(entry: QueueEntry) {
  const id = startConsultation(entry.patientId)
  actions.patchQueueEntry(entry.token, { status: 'in-consultation', consultationId: id })
  actions.patchConsultation(id, { queueToken: entry.token })
  return id
}

export function skipEntry(token: number) {
  actions.patchQueueEntry(token, { status: 'skipped' })
}

export function addWalkIn(patientId: string, visitReason = 'Walk-in') {
  const db = getDB()
  if (queueEntryFor(db, patientId)) return
  const token = Math.max(20, ...db.queue.map((q) => q.token)) + 1
  actions.setQueue([...db.queue, { token, patientId, status: 'waiting', arrivedAt: new Date().toISOString(), visitReason }])
}
