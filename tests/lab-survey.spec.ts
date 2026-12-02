import { test, expect, type Page } from '@playwright/test'
import { surveyDatabase } from './csf-fixtures'
import { saveLab } from './lab-fixtures'
import { LAB_CRITERIA, LAB_CONSENT } from '../src/lib/labSurvey'

async function laboratoryMock(
  page: Page,
  failures: ('unconfirmed' | 'empty')[] = [],
  config = {},
) {
  const db = await surveyDatabase()
  if (Object.keys(config).length)
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [JSON.stringify(config)],
    )
  const requests: { form_slug: string; payload: Record<string, any> }[] = []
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
      if (method === 'submit_public_lab_feedback') {
        const body = route.request().postDataJSON()
        requests.push(body)
        try {
          const result = await saveLab(db, body.payload, body.form_slug)
          const failure = failures[requests.length - 1]
          if (failure === 'unconfirmed')
            return route.fulfill({
              status: 503,
              json: { message: 'Simulated lost confirmation' },
            })
          if (failure === 'empty') return route.fulfill({ json: {} })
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
    return route.abort() // Tests cannot reach the live backend.
  })
  return { db, requests }
}

async function toRatings(page: Page) {
  await page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }).check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page
    .getByRole('combobox', { name: 'Laboratory *', exact: true })
    .selectOption('Chemical Laboratory')
  await page
    .getByRole('checkbox', { name: 'Physio-chemical Testing', exact: true })
    .check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
}
async function rate(page: Page) {
  for (const { label } of LAB_CRITERIA) {
    await page
      .getByRole('radio', {
        name: `Satisfaction ${label} 4 Very Satisfactory`,
        exact: true,
      })
      .check()
    await page
      .getByRole('radio', { name: new RegExp(`^Importance ${label} 2 `) })
      .check()
  }
  await page.getByRole('button', { name: 'Next', exact: true }).click()
}
async function overall(page: Page) {
  await page
    .getByRole('group', { name: /^Please indicate your overall perception/ })
    .getByRole('radio', { name: '5 — Excellent', exact: true })
    .check()
  await page
    .getByRole('group', { name: /^How likely is it/ })
    .getByRole('radio', { name: '8', exact: true })
    .check()
}

