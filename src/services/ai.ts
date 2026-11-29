/**
 * Client for Cura's AI proxy (server/ai.mjs). The browser never holds an API
 * key: it calls same-origin /api/ai/* endpoints, and the server adds the key.
 * When the proxy or a key is missing, every function here reports "off" and
 * the app falls back to browser speech recognition and the local engine.
 */
import { useSyncExternalStore } from 'react'

export interface AIStatus {
  /** Proxy answered */
  reachable: boolean
  sarvam: boolean
  gemini: boolean
  models: { stt: string | null; tts: string | null; notes: string | null }
}

const OFF: AIStatus = { reachable: false, sarvam: false, gemini: false, models: { stt: null, tts: null, notes: null } }
const PREF_KEY = 'cura.ai.enabled'

let status: AIStatus = OFF
let enabled = typeof localStorage === 'undefined' || localStorage.getItem(PREF_KEY) !== 'off'
let loading: Promise<AIStatus> | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function loadAIStatus(force = false): Promise<AIStatus> {
  if (loading && !force) return loading
  loading = fetch('/api/ai/status', { headers: { Accept: 'application/json' } })
    .then(async (r) => {
      const ct = r.headers.get('content-type') ?? ''
      if (!r.ok || !ct.includes('json')) return OFF
      const j = (await r.json()) as Omit<AIStatus, 'reachable'>
      return { reachable: true, sarvam: !!j.sarvam, gemini: !!j.gemini, models: j.models ?? OFF.models }
    })
    .catch(() => OFF)
    .then((s) => {
      status = s
      emit()
      return s
    })
  return loading
}

/** What is usable right now (configured on the server and switched on here). */
export function aiActive() {
  return { sarvam: enabled && status.sarvam, gemini: enabled && status.gemini }
}

export function setAIEnabled(on: boolean) {
  enabled = on
  try {
    localStorage.setItem(PREF_KEY, on ? 'on' : 'off')
  } catch {
    /* private mode */
  }
  emit()
}

interface Snapshot {
  status: AIStatus
  enabled: boolean
  sarvam: boolean
  gemini: boolean
}
let snap: Snapshot = { status, enabled, sarvam: false, gemini: false }
function getSnapshot(): Snapshot {
  const a = aiActive()
  if (snap.status !== status || snap.enabled !== enabled || snap.sarvam !== a.sarvam || snap.gemini !== a.gemini) {
    snap = { status, enabled, ...a }
  }
  return snap
}

export function useAI(): Snapshot {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      void loadAIStatus()
      return () => listeners.delete(cb)
    },
    getSnapshot,
    getSnapshot,
  )
}

async function errorOf(r: Response) {
  try {
    const j = (await r.json()) as { error?: string }
    return j.error ?? `HTTP ${r.status}`
  } catch {
    return `HTTP ${r.status}`
  }
}

export class AIError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Sarvam speech-to-text for one utterance (under 30 s). */
export async function transcribe(audio: Blob, lang: string): Promise<string> {
  const r = await fetch(`/api/ai/stt?lang=${encodeURIComponent(lang)}`, {
    method: 'POST',
    headers: { 'Content-Type': audio.type || 'audio/webm' },
    body: audio,
  })
  if (!r.ok) throw new AIError(await errorOf(r), r.status)
  const j = (await r.json()) as { transcript?: string }
  return (j.transcript ?? '').trim()
}

/** Sarvam text-to-speech. Resolves once playback ends. */
export async function speakWithSarvam(text: string, lang: 'en-IN' | 'hi-IN'): Promise<void> {
  const r = await fetch('/api/ai/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang }),
  })
  if (!r.ok) throw new AIError(await errorOf(r), r.status)
  const url = URL.createObjectURL(await r.blob())
  try {
    const el = new Audio(url)
    await new Promise<void>((resolve, reject) => {
      el.onended = () => resolve()
      el.onerror = () => reject(new Error('Audio playback failed'))
      el.play().catch(reject)
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Gemini structured output: returns the parsed JSON matching `schema`. */
export async function geminiJSON<T>(system: string, prompt: string, schema: object, timeoutMs = 50_000): Promise<{ model: string; result: T }> {
  const r = await fetch('/api/ai/note', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, prompt, schema }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!r.ok) throw new AIError(await errorOf(r), r.status)
  return (await r.json()) as { model: string; result: T }
}

// Ask the server once at start-up so every page (incl. the display board) knows
if (typeof window !== 'undefined') void loadAIStatus()
