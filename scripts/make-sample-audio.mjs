#!/usr/bin/env node
/**
 * Voices the sample consultation (src/data/sampleConsultation.ts) with Sarvam
 * text-to-speech (Bulbul v3): one voice for the doctor, another for the
 * patient, with the pause written after each line. Writes
 *   public/sample/consultation.mp3   the whole conversation
 *   public/sample/consultation.json  when each line starts and ends
 * "Play sample" in a consultation plays this file and shows each line as it is
 * spoken.
 *
 *   npm run sample:audio
 *
 * Needs SARVAM_API_KEY in .env (read here only; it never reaches the browser).
 * Optional: SAMPLE_DOCTOR_VOICE (default kavya), SAMPLE_PATIENT_VOICE (default amit),
 * SARVAM_TTS_MODEL (default bulbul:v3). Each voiced line is cached in
 * node_modules/.cache/cura-sample, so re-running only pays for lines that changed.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { SAMPLE_CONSULTATION } from '../src/data/sampleConsultation.ts'

const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'public', 'sample')
const cacheDir = path.join(root, 'node_modules', '.cache', 'cura-sample')

/* ---------- settings ---------- */

function readEnv() {
  const env = { ...process.env }
  const file = path.join(root, '.env')
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
      if (m && !(m[1] in process.env)) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  }
  return env
}
const env = readEnv()
const KEY = env.SARVAM_API_KEY?.trim()
if (!KEY || /^(your[_-]|<|changeme|placeholder)/i.test(KEY)) {
  console.error('SARVAM_API_KEY is not set. Add it to .env (copy .env.example), then run this again.')
  process.exit(1)
}
const BASE = (env.SARVAM_BASE_URL?.trim() || 'https://api.sarvam.ai').replace(/\/$/, '')
const MODEL = env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3'
const VOICE = { Doctor: env.SAMPLE_DOCTOR_VOICE?.trim() || 'kavya', Patient: env.SAMPLE_PATIENT_VOICE?.trim() || 'amit' }
const PACE = { Doctor: 1.1, Patient: 1.0 }
const RATE = 24000
const LEAD_IN_MS = 400

/* ---------- Sarvam text-to-speech, one line at a time ---------- */

async function voice(line) {
  const body = {
    text: line.say,
    language_code: line.voiceLang ?? 'hi-IN',
    model: MODEL,
    speaker: VOICE[line.speaker],
    pace: PACE[line.speaker],
    speech_sample_rate: RATE,
    output_audio_codec: 'wav',
  }
  const id = createHash('sha1').update(JSON.stringify({ BASE, body })).digest('hex').slice(0, 16)
  const cached = path.join(cacheDir, `${id}.wav`)
  if (existsSync(cached)) return readFileSync(cached)

  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${BASE}/text-to-speech`, {
      method: 'POST',
      headers: { 'api-subscription-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
    const data = await r.json().catch(() => ({}))
    if (r.ok && data.audios?.[0]) {
      const wav = Buffer.from(data.audios[0], 'base64')
      mkdirSync(cacheDir, { recursive: true })
      writeFileSync(cached, wav)
      return wav
    }
    if ((r.status === 429 || r.status >= 500) && attempt < 4) {
      await new Promise((res) => setTimeout(res, 1500 * attempt))
      continue
    }
    const why = data?.error?.message ?? data?.message ?? JSON.stringify(data).slice(0, 300)
    throw new Error(`Sarvam text-to-speech failed (${r.status}) for "${line.text}": ${why}`)
  }
}

/* ---------- WAV in, PCM out ---------- */

function pcmOf(wav, label) {
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${label}: not a WAV file`)
  let fmt, data
  for (let o = 12; o + 8 <= wav.length; ) {
    const tag = wav.toString('ascii', o, o + 4)
    let size = wav.readUInt32LE(o + 4)
    if (tag === 'data' && (size === 0 || size === 0xffffffff || o + 8 + size > wav.length)) size = wav.length - o - 8
    if (tag === 'fmt ') fmt = { format: wav.readUInt16LE(o + 8), channels: wav.readUInt16LE(o + 10), rate: wav.readUInt32LE(o + 12), bits: wav.readUInt16LE(o + 22) }
    if (tag === 'data') { data = wav.subarray(o + 8, o + 8 + size); break }
    o += 8 + size + (size % 2)
  }
  if (!fmt || !data) throw new Error(`${label}: WAV has no fmt/data chunk`)
  if (fmt.format !== 1 || fmt.bits !== 16) throw new Error(`${label}: expected 16-bit PCM, got format ${fmt.format}, ${fmt.bits} bits`)
  let samples = new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + (data.length - (data.length % 2))))
  if (fmt.channels > 1) samples = samples.filter((_, i) => i % fmt.channels === 0)
  if (fmt.rate !== RATE) throw new Error(`${label}: expected ${RATE} Hz, got ${fmt.rate} Hz`)
  return trim(samples)
}