test('laboratory survey switches clearly, validates every step and resets all answers after a real save', async ({
  page,
}) => {
  test.setTimeout(60000)
  const { db, requests } = await laboratoryMock(page)
  try {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/f/survey-test')
    await expect(page).toHaveTitle(
      'DOST RO2 — Customer Satisfaction Measurement',
    )
    await expect(
      page.getByRole('heading', {
        name: 'Customer Satisfaction Feedback',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '6',
    )
    await page
      .getByRole('link', {
        name: 'ISO 17025 · Laboratory services',
        exact: true,
      })
      .click()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '4',
    )
    await expect(
      page.getByRole('link', {
        name: 'ISO 17025 · Laboratory services',
        exact: true,
      }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(page.getByLabel('Date', { exact: true })).toHaveAttribute(
      'readonly',
      '',
    )
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveAttribute('maxlength', '120')
    await expect(
      page.getByLabel('Company Name (optional)', { exact: true }),
    ).toHaveAttribute('maxlength', '150')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('consent')
    await page
      .getByRole('combobox', {
        name: 'Nature of business (optional)',
        exact: true,
      })
      .selectOption('Others')
    await page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }).check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('specify')
    await page
      .getByLabel('Please specify *', { exact: true })
      .fill('Manufacturing')
    await page
      .getByRole('combobox', {
        name: 'Nature of business (optional)',
        exact: true,
      })
      .selectOption('Government')
    await expect(
      page.getByLabel('Please specify *', { exact: true }),
    ).toHaveCount(0)
    await page
      .getByRole('combobox', {
        name: 'Nature of business (optional)',
        exact: true,
      })
      .selectOption('Others')
    await expect(
      page.getByLabel('Please specify *', { exact: true }),
    ).toHaveValue('')
    await page
      .getByLabel('Please specify *', { exact: true })
      .fill('Manufacturing')
    await page
      .getByLabel('Name (optional)', { exact: true })
      .fill('Lab respondent')
    await page.getByRole('link', { name: 'Survey', exact: true }).click()
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('Lab respondent')
    await page
      .getByLabel('Company Name (optional)', { exact: true })
      .fill('Test Company')
    await page
      .getByRole('combobox', { name: 'Market type (optional)', exact: true })
      .selectOption('Export')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('laboratory')
    await page
      .getByRole('combobox', { name: 'Laboratory *', exact: true })
      .selectOption('Metrology Laboratory')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('at least one')
    await page
      .getByRole('checkbox', { name: 'Calibration Services', exact: true })
      .check()
    await page
      .getByRole('checkbox', { name: 'Microbiological Testing', exact: true })
      .check()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('Lab respondent')
    await expect(
      page.getByLabel('Please specify *', { exact: true }),
    ).toHaveValue('Manufacturing')
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(
      page.getByRole('checkbox', { name: 'Calibration Services', exact: true }),
    ).toBeChecked()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('both')
    for (const { label } of LAB_CRITERIA)
      await page
        .getByRole('radio', {
          name: `Satisfaction ${label} 4 Very Satisfactory`,
          exact: true,
        })
        .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('both')
    for (const { label } of LAB_CRITERIA)
      await page
        .getByRole('radio', { name: new RegExp(`^Importance ${label} 2 `) })
        .check()
    await expect(
      page
        .getByRole('table', { name: 'Table B — Importance', exact: true })
        .getByRole('radio', { name: /Excellent|Poor/ }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath('laboratory-mobile.png'),
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('overall')
    expect(requests).toHaveLength(0)
    await page
      .getByRole('group', { name: /^Please indicate your overall perception/ })
      .getByRole('radio', { name: '5 — Excellent', exact: true })
      .check()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('recommendation')
    await overall(page)
    await expect(page.getByText(/Your selection: Passive/)).toBeVisible()
    await page
      .getByPlaceholder(
        'Please share any suggestions on how we can improve our services.',
      )
      .fill('Please improve delivery times.')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(
      page.getByRole('radio', {
        name: 'Satisfaction Quality 4 Very Satisfactory',
        exact: true,
      }),
    ).toBeChecked()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(
        /We appreciate you helping us improve our laboratory services/,
      ),
    ).toBeVisible()
    expect(requests).toHaveLength(1)
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(1)
    expect(
      (await db.query('select * from public.csf_responses')).rows,
    ).toHaveLength(0)
    await page
      .getByRole('button', { name: 'Submit another response', exact: true })
      .click()
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('')
    await expect(
      page.getByLabel('Company Name (optional)', { exact: true }),
    ).toHaveValue('')
    await expect(
      page.getByRole('combobox', {
        name: 'Nature of business (optional)',
        exact: true,
      }),
    ).toHaveValue('')
    await expect(
      page.getByLabel('Please specify *', { exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }),
    ).not.toBeChecked()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }).check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(
      page.getByRole('combobox', { name: 'Laboratory *', exact: true }),
    ).toHaveValue('')
    await expect(
      page.getByRole('checkbox', { name: 'Calibration Services', exact: true }),
    ).not.toBeChecked()
    await page
      .getByRole('combobox', { name: 'Laboratory *', exact: true })
      .selectOption('Chemical Laboratory')
    await page
      .getByRole('checkbox', { name: 'Physio-chemical Testing', exact: true })
      .check()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page.locator('input[type=radio]:checked')).toHaveCount(0)
    await rate(page)
    await overall(page)
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).toBeVisible()
    expect(requests[1].payload.submissionId).not.toBe(
      requests[0].payload.submissionId,
    )
    await page.getByRole('link', { name: 'Admin', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('heading', {
        name: 'Customer Satisfaction Measurement',
        exact: true,
      }),
    ).toBeVisible()
  } finally {
    await db.close()
  }
})

