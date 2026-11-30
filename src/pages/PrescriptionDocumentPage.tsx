import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, BellRing, CheckCircle2, Download, FileText, FileWarning, Printer } from 'lucide-react'
import { useDB } from '@/services/store'
import { RxSheet } from '@/components/RxPaper'
import { FlowStepper } from '@/components/consultation/StatusPill'
import { EmptyState } from '@/components/EmptyState'
import { Button, buttonVariants } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { HighlightLegend } from '@/components/Highlighted'
import { SyncProgress } from '@/components/SyncProgress'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { hasNotes } from '@/utils/consultation'
import { nextWaiting } from '@/services/queue'
import { callNextPatient } from '@/components/opd-queue'

export function PrescriptionDocumentPage() {
  const { prescriptionId = '' } = useParams()
  const [params] = useSearchParams()
  const db = useDB()
  const navigate = useNavigate()
  const toast = useToast()
  const rx = db.prescriptions.find((p) => p.id === prescriptionId)
  const patient = rx && db.patients.find((p) => p.id === rx.patientId)
  const consult = rx?.consultationId ? db.consultations.find((c) => c.id === rx.consultationId) : undefined
  useDocumentTitle(rx ? `Prescription ${rx.id}` : 'Prescription')

  if (!rx || !patient)
    return (
      <EmptyState
        icon={FileWarning}
        title="Prescription not found"
        action={
          <Link to="/app/patients" className={buttonVariants({ size: 'sm', variant: 'secondary' })}>
            Back to patients
          </Link>
        }
      />
    )

  if (rx.status !== 'approved')
    return (
      <EmptyState
        icon={FileWarning}
        title="This prescription is still a draft"
        action={
          rx.consultationId ? (
            <Link to={`/app/consultations/${rx.consultationId}/prescription`} className={buttonVariants({ size: 'sm' })}>
              Review draft
            </Link>
          ) : undefined
        }
      />
    )

  const justApproved = params.get('approved') === '1'
  const approvedAt = rx.approvedAt ?? rx.date
  const viaCura = consult?.origin === 'cura'
  const next = viaCura ? nextWaiting(db) : undefined
  const nextName = next && db.patients.find((p) => p.id === next.patientId)?.name

  // Back to the queue, then call: the next token moves into the room and is announced
  const callNext = () => {
    navigate('/app')
    setTimeout(() => {
      const board = document.querySelector('.opdq')
      if (board) window.scrollTo({ top: board.getBoundingClientRect().top + window.scrollY - 24, behavior: 'smooth' })
      setTimeout(() => callNextPatient(), 700)
    }, 300)
  }
  const callNextButton = next && (
    <Button size="sm" onClick={callNext} data-testid="call-next">
      <BellRing /> Call next patient
      <span className="font-mono opacity-80">{String(next.token).padStart(3, '0')}</span>
    </Button>
  )

  const download = async () => {
    try {
      const { downloadPrescriptionPdf } = await import('@/services/pdf')
      downloadPrescriptionPdf(rx, patient)
      toast({ tone: 'ok', title: 'PDF downloaded', body: `${rx.id}.pdf` })
    } catch {
      toast({ tone: 'warn', title: 'Could not create the PDF', body: 'Print, then Save as PDF.' })
    }
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <div className="no-print mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link to={`/app/patients/${patient.id}`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {patient.name}
        </Link>
        <div className="flex items-center gap-4">
          {consult && hasNotes(consult) && (
            <Link to={`/app/consultations/${consult.id}/notes`} className={buttonVariants({ size: 'sm', variant: 'secondary' })} data-testid="open-notes">
              <FileText /> Clinical notes
            </Link>
          )}
          {!justApproved && callNextButton}
          {viaCura && <FlowStepper current={3} />}
        </div>
      </div>

      {justApproved && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="no-print mb-6 flex items-center gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[14px] text-brand-900"
          role="status"
        >
          <CheckCircle2 className="size-5 shrink-0 text-brand-600" aria-hidden="true" />
          <span className="flex-1">
            <span className="font-semibold">Approved.</span> Saved to {patient.name}’s record.
          </span>
          {callNextButton && <span title={nextName ? `Next: ${nextName}` : undefined}>{callNextButton}</span>}
        </motion.div>
      )}

      {viaCura && consult && (
        <div className="mb-6">
          <SyncProgress kind="consultation" refId={consult.id} abha={patient.abha} play={justApproved} />
        </div>
      )}

      {/* The document: a sheet from the doctor's pad */}
      <RxSheet
        rx={rx}
        patient={patient}
        date={approvedAt}
        status="approved"
        animateStamp={justApproved}
        footnote={viaCura && <p className="mt-6 text-[11.5px] text-muted">Documented with Cura from a voice consultation.</p>}
      />
      <HighlightLegend className="no-print mt-5 justify-center" />

      <div className="no-print mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" size="lg" onClick={() => navigate(`/app/patients/${patient.id}`)}>
          <ArrowLeft /> Back to Patient Profile
        </Button>
        <Button variant="secondary" size="lg" onClick={() => window.print()}>
          <Printer /> Print Prescription
        </Button>
        <Button size="lg" onClick={download}>
          <Download /> Download PDF
        </Button>
      </div>
    </div>
  )
}
