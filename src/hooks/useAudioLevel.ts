import { useEffect, useRef, useState } from 'react'

/**
 * Real microphone level meter (Web Audio AnalyserNode).
 * Returns `bars` normalised 0–1. Only runs while `active` is true, and stops
 * the microphone tracks as soon as it is not.
 */
export function useAudioLevel(active: boolean, bars = 28) {
  const [levels, setLevels] = useState<number[]>(() => Array(bars).fill(0))
  const [available, setAvailable] = useState(false)
  const frame = useRef(0)

  useEffect(() => {
    if (!active || !navigator.mediaDevices?.getUserMedia) {
      setLevels(Array(bars).fill(0))
      setAvailable(false)
      return
    }
    let stream: MediaStream | undefined
    let ctx: AudioContext | undefined
    let cancelled = false
    let last = 0

    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        ctx = new AudioContext()
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 256
        analyser.smoothingTimeConstant = 0.75
        ctx.createMediaStreamSource(s).connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)
        setAvailable(true)
        const tick = (t: number) => {
          frame.current = requestAnimationFrame(tick)
          if (t - last < 50) return
          last = t
          analyser.getByteFrequencyData(data)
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
        frame.current = requestAnimationFrame(tick)
      })
      .catch(() => setAvailable(false))

    return () => {
      cancelled = true
      cancelAnimationFrame(frame.current)
      stream?.getTracks().forEach((t) => t.stop())
      void ctx?.close()
    }
  }, [active, bars])

  return { levels, available }
}
