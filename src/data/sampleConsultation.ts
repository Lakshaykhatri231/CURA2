import type { Speaker } from '@/types'

export interface SampleLine {
  speaker: Speaker
  text: string
  /** Something the sample should make happen right after this line */
  trigger?: 'nurse-report'
  /** How the line is spoken in the sample audio (Sarvam Bulbul: Devanagari + English, numbers as words) */
  say: string
  /** Spoken in Hindi-English (hi-IN) or English (en-IN) */
  voiceLang?: 'hi-IN' | 'en-IN'
  /** Silence after the line in the sample audio, in ms */
  pause: number
}

/**
 * Sample doctor–patient conversation, played from "Play sample". `text` is what
 * the transcript shows; `say` is what the sample audio speaks (generate it with
 * `npm run sample:audio`, which uses Sarvam text-to-speech). Without the audio
 * file the lines are typed out on a timer instead.
 *
 * It is written to show, in order: small talk being left out, a suggested
 * opening question, a patient correcting themselves, the nurse bringing a
 * report that the doctor opens by voice, and a complete treatment plan.
 */
export const SAMPLE_CONSULTATION: SampleLine[] = [
  { speaker: 'Doctor', text: 'Namaste Sharma ji, baithiye.', say: 'नमस्ते शर्मा जी, बैठिए।', pause: 450 },
  { speaker: 'Patient', text: 'Namaste doctor sahab. Aaj traffic bahut tha, kal raat India ka match bhi dekha.', say: 'नमस्ते डॉक्टर साहब। आज traffic बहुत था, कल रात India का match भी देखा।', pause: 600 },
  { speaker: 'Patient', text: 'Doctor sahab, pichle 3 din se bukhar hai, sar mein dard aur kamzori bhi hai.', say: 'डॉक्टर साहब, पिछले तीन दिन से बुखार है, सर में दर्द और कमज़ोरी भी है।', pause: 350 },
  { speaker: 'Patient', text: 'Nahi nahi, galti se bola. 4 din ho gaye bukhar ko.', say: 'नहीं नहीं, गलती से बोला। चार दिन हो गए बुखार को।', pause: 600 },
  { speaker: 'Doctor', text: 'Paracetamol li thi jo pichli baar prescribe ki thi?', say: 'Paracetamol ली थी जो पिछली बार prescribe की थी?', pause: 500 },
  { speaker: 'Patient', text: 'Haan li thi, but bukhar abhi bhi aa raha hai. Raat ko 102 tak jaata hai. Khansi nahi hai.', say: 'हाँ ली थी, but बुखार अभी भी आ रहा है। रात को एक सौ दो तक जाता है। खाँसी नहीं है।', pause: 700 },
  { speaker: 'Doctor', text: 'Temperature 101.4 hai, BP 136 by 86, pulse 96.', say: 'Temperature one oh one point four है, BP one thirty six by eighty six, pulse ninety six.', pause: 600 },
  { speaker: 'Doctor', text: 'Sister, CBC aur dengue NS1 ki report aa gayi kya?', trigger: 'nurse-report', say: 'Sister, CBC और dengue N S one की report आ गई क्या?', pause: 1700 },
  { speaker: 'Doctor', text: 'Cura, report kholo.', say: 'क्यूरा, report खोलो।', pause: 3200 },
  { speaker: 'Doctor', text: 'Cura, report band karo.', say: 'क्यूरा, report बंद करो।', pause: 700 },
  { speaker: 'Doctor', text: 'Impression: likely viral fever with low platelets, dengue NS1 negative.', say: 'Impression: likely viral fever with low platelets, dengue N S one negative.', voiceLang: 'en-IN', pause: 500 },
  { speaker: 'Doctor', text: 'Continue paracetamol 650 mg three times a day for 3 days after food.', say: 'Continue paracetamol six fifty mg, three times a day, for three days, after food.', voiceLang: 'en-IN', pause: 500 },
  { speaker: 'Doctor', text: 'Start ORS 1 sachet in 1 litre water for 3 days. Avoid painkillers like ibuprofen.', say: 'Start ORS, one sachet in one litre water, for three days. Avoid painkillers like ibuprofen.', voiceLang: 'en-IN', pause: 500 },
  { speaker: 'Doctor', text: 'Follow up after 2 days with repeat CBC.', say: 'Follow up after two days with repeat CBC.', voiceLang: 'en-IN', pause: 300 },
]

/** Suggested phrases shown while the microphone is live, to help first-time users. */
export const SPEAKING_PROMPTS = [
  'Patient ko pichle 5 din se fever hai, headache aur weakness bhi hai.',
  'BP 138 by 88, pulse 92, temperature 101.',
  'Cura, report kholo.',
  'Follow up after 2 days with reports.',
]
