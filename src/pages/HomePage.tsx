import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, AudioLines, BellRing, BookOpenCheck, CheckCircle2, FileCheck2, FileSearch, Languages, Lightbulb, Mic, Quote, ScrollText, ShieldCheck, Stethoscope } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { HeroPreview } from '@/components/HeroPreview'
import { buttonVariants } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/utils/cn'
import { SLOGAN, SLOGAN_GLOSS } from '@/data/brand'

const rise = {
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
}

const CAPABILITIES = [
  {
    n: '01',
    title: 'Listen',
    body: 'Capture natural doctor–patient conversations in English, Hindi or Hinglish, with nothing to type.',
    Icon: AudioLines,
    detail: ['Live transcript as you speak', 'Slips like “3 din… nahi, 4 din” corrected live', 'Small talk left out automatically'],
  },
  {
    n: '02',
    title: 'Understand',
    body: 'Retrieve relevant medical history and clinical context. Ask a question and get the record behind the answer.',
    Icon: BookOpenCheck,
    detail: ['Opening questions from the last visit', '“Cura, report kholo” opens the report', 'Every answer cites its source'],
  },
  {
    n: '03',
    title: 'Document',
    body: 'Transform conversations into structured clinical records and prescription drafts, ready for your review.',
    Icon: ScrollText,
    detail: ['Every fact linked to its transcript line', 'Red / green highlights on the prescription', 'Final only after you approve'],
  },
]

const STEPS = [
  { title: 'Call the next token', body: '30 seconds after a consultation ends, Cura calls the next patient on the waiting-room display. No bell, no shouting.', Icon: BellRing },
  { title: 'Start with what matters', body: 'Questions suggested from the last visit (“Did you get the CBC done?”) and the treatment they are on.', Icon: Lightbulb },
  { title: 'Consult naturally', body: 'Talk to your patient. Cura transcribes, leaves out small talk and corrects slips as you go.', Icon: Mic },
  { title: 'Open reports by voice', body: 'The nurse brings a report in. Say “Cura, report kholo” and it opens, abnormal values in red.', Icon: FileSearch },
  { title: 'Review with evidence', body: 'Every line of the note cites the transcript line or record it came from.', Icon: BookOpenCheck },
  { title: 'Approve and sync', body: 'Nothing is final until you sign. Then it is saved to the record, ready for ABHA-linked sharing.', Icon: FileCheck2 },
]

const SAFEGUARDS = [
  'Every generated note is editable, section by section.',
  'A prescription becomes final only after explicit approval.',
  'Missing or uncertain medication details are flagged, not filled in.',
  'History answers come only from the patient’s own records, with sources.',
  'Allergies on record are checked against every drafted medication.',
  'Every fact in the note links to the exact transcript line or record.',
  'Small talk and voice commands never enter the medical record.',
  'Simulated parts of the demo are always labelled as simulated.',
]

