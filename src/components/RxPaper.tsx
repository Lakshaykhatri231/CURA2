import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ShieldAlert } from 'lucide-react'
import type { Patient, Prescription } from '@/types'
import { LogoMark } from './Logo'
import { Highlighted } from './Highlighted'
import { formatDate, formatTime } from '@/utils/dates'
import { cn } from '@/utils/cn'

/**
 * A prescription drawn as a sheet from the doctor's own pad: printed
 * letterhead, the patient line, a large ℞, ruled lines, an ink stamp and the
 * signature. The page passes the body (medicines and advice) as children.
 */
export function RxPaper({
  rx,
  patient,
  date,
  status,
  animateStamp,
  lead,
  children,
  className,
  testId,
}: {
  rx: Prescription
  patient: Patient
  date: string
  status: 'draft' | 'approved'
  /** Bring the stamp down with a thud (right after approval) */
  animateStamp?: boolean
  /** Above the ℞: the diagnosis and findings */
  lead?: ReactNode
  children: ReactNode
  className?: string
  testId?: string
}) {
  const d = rx.doctor
  const approved = status === 'approved'
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, rotate: -0.6 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className={cn('rx-stack relative', className)}
    >
      <article className="rx-paper print-root relative overflow-hidden" aria-label={`Prescription ${rx.id}${approved ? '' : ', draft'}`} data-testid={testId}>
        {/* Letterhead */}
        <header className="relative px-8 pb-5 pt-8 sm:px-12 sm:pt-10">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="font-display text-[34px] leading-none text-brand-950">{d.name}</div>
              <div className="mt-2 text-[13px] font-medium text-ink-2">{d.qualification}</div>
              <div className="text-[12px] text-muted">{d.registration}</div>
            </div>
            <div className="flex items-start gap-3 sm:flex-row-reverse sm:text-right">
              <LogoMark className="size-10 shrink-0" />
              <div className="text-[12px] leading-relaxed text-ink-2">
                <div className="text-[13.5px] font-semibold text-ink">{d.clinic}</div>
                <div>{d.address}</div>
                <div>{d.phone}</div>
              </div>
            </div>
          </div>
          <div className="mt-6 h-[3px] border-y border-brand-700/80" aria-hidden="true" />
        </header>

        {/* Patient line, written on the pad's printed blanks */}
        <section className="grid grid-cols-2 gap-x-8 gap-y-3 px-8 text-[13.5px] sm:grid-cols-[1.6fr_1fr_1fr] sm:px-12" aria-label="Patient details">
          <div className="rx-blank col-span-2 sm:col-span-1">
            <span className="rx-blank__label">Name</span>
            <span className="rx-blank__value font-semibold">{patient.name}</span>
          </div>
          <div className="rx-blank">
            <span className="rx-blank__label">Age / Sex</span>
            <span className="rx-blank__value">
              {patient.age} y / {patient.gender[0]}
            </span>
          </div>
          <div className="rx-blank">
            <span className="rx-blank__label">Date</span>
            <span className="rx-blank__value">{formatDate(date)}</span>
          </div>
          <div className="rx-blank col-span-2 sm:col-span-3">
            <span className="rx-blank__label">ID</span>
            <span className="rx-blank__value font-mono text-[12.5px]">{patient.id}</span>
            {patient.allergies.length > 0 && (
              <span className="ml-auto inline-flex items-center gap-1 pb-0.5 text-[12.5px] font-semibold text-alert">
                <ShieldAlert className="size-3.5" aria-hidden="true" /> Allergic to {patient.allergies.join(', ')}
              </span>
            )}
          </div>
        </section>

        {lead && <div className="px-8 pt-5 text-[14px] leading-relaxed sm:px-12">{lead}</div>}

        {/* Body */}
        <div className="relative px-8 pb-6 pt-5 sm:px-12">
        {/* Ink stamp */}
          <motion.div
            aria-hidden="true"
            initial={animateStamp ? { scale: 2.4, opacity: 0, rotate: -4 } : false}
            animate={{ scale: 1, opacity: 1, rotate: -11 }}
            transition={animateStamp ? { delay: 0.35, type: 'spring', stiffness: 260, damping: 16 } : { duration: 0 }}
            className={cn('rx-stamp pointer-events-none absolute right-8 top-3 select-none sm:right-12', approved ? 'rx-stamp--ok' : 'rx-stamp--draft')}
          >
            <span className="text-[10px] tracking-[0.3em]">{approved ? 'Cura · verified' : 'Cura'}</span>
            <span className="text-[22px] tracking-[0.18em]">{approved ? 'Approved' : 'Draft'}</span>
            <span className="text-[10px] tracking-[0.2em]">{approved ? formatDate(rx.approvedAt ?? date) : 'Not valid yet'}</span>
          </motion.div>
          <div className="rx-symbol font-display text-[64px] leading-none text-brand-700" aria-hidden="true">
            ℞
          </div>
          <div className="rx-ruled -mt-2">{children}</div>
        </div>

        {/* Signature */}
        <footer className="flex items-end justify-between gap-6 px-8 pb-8 sm:px-12">
          <div className="text-[11.5px] leading-relaxed text-muted">
            <div>
              Rx no. <span className="font-mono text-ink-2">{rx.id === 'RX-PREVIEW' ? 'given when drafted' : rx.id}</span>
            </div>
            <div>{approved ? 'Valid for 30 days from the date above' : 'Draft · not valid until signed'}</div>
          </div>
          <div className="min-w-[220px] text-center">
            {approved ? (
              <motion.div
                initial={animateStamp ? { clipPath: 'inset(0 100% 0 0)' } : false}
                animate={{ clipPath: 'inset(0 0% 0 0)' }}
                transition={{ delay: 0.9, duration: 1.1, ease: 'easeInOut' }}
                className="rx-signature text-[44px] leading-none text-[#1c2a6b]"
              >
                {d.name.replace(/^Dr\.?\s*/, '')}
              </motion.div>
            ) : (
              <div className="h-[44px]" />
            )}
            <div className="mt-1 border-t border-dashed border-ink/50 pt-1.5 text-[12.5px] font-semibold text-ink">{d.name}</div>
            <div className="text-[11px] text-muted">{approved ? `Signed ${formatDate(rx.approvedAt ?? date)}, ${formatTime(rx.approvedAt ?? date)}` : 'Signature'}</div>
          </div>
        </footer>
        <div className="border-t border-dashed border-line bg-[#f7f3e8] px-8 py-2 text-center text-[10.5px] text-muted sm:px-12">
          Fictional demonstration record from the Cura prototype · not valid for dispensing
        </div>

      </article>
    </motion.div>
  )
}

