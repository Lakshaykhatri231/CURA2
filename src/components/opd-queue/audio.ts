// Calling a patient: one function used by the button, the shortcut and the auto-call clock.
// Chime = Web Audio two-note bell (G5 → C6). Voice = your own TTS if configured, else the browser's speechSynthesis.
import { useQueueStore } from './store';
import { displayOnline, speakCall } from '@/services/callSystem';

const pad = (n: number) => String(n).padStart(3, '0');
export const tokenLabel = (n: number) => `Token ${pad(n)}`;
export const announcementText = (token: number, name: string, room: string) => `Token ${pad(token)}. ${name}, please proceed to ${room}.`;

let audioCtx: AudioContext | null = null;
let unlocked = false;
let customSpeak: ((text: string) => Promise<boolean>) | null = null;
let customPrefetch: ((text: string) => void) | null = null;

/**
 * Optional: plug in a server TTS (Cura used Sarvam). `speak` resolves true if it played,
 * false to fall back to the browser voice. `prefetch` lets you warm the next line in advance.
 */
export function configureQueueAudio(opts: { speak?: (text: string) => Promise<boolean>; prefetch?: (text: string) => void }) {
  customSpeak = opts.speak ?? null;
  customPrefetch = opts.prefetch ?? null;
}

const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Call inside a user gesture once (useQueueRuntime does this) so later audio can play without a click. */
export function unlockAudio() {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch { /* no Web Audio */ }
  if (canSpeak() && !unlocked) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
    unlocked = true;
  }
  return audioCtx;
}

export function callNextPatient() {
  const s = useQueueStore.getState();
  const called = s.queueCallNext();
  if (!called) return null;
  const p = s.patients.find((x) => x.id === called.patientId);
  const room = s.queue.room;
  const name = p?.name ?? 'Patient';
  s.setAnnouncement({ token: called.token, name, room, at: Date.now() });
  if (s.speaker) announceAudio(called.token, name, room);
  prefetchNextAnnouncement();
  return called;
}

/** Generate the next patient's announcement in advance, so the voice starts with the chime. */
export function prefetchNextAnnouncement() {
  if (!customPrefetch) return;
  const s = useQueueStore.getState();
  const next = s.queue.entries.filter((e) => e.status === 'waiting').sort((a, b) => a.token - b.token)[0];
  const p = next && s.patients.find((x) => x.id === next.patientId);
  if (!next || !p) return;
  try { customPrefetch(announcementText(next.token, p.name, s.queue.room)); } catch { /* ignore */ }
}

function chime() {
  try {
    const ctx = unlockAudio();
    if (!ctx) return;
    const t = ctx.currentTime;
    [[784, 0], [1047, 0.28]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.9);
      o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 1);
    });
  } catch { /* audio not allowed yet */ }
}

export function announceAudio(token: number, name: string, room: string) {
  chime();
  const line = announcementText(token, name, room);
  setTimeout(() => {
    const run = customSpeak ? customSpeak(line).catch(() => false) : Promise.resolve(false);
    void run.then((ok) => { if (!ok) browserAnnounce(token, name, room); });
  }, 700);
}

function browserAnnounce(token: number, name: string, room: string) {
  try {
    if (!canSpeak()) return;
    // An open waiting-room display (/display) speaks the call itself
    if (displayOnline()) return;
    // Cura's announcement: English, then Hindi
    speakCall({ id: `call-${token}`, token, patientId: '', patientName: name, room, at: new Date().toISOString() });
  } catch { /* no speech synthesis */ }
}
