import { useCallback, useEffect, useRef, useState } from 'react'
import type { Speaker } from '@/types'
import { SAMPLE_CONSULTATION } from '@/data/sampleConsultation'

/** Written by `npm run sample:audio` (scripts/make-sample-audio.mjs). */
export interface SampleTiming {
  file: string
  duration: number
  lines: { speaker: Speaker; start: number; end: number }[]
}

let timingOnce: Promise<SampleTiming | null> | null = null
function loadTiming() {
  timingOnce ??= fetch('/sample/consultation.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    // Only use audio voiced from the current script
    .then((j: SampleTiming | null) => (j && Array.isArray(j.lines) && j.lines.length === SAMPLE_CONSULTATION.length ? j : null))
    .catch(() => null)
  return timingOnce
}

/**
 * The voiced sample consultation: plays the audio and reports where it is,
 * plus a level meter from the audio itself (so the mic moves with the voices).
 * `timing` is null when no audio has been generated; the sample is then typed out.
 */
export function useSampleAudio(bars = 28) {
  const [timing, setTiming] = useState<SampleTiming | null>(null)
  const [levels, setLevels] = useState<number[]>(() => Array(bars).fill(0))
  const audio = useRef<HTMLAudioElement | null>(null)
  const graph = useRef<{ ctx: AudioContext; analyser: AnalyserNode } | null>(null)
  const frame = useRef(0)

  useEffect(() => {
    let live = true
    void loadTiming().then((t) => live && setTiming(t))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!timing) return
    const a = new Audio(`/sample/${timing.file}`)
    a.preload = 'auto'
    audio.current = a
    return () => {
      a.pause()
      cancelAnimationFrame(frame.current)
      void graph.current?.ctx.close()
      graph.current = null
      audio.current = null
    }
  }, [timing])

  const meter = useCallback(() => {
    const g = graph.current
    const a = audio.current
    if (!g || !a) return
    const data = new Uint8Array(g.analyser.frequencyBinCount)
    let last = 0
    const tick = (t: number) => {
      if (a.paused) {
        setLevels(Array(bars).fill(0))
        return
      }
      frame.current = requestAnimationFrame(tick)
      if (t - last < 50) return
      last = t
      g.analyser.getByteFrequencyData(data)
      const usable = Math.floor(data.length * 0.6)
      const step = Math.max(1, Math.floor(usable / bars))
      const next: number[] = []
      for (let i = 0; i < bars; i++) {
        let sum = 0
        for (let j = 0; j < step; j++) sum += data[i * step + j] ?? 0
        next.push(Math.min(1, (sum / step / 255) * 1.6))
      }
      setLevels(next)
    }
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(tick)
  }, [bars])

  // Keep the level meter running whenever the audio plays, however it was started
  useEffect(() => {
    const a = audio.current
    if (!a) return
    const onPlay = () => graph.current && meter()
    a.addEventListener('play', onPlay)
    return () => a.removeEventListener('play', onPlay)
  }, [timing, meter])

  /** Play from `from` seconds (or from where it stopped). */
  const play = useCallback(
    (from?: number) => {
      const a = audio.current
      if (!a) return
      if (!graph.current) {
        // A media element can feed only one graph: build it once, on the first play (a user gesture)
        const ctx = new AudioContext()
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0.75
        const src = ctx.createMediaElementSource(a)
        src.connect(analyser)
        analyser.connect(ctx.destination)
        graph.current = { ctx, analyser }
      }
      void graph.current.ctx.resume()
      if (from !== undefined) a.currentTime = from
      void a.play().then(meter).catch(() => {})
    },
    [meter],
  )

  const pause = useCallback(() => audio.current?.pause(), [])
  const time = useCallback(() => audio.current?.currentTime ?? 0, [])
  const paused = useCallback(() => audio.current?.paused ?? true, [])

  return { timing, levels, play, pause, time, paused }
}
