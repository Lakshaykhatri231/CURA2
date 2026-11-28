import { AlertTriangle, CircleDashed, Database, Mic, PencilLine, ShieldAlert, HelpCircle } from 'lucide-react'
import type { MedicationFlag, NoteProvenance } from '@/types'
import { Badge } from './ui/badge'
import { cn } from '@/utils/cn'

const MAP: Record<NoteProvenance, { label: string; tone: 'ok' | 'brand' | 'warn' | 'alert' | 'info' | 'neutral'; Icon: typeof Mic }> = {
  captured: { label: 'From consultation', tone: 'brand', Icon: Mic },
  records: { label: 'From records', tone: 'info', Icon: Database },
  missing: { label: 'Missing', tone: 'alert', Icon: CircleDashed },
  uncertain: { label: 'Needs review', tone: 'warn', Icon: AlertTriangle },
  edited: { label: 'Edited by doctor', tone: 'neutral', Icon: PencilLine },
}

export function ProvenanceBadge({ provenance }: { provenance: NoteProvenance }) {
  const { label, tone, Icon } = MAP[provenance]
  return (
    <Badge tone={tone} size="sm">
      <Icon />
      {label}
    </Badge>
  )
}

const FLAG_STYLE: Record<MedicationFlag['level'], { cls: string; Icon: typeof Mic; label: string }> = {
  alert: { cls: 'text-alert', Icon: ShieldAlert, label: 'Safety alert' },
  missing: { cls: 'text-alert', Icon: CircleDashed, label: 'Missing' },
  uncertain: { cls: 'text-warn', Icon: HelpCircle, label: 'Confirm' },
}

export function FlagLine({ level, message, className }: { level: MedicationFlag['level']; message: string; className?: string }) {
  const { cls, Icon, label } = FLAG_STYLE[level]
  return (
    <div className={cn('flex items-start gap-1.5 text-[12.5px] leading-snug', cls, className)}>
      <Icon className="mt-[1px] size-3.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="sr-only">{label}: </span>
        {message}
      </span>
    </div>
  )
}
