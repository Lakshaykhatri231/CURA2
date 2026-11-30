import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { createBrowserRouter, RouterProvider, ScrollRestoration, Outlet } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { ToastProvider } from '@/components/ui/toast'
import { DemoInvite, GuidedDemoOverlay } from '@/components/GuidedDemo'
import { AppLayout } from '@/layouts/AppLayout'
import { OverviewPage } from '@/pages/OverviewPage'
import { PatientsPage } from '@/pages/PatientsPage'
import { NewConsultationPage } from '@/pages/NewConsultationPage'
import { ConsultationPage } from '@/pages/ConsultationPage'
import { PrescriptionReviewPage } from '@/pages/PrescriptionReviewPage'
import { PrescriptionDocumentPage } from '@/pages/PrescriptionDocumentPage'

// Split off the chart-heavy profile and the simulated device screens
const PatientProfilePage = lazy(() => import('@/pages/PatientProfilePage').then((m) => ({ default: m.PatientProfilePage })))
const HealthRecordsPage = lazy(() => import('@/pages/HealthRecordsPage').then((m) => ({ default: m.HealthRecordsPage })))
const DisplayBoardPage = lazy(() => import('@/pages/DisplayBoardPage').then((m) => ({ default: m.DisplayBoardPage })))
const NurseStationPage = lazy(() => import('@/pages/NurseStationPage').then((m) => ({ default: m.NurseStationPage })))

const page = (node: ReactNode) => <Suspense fallback={<div className="min-h-[50vh]" aria-busy="true" />}>{node}</Suspense>
import { EmptyState } from '@/components/EmptyState'
import { buttonVariants } from '@/components/ui/button'

function Root() {
  return (
    <ToastProvider>
      <ScrollRestoration />
      <Outlet />
      <GuidedDemoOverlay />
      <DemoInvite />
    </ToastProvider>
  )
}

/** The homepage is a static page (index.html): leave the app for it with a full page load. */
function ToHomepage() {
  useEffect(() => {
    window.location.replace('/')
  }, [])
  return null
}

function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas">
      <EmptyState
        icon={Compass}
        title="This page doesn’t exist"
        body="The link may be out of date."
        action={
          <a href="/" className={buttonVariants({ size: 'sm' })}>
            Go to Cura home
          </a>
        }
      />
    </div>
  )
}

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <ToHomepage /> },
      { path: '/display', element: page(<DisplayBoardPage />) },
      { path: '/nurse', element: page(<NurseStationPage />) },
      {
        path: '/app',
        element: <AppLayout />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'patients', element: <PatientsPage /> },
          { path: 'patients/:patientId', element: page(<PatientProfilePage />) },
          { path: 'consultations/new', element: <NewConsultationPage /> },
          { path: 'consultations/:consultationId', element: <ConsultationPage /> },
          { path: 'consultations/:consultationId/prescription', element: <PrescriptionReviewPage /> },
          { path: 'consultations/:consultationId/notes', element: <ConsultationPage notes /> },
          { path: 'prescriptions/:prescriptionId', element: <PrescriptionDocumentPage /> },
          { path: 'health-records', element: page(<HealthRecordsPage />) },
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
