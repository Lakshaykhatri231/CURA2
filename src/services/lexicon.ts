/**
 * Clinical vocabulary for English, Hinglish (romanised Hindi) and Devanagari.
 * Kept deliberately small and explicit: if a term isn't here, Cura flags it
 * rather than guessing.
 */

export interface TermDef {
  label: string
  terms: string[]
}

export interface DrugDef {
  name: string
  aliases: string[]
  /** Used for allergy cross-checks against the patient's record */
  classes: string[]
}

export const SYMPTOMS: TermDef[] = [
  { label: 'Fever', terms: ['fever', 'bukhar', 'bukhaar', 'bukaar', 'taap', 'pyrexia', 'बुखार', 'ज्वर'] },
  { label: 'Headache', terms: ['headache', 'head ache', 'sar dard', 'sir dard', 'sar mein dard', 'sir mein dard', 'sardard', 'sar me dard', 'सिर दर्द', 'सर दर्द', 'सिर में दर्द', 'सर में दर्द'] },
  { label: 'Weakness', terms: ['weakness', 'kamzori', 'kamjori', 'kamzoree', 'fatigue', 'tiredness', 'thakan', 'thakaan', 'कमजोरी', 'कमज़ोरी', 'थकान'] },
  { label: 'Body ache', terms: ['body pain', 'body ache', 'bodyache', 'badan dard', 'myalgia', 'body mein dard', 'बदन दर्द', 'शरीर में दर्द'] },
  { label: 'Cough', terms: ['cough', 'khansi', 'khaansi', 'khasi', 'खांसी', 'खाँसी'] },
  { label: 'Cold / runny nose', terms: ['runny nose', 'cold', 'zukam', 'zukaam', 'jukam', 'naak beh', 'sardi', 'जुकाम', 'ज़ुकाम'] },
  { label: 'Sore throat', terms: ['sore throat', 'throat pain', 'gale mein dard', 'gala kharab', 'gale me dard', 'गले में दर्द'] },
  { label: 'Vomiting', terms: ['vomiting', 'vomit', 'ulti', 'ultee', 'उल्टी'] },
  { label: 'Nausea', terms: ['nausea', 'ji machal', 'jee machal', 'matli', 'मतली'] },
  { label: 'Loose stools', terms: ['loose motion', 'loose motions', 'loose stools', 'diarrhoea', 'diarrhea', 'dast', 'दस्त'] },
  { label: 'Abdominal pain', terms: ['abdominal pain', 'stomach pain', 'pet dard', 'pet mein dard', 'pet me dard', 'पेट दर्द', 'पेट में दर्द'] },
  { label: 'Chest pain', terms: ['chest pain', 'seene mein dard', 'chhati mein dard', 'सीने में दर्द'] },
  { label: 'Breathlessness', terms: ['breathlessness', 'shortness of breath', 'breathless', 'saans phoolna', 'saans phool', 'saans lene mein', 'सांस फूलना'] },
  { label: 'Dizziness', terms: ['dizziness', 'dizzy', 'giddiness', 'chakkar', 'चक्कर'] },
  { label: 'Chills', terms: ['chills', 'rigors', 'kapkapi', 'thand lag', 'कंपकंपी'] },
  { label: 'Loss of appetite', terms: ['loss of appetite', 'no appetite', 'bhook nahi', 'bhookh nahi', 'bhook kam', 'भूख नहीं'] },
  { label: 'Joint pain', terms: ['joint pain', 'jodon mein dard', 'ghutne mein dard', 'knee pain', 'जोड़ों में दर्द'] },
  { label: 'Rash', terms: ['rash', 'daane', 'chakatte', 'दाने'] },
  { label: 'Burning urination', terms: ['burning urination', 'peshab mein jalan', 'urine mein jalan', 'पेशाब में जलन'] },
]

