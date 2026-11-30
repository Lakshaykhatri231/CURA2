import { Link, Navigate, useParams } from 'react-router-dom'
import { Stethoscope } from 'lucide-react'
import { useDB } from '@/services/store'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { EmptyState } from '@/components/EmptyState'
import { buttonVariants } from '@/components/ui/button'
import { LiveCapture } from './consultation/LiveCapture'
import { NotesReview } from './consultation/NotesReview'
import { PastVisitNote } from './consultation/PastVisitNote'

/** `notes`: the clinical note on its own, also after the prescription is drafted or approved */
export function ConsultationPage({ notes = false }: { notes?: boolean }) {
  const { consultationId = '' } = useParams()
  const db = useDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  useDocumentTitle(patient ? `Consultation · ${patient.name}` : 'Consultation')

  if (!c || !patient)
    return (
      <EmptyState
        icon={Stethoscope}
        title="Consultation not found"
       
        action={
          <Link to="/app/consultations/new" className={buttonVariants({ size: 'sm' })}>
            Start a new consultation
          </Link>
        }
      />
    )
  if (notes && c.note) return <NotesReview c={c} patient={patient} db={db} readOnly={c.status !== 'notes-review'} />
  if (notes && c.status === 'completed') return <PastVisitNote c={c} patient={patient} db={db} />
  if (c.status === 'rx-review') return <Navigate to={`/app/consultations/${c.id}/prescription`} replace />
  if (c.status === 'completed') return <Navigate to={c.prescriptionId ? `/app/prescriptions/${c.prescriptionId}` : `/app/patients/${patient.id}`} replace />
  if (c.status === 'notes-review' && c.note) return <NotesReview c={c} patient={patient} db={db} />
  return <LiveCapture c={c} patient={patient} db={db} />
}

