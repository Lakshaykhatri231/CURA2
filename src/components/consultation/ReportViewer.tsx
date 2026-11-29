import { ArrowDown, ArrowUp, FlaskConical, Mic } from 'lucide-react'
import type { CuraDB, LabReport, LabTest } from '@/types'
import { Dialog } from '../ui/dialog'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { HighlightLegend } from '../Highlighted'
import { direction, formatLabValue, isAbnormal, referenceRange } from '@/utils/labs'
import { formatDate, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

function previousValue(db: CuraDB, report: LabReport, t: LabTest) {
  if (t.qualitative) return undefined
  return db.labReports
    .filter((r) => r.patientId === report.patientId && r.id !== report.id && r.date < report.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((r) => ({ r, t: r.tests.find((x) => x.name === t.name) }))
    .find((x) => x.t)
}

export function ReportViewer({ report, db, onClose, viaVoice }: { report?: LabReport; db: CuraDB; onClose: () => void; viaVoice?: boolean }) {
  const abnormal = report?.tests.filter(isAbnormal).length ?? 0
  return (
    <Dialog
      open={!!report}
      onClose={onClose}
      className="max-w-2xl"
      title={report ? report.title : ''}
      description={
        report && (
          <span className="flex flex-wrap items-center gap-2">
            <span>
              {report.lab} · {formatDate(report.date)}
              {report.deliveredAt ? `, ${formatTime(report.deliveredAt)}` : ''}
            </span>
            {report.deliveredBy && (
              <Badge tone="info" size="sm">
                Delivered by {report.deliveredBy}
              </Badge>
            )}
            {report.demo && (
              <Badge tone="draft" size="sm">
                Sample result
              </Badge>
            )}
            {viaVoice && (
              <Badge tone="brand" size="sm">
                <Mic /> Opened by voice
              </Badge>
            )}
          </span>
        )
      }
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <span className="text-[12px] text-muted">
            Say <span className="font-medium text-ink-2">“Cura, report band karo”</span> or press <span className="kbd">Esc</span>
          </span>
          <Button variant="secondary" onClick={onClose}>
            Close report
          </Button>
        </div>
      }
    >
      {report && (
        <div data-testid="report-viewer">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium', abnormal ? 'text-alert' : 'text-ok')}>
              <FlaskConical className="size-4" aria-hidden="true" />
              {abnormal ? `${abnormal} result${abnormal === 1 ? '' : 's'} need${abnormal === 1 ? 's' : ''} attention` : 'All results within range'}
            </span>
            <HighlightLegend />
          </div>
          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-[13.5px]">
              <thead className="bg-paper text-left text-[11.5px] uppercase tracking-[0.06em] text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Test</th>
                  <th className="px-3 py-2 font-semibold">Result</th>
                  <th className="px-3 py-2 font-semibold">Reference</th>
                  <th className="px-3 py-2 font-semibold">Previous</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {report.tests.map((t) => {
                  const dir = direction(t)
                  const bad = isAbnormal(t)
                  const prev = previousValue(db, report, t)
                  return (
                    <tr key={t.name} data-tone={bad ? 'danger' : 'good'} className={cn(bad ? 'bg-alert-bg/50' : dir === 'negative' ? 'bg-ok-bg/50' : '')}>
                      <td className="px-3 py-2.5 font-medium text-ink">{t.name}</td>
                      <td className={cn('tabular px-3 py-2.5 font-semibold', bad ? 'text-alert' : 'text-ok')}>
                        <span className="inline-flex items-center gap-1">
                          {dir === 'high' && <ArrowUp className="size-3.5" aria-label="High" />}
                          {dir === 'low' && <ArrowDown className="size-3.5" aria-label="Low" />}
                          {formatLabValue(t)}
                          {!t.qualitative && <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em]">{dir === 'normal' ? 'Normal' : dir}</span>}
                        </span>
                      </td>
                      <td className="tabular px-3 py-2.5 text-muted">
                        {referenceRange(t)} {t.qualitative ? '' : t.unit}
                      </td>
                      <td className="tabular px-3 py-2.5 text-muted">
                        {prev?.t ? (
                          <span>
                            {formatLabValue(prev.t)} <span className="text-[11px] text-faint">· {formatDate(prev.r.date)}</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Dialog>
  )
}
