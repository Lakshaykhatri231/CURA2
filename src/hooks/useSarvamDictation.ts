import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpeechLang } from '@/types'
import { AIError, transcribe } from '@/services/ai'

interface Options<C> {
  lang: SpeechLang
  /** Called with each transcribed utterance, in the order it was spoken */
  onFinal: (text: string, context: C | undefined) => void
  /** Captured when an utterance ends (e.g. who was speaking), passed to onFinal */
  context?: () => C
}

const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
const SILENCE_MS = 750 // pause that ends an utterance
const MAX_UTTERANCE_MS = 25_000 // Sarvam's REST API takes up to 30 s
const IDLE_RESET_MS = 12_000 // drop long silent recordings
const TICK_MS = 60
const BARS = 28 // matches useAudioLevel, for the mic animation
const SILENT_BARS: number[] = Array(BARS).fill(0)

export const sarvamDictationSupported = () =>
  typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/**
 * Dictation through Sarvam speech-to-text. The microphone is recorded one
 * utterance at a time (split on natural pauses), each clip is sent to the
 * server proxy, and the text comes back in speaking order. Same shape as
 * useSpeechRecognition so the consultation screen can use either.
 */
export function useSarvamDictation<C = undefined>({ lang, onFinal, context }: Options<C>) {
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [pending, setPending] = useState(0)
  /** 0–1 microphone level, for the mic animation (one capture serves both) */
  const [level, setLevel] = useState(0)
  /** Per-band 0–1 levels, same shape as useAudioLevel().levels */
  const [levels, setLevels] = useState<number[]>(SILENT_BARS)
  const [error, setError] = useState<string | null>(null)

  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal
  const contextRef = useRef(context)
  contextRef.current = context
  const langRef = useRef(lang)
  langRef.current = lang

  const want = useRef(false)
  const starting = useRef(false)
  const session = useRef<{
    stream: MediaStream
    ctx: AudioContext
    analyser: AnalyserNode
    /** Held so the browser does not garbage-collect the mic source node */
    source: MediaStreamAudioSourceNode
    timer: number
    mime: string
  } | null>(null)
  const utt = useRef<{ rec: MediaRecorder; chunks: Blob[]; start: number; lastVoice: number; voiced: number; cutting: boolean } | null>(null)
  const floor = useRef(0.01)
  const chain = useRef<Promise<void>>(Promise.resolve())
  /** Settles when the recorder being stopped has handed over its clip */
  const stopped = useRef<Promise<void>>(Promise.resolve())
  const stoppedResolve = useRef<() => void>(() => {})

  const release = useCallback(() => {
    const s = session.current
    session.current = null
    if (!s) return
    clearInterval(s.timer)
    s.stream.getTracks().forEach((t) => t.stop())
    void s.ctx.close().catch(() => {})
    setSpeaking(false)
    setLevel(0)
    setLevels(SILENT_BARS)
  }, [])

  const upload = useCallback((blob: Blob, ctx: C | undefined) => {
    const l = langRef.current
    setPending((n) => n + 1)
    chain.current = chain.current
      .then(async () => {
        const text = await transcribe(blob, l)
        if (text) onFinalRef.current(text, ctx)
      })
      .catch((err: unknown) => {
        const status = err instanceof AIError ? err.status : 0
        setError(`Sarvam could not transcribe that: ${err instanceof Error ? err.message : 'request failed'}`)
        if (status === 401 || status === 403 || status === 503) {
          want.current = false
          if (utt.current?.rec.state === 'recording') utt.current.rec.stop()
          release()
          setListening(false)
        }
      })
      .finally(() => setPending((n) => n - 1))
  }, [release])

  const begin = useCallback(() => {
    const s = session.current
    if (!s) return
    const rec = new MediaRecorder(s.stream, s.mime ? { mimeType: s.mime } : undefined)
    const u = { rec, chunks: [] as Blob[], start: performance.now(), lastVoice: 0, voiced: 0, cutting: false }
    rec.ondataavailable = (e) => e.data.size && u.chunks.push(e.data)
    rec.onstop = () => {
      const keep = u.voiced >= 3 // at least ~180 ms of speech
      if (keep) upload(new Blob(u.chunks, { type: rec.mimeType || s.mime || 'audio/webm' }), contextRef.current?.())
      if (want.current && session.current) begin()
      else release()
      stoppedResolve.current()
    }
    utt.current = u
    rec.start()
  }, [upload, release])

  const cut = useCallback(() => {
    const u = utt.current
    if (!u || u.cutting || u.rec.state !== 'recording') return
    u.cutting = true
    stopped.current = new Promise<void>((r) => (stoppedResolve.current = r))
    u.rec.stop()
  }, [])

  const tick = useCallback(() => {
    const s = session.current
    const u = utt.current
    if (!s || !u || u.cutting) return
    const data = new Float32Array(s.analyser.fftSize)
    s.analyser.getFloatTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += v * v
    const rms = Math.sqrt(sum / data.length)
    const threshold = Math.max(0.015, floor.current * 2.8)
    const now = performance.now()
    const voice = rms > threshold
    setLevel(Math.min(1, rms * 9))
    const freq = new Uint8Array(s.analyser.frequencyBinCount)
    s.analyser.getByteFrequencyData(freq)
    const step = Math.max(1, Math.floor((freq.length * 0.6) / BARS))
    const bands: number[] = []
    for (let i = 0; i < BARS; i++) {
      let sum = 0
      for (let j = 0; j < step; j++) sum += freq[i * step + j] ?? 0
      bands.push(Math.min(1, (sum / step / 255) * 1.6))
    }
    setLevels(bands)
    if (voice) {
      u.lastVoice = now
      u.voiced++
    } else {
      // Track background noise slowly so a fan or AC does not count as speech
      floor.current = floor.current * 0.97 + rms * 0.03
    }
    setSpeaking(voice || (u.voiced > 0 && now - u.lastVoice < SILENCE_MS))
    const age = now - u.start
    if (u.voiced > 0 && now - u.lastVoice > SILENCE_MS) cut()
    else if (age > MAX_UTTERANCE_MS) cut()
    else if (u.voiced === 0 && age > IDLE_RESET_MS) cut()
  }, [cut])

  const start = useCallback(async () => {
    setError(null)
    if (!sarvamDictationSupported()) {
      setError('This browser cannot record audio. Use Chrome, Edge or Safari, or play the demo transcript.')
      return
    }
    if (session.current || starting.current) return
    starting.current = true
    want.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
      if (!want.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const ctx = new AudioContext()
      if (ctx.state === 'suspended') await ctx.resume().catch(() => {})
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      const source = ctx.createMediaStreamSource(stream)
      source.connect(analyser)
      const mime = MIME.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
      session.current = { stream, ctx, analyser, source, mime, timer: window.setInterval(() => tick(), TICK_MS) }
      setListening(true)
      begin()
    } catch (err) {
      want.current = false
      const name = err instanceof DOMException ? err.name : ''
      setError(
        name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow microphone access in the browser to dictate, or use the demo transcript.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Connect one, or use the demo transcript.'
            : 'Could not start the microphone.',
      )
      setListening(false)
    } finally {
      starting.current = false
    }
  }, [begin, tick])

  /** Stop listening. The utterance in progress is still transcribed. */
  const stop = useCallback(() => {
    want.current = false
    setListening(false)
    if (utt.current?.rec.state === 'recording') cut()
    else release()
  }, [cut, release])

  /** Resolves once every utterance spoken so far has been transcribed. */
  const flush = useCallback(async () => {
    await Promise.race([stopped.current, new Promise((r) => setTimeout(r, 3000))])
    await chain.current
  }, [])

  useEffect(
    () => () => {
      want.current = false
      if (utt.current?.rec.state === 'recording') utt.current.rec.stop()
      release()
    },
    [release],
  )

  const interim = speaking ? 'Listening…' : pending > 0 ? 'Transcribing with Sarvam…' : ''
  return {
    supported: sarvamDictationSupported(),
    listening,
    interim,
    pending,
    level,
    levels,
    error,
    start: () => void start(),
    stop,
    flush,
    clearError: () => setError(null),
  }
}
