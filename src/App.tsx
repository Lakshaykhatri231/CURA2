import { createBrowserRouter, Link, RouterProvider, ScrollRestoration, Outlet } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { ToastProvider } from '@/components/ui/toast'
import { AppLayout } from '@/layouts/AppLayout'
import { HomePage } from '@/pages/HomePage'
import { OverviewPage } from '@/pages/OverviewPage'
import { PatientsPage } from '@/pages/PatientsPage'
import { PatientProfilePage } from '@/pages/PatientProfilePage'
import { NewConsultationPage } from '@/pages/NewConsultationPage'
import { ConsultationPage } from '@/pages/ConsultationPage'
import { PrescriptionReviewPage } from '@/pages/PrescriptionReviewPage'
import { PrescriptionDocumentPage } from '@/pages/PrescriptionDocumentPage'
import { EmptyState } from '@/components/EmptyState'
import { buttonVariants } from '@/components/ui/button'

function Root() {
  return (
    <ToastProvider>
      <ScrollRestoration />
      <Outlet />
    </ToastProvider>
  )
}

function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas">
      <EmptyState
        icon={Compass}
        title="This page doesn’t exist"
        body="The link may be out of date."
        action={
          <Link to="/" className={buttonVariants({ size: 'sm' })}>
            Go to Cura home
          </Link>
        }
      />
    </div>
  )
}

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/app',
        element: <AppLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'patients', element: <PatientsPage /> },
          { path: 'patients/:patientId', element: <PatientProfilePage /> },
          { path: 'consultations/new', element: <NewConsultationPage /> },
          { path: 'consultations/:consultationId', element: <ConsultationPage /> },
          { path: 'consultations/:consultationId/prescription', element: <PrescriptionReviewPage /> },
          { path: 'prescriptions/:prescriptionId', element: <PrescriptionDocumentPage /> },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
