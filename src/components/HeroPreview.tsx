import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Database, Mic } from 'lucide-react'
import { cn } from '@/utils/cn'

const LINES = [
  { who: 'Doctor', text: 'Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai.' },
  { who: 'Doctor', text: 'Pehle paracetamol prescribe ki thi, but fever abhi bhi aa raha hai.' },
  { who: 'Doctor', text: 'Temperature 101.4, BP 136 by 86. CBC aur dengue NS1 karwa lijiye.' },
]

const FIELDS = [
  { at: 1, label: 'Chief complaint', value: 'Fever for 5 days, with headache and weakness', src: 'consult' },
  { at: 2, label: 'History', value: 'Paracetamol 650 mg TDS × 3 days on record. Fever persists.', src: 'records' },
  { at: 3, label: 'Examination', value: 'Temp 101.4°F · BP 136/86 mmHg', src: 'consult' },
  { at: 3, label: 'Investigations', value: 'CBC · Dengue NS1 antigen', src: 'consult' },
] as const

const BARS = 30

/** An illustration of the consultation screen (marketing preview, not a live recording). */
export function HeroPreview() {
  const [step, setStep] = useState(0)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % 6), 1900)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 110)
    return () => clearInterval(id)
  }, [])

  const visible = Math.min(step, 3)
  const listening = step > 0 && step < 4

  return (
    <div className="relative" aria-label="Preview of the Cura consultation screen" role="img">
      <div className="absolute -inset-x-6 -inset-y-8 -z-10 rounded-[28px] bg-[radial-gradient(60%_60%_at_60%_40%,var(--color-brand-100),transparent_70%)] opacity-70" />
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
        {/* window chrome */}
        <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
          </div>
          <div className="text-[11px] font-medium text-muted">Consultation · Ramesh K. Sharma · CUR-24017</div>
          <span className="text-[10.5px] text-faint">Preview</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1.08fr_1fr]">
          {/* Live column */}
          <div className="border-b border-line p-5 sm:border-b-0 sm:border-r">
            <div className="mb-4 flex items-center justify-between">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors', listening ? 'bg-alert-bg text-rec' : 'bg-sunken text-muted')}>
                <span className={cn('size-1.5 rounded-full', listening ? 'animate-pulse bg-rec' : 'bg-faint')} />
                {listening ? 'Listening' : step >= 4 ? 'Notes ready' : 'Ready'}
              </span>
              <span className="text-[11px] text-muted">Hinglish · en-IN</span>
            </div>

            <div className="mb-4 flex items-center gap-4">
              <span className={cn('relative inline-flex size-12 shrink-0 items-center justify-center rounded-full text-paper transition-colors', listening ? 'bg-brand' : 'bg-brand-700')}>
                {listening && <span className="absolute inset-0 animate-ping rounded-full bg-brand/25" />}
                <Mic className="relative size-5" />
              </span>
              <div className="flex h-10 flex-1 items-center gap-[3px]">
                {Array.from({ length: BARS }).map((_, i) => {
                  const wave = Math.abs(Math.sin((i + tick) * 0.55) * Math.cos((i - tick) * 0.21))
                  return (
                    <span
                      key={i}
                      className={cn('w-[3px] rounded-full transition-[height] duration-100', listening ? 'bg-brand-500' : 'bg-line-strong')}
                      style={{ height: listening ? 4 + wave * 30 : 3 }}
                    />
                  )
                })}
              </div>
            </div>

            <div className="min-h-[150px] space-y-2.5">
              <AnimatePresence initial={false}>
                {LINES.slice(0, visible).map((l) => (
                  <motion.p
                    key={l.text}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="text-[13px] leading-relaxed text-ink"
                  >
                    <span className="mr-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-brand-700">{l.who}</span>
                    {l.text}
                  </motion.p>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Structured column */}
          <div className="bg-paper/60 p-5">
            <div className="eyebrow mb-3 !text-[10px]">Clinical note · draft</div>
            <div className="space-y-3">
              {FIELDS.map((f) => {
                const on = step >= f.at && step < 6
                return (
                  <div key={f.label} className="relative">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-muted">{f.label}</span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded px-1 py-px text-[9.5px] font-medium transition-opacity duration-500',
                          f.src === 'records' ? 'bg-info-bg text-info' : 'bg-brand-50 text-brand-700',
                          on ? 'opacity-100' : 'opacity-0',
                        )}
                      >
                        {f.src === 'records' ? <Database className="size-2.5" /> : <Mic className="size-2.5" />}
                        {f.src === 'records' ? 'Records' : 'Consultation'}
                      </span>
                    </div>
                    <div className="relative h-[46px] overflow-hidden rounded-md border border-line bg-surface px-2.5 py-1.5">
                      <motion.div animate={{ opacity: on ? 1 : 0, y: on ? 0 : 4 }} transition={{ duration: 0.4 }} className="text-[12px] leading-snug text-ink">
                        {f.value}
                      </motion.div>
                      {!on && <div className="absolute inset-x-2.5 top-3 h-2 rounded bg-sunken" />}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className={cn('mt-4 flex items-center justify-between rounded-md border border-dashed px-3 py-2 text-[11.5px] transition-colors duration-500', step >= 4 ? 'border-brand-200 bg-brand-50 text-brand-900' : 'border-line text-faint')}>
              <span>Prescription draft · awaiting approval</span>
              <span className="font-medium">Review →</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
