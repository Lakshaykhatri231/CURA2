/**
 * Fictional demonstration records.
 * Every person, ID, value and doctor below is invented for the Cura prototype.
 * Dates are generated relative to the moment the data is seeded so that
 * "last six months" questions always have something to answer.
 */
import type {
  Consultation,
  CuraDB,
  Doctor,
  QueueEntry,
  LabReport,
  LabTest,
  Medication,
  Patient,
  Prescription,
  VitalsRecord,
} from '@/types'
import { daysAgo } from '@/utils/dates'

export const DB_VERSION = 4

export const DEMO_DOCTOR: Doctor = {
  name: 'Dr. Kavya Menon',
  qualification: 'MBBS, MD (General Medicine)',
  registration: 'Reg. No. DEMO-00000 (fictional)',
  clinic: 'Cura Demonstration Clinic',
  address: '2nd Floor, 14 Residency Road, Bengaluru 560025',
  phone: '+91 80 0000 0000',
}

type MedInput = [name: string, dosage: string, frequency: string, duration: string, instructions: string]

interface VisitInput {
  day: number
  type: Consultation['type']
  complaint: string
  diagnosis: string[]
  summary: string
  followUp?: string
  /** Tests ordered at this visit */
  investigations?: string[]
  meds?: MedInput[]
  advice?: string
  precautions?: string
  vitals?: Omit<VitalsRecord, 'id' | 'patientId' | 'date' | 'recordedBy' | 'consultationId'>
}

interface LabInput {
  day: number
  title: string
  lab: string
  tests: LabTest[]
}

interface PatientSeed {
  patient: Omit<Patient, 'createdAt'>
  visits: VisitInput[]
  /** Nurse-recorded vitals between visits */
  extraVitals?: (Omit<VitalsRecord, 'id' | 'patientId' | 'date' | 'recordedBy'> & { day: number })[]
  labs: LabInput[]
}

const t = (name: string, value: number, unit: string, low?: number, high?: number): LabTest => ({
  name,
  value,
  unit,
  low,
  high,
})

