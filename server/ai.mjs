/**
 * Cura AI proxy: the only place API keys are used.
 *
 * The browser never sees a key. It calls these same-origin endpoints, and this
 * handler forwards the request to the provider with the key from the server's
 * environment:
 *
 *   GET  /api/ai/status  which providers are configured (no secrets)
 *   POST /api/ai/stt     raw audio body  → Sarvam speech-to-text → { transcript, language }
 *   POST /api/ai/tts     { text, lang }  → Sarvam text-to-speech → audio/wav
 *   POST /api/ai/note    { system, prompt, schema } → Gemini structured output → JSON
 *
 * With no keys set every endpoint answers 503 and the app keeps using its
 * built-in browser speech recognition and local rule-based engine.
 *
 * Runs inside the Vite dev/preview server (vite.config.ts) and as a tiny
 * standalone server in Docker (server/index.mjs). Plain Node, no dependencies.
 */


const MAX_AUDIO_BYTES = 8 * 1024 * 1024 // ~30 s of compressed speech is far smaller
const MAX_JSON_BYTES = 512 * 1024

/** Words Sarvam should expect in an Indian OPD (wake word, common drugs, tests). */
const KEYTERMS = [
  'Cura',
  'Paracetamol',
  'Metformin',
  'Amlodipine',
  'Telmisartan',
  'Atorvastatin',
  'Pantoprazole',
  'Azithromycin',
  'Amoxicillin',
  'Cetirizine',
  'Levothyroxine',
  'Ibuprofen',
  'ORS',
  'CBC',
  'Dengue NS1',
  'HbA1c',
  'BP',
]

/** @param {Record<string, string | undefined>} env */
export function readConfig(env) {
  const clean = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  // A key copied unchanged from .env.example ("your_..._here") counts as not set
  const key = (v) => {
    const k = clean(v)
    return k && !/^(your[_-]|<|changeme|placeholder|x{4,})/i.test(k) ? k : undefined
  }
  return {
    sarvamKey: key(env.SARVAM_API_KEY),
    sarvamSttModel: clean(env.SARVAM_STT_MODEL) ?? 'saaras:v4',
    // translit: Hindi comes back in Latin script ("4 din se bukhar"), which the
    // live corrections and voice commands understand. Use "codemix" or
    // "transcribe" for Devanagari.
    sarvamSttMode: clean(env.SARVAM_STT_MODE) ?? 'translit',
    sarvamTtsModel: clean(env.SARVAM_TTS_MODEL) ?? 'bulbul:v3',
    sarvamTtsSpeaker: clean(env.SARVAM_TTS_SPEAKER) ?? 'shubh',
    geminiKey: key(env.GEMINI_API_KEY),
    // Free-tier models (Gemini API pricing page, Nov 2026). The first is tried
    // first; the others are used if Google refuses it (quota, tier, retired).
    geminiModel: clean(env.GEMINI_MODEL) ?? 'gemini-3.8-flash',
    geminiFallbacks: (clean(env.GEMINI_FALLBACK_MODELS) ?? 'gemini-3.5-flash-lite,gemini-3.6-flash')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean),
    // Overridable for a corporate proxy or a local mock in tests
    sarvamUrl: (clean(env.SARVAM_BASE_URL) ?? 'https://api.sarvam.ai').replace(/\/$/, ''),
    geminiUrl: (clean(env.GEMINI_BASE_URL) ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, ''),
  }
}

/**
 * Connect-style middleware: `(req, res, next)`. Calls `next()` for anything
 * that is not an /api/ai route.
 * @param {Record<string, string | undefined>} env
 */
