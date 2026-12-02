import {
  CSF_CC1_OPTIONS,
  CSF_CC2_OPTIONS,
  CSF_CC3_OPTIONS,
  CSF_SQD_STATEMENTS,
  type CsfSectionConfig,
  type CsfSubmissionDraft,
} from '../types/csfForm'

export const CSF_OFFICES = [
  'PSTO Batanes',
  'PSTO Cagayan',
  'PSTO Isabela',
  'PSTO Nueva Vizcaya',
  'PSTO Quirino',
  'Management Information Services (MIS)',
  'CVHRDC',
  'Accounting Unit',
  'Budget Unit',
  'Cashier Unit',
  'Purchasing Unit',
  'Human Resource',
  'Scholarship Unit',
  'CEST RPMO',
  'SETUP RPMO',
] as const

export const CSF_SURVEY_CLASSIFICATIONS = [
  'General Citizen',
  'Business',
  'Government',
  'Student',
  'Internal',
] as const
export const CSF_SURVEY_STEPS = [
  'Respondent information',
  'Office & visit',
  'Citizen’s Charter',
  'Service quality',
  'Satisfaction & recommendation',
  'Completion',
] as const

export type CsfSurveySettings = {
  agencyName: string
  dpoEmail: string
  retentionPeriod: string
  privacyNotice: string
  contactEnabled: boolean
  addressEnabled: boolean
}

export const DEFAULT_CSF_SURVEY_SETTINGS: CsfSurveySettings = {
  agencyName: 'DOST Regional Office No. 02',
  dpoEmail: '',
  retentionPeriod: 'the agency’s approved records retention period',
  privacyNotice:
    'We collect your answers to measure satisfaction and improve our services. Authorized staff may review your response. Optional personal details may be left blank.',
  contactEnabled: false,
  addressEnabled: false,
}

export function getCsfSurveySettings(
  config: CsfSectionConfig,
): CsfSurveySettings {
  const raw = config.csfSurvey
  const settings =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}
  const text = (key: keyof CsfSurveySettings) =>
    typeof settings[key] === 'string' && String(settings[key]).trim()
      ? String(settings[key]).trim()
      : String(DEFAULT_CSF_SURVEY_SETTINGS[key])
  return {
    agencyName: text('agencyName'),
    dpoEmail: text('dpoEmail'),
    retentionPeriod: text('retentionPeriod'),
    privacyNotice: text('privacyNotice'),
    contactEnabled: settings.contactEnabled === true,
    addressEnabled: settings.addressEnabled === true,
  }
}

export function csfPrivacyText(settings: CsfSurveySettings): string {
  return `${settings.agencyName}: ${settings.privacyNotice} We retain responses for ${settings.retentionPeriod}.${settings.dpoEmail ? ` For privacy questions, contact the DPO at ${settings.dpoEmail}.` : ''}`
}

export function csfToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function changeCsfClientType(
  draft: CsfSubmissionDraft,
  clientType: 'internal' | 'external',
): CsfSubmissionDraft {
  return {
    ...draft,
    clientType,
    classificationOther: '',
    clientClassifications:
      clientType === 'internal'
        ? ['Internal']
        : draft.clientClassifications.filter((item) => item !== 'Internal'),
  }
}

export function changeCsfCc1(
  draft: CsfSubmissionDraft,
  cc1: string,
): CsfSubmissionDraft {
  return {
    ...draft,
    cc1,
    cc2: cc1 === 'cc1_d' ? 'cc2_na' : draft.cc1 === 'cc1_d' ? '' : draft.cc2,
    cc3: cc1 === 'cc1_d' ? 'cc3_na' : draft.cc1 === 'cc1_d' ? '' : draft.cc3,
  }
}

export function hasLowCsfRating(draft: CsfSubmissionDraft): boolean {
  return CSF_SQD_STATEMENTS.some(
    ({ id }) => typeof draft.sqd[id] === 'number' && Number(draft.sqd[id]) <= 3,
  )
}

