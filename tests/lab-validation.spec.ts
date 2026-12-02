import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import {
  surveyDatabase,
  save as saveOffice,
  validResponse,
} from './csf-fixtures'
import {
  getLabSurveySettings,
  validateLabStep,
  validateLabSubmission,
  changeLabBusiness,
  LAB_CRITERIA,
} from '../src/lib/labSurvey'

import { validLabResponse, saveLab } from './lab-fixtures'

test('laboratory client rules require every rating and clear Others text', () => {
  const draft = validLabResponse()
  expect(validateLabSubmission(draft)).toBeNull()
  const other = {
    ...draft,
    natureOfBusiness: 'Others',
    businessOther: 'Manufacturing',
  }
  expect(changeLabBusiness(other, 'Government').businessOther).toBe('')
  expect(validateLabStep({ ...other, businessOther: ' ' }, 0)).toContain(
    'specify',
  )
  expect(validateLabStep({ ...draft, privacyConsent: false }, 0)).toContain(
    'consent',
  )
  expect(
    validateLabStep({ ...draft, companyName: 'x'.repeat(151) }, 0),
  ).toContain('150')
  expect(validateLabStep({ ...draft, laboratory: '' }, 1)).toContain(
    'laboratory',
  )
  expect(validateLabStep({ ...draft, services: [] }, 1)).toContain('service')
  expect(
    validateLabStep(
      { ...draft, services: ['Calibration Services', 'Calibration Services'] },
      1,
    ),
  ).toContain('service')
  for (const table of ['satisfaction', 'importance'] as const)
    for (const { id } of LAB_CRITERIA) {
      expect(
        validateLabStep(
          { ...draft, [table]: { ...draft[table], [id]: null } },
          2,
        ),
      ).toContain('both')
    }
  expect(validateLabStep({ ...draft, overallPerception: null }, 3)).toContain(
    'overall',
  )
  expect(validateLabStep({ ...draft, recommendScore: null }, 3)).toContain(
    'recommendation',
  )
  expect(
    validateLabStep({ ...draft, comments: 'x'.repeat(2001) }, 3),
  ).toContain('2,000')
  expect(
    getLabSurveySettings({
      labSurvey: {
        importanceLabels: [
          'Excellent',
          'Poor',
          'Satisfactory',
          'Fair',
          'Very important',
        ],
      },
    }).importanceLabels,
  ).toEqual([
    'Not important',
    'Slightly important',
    'Moderately important',
    'Very important',
    'Very important',
  ])
})

