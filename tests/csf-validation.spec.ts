import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import {
  changeCsfCc1,
  changeCsfClientType,
  getCsfSurveySettings,
  csfPrivacyText,
  validateCsfStep,
  validateCsfSubmission,
} from '../src/lib/csfSurvey'
import { surveyDatabase, save, validResponse } from './csf-fixtures'

test('client rules cover each step, conditional answers and optional fields', () => {
  const draft = validResponse()
  const settings = getCsfSurveySettings({})
  expect(validateCsfSubmission(draft, settings)).toBeNull()
  expect(
    validateCsfSubmission({ ...draft, privacyConsent: false }, settings)?.step,
  ).toBe(0)
  const internal = changeCsfClientType(draft, 'internal')
  expect(internal.clientClassifications).toEqual(['Internal'])
  expect(
    changeCsfClientType(internal, 'external').clientClassifications,
  ).toEqual([])
  const unaware = changeCsfCc1(draft, 'cc1_d')
  expect([unaware.cc2, unaware.cc3]).toEqual(['cc2_na', 'cc3_na'])
  expect(changeCsfCc1(unaware, 'cc1_a').cc2).toBe('')
  for (const age of ['0', '121', '-1', '2.5', '1e2'])
    expect(validateCsfStep({ ...draft, age }, 0, settings)).toContain('Age')
  for (const age of ['', '1', '120'])
    expect(validateCsfStep({ ...draft, age }, 0, settings)).toBe('')
  expect(
    validateCsfStep({ ...draft, name: 'n'.repeat(121) }, 0, settings),
  ).toContain('Name')
  expect(
    validateCsfStep({ ...draft, privacyConsent: false }, 0, settings),
  ).toContain('consent')
  expect(
    validateCsfStep({ ...draft, contactNo: '123' }, 0, settings),
  ).toContain('disabled')
  expect(validateCsfStep({ ...draft, officeUnit: '' }, 1, settings)).toContain(
    'office',
  )
  expect(
    validateCsfStep({ ...draft, purposeOfVisit: ' ' }, 1, settings),
  ).toContain('purpose')
  expect(validateCsfStep({ ...draft, cc3: '' }, 2, settings)).toContain('CC2')
  expect(
    validateCsfStep(
      { ...draft, sqd: { ...draft.sqd, sqd8: null } },
      3,
      settings,
    ),
  ).toContain('eight')
  expect(
    validateCsfStep({ ...draft, recommendScore: null }, 4, settings),
  ).toContain('recommendation')
  expect(
    validateCsfStep({ ...draft, comments: 'x'.repeat(2001) }, 4, settings),
  ).toContain('2,000')
})

