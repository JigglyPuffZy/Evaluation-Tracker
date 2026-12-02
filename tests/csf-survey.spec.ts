import { test, expect, type Page } from '@playwright/test'
import { surveyDatabase, save } from './csf-fixtures'

async function respondent(page: Page) {
  await page
    .getByLabel('Name (optional)', { exact: true })
    .fill('Test respondent')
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
    .getByRole('radio', { name: 'Business', exact: true })
    .check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: /I have read/ })).not.toBeChecked()
  await page.getByRole('checkbox', { name: /I have read/ }).check()
}

async function finishAnswers(page: Page, recommend = true) {
  await page.getByLabel('Office visited').selectOption('PSTO Cagayan')
  await page.getByLabel('Purpose of visit').fill('Testing services')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByRole('radio', { name: /4\. I do not know/ }).check()
  await expect(
    page
      .getByRole('group', { name: 'CC2 — Visibility *', exact: true })
      .getByRole('radio')
      .first(),
  ).toBeDisabled()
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
  if (recommend)
    await page
      .getByRole('group', { name: /^How likely/ })
      .getByRole('radio', { name: '10', exact: true })
      .check()
}

async function mockSurvey(
  page: Page,
  options: { loseFirstSave?: boolean; emptyReceipt?: boolean } = {},
) {
  const db = await surveyDatabase()
  const requests: any[] = []
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/supabase/')) {
      const method = url.pathname.split('/').pop()
      if (method === 'get_public_feedback_form') {
        const { rows } = await db.query<{ form: unknown }>(
          "select public.get_public_feedback_form('survey-test') as form",
        )
        return route.fulfill({ json: rows[0].form })
      }
      if (method === 'submit_public_csf') {
        const body = route.request().postDataJSON()
        requests.push(body)
        try {
          const result = await save(db, body.payload, body.form_slug)
          if (options.emptyReceipt) return route.fulfill({ json: {} })
          if (options.loseFirstSave && requests.length === 1)
            return route.fulfill({
              status: 503,
              json: { message: 'Simulated lost save confirmation' },
            })
          return route.fulfill({ json: result })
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
    if (url.origin === 'http://127.0.0.1:4174') return route.continue()
    return route.abort() // No request can reach the live backend or other external services.
  })
  return { db, requests }
}