export function HomePage() {
  useDocumentTitle('')
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-transparent bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="hidden items-center gap-8 text-[14px] text-ink-2 md:flex" aria-label="Primary">
            <a href="#how" className="transition-colors hover:text-ink">
              How It Works
            </a>
            <a href="#records" className="transition-colors hover:text-ink">
              Patient Records
            </a>
            <a href="#about" className="transition-colors hover:text-ink">
              About
            </a>
          </nav>
          <Link to="/app" className={buttonVariants({ size: 'md' })}>
            Enter Cura <ArrowRight />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="paper-grain pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.02fr_1fr] lg:gap-12 lg:pb-24 lg:pt-14">
          <div>
            <motion.div {...rise} className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 py-1 pl-1 pr-3 text-[12.5px] text-ink-2">
              <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-medium text-paper">New</span>
              Voice-first clinical assistant for Indian OPDs
            </motion.div>
            <motion.h1 {...rise} transition={{ ...rise.transition, delay: 0.05 }} className="display text-[clamp(52px,7vw,96px)] text-ink" data-testid="slogan">
              {SLOGAN}
              <br />
              <em className="mt-2 block text-[0.6em] leading-[1.05] text-brand">Cura handles the paperwork.</em>
            </motion.h1>
            <motion.p {...rise} transition={{ ...rise.transition, delay: 0.08 }} className="mt-3 text-[13px] text-muted">
              {SLOGAN_GLOSS} Less time documenting, more time caring.
            </motion.p>
            <motion.p {...rise} transition={{ ...rise.transition, delay: 0.12 }} className="mt-6 max-w-[520px] text-[17.5px] leading-relaxed text-ink-2">
              Meet Cura, your AI clinical assistant that listens to consultations, understands patient history, and transforms conversations into structured clinical records.
            </motion.p>
            <motion.div {...rise} transition={{ ...rise.transition, delay: 0.18 }} className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/app" className={buttonVariants({ size: 'lg' })}>
                Enter Cura <ArrowRight />
              </Link>
              <a href="#how" className={buttonVariants({ size: 'lg', variant: 'secondary' })}>
                Explore How It Works
              </a>
            </motion.div>
            <motion.dl {...rise} transition={{ ...rise.transition, delay: 0.24 }} className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[13px] text-muted">
              <div className="flex items-center gap-2">
                <Languages className="size-4 text-brand-600" aria-hidden="true" />
                <dt className="sr-only">Languages</dt>
                <dd>English · हिन्दी · Hinglish</dd>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-brand-600" aria-hidden="true" />
                <dt className="sr-only">Control</dt>
                <dd>The doctor approves every record</dd>
              </div>
            </motion.dl>
          </div>
          <motion.div initial={{ opacity: 0, y: 24, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}>
            <HeroPreview />
          </motion.div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="border-y border-line bg-paper">
        <div className="mx-auto grid max-w-[1200px] gap-px bg-line px-0 md:grid-cols-3">
          {CAPABILITIES.map((c, i) => (
            <motion.article key={c.title} {...rise} transition={{ ...rise.transition, delay: i * 0.06 }} className="bg-paper px-6 py-12 sm:px-8 lg:px-10 lg:py-14">
              <div className="mb-8 flex items-center justify-between">
                <span className="font-mono text-[12px] text-faint">{c.n}</span>
                <c.Icon className="size-5 text-brand-600" aria-hidden="true" />
              </div>
              <h3 className="display text-[40px]">{c.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{c.body}</p>
              <ul className="mt-6 space-y-2 border-t border-line pt-5">
                {c.detail.map((d) => (
                  <li key={d} className="flex items-center gap-2.5 text-[13.5px] text-ink-2">
                    <span className="size-1 rounded-full bg-brand-500" aria-hidden="true" />
                    {d}
                  </li>
                ))}
              </ul>
            </motion.article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-16">
        <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8 lg:py-32">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.6fr] lg:gap-20">
            <motion.div {...rise}>
              <div className="eyebrow mb-4">How it works</div>
              <h2 className="display text-[clamp(38px,4.6vw,58px)]">
                One consultation,
                <br />
                <em>start to signed.</em>
              </h2>
              <p className="mt-5 max-w-sm text-[15.5px] leading-relaxed text-ink-2">
                Cura fits the way an OPD already runs. You speak with your patient; Cura does the paperwork in the background, and hands it back for your approval.
              </p>
            </motion.div>
            <ol className="relative grid gap-0 sm:grid-cols-2">
              {STEPS.map((s, i) => (
                <motion.li key={s.title} {...rise} transition={{ ...rise.transition, delay: (i % 2) * 0.07 }} className={cn('border-line py-8 sm:px-8', i % 2 === 0 ? 'sm:border-r sm:pl-0' : 'sm:pr-0', i < STEPS.length - 2 && 'border-b')}>
                  <div className="mb-5 flex items-center gap-3">
                    <span className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface text-[13px] font-semibold text-brand-700">{i + 1}</span>
                    <s.Icon className="size-4 text-muted" aria-hidden="true" />
                  </div>
                  <h3 className="text-[19px] font-semibold tracking-[-0.01em]">{s.title}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{s.body}</p>
                </motion.li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Patient records */}
      <section id="records" className="scroll-mt-16 border-t border-line bg-paper">
        <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:py-28">
          <motion.div {...rise} className="order-2 lg:order-1">
            <div className="rounded-xl border border-line bg-surface p-6 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-[14px] font-semibold">Ramesh Kumar Sharma</div>
                  <div className="font-mono text-[11.5px] text-muted">CUR-24017 · 58 y · Male</div>
                </div>
                <span className="rounded-[5px] bg-alert-bg px-1.5 py-0.5 text-[11px] font-medium text-alert">Allergy: Sulfa drugs</span>
              </div>
              <ol className="relative space-y-4 border-l border-line pl-5">
                {[
                  ['3 days ago', 'Consultation', 'Fever with body ache. Paracetamol 650 mg TDS × 3 days'],
                  ['6 weeks ago', 'Lab report', 'HbA1c 8.1% → 7.2% · LDL 142 → 108 mg/dL'],
                  ['3 months ago', 'Prescription', 'Atorvastatin 10 mg added at bedtime'],
                  ['6 months ago', 'Vitals', 'BP 152/96 mmHg. Amlodipine started'],
                ].map(([when, kind, text]) => (
                  <li key={kind} className="relative">
                    <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-brand-500" aria-hidden="true" />
                    <div className="text-[11.5px] text-muted">
                      {when} · <span className="font-medium text-ink-2">{kind}</span>
                    </div>
                    <div className="text-[13.5px] text-ink">{text}</div>
                  </li>
                ))}
              </ol>
            </div>
          </motion.div>
          <motion.div {...rise} className="order-1 lg:order-2">
            <div className="eyebrow mb-4">Patient records</div>
            <h2 className="display text-[clamp(38px,4.6vw,58px)]">
              The whole story,
              <br />
              <em>on one page.</em>
            </h2>
            <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-ink-2">
              Prescriptions, lab reports, diagnoses, vitals and consultation notes, often scattered across paper files, come together in one continuously updated timeline. Every consultation documented with Cura is added to it automatically.
            </p>
            <figure className="mt-8 border-l-2 border-brand-200 pl-5">
              <Quote className="mb-2 size-4 text-brand-500" aria-hidden="true" />
              <blockquote className="text-[15px] leading-relaxed text-ink">
                In an OPD seeing 25–30 patients a day, saving just 2–3 minutes per patient returns over an hour to clinical care.
              </blockquote>
            </figure>
          </motion.div>
        </div>
      </section>

      {/* Safety */}
      <section className="border-t border-line">
        <div className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
          <motion.div {...rise} className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <div className="eyebrow mb-4">Built for clinical trust</div>
              <h2 className="display text-[clamp(34px,4vw,50px)]">The doctor stays in charge.</h2>
            </div>
            <p className="max-w-md text-[15px] leading-relaxed text-ink-2">Cura is a clinical assistant, not a replacement for clinical judgement. It drafts. You decide.</p>
          </motion.div>
          <ul className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {SAFEGUARDS.map((s) => (
              <li key={s} className="flex items-start gap-3 bg-surface px-6 py-5 text-[14.5px] leading-relaxed text-ink-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden="true" />
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-16 border-t border-line bg-paper">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
          <motion.div {...rise}>
            <div className="eyebrow mb-4">About Cura</div>
            <h2 className="display text-[clamp(34px,4vw,50px)]">
              Not a hospital system.
              <br />
              <em>A clinical assistant.</em>
            </h2>
          </motion.div>
          <motion.div {...rise} className="space-y-5 text-[15.5px] leading-relaxed text-ink-2">
            <p>
              In Indian hospitals and clinics, a large share of medical documentation is still handwritten, and a doctor has to piece together a patient’s history from old prescriptions, lab reports and notes before every decision. Documentation can take 20–30% of a clinician’s working day.
            </p>
            <p>
              Cura makes patient information easier to understand and clinical documentation easier to complete, through the one interface every doctor already uses all day: their voice. It is designed around spoken commands and responses, not a keyboard app with voice added later.
            </p>
            <p className="flex items-start gap-2.5 rounded-lg border border-dashed border-warn-line bg-warn-bg px-4 py-3 text-[13.5px] text-warn">
              <Stethoscope className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              This is a prototype built for Build for Bharat. All patients, doctors and records in it are fictional. It is not a medical device and must not be used for real clinical decisions.
            </p>
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden bg-brand-950 text-paper">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_80%_0%,rgb(63_133_105/0.35),transparent_70%)]" />
        <div className="relative mx-auto flex max-w-[1200px] flex-col items-start gap-8 px-5 py-24 sm:px-8 md:flex-row md:items-end md:justify-between lg:py-28">
          <h2 className="display max-w-2xl text-[clamp(40px,5.4vw,72px)] text-paper">
            Give the consultation
            <br />
            <em className="text-brand-200">back to the patient.</em>
          </h2>
          <Link to="/app" className={cn(buttonVariants({ size: 'lg' }), 'bg-paper text-brand-950 shadow-none hover:bg-white')}>
            Enter Cura <ArrowRight />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line bg-canvas">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-5 py-8 text-[12.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="display text-[20px] text-ink-2">{SLOGAN}</span>
          </div>
          <p>Prototype · fictional demonstration data · not for clinical use</p>
        </div>
      </footer>
    </div>
  )
}
