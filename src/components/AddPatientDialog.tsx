import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Gender, Patient } from '@/types'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Input, Label } from './ui/field'
import { actions, getDB } from '@/services/store'
import { patientCode } from '@/utils/ids'
import { useToast } from './ui/toast'
import { cn } from '@/utils/cn'

const splitList = (s: string) =>
  s
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter(Boolean)

export function AddPatientDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState({ name: '', age: '', gender: 'Female' as Gender, phone: '', city: '', bloodGroup: '', conditions: '', allergies: '' })
  const [touched, setTouched] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const age = Number(form.age)
  const errors = {
    name: form.name.trim().length < 2 ? 'Enter the patient’s full name.' : '',
    age: !form.age || !Number.isFinite(age) || age < 0 || age > 120 ? 'Enter an age between 0 and 120.' : '',
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (errors.name || errors.age) return
    const db = getDB()
    const patient: Patient = {
      id: patientCode(db.patients.map((p) => p.id)),
      name: form.name.trim().replace(/\s+/g, ' '),
      age,
      gender: form.gender,
      phone: form.phone.trim() || 'Not recorded',
      city: form.city.trim() || 'Not recorded',
      bloodGroup: form.bloodGroup.trim() || 'Unknown',
      conditions: splitList(form.conditions),
      allergies: splitList(form.allergies),
      createdAt: new Date().toISOString(),
    }
    actions.addPatient(patient)
    toast({ tone: 'ok', title: `${patient.name} added`, body: `Patient ID ${patient.id}` })
    onClose()
    setForm({ name: '', age: '', gender: 'Female', phone: '', city: '', bloodGroup: '', conditions: '', allergies: '' })
    setTouched(false)
    navigate(`/app/patients/${patient.id}`)
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add patient"
      description="Creates a new record in this browser's demo data."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="add-patient">
            Add patient
          </Button>
        </>
      }
    >
      <form id="add-patient" onSubmit={submit} className="grid grid-cols-6 gap-x-3 gap-y-4" noValidate>
        <div className="col-span-6">
          <Label htmlFor="ap-name">Full name</Label>
          <Input id="ap-name" value={form.name} onChange={set('name')} placeholder="e.g. Meera Joshi" aria-invalid={touched && !!errors.name} data-autofocus />
          {touched && errors.name && <p className="mt-1 text-[12px] text-alert">{errors.name}</p>}
        </div>
        <div className="col-span-2">
          <Label htmlFor="ap-age">Age</Label>
          <Input id="ap-age" inputMode="numeric" value={form.age} onChange={set('age')} placeholder="Years" aria-invalid={touched && !!errors.age} />
        </div>
        <div className="col-span-4">
          <Label>Sex</Label>
          <div className="flex h-10 rounded-md border border-line bg-surface p-0.5" role="radiogroup">
            {(['Female', 'Male', 'Other'] as Gender[]).map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={form.gender === g}
                onClick={() => setForm((f) => ({ ...f, gender: g }))}
                className={cn('flex-1 rounded-[5px] text-[13.5px] transition-colors', form.gender === g ? 'bg-brand-50 font-medium text-brand-900' : 'text-ink-2 hover:bg-paper')}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        {touched && errors.age && <p className="col-span-6 -mt-2 text-[12px] text-alert">{errors.age}</p>}
        <div className="col-span-3">
          <Label htmlFor="ap-phone">Phone</Label>
          <Input id="ap-phone" value={form.phone} onChange={set('phone')} placeholder="+91" />
        </div>
        <div className="col-span-3">
          <Label htmlFor="ap-city">City</Label>
          <Input id="ap-city" value={form.city} onChange={set('city')} />
        </div>
        <div className="col-span-6">
          <Label htmlFor="ap-cond">Existing conditions</Label>
          <Input id="ap-cond" value={form.conditions} onChange={set('conditions')} placeholder="Comma-separated, e.g. Asthma, Hypertension" />
        </div>
        <div className="col-span-6">
          <Label htmlFor="ap-all">Known allergies</Label>
          <Input id="ap-all" value={form.allergies} onChange={set('allergies')} placeholder="Comma-separated. Leave empty if none known" />
        </div>
      </form>
    </Dialog>
  )
}
