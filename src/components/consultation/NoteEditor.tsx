import { AlertTriangle, CircleDashed, Info } from 'lucide-react'
import type { ClinicalNote, Evidence, NoteSection, NoteSectionKey } from '@/types'
import { ProvenanceBadge } from '../Provenance'
import { EvidenceChips } from './EvidenceChips'
import { AutoTextarea } from '../ui/field'
import { cn } from '@/utils/cn'

const PLACEHOLDER: Partial<Record<NoteSectionKey, string>> = {
  chiefComplaint: 'e.g. Fever for 5 days with headache',
  examination: 'Add findings, e.g. Throat congested, chest clear, no rash',
  assessment: 'Add your provisional diagnosis or assessment',
  plan: 'Investigations / Medications / Advice, one item per line starting with •',
  followUp: 'e.g. Follow up after 2 days with reports',
}

export function needsAttention(s: NoteSection) {
  return s.provenance === 'missing' || s.provenance === 'uncertain'
}

function SectionHint({ s }: { s: NoteSection }) {
  if (!s.hint) return null
  const missing = s.provenance === 'missing'
  const info = s.provenance === 'records' || s.provenance === 'captured' || s.provenance === 'edited'
  const Icon = missing ? CircleDashed : info ? Info : AlertTriangle
  return (
    <p className={cn('mt-1.5 flex items-start gap-1.5 text-[12.5px] leading-snug', missing ? 'text-alert' : info ? 'text-muted' : 'text-warn')}>
      <Icon className="mt-[1px] size-3.5 shrink-0" aria-hidden="true" />
      {s.hint}
    </p>
  )
}

export function NoteEditor({
  note,
  onChange,
  readOnly,
  onCite,
}: {
  note: ClinicalNote
  onChange: (key: NoteSectionKey, content: string) => void
  readOnly?: boolean
  onCite?: (e: Evidence) => void
}) {
  return (
    <div className="divide-y divide-line">
      {note.sections.map((s, i) => (
        <section key={s.key} className="grid gap-2 py-5 first:pt-1 md:grid-cols-[200px_1fr] md:gap-6" aria-labelledby={`sec-${s.key}`}>
          <div className="md:pt-2">
            <div className="flex items-center gap-2 md:block">
              <span className="font-mono text-[11px] text-faint md:mb-1 md:block">{String(i + 1).padStart(2, '0')}</span>
              <h3 id={`sec-${s.key}`} className="text-[14px] font-semibold text-ink">
                {s.title}
              </h3>
            </div>
            <div className="mt-1.5">
              <ProvenanceBadge provenance={s.provenance} />
            </div>
            {!s.evidence && s.sources && s.sources.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {s.sources.map((src) => (
                  <span key={src} className="rounded-[4px] bg-info-bg px-1 py-px font-mono text-[10.5px] text-info">
                    {src}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div>
            <AutoTextarea
              value={s.content}
              readOnly={readOnly}
              onChange={(e) => onChange(s.key, e.target.value)}
              placeholder={PLACEHOLDER[s.key] ?? 'Not captured. Add if relevant.'}
              aria-label={s.title}
              className={cn(
                'min-h-[44px] whitespace-pre-wrap text-[14px]',
                s.provenance === 'missing' && !s.content && 'border-dashed border-alert-line bg-alert-bg/30',
                s.provenance === 'uncertain' && 'border-warn-line',
                readOnly && 'bg-paper',
              )}
            />
            <SectionHint s={s} />
            {s.evidence && s.evidence.length > 0 && <EvidenceChips evidence={s.evidence} onCite={onCite} />}
            {s.evidence && !s.evidence.length && s.content.trim() && s.provenance !== 'edited' && (
              <p className="mt-2 text-[11.5px] text-faint">No citation: written by the doctor.</p>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
