import { AnimatePresence, motion } from 'framer-motion'
import { FileText, Mic } from 'lucide-react'
import type { LabReport } from '@/types'
import { formatTime } from '@/utils/dates'
import { Button } from '../ui/button'

/** Slides in when a nurse hands over a report during the consultation. */
export function ReportArrivalBanner({ report, onOpen }: { report?: LabReport; onOpen: () => void }) {
  return (
    <AnimatePresence>
      {report && (
        <motion.div
          key={report.id}
          initial={{ opacity: 0, y: -12, height: 0 }}
          animate={{ opacity: 1, y: 0, height: 'auto' }}
          exit={{ opacity: 0, y: -8, height: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-info/20 bg-info-bg px-4 py-3" role="status" data-testid="report-banner">
            <span className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-info text-white">
              <span className="absolute inset-0 animate-ping rounded-full bg-info/40 [animation-duration:1.8s]" aria-hidden="true" />
              <FileText className="relative size-4" />
            </span>
            <div className="min-w-0 flex-1 text-[13px] text-info">
              <div className="font-semibold">
                New report from {report.deliveredBy ?? 'the lab'} · {report.title}
              </div>
              <div className="text-[12.5px] opacity-90">
                {formatTime(report.deliveredAt ?? report.date)} · Say <span className="font-medium">“Cura, report kholo”</span> to open it hands-free.
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={onOpen}>
              <Mic /> Open report
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