test('laboratory RPC validates requests, separates tables and saves authoritative consent and configuration', async () => {
  const db = await surveyDatabase()
  try {
    const payload = validLabResponse()
    const saved = await saveLab(db, payload)
    expect(await saveLab(db, payload)).toEqual(saved)
    const concurrency = validLabResponse()
    const repeated = await Promise.all([
      saveLab(db, concurrency),
      saveLab(db, concurrency),
    ])
    expect(repeated[0].id).toBe(repeated[1].id)
    const office = { ...validResponse(), submissionId: payload.submissionId }
    await saveOffice(db, office)
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(1)
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(2)
    const stored = (
      await db.query<{
        response: Record<string, any>
        survey_type: string
        submitted_at: string
      }>('select * from public.lab_responses where id=$1', [saved.id])
    ).rows[0]
    expect(stored.survey_type).toBe('iso17025')
    expect(stored.response.satisfaction.quality).toBe(5)
    expect(stored.response.importance.quality).toBe(2)
    expect(stored.response.privacyConsent).toBe(true)
    expect(stored.response.privacy.noticeText).toBe(payload.privacyNoticeText)
    expect(stored.response.privacy.consentedAt).toBeTruthy()
    const variants: unknown[] = [null, [], {}, { submissionId: randomUUID() }]
    for (const override of [
      { surveyType: 'iso9001' },
      { name: 'x'.repeat(121) },
      { companyName: 'x'.repeat(151) },
      { companyName: null },
      { natureOfBusiness: 'Invalid' },
      { natureOfBusiness: 'Others' },
      { businessOther: 'uncleared' },
      { natureOfBusiness: 'Others', businessOther: 'x'.repeat(101) },
      { marketType: 'Invalid' },
      { laboratory: '' },
      { laboratory: 'Other Laboratory' },
      { services: [] },
      { services: {} },
      { services: [null] },
      { services: ['Invalid'] },
      { services: ['Calibration Services', 'Calibration Services'] },
      { privacyConsent: false },
      { privacyConsent: 'true' },
      { privacyNoticeText: 'forged' },
      { surveyTitle: 'forged' },
      { surveyVersion: 'forged' },
      { importanceLabels: ['Excellent'] },
      { overallPerception: 0 },
      { overallPerception: '5' },
      { overallPerception: 6 },
      { recommendScore: 0 },
      { recommendScore: 11 },
      { recommendScore: 1.5 },
      { recommendScore: '10' },
      { comments: 'x'.repeat(2001) },
      { responseDate: '2026-02-30' },
    ])
      variants.push({ ...payload, submissionId: randomUUID(), ...override })
    for (const table of ['satisfaction', 'importance'] as const)
      for (const { id } of LAB_CRITERIA)
        for (const value of [null, '5', 0, 6, 1.5]) {
          variants.push({
            ...payload,
            submissionId: randomUUID(),
            [table]: { ...payload[table], [id]: value },
          })
        }
    for (const invalid of variants)
      await expect(saveLab(db, invalid)).rejects.toThrow()
    await expect(saveLab(db, validLabResponse(), 'missing')).rejects.toThrow(
      'not found',
    )
    await db.exec('update public.feedback_forms set is_published=false')
    await expect(saveLab(db, validLabResponse())).rejects.toThrow('not found')
    await db.exec('update public.feedback_forms set is_published=true')
    await expect(
      saveLab(db, {
        ...validLabResponse(),
        natureOfBusiness: 'Others',
        businessOther: 'Manufacturing',
        services: ['Calibration Services', 'Microbiological Testing'],
      }),
    ).resolves.toHaveProperty('id')
    const config = {
      labSurvey: {
        title: 'Laboratory feedback 2027',
        version: 'Revision 2',
        agencyName: 'Agency',
        purpose: 'Improve lab services.',
        dpoEmail: 'dpo@example.test',
        retentionPeriod: 'one year',
        importanceLabels: [
          'Not needed',
          'Slightly needed',
          'Moderately needed',
          'Very needed',
          'Essential',
        ],
      },
    }
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [JSON.stringify(config)],
    )
    const custom = validLabResponse(config)
    await expect(
      saveLab(db, { ...custom, surveyVersion: 'stale' }),
    ).rejects.toThrow('settings have changed')
    await expect(saveLab(db, custom)).resolves.toHaveProperty('id')
    const settings = (
      await db.query<{ result: unknown }>(
        'select public.lab_survey_settings($1::jsonb) as result',
        [JSON.stringify(config)],
      )
    ).rows[0].result
    expect(settings).toEqual(getLabSurveySettings(config))
    const count = (await db.query('select * from public.lab_responses')).rows
      .length
    await db.exec(
      await readFile(
        new URL('../supabase/csf-iso17025.sql', import.meta.url),
        'utf8',
      ),
    )
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(count)
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(1)
  } finally {
    await db.close()
  }
})

test('laboratory answers can only be read by existing authorized active accounts', async () => {
  const db = await surveyDatabase()
  try {
    await db.exec('set role anon')
    await expect(saveLab(db, validLabResponse())).resolves.toHaveProperty('id')
    await expect(
      db.query('select * from public.lab_responses'),
    ).rejects.toThrow('permission denied')
    await expect(
      db.query("insert into public.lab_responses(response) values('{}')"),
    ).rejects.toThrow('permission denied')
    await db.exec(
      "reset role; insert into public.profiles values('11111111-1111-4111-8111-111111111111', true); set role authenticated; set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111'",
    )
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(1)
    await expect(
      db.query("update public.lab_responses set response='{}'"),
    ).rejects.toThrow('permission denied')
    await db.exec(
      'reset role; update public.profiles set is_active=false; set role authenticated',
    )
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(0)
    await db.exec("set request.jwt.claim.sub=''")
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(0)
  } finally {
    await db.close()
  }
})