/** Cut the silence the voice adds at either end, keeping 40 ms, so the written pauses are the pauses. */
function trim(s) {
  const loud = (v) => Math.abs(v) > 400
  let a = 0
  let b = s.length - 1
  while (a < b && !loud(s[a])) a++
  while (b > a && !loud(s[b])) b--
  const pad = Math.round(RATE * 0.04)
  return s.subarray(Math.max(0, a - pad), Math.min(s.length, b + pad + 1))
}

function wavFile(samples) {
  const out = Buffer.alloc(44 + samples.length * 2)
  out.write('RIFF', 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write('WAVE', 8)
  out.write('fmt ', 12); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22)
  out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34)
  out.write('data', 36); out.writeUInt32LE(samples.length * 2, 40)
  Buffer.from(samples.buffer, samples.byteOffset, samples.length * 2).copy(out, 44)
  return out
}

/* ---------- build ---------- */

console.log(`Voicing ${SAMPLE_CONSULTATION.length} lines with ${MODEL} (doctor: ${VOICE.Doctor}, patient: ${VOICE.Patient})`)
const parts = []
const lines = []
let at = Math.round((LEAD_IN_MS / 1000) * RATE)
parts.push(new Int16Array(at))
for (const [i, line] of SAMPLE_CONSULTATION.entries()) {
  const label = `line ${i + 1}`
  const pcm = pcmOf(await voice(line), label)
  lines.push({ speaker: line.speaker, start: +(at / RATE).toFixed(3), end: +((at + pcm.length) / RATE).toFixed(3) })
  parts.push(pcm)
  at += pcm.length
  const gap = Math.round((line.pause / 1000) * RATE)
  parts.push(new Int16Array(gap))
  at += gap
  console.log(`  ${String(i + 1).padStart(2)}  ${line.speaker.padEnd(7)} ${(pcm.length / RATE).toFixed(1)} s  ${line.text}`)
}
const all = new Int16Array(at)
let o = 0
for (const p of parts) { all.set(p, o); o += p.length }

mkdirSync(outDir, { recursive: true })
const tmp = path.join(tmpdir(), `cura-sample-${process.pid}.wav`)
writeFileSync(tmp, wavFile(all))

let file = 'consultation.mp3'
const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', String(RATE), '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '96k', path.join(outDir, file)], { stdio: 'inherit' })
if (ff.status !== 0) {
  file = 'consultation.wav'
  writeFileSync(path.join(outDir, file), wavFile(all))
  console.warn('ffmpeg not available: wrote a WAV instead of an MP3.')
}
rmSync(tmp, { force: true })
if (file === 'consultation.mp3') rmSync(path.join(outDir, 'consultation.wav'), { force: true })

const duration = +(all.length / RATE).toFixed(3)
writeFileSync(
  path.join(outDir, 'consultation.json'),
  JSON.stringify({ file, duration, model: MODEL, voices: VOICE, lines }, null, 2) + '\n',
)
console.log(`Wrote public/sample/${file} (${Math.floor(duration / 60)}:${String(Math.round(duration % 60)).padStart(2, '0')}) and public/sample/consultation.json`)