export const DRUGS: DrugDef[] = [
  { name: 'Paracetamol', aliases: ['paracetamol', 'paracetamole', 'pcm', 'dolo', 'crocin', 'calpol', 'acetaminophen', 'पैरासिटामोल'], classes: ['paracetamol'] },
  { name: 'Ibuprofen', aliases: ['ibuprofen', 'brufen', 'combiflam'], classes: ['nsaid', 'ibuprofen'] },
  { name: 'Diclofenac', aliases: ['diclofenac', 'voveran'], classes: ['nsaid', 'diclofenac'] },
  { name: 'Aceclofenac', aliases: ['aceclofenac', 'zerodol'], classes: ['nsaid'] },
  { name: 'Aspirin', aliases: ['aspirin', 'ecosprin', 'disprin'], classes: ['nsaid', 'aspirin'] },
  { name: 'Amoxicillin', aliases: ['amoxicillin', 'amoxycillin', 'mox'], classes: ['penicillin', 'amoxicillin'] },
  { name: 'Amoxicillin + Clavulanic acid', aliases: ['augmentin', 'amoxiclav', 'co-amoxiclav', 'clavam'], classes: ['penicillin', 'amoxicillin'] },
  { name: 'Azithromycin', aliases: ['azithromycin', 'azithral', 'azee'], classes: ['macrolide'] },
  { name: 'Cefixime', aliases: ['cefixime', 'taxim-o', 'zifi'], classes: ['cephalosporin'] },
  { name: 'Doxycycline', aliases: ['doxycycline', 'doxy'], classes: ['tetracycline'] },
  { name: 'Co-trimoxazole', aliases: ['cotrimoxazole', 'co-trimoxazole', 'septran', 'bactrim'], classes: ['sulfa', 'sulfonamide'] },
  { name: 'Cetirizine', aliases: ['cetirizine', 'cetzine', 'okacet'], classes: ['antihistamine'] },
  { name: 'Levocetirizine', aliases: ['levocetirizine', 'levocet', 'xyzal'], classes: ['antihistamine'] },
  { name: 'Montelukast', aliases: ['montelukast', 'montair'], classes: ['leukotriene'] },
  { name: 'Pantoprazole', aliases: ['pantoprazole', 'pan 40', 'pantocid', 'pan d'], classes: ['ppi'] },
  { name: 'Omeprazole', aliases: ['omeprazole', 'omez'], classes: ['ppi'] },
  { name: 'Ondansetron', aliases: ['ondansetron', 'emeset', 'ondem'], classes: ['antiemetic'] },
  { name: 'Domperidone', aliases: ['domperidone', 'domstal'], classes: ['antiemetic'] },
  { name: 'ORS (Oral rehydration salts)', aliases: ['ors', 'electral', 'oral rehydration'], classes: ['ors'] },
  { name: 'Metformin', aliases: ['metformin', 'glycomet'], classes: ['biguanide'] },
  { name: 'Glimepiride', aliases: ['glimepiride', 'amaryl'], classes: ['sulfonylurea', 'sulfa'] },
  { name: 'Amlodipine', aliases: ['amlodipine', 'amlong', 'amlopres'], classes: ['ccb'] },
  { name: 'Telmisartan', aliases: ['telmisartan', 'telma'], classes: ['arb'] },
  { name: 'Atorvastatin', aliases: ['atorvastatin', 'atorva'], classes: ['statin'] },
  { name: 'Levothyroxine', aliases: ['levothyroxine', 'thyronorm', 'eltroxin', 'thyroxine'], classes: ['thyroid'] },
  { name: 'Salbutamol inhaler', aliases: ['salbutamol', 'asthalin', 'albuterol'], classes: ['saba'] },
  { name: 'Budesonide + Formoterol inhaler', aliases: ['budesonide', 'foracort', 'formoterol'], classes: ['ics'] },
  { name: 'Ferrous ascorbate', aliases: ['ferrous ascorbate', 'ferrous', 'iron tablet', 'orofer'], classes: ['iron'] },
  { name: 'Cholecalciferol (Vitamin D3)', aliases: ['vitamin d3', 'vitamin d', 'cholecalciferol', 'uprise'], classes: ['vitamin d'] },
  { name: 'Vitamin B-complex', aliases: ['b complex', 'b-complex', 'becosules'], classes: ['vitamin'] },
]

