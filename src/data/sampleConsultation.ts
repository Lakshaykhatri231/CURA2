import type { Speaker } from '@/types'

/**
 * Sample doctor–patient conversation used ONLY in clearly labelled demo mode,
 * when the browser has no speech recognition or the doctor chooses it.
 * It is text, not audio — Cura never presents it as a recording.
 */
export const SAMPLE_CONSULTATION: { speaker: Speaker; text: string }[] = [
  { speaker: 'Doctor', text: 'Namaste, aaj kya takleef hai?' },
  { speaker: 'Patient', text: 'Doctor sahab, pichle 5 din se bukhar hai, sar mein dard aur kamzori bhi hai.' },
  { speaker: 'Doctor', text: 'Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai.' },
  { speaker: 'Doctor', text: 'Patient ko pehle paracetamol prescribe ki thi, but fever abhi bhi aa raha hai.' },
  { speaker: 'Patient', text: 'Raat ko bukhar 102 tak jaata hai. Khansi nahi hai, but body pain hai.' },
  { speaker: 'Doctor', text: 'Temperature 101.4 hai, BP 136 by 86, pulse 96.' },
  { speaker: 'Doctor', text: 'Let us get a CBC, dengue NS1 and malaria test done today.' },
  { speaker: 'Doctor', text: 'Continue paracetamol 650 mg three times a day for 3 days after food.' },
  { speaker: 'Doctor', text: 'Start ORS, plenty of fluids and rest.' },
  { speaker: 'Doctor', text: 'Follow up after 2 days with reports.' },
]

/** Suggested phrases shown while the microphone is live, to help first-time users. */
export const SPEAKING_PROMPTS = [
  'Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai.',
  'BP 138 by 88, pulse 92, temperature 101.',
  'Continue paracetamol 650 mg three times a day for 3 days.',
  'Follow up after 2 days with reports.',
]
