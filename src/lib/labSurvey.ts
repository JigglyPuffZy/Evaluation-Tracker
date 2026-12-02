import type { CsfSectionConfig } from '../types/csfForm'
import { csfToday } from './csfSurvey'

export const LABORATORIES = [
  'Microbiological Laboratory',
  'Metrology Laboratory',
  'Chemical Laboratory',
] as const
export const LAB_SERVICES = [
  'Microbiological Testing',
  'Physio-chemical Testing',
  'Calibration Services',
] as const
export const LAB_BUSINESSES = [
  'Food / Beverage',
  'Agriculture',
  'Academe',
  'Government',
  'Not Applicable',
  'Others',
] as const
export const LAB_MARKETS = ['Local', 'Export', 'Not Applicable'] as const
export const LAB_CRITERIA = [
  { id: 'quality', label: 'Quality' },
  { id: 'deliveryTime', label: 'Delivery Time' },
  { id: 'cost', label: 'Cost' },
  { id: 'staffAttitude', label: 'Attitude of Staff' },
] as const
export const LAB_STEPS = [
  'Respondent information',
  'Laboratory & services',
  'Ratings',
  'Overall perception & recommendation',
] as const
export const LAB_SATISFACTION_LABELS = [
  'Poor',
  'Fair',
  'Satisfactory',
  'Very Satisfactory',
  'Excellent',
]
export const LAB_CONSENT =
  'I have read the notice above and agree to the processing of my information for this survey.'
export type LabCriterion = (typeof LAB_CRITERIA)[number]['id']
export type LabRatings = Record<LabCriterion, number | null>
export type LabSurveySettings = {
  title: string
  version: string
  agencyName: string
  purpose: string
  dpoEmail: string
  retentionPeriod: string
  importanceLabels: string[]
}
export const DEFAULT_LAB_SETTINGS: LabSurveySettings = {
  title: 'Customer Satisfaction Feedback',
  version: 'ISO 17025 laboratory survey v1',
  agencyName: 'DOST Regional Office No. 02',
  purpose:
    'We collect survey information to measure satisfaction and improve our laboratory testing and calibration services.',
  dpoEmail: '',
  retentionPeriod: 'the agency’s approved records retention period',
  importanceLabels: [
    'Not important',
    'Slightly important',
    'Moderately important',
    'Very important',
    'Extremely important',
  ],
}

export function validImportanceLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.trim().length <= 80 &&
    !/\b(excellent|poor|satisfactory|fair)\b/i.test(value)
  )
}

export function getLabSurveySettings(
  config: CsfSectionConfig,
): LabSurveySettings {
  const raw = config.labSurvey
  const values =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {}
  const text = (
    key: Exclude<keyof LabSurveySettings, 'importanceLabels'>,
    max: number,
  ) => {
    const value = values[key]
    return typeof value === 'string' &&
      value.trim() &&
      value.trim().length <= max
      ? value.trim()
      : DEFAULT_LAB_SETTINGS[key]
  }
  return {
    title: text('title', 150),
    version: text('version', 80),
    agencyName: text('agencyName', 200),
    purpose: text('purpose', 1000),
    dpoEmail: text('dpoEmail', 254),
    retentionPeriod: text('retentionPeriod', 200),
    importanceLabels: DEFAULT_LAB_SETTINGS.importanceLabels.map(
      (fallback, index) => {
        const value = Array.isArray(values.importanceLabels)
          ? values.importanceLabels[index]
          : undefined
        return validImportanceLabel(value) ? value.trim() : fallback
      },
    ),
  }
}

export function labPrivacyText(settings: LabSurveySettings): string {
  return `${settings.agencyName}: ${settings.purpose} Only authorized agency staff may access individual responses. Results are reported in aggregate. Participation is voluntary and personal information is optional. Under RA 10173, you may exercise your rights to be informed, access and correct your data, object to processing or withdraw consent, request erasure or blocking where applicable, and complain to the National Privacy Commission. We retain responses for ${settings.retentionPeriod}.${settings.dpoEmail ? ` Contact the DPO at ${settings.dpoEmail} to ask questions or exercise your rights.` : ' Contact the agency’s DPO to ask questions or exercise your rights.'}`
}

