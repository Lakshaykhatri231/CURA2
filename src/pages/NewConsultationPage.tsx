import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Mic, Plus, Search, ShieldAlert } from 'lucide-react'
import { useDB, lastVisit } from '@/services/store'
import { startConsultation } from '@/services/consultations'
import { PatientAvatar } from '@/components/PatientAvatar'
import { AddPatientDialog } from '@/components/AddPatientDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { relativeDays } from '@/utils/dates'

export function NewConsultationPage() {
  useDocumentTitle('New consultation')
  const db = useDB()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return db.patients
      .filter((p) => !s || [p.name, p.id, ...p.conditions].some((f) => f.toLowerCase().includes(s)))
      .map((p) => ({ p, last: lastVisit(db, p.id), draft: db.consultations.find((c) => c.patientId === p.id && c.status !== 'completed') }))
      .sort((a, b) => (b.last ?? '').localeCompare(a.last ?? ''))
  }, [db, q])

  const begin = (id: string) => navigate(`/app/consultations/${startConsultation(id)}`)

  return (
    <div className="mx-auto max-w-[760px]">
      <div className="mb-8 text-center">
        <span className="mx-auto mb-5 inline-flex size-14 items-center justify-center rounded-full bg-brand text-paper shadow-[0_10px_30px_-10px_rgb(30_74_60/0.6)]">
          <Mic className="size-6" aria-hidden="true" />
        </span>
        <h1 className="display text-[44px]">Who are you seeing?</h1>
        <p className="mt-2 text-[15px] text-ink-2">Choose a patient so Cura can bring their history into the consultation.</p>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-faint" aria-hidden="true" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && list[0] && begin(list[0].p.id)}
          placeholder="Search by name, ID or condition"
          aria-label="Search patients"
          className="h-13 w-full rounded-xl border border-line bg-surface pl-12 pr-4 text-[15.5px] shadow-soft placeholder:text-faint focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-100"
        />
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {list.map(({ p, last, draft }) => (
          <li key={p.id}>
            <button onClick={() => begin(p.id)} className="group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-paper">
              <PatientAvatar name={p.name} id={p.id} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-medium">{p.name}</span>
                  {draft && (
                    <Badge tone="draft" size="sm">
                      Draft open
                    </Badge>
                  )}
                </div>
                <div className="truncate text-[13px] text-muted">
                  <span className="font-mono text-[12px]">{p.id}</span> · {p.age} y · {p.gender} · {p.conditions.join(', ') || 'No conditions recorded'}
                </div>
                {p.allergies.length > 0 && (
                  <div className="mt-1 flex items-center gap-1 text-[12px] font-medium text-alert">
                    <ShieldAlert className="size-3.5" aria-hidden="true" /> {p.allergies.join(', ')}
                  </div>
                )}
              </div>
              <div className="hidden text-right text-[12.5px] text-muted sm:block">{last ? `Last seen ${relativeDays(last).toLowerCase()}` : 'New patient'}</div>
              <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2.5 py-1.5 text-[12.5px] font-medium text-brand-700 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {draft ? 'Resume' : 'Begin'} <ArrowRight className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="px-5 py-8 text-center text-[14px] text-muted">No patients match “{q}”.</li>}
      </ul>

      <div className="mt-4 text-center">
        <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
          <Plus /> New patient
        </Button>
      </div>
      <AddPatientDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