export const INVESTIGATIONS: (TermDef & { unambiguous?: boolean })[] = [
  { label: 'Complete blood count (CBC)', terms: ['cbc', 'complete blood count', 'blood count', 'hemogram', 'haemogram'], unambiguous: true },
  { label: 'Dengue NS1 antigen', terms: ['dengue ns1', 'ns1', 'dengue test', 'dengue antigen'], unambiguous: true },
  { label: 'Malaria parasite test', terms: ['malaria', 'malarial parasite', 'mp test', 'peripheral smear'] },
  { label: 'Widal test', terms: ['widal', 'typhoid test'], unambiguous: true },
  { label: 'Urine routine', terms: ['urine routine', 'urine test', 'urine examination'] },
  { label: 'Chest X-ray', terms: ['chest x-ray', 'chest xray', 'chest x ray', 'x-ray chest'], unambiguous: true },
  { label: 'Liver function test', terms: ['lft', 'liver function'], unambiguous: true },
  { label: 'Kidney function test', terms: ['kft', 'rft', 'kidney function', 'renal function'], unambiguous: true },
  { label: 'HbA1c', terms: ['hba1c', 'a1c'], unambiguous: true },
  { label: 'Lipid profile', terms: ['lipid profile', 'lipid'], unambiguous: true },
  { label: 'Thyroid profile', terms: ['tsh', 'thyroid profile', 'thyroid test'] },
  { label: 'Blood culture', terms: ['blood culture'], unambiguous: true },
  { label: 'ECG', terms: ['ecg', 'ekg', 'electrocardiogram'], unambiguous: true },
]

export const ADVICE: TermDef[] = [
  { label: 'Plenty of oral fluids', terms: ['fluids', 'liquids', 'paani zyada', 'pani zyada', 'paani piyo', 'pani piyo', 'पानी'] },
  { label: 'Adequate rest', terms: ['rest', 'aaram', 'aram karo', 'आराम'] },
  { label: 'Steam inhalation', terms: ['steam', 'bhaap', 'भाप'] },
  { label: 'Light, home-cooked diet', terms: ['light diet', 'halka khana', 'home food', 'ghar ka khana'] },
  { label: 'Tepid sponging for high fever', terms: ['sponging', 'thande paani ki patti', 'geeli patti'] },
  { label: 'Salt restriction', terms: ['low salt', 'salt kam', 'namak kam'] },
  { label: 'Regular walking / exercise', terms: ['walk', 'walking', 'exercise', 'tehelna'] },
]

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5,
  chhe: 6, che: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'सात': 7, 'आठ': 8,
}

export const NUMBER_WORD = Object.keys(HINDI_NUMBERS).join('|')

export function toNumber(token: string): number | undefined {
  if (/^\d+(\.\d+)?$/.test(token)) return Number(token)
  return HINDI_NUMBERS[token]
}

const UNIT_MAP: [RegExp, string, string][] = [
  [/^(din|dino|dinon|days?|दिन)$/, 'day', 'days'],
  [/^(hafte|hafton|weeks?|हफ्ते|सप्ताह)$/, 'week', 'weeks'],
  [/^(mahine|mahino|months?|महीने)$/, 'month', 'months'],
  [/^(ghante|hours?|घंटे)$/, 'hour', 'hours'],
]

export const UNIT_WORD = 'din|dino|dinon|days?|दिन|hafte|hafton|weeks?|हफ्ते|सप्ताह|mahine|mahino|months?|महीने|ghante|hours?|घंटे'

export function formatSpan(n: number, unitToken: string) {
  const hit = UNIT_MAP.find(([re]) => re.test(unitToken))
  if (!hit) return `${n} ${unitToken}`
  return `${n} ${n === 1 ? hit[1] : hit[2]}`
}

