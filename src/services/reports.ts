/**
 * Reports handed to the doctor during a consultation (nurse station or demo).
 */
import type { LabReport, LabTest } from '@/types'
import { actions, getDB } from './store'
import { SAMPLE_NURSE, SAMPLE_RESULTS } from '@/data/sampleReports'
import { syncToNationalRecord } from './healthSync'

const SHORT: Record<string, string> = {
  'Complete blood count (CBC)': 'CBC',
  'Dengue NS1 antigen': 'Dengue NS1',
  'Malaria parasite test': 'Malaria',
  'Kidney function test': 'KFT',
  'Thyroid profile': 'Thyroid profile',
}

export function reportTitle(tests: string[]) {
  return tests.map((t) => SHORT[t] ?? t).join(' + ')
}

export function deliverReport(opts: { consultationId: string; tests: string[]; results: LabTest[]; by: string; demo: boolean }) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === opts.consultationId)
  if (!c) throw new Error('Consultation not found')
  const report: LabReport = {
    id: `LAB-${c.patientId.slice(4)}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    patientId: c.patientId,
    date: new Date().toISOString(),
    title: reportTitle(opts.tests),
    lab: 'In-house OPD laboratory',
    tests: opts.results,
    deliveredBy: opts.by,
    deliveredAt: new Date().toISOString(),
    consultationId: c.id,
    seen: false,
    demo: opts.demo,
  }
  actions.addLabReport(report)
  void syncToNationalRecord('lab', report.id)
  return report
}

/** The sample result for the tests that are pending for this patient. */
export function sampleResultsFor(tests: string[]) {
  return tests.flatMap((t) => SAMPLE_RESULTS[t] ?? [])
}

/** Tests the patient was asked to get: ordered at the last visit and/or in this consultation. */
export function pendingTests(consultationId: string, orderedNow: string[] = []) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  if (!c) return []
  const last = db.consultations
    .filter((x) => x.patientId === c.patientId && x.status === 'completed')
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  const delivered = new Set(
    db.labReports
      .filter((r) => r.consultationId === consultationId)
      .flatMap((r) => r.title.split(' + ')),
  )
  return [...new Set([...(last?.investigations ?? []), ...orderedNow])].filter((t) => !delivered.has(SHORT[t] ?? t))
}

/** Demo-transcript path: the nurse brings the sample CBC + NS1. */
export function deliverDemoReport(consultationId: string) {
  const tests = ['Complete blood count (CBC)', 'Dengue NS1 antigen']
  return deliverReport({ consultationId, tests, results: sampleResultsFor(tests), by: SAMPLE_NURSE, demo: true })
}
