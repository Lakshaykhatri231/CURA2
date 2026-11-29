import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2, Download, FileWarning, Printer, ShieldAlert } from 'lucide-react'
import { useDB } from '@/services/store'
import { LogoMark } from '@/components/Logo'
import { FlowStepper } from '@/components/consultation/StatusPill'
import { EmptyState } from '@/components/EmptyState'
import { Button, buttonVariants } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { Highlighted, HighlightLegend } from '@/components/Highlighted'
import { SyncProgress } from '@/components/SyncProgress'
import { SLOGAN } from '@/data/brand'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, formatTime } from '@/utils/dates'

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
        body="A prescription becomes final only after the doctor approves it."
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
  const signature = rx.doctor.name.replace(/^Dr\.?\s*/, '')

  const download = async () => {
    try {
      const { downloadPrescriptionPdf } = await import('@/services/pdf')
      downloadPrescriptionPdf(rx, patient)
      toast({ tone: 'ok', title: 'PDF downloaded', body: `${rx.id}.pdf` })
    } catch {
      toast({ tone: 'warn', title: 'Could not create the PDF', body: 'Use Print Prescription and choose “Save as PDF”.' })
    }
  }

  return (
    <div className="mx-auto max-w-[900px]">
      <div className="no-print mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Link to={`/app/patients/${patient.id}`} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {patient.name}
        </Link>
        {viaCura && <FlowStepper current={3} />}
      </div>

      {justApproved && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="no-print mb-6 flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-5 py-4"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
          <div className="text-[14px] text-brand-900">
            <div className="font-semibold">Prescription approved and saved.</div>
            <div className="mt-0.5 text-brand-900/80">
              Saved to {patient.name}’s record, and the consultation has been added to the clinical timeline. Print it or download the PDF for the patient.
            </div>
          </div>
        </motion.div>
      )}

      {viaCura && consult && (
        <div className="mb-6">
          <SyncProgress kind="consultation" refId={consult.id} abha={patient.abha} play={justApproved} />
        </div>
      )}

      {/* The document */}
      <article className="print-root relative overflow-hidden rounded-[10px] border border-line bg-white shadow-lift" aria-label={`Prescription ${rx.id}`}>
        <div className="h-1.5 bg-brand" aria-hidden="true" />
        <div className="px-8 pb-8 pt-7 sm:px-12 sm:pt-9">
          {/* Letterhead */}
          <header className="flex flex-col gap-5 border-b border-brand/80 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <LogoMark className="size-8" />
                <span className="display text-[30px] leading-none text-brand">Cura</span>
              </div>
              <div className="mt-4 text-[16px] font-semibold text-ink">{rx.doctor.name}</div>
              <div className="text-[12.5px] text-muted">{rx.doctor.qualification}</div>
              <div className="text-[12.5px] text-muted">{rx.doctor.registration}</div>
            </div>
            <div className="text-[12.5px] leading-relaxed text-ink-2 sm:text-right">
              <div className="text-[13.5px] font-semibold text-ink">{rx.doctor.clinic}</div>
              <div>{rx.doctor.address}</div>
              <div>{rx.doctor.phone}</div>
            </div>
          </header>

          {/* Patient */}
          <section className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-line py-5 sm:grid-cols-4" aria-label="Patient details">
            {[
              ['Patient', patient.name],
              ['Patient ID', patient.id],
              ['Age / Sex', `${patient.age} y / ${patient.gender}`],
              ['Date', formatDate(approvedAt)],
            ].map(([k, v]) => (
              <div key={k}>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">{k}</div>
                <div className={k === 'Patient' ? 'mt-0.5 text-[15px] font-semibold text-ink' : 'mt-0.5 text-[14px] text-ink'}>{v}</div>
              </div>
            ))}
          </section>
          {(patient.allergies.length > 0 || rx.diagnosis) && (
            <section className="space-y-2 border-b border-line py-4 text-[13.5px]">
              {patient.allergies.length > 0 && (
                <div className="flex items-center gap-1.5 font-semibold text-alert">
                  <ShieldAlert className="size-4" aria-hidden="true" /> Allergies: {patient.allergies.join(', ')}
                </div>
              )}
              {rx.diagnosis && (
                <div>
                  <span className="font-semibold text-ink">Diagnosis: </span>
                  <span className="text-ink-2">
                    <Highlighted text={rx.diagnosis} keys={false} />
                  </span>
                </div>
              )}
            </section>
          )}

          {rx.findings && (
            <section className="border-b border-line py-4 text-[13.5px]" aria-label="Key findings">
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Key findings</div>
              <p className="leading-relaxed text-ink-2">
                <Highlighted text={rx.findings} keys={false} />
              </p>
            </section>
          )}

          {/* Medications */}
          <section className="py-6" aria-label="Medications">
            <div className="display mb-3 text-[40px] leading-none text-brand">Rx</div>
            <table className="w-full text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">
                  <th className="pb-2 pr-3 font-semibold">Medication</th>
                  <th className="pb-2 pr-3 font-semibold">Dose</th>
                  <th className="pb-2 pr-3 font-semibold">Frequency</th>
                  <th className="pb-2 pr-3 font-semibold">Duration</th>
                  <th className="hidden pb-2 font-semibold sm:table-cell">Instructions</th>
                </tr>
              </thead>
              <tbody>
                {rx.medications.map((m, i) => (
                  <tr key={m.id} className="border-b border-dashed border-line align-top">
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-ink">
                        {i + 1}. {m.name}
                      </span>
                      {m.instructions && <div className="mt-0.5 text-[12.5px] text-muted sm:hidden">{m.instructions}</div>}
                    </td>
                    <td className="py-3 pr-3 text-ink">{m.dosage}</td>
                    <td className="py-3 pr-3 text-ink">{m.frequency}</td>
                    <td className="py-3 pr-3 text-ink">{m.duration}</td>
                    <td className="hidden py-3 text-[12.5px] text-ink-2 sm:table-cell">{m.instructions || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="grid gap-5 sm:grid-cols-2">
            {[
              ['Investigations advised', rx.investigations],
              ['Advice', rx.advice],
              ['Precautions', rx.precautions],
              ['Follow-up', rx.followUp],
            ]
              .filter(([, v]) => v?.trim())
              .map(([k, v]) => (
                <div key={k}>
                  <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">{k}</div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink">
                    <Highlighted text={v!} />
                  </p>
                </div>
              ))}
          </section>

          {/* Approval */}
          <footer className="mt-10 flex flex-col-reverse gap-6 border-t border-line pt-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="text-[12px] leading-relaxed text-muted">
              <div>
                Prescription <span className="font-mono text-ink-2">{rx.id}</span>
              </div>
              <div className="mt-0.5 inline-flex items-center gap-1 font-semibold text-brand-700">
                <CheckCircle2 className="size-3.5" aria-hidden="true" /> Approved
              </div>
              {viaCura && <div className="mt-0.5">Documented with Cura from a {consult?.inputMode === 'demo' ? 'demo transcript' : 'voice consultation'}</div>}
            </div>
            <div className="min-w-[240px] text-right">
              <div className="display text-[30px] italic leading-none text-ink/85">{signature}</div>
              <div className="mt-2 border-t border-ink/70 pt-1.5 text-[13px] font-semibold text-ink">{rx.doctor.name}</div>
              <div className="text-[11.5px] text-muted">
                Digitally approved {formatDate(approvedAt)}, {formatTime(approvedAt)}
              </div>
            </div>
          </footer>
          <p className="mt-8 border-t border-line pt-3 text-center text-[10.5px] text-faint">
            Fictional demonstration record generated by the Cura prototype. Not valid for dispensing. · Cura — {SLOGAN}
          </p>
          <HighlightLegend className="no-print mt-3 justify-center" />
        </div>
      </article>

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
