# Cura — Voice-first Clinical Intelligence Assistant

> **Just bolo.** Cura handles the paperwork. *(“Bolo” is Hindi for “speak”.)*

> Built for **Build for Bharat — Round 2** (Theme: **Healthcare access**)

Cura is an AI-powered clinical intelligence assistant that lets doctors and nurses access, manage and document patient information through natural conversation, in Hindi, English or supported regional languages.

---

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API keys are needed: the app starts on its main screen, and the features that use a key say **key not set** and fall back to browser speech recognition and the local note engine. No real keys are committed to this repository. To use another port or turn on Sarvam and Gemini, copy `.env.example` to `.env` (it lists every variable) and edit it.

Press **Start guided demo** on the Overview screen (or in the sidebar) to watch one full OPD visit play out on its own, with the 14 key moments highlighted.

Local development (Node 20+):

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # type-check + production build
```

### Optional: Sarvam and Gemini

Cura runs fully without keys; the sidebar shows **key not set** for each provider that has none. To use the AI providers, copy `.env.example` to `.env` and replace the placeholder keys with your own (`.env` is git-ignored; never commit real keys):

```bash
SARVAM_API_KEY=...   # https://dashboard.sarvam.ai
GEMINI_API_KEY=...   # https://aistudio.google.com/apikey
```

Restart `npm run dev` (or `docker compose up --build`). The sidebar's **AI engines** block shows what is connected and has a switch to fall back to the local engine.

| Provider | Used for | Falls back to |
|---|---|---|
| **Sarvam** `saaras:v4` | Live mic speech-to-text, tuned for Hindi/Hinglish (returned in Latin script so live corrections and *"Cura, report kholo"* keep working) | Browser speech recognition |
| **Sarvam** `bulbul:v3` | Token-call announcements in Indian English and Hindi | Browser voices |
| **Gemini** `gemini-3.8-flash` (free tier; falls back to `gemini-3.5-flash-lite`, then `gemini-3.6-flash`) | Drafting the clinical note as structured JSON, with a transcript line cited for every statement | Local rule-based engine |

**Keys never reach the browser.** The app calls same-origin `/api/ai/*`; a small proxy (`server/ai.mjs`, no dependencies) adds the key on the server. In development it runs inside Vite; in Docker it is the separate `api` service. Only the minimum is sent: Gemini gets age, sex, conditions, allergies, current medicines and the clinical lines of the transcript, never the patient's name, phone or health ID, and never small talk or voice commands.

**Gemini's draft is checked before it is shown:** citations to lines that do not exist or were left out are dropped; a section with no valid citation is flagged; an assessment the doctor did not dictate is flagged; a medicine that was never said and has no source line is left out; a medicine the doctor said to avoid or stop is moved to precautions; report values and medical history always come from the records, not the model. If Gemini fails, the local draft is used and the screen says so.

> **Voice input** uses the browser's Web Speech API, which works in **Chrome and Edge** (desktop and Android). Use `localhost` or HTTPS so the microphone is allowed. In browsers without speech recognition, the consultation screen offers a clearly labelled **demo mode** that types out a sample Hinglish consultation. It is never presented as a recording.

## The demo journey

Open two extra tabs from the sidebar's **Clinic devices · simulated** section: the **Waiting-room display** (`/display`, click *Enable sound*) and the **Nurse station** (`/nurse`).

1. **Homepage**: click **Enter Cura**.
2. **Overview → Today's OPD queue**: token 21, *Ramesh Kumar Sharma*, has been called in. Click **Start consultation**.
3. **Start with these**: questions suggested from his last visit and records (*"Did you get the CBC and dengue NS1 done? How are the platelet and WBC counts?"*), each citing its source. **Current treatment** shows what he is on and for how long.
4. **Consult**: one mic button with a pulse that follows your voice. `Space` starts/pauses, **hold `Space`** for push-to-talk, `D`/`P` switch speaker. Or click **Play demo transcript**. In the demo:
   - small talk (*"traffic bahut tha, match dekha"*) is tagged **Off-topic · left out of notes**;
   - the patient says *"pichle 3 din se bukhar"*, then *"nahi nahi, galti se bola, 4 din"*, and line T4 is **auto-corrected** to ~~3 din~~ → **4 din** (with Undo);
   - the doctor asks the sister for the report, the nurse hands it over, and **"Cura, report kholo"** opens it: low platelets in red, NS1 negative in green. **"Cura, report band karo"** closes it.
   - You can also send a report live from the **Nurse station** tab.
5. **End consultation** (`Ctrl/⌘ + Enter`). A **30-second countdown** to call the next patient starts (Call now / Hold / Cancel).
6. **Clinical notes**: eight editable sections. Every fact carries **evidence chips**: `T4` jumps to the transcript line, `LAB-…` opens the report, `RX-…` the past prescription. The header shows what was left out.
7. **Prescription review**: keywords highlighted (**red** = needs attention, **green** = sign of recovery), key findings, and the evidence behind the diagnosis. Missing details block approval and are never filled in (the demo leaves ORS frequency for you to add).
8. **Approve & Save**: the record is saved and an **ABDM-style sync (simulated)** runs: bundle, AES-GCM encryption, SHA-256 hash, demo ABHA link, acknowledgement. See every synced record and its FHIR JSON under **Health Records**.
9. When the countdown ends, Cura **calls token 22** with an animation, a chime and a spoken announcement (English + Hindi), and the waiting-room display updates. `N` brings the next patient at any time.

Press `?` in the workspace for all keyboard shortcuts.

Everything persists in `localStorage`. Use **Reset demo data** in the sidebar to start over.

## How it works

| Layer | Implementation |
|---|---|
| UI | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn-style primitives (`cva`), Framer Motion, Lucide, Recharts |
| Speech → text | Sarvam `saaras:v4` when a key is set (`src/hooks/useSarvamDictation.ts`: utterances split on pauses, sent in order through the proxy); otherwise the Web Speech API (`en-IN`, `hi-IN`) with auto-restart |
| AI proxy | `server/ai.mjs`: `/api/ai/status`, `/stt`, `/tts`, `/note`. Holds the Sarvam and Gemini keys server-side; runs in Vite during development and as the `api` container in Docker |
| Clinical structuring | `src/services/clinicalEngine.ts`: a deterministic, rule-based extractor with an English/Hinglish/Devanagari lexicon. It reports only what was said or what is on record and flags the rest. With a key, `src/services/aiNotes.ts` asks Gemini for the note and checks every citation against the transcript |
| History Q&A | `src/services/historyAssistant.ts`: intent parsing over the selected patient's records only, returning the source record IDs it used |
| Records | `src/services/store.ts`: a local-first store in `localStorage`, scoped by patient; other tabs (display, nurse station) stay in sync through `storage` events |
| Queue & calling | `src/services/queue.ts`, `src/services/callSystem.ts`: today's tokens, the 30 s auto-call, chime + speech announcement, `BroadcastChannel` to the display, optional POST to real hardware (`VITE_CALL_SYSTEM_URL`) |
| Live corrections | `src/services/corrections.ts`: a restated value with a cue (*"nahi nahi"*, *"sorry"*, *"actually"*) patches the earlier line, keeping the original |
| Voice commands | `src/services/voiceCommands.ts`: wake word *"Cura"* + open/close report; commands are kept for audit but never enter the note |
| Evidence | `clinicalEngine.ts` records a citation (transcript line or record ID) for every extracted fact |
| Visit briefing | `src/services/visitBriefing.ts`: opening questions and current treatment from the record |
| Highlighting | `src/services/highlight.ts`: red/green/bold clinical keywords, on screen, in print and in the PDF |
| Health record sync | `src/services/healthSync.ts`: **simulated** ABDM-style FHIR bundle, real WebCrypto encryption and hashing, local acknowledgement log |
| PDF | `src/services/pdf.ts`: vector PDF via jsPDF |
| Serving | Multi-stage Docker build → nginx on port 3000 with SPA fallback; `/api/ai/*` forwarded to the `api` container |

```
src/
  components/   UI primitives (ui/), consultation panels, charts, timeline
  pages/        Home, Overview, Patients, Profile, Consultation, Prescription review, Final prescription
  layouts/      Workspace shell
  hooks/        useSpeechRecognition, useAudioLevel
  services/     store, clinical engine, history assistant, consultation workflow, PDF
  data/         fictional seed records, sample consultation
  types/        domain model
```

**Simulations are labelled.** The waiting-room display, nurse station and national health-record sync are simulated in the browser. Cura is **not** connected to ABDM, NHA or any government system, and the ABHA numbers are fictional. Without `VITE_CALL_SYSTEM_URL`, no hospital hardware is contacted.

**External AI is opt-in.** Without keys nothing leaves the browser except the optional hardware call. With keys, audio goes to Sarvam and the clinical lines of the transcript go to Gemini, as shown on the consultation screen. The History assistant stays local.

**Safety by design:** notes are editable section by section. Prescriptions stay labelled as drafts until the doctor explicitly approves them. Missing or uncertain medication details block or flag approval. Allergies are cross-checked. History answers cite their source records. All data is fictional and labelled as such.

---

## The Problem

In Indian hospitals and clinics, doctors and nurses lose valuable time navigating patient information scattered across previous prescriptions, lab reports, diagnoses and consultation notes.

- A significant amount of medical documentation is still maintained through **handwritten notes and paper-based records**, making information difficult to organise, retrieve and share across departments.
- Doctors must piece together a patient's medical history before making decisions, while also manually documenting symptoms and treatment plans.
- Nurses repeatedly record vitals, observations and medication updates.
- In busy clinical settings, documentation and administrative work can consume an estimated **20–30% of a healthcare professional's working time**.

This fragmented process slows healthcare delivery, reduces the time available for patients and increases the possibility of important details being missed.

## Who Has It, Where and How Often

- **Who:** Doctors and nurses
- **Where:** OPDs, wards and clinics across India
- **How often:** Throughout the day: whenever a patient visits, a doctor reviews their history, or a nurse records a new observation.

In a busy OPD handling 25–30 patients daily, even saving **2–3 minutes per patient** can return **over an hour** to clinical care.

## The Voice-first Product

**For doctors**
- Speak with patients during consultations while Cura captures the conversation and automatically converts it into **structured clinical notes, prescription drafts and follow-up instructions** for the doctor's review and approval.
- Request concise **summaries of previous consultations**.
- Ask questions about a patient's medical history and retrieve specific information about past diagnoses, prescriptions and lab reports by voice. For example:
  > *"How has this patient's blood pressure changed over the last six months?"*

**For nurses**
- Verbally record patient **vitals, symptoms, observations and medication updates** in Hindi, English or supported regional languages.

**For everyone**
- All information is organised into **continuously updated digital patient records**, accessible to authorised healthcare professionals whenever needed.

### Expected Impact

| Metric | Target |
|---|---|
| Routine documentation time | ↓ ~20–30% |
| Time spent searching for patient information | ↓ ~30–40% |
| Time saved per doctor per working day | ~2–3 hours |
| Additional consultations possible | Up to 4 per day, without extending working hours |

## Why Voice Comes First

Doctors and nurses already spend their time speaking with patients and moving between clinical tasks. Typing or navigating multiple screens interrupts that workflow. Speaking lets them ask questions, dictate updates and document consultations naturally, in the language they are comfortable using.

The interface is designed around **spoken commands and responses**, not a keyboard-first app with voice added later.

---

## Hackathon Context: Build for Bharat, Round 2

**Brief:** Build a working voice-first prototype for India. One core flow that works end to end. Not a full product.

> The main task in your product is done by speaking. Think of something people in India do today by typing, tapping or filling forms, and make it work by voice.

**Themes (pick one):** Public infrastructure and civic services · **Healthcare access** · Inclusive education · Livelihoods and small business · Everyday access for all

### Key Dates

| Date | Event |
|---|---|
| 25 Nov | Masterclass: From idea to prototype |
| 27 Nov | Round 2 starts |
| 29 Nov | R1 activities close |
| **30 Nov, 11:59 pm** | **Build submission closes** (one submission per team, final once verified) |
| 2 Dec | R2 results · Finale shortlist |
| 13 Dec | Finale on campus |

Round 3 continues developing the same idea built in Round 2.

### Submission Requirements

#### 1. Code on GitHub
- [ ] Repository is **public** (until Round 3 ends if shortlisted; otherwise at least until R2 results).
- [ ] Includes a **`docker-compose.yml`**: the app must start with a single `docker compose up`.
- [ ] App is exposed on a port in `docker-compose.yml` (e.g. `ports: - 3000:3000`), and that port shows **the app**, not a default server page.
- [ ] App starts and shows its main screen **without any secret keys** and **without a `.env` file**. Features needing a key should show a "key not set" message.
- [ ] A **`.env.example`** lists every environment variable with placeholder values. **Never commit real keys.**
- [ ] **~300+ lines of original code** written during the hackathon. A starter template with only small changes will not pass.
- [ ] Any tech stack is allowed, as long as it runs with Docker Compose.

#### 2. Demo Video on YouTube
- [ ] **Public or unlisted**, **3 minutes or less**.
- [ ] Shows the product working (voice input by end users).
- Vimeo and Google Drive links are rejected.

#### 3. Pitch Deck (PDF)
At most **30 pages / 10 MB**. Only the **text** is read, not images, so key points must be written as text. Cover:
- [ ] **Problem and solution:** who has the problem and how the product solves it
- [ ] **Who it is for:** the users and how many of them there could be (addressable market)
- [ ] **What it depends on:** voice tools, AI models, APIs and other third-party services, with their cost or availability risks and what happens if they get costly or stop working
- [ ] **Launch plan:** how to reach the first users and grow (go-to-market)

#### 4. Live Link (optional)
- A public URL showing the same prototype as the repo, reachable during evaluation and not behind a login. Self-hosted. It earns a small bonus if it works and never counts against you.

### Submission Notes
- After Submit, links and deck are checked within about a minute. If something fails (e.g. repo not public, video private or too long), the submission goes back to draft and the submitter is emailed so it can be fixed before the deadline.
- Once verified, the submission **cannot be changed**.
- A draft that is never submitted is submitted automatically at the deadline.

> **Tip:** Before submitting, have a friend clone the repo from GitHub and run `docker compose up`. If it works for them, it will work for the evaluators.