/** Lowercase, normalise Devanagari digits and common speech-recognition quirks. */
export function normalise(text: string) {
  return text
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)))
    .replace(/(\d)\s*(?:by|upon|over|बटा|बाय)\s*(\d)/g, '$1/$2')
    .replace(/\s+/g, ' ')
    .trim()
}

const LATIN = /[a-z0-9]/

/** Find a term as a whole word (Latin) or a substring (Devanagari). Returns index or -1. */
export function findTerm(haystack: string, term: string): number {
  if (!LATIN.test(term[0]!)) return haystack.indexOf(term)
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRe(term)}(?![a-z0-9])`)
  const m = re.exec(haystack)
  if (!m) return -1
  return m.index + (m[0].length - term.length)
}

export function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function matchDrug(text: string): { def: DrugDef; index: number; alias: string } | undefined {
  let best: { def: DrugDef; index: number; alias: string } | undefined
  for (const def of DRUGS) {
    for (const alias of def.aliases) {
      const index = findTerm(text, alias)
      if (index >= 0 && (!best || index < best.index || (index === best.index && alias.length > best.alias.length))) {
        best = { def, index, alias }
      }
    }
  }
  return best
}

export function matchAllDrugs(text: string) {
  const found: { def: DrugDef; index: number; alias: string }[] = []
  for (const def of DRUGS) {
    let first: { index: number; alias: string } | undefined
    for (const alias of def.aliases) {
      const index = findTerm(text, alias)
      if (index >= 0 && (!first || index < first.index)) first = { index, alias }
    }
    if (first) found.push({ def, ...first })
  }
  // Prefer the more specific combination product when both match on the same words
  return found
    .filter((f) => !found.some((o) => o !== f && o.index <= f.index && o.index + o.alias.length >= f.index + f.alias.length && o.alias.length > f.alias.length))
    .sort((a, b) => a.index - b.index)
}

/* ---------- small talk vs clinical talk ---------- */

/** Words that mark a line as part of the consultation even when no symptom/drug matched. */
export const CLINICAL_WORDS = [
  'dard', 'pain', 'dawai', 'dawa', 'dava', 'medicine', 'tablet', 'goli', 'report', 'reports', 'test', 'tests', 'result',
  'khana', 'neend', 'sleep', 'appetite', 'bhook', 'pressure', 'sugar', 'diabetes', 'bp', 'dose', 'injection', 'ulti',
  'platelet', 'platelets', 'hemoglobin', 'haemoglobin', 'blood', 'khoon', 'peshab', 'urine', 'saans', 'breath', 'allergy',
  'takleef', 'problem', 'symptom', 'symptoms', 'temperature', 'pulse', 'weight', 'wazan', 'checkup', 'check-up', 'scan',
  'x-ray', 'xray', 'sister', 'nurse', 'admit', 'hospital', 'theek', 'better', 'improve', 'improved', 'kaisa', 'kaise',
  'dawaai', 'treatment', 'ilaaj', 'ilaj', 'exercise', 'diet', 'parhez',
  'दर्द', 'दवाई', 'दवा', 'रिपोर्ट', 'जांच', 'नींद', 'भूख', 'शुगर', 'बीपी', 'तकलीफ',
]

/** Everyday chit-chat. Only decides a line that has no clinical signal at all. */
export const SMALL_TALK_WORDS = [
  'cricket', 'match', 'ipl', 'traffic', 'jam', 'mausam', 'weather', 'baarish', 'barish', 'rain', 'garmi', 'sardi ka mausam',
  'shaadi', 'wedding', 'movie', 'film', 'picture', 'election', 'chunav', 'chai', 'coffee', 'office', 'news', 'holiday',
  'chutti', 'parking', 'metro', 'bus', 'auto', 'festival', 'diwali', 'holi', 'score', 'team', 'india',
  'namaste', 'namaskar', 'hello', 'good morning', 'dhanyavaad', 'dhanyawad', 'shukriya', 'thank you', 'thanks', 'baithiye', 'aaiye',
  'नमस्ते', 'धन्यवाद', 'शुक्रिया',
]