test('laboratory saves survive lost receipts and duplicate clicks without losing the entered response', async ({
  page,
}) => {
  const { db, requests } = await laboratoryMock(page, ['unconfirmed', 'empty'])
  try {
    await page.goto('/f/survey-test?survey=iso17025')
    await toRatings(page)
    await rate(page)
    await overall(page)
    await page
      .getByPlaceholder(
        'Please share any suggestions on how we can improve our services.',
      )
      .fill('Retain this comment')
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(page.getByRole('alert')).toContainText('Please retry')
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).not.toBeVisible()
    await expect(
      page.getByPlaceholder(
        'Please share any suggestions on how we can improve our services.',
      ),
    ).toHaveValue('Retain this comment')
    await expect(
      page.getByRole('button', { name: 'Back', exact: true }),
    ).toBeDisabled()
    await page
      .getByRole('button', { name: 'Retry submission', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Retry submission', exact: true }),
    ).toBeEnabled()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).not.toBeVisible()
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/rpc/submit_public_lab_feedback', async (route) => {
      await gate
      await route.fallback()
    })
    await page
      .getByRole('button', { name: 'Retry submission', exact: true })
      .click()
    await expect(
      page.getByRole('button', { name: 'Submitting…', exact: true }),
    ).toBeDisabled()
    await expect(
      page.getByPlaceholder(
        'Please share any suggestions on how we can improve our services.',
      ),
    ).toBeDisabled()
    release()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).toBeVisible()
    expect(requests).toHaveLength(3)
    expect(requests[0]).toEqual(requests[1])
    expect(requests[1]).toEqual(requests[2])
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(1)
  } finally {
    await db.close()
  }
})

test('laboratory title, version and importance labels are configurable; changed notices require fresh consent', async ({
  page,
}) => {
  const config = {
    labSurvey: {
      title: 'Laboratory survey custom title',
      version: 'Revision 4',
      purpose: 'Improve testing quality.',
      dpoEmail: 'dpo@example.test',
      retentionPeriod: 'two years',
      importanceLabels: [
        'Not needed',
        'Slightly needed',
        'Moderately needed',
        'Very needed',
        'Essential',
      ],
    },
  }
  const { db, requests } = await laboratoryMock(page, [], config)
  try {
    await page.goto('/f/survey-test?survey=iso17025')
    await expect(
      page.getByRole('heading', {
        name: 'Laboratory survey custom title',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByText(/Revision 4/)).toBeVisible()
    await expect(page.getByText(/RA 10173/)).toContainText('dpo@example.test')
    await page
      .getByLabel('Name (optional)', { exact: true })
      .fill('Preserved name')
    await toRatings(page)
    await expect(
      page.getByRole('radio', {
        name: 'Importance Quality 5 Essential',
        exact: true,
      }),
    ).toBeVisible()
    await rate(page)
    await overall(page)
    config.labSurvey.purpose = 'Updated collection purpose.'
    config.labSurvey.version = 'Revision 5'
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [JSON.stringify(config)],
    )
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Respondent information',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('alert')).toContainText('notice has changed')
    await expect(
      page.getByLabel('Name (optional)', { exact: true }),
    ).toHaveValue('Preserved name')
    await expect(
      page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }),
    ).not.toBeChecked()
    await expect(page.getByText(/Updated collection purpose/)).toBeVisible()
    await page.getByRole('checkbox', { name: LAB_CONSENT, exact: true }).check()
    for (let i = 0; i < 3; i += 1)
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.screenshot({
      path: test.info().outputPath('laboratory-desktop.png'),
      fullPage: true,
    })
    await page
      .getByRole('button', { name: 'Submit response', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Thank you!', exact: true }),
    ).toBeVisible()
    expect(requests).toHaveLength(2)
    const stored = (
      await db.query<{ response: { surveyVersion: string; name: string } }>(
        'select response from public.lab_responses',
      )
    ).rows
    expect(stored).toHaveLength(1)
    expect(stored[0].response.surveyVersion).toBe('Revision 5')
    expect(stored[0].response.name).toBe('Preserved name')
    await page
      .getByRole('link', { name: 'ISO 9001 · Office services', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Customer Satisfaction Feedback',
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '6',
    )
  } finally {
    await db.close()
  }
})