const SEEDS: PatientSeed[] = [
  {
    patient: {
      id: 'CUR-24017',
      name: 'Ramesh Kumar Sharma',
      age: 58,
      gender: 'Male',
      phone: '+91 98XXX X4417',
      city: 'Lucknow',
      bloodGroup: 'B+',
      conditions: ['Hypertension', 'Type 2 diabetes mellitus'],
      allergies: ['Sulfonamides (sulfa drugs)'],
      notes: 'Non-smoker. Desk job. Checks BP at home most mornings.',
    },
    visits: [
      {
        day: 172,
        type: 'OPD',
        complaint: 'Morning headaches and high home BP readings',
        diagnosis: ['Essential hypertension — uncontrolled', 'Type 2 diabetes mellitus'],
        summary:
          'Home BP readings 150–160 systolic for 3 weeks with morning headaches. Started on amlodipine. Metformin started for raised HbA1c (8.1%).',
        followUp: 'Review in 6 weeks with home BP log',
        meds: [
          ['Amlodipine', '5 mg', '1-0-0 (Once daily)', '6 weeks', 'Morning, after breakfast'],
          ['Metformin', '500 mg', '1-0-1 (Twice daily)', '6 weeks', 'After meals'],
        ],
        advice: 'Salt under 5 g/day. 30 minutes brisk walk daily. Maintain home BP log.',
        vitals: { systolic: 152, diastolic: 96, pulse: 84, weightKg: 82.4, fastingGlucose: 148, spo2: 98 },
      },
      {
        day: 128,
        type: 'Follow-up',
        complaint: 'BP review',
        diagnosis: ['Essential hypertension — improving', 'Type 2 diabetes mellitus'],
        summary: 'Partial response to amlodipine. Telmisartan added. Tolerating metformin well, no GI upset.',
        followUp: 'Review in 6 weeks',
        meds: [
          ['Amlodipine', '5 mg', '1-0-0 (Once daily)', '6 weeks', 'Morning, after breakfast'],
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '6 weeks', 'Morning'],
          ['Metformin', '500 mg', '1-0-1 (Twice daily)', '6 weeks', 'After meals'],
        ],
        advice: 'Continue diet and walking. Avoid pickles and papad.',
        vitals: { systolic: 146, diastolic: 92, pulse: 80, weightKg: 81.6, fastingGlucose: 138, spo2: 98 },
      },
      {
        day: 84,
        type: 'Follow-up',
        complaint: 'BP and lipid review',
        diagnosis: ['Essential hypertension — improving', 'Type 2 diabetes mellitus', 'Dyslipidaemia'],
        summary: 'BP trending down. LDL 142 on last panel — atorvastatin started.',
        followUp: 'Review in 6 weeks with repeat blood panel',
        meds: [
          ['Amlodipine', '5 mg', '1-0-0 (Once daily)', '6 weeks', 'Morning, after breakfast'],
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '6 weeks', 'Morning'],
          ['Metformin', '500 mg', '1-0-1 (Twice daily)', '6 weeks', 'After meals'],
          ['Atorvastatin', '10 mg', '0-0-1 (At night)', '6 weeks', 'At bedtime'],
        ],
        advice: 'Repeat HbA1c and lipid profile before next visit.',
        vitals: { systolic: 140, diastolic: 88, pulse: 78, weightKg: 80.9, fastingGlucose: 131, spo2: 98 },
      },
      {
        day: 42,
        type: 'Follow-up',
        complaint: 'Review with repeat blood panel',
        diagnosis: ['Essential hypertension — controlled', 'Type 2 diabetes mellitus — improving', 'Dyslipidaemia'],
        summary: 'HbA1c improved 8.1% → 7.2%. LDL 142 → 108. BP close to target. Continue current regimen.',
        followUp: 'Review in 8 weeks',
        investigations: ['HbA1c', 'Lipid profile'],
        meds: [
          ['Amlodipine', '5 mg', '1-0-0 (Once daily)', '8 weeks', 'Morning, after breakfast'],
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '8 weeks', 'Morning'],
          ['Metformin', '500 mg', '1-0-1 (Twice daily)', '8 weeks', 'After meals'],
          ['Atorvastatin', '10 mg', '0-0-1 (At night)', '8 weeks', 'At bedtime'],
        ],
        advice: 'Continue lifestyle measures. Annual eye and foot examination due.',
        vitals: { systolic: 134, diastolic: 86, pulse: 76, weightKg: 79.8, fastingGlucose: 124, spo2: 98 },
      },
      {
        day: 3,
        type: 'OPD',
        complaint: 'Fever since 1 day with body ache',
        diagnosis: ['Acute febrile illness — likely viral'],
        summary:
          'Fever 1 day with body ache, no localising symptoms. Symptomatic treatment with paracetamol. If fever persists beyond 3 days, get CBC and dengue NS1 done and return with reports.',
        followUp: 'Return if fever persists beyond 3 days, with CBC and dengue NS1 reports',
        investigations: ['Complete blood count (CBC)', 'Dengue NS1 antigen'],
        meds: [['Paracetamol', '650 mg', '1-1-1 (Three times daily)', '3 days', 'After food. Only if temperature above 100°F']],
        advice: 'Oral fluids 2.5–3 L/day. Rest.',
        precautions: 'Return immediately if rash, bleeding gums, persistent vomiting or breathlessness.',
        vitals: { systolic: 132, diastolic: 84, pulse: 92, tempF: 100.6, weightKg: 79.6, spo2: 97 },
      },
    ],
    extraVitals: [
      { day: 150, systolic: 149, diastolic: 94, pulse: 82 },
      { day: 106, systolic: 142, diastolic: 90, pulse: 79 },
      { day: 63, systolic: 137, diastolic: 87, pulse: 77 },
    ],
    labs: [
      {
        day: 174,
        title: 'Blood panel — HbA1c, lipids, renal',
        lab: 'Demo Diagnostics, Lucknow',
        tests: [
          t('HbA1c', 8.1, '%', 4, 5.6),
          t('Fasting glucose', 152, 'mg/dL', 70, 100),
          t('Total cholesterol', 218, 'mg/dL', undefined, 200),
          t('LDL cholesterol', 142, 'mg/dL', undefined, 100),
          t('HDL cholesterol', 38, 'mg/dL', 40),
          t('Triglycerides', 190, 'mg/dL', undefined, 150),
          t('Serum creatinine', 1.0, 'mg/dL', 0.7, 1.3),
          t('Haemoglobin', 13.8, 'g/dL', 13, 17),
        ],
      },
      {
        day: 44,
        title: 'Blood panel — HbA1c, lipids, renal',
        lab: 'Demo Diagnostics, Lucknow',
        tests: [
          t('HbA1c', 7.2, '%', 4, 5.6),
          t('Fasting glucose', 124, 'mg/dL', 70, 100),
          t('Total cholesterol', 186, 'mg/dL', undefined, 200),
          t('LDL cholesterol', 108, 'mg/dL', undefined, 100),
          t('HDL cholesterol', 41, 'mg/dL', 40),
          t('Triglycerides', 160, 'mg/dL', undefined, 150),
          t('Serum creatinine', 1.0, 'mg/dL', 0.7, 1.3),
          t('Haemoglobin', 13.9, 'g/dL', 13, 17),
        ],
      },
    ],
  },
  {
    patient: {
      id: 'CUR-24018',
      name: 'Priya Nair',
      age: 34,
      gender: 'Female',
      phone: '+91 97XXX X2081',
      city: 'Bengaluru',
      bloodGroup: 'O+',
      conditions: ['Hypothyroidism', 'Iron-deficiency anaemia'],
      allergies: ['Penicillin (skin rash)'],
      notes: 'Software engineer. Vegetarian diet.',
    },
    visits: [
      {
        day: 160,
        type: 'OPD',
        complaint: 'Fatigue and hair fall for 2 months',
        diagnosis: ['Primary hypothyroidism', 'Iron-deficiency anaemia'],
        summary: 'TSH 9.8 with low free T4. Hb 9.6 with low ferritin. Started levothyroxine and oral iron.',
        followUp: 'Repeat TSH and CBC in 8 weeks',
        meds: [
          ['Levothyroxine', '50 mcg', '1-0-0 (Once daily)', '8 weeks', 'Empty stomach, 30 minutes before breakfast'],
          ['Ferrous ascorbate', '100 mg', '0-1-0 (Once daily)', '3 months', 'After lunch. Not with tea or milk'],
        ],
        advice: 'Iron-rich vegetarian diet: green leafy vegetables, jaggery, legumes.',
        vitals: { systolic: 112, diastolic: 74, pulse: 68, weightKg: 61.2, spo2: 99 },
      },
      {
        day: 98,
        type: 'Follow-up',
        complaint: 'Thyroid and anaemia review',
        diagnosis: ['Primary hypothyroidism — partially controlled', 'Iron-deficiency anaemia — improving'],
        summary: 'TSH down to 5.1, still above range. Levothyroxine increased to 75 mcg. Hb 10.8, continue iron.',
        followUp: 'Repeat TSH and CBC in 8 weeks',
        meds: [
          ['Levothyroxine', '75 mcg', '1-0-0 (Once daily)', '8 weeks', 'Empty stomach, 30 minutes before breakfast'],
          ['Ferrous ascorbate', '100 mg', '0-1-0 (Once daily)', '2 months', 'After lunch. Not with tea or milk'],
        ],
        vitals: { systolic: 110, diastolic: 72, pulse: 72, weightKg: 60.4, spo2: 99 },
      },
      {
        day: 30,
        type: 'Follow-up',
        complaint: 'Thyroid and anaemia review',
        diagnosis: ['Primary hypothyroidism — controlled', 'Iron-deficiency anaemia — improving'],
        summary: 'TSH 2.6, within range. Hb 11.9, ferritin 24. Energy levels better. Continue levothyroxine 75 mcg; one more month of iron.',
        followUp: 'Review in 3 months with TSH',
        investigations: ['Thyroid profile', 'Complete blood count (CBC)'],
        meds: [
          ['Levothyroxine', '75 mcg', '1-0-0 (Once daily)', '3 months', 'Empty stomach, 30 minutes before breakfast'],
          ['Ferrous ascorbate', '100 mg', '0-1-0 (Once daily)', '1 month', 'After lunch. Not with tea or milk'],
        ],
        vitals: { systolic: 114, diastolic: 74, pulse: 74, weightKg: 59.8, spo2: 99 },
      },
    ],
    labs: [
      {
        day: 162,
        title: 'Thyroid profile and CBC',
        lab: 'Demo Diagnostics, Bengaluru',
        tests: [
          t('TSH', 9.8, 'µIU/mL', 0.4, 4.5),
          t('Free T4', 0.7, 'ng/dL', 0.8, 1.8),
          t('Haemoglobin', 9.6, 'g/dL', 12, 15),
          t('Ferritin', 8, 'ng/mL', 15, 150),
          t('MCV', 72, 'fL', 80, 100),
        ],
      },
      {
        day: 100,
        title: 'Thyroid profile and CBC',
        lab: 'Demo Diagnostics, Bengaluru',
        tests: [
          t('TSH', 5.1, 'µIU/mL', 0.4, 4.5),
          t('Free T4', 0.9, 'ng/dL', 0.8, 1.8),
          t('Haemoglobin', 10.8, 'g/dL', 12, 15),
          t('Ferritin', 16, 'ng/mL', 15, 150),
          t('MCV', 76, 'fL', 80, 100),
        ],
      },
      {
        day: 32,
        title: 'Thyroid profile and CBC',
        lab: 'Demo Diagnostics, Bengaluru',
        tests: [
          t('TSH', 2.6, 'µIU/mL', 0.4, 4.5),
          t('Free T4', 1.2, 'ng/dL', 0.8, 1.8),
          t('Haemoglobin', 11.9, 'g/dL', 12, 15),
          t('Ferritin', 24, 'ng/mL', 15, 150),
          t('MCV', 80, 'fL', 80, 100),
        ],
      },
    ],
  },
  {
    patient: {
      id: 'CUR-24019',
      name: 'Mohammed Arif Khan',
      age: 45,
      gender: 'Male',
      phone: '+91 99XXX X7302',
      city: 'Hyderabad',
      bloodGroup: 'A+',
      conditions: ['Bronchial asthma (mild persistent)', 'GERD'],
      allergies: [],
      notes: 'Ex-smoker, quit 4 years ago. Symptoms worse in winter.',
    },
    visits: [
      {
        day: 140,
        type: 'OPD',
        complaint: 'Night-time wheeze and cough for 3 weeks; heartburn',
        diagnosis: ['Bronchial asthma — mild persistent', 'Gastro-oesophageal reflux disease'],
        summary: 'Nocturnal wheeze 3–4 nights a week. Started inhaled budesonide-formoterol with salbutamol rescue. Pantoprazole for reflux.',
        followUp: 'Review in 8 weeks; inhaler technique check',
        meds: [
          ['Budesonide + Formoterol inhaler', '200/6 mcg', '1 puff twice daily', '8 weeks', 'Rinse mouth after use'],
          ['Salbutamol inhaler', '100 mcg', 'SOS (When needed)', '8 weeks', '2 puffs for wheeze, max 8 puffs/day'],
          ['Pantoprazole', '40 mg', '1-0-0 (Once daily)', '4 weeks', 'Before breakfast'],
        ],
        advice: 'Avoid dust and smoke. Last meal 2 hours before bed. Raise head end of bed.',
        vitals: { systolic: 126, diastolic: 82, pulse: 88, spo2: 95, weightKg: 76.0 },
      },
      {
        day: 70,
        type: 'Follow-up',
        complaint: 'Asthma review',
        diagnosis: ['Bronchial asthma — well controlled', 'GERD — resolved on therapy'],
        summary: 'Night symptoms once in 2 weeks. Rescue inhaler use rare. Heartburn resolved; pantoprazole stopped.',
        followUp: 'Review in 3 months',
        meds: [
          ['Budesonide + Formoterol inhaler', '200/6 mcg', '1 puff twice daily', '3 months', 'Rinse mouth after use'],
          ['Salbutamol inhaler', '100 mcg', 'SOS (When needed)', '3 months', '2 puffs for wheeze'],
        ],
        vitals: { systolic: 124, diastolic: 80, pulse: 80, spo2: 97, weightKg: 75.4 },
      },
      {
        day: 20,
        type: 'OPD',
        complaint: 'Sneezing and dry cough for 4 days',
        diagnosis: ['Upper respiratory tract infection', 'Bronchial asthma — stable'],
        summary: 'Viral URTI, chest clear on auscultation. No wheeze. Antihistamine and steam inhalation. Continue controller inhaler.',
        followUp: 'Return if wheeze or fever',
        meds: [
          ['Levocetirizine', '5 mg', '0-0-1 (At night)', '5 days', 'May cause drowsiness'],
          ['Budesonide + Formoterol inhaler', '200/6 mcg', '1 puff twice daily', 'Continue', 'Rinse mouth after use'],
        ],
        advice: 'Steam inhalation twice daily. Warm fluids.',
        vitals: { systolic: 122, diastolic: 80, pulse: 84, spo2: 96, tempF: 98.8, weightKg: 75.2 },
      },
    ],
    labs: [
      {
        day: 138,
        title: 'Complete blood count',
        lab: 'Demo Diagnostics, Hyderabad',
        tests: [
          t('Haemoglobin', 14.6, 'g/dL', 13, 17),
          t('Total WBC', 8.2, '×10³/µL', 4, 11),
          t('Eosinophils', 7, '%', 1, 6),
          t('Platelets', 268, '×10³/µL', 150, 410),
        ],
      },
    ],
  },
  {
    patient: {
      id: 'CUR-24020',
      name: 'Sunita Devi',
      age: 64,
      gender: 'Female',
      phone: '+91 94XXX X5519',
      city: 'Jaipur',
      bloodGroup: 'B+',
      conditions: ['Osteoarthritis (both knees)', 'Hypertension', 'Chronic kidney disease — stage 2'],
      allergies: ['Ibuprofen / NSAIDs (facial swelling)'],
      notes: 'Lives with son. Prefers to be addressed in Hindi.',
    },
    visits: [
      {
        day: 175,
        type: 'OPD',
        complaint: 'Bilateral knee pain, worse on climbing stairs',
        diagnosis: ['Osteoarthritis — both knees', 'Hypertension', 'CKD stage 2', 'Vitamin D deficiency'],
        summary: 'Knee pain for 6 months. NSAIDs avoided (allergy and CKD). Paracetamol, physiotherapy and vitamin D replacement started. Telmisartan continued.',
        followUp: 'Review in 8 weeks',
        meds: [
          ['Paracetamol', '650 mg', '1-0-1 (Twice daily)', '15 days', 'After food'],
          ['Cholecalciferol (Vitamin D3)', '60,000 IU', 'Once weekly', '8 weeks', 'With milk, on Sundays'],
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '8 weeks', 'Morning'],
        ],
        advice: 'Quadriceps strengthening exercises. Avoid squatting and cross-legged sitting.',
        precautions: 'Avoid all NSAID painkillers including over-the-counter combinations.',
        vitals: { systolic: 144, diastolic: 88, pulse: 76, weightKg: 68.5, spo2: 98 },
      },
      {
        day: 110,
        type: 'Follow-up',
        complaint: 'Knee pain review',
        diagnosis: ['Osteoarthritis — both knees, improving', 'Hypertension'],
        summary: 'Pain reduced with physiotherapy. Paracetamol now only as needed. Vitamin D course completed.',
        followUp: 'Review in 8 weeks with renal function test',
        meds: [
          ['Paracetamol', '650 mg', 'SOS (When needed)', '4 weeks', 'Max 3 tablets a day'],
          ['Calcium carbonate + Vitamin D3', '500 mg / 250 IU', '0-1-0 (Once daily)', '2 months', 'After lunch'],
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '8 weeks', 'Morning'],
        ],
        vitals: { systolic: 140, diastolic: 86, pulse: 74, weightKg: 68.0, spo2: 98 },
      },
      {
        day: 50,
        type: 'Follow-up',
        complaint: 'BP and kidney function review',
        diagnosis: ['Hypertension — controlled', 'CKD stage 2 — stable', 'Osteoarthritis — both knees'],
        summary: 'Creatinine stable at 1.3, eGFR 71. Vitamin D now 31. BP near target. Continue regimen.',
        followUp: 'Review in 3 months with kidney function test',
        investigations: ['Kidney function test'],
        meds: [
          ['Telmisartan', '40 mg', '1-0-0 (Once daily)', '3 months', 'Morning'],
          ['Calcium carbonate + Vitamin D3', '500 mg / 250 IU', '0-1-0 (Once daily)', '3 months', 'After lunch'],
        ],
        vitals: { systolic: 138, diastolic: 84, pulse: 72, weightKg: 67.6, spo2: 98 },
      },
    ],
    labs: [
      {
        day: 176,
        title: 'Renal function and vitamin D',
        lab: 'Demo Diagnostics, Jaipur',
        tests: [
          t('Serum creatinine', 1.3, 'mg/dL', 0.5, 1.1),
          t('eGFR', 72, 'mL/min/1.73m²', 90),
          t('Blood urea', 38, 'mg/dL', 15, 40),
          t('Vitamin D (25-OH)', 14, 'ng/mL', 30, 100),
          t('Haemoglobin', 11.6, 'g/dL', 12, 15),
        ],
      },
      {
        day: 52,
        title: 'Renal function and vitamin D',
        lab: 'Demo Diagnostics, Jaipur',
        tests: [
          t('Serum creatinine', 1.3, 'mg/dL', 0.5, 1.1),
          t('eGFR', 71, 'mL/min/1.73m²', 90),
          t('Blood urea', 36, 'mg/dL', 15, 40),
          t('Vitamin D (25-OH)', 31, 'ng/mL', 30, 100),
          t('Haemoglobin', 11.9, 'g/dL', 12, 15),
        ],
      },
    ],
  },
  {
    patient: {
      id: 'CUR-24021',
      name: 'Arjun Mehta',
      age: 27,
      gender: 'Male',
      phone: '+91 90XXX X6640',
      city: 'Pune',
      bloodGroup: 'O−',
      conditions: ['Allergic rhinitis'],
      allergies: [],
      notes: 'Plays football twice a week.',
    },
    visits: [
      {
        day: 120,
        type: 'OPD',
        complaint: 'Sneezing and runny nose every morning for 3 weeks',
        diagnosis: ['Allergic rhinitis — seasonal'],
        summary: 'Morning sneezing bouts with clear rhinorrhoea, worse with dust. Antihistamine and steroid nasal spray.',
        followUp: 'Review if no improvement in 2 weeks',
        meds: [
          ['Levocetirizine', '5 mg', '0-0-1 (At night)', '10 days', 'May cause drowsiness'],
          ['Fluticasone nasal spray', '50 mcg/spray', '2 sprays each nostril, once daily', '1 month', 'Morning'],
        ],
        advice: 'Damp-dust the bedroom. Wash pillow covers weekly in hot water.',
        vitals: { systolic: 118, diastolic: 76, pulse: 70, weightKg: 72.0, spo2: 99 },
      },
      {
        day: 35,
        type: 'OPD',
        complaint: 'Right ankle pain after football injury',
        diagnosis: ['Right ankle sprain — grade 1'],
        summary: 'Inversion injury while playing. Mild swelling over lateral ankle, able to bear weight. X-ray: no fracture.',
        followUp: 'Return if swelling persists beyond 1 week',
        meds: [['Paracetamol', '650 mg', 'SOS (When needed)', '5 days', 'After food. Max 3 tablets a day']],
        advice: 'Rest, ice 15 min every 4 hours, compression bandage, elevation. Avoid football for 2 weeks.',
        vitals: { systolic: 120, diastolic: 78, pulse: 74, weightKg: 72.4, spo2: 99 },
      },
    ],
    labs: [],
  },
]