test('navigation, conditional fields, validation and responsive cards preserve answers', async ({
  page,
}) => {
  const { db, requests } = await mockSurvey(page)
  try {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/f/survey-test')
    await expect(page.getByLabel('Date', { exact: true })).toHaveAttribute(
      'readonly',
      '',
    )
    await expect(page.getByLabel('Contact number')).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: /I have read/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Male or Female')
    await page
      .getByRole('group', { name: 'Client type *', exact: true })
      .getByRole('radio', { name: 'Internal', exact: true })
      .check()
    await expect(
      page
        .getByRole('group', {
          name: 'Client classification *',
          exact: true,
        })
        .getByRole('radio', { name: 'Internal', exact: true }),
    ).toBeChecked()
    await expect(
      page
        .getByRole('group', {
          name: 'Client classification *',
          exact: true,
        })
        .getByRole('radio', { name: 'Internal', exact: true }),
    ).toBeDisabled()
    await page
      .getByRole('group', { name: 'Client type *', exact: true })
      .getByRole('radio', { name: 'External', exact: true })
      .check()
    await expect(
      page
        .getByRole('group', {
          name: 'Client classification *',
          exact: true,
        })
        .locator('input:checked'),
    ).toHaveCount(0)
    await page.getByLabel('Age (optional)', { exact: true }).fill('1.5')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('whole number')
    await page.getByLabel('Age (optional)', { exact: true }).fill('')
    await page
      .getByRole('group', { name: 'Sex *', exact: true })
      .getByRole('radio', { name: 'Female', exact: true })
      .check()
    await page
      .getByRole('group', { name: 'Client classification *', exact: true })
      .getByRole('radio', { name: 'Business', exact: true })
      .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByLabel('Contact number')).toBeDisabled()
    await expect(
      page.getByLabel('Address (disabled)', { exact: true }),
    ).toBeDisabled()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('consent')
    await page.getByRole('checkbox', { name: /I have read/ }).check()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.getByLabel('Name (optional)', { exact: true }).fill('Retained name')
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('Retained name')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByLabel('Office visited').selectOption('PSTO Cagayan')
    await page.getByLabel('Purpose of visit').fill('Product advice')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('radio', { name: /4\. I do not know/ }).check()
    await expect(
      page.getByRole('radio', { name: 'N/A', exact: true }).first(),
    ).toBeChecked()
    await expect(
      page.getByRole('radio', { name: 'N/A', exact: true }).first(),
    ).toBeDisabled()
    await page.getByRole('radio', { name: /1\. I know/ }).check()
    await expect(
      page.getByRole('radio', { name: 'N/A', exact: true }).first(),
    ).not.toBeChecked()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('CC2 and CC3')
    await page.getByRole('radio', { name: /4\. I do not know/ }).check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('eight')
    for (let i = 1; i <= 8; i += 1)
      await page
        .getByRole('row', { name: new RegExp(`^SQD${i}:`) })
        .getByRole('radio')
        .nth(i === 1 ? 4 : 0)
        .check()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath('csf-mobile.png'),
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByLabel(/Please explain/)).toBeVisible()
    await page.getByLabel(/Please explain/).fill('Waiting time could improve')
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
      page
        .getByRole('row', { name: /^SQD1:/ })
        .getByRole('radio')
        .last(),
    ).toBeChecked()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByLabel(/Please explain/)).toHaveValue(
      'Waiting time could improve',
    )
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.screenshot({
      path: test.info().outputPath('csf-desktop.png'),
      fullPage: true,
    })
    expect(requests).toHaveLength(0)
  } finally {
    await db.close()
  }
})

test('save commits before completion; retry and repeated clicks create exactly one response', async ({
  page,
}) => {
  const { db, requests } = await mockSurvey(page, { loseFirstSave: true })
  try {
    await page.goto('/f/survey-test')
    await respondent(page)
    await finishAnswers(page)
    await page
      .getByRole('textbox', { name: /Comments \/ suggestions/ })
      .fill('Thank you')
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('Please retry')
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).not.toBeVisible()
    await expect(
      page.getByRole('textbox', { name: /Comments \/ suggestions/ }),
    ).toHaveValue('Thank you')
    await expect(
      page.getByRole('textbox', { name: /Comments \/ suggestions/ }),
    ).toBeDisabled()
    await expect(
      page.getByRole('button', { name: 'Back', exact: true }),
    ).toBeDisabled()
    // Hold the confirmation while checking all submission controls are disabled.
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/rpc/submit_public_csf', async (route) => {
      await gate
      await route.fallback()
    })
    await page
      .getByRole('button', { name: 'Retry submission', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Saving…', exact: true }),
    ).toBeDisabled()
    release()
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).toBeVisible()
    expect(requests).toHaveLength(2)
    expect(requests[0]).toEqual(requests[1])
    expect(
      (
        await db.query<{ count: number }>(
          'select count(*)::int as count from public.csf_responses',
        )
      ).rows[0].count,
    ).toBe(1)
    await page
      .getByRole('button', { name: 'Submit another response', exact: true })
      .click()
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('')
    await expect(
      page.getByRole('checkbox', { name: /I have read/ }),
    ).toHaveCount(0)
    await respondent(page)
    await finishAnswers(page)
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).toBeVisible()
    expect(requests[2].payload.submissionId).not.toBe(
      requests[0].payload.submissionId,
    )
    expect(
      (
        await db.query<{ count: number }>(
          'select count(*)::int as count from public.csf_responses',
        )
      ).rows[0].count,
    ).toBe(2)
  } finally {
    await db.close()
  }
})

