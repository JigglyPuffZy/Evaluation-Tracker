export type FeedbackFormType = 'csf' | 'training_evaluation'

/** Per-form configuration; legacy keys are preserved when settings are saved. */
export type CsfSectionConfig = Record<string, unknown>

export const CSF_FORM_DOC = {
  office: 'Department of Science and Technology',
  region: 'Regional Office No. 02',
  city: 'Tuguegarao City, Cagayan',
  title: 'CUSTOMER SATISFACTION FEEDBACK',
  code: 'QMS 06-F03',
  revision: 'Revision 7',
  revisionDate: '6 March 2026',
  intro:
    'This survey measures customer satisfaction for government offices. Your feedback on your recent visit/transaction will help improve our services. Your personal information will be kept confidential, and you can choose not to answer.',
  ccInstructions:
    'Tick (✓) your answers to the questions on the Citizen Charter (CC). It is a document detailing our services, requirements, fees, and processing times.',
  sqdInstructions: 'For SQD 1-8, please Tick (✓) on the column that best corresponds to your answer.',
  sqdLegend:
    '1 – STRONGLY DISAGREE | 2 – DISAGREE | 3-NEITHER AGREE NOR DISAGREE | 4 – AGREE | 5-STRONGLY AGREE',
  lowRatingPrompt:
    'If you rated us 1, 2 or 3 in any of the SQD statements, may we know the reason so that we could improve our services?',
  overallPrompt:
    'OVERALL SATISFACTION: Please select your responses using the following rating scale (5-Excellent and 1- Poor).',
  recommendPrompt:
    'Considering your complete experience with our agency, how likely would you recommend our services to others?',
  thanks: 'THANK YOU!',
} as const

/** Order matches the paper form. */
export const CSF_CLIENT_CLASSIFICATIONS = [
  'General Citizen',
  'Business',
  'Government',
  'Student',
  'Others',
] as const

export const CSF_CC1_QUESTION = 'Which of the following best describes your awareness of our CC?'
export const CSF_CC2_QUESTION =
  'If aware of CC(answered 1-3 in CC1), would you say that the CC of our office was …?'
export const CSF_CC3_QUESTION =
  'If aware of CC (answered 1-3 in CC1), how much did the CC help you in your transaction?'

export const CSF_CC1_OPTIONS = [
  { id: 'cc1_a', label: '1. I know what a CC is and I saw this office’s CC.' },
  { id: 'cc1_b', label: '2. I know what a CC is but I did NOT see this office’s CC.' },
  { id: 'cc1_c', label: '3. I learned of the CC only when I saw this office’s CC.' },
  {
    id: 'cc1_d',
    label:
      '4. I do not know what a CC is and I didn’t see one in this office (Answer N/A on CC2 and CC3).',
  },
] as const

export const CSF_CC2_OPTIONS = [
  { id: 'cc2_a', label: 'Easy to see' },
  { id: 'cc2_b', label: 'Somewhat easy to see' },
  { id: 'cc2_c', label: 'Difficult to see' },
  { id: 'cc2_d', label: 'Not visible at all' },
  { id: 'cc2_na', label: 'N/A' },
] as const

export const CSF_CC3_OPTIONS = [
  { id: 'cc3_a', label: 'Helped very much' },
  { id: 'cc3_b', label: 'Somewhat helped' },
  { id: 'cc3_c', label: 'Did not help' },
  { id: 'cc3_na', label: 'N/A' },
] as const

/** SQD1–SQD8 exactly as printed on the form. */
export const CSF_SQD_STATEMENTS = [
  { id: 'sqd1', label: 'I spent a reasonable amount of time completing my transaction.' },
  { id: 'sqd2', label: 'The office followed the required procedure for my transaction.' },
  { id: 'sqd3', label: 'The steps required for my transaction were easy and simple.' },
  { id: 'sqd4', label: 'The office made information about my transaction easy to access.' },
  { id: 'sqd5', label: 'If fees were required for my transaction, they were reasonable.' },
  { id: 'sqd6', label: 'I felt that the office treated everyone fairly during my transaction.' },
  { id: 'sqd7', label: 'I was treated courteously and respectfully by the staff.' },
  { id: 'sqd8', label: 'The outcome of my transaction was clearly explained to me.' },
] as const

/** Overall satisfaction (1 Poor – 5 Excellent) is stored under sqd.sqd0 for backward compatibility. */
export const CSF_OVERALL_KEY = 'sqd0'

/** Column order on the paper form: 5 → 1. */
export const CSF_SQD_SCALE = [
  { value: 5, label: 'Strongly Agree', emoji: '😄' },
  { value: 4, label: 'Agree', emoji: '😊' },
  { value: 3, label: 'Neither Agree nor Disagree', emoji: '🙂' },
  { value: 2, label: 'Disagree', emoji: '😟' },
  { value: 1, label: 'Strongly Disagree', emoji: '😠' },
] as const

export const CSF_OVERALL_SCALE = [
  { value: 1, label: 'POOR', color: '#e11d1d' },
  { value: 2, label: '', color: '#111111' },
  { value: 3, label: '', color: '#f5b400' },
  { value: 4, label: '', color: '#111111' },
  { value: 5, label: 'EXCELLENT', color: '#0b2a6b' },
] as const

/** Colours of 01–10 on the paper form. */
export const CSF_RECOMMEND_COLORS = [
  '#e11d1d',
  '#e11d1d',
  '#e11d1d',
  '#f5b400',
  '#f5b400',
  '#f5b400',
  '#1f6f8b',
  '#1f6f8b',
  '#3a9d23',
  '#3a9d23',
] as const

export type CsfSubmissionDraft = {
  name: string
  age: string
  sex: '' | 'male' | 'female'
  contactNo: string
  address: string
  responseDate: string
  clientClassifications: string[]
  classificationOther: string
  clientType: '' | 'internal' | 'external'
  cc1: string
  cc2: string
  cc3: string
  officeUnit: string
  employeeName: string
  purposeOfVisit: string
  sqd: Record<string, number | 'na' | null>
  /** Reason for any SQD rating of 1, 2 or 3. */
  comments: string
  /** 1–10 */
  recommendScore: number | null
  /** Links this CSF to the same person's training evaluation. */
  respondentToken?: string
  privacyConsent?: boolean
  privacyNoticeText?: string
  privacy?: { noticeText: string; consentedAt: string }
  submissionId?: string
  lowRatingReason?: string
}

export function createEmptyCsfDraft(defaultDate: string): CsfSubmissionDraft {
  const sqd = Object.fromEntries(
    [CSF_OVERALL_KEY, ...CSF_SQD_STATEMENTS.map((item) => item.id)].map((id) => [id, null]),
  ) as Record<string, number | 'na' | null>

  return {
    name: '',
    age: '',
    sex: '',
    contactNo: '',
    address: '',
    responseDate: defaultDate,
    clientClassifications: [],
    classificationOther: '',
    clientType: '',
    cc1: '',
    cc2: '',
    cc3: '',
    officeUnit: '',
    employeeName: '',
    purposeOfVisit: '',
    sqd,
    comments: '',
    recommendScore: null,
    privacyConsent: false,
    lowRatingReason: '',
  }
}