export function createAIHandler(env) {
  const cfg = readConfig(env)

  return async function aiHandler(req, res, next) {
    const url = new URL(req.url ?? '/', 'http://local')
    if (!url.pathname.startsWith('/api/ai/')) return next?.()
    const route = url.pathname.slice('/api/ai/'.length)
    try {
      if (route === 'status' && req.method === 'GET') {
        return send(res, 200, {
          sarvam: !!cfg.sarvamKey,
          gemini: !!cfg.geminiKey,
          models: {
            stt: cfg.sarvamKey ? cfg.sarvamSttModel : null,
            tts: cfg.sarvamKey ? cfg.sarvamTtsModel : null,
            notes: cfg.geminiKey ? cfg.geminiModel : null,
          },
        })
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' })
      if (route === 'stt') return await stt(req, res, url, cfg)
      if (route === 'tts') return await tts(req, res, cfg)
      if (route === 'note') return await note(req, res, cfg)
      return send(res, 404, { error: 'Unknown AI route' })
    } catch (err) {
      const message = err instanceof HttpError ? err.message : 'The AI request failed.'
      const status = err instanceof HttpError ? err.status : 502
      if (!(err instanceof HttpError)) console.error('[cura-ai]', err)
      if (!res.headersSent) send(res, status, { error: message })
    }
  }
}

/* ------------------------------------------------------------------ */

async function stt(req, res, url, cfg) {
  if (!cfg.sarvamKey) throw new HttpError(503, 'Sarvam is not configured (set SARVAM_API_KEY).')
  const audio = await readBody(req, MAX_AUDIO_BYTES)
  if (audio.length < 1200) return send(res, 200, { transcript: '', language: null })
  const type = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0]
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm'
  const lang = url.searchParams.get('lang')
  const english = lang === 'en-IN'

  const form = new FormData()
  form.append('file', new Blob([audio], { type }), `speech.${ext}`)
  form.append('model', cfg.sarvamSttModel)
  form.append('mode', english ? 'transcribe' : cfg.sarvamSttMode)
  form.append('language_code', english ? 'en-IN' : lang === 'hi-IN' ? 'hi-IN' : 'unknown')
  if (cfg.sarvamSttModel.startsWith('saaras:v4')) form.append('keyterms', JSON.stringify(KEYTERMS))

  const r = await fetch(`${cfg.sarvamUrl}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': cfg.sarvamKey },
    body: form,
    signal: AbortSignal.timeout(30_000),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new HttpError(r.status === 429 ? 429 : 502, providerError('Sarvam speech-to-text', r.status, data))
  return send(res, 200, { transcript: String(data.transcript ?? '').trim(), language: data.language_code ?? null })
}

async function tts(req, res, cfg) {
  if (!cfg.sarvamKey) throw new HttpError(503, 'Sarvam is not configured (set SARVAM_API_KEY).')
  const { text, lang } = JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8') || '{}')
  if (typeof text !== 'string' || !text.trim() || text.length > 500) throw new HttpError(400, 'text must be 1–500 characters.')
  const r = await fetch(`${cfg.sarvamUrl}/text-to-speech`, {
    method: 'POST',
    headers: { 'api-subscription-key': cfg.sarvamKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      language_code: lang === 'hi-IN' ? 'hi-IN' : 'en-IN',
      model: cfg.sarvamTtsModel,
      speaker: cfg.sarvamTtsSpeaker,
      pace: 0.95,
    }),
    signal: AbortSignal.timeout(20_000),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok || !Array.isArray(data.audios) || !data.audios.length) throw new HttpError(502, providerError('Sarvam text-to-speech', r.status, data))
  const wav = Buffer.from(data.audios[0], 'base64')
  res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'no-store' })
  res.end(wav)
}

async function note(req, res, cfg) {
  if (!cfg.geminiKey) throw new HttpError(503, 'Gemini is not configured (set GEMINI_API_KEY).')
  const { system, prompt, schema } = JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8') || '{}')
  if (typeof system !== 'string' || typeof prompt !== 'string' || typeof schema !== 'object' || !schema) {
    throw new HttpError(400, 'Expected { system, prompt, schema }.')
  }
  const body = (thinking) => ({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
      ...(thinking ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
    },
  })
  const call = (model, thinking) =>
    fetch(`${cfg.geminiUrl}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': cfg.geminiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body(thinking)),
      signal: AbortSignal.timeout(25_000),
    })
  // A model that hangs counts as busy, so the next one is tried
  const attempt = (model, thinking) =>
    call(model, thinking).catch((err) => {
      if (err?.name !== 'TimeoutError' && err?.name !== 'AbortError') throw err
      return new Response(JSON.stringify({ error: { message: `${model} timed out` } }), { status: 504 })
    })

  // Try the configured model, then the free-tier fallbacks if Google refuses
  // it (403 tier/permission, 404 unknown or retired model, 429 quota used up)
  // or it is busy (500/502/503/504: high demand or no answer in time).
  const models = [...new Set([cfg.geminiModel, ...cfg.geminiFallbacks])]
  let r
  let data = {}
  let usedModel = cfg.geminiModel
  for (const model of models) {
    usedModel = model
    r = await attempt(model, true)
    // Some models do not accept a thinking level; retry once without it
    if (r.status === 400) r = await attempt(model, false)
    data = await r.json().catch(() => ({}))
    if (r.ok || ![403, 404, 429, 500, 502, 503, 504].includes(r.status)) break
    console.warn(`[cura-ai] Gemini refused ${model} (${r.status}); trying the next free-tier model`)
  }
  if (!r.ok) throw new HttpError(r.status === 429 ? 429 : 502, providerError('Gemini', r.status, data))

  const cand = data.candidates?.[0]
  if (!cand) throw new HttpError(502, `Gemini returned no answer${data.promptFeedback?.blockReason ? ` (${data.promptFeedback.blockReason})` : ''}.`)
  if (cand.finishReason && cand.finishReason !== 'STOP') throw new HttpError(502, `Gemini stopped early (${cand.finishReason}).`)
  const text = (cand.content?.parts ?? [])
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .replace(/^```(?:json)?\s*|\s*```$/g, '')
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new HttpError(502, 'Gemini returned malformed JSON.')
  }
  return send(res, 200, { model: data.modelVersion ?? usedModel, result: json })
}

/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function providerError(name, status, data) {
  const msg = data?.error?.message ?? data?.message
  if (status === 401 || status === 403) return `${name} rejected the API key${msg ? ` (${String(msg).slice(0, 200)})` : ''}.`
  if (status === 429) return `${name} rate limit or quota reached. Try again shortly.`
  return `${name} error ${status}${msg ? `: ${String(msg).slice(0, 200)}` : ''}`
}

function send(res, status, json) {
  const body = JSON.stringify(json)
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(body)
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(new HttpError(413, 'Request too large.'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}
