import { useSyncExternalStore } from 'react'
import { actions, getDB } from './store'
import { medicationFlags } from './clinicalEngine'
import { appendTranscript } from './consultations'
import { deliverDemoReport } from './reports'
import { aiActive, loadAIStatus, setAIEnabled, speakWithSarvam } from './ai'
import { displayOnline } from './callSystem'
import { SAMPLE_CONSULTATION } from '@/data/sampleConsultation'

/**
 * Guided demo: walks through one OPD visit on its own, using the app's real
 * screens and buttons, and stops on each key moment with a highlight and a
 * short caption. Nothing here is a mock-up: it clicks what a doctor would click.
 * It can be paused, skipped to the next key moment, or stopped at any time.
 */

export interface Spotlight {
  selector: string
  n: number
  title: string
  body: string
}
interface State {
  active: boolean
  caption: string
  spot?: Spotlight
  /** The opening card that explains what is about to happen */
  intro?: boolean
  /** A short unnumbered notice, e.g. "Consultation started" */
  notice?: { title: string; body: string }
  /** The closing card */
  done?: boolean
  paused?: boolean
}

export const MOMENTS = 14

let state: State = { active: false, caption: '' }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
export function useGuidedDemo() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/* ---------- timing: pausable, skippable ---------- */

class Stopped extends Error {}
let run = 0
/** "Next key moment" was pressed: hurry until the next moment is on screen */
let skip = false
const tick = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** A pause in the story. Stops counting while paused; ends at once after "Next". */
async function wait(ms: number, id: number) {
  let left = ms
  while (left > 0) {
    if (id !== run) throw new Stopped()
    if (skip) return
    await tick(50)
    if (!state.paused) left -= 50
  }
  if (id !== run) throw new Stopped()
}

/** Polling for the app to catch up. Always real time, so the screen can render. */
async function waitFor<T>(get: () => T | undefined | null | false, id: number, timeout = 20_000): Promise<T> {
  let spent = 0
  for (;;) {
    if (id !== run) throw new Stopped()
    if (!state.paused) {
      if (skip && conversation) await finishConversation(id)
      const v = get()
      if (v) return v
      if ((spent += 120) > timeout) throw new Error('The demo could not find the next step')
    }
    await tick(120)
  }
}

/* ---------- sound the demo starts: tracked so it can pause with the demo ---------- */

const media = new Set<HTMLMediaElement>()
let held: HTMLMediaElement[] = []
let realPlay: HTMLMediaElement['play'] | null = null
/** Browser speech lines started during the demo that have not finished yet */
const talking = new Set<SpeechSynthesisUtterance>()
let realSpeak: SpeechSynthesis['speak'] | null = null
const hasSpeech = () => typeof speechSynthesis !== 'undefined'

function trackMedia() {
  if (hasSpeech() && !realSpeak) {
    const speak = (realSpeak = speechSynthesis.speak)
    speechSynthesis.speak = function (this: SpeechSynthesis, u: SpeechSynthesisUtterance) {
      talking.add(u)
      const done = () => talking.delete(u)
      u.addEventListener('end', done)
      u.addEventListener('error', done)
      return speak.call(this, u)
    }
  }
  if (realPlay) return
  const play = (realPlay = HTMLMediaElement.prototype.play)
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    media.add(this)
    // Something tried to start sound while the demo is paused: hold it for later
    if (state.paused) {
      held.push(this)
      return Promise.resolve()
    }
    return play.call(this)
  }
}
function untrackMedia() {
  if (realPlay) HTMLMediaElement.prototype.play = realPlay
  if (realSpeak) speechSynthesis.speak = realSpeak
  realPlay = null
  realSpeak = null
  media.clear()
  talking.clear()
  held = []
}

const soundPlaying = () =>
  talking.size > 0 || (hasSpeech() && (speechSynthesis.speaking || speechSynthesis.pending)) || [...media].some((m) => !m.paused && !m.ended)

