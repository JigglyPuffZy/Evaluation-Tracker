import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { surveyDatabase } from './csf-fixtures'
import { LAB_CRITERIA, LAB_CONSENT } from '../src/lib/labSurvey'

const migration = () =>
  readFile(
    new URL('../supabase/csf-landing-survey.sql', import.meta.url),
    'utf8',
  )

async function landingMock(page: Page, failFirst = false) {
  const db = await surveyDatabase()
  await db.exec(await migration())
  const requests: { form_slug: string; payload: unknown }[] = []
  let failLoad = failFirst
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/supabase/')) {
      if (url.pathname.endsWith('/get_public_landing_form')) {
        if (failLoad)
          return route.fulfill({
            status: 503,
            json: { message: 'Simulated network failure' },
          })
        const { rows } = await db.query<{ form: unknown }>(
          'select public.get_public_landing_form() as form',
        )
        return route.fulfill({ json: rows[0].form })
      }
      const method = url.pathname.split('/').pop()
      if (
        method === 'submit_public_csf' ||
        method === 'submit_public_lab_feedback'
      ) {
        const body = route.request().postDataJSON()
        requests.push(body)
        try {
          const sql =
            method === 'submit_public_csf'
              ? 'select public.submit_public_csf($1,$2::jsonb) as result'
              : 'select public.submit_public_lab_feedback($1,$2::jsonb) as result'
          const { rows } = await db.query<{ result: unknown }>(sql, [
            body.form_slug,
            JSON.stringify(body.payload),
          ])
          return route.fulfill({ json: rows[0].result })
        } catch (error) {
          return route.fulfill({
            status: 400,
            json: {
              code: 'P0001',
              message: error instanceof Error ? error.message : String(error),
            },
          })
        }
      }
      return route.fulfill({
        status: 403,
        json: { message: 'Unexpected test API request' },
      })
    }
    return url.origin === 'http://127.0.0.1:4174'
      ? route.continue()
      : route.abort()
  })
  return {
    db,
    requests,
    recover: () => {
      failLoad = false
    },
  }
}

test('ISO 9001 opens the actual landing questionnaire and saves to its dedicated form without a link', async ({
  page,
}) => {
  test.setTimeout(60000)
  const { db, requests } = await landingMock(page)
  try {
    await page.setViewportSize({ width: 320, height: 900 })
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('textbox', { name: 'Email', exact: true }),
    ).toBeVisible()
    await page
      .getByRole('link', { name: 'ISO 9001 · Office services', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Respondent information',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '6',
    )
    await expect(
      page.getByRole('link', { name: 'Survey', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.getByLabel('Survey link or form code')).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Open survey', exact: true }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath('landing-iso9001-mobile.png'),
    })
    await page
      .getByRole('group', { name: 'Sex *', exact: true })
      .getByRole('radio', { name: 'Female', exact: true })
      .check()
    await page
      .getByRole('group', { name: 'Client type *', exact: true })
      .getByRole('radio', { name: 'External', exact: true })
      .check()
    await page
      .getByRole('group', { name: 'Client classification *', exact: true })
      .getByRole('radio', { name: 'General Citizen', exact: true })
      .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('checkbox', { name: /I have read/ }).check()
    await page.getByLabel('Office visited').selectOption('PSTO Cagayan')
    await page.getByLabel('Purpose of visit').fill('General assistance')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('radio', { name: /4\. I do not know/ }).check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    for (let i = 1; i <= 8; i += 1)
      await page
        .getByRole('row', { name: new RegExp(`^SQD${i}:`) })
        .getByRole('radio')
        .first()
        .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('group', { name: /^Overall satisfaction/ })
      .getByRole('radio', { name: '5 — Excellent', exact: true })
      .check()
    await page
      .getByRole('group', { name: /^How likely/ })
      .getByRole('radio', { name: '10', exact: true })
      .check()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).toBeVisible()
    const stored = await db.query<{ slug: string }>(
      'select f.slug from public.csf_responses r join public.feedback_forms f on f.id=r.feedback_form_id',
    )
    expect(stored.rows).toHaveLength(1)
    expect(stored.rows[0].slug).toBe(requests[0].form_slug)
    expect(stored.rows[0].slug).not.toBe('survey-test')
    await page.getByRole('link', { name: 'Admin', exact: true }).click()
    await expect(
      page.getByRole('textbox', { name: 'Email', exact: true }),
    ).toBeVisible()
  } finally {
    await db.close()
  }
})

