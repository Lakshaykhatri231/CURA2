/**
 * Voice commands addressed to Cura during a consultation.
 * A command needs the wake word ("Cura", or how speech engines often hear it)
 * so ordinary conversation never triggers one. Commands are kept in the
 * transcript for the audit trail but never reach the clinical note.
 */
import type { VoiceCommandName } from '@/types'
import { normalise } from './lexicon'

const WAKE = /(?:^|[^a-z])(cura|kura|kyura|cure a|cuora|qura|koora|kyora|curo|क्योरा|कुरा|क्यूरा)(?![a-z])/

const CLOSE = /(close|band|hata|hatao|hide|dismiss|बंद)/
const ABOUT_REPORT = /(report|reports|result|रिपोर्ट)/

export interface ParsedCommand {
  name: VoiceCommandName
  /** Optional test name the doctor asked for ("CBC report dikhao") */
  target?: string
}

export function parseVoiceCommand(text: string): ParsedCommand | undefined {
  const norm = normalise(text)
  const wake = WAKE.exec(norm)
  if (!wake) return undefined
  const rest = norm.slice(wake.index + wake[0].length)
  if (!ABOUT_REPORT.test(rest) && !CLOSE.test(rest)) return undefined
  const name: VoiceCommandName = CLOSE.test(rest) ? 'close-report' : 'open-report'
  const target = /(cbc|blood count)/.test(rest) ? 'cbc' : /(ns1|dengue)/.test(rest) ? 'dengue' : /(thyroid|tsh)/.test(rest) ? 'thyroid' : undefined
  return { name, target }
}

export const COMMAND_LABEL: Record<VoiceCommandName, string> = {
  'open-report': 'Open report',
  'close-report': 'Close report',
}

/** Shown to the doctor as examples. */
export const COMMAND_EXAMPLES = ['Cura, report kholo', 'Cura, open the latest report', 'Cura, report band karo']