export type LabSubmissionDraft = {
  surveyType: 'iso17025'
  submissionId: string
  name: string
  responseDate: string
  companyName: string
  natureOfBusiness: string
  businessOther: string
  marketType: string
  laboratory: string
  services: string[]
  satisfaction: LabRatings
  importance: LabRatings
  overallPerception: number | null
  recommendScore: number | null
  comments: string
  privacyConsent: boolean
  privacyNoticeText?: string
  surveyTitle?: string
  surveyVersion?: string
  importanceLabels?: string[]
}

export function createEmptyLabDraft(): LabSubmissionDraft {
  const ratings = () =>
    Object.fromEntries(
      LAB_CRITERIA.map((item) => [item.id, null]),
    ) as LabRatings
  return {
    surveyType: 'iso17025',
    submissionId: crypto.randomUUID(),
    name: '',
    responseDate: csfToday(),
    companyName: '',
    natureOfBusiness: '',
    businessOther: '',
    marketType: '',
    laboratory: '',
    services: [],
    satisfaction: ratings(),
    importance: ratings(),
    overallPerception: null,
    recommendScore: null,
    comments: '',
    privacyConsent: false,
  }
}

export function changeLabBusiness(
  draft: LabSubmissionDraft,
  natureOfBusiness: string,
): LabSubmissionDraft {
  return {
    ...draft,
    natureOfBusiness,
    businessOther: natureOfBusiness === 'Others' ? draft.businessOther : '',
  }
}

export function validateLabStep(
  draft: LabSubmissionDraft,
  step: number,
): string {
  if (step === 0) {
    if (draft.name.length > 120 || draft.companyName.length > 150)
      return 'Name must be at most 120 characters and company name at most 150.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.responseDate))
      return 'A valid response date is required.'
    if (
      draft.natureOfBusiness &&
      !LAB_BUSINESSES.some((item) => item === draft.natureOfBusiness)
    )
      return 'Please select a valid nature of business.'
    if (
      draft.businessOther.length > 100 ||
      (draft.natureOfBusiness === 'Others' && !draft.businessOther.trim()) ||
      (draft.natureOfBusiness !== 'Others' && draft.businessOther !== '')
    )
      return 'Please specify the other nature of business (up to 100 characters).'
    if (
      draft.marketType &&
      !LAB_MARKETS.some((item) => item === draft.marketType)
    )
      return 'Please select a valid market type.'
    if (draft.privacyConsent !== true)
      return 'Please consent to the data privacy notice before continuing.'
  }
  if (step === 1) {
    if (!LABORATORIES.some((item) => item === draft.laboratory))
      return 'Please select a laboratory.'
    if (
      !draft.services.length ||
      new Set(draft.services).size !== draft.services.length ||
      draft.services.some(
        (service) => !LAB_SERVICES.some((item) => item === service),
      )
    )
      return 'Please select at least one service availed.'
  }
  const rating = (value: number | null) =>
    Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5
  if (
    step === 2 &&
    LAB_CRITERIA.some(
      ({ id }) =>
        !rating(draft.satisfaction[id]) || !rating(draft.importance[id]),
    )
  )
    return 'Please rate all four criteria in both satisfaction and importance tables.'
  if (step === 3) {
    if (!rating(draft.overallPerception))
      return 'Please rate your overall perception from 1 to 5.'
    if (
      !Number.isInteger(draft.recommendScore) ||
      Number(draft.recommendScore) < 1 ||
      Number(draft.recommendScore) > 10
    )
      return 'Please select a recommendation score from 1 to 10.'
    if (draft.comments.length > 2000)
      return 'Comments must be 2,000 characters or fewer.'
  }
  return ''
}

export function validateLabSubmission(
  draft: LabSubmissionDraft,
): { step: number; message: string } | null {
  if (draft.surveyType !== 'iso17025')
    return { step: 0, message: 'Invalid survey type.' }
  for (let step = 0; step < 4; step += 1) {
    const message = validateLabStep(draft, step)
    if (message) return { step, message }
  }
  return null
}