function buildPrescription(
  patientId: string,
  consultationId: string,
  date: string,
  visit: VisitInput,
  index: number,
): Prescription {
  const medications: Medication[] = (visit.meds ?? []).map((m, i) => ({
    id: `${consultationId}_m${i}`,
    name: m[0],
    dosage: m[1],
    frequency: m[2],
    duration: m[3],
    instructions: m[4],
  }))
  return {
    id: `RX-${patientId.slice(4)}-${String(index + 1).padStart(2, '0')}`,
    patientId,
    consultationId,
    date,
    status: 'approved',
    approvedAt: date,
    medications,
    advice: visit.advice ?? '',
    precautions: visit.precautions ?? '',
    followUp: visit.followUp ?? '',
    diagnosis: visit.diagnosis.join('; '),
    doctor: DEMO_DOCTOR,
  }
}

export function createSeedDB(now = new Date()): CuraDB {
  const patients: Patient[] = []
  const consultations: Consultation[] = []
  const prescriptions: Prescription[] = []
  const labReports: LabReport[] = []
  const vitals: VitalsRecord[] = []

  for (const seed of SEEDS) {
    const pid = seed.patient.id
    const firstDay = Math.max(...seed.visits.map((v) => v.day)) + 10
    patients.push({ ...seed.patient, abha: demoAbha(pid), createdAt: daysAgo(firstDay, now) })

    seed.visits.forEach((visit, i) => {
      const date = daysAgo(visit.day, now, 10 + (i % 4), 15 + ((i * 13) % 40))
      const cid = `CON-${pid.slice(4)}-${String(i + 1).padStart(2, '0')}`
      const rx = visit.meds?.length ? buildPrescription(pid, cid, date, visit, i) : undefined
      if (rx) prescriptions.push(rx)
      consultations.push({
        id: cid,
        patientId: pid,
        date,
        type: visit.type,
        status: 'completed',
        chiefComplaint: visit.complaint,
        diagnosis: visit.diagnosis,
        summary: visit.summary,
        followUp: visit.followUp,
        prescriptionId: rx?.id,
        investigations: visit.investigations,
        origin: 'record',
        completedAt: date,
      })
      if (visit.vitals) {
        vitals.push({ id: `VIT-${cid}`, patientId: pid, date, recordedBy: 'Nurse — OPD triage', consultationId: cid, ...visit.vitals })
      }
    })

    seed.extraVitals?.forEach(({ day, ...v }, i) => {
      vitals.push({
        id: `VIT-${pid.slice(4)}-x${i}`,
        patientId: pid,
        date: daysAgo(day, now, 9, 10),
        recordedBy: 'Nurse — BP clinic',
        ...v,
      })
    })

    seed.labs.forEach((lab, i) => {
      labReports.push({
        id: `LAB-${pid.slice(4)}-${String(i + 1).padStart(2, '0')}`,
        patientId: pid,
        date: daysAgo(lab.day, now, 8, 45),
        title: lab.title,
        lab: lab.lab,
        tests: lab.tests,
      })
    })
  }

  return {
    version: DB_VERSION,
    seededAt: now.toISOString(),
    patients,
    consultations,
    prescriptions,
    labReports,
    vitals,
    queue: createTodayQueue(now),
    lastCall: {
      id: 'call-seed',
      token: 21,
      patientId: 'CUR-24017',
      patientName: 'Ramesh Kumar Sharma',
      room: OPD_ROOM,
      at: new Date(now.getTime() - 2 * 60_000).toISOString(),
    },
    syncLog: [],
  }
}

