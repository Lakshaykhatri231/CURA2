import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpeechLang } from '@/types'

/* Minimal typings for the Web Speech API (not yet in lib.dom for all browsers) */
interface SRAlternative { transcript: string; confidence: number }
interface SRResult { isFinal: boolean; length: number; [i: number]: SRAlternative }
interface SREvent extends Event { resultIndex: number; results: { length: number; [i: number]: SRResult } }
interface SRErrorEvent extends Event { error: string }
interface SR extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SREvent) => void) | null
  onerror: ((e: SRErrorEvent) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}
type SRCtor = new () => SR

function getCtor(): SRCtor | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export const speechSupported = () => !!getCtor()

const ERROR_COPY: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. Allow microphone access in the browser to dictate, or use the demo transcript.',
  'service-not-allowed': 'Speech recognition is disabled in this browser. Use the demo transcript instead.',
  'audio-capture': 'No microphone was found. Connect one, or use the demo transcript.',
  network: 'Speech recognition needs a network connection in this browser. Check your connection and try again.',
  'language-not-supported': 'This browser cannot recognise the selected language. Try English (India).',
}

interface Options {
  lang: SpeechLang
  onFinal: (text: string) => void
}

/**
 * Continuous dictation. Browsers end recognition after silence or ~60s;
 * we transparently restart while the doctor still wants to listen.
 */
export function useSpeechRecognition({ lang, onFinal }: Options) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SR | null>(null)
  const wantRef = useRef(false)
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal

  const create = useCallback(() => {
    const Ctor = getCtor()
    if (!Ctor) return null
    const rec = new Ctor()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    rec.maxAlternatives = 1
    rec.onstart = () => setListening(true)
    rec.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!
        const text = r[0]?.transcript ?? ''
        if (r.isFinal) {
          const clean = text.trim()
          if (clean) onFinalRef.current(clean)
        } else live += text
      }
      setInterim(live.trim())
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      setError(ERROR_COPY[e.error] ?? `Speech recognition error: ${e.error}`)
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) wantRef.current = false
    }
    rec.onend = () => {
      setInterim('')
      if (wantRef.current) {
        try {
          rec.start()
          return
        } catch {
          /* fall through */
        }
      }
      setListening(false)
    }
    return rec
  }, [lang])

  const start = useCallback(() => {
    setError(null)
    if (!getCtor()) {
      setError('Speech recognition is not available in this browser. Chrome or Edge on desktop or Android support it.')
      return
    }
    wantRef.current = true
    recRef.current?.abort()
    const rec = create()
    recRef.current = rec
    try {
      rec?.start()
    } catch {
      /* already started */
    }
  }, [create])

  const stop = useCallback(() => {
    wantRef.current = false
    recRef.current?.stop()
    setListening(false)
  }, [])

  // Switching language mid-dictation restarts recognition in the new language
  useEffect(() => {
    if (!wantRef.current) return
    recRef.current?.abort()
    const rec = create()
    recRef.current = rec
    try {
      rec?.start()
    } catch {
      /* noop */
    }
  }, [create])

  useEffect(
    () => () => {
      wantRef.current = false
      recRef.current?.abort()
    },
    [],
  )

  return { supported: speechSupported(), listening, interim, error, start, stop, clearError: () => setError(null) }
}