/** One medicine on the pad: the name, then how to take it, then the note. */
export function RxLine({ index, name, dosage, frequency, duration, instructions, missing }: { index: number; name: ReactNode; dosage: ReactNode; frequency: ReactNode; duration: ReactNode; instructions?: ReactNode; missing?: boolean }) {
  return (
    <div className={cn('rx-line grid grid-cols-[28px_minmax(0,1fr)] gap-x-2 py-3', missing && 'rx-line--missing')}>
      <span className="pt-0.5 font-mono text-[13px] text-muted">{index}.</span>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-[16.5px] font-semibold text-ink">{name}</span>
          <span className="text-[13px] text-ink-2">{duration}</span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-2">
          <span>{dosage}</span>
          <span className="text-line-strong" aria-hidden="true">
            ·
          </span>
          <span>{frequency}</span>
        </div>
        {instructions && <div className="mt-0.5 text-[13px] italic text-muted">{instructions}</div>}
      </div>
    </div>
  )
}

/**
 * The whole prescription on the pad: diagnosis and findings, the medicines and
 * the advice. A draft shows each detail that was not dictated as a red blank.
 */
export function RxSheet({
  rx,
  patient,
  date,
  status,
  animateStamp,
  footnote,
  className,
  testId,
}: {
  rx: Prescription
  patient: Patient
  date: string
  status: 'draft' | 'approved'
  animateStamp?: boolean
  footnote?: ReactNode
  className?: string
  testId?: string
}) {
  const blank = (label: string) => <span className="rounded-[4px] border border-dashed border-alert-line bg-alert-bg/70 px-1.5 py-px text-[12.5px] font-medium text-alert">{label}?</span>
  const fields = (
    [
      ['Investigations advised', rx.investigations],
      ['Advice', rx.advice],
      ['Precautions', rx.precautions],
      ['Follow-up', rx.followUp],
    ] as const
  ).filter(([, v]) => v?.trim())
  return (
    <RxPaper
      rx={rx}
      patient={patient}
      date={date}
      status={status}
      animateStamp={animateStamp}
      className={className}
      testId={testId}
      lead={
        (rx.diagnosis || rx.findings) && (
          <div className="space-y-2">
            {rx.diagnosis && (
              <p>
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Diagnosis</span>
                <span className="text-ink">
                  <Highlighted text={rx.diagnosis} keys={false} />
                </span>
              </p>
            )}
            {rx.findings && (
              <p>
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Findings</span>
                <span className="text-ink-2">
                  <Highlighted text={rx.findings} keys={false} />
                </span>
              </p>
            )}
          </div>
        )
      }
    >
      <div aria-label="Medications">
        {rx.medications.length === 0 && <p className="py-4 text-[14px] text-muted">No medicines were prescribed.</p>}
        {rx.medications.map((m, i) => {
          const miss = (f: string) => status === 'draft' && (m.flags ?? []).some((x) => x.field === f && x.level === 'missing')
          return (
            <RxLine
              key={m.id}
              index={i + 1}
              missing={miss('dosage') || miss('frequency') || miss('duration')}
              name={m.name || <span className="text-alert">Unnamed medicine</span>}
              dosage={miss('dosage') ? blank('Dose') : m.dosage}
              frequency={miss('frequency') ? blank('How often') : m.frequency}
              duration={miss('duration') ? blank('How long') : m.duration}
              instructions={m.instructions}
            />
          )
        })}
      </div>
      {fields.length > 0 && (
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {fields.map(([k, v]) => (
            <div key={k}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{k}</div>
              <p className="mt-1 text-[14px] leading-relaxed text-ink">
                <Highlighted text={v ?? ""} />
              </p>
            </div>
          ))}
        </div>
      )}
      {footnote}
    </RxPaper>
  )
}
