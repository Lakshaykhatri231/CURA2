/**
 * Simulated national health-record sync (ABDM-style).
 *
 * SIMULATION ONLY. Cura is not connected to ABDM, NHA or any government
 * system. This builds the FHIR-style bundle that *would* be shared, encrypts
 * and hashes it locally (real WebCrypto), and records a local acknowledgement
 * so the demo can show where every record ends up.
 */
import type { CuraDB, SyncKind, SyncRecord } from '@/types'
import { actions, getDB } from './store'
import { DEMO_DOCTOR } from '@/data/seed'

export const SYNC_STEPS = [
  'Validating the record bundle',
  'Encrypting locally (AES-256-GCM)',
  'Computing integrity hash (SHA-256)',
  'Linking the demo ABHA number',
  'Sending to the health information exchange (simulated)',
  'Acknowledgement received',
] as const

export const SIMULATION_NOTICE =
  'Simulation. Cura is not connected to ABDM or any government system. This shows what would be shared, in an ABDM-compatible FHIR format.'

interface Job {
  promise: Promise<SyncRecord | undefined>
  listeners: Set<(i: number) => void>
  step: number
}
const inflight = new Map<string, Job>()

const rand = (n: number) =>
  Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('')

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Build the FHIR-R4-style document bundle for a record. */
export function buildBundle(db: CuraDB, kind: SyncKind, refId: string) {
  if (kind === 'lab') {
    const r = db.labReports.find((x) => x.id === refId)
    if (!r) return undefined
    const p = db.patients.find((x) => x.id === r.patientId)!
    return {
      patientId: p.id,
      bundle: {
        resourceType: 'Bundle',
        type: 'document',
        timestamp: new Date().toISOString(),
        meta: { profile: ['DiagnosticReportRecord (ABDM-style, simulated)'] },
        entry: [
          patientResource(p),
          {
            resource: {
              resourceType: 'DiagnosticReport',
              id: r.id,
              status: 'final',
              code: { text: r.title },
              subject: { reference: `Patient/${p.id}` },
              issued: r.date,
              performer: [{ display: r.lab }],
              ...(r.demo ? { note: [{ text: 'Sample result (demo)' }] } : {}),
            },
          },
          ...r.tests.map((t, i) => ({
            resource: {
              resourceType: 'Observation',
              id: `${r.id}-obs${i + 1}`,
              status: 'final',
              code: { text: t.name },
              subject: { reference: `Patient/${p.id}` },
              ...(t.qualitative ? { valueString: t.qualitative } : { valueQuantity: { value: t.value, unit: t.unit } }),
              ...(t.low !== undefined || t.high !== undefined ? { referenceRange: [{ low: t.low, high: t.high }] } : {}),
            },
          })),
        ],
      },
    }
  }

  const c = db.consultations.find((x) => x.id === refId)
  if (!c) return undefined
  const p = db.patients.find((x) => x.id === c.patientId)!
  const rx = c.prescriptionId ? db.prescriptions.find((x) => x.id === c.prescriptionId) : undefined
  const vitals = db.vitals.find((v) => v.consultationId === c.id)
  return {
    patientId: p.id,
    bundle: {
      resourceType: 'Bundle',
      type: 'document',
      timestamp: new Date().toISOString(),
      meta: { profile: ['OPConsultRecord (ABDM-style, simulated)'] },
      entry: [
        {
          resource: {
            resourceType: 'Composition',
            id: `COMP-${c.id}`,
            status: 'final',
            title: 'OP Consultation Record',
            date: c.completedAt ?? c.date,
            subject: { reference: `Patient/${p.id}` },
            author: [{ display: DEMO_DOCTOR.name }],
            section: (c.note?.sections ?? []).filter((s) => s.content.trim()).map((s) => ({ title: s.title, text: s.content })),
          },
        },
        patientResource(p),
        { resource: { resourceType: 'Practitioner', name: [{ text: DEMO_DOCTOR.name }], identifier: [{ value: DEMO_DOCTOR.registration }] } },
        { resource: { resourceType: 'Encounter', id: c.id, status: 'finished', class: { code: 'AMB', display: 'OPD' }, period: { start: c.date, end: c.completedAt } } },
        ...(c.diagnosis.length ? c.diagnosis.map((d) => ({ resource: { resourceType: 'Condition', code: { text: d }, subject: { reference: `Patient/${p.id}` } } })) : []),
        ...(rx?.medications ?? []).map((m) => ({
          resource: {
            resourceType: 'MedicationRequest',
            id: m.id,
            status: 'active',
            intent: 'order',
            medicationCodeableConcept: { text: `${m.name} ${m.dosage}`.trim() },
            dosageInstruction: [{ text: [m.frequency, m.duration, m.instructions].filter(Boolean).join(' · ') }],
            subject: { reference: `Patient/${p.id}` },
          },
        })),
        ...(vitals
          ? [
              {
                resource: {
                  resourceType: 'Observation',
                  id: vitals.id,
                  code: { text: 'Vital signs' },
                  component: [
                    vitals.systolic && { code: { text: 'Systolic BP' }, valueQuantity: { value: vitals.systolic, unit: 'mmHg' } },
                    vitals.diastolic && { code: { text: 'Diastolic BP' }, valueQuantity: { value: vitals.diastolic, unit: 'mmHg' } },
                    vitals.pulse && { code: { text: 'Pulse' }, valueQuantity: { value: vitals.pulse, unit: '/min' } },
                    vitals.tempF && { code: { text: 'Temperature' }, valueQuantity: { value: vitals.tempF, unit: '°F' } },
                  ].filter(Boolean),
                },
              },
            ]
          : []),
      ],
    },
  }
}

