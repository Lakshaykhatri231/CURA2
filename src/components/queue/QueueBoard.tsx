import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { OpdQueue } from '@/components/opd-queue'
import { getDB, useDB } from '@/services/store'
import { addWalkIn, startFromQueue } from '@/services/queue'
import { AUTO_CALL } from '@/services/queueConfig'

/** The OPD queue kit's board, wired to Cura's records and routes. */
export function QueueBoard() {
  const navigate = useNavigate()
  const db = useDB()
  const [adding, setAdding] = useState(false)
  const [id, setId] = useState('')
  const free = db.patients.filter((p) => !db.queue.some((q) => q.patientId === p.id && q.status !== 'done' && q.status !== 'skipped'))

  const walkIn = adding ? (
    <span className="flex items-center gap-1.5">
      <label htmlFor="walk-in" className="sr-only">
        Patient to add
      </label>
      <select id="walk-in" value={id} onChange={(e) => setId(e.target.value)} autoFocus className="h-11 max-w-[200px] rounded-xl border border-line-strong bg-sheet px-3 text-[13.5px] font-semibold text-ink">
        <option value="">{free.length ? 'Patient' : 'Everyone is queued'}</option>
        {free.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={!id}
        onClick={() => {
          addWalkIn(id)
          setId('')
          setAdding(false)
        }}
        className="btn btn-primary min-h-11"
      >
        Add
      </button>
      <button type="button" onClick={() => setAdding(false)} aria-label="Cancel" className="btn btn-quiet size-11 p-0">
        <X className="size-4" />
      </button>
    </span>
  ) : (
    <button type="button" onClick={() => setAdding(true)} className="btn btn-quiet min-h-11 text-[13.5px]">
      <Plus className="size-4" aria-hidden="true" />
      Walk-in
    </button>
  )

  return (
    <OpdQueue
      footnote={null}
      autoCall={AUTO_CALL}
      extraControls={walkIn}
      startLabel={(e) => (getDB().queue.find((q) => q.token === e.token)?.status === 'in-consultation' ? 'Continue consultation' : 'Start consultation')}
      onStartConsultation={(e) => {
        const entry = getDB().queue.find((q) => q.token === e.token)
        if (entry) navigate(`/app/consultations/${startFromQueue(entry)}`)
      }}
      onOpenRecord={(p) => navigate(`/app/patients/${p.id}`)}
    />
  )
}