/** Obviously fictional ABHA-style number (leading zeros), for the simulated sync only. */
export function demoAbha(patientId: string) {
  const d = patientId.replace(/\D/g, '').padStart(8, '0').slice(-8)
  return `00-0000-${d.slice(0, 4)}-${d.slice(4)}`
}

export const OPD_ROOM = 'OPD Room 3'

const QUEUE_SEED: [token: number, patientId: string, reason: string, minutesAgo: number][] = [
  [21, 'CUR-24017', 'Fever not settling — follow-up with reports', 48],
  [22, 'CUR-24018', 'Thyroid review', 41],
  [23, 'CUR-24019', 'Asthma review', 33],
  [24, 'CUR-24020', 'Knee pain and BP review', 22],
  [25, 'CUR-24021', 'Ankle follow-up', 9],
]

/** Today's OPD queue. Token 21 has just been called in. */
export function createTodayQueue(now = new Date()): QueueEntry[] {
  return QUEUE_SEED.map(([token, patientId, visitReason, mins], i) => ({
    token,
    patientId,
    visitReason,
    arrivedAt: new Date(now.getTime() - mins * 60_000).toISOString(),
    status: i === 0 ? 'called' : 'waiting',
    calledAt: i === 0 ? new Date(now.getTime() - 2 * 60_000).toISOString() : undefined,
  }))
}

/** The patient used by the guided demo on the homepage and in demo-mode consultations. */
export const DEMO_PATIENT_ID = 'CUR-24017'
