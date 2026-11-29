import { useState } from 'react'
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, ExternalLink, Keyboard, Landmark, LayoutGrid, Mic, MonitorPlay, RotateCcw, Syringe, Users } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { DemoBadge } from '@/components/DemoBadge'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { QueueCaller } from '@/components/queue/QueueCaller'
import { SaveIndicator } from '@/components/SaveIndicator'
import { AIStatus } from '@/components/AIStatus'
import { SHORTCUTS, useHotkeys } from '@/hooks/useHotkeys'
import { actions } from '@/services/store'
import { DEMO_DOCTOR } from '@/data/seed'
import { cn } from '@/utils/cn'

const NAV = [
  { to: '/app', label: 'Overview', Icon: LayoutGrid, end: true },
  { to: '/app/patients', label: 'Patients', Icon: Users, end: false },
  { to: '/app/consultations/new', label: 'New Consultation', Icon: Mic, end: false },
  { to: '/app/health-records', label: 'Health Records', Icon: Landmark, end: false },
]

/** Simulated clinic hardware, opened in its own tab or screen */
const DEVICES = [
  { href: '/display', label: 'Waiting-room display', Icon: MonitorPlay },
  { href: '/nurse', label: 'Nurse station', Icon: Syringe },
]

export function AppLayout() {
  const location = useLocation()
  const toast = useToast()
  const [resetOpen, setResetOpen] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  useHotkeys([{ combo: 'Shift+Slash', down: () => setKeysOpen((o) => !o) }])
  // Consultation and prescription screens use the full width
  const focus = /^\/app\/consultations\/(?!new)/.test(location.pathname)

  return (
    <QueueCaller>
      <div className="min-h-dvh bg-canvas">
        {/* Desktop sidebar */}
        <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col border-r border-line bg-paper lg:flex">
          <div className="px-5 pb-6 pt-5">
            <Logo to="/app" />
          </div>
          <nav className="flex flex-col gap-0.5 px-3" aria-label="Workspace">
            {NAV.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-md px-3 py-2 text-[14px] transition-colors',
                    isActive ? 'bg-surface font-medium text-ink shadow-hairline' : 'text-ink-2 hover:bg-sunken hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={cn('size-4', isActive ? 'text-brand-700' : 'text-muted group-hover:text-ink-2')} aria-hidden="true" />
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="mt-6 px-3">
            <div className="eyebrow mb-1.5 px-3 !text-[10px]">Clinic devices · simulated</div>
            {DEVICES.map(({ href, label, Icon }) => (
              <a key={href} href={href} target="_blank" rel="noopener" className="group flex items-center gap-3 rounded-md px-3 py-1.5 text-[13.5px] text-ink-2 hover:bg-sunken hover:text-ink">
                <Icon className="size-4 text-muted group-hover:text-ink-2" aria-hidden="true" />
                {label}
                <ExternalLink className="ml-auto size-3 text-faint" aria-hidden="true" />
              </a>
            ))}
          </div>
          <div className="mt-auto space-y-4 border-t border-line px-5 py-5">
            <SaveIndicator />
            <AIStatus />
            <DemoBadge />
            <div>
              <div className="text-[13px] font-medium text-ink">{DEMO_DOCTOR.name}</div>
              <div className="text-[12px] text-muted">General Medicine · fictional</div>
            </div>
            <div className="flex flex-col items-start gap-1">
              <button onClick={() => setKeysOpen(true)} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
                <Keyboard className="size-3.5" /> Keyboard shortcuts <span className="kbd !h-4 !min-w-4 !text-[9.5px]">?</span>
              </button>
              <button onClick={() => setResetOpen(true)} className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
                <RotateCcw className="size-3.5" /> Reset demo data
              </button>
              <Link to="/" className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-ink">
                <ArrowLeft className="size-3.5" /> Back to website
              </Link>
            </div>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center justify-between px-4">
            <Logo to="/app" />
            <div className="flex items-center gap-3">
              <SaveIndicator className="hidden sm:inline-flex" />
              <DemoBadge label="Demo" />
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2" aria-label="Workspace">
            {NAV.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn('flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px]', isActive ? 'bg-surface font-medium text-ink shadow-hairline' : 'text-ink-2')
                }
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
        </header>

        <main className="lg:pl-[232px]">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className={cn('mx-auto w-full px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-9', focus ? 'max-w-[1440px]' : 'max-w-[1180px]')}
          >
            <Outlet />
          </motion.div>
        </main>

        <Dialog open={keysOpen} onClose={() => setKeysOpen(false)} title="Keyboard shortcuts" description="For hands-busy moments. A foot pedal or clicker that sends these keys works too.">
          <ul className="divide-y divide-line">
            {SHORTCUTS.map((k) => (
              <li key={k.label} className="flex items-center justify-between gap-4 py-2.5 text-[13.5px]">
                <span>
                  {k.label}
                  <span className="block text-[11.5px] text-muted">{k.where}</span>
                </span>
                <span className="flex shrink-0 gap-1">
                  {k.keys.map((x) => (
                    <span key={x} className="kbd">
                      {x}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Dialog>
        <Dialog
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          title="Reset demo data?"
          description="This restores the five fictional patients and removes every consultation, prescription and patient added in this browser."
          footer={
            <>
              <Button variant="secondary" onClick={() => setResetOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  actions.resetDemo()
                  Object.keys(sessionStorage)
                    .filter((k) => k.startsWith('cura.'))
                    .forEach((k) => sessionStorage.removeItem(k))
                  setResetOpen(false)
                  toast({ tone: 'info', title: 'Demo data restored' })
                }}
              >
                Reset data
              </Button>
            </>
          }
        />
      </div>
    </QueueCaller>
  )
}
