/**
 * Hospital call system adapter.
 *
 * In a clinic this would drive the token display and PA speakers. The
 * prototype ships two outputs:
 *   1. The on-screen waiting-room display (/display), kept in sync across
 *      tabs and screens through localStorage + BroadcastChannel, with a chime
 *      and a spoken announcement (Web Speech synthesis).
 *   2. Optional real hardware: if VITE_CALL_SYSTEM_URL is set at build time,
 *      every call is also POSTed there as JSON for a display/PA controller.
 */
import type { CallEvent } from '@/types'
import { aiActive, speakWithSarvam } from './ai'

const HARDWARE_URL = (import.meta.env.VITE_CALL_SYSTEM_URL as string | undefined)?.trim() || undefined
const CHANNEL = 'cura-calls'

export const callSystemStatus = HARDWARE_URL
  ? { connected: true, label: `Hardware endpoint: ${HARDWARE_URL}` }
  : { connected: false, label: 'Hardware not connected. Using the on-screen waiting-room display (simulated).' }

let channel: BroadcastChannel | undefined
function getChannel() {
  if (typeof BroadcastChannel === 'undefined') return undefined
  channel ??= new BroadcastChannel(CHANNEL)
  return channel
}

type Message = { type: 'call'; call: CallEvent } | { type: 'display-alive'; at: number }

let lastDisplaySeen = 0
if (typeof window !== 'undefined') {
  getChannel()?.addEventListener('message', (e: MessageEvent<Message>) => {
    if (e.data?.type === 'display-alive') lastDisplaySeen = e.data.at
  })
}

/** Is a waiting-room display open somewhere (another tab or screen)? It announces calls itself. */
export function displayOnline() {
  return Date.now() - lastDisplaySeen < 6000
}

/** The display board calls this every few seconds. */
export function announceDisplayPresence() {
  getChannel()?.postMessage({ type: 'display-alive', at: Date.now() } satisfies Message)
}

/** Push a call to every listener (other tabs, the display board, hardware). */
export function broadcastCall(call: CallEvent) {
  getChannel()?.postMessage({ type: 'call', call } satisfies Message)
  if (HARDWARE_URL) {
    void fetch(HARDWARE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'call-token', token: call.token, room: call.room, patient: call.patientName, at: call.at }),
    }).catch(() => {
      /* hardware offline: the on-screen display still shows the call */
    })
  }
}

export function onCall(cb: (call: CallEvent) => void) {
  const ch = getChannel()
  if (!ch) return () => {}
  const handler = (e: MessageEvent<Message>) => {
    if (e.data?.type === 'call') cb(e.data.call)
  }
  ch.addEventListener('message', handler)
  return () => ch.removeEventListener('message', handler)
}

/** Two-tone "ding-dong" like a token display, via Web Audio. */
export function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const tone = (freq: number, start: number, dur: number) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, ctx.currentTime + start)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + start)
      o.stop(ctx.currentTime + start + dur + 0.05)
    }
    tone(880, 0, 0.6)
    tone(660, 0.45, 0.9)
    setTimeout(() => void ctx.close(), 1800)
  } catch {
    /* audio blocked until the page has had a user gesture */
  }
}

/** Spoken announcement in English, then Hindi. */
export function speakCall(call: CallEvent) {
  const first = call.patientName.split(' ')[0]
  const lines: [string, 'en-IN' | 'hi-IN'][] = [
    [`Token number ${call.token}. ${call.patientName}, please proceed to ${call.room}.`, 'en-IN'],
    [`टोकन नंबर ${call.token}. ${first} जी, कृपया ${call.room.replace('OPD Room', 'ओपीडी कमरा')} में आइए।`, 'hi-IN'],
  ]
  // Sarvam's Indian voices when the server has a key; the browser's voices otherwise
  if (aiActive().sarvam) {
    void (async () => {
      try {
        for (const [text, lang] of lines) await speakWithSarvam(text, lang)
      } catch {
        speakWithBrowser(lines)
      }
    })()
    return
  }
  speakWithBrowser(lines)
}

function speakWithBrowser(lines: [string, string][]) {
  if (typeof speechSynthesis === 'undefined') return
  speechSynthesis.cancel()
  const voices = speechSynthesis.getVoices()
  for (const [text, lang] of lines) {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = 0.95
    const v = voices.find((x) => x.lang === lang) ?? voices.find((x) => x.lang.startsWith(lang.slice(0, 2)))
    if (v) u.voice = v
    speechSynthesis.speak(u)
  }
}