function patientResource(p: CuraDB['patients'][number]) {
  return {
    resource: {
      resourceType: 'Patient',
      id: p.id,
      identifier: [{ system: 'demo-abha (fictional, simulated)', value: p.abha ?? 'not linked' }],
      name: [{ text: p.name }],
      gender: p.gender.toLowerCase(),
    },
  }
}

async function encryptAndHash(json: string) {
  const bytes = new TextEncoder().encode(json)
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined
  if (!subtle) {
    // Non-secure origin (plain http on a LAN IP): fall back to a simple checksum
    let h = 2166136261
    for (const b of bytes) h = Math.imul(h ^ b, 16777619)
    return { sha256: `fnv1a-${(h >>> 0).toString(16)} (WebCrypto unavailable on this origin)`, bytes: bytes.length }
  }
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)
  const digest = await subtle.digest('SHA-256', bytes)
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { sha256: hex, bytes: cipher.byteLength }
}

/**
 * Run the simulated sync. `onStep(i)` reports progress for the UI;
 * `stepMs` paces it so the demo can show each stage.
 */
export function syncToNationalRecord(kind: SyncKind, refId: string, onStep?: (i: number) => void, stepMs = 0) {
  const key = `${kind}:${refId}`
  const existing = getDB().syncLog.find((r) => r.kind === kind && r.refId === refId)
  if (existing) {
    onStep?.(SYNC_STEPS.length)
    return Promise.resolve(existing)
  }
  const running = inflight.get(key)
  if (running) {
    // A second viewer joined mid-sync: it sees the same steps from here on
    if (onStep) {
      running.listeners.add(onStep)
      onStep(running.step)
    }
    return running.promise
  }
  const job: Job = { promise: Promise.resolve(undefined), listeners: new Set(onStep ? [onStep] : []), step: 0 }
  const emit = (i: number) => {
    job.step = i
    job.listeners.forEach((l) => l(i))
  }
  job.promise = (async () => {
    const built = buildBundle(getDB(), kind, refId)
    if (!built) return undefined
    const step = async (i: number) => {
      emit(i)
      if (stepMs) await wait(stepMs)
    }
    await step(0)
    const json = JSON.stringify(built.bundle)
    await step(1)
    const { sha256, bytes } = await encryptAndHash(json)
    await step(2)
    await step(3)
    await step(4)
    const record: SyncRecord = {
      id: `SYNC-${rand(8)}`,
      kind,
      refId,
      patientId: built.patientId,
      bundleId: `BNDL-${rand(10)}`,
      ackId: `ACK-${rand(4)}-${rand(6)}`,
      sha256,
      bytes,
      status: 'synced',
      at: new Date().toISOString(),
      payload: built.bundle,
    }
    actions.appendSync(record)
    emit(SYNC_STEPS.length)
    return record
  })().finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job.promise
}
