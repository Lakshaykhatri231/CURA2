import { useEffect, useRef } from 'react'

/**
 * Keyboard shortcuts for hands-busy clinical work. A USB foot pedal or a
 * clicker that sends one of these keys works the same way.
 * Shortcuts are ignored while the doctor is typing in a field.
 */
export interface Binding {
  /** e.code, optionally with "Mod+" (Ctrl or ⌘) or "Shift+" — e.g. "Space", "Mod+Enter", "KeyN" */
  combo: string
  down?: (e: KeyboardEvent) => void
  up?: (e: KeyboardEvent) => void
  /** Fire again while the key is held */
  repeat?: boolean
  /** Also fire while typing in a field (for Mod+ combos) */
  inFields?: boolean
}

export const SHORTCUTS: { keys: string[]; label: string; where: string }[] = [
  { keys: ['Space'], label: 'Start or pause listening (tap)', where: 'Consultation' },
  { keys: ['Hold Space'], label: 'Push to talk: listens while held', where: 'Consultation' },
  { keys: ['Ctrl/⌘', 'Enter'], label: 'End consultation', where: 'Consultation' },
  { keys: ['D'], label: 'Doctor is speaking', where: 'Consultation' },
  { keys: ['P'], label: 'Patient is speaking', where: 'Consultation' },
  { keys: ['Esc'], label: 'Close the open report', where: 'Consultation' },
  { keys: ['N'], label: 'Bring the next patient in', where: 'Anywhere in the workspace' },
  { keys: ['Ctrl/⌘', 'Shift', 'B'], label: 'Bring the next patient in, even while typing', where: 'Anywhere in the workspace' },
  { keys: ['?'], label: 'Show these shortcuts', where: 'Anywhere in the workspace' },
]

function typing(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null
  if (!t) return false
  return /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable
}

function matches(e: KeyboardEvent, combo: string) {
  const parts = combo.split('+')
  const code = parts.pop()!
  const mod = parts.includes('Mod')
  const shift = parts.includes('Shift')
  if (e.code !== code) return false
  if (mod !== (e.ctrlKey || e.metaKey)) return false
  if (shift !== e.shiftKey) return false
  return !e.altKey
}

export function useHotkeys(bindings: Binding[], enabled = true) {
  const ref = useRef(bindings)
  ref.current = bindings
  useEffect(() => {
    if (!enabled) return
    const handle = (type: 'down' | 'up') => (e: KeyboardEvent) => {
      for (const b of ref.current) {
        if (!matches(e, b.combo)) continue
        if (typing(e) && !b.inFields) continue
        // A focused button would also "click" on Space/Enter: let the shortcut win
        if ((e.target as HTMLElement | null)?.tagName === 'BUTTON' && /Space|Enter/.test(b.combo)) e.preventDefault()
        const fn = type === 'down' ? b.down : b.up
        if (!fn) continue
        if (type === 'down' && e.repeat && !b.repeat) {
          e.preventDefault()
          continue
        }
        e.preventDefault()
        fn(e)
      }
    }
    const down = handle('down')
    const up = handle('up')
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [enabled])
}
