import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Plus, Search, SearchX, ShieldAlert } from 'lucide-react'
import { useDB, lastVisit } from '@/services/store'
import { PatientAvatar } from '@/components/PatientAvatar'
import { AddPatientDialog } from '@/components/AddPatientDialog'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/EmptyState'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatDate, relativeDays } from '@/utils/dates'
import { cn } from '@/utils/cn'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'recent', label: 'Seen in last 30 days' },
  { key: 'chronic', label: 'Chronic conditions' },
  { key: 'allergy', label: 'Allergies on record' },
] as const
type FilterKey = (typeof FILTERS)[number]['key']

export function PatientsPage() {
  useDocumentTitle('Patients')
  const db = useDB()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [adding, setAdding] = useState(false)

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const cutoff = Date.now() - 30 * 86_400_000
    return db.patients
      .map((p) => ({ p, last: lastVisit(db, p.id) }))
      .filter(({ p, last }) => {
        if (s && ![p.name, p.id, p.city, ...p.conditions, ...p.allergies].some((f) => f.toLowerCase().includes(s))) return false
        if (filter === 'recent') return !!last && new Date(last).getTime() >= cutoff
        if (filter === 'chronic') return p.conditions.length > 0
        if (filter === 'allergy') return p.allergies.length > 0
        return true
      })
      .sort((a, b) => (b.last ?? b.p.createdAt).localeCompare(a.last ?? a.p.createdAt))
  }, [db, q, filter])

  return (
    <div>
      <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="display text-[34px]">Patients</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {db.patients.length} records · fictional demonstration data
          </p>
        </div>
        <Button onClick={() => setAdding(true)} variant="secondary">
          <Plus /> Add patient
        </Button>
      </header>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, ID, condition or allergy"
            className="field h-10 pl-9"
            aria-label="Search patients"
          />
        </div>
        <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Filter patients">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-[13px] transition-colors',
                filter === f.key ? 'border-brand bg-brand text-paper' : 'border-line bg-surface text-ink-2 hover:border-line-strong',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {rows.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No patients match"
            body={q ? `Nothing matches “${q}” with the current filter.` : 'No patients match this filter.'}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQ('')
                  setFilter('all')
                }}
              >
                Clear search and filters
              </Button>
            }
          />
        ) : (
          <table className="w-full text-left">
            <thead className="hidden border-b border-line bg-paper text-[12px] text-muted md:table-header-group">
              <tr>
                <th className="px-5 py-2.5 font-medium">Patient</th>
                <th className="px-3 py-2.5 font-medium">Age / Sex</th>
                <th className="px-3 py-2.5 font-medium">Conditions</th>
                <th className="px-3 py-2.5 font-medium">Allergies</th>
                <th className="px-3 py-2.5 font-medium">Last consultation</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ p, last }) => (
                <tr
                  key={p.id}
                  onClick={() => navigate(`/app/patients/${p.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/app/patients/${p.id}`)}
                  tabIndex={0}
                  className="group cursor-pointer transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:outline-none"
                  aria-label={`Open ${p.name}`}
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <PatientAvatar name={p.name} id={p.id} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium text-ink">{p.name}</div>
                        <div className="font-mono text-[11.5px] text-muted">
                          {p.id}
                          <span className="font-sans md:hidden">
                            {' '}
                            · {p.age} y · {p.gender}
                          </span>
                        </div>
                        <div className="mt-1 text-[12.5px] text-ink-2 md:hidden">{p.conditions.join(', ') || 'No conditions recorded'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3.5 text-[13.5px] text-ink-2 md:table-cell">
                    {p.age} · {p.gender}
                  </td>
                  <td className="hidden max-w-[240px] px-3 py-3.5 md:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {p.conditions.length ? (
                        p.conditions.map((c) => (
                          <span key={c} className="rounded-[5px] bg-sunken px-1.5 py-0.5 text-[12px] text-ink-2">
                            {c}
                          </span>
                        ))
                      ) : (
                        <span className="text-[13px] text-faint">None recorded</span>
                      )}
                    </div>
                  </td>
                  <td className="hidden max-w-[200px] px-3 py-3.5 md:table-cell">
                    {p.allergies.length ? (
                      <span className="inline-flex items-start gap-1 text-[12.5px] font-medium text-alert">
                        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        {p.allergies.join(', ')}
                      </span>
                    ) : (
                      <span className="text-[13px] text-muted">NKDA</span>
                    )}
                  </td>
                  <td className="hidden px-3 py-3.5 md:table-cell">
                    {last ? (
                      <>
                        <div className="text-[13.5px] text-ink">{formatDate(last)}</div>
                        <div className="text-[12px] text-muted">{relativeDays(last)}</div>
                      </>
                    ) : (
                      <span className="text-[13px] text-faint">No visits yet</span>
                    )}
                  </td>
                  <td className="pr-4 text-right">
                    <ChevronRight className="ml-auto size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink-2" aria-hidden="true" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-[12px] text-muted">NKDA: no known drug allergies.</p>
      <AddPatientDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
