import type { LabTest } from '@/types'

/**
 * Sample results used ONLY when the nurse station (or the demo transcript)
 * chooses "Fill sample result". Every report made from these is marked demo.
 */
const t = (name: string, value: number, unit: string, low?: number, high?: number): LabTest => ({ name, value, unit, low, high })
const q = (name: string, qualitative: 'Negative' | 'Positive'): LabTest => ({ name, value: 0, unit: '', qualitative })

export const SAMPLE_RESULTS: Record<string, LabTest[]> = {
  'Complete blood count (CBC)': [
    t('Haemoglobin', 13.5, 'g/dL', 13, 17),
    t('Total WBC count', 3600, '/µL', 4000, 11000),
    t('Platelet count', 110000, '/µL', 150000, 410000),
    t('Haematocrit', 41, '%', 40, 50),
  ],
  'Dengue NS1 antigen': [q('Dengue NS1 antigen', 'Negative')],
  'Malaria parasite test': [q('Malaria antigen (Pv/Pf)', 'Negative')],
  'Widal test': [q('Widal (S. typhi O & H)', 'Negative')],
  HbA1c: [t('HbA1c', 6.9, '%', 4, 5.6)],
  'Lipid profile': [t('LDL cholesterol', 96, 'mg/dL', undefined, 100), t('Triglycerides', 142, 'mg/dL', undefined, 150)],
  'Thyroid profile': [t('TSH', 2.4, 'µIU/mL', 0.4, 4.5)],
  'Kidney function test': [t('Serum creatinine', 1.2, 'mg/dL', 0.6, 1.2), t('Blood urea', 34, 'mg/dL', 15, 40)],
}

export const SAMPLE_NURSE = 'Sister Meena (demo)'