/** Cut off any announcement the demo started (on Stop, Close or Next). */
function silenceAnnouncements() {
  if (hasSpeech() && (talking.size || speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel()
  talking.clear()
  for (const m of media) if (!m.src.includes('/sample/') && !m.paused) m.pause()
}

export function pauseGuidedDemo() {
  if (!state.active || state.paused || state.done) return
  set({ paused: true })
  for (const m of media) if (!m.paused && !m.ended) (held.push(m), m.pause())
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.pause()
}
export function resumeGuidedDemo() {
  if (!state.paused) return
  set({ paused: false })
  for (const m of held.splice(0)) if (!m.ended) void realPlay?.call(m).catch(() => {})
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.resume()
}
/** Skip ahead: ends the moment on screen, or hurries to the next one (finishing the conversation if it is playing). */
export function nextKeyMoment() {
  if (!state.active || state.done || state.intro === undefined) return
  skip = true
  if (state.paused) resumeGuidedDemo()
}

/* ---------- the conversation, which "Next" can finish at once ---------- */

let conversation: string | null = null
const demoLines = (cid: string) => getDB().consultations.find((c) => c.id === cid)?.transcript?.filter((s) => s.demo).length ?? 0

/** Stop the voices and land the rest of the sample conversation straight away. */
async function finishConversation(id: number) {
  const cid = conversation
  if (!cid) return
  conversation = null
  for (const m of media) if (m.src.includes('/sample/')) m.pause()
  await tick(200) // let a line that was just finishing land first
  if (id !== run) throw new Stopped()
  for (let i = demoLines(cid); i < SAMPLE_CONSULTATION.length; i++) {
    const line = SAMPLE_CONSULTATION[i]!
    appendTranscript(cid, { speaker: line.speaker, text: line.text, lang: 'en-IN', demo: true })
    if (line.trigger === 'nurse-report') deliverDemoReport(cid)
  }
}

/* ---------- small helpers ---------- */

const $ = (sel: string) => document.querySelector<HTMLElement>(sel)
const byText = (text: RegExp, within = 'body') =>
  [...document.querySelectorAll<HTMLElement>(`${within} button, ${within} a`)].find((b) => text.test(b.textContent ?? '') && !(b as HTMLButtonElement).disabled)

async function demoClick(find: () => HTMLElement | null | undefined, id: number) {
  const el = await waitFor(find, id)
  el.scrollIntoView({ block: 'center', behavior: skip ? 'auto' : 'smooth' })
  await wait(350, id)
  el.click()
}

/** Show one key moment. `unless`: skip it if that is already true and the element is gone (e.g. after "Next"). */
async function moment(id: number, n: number, selector: string, title: string, body: string, ms = 4600, unless?: () => boolean) {
  const el = await waitFor(() => $(selector) || (unless?.() && 'skip'), id)
  if (el === 'skip') return
  skip = false
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  await wait(300, id)
  set({ spot: { selector, n, title, body } })
  await wait(ms, id)
  set({ spot: undefined })
  await wait(250, id)
}

/**
 * "Consultation started for Ramesh Kumar Sharma, token twenty-one", in Sarvam's
 * voice. The line was voiced once with Sarvam (bulbul:v3) and ships as a file,
 * so it plays with no key and no credits. Without the file it falls back to a
 * live Sarvam call when the server has a key, and stays silent otherwise.
 */
async function sayConsultationStarted(name: string, token: number, id: number) {
  const played = await new Promise<boolean>((resolve) => {
    const a = new Audio('/sample/consultation-started.wav')
    const finish = (ok: boolean) => (clearTimeout(t), clearInterval(watch), resolve(ok))
    const t = setTimeout(() => finish(true), 9000)
    // "Next" or Stop: stop the line rather than let it run over the next steps
    const watch = setInterval(() => {
      if (skip || id !== run) (a.pause(), finish(true))
    }, 100)
    a.onended = () => finish(true)
    a.onerror = () => finish(false)
    a.play().catch(() => finish(false))
  })
  if (!played && aiActive().sarvam) await Promise.race([speakWithSarvam(`Consultation started for ${name}, token ${token}.`, 'en-IN').catch(() => {}), tick(9000)])
  if (id !== run) throw new Stopped()
}

/**
 * The call is spoken in English, then Hindi. Wait for it to begin (chime first,
 * or a Sarvam voice being fetched), then until it has been quiet for a moment,
 * so the end card never appears while the hall is still being told.
 */
async function waitForAnnouncement(id: number) {
  let spent = 0
  let quiet = 0
  let started = false
  const display = displayOnline()
  for (;;) {
    if (id !== run) throw new Stopped()
    // "Next" during the call: cut it off, but only once it has begun, so no
    // voice can start after the end card (the call starts ~1 s after the chime)
    if (skip && (started || spent > 2500)) return silenceAnnouncements()
    await tick(200)
    if (state.paused) continue
    spent += 200
    if (soundPlaying()) {
      started = true
      quiet = 0
    } else quiet += 200
    // An open waiting-room display speaks the call in its own tab, where this tab
    // cannot hear it: give it the whole announcement (English, then Hindi)
    if (!started && display && spent > 16_000) return
    // Nothing started within 6 s (sound off, or no voice on this device): carry on
    if (!started && !display && spent > 6000) return
    if (started && quiet >= 2000) return
    if (spent > 30_000) return silenceAnnouncements()
  }
}

const caption = (c: string) => set({ caption: c })

/* ---------- the visit ---------- */

/*
 * The demo never uses the AI keys. Where the server has Sarvam and Gemini keys
 * (the live site), AI is switched off while the demo runs, so it plays from saved
 * material and the built-in note engine exactly as it does without keys. It is
 * switched back on when the demo ends or stops, so real consultations still use it.
 */
const AI_OFF_FLAG = 'cura.demo.aiOff'
async function aiOffForDemo() {
  // Know whether the server has keys before deciding (the demo can start on page load)
  await loadAIStatus()
  if (!aiActive().sarvam && !aiActive().gemini) return
  try {
    localStorage.setItem(AI_OFF_FLAG, '1')
  } catch {
    /* private mode */
  }
  setAIEnabled(false)
}
function aiBackOn() {
  let off = false
  try {
    off = localStorage.getItem(AI_OFF_FLAG) === '1'
    localStorage.removeItem(AI_OFF_FLAG)
  } catch {
    /* private mode */
  }
  if (off) setAIEnabled(true)
}
// The tab was closed in the middle of a demo: put AI back on
aiBackOn()

export function stopGuidedDemo() {
  run++
  aiBackOn()
  if (state.paused) resumeGuidedDemo()
  if (state.active) {
    silenceAnnouncements()
    // Stopped mid-conversation: pause it the way the doctor would, with the mic button
    if (conversation && state.caption.startsWith('Talking')) $('[data-testid="mic-button"]')?.click()
  }
  skip = false
  conversation = null
  untrackMedia()
  set({ active: false, spot: undefined, intro: undefined, notice: undefined, done: false, paused: false, caption: '' })
}

export async function startGuidedDemo(navigate: (to: string) => void) {
  stopGuidedDemo()
  await aiOffForDemo()
  const id = ++run
  trackMedia()
  set({ active: true, spot: undefined, intro: true, notice: undefined, done: false, paused: false, caption: 'Starting' })
  try {
    await wait(5200, id)
    skip = false
    set({ intro: false, caption: 'Resetting the demo data' })
    // Start from the same morning every time
    actions.resetDemo()
    Object.keys(localStorage).filter((k) => k.startsWith('cura.asked.')).forEach((k) => localStorage.removeItem(k))
    navigate('/app')
    window.scrollTo({ top: 0 })
    await wait(900, id)

    // 1 · the queue
    caption('Today’s OPD queue')
    await moment(id, 1, 'article[aria-label^="In consultation"]', 'Token 21 is in the room', 'Ramesh Kumar Sharma has been called in. His allergy is on the card before he sits down.')

    // 2 · start the consultation
    caption('Starting the consultation')
    await demoClick(() => byText(/Start consultation/, 'article[aria-label^="In consultation"]'), id)
    await waitFor(() => $('[data-testid="live-stage"]'), id)
    const consultId = location.pathname.split('/').pop()!
    {
      const c = getDB().consultations.find((x) => x.id === consultId)
      const p = c && getDB().patients.find((x) => x.id === c.patientId)
      const name = p?.name ?? 'the patient'
      const token = c?.queueToken ?? 21
      set({ notice: { title: `Consultation started for ${name}`, body: `Token ${token}${p ? ` · ${p.age} y, ${p.gender}` : ''} · Room 3. Cura is listening from here.` } })
      await Promise.all([sayConsultationStarted(name, token, id), wait(2800, id)])
      set({ notice: undefined })
      await wait(200, id)
    }
    await moment(id, 2, '[data-testid="allergy-chip"]', 'Allergy stays in view', 'Sulfa allergy is pinned to the top of the consultation, so it is never missed while talking.', 3800)

    // 3 · ask first
    caption('Questions from his records')
    await demoClick(() => $('[data-testid="dock-ask"]'), id)
    await moment(id, 3, '[data-testid="sheet-ask"]', 'Ask first', 'Opening questions built from his last visit and pending tests, each linked to the record it came from.', 5200)

    // 4–7 · the conversation, voiced in Hinglish, with Picked up open beside the transcript
    caption('Opening Picked up beside the transcript')
    await demoClick(() => $('[data-testid="dock-insights"]'), id)
    await waitFor(() => $('[data-testid="sheet-insights"]'), id)
    await wait(900, id)
    caption('Talking in Hinglish · Picked up fills in as they speak')
    await demoClick(() => byText(/Play conversation/, '[data-testid="live-stage"]'), id)
    conversation = consultId
    const talked = () => demoLines(consultId) >= SAMPLE_CONSULTATION.length
    await moment(id, 4, '[data-offtopic]', 'Small talk is left out', 'Traffic and last night’s match are recognised as off-topic and kept out of the clinical note.', 4200)
    const corrected = () => getDB().consultations.find((c) => c.id === consultId)?.transcript?.find((s) => s.corrections?.length)
    await waitFor(() => corrected() || talked(), id, 60_000)
    await moment(id, 5, `#tline-${corrected()?.id}`, 'Live correction', '“Nahi nahi, galti se bola, 4 din”: the earlier line is corrected from 3 days to 4, and the original is kept.', 4200, talked)
    await moment(id, 6, '[data-testid="report-viewer"]', '“Cura, report kholo”', 'A voice command opens the report the nurse just sent. Low platelets show in red, NS1 negative in green.', 3600, talked)

    // 7 · what Cura picked up
    await waitFor(talked, id, 90_000)
    conversation = null
    await wait(1200, id)
    if (!$('[data-testid="sheet-insights"]')) await demoClick(() => $('[data-testid="dock-insights"]'), id)
    await moment(id, 7, '[data-testid="sheet-insights"]', 'Picked up while talking', 'Filled in live beside the transcript: symptoms, vitals, medicines and the plan, each as it was said.', 5200)

    // 8–9 · clinical notes
    caption('Writing the clinical note')
    await demoClick(() => byText(/End consultation/, '[data-testid="live-stage"] nav'), id)
    await moment(id, 8, '[data-testid="excluded-count"]', 'A structured note in seconds', 'Eight editable sections. Small talk and voice commands were left out, and the note says how many.', 4400)
    await moment(id, 9, 'section[aria-labelledby="sec-chiefComplaint"]', 'Every fact has a source', 'Each section cites the transcript line or record it came from: T4 jumps to the line, LAB opens the report.', 4600)

    // 10–11 · where a fact came from: point at it, then click it
    caption('Tracing a fact back to the conversation')
    const claim = await waitFor(() => {
      const marks = [...document.querySelectorAll<HTMLElement>('section[aria-labelledby="sec-chiefComplaint"] [data-testid="evidence-mark"]')]
      return marks.find((b) => /4 days/.test(b.textContent ?? '')) ?? marks[0]
    }, id)
    claim.scrollIntoView({ block: 'center', behavior: 'smooth' })
    await wait(500, id)
    claim.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))
    await moment(id, 10, '[data-testid="evidence-mark"].ev-mark--on + [role="tooltip"]', 'Point at a fact: see where it came from', 'Hovering “4 days” shows the line it was taken from: T3, as corrected by the patient in T4.', 4800)
    claim.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }))
    claim.click()
    await moment(id, 11, '[data-testid="notes-transcript"] li:has(.ev-quote--active), [data-testid="notes-transcript"] li.flash', 'Click it: the exact words light up', 'The transcript opens beside the note with the words the fact was built on highlighted.', 4800)
    await demoClick(() => $('[data-testid="notes-transcript-sheet"] button[aria-label^="Close"]'), id)
    await wait(500, id)

    // 12–13 · prescription
    caption('Reviewing the prescription')
    await demoClick(() => byText(/Continue to prescription/), id)
    await waitFor(() => $('[data-testid="rx-draft"]'), id)
    await moment(id, 12, 'aside[aria-label="Review checklist"]', 'Missing details block approval', 'The ORS frequency was never said, so Cura leaves it blank and will not let the prescription be signed.', 5000)
    caption('The doctor adds the ORS frequency')
    fillMissingFrequency(consultId)
    await wait(1400, id)
    await demoClick(() => byText(/Approve & sign/), id)
    await waitFor(() => $('[role="dialog"] input[type="checkbox"]'), id)
    await wait(700, id)
    for (const box of document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')) {
      if (!box.checked) box.click()
      await wait(450, id)
    }
    // the ticks above re-render the dialog: make sure every box ended up ticked
    for (const box of document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="checkbox"]')) if (!box.checked) box.click()
    await moment(id, 13, '[role="dialog"]', 'The doctor signs off', 'Nothing is final until the doctor ticks the approval. Then it is saved to the record.', 3400)
    await demoClick(() => byText(/Approve & Save/, '[role="dialog"]'), id)

    // 14 · health record sync, then the next patient
    caption('Saving to the health record')
    await waitFor(() => $('[data-testid="sync-progress"]'), id)
    await moment(id, 14, '[data-testid="sync-progress"]', 'Synced to the health record', 'An ABDM-style FHIR bundle is built, encrypted and hashed, and linked to his demo ABHA (simulated).', 5200)
    caption('Calling the next patient')
    // A "Next" pressed on the last moment must not cut the call short
    skip = false
    await demoClick(() => $('[data-testid="call-next"]'), id)
    await waitFor(() => $('[data-testid="calling-overlay"]'), id)
    caption('Token 22 announced in English and Hindi')
    await waitForAnnouncement(id)
    skip = false
    caption('Guided demo complete')
    aiBackOn()
    set({ done: true, spot: undefined, notice: undefined })
  } catch (e) {
    if (e instanceof Stopped) return
    set({ spot: undefined, caption: e instanceof Error ? e.message : 'The demo stopped' })
    await tick(3500)
    if (id === run) stopGuidedDemo()
  }
}

/** What the doctor would type into the blank frequency field. */
function fillMissingFrequency(consultationId: string) {
  const db = getDB()
  const c = db.consultations.find((x) => x.id === consultationId)
  const rx = c?.prescriptionId ? db.prescriptions.find((p) => p.id === c.prescriptionId) : undefined
  const patient = c && db.patients.find((p) => p.id === c.patientId)
  if (!rx || !patient) return
  const medications = rx.medications.map((m) => {
    if (!m.flags?.some((f) => f.level === 'missing' && f.field === 'frequency')) return m
    const next = { ...m, frequency: 'Sip through the day' }
    const carried = (m.flags ?? []).filter((f) => f.carried && f.field !== 'frequency')
    return { ...next, flags: medicationFlags(next, patient, carried) }
  })
  actions.upsertPrescription({ ...rx, medications })
}