export function validateCsfStep(
  draft: CsfSubmissionDraft,
  step: number,
  settings: CsfSurveySettings,
): string {
  if (step === 0) {
    if (draft.name.length > 120) return 'Name must be 120 characters or fewer.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.responseDate))
      return 'A valid response date is required.'
    if (
      draft.age !== '' &&
      (!/^\d{1,3}$/.test(draft.age) ||
        Number(draft.age) < 1 ||
        Number(draft.age) > 120)
    )
      return 'Age must be a whole number from 1 to 120.'
    if (!['male', 'female'].includes(draft.sex))
      return 'Please select Male or Female.'
    if (!['internal', 'external'].includes(draft.clientType))
      return 'Please select a client type.'
    if (
      draft.clientClassifications.length !== 1 ||
      !CSF_SURVEY_CLASSIFICATIONS.some(
        (item) => item === draft.clientClassifications[0],
      )
    )
      return 'Please select a client classification.'
    if (
      (draft.clientType === 'internal') !==
      (draft.clientClassifications[0] === 'Internal')
    )
      return 'Client classification must match the client type.'
  }
  if (step === 1) {
    if (
      (!settings.contactEnabled && draft.contactNo) ||
      (!settings.addressEnabled && draft.address)
    )
      return 'Contact and address collection is disabled for this form.'
    if (draft.contactNo.length > 40 || draft.address.length > 500)
      return 'Contact number must be at most 40 characters and address at most 500.'
    if (draft.privacyConsent !== true)
      return 'Please consent to the data privacy notice before continuing.'
    if (!CSF_OFFICES.some((office) => office === draft.officeUnit))
      return 'Please select the office you visited.'
    if (draft.employeeName.length > 120)
      return 'Employee name must be 120 characters or fewer.'
    if (!draft.purposeOfVisit.trim() || draft.purposeOfVisit.length > 300)
      return 'Please enter the purpose of your visit (up to 300 characters).'
  }
  if (step === 2) {
    if (!CSF_CC1_OPTIONS.some((item) => item.id === draft.cc1))
      return 'Please answer CC1.'
    if (
      !CSF_CC2_OPTIONS.some((item) => item.id === draft.cc2) ||
      !CSF_CC3_OPTIONS.some((item) => item.id === draft.cc3)
    )
      return 'Please answer CC2 and CC3.'
    if (
      draft.cc1 === 'cc1_d' &&
      (draft.cc2 !== 'cc2_na' || draft.cc3 !== 'cc3_na')
    )
      return 'CC2 and CC3 must be N/A when CC1 is option 4.'
  }
  if (
    step === 3 &&
    CSF_SQD_STATEMENTS.some(
      ({ id }) =>
        !Number.isInteger(draft.sqd[id]) ||
        Number(draft.sqd[id]) < 1 ||
        Number(draft.sqd[id]) > 5,
    )
  )
    return 'Please rate all eight service quality statements from 1 to 5.'
  if (step === 4) {
    const overall = draft.sqd.sqd0
    if (
      !Number.isInteger(overall) ||
      Number(overall) < 1 ||
      Number(overall) > 5
    )
      return 'Please select overall satisfaction from 1 to 5.'
    if (
      !Number.isInteger(draft.recommendScore) ||
      Number(draft.recommendScore) < 1 ||
      Number(draft.recommendScore) > 10
    )
      return 'Please select a recommendation score from 1 to 10.'
    if (
      draft.comments.length > 2000 ||
      (draft.lowRatingReason?.length ?? 0) > 2000
    )
      return 'Comments and explanations must each be 2,000 characters or fewer.'
  }
  return ''
}

export function validateCsfSubmission(
  draft: CsfSubmissionDraft,
  settings: CsfSurveySettings,
): { step: number; message: string } | null {
  for (let step = 0; step < 5; step += 1) {
    const message = validateCsfStep(draft, step, settings)
    if (message) return { step, message }
  }
  return null
}
