/**
 * Vector PDF export of an approved prescription (jsPDF, no rasterisation),
 * so the file stays sharp and small, and its text is selectable.
 */
import { jsPDF } from 'jspdf'
import type { Patient, Prescription } from '@/types'
import { formatDate, formatTime } from '@/utils/dates'
import { highlightClinical } from './highlight'
import { SLOGAN } from '@/data/brand'

const BRAND: [number, number, number] = [30, 74, 60]
const INK: [number, number, number] = [26, 29, 27]
const MUTED: [number, number, number] = [111, 117, 112]
const LINE: [number, number, number] = [214, 209, 196]
const RED: [number, number, number] = [168, 58, 37]
const GREEN: [number, number, number] = [47, 109, 88]

/** Standard PDF fonts are WinAnsi-encoded; replace glyphs they can't draw. */
const safe = (s: string) =>
  s
    .replace(/₂/g, '2')
    .replace(/→/g, '->')
    .replace(/−/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E -ÿ–—•]/g, '')

export function downloadPrescriptionPdf(rx: Prescription, patient: Patient) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 18
  let y = 20

  const text = (s: string, x: number, yy: number, opts: { size?: number; color?: [number, number, number]; bold?: boolean; align?: 'left' | 'right' | 'center'; maxWidth?: number } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal')
    doc.setFontSize(opts.size ?? 10)
    doc.setTextColor(...(opts.color ?? INK))
    const lines = opts.maxWidth ? doc.splitTextToSize(safe(s), opts.maxWidth) : safe(s)
    doc.text(lines, x, yy, { align: opts.align ?? 'left' })
    return Array.isArray(lines) ? lines.length : 1
  }
  /** Wrapped text with clinical keywords coloured (red = attention, green = reassuring, bold = key). */
  const rich = (s: string, x: number, yy: number, size: number, maxWidth: number, prefix?: string) => {
    doc.setFontSize(size)
    const words: { w: string; tone?: string; bold?: boolean }[] = []
    if (prefix) words.push({ w: prefix, bold: true })
    for (const r of highlightClinical(safe(s))) for (const part of r.text.split(/(\s+)/)) if (part) words.push({ w: part, tone: r.tone })
    const lh = size * 0.485
    let cx = x
    let line = 0
    for (const { w, tone, bold } of words) {
      const space = /^\s+$/.test(w)
      doc.setFont('helvetica', tone || bold ? 'bold' : 'normal')
      const width = doc.getTextWidth(w)
      if (space && cx === x) continue
      if (!space && cx > x && cx + width > x + maxWidth) {
        line++
        cx = x
      }
      doc.setTextColor(...(tone === 'danger' ? RED : tone === 'good' ? GREEN : INK))
      doc.text(w, cx, yy + line * lh)
      cx += width
    }
    return line + 1
  }
  const rule = (yy: number, color = LINE) => {
    doc.setDrawColor(...color)
    doc.setLineWidth(0.25)
    doc.line(M, yy, W - M, yy)
  }
  const ensure = (needed: number) => {
    if (y + needed > 275) {
      doc.addPage()
      y = 20
    }
  }

  // Header
  doc.setFillColor(...BRAND)
  doc.roundedRect(M, y - 6, 9, 9, 2, 2, 'F')
  text('C', M + 4.5, y + 0.6, { size: 11, bold: true, color: [246, 244, 238], align: 'center' })
  text('Cura', M + 12, y + 0.8, { size: 16, bold: true, color: BRAND })
  text(rx.doctor.clinic, W - M, y - 2, { size: 10, bold: true, align: 'right' })
  text(rx.doctor.address, W - M, y + 3, { size: 8, color: MUTED, align: 'right' })
  text(rx.doctor.phone, W - M, y + 7, { size: 8, color: MUTED, align: 'right' })
  y += 14
  text(rx.doctor.name, M, y, { size: 12, bold: true })
  text(`${rx.doctor.qualification}  ·  ${rx.doctor.registration}`, M, y + 5, { size: 8.5, color: MUTED })
  y += 10
  rule(y, BRAND)
  y += 8

  // Patient block
  const col = (W - 2 * M) / 4
  const fields: [string, string][] = [
    ['Patient', patient.name],
    ['Patient ID', patient.id],
    ['Age / Sex', `${patient.age} y / ${patient.gender}`],
    ['Date', formatDate(rx.approvedAt ?? rx.date)],
  ]
  fields.forEach(([k, v], i) => {
    text(k.toUpperCase(), M + i * col, y, { size: 7, color: MUTED, bold: true })
    text(v, M + i * col, y + 5, { size: 10, bold: i === 0 })
  })
  y += 12
  if (patient.allergies.length) {
    text(`Allergies: ${patient.allergies.join(', ')}`, M, y, { size: 8.5, color: [168, 58, 37], bold: true })
    y += 6
  }
  if (rx.diagnosis) {
    const n = rich(rx.diagnosis, M, y, 9.5, W - 2 * M, 'Diagnosis: ')
    y += n * 4.6 + 2
  }
  if (rx.findings) {
    const n = rich(rx.findings, M, y, 8.5, W - 2 * M, 'Key findings: ')
    y += n * 4.2 + 2
  }
  rule(y)
  y += 9

  // Rx
  text('Rx', M, y, { size: 18, bold: true, color: BRAND })
  y += 8
  const cols = [M, M + 62, M + 88, M + 128, M + 150]
  ;['Medication', 'Dose', 'Frequency', 'Duration', 'Instructions'].forEach((h, i) => text(h.toUpperCase(), cols[i]!, y, { size: 7, bold: true, color: MUTED }))
  y += 3
  rule(y)
  y += 6
  rx.medications.forEach((m, i) => {
    ensure(14)
    const nameLines = text(`${i + 1}. ${m.name}`, cols[0]!, y, { size: 10, bold: true, maxWidth: 58 })
    text(m.dosage, cols[1]!, y, { size: 9.5, maxWidth: 24 })
    const fl = text(m.frequency, cols[2]!, y, { size: 9.5, maxWidth: 38 })
    text(m.duration, cols[3]!, y, { size: 9.5, maxWidth: 20 })
    const il = text(m.instructions || '—', cols[4]!, y, { size: 8.5, color: MUTED, maxWidth: W - M - cols[4]! })
    y += Math.max(nameLines, fl, il) * 4.4 + 4
    doc.setDrawColor(...LINE)
    doc.setLineDashPattern([0.8, 0.8], 0)
    doc.line(M, y - 2, W - M, y - 2)
    doc.setLineDashPattern([], 0)
    y += 2
  })
  y += 4

  const block = (title: string, body?: string) => {
    if (!body?.trim()) return
    ensure(18)
    text(title.toUpperCase(), M, y, { size: 7.5, bold: true, color: MUTED })
    const n = rich(body, M, y + 5, 9.5, W - 2 * M)
    y += n * 4.6 + 9
  }
  block('Investigations advised', rx.investigations)
  block('Advice', rx.advice)
  block('Precautions', rx.precautions)
  block('Follow-up', rx.followUp)

  // Signature
  ensure(34)
  y = Math.max(y + 6, 236)
  doc.setDrawColor(...INK)
  doc.setLineWidth(0.3)
  doc.line(W - M - 62, y, W - M, y)
  text(rx.doctor.name, W - M, y + 5, { size: 9.5, bold: true, align: 'right' })
  text(`Digitally approved ${formatDate(rx.approvedAt ?? rx.date)}, ${formatTime(rx.approvedAt ?? rx.date)}`, W - M, y + 9.5, { size: 7.5, color: MUTED, align: 'right' })
  text(`Prescription ${rx.id}`, M, y + 5, { size: 8, color: MUTED })
  text('Status: APPROVED', M, y + 9.5, { size: 8, bold: true, color: BRAND })

  // Footer on every page
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    rule(282)
    text(`Documented with Cura (${SLOGAN}). Fictional demonstration record: not valid for dispensing. Red = needs attention, green = reassuring.`, M, 287, { size: 7, color: MUTED })
    text(`Page ${p} of ${pages}`, W - M, 287, { size: 7, color: MUTED, align: 'right' })
  }

  doc.save(`${rx.id}_${patient.name.replace(/\s+/g, '_')}.pdf`)
}
