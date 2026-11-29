import type { Speaker } from '@/types'

export interface SampleLine {
  speaker: Speaker
  text: string
  /** Something the demo should make happen right after this line */
  trigger?: 'nurse-report'
}

/**
 * Sample doctor–patient conversation used ONLY in clearly labelled demo mode,
 * when the browser has no speech recognition or the doctor chooses it.
 * It is text, not audio — Cura never presents it as a recording.
 *
 * It is written to show, in order: small talk being left out, a suggested
 * opening question, a patient correcting themselves, the nurse bringing a
 * report that the doctor opens by voice, and a complete treatment plan.
 */
export const SAMPLE_CONSULTATION: SampleLine[] = [
  { speaker: 'Doctor', text: 'Namaste Sharma ji, baithiye.' },
  { speaker: 'Patient', text: 'Namaste doctor sahab. Aaj traffic bahut tha, kal raat India ka match bhi dekha.' },
  { speaker: 'Doctor', text: 'Pichli baar aapko fever tha. Ab kaisa hai?' },
  { speaker: 'Patient', text: 'Doctor sahab, pichle 3 din se bukhar hai, sar mein dard aur kamzori bhi hai.' },
  { speaker: 'Patient', text: 'Nahi nahi, galti se bola. 4 din ho gaye bukhar ko.' },
  { speaker: 'Doctor', text: 'Paracetamol li thi jo pichli baar prescribe ki thi?' },
  { speaker: 'Patient', text: 'Haan li thi, but bukhar abhi bhi aa raha hai. Raat ko 102 tak jaata hai. Khansi nahi hai.' },
  { speaker: 'Doctor', text: 'Temperature 101.4 hai, BP 136 by 86, pulse 96.' },
  { speaker: 'Doctor', text: 'Sugar ki dawai regularly le rahe hain?' },
  { speaker: 'Patient', text: 'Haan, roz le raha hoon.' },
  { speaker: 'Doctor', text: 'Sister, CBC aur dengue NS1 ki report aa gayi kya?', trigger: 'nurse-report' },
  { speaker: 'Doctor', text: 'Cura, report kholo.' },
  { speaker: 'Doctor', text: 'Platelets 1.1 lakh hain, thode kam. NS1 negative hai, achhi baat hai.' },
  { speaker: 'Doctor', text: 'Cura, report band karo.' },
  { speaker: 'Doctor', text: 'Impression: likely viral fever with low platelets, dengue NS1 negative. Platelets monitor karenge.' },
  { speaker: 'Doctor', text: 'Continue paracetamol 650 mg three times a day for 3 days after food.' },
  { speaker: 'Doctor', text: 'Start ORS 1 sachet in 1 litre water for 3 days, plenty of fluids and rest. Avoid painkillers like ibuprofen.' },
  { speaker: 'Doctor', text: 'Follow up after 2 days with repeat CBC.' },
  { speaker: 'Patient', text: 'Dhanyavaad doctor sahab.' },
]

/** Suggested phrases shown while the microphone is live, to help first-time users. */
export const SPEAKING_PROMPTS = [
  'Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai.',
  'BP 138 by 88, pulse 92, temperature 101.',
  'Cura, report kholo.',
  'Follow up after 2 days with reports.',
]