test('migration validates forged requests, saves consent, retries safely and preserves legacy data', async () => {
  const db = await surveyDatabase()
  try {
    const payload = validResponse()
    const first = await save(db, payload)
    expect(first.id).toBeTruthy()
    const duplicate = await save(db, payload)
    expect(duplicate).toEqual(first)
    const concurrentPayload = validResponse()
    const results = await Promise.all([
      save(db, concurrentPayload),
      save(db, concurrentPayload),
    ])
    expect(results[0].id).toBe(results[1].id)
    const stored = (
      await db.query<{ response: Record<string, any> }>(
        'select response from public.csf_responses where id=$1',
        [first.id],
      )
    ).rows[0].response
    expect(stored.privacyConsent).toBe(true)
    expect(stored.privacy.noticeText).toBe(payload.privacyNoticeText)
    expect(stored.privacy.consentedAt).toBeTruthy()
    expect(stored.formRevision).toBe('ISO 9001:2015 CSF v1')
    const forged = {
      ...validResponse(),
      submitted_at: '2001-01-01',
      privacy: { consentedAt: '2001-01-01' },
      unexpectedField: 'ignored',
      sqd: { ...payload.sqd, unexpectedField: 'ignored' },
    }
    const forgedResult = await save(db, forged)
    const sanitized = (
      await db.query<{ response: Record<string, any> }>(
        'select response from public.csf_responses where id=$1',
        [forgedResult.id],
      )
    ).rows[0].response
    expect(sanitized.unexpectedField).toBeUndefined()
    expect(sanitized.sqd.unexpectedField).toBeUndefined()
    expect(sanitized.privacy.consentedAt).not.toBe('2001-01-01')
    const variants: unknown[] = [null, [], {}, { submissionId: randomUUID() }]
    for (const override of [
      { name: 'x'.repeat(121) },
      { age: '0' },
      { age: '121' },
      { age: '1.5' },
      { age: '1e2' },
      { age: [] },
      { sex: '' },
      { clientType: 'invalid' },
      { clientClassifications: ['Others'] },
      { clientType: 'internal', clientClassifications: ['Business'] },
      { clientClassifications: ['Internal'] },
      { clientClassifications: [] },
      { clientClassifications: {} },
      { privacyConsent: false },
      { privacyConsent: 'true' },
      { privacyNoticeText: 'forged' },
      { contactNo: '123' },
      { address: 'Private address' },
      { officeUnit: 'made up' },
      { employeeName: 'x'.repeat(121) },
      { purposeOfVisit: ' ' },
      { purposeOfVisit: 'x'.repeat(301) },
      { cc1: '4' },
      { cc2: '' },
      { cc3: null },
      { cc1: 'cc1_d' },
      { sqd: { ...payload.sqd, sqd1: null } },
      { sqd: { ...payload.sqd, sqd8: 6 } },
      { sqd: { ...payload.sqd, sqd0: '5' } },
      { sqd: { ...payload.sqd, sqd1: 1.2 } },
      { recommendScore: 0 },
      { recommendScore: 11 },
      { recommendScore: 1.5 },
      { recommendScore: '10' },
      { comments: 'x'.repeat(2001) },
      { lowRatingReason: 'x'.repeat(2001) },
      { responseDate: '2026-02-30' },
    ])
      variants.push({ ...payload, submissionId: randomUUID(), ...override })
    for (const invalid of variants)
      await expect(save(db, invalid)).rejects.toThrow()
    await expect(save(db, validResponse(), 'missing')).rejects.toThrow(
      'not found',
    )
    const low = validResponse()
    low.sqd.sqd1 = 1
    await expect(save(db, low)).resolves.toHaveProperty('id') // explanations are requested, optional
    await expect(
      save(db, {
        ...validResponse(),
        cc1: 'cc1_d',
        cc2: 'cc2_na',
        cc3: 'cc3_na',
      }),
    ).resolves.toHaveProperty('id')
    await db.exec(`update public.feedback_forms set is_published=false;`)
    await expect(save(db, validResponse())).rejects.toThrow('not found')
    await db.exec(`update public.feedback_forms set is_published=true;`)
    const count = (
      await db.query<{ count: number }>(
        'select count(*)::int as count from public.csf_responses',
      )
    ).rows[0].count
    const legacy = {
      _paperImport: { batch: 'legacy' },
      clientClassifications: ['Others'],
    }
    await db.query(
      'insert into public.csf_responses (feedback_form_id, response) select id, $1::jsonb from public.feedback_forms',
      [JSON.stringify(legacy)],
    )
    await db.exec(
      await readFile(
        new URL('../supabase/csf-iso-survey.sql', import.meta.url),
        'utf8',
      ),
    )
    expect(
      (
        await db.query<{ count: number }>(
          'select count(*)::int as count from public.csf_responses',
        )
      ).rows[0].count,
    ).toBe(count + 1)
    expect(
      (
        await db.query<{ response: unknown }>(
          'select response from public.csf_responses where submission_id is null',
        )
      ).rows[0].response,
    ).toEqual(legacy)
    const configured = getCsfSurveySettings({
      csfSurvey: {
        agencyName: 'Test agency',
        dpoEmail: 'dpo@example.test',
        retentionPeriod: 'one year',
        privacyNotice: 'Test notice.',
        contactEnabled: true,
        addressEnabled: true,
      },
    })
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [JSON.stringify({ csfSurvey: configured })],
    )
    await expect(
      save(db, {
        ...validResponse(),
        contactNo: '123',
        address: 'Office address',
        privacyNoticeText: csfPrivacyText(configured),
      }),
    ).resolves.toHaveProperty('id')
  } finally {
    await db.close()
  }
})

test('anonymous and inactive accounts cannot read individual answers or reporting view', async () => {
  const db = await surveyDatabase()
  try {
    await db.exec(`set role anon`)
    await expect(save(db, validResponse())).resolves.toHaveProperty('id')
    await expect(
      db.query('select * from public.csf_responses'),
    ).rejects.toThrow('permission denied')
    await expect(
      db.query('select * from public.csf_responses_flat'),
    ).rejects.toThrow('permission denied')
    await expect(
      db.query("insert into public.csf_responses (response) values ('{}')"),
    ).rejects.toThrow('permission denied')
    await db.exec(
      `reset role; insert into public.profiles values ('11111111-1111-4111-8111-111111111111', true);`,
    )
    await db.exec(
      `set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';`,
    )
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(1)
    expect(
      (await db.query('select * from public.csf_responses_flat')).rows,
    ).toHaveLength(1)
    await db.exec(
      `reset role; update public.profiles set is_active=false; set role authenticated;`,
    )
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(0)
    expect(
      (await db.query('select * from public.csf_responses_flat')).rows,
    ).toHaveLength(0)
    await db.exec(`set request.jwt.claim.sub = '';`)
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(0)
  } finally {
    await db.close()
  }
})