test('no completion without a receipt; missing recommendation does not submit', async ({
  page,
}) => {
  const { db, requests } = await mockSurvey(page, { emptyReceipt: true })
  try {
    await page.goto('/f/survey-test')
    await respondent(page)
    await finishAnswers(page, false)
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('recommendation score')
    expect(requests).toHaveLength(0)
    await page
      .getByRole('group', { name: /^How likely/ })
      .getByRole('radio', { name: '10', exact: true })
      .check()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('Please retry')
    await expect(
      page.getByRole('button', { name: 'Submit another response' }),
    ).not.toBeVisible()
    expect(requests).toHaveLength(1)
  } finally {
    await db.close()
  }
})

test('changed privacy settings require fresh consent and preserve the entered response', async ({
  page,
}) => {
  const { db, requests } = await mockSurvey(page)
  try {
    await page.goto('/f/survey-test')
    await respondent(page)
    await finishAnswers(page)
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [
        JSON.stringify({
          csfSurvey: {
            privacyNotice: 'Updated privacy notice.',
            contactEnabled: true,
            addressEnabled: true,
          },
        }),
      ],
    )
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Office & visit',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('alert')).toContainText(
      'privacy notice has changed',
    )
    await expect(
      page.getByRole('checkbox', { name: /I have read/ }),
    ).not.toBeChecked()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('Test respondent')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByText(/Updated privacy notice\./)).toBeVisible()
    await expect(
      page.getByLabel('Contact number (optional)', { exact: true }),
    ).toBeEnabled()
    await page
      .getByLabel('Contact number (optional)', { exact: true })
      .fill('1234567')
    await page
      .getByLabel('Address (optional)', { exact: true })
      .fill('Test office')
    await page.getByRole('checkbox', { name: /I have read/ }).check()
    for (let i = 0; i < 3; i += 1)
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).toBeVisible()
    expect(requests).toHaveLength(2)
    const stored = (
      await db.query<{
        response: {
          contactNo: string
          address: string
          privacy: { noticeText: string }
        }
      }>('select response from public.csf_responses')
    ).rows
    expect(stored).toHaveLength(1)
    expect(stored[0].response.contactNo).toBe('1234567')
    expect(stored[0].response.address).toBe('Test office')
    expect(stored[0].response.privacy.noticeText).toContain(
      'Updated privacy notice.',
    )
  } finally {
    await db.close()
  }
})

test('disabling contact collection during a response preserves the draft without collecting disabled fields', async ({
  page,
}) => {
  const { db, requests } = await mockSurvey(page)
  try {
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [
        JSON.stringify({
          csfSurvey: { contactEnabled: true, addressEnabled: true },
        }),
      ],
    )
    await page.goto('/f/survey-test')
    await respondent(page)
    await page
      .getByLabel('Contact number (optional)', { exact: true })
      .fill('1234567')
    await page
      .getByLabel('Address (optional)', { exact: true })
      .fill('Test office')
    await finishAnswers(page)
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [
        JSON.stringify({
          csfSurvey: { contactEnabled: false, addressEnabled: false },
        }),
      ],
    )
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText(
      'collection is disabled',
    )
    await expect(
      page.getByRole('button', { name: 'Back', exact: true }),
    ).toBeEnabled()
    for (let i = 0; i < 3; i += 1)
      await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
      page.getByLabel('Contact number (disabled)', { exact: true }),
    ).toHaveValue('1234567')
    await expect(
      page.getByLabel('Contact number (disabled)', { exact: true }),
    ).toBeDisabled()
    for (let i = 0; i < 3; i += 1)
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByText('Your feedback has been recorded.'),
    ).toBeVisible()
    expect(requests[1].payload.contactNo).toBe('')
    expect(requests[1].payload.address).toBe('')
    expect(
      (
        await db.query<{ count: number }>(
          'select count(*)::int as count from public.csf_responses',
        )
      ).rows[0].count,
    ).toBe(1)
  } finally {
    await db.close()
  }
})