test('ISO 17025 loads its actual landing form, retries load failures and saves separately', async ({
  page,
}) => {
  const { db, requests, recover } = await landingMock(page, true)
  try {
    await page.goto('/login?view=survey&survey=iso17025')
    await expect(
      page.getByRole('heading', {
        name: 'Survey temporarily unavailable',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByLabel('Survey link or form code')).toHaveCount(0)
    recover()
    await page.getByRole('button', { name: 'Try again', exact: true }).click()
    await expect(
      page.getByRole('heading', {
        name: 'Respondent information',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '4',
    )
    await page.setViewportSize({ width: 1440, height: 950 })
    await page.screenshot({
      path: test.info().outputPath('landing-iso17025-desktop.png'),
    })
    await page
      .getByLabel('Company Name (optional)', { exact: true })
      .fill('Test Company')
    await page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }).check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('combobox', { name: 'Laboratory *', exact: true })
      .selectOption('Metrology Laboratory')
    await page
      .getByRole('checkbox', { name: 'Calibration Services', exact: true })
      .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    for (const { label } of LAB_CRITERIA) {
      await page
        .getByRole('radio', {
          name: `Satisfaction ${label} 4 Very Satisfactory`,
          exact: true,
        })
        .check()
      await page
        .getByRole('radio', { name: new RegExp(`^Importance ${label} 5 `) })
        .check()
    }
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('group', { name: /^Please indicate your overall perception/ })
      .getByRole('radio', { name: '5 — Excellent', exact: true })
      .check()
    await page
      .getByRole('group', { name: /^How likely is it/ })
      .getByRole('radio', { name: '8', exact: true })
      .check()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).toBeVisible()
    const stored = await db.query<{ slug: string }>(
      'select f.slug from public.lab_responses r join public.feedback_forms f on f.id=r.feedback_form_id',
    )
    expect(stored.rows).toHaveLength(1)
    expect(stored.rows[0].slug).toBe(requests[0].form_slug)
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(0)
    await page
      .getByRole('link', { name: 'ISO 9001 · Office services', exact: true })
      .click()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '6',
    )
    await expect(
      page.getByRole('heading', {
        name: 'Respondent information',
        exact: true,
      }),
    ).toBeVisible()
  } finally {
    await db.close()
  }
})

test('landing setup is idempotent, preserves existing data and exposes only its published default', async () => {
  const db = await surveyDatabase()
  try {
    const before = (
      await db.query(
        "select * from public.feedback_forms where slug='survey-test'",
      )
    ).rows[0]
    await db.exec(
      "insert into public.csf_responses(feedback_form_id,response) select id,'{\"legacy\":true}'::jsonb from public.feedback_forms where slug='survey-test'",
    )
    await db.exec(await migration())
    await db.exec(await migration())
    expect(
      (
        await db.query(
          "select * from public.feedback_forms where section_config->'landingSurvey'='true'::jsonb",
        )
      ).rows,
    ).toHaveLength(1)
    expect(
      (
        await db.query(
          "select * from public.feedback_forms where slug='survey-test'",
        )
      ).rows[0],
    ).toEqual(before)
    expect(
      (
        await db.query<{ response: unknown }>(
          'select response from public.csf_responses',
        )
      ).rows[0].response,
    ).toEqual({ legacy: true })
    await db.exec('set role anon')
    const result = (
      await db.query<{
        form: {
          slug: string
          form_type: string
          section_config: { landingSurvey: boolean }
        }
      }>('select public.get_public_landing_form() as form')
    ).rows[0].form
    expect(result.slug).not.toBe('survey-test')
    expect(result.form_type).toBe('csf')
    expect(result.section_config.landingSurvey).toBe(true)
    await expect(
      db.query('select * from public.csf_responses'),
    ).rejects.toThrow('permission denied')
    await db.exec(
      "reset role; update public.feedback_forms set is_published=false where section_config->'landingSurvey'='true'::jsonb; set role anon",
    )
    expect(
      (
        await db.query<{ form: unknown }>(
          'select public.get_public_landing_form() as form',
        )
      ).rows[0].form,
    ).toBeNull()
    await db.exec('reset role')
    await db.exec(await migration())
    expect(
      (
        await db.query<{ form: unknown }>(
          'select public.get_public_landing_form() as form',
        )
      ).rows[0].form,
    ).toBeNull()
  } finally {
    await db.close()
  }
})
