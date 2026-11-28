# Cura — Voice-first Clinical Intelligence Assistant

> Built for **Build for Bharat — Round 2** (Theme: **Healthcare access**)

Cura is an AI-powered clinical intelligence assistant that lets doctors and nurses access, manage and document patient information through natural conversation, in Hindi, English or supported regional languages.

---

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API keys are needed. To use another port, copy `.env.example` to `.env` and change `CURA_PORT`.

Local development (Node 20+):

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # type-check + production build
```

> **Voice input** uses the browser's Web Speech API, which works in **Chrome and Edge** (desktop and Android). Use `localhost` or HTTPS so the microphone is allowed. In browsers without speech recognition, the consultation screen offers a clearly labelled **demo mode** that types out a sample Hinglish consultation. It is never presented as a recording.

## The demo journey

1. **Homepage**: click **Enter Cura**.
2. **Patients**: open *Ramesh Kumar Sharma* (58 y, hypertension + diabetes, sulfa allergy).
3. **Ask about his history**: e.g. *"Show me the patient's blood pressure trend over the last six months"* or *"Compare the last two blood reports"*. Type it, or click the mic and say it. Answers include charts, tables and the source records.
4. **Start Consultation**: click the mic (or press Space) and speak in English, Hinglish or Hindi, or use **Play demo transcript**. Try: *"Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai. Pehle paracetamol prescribe ki thi, but fever abhi bhi aa raha hai."*
5. Watch **Clinical information** pick out symptoms, vitals, medications, tests and follow-up live.
6. **End consultation**: Cura generates an editable eight-section clinical note. Sections are marked *From consultation*, *From records*, *Needs review* or *Missing*.
7. **Generate prescription draft**: missing doses, frequencies and durations are flagged, never filled in. Recorded allergies are checked.
8. **Edit Prescription**, then **Approve & Save Prescription**. This needs an explicit confirmation.
9. The final prescription can be **printed** or downloaded as a **PDF**. **Back to Patient Profile** shows it on the clinical timeline.

Everything persists in `localStorage`. Use **Reset demo data** in the sidebar to start over.

## How it works

| Layer | Implementation |
|---|---|
| UI | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn-style primitives (`cva`), Framer Motion, Lucide, Recharts |
| Speech → text | Web Speech API (`en-IN`, `hi-IN`; Hinglish via `en-IN`), with auto-restart and a real microphone level meter (Web Audio) |
| Clinical structuring | `src/services/clinicalEngine.ts`: a deterministic, rule-based extractor with an English/Hinglish/Devanagari lexicon. It reports only what was said or what is on record and flags the rest. |
| History Q&A | `src/services/historyAssistant.ts`: intent parsing over the selected patient's records only, returning the source record IDs it used |
| Records | `src/services/store.ts`: a local-first store in `localStorage`, scoped by patient |
| PDF | `src/services/pdf.ts`: vector PDF via jsPDF |
| Serving | Multi-stage Docker build → nginx on port 3000 with SPA fallback |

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

**No external AI service is called in this prototype.** All structuring is local and deterministic, and is labelled as a demo engine in the UI. The services are written so that an LLM-backed implementation can replace them behind the same interfaces in a later round.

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
