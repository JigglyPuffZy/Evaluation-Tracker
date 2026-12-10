import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { surveyDatabase, save, validResponse } from './csf-fixtures'
import { saveLab, validLabResponse } from './lab-fixtures'
import { RATING_FIELD_KEYS, type EvaluationRow } from '../src/types/evaluation'

test('staff can configure the laboratory survey, view separate results and retain lab-only answers when pausing a link', async ({
  page,
}) => {
  test.setTimeout(60000)
  const db = await surveyDatabase()
  try {
    const lab = validLabResponse()
    await saveLab(db, lab)
    await db.query(
      'update public.feedback_forms set section_config=$1::jsonb',
      [JSON.stringify({ csfSurvey: { agencyName: 'ISO 9001 agency' } })],
    )
    const staffId = '11111111-1111-4111-8111-111111111111'
    const user = {
      id: staffId,
      email: 'staff@example.test',
      role: 'authenticated',
      aud: 'authenticated',
      user_metadata: { full_name: 'Test Staff' },
      app_metadata: { provider: 'email' },
      created_at: '2026-01-01T00:00:00Z',
    }
    const profile = {
      id: staffId,
      email: user.email,
      full_name: 'Test Staff',
      role: 'staff',
      office: 'Test Office',
      is_active: true,
    }
    const expiry = Math.floor(Date.now() / 1000) + 3600
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString('base64url')
    const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: staffId, exp: expiry, role: 'authenticated', aud: 'authenticated', email: user.email })}.local-test-signature`
    const env = await readFile(
      new URL('../src/lib/supabaseEnv.ts', import.meta.url),
      'utf8',
    )
    const projectRef = env.match(/SUPABASE_PROJECT_REF = '([^']+)'/)?.[1]
    if (!projectRef) throw new Error('Project reference not found')
    await page.addInitScript(
      ({ key, session }) => {
        localStorage.setItem(key, JSON.stringify(session))
      },
      {
        key: `sb-${projectRef}-auth-token`,
        session: {
          access_token: token,
          refresh_token: 'local-test-refresh-token',
          expires_at: expiry,
          expires_in: 3600,
          token_type: 'bearer',
          user,
        },
      },
    )
    let deletions = 0
    let missingCount = false
    let failResponses = false
    let evaluations: EvaluationRow[] = []
    await page.context().route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.pathname.startsWith('/api/supabase/')) {
        if (url.pathname.includes('/auth/v1/'))
          return route.fulfill({ json: user })
        const table = url.pathname.split('/').pop()
        if (table === 'profiles')
          return route.fulfill({
            json: request.method() === 'GET' ? [profile] : null,
          })
        if (table === 'feedback_forms') {
          if (request.method() === 'DELETE') {
            deletions += 1
            return route.fulfill({ json: [] })
          }
          if (request.method() === 'PATCH') {
            const body = request.postDataJSON()
            const id = url.searchParams.get('id')?.replace(/^eq\./, '')
            if (body.section_config)
              await db.query(
                'update public.feedback_forms set section_config=$1::jsonb where id=$2',
                [JSON.stringify(body.section_config), id],
              )
            if (typeof body.is_published === 'boolean')
              await db.query(
                'update public.feedback_forms set is_published=$1 where id=$2',
                [body.is_published, id],
              )
            return route.fulfill({ json: [{ id }] })
          }
          const { rows } = await db.query('select * from public.feedback_forms')
          return route.fulfill({ json: rows })
        }
        if (
          table === 'lab_responses' ||
          table === 'csf_responses' ||
          table === 'evaluations'
        ) {
          if (failResponses && table === 'lab_responses' && request.method() === 'GET')
            return route.fulfill({ status: 400, json: { message: 'Temporary response loading failure' } })
          if (request.method() === 'HEAD') {
            if (missingCount && table === 'lab_responses')
              return route.fulfill({ status: 200, body: '' })
            const count =
              table === 'lab_responses'
                ? (await db.query('select * from public.lab_responses')).rows
                    .length
                : 0
            return route.fulfill({
              status: 200,
              headers: { 'content-range': `*/${count}` },
              body: '',
            })
          }
          return route.fulfill({
            json:
              table === 'lab_responses'
                ? (
                    await db.query(
                      'select id, submitted_at, response from public.lab_responses',
                    )
                  ).rows
                : table === 'csf_responses' ? (await db.query('select id, feedback_form_id, submitted_at, response from public.csf_responses')).rows : evaluations,
          })
        }
        return route.fulfill({ json: [] })
      }
      if (url.origin === 'http://127.0.0.1:4174') return route.continue()
      return route.abort()
    })
    await page.goto('/forms')
    await expect(
      page.getByRole('heading', { name: 'Forms', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText('Customer Satisfaction Measurement', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText('0 evaluations · 0 ISO 9001 · 1 ISO 17025', {
        exact: true,
      }),
    ).toBeVisible()
    await page
      .locator('summary')
      .filter({ hasText: 'ISO 17025 title, privacy and importance scale' })
      .click()
    await page
      .getByLabel('Survey title', { exact: true })
      .fill('Regional laboratory feedback')
    await page.getByLabel('Survey version', { exact: true }).fill('Revision 8')
    await page.getByLabel('Importance 1', { exact: true }).fill('Poor')
    await page
      .getByRole('button', { name: 'Save ISO 17025 settings', exact: true })
      .click()
    await expect(page.getByRole('status')).toContainText(
      'without satisfaction terms',
    )
    await page.getByLabel('Importance 1', { exact: true }).fill('Not important')
    await page
      .getByRole('button', { name: 'Save ISO 17025 settings', exact: true })
      .click()
    await expect(page.getByRole('status')).toContainText(
      'ISO 17025 settings saved',
    )
    const stored = (
      await db.query<{
        section_config: {
          csfSurvey: { agencyName: string }
          labSurvey: { title: string; version: string }
        }
      }>('select section_config from public.feedback_forms')
    ).rows[0].section_config
    expect(stored.labSurvey.title).toBe('Regional laboratory feedback')
    expect(stored.labSurvey.version).toBe('Revision 8')
    expect(stored.csfSurvey.agencyName).toBe('ISO 9001 agency')
    await page
      .getByRole('link', { name: 'ISO 17025 results', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: '1 laboratory response', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Aggregate ratings', exact: true }),
    ).toBeVisible()
    await page
      .locator('summary')
      .filter({ hasText: 'Microbiological Laboratory' })
      .click()
    await expect(
      page.getByText(
        'Customer Satisfaction Feedback · ISO 17025 laboratory survey v1',
        { exact: true },
      ),
    ).toBeVisible()
    await expect(page.getByText(/Consent recorded:/)).toBeVisible()
    await page.getByRole('link', { name: 'Back to Forms', exact: true }).click()
    await page
      .locator('summary')
      .filter({ hasText: /^More$/ })
      .click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    const dialog = page.getByRole('dialog', {
      name: 'Delete link',
      exact: true,
    })
    await expect(
      dialog.getByRole('checkbox', {
        name: /Also delete ISO 9001 and ISO 17025/,
      }),
    ).not.toBeChecked()
    missingCount = true
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(
      'Could not verify laboratory responses',
    )
    expect(deletions).toBe(0)
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(1)
    missingCount = false
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    expect(deletions).toBe(0)
    expect(
      (await db.query('select * from public.lab_responses')).rows,
    ).toHaveLength(1)
    expect(
      (
        await db.query<{ is_published: boolean }>(
          'select is_published from public.feedback_forms',
        )
      ).rows[0].is_published,
    ).toBe(false)
    // The navigation tabs read the original tables and group by Manila submission day.
    await db.query('update public.feedback_forms set is_published=true, section_config=$1::jsonb', [JSON.stringify({})])
    await db.query("update public.lab_responses set submitted_at='2026-12-01T16:30:00Z'")
    const csf = validResponse()
    await save(db, { ...csf, name: 'Office respondent' })
    await db.query("update public.csf_responses set submitted_at='2026-12-01T15:59:00Z'")
    await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'ISO 9001', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'ISO 9001 Responses', exact: true })).toBeVisible()
    await page.getByRole('button', { name: /December 1, 2026.*1 response/ }).click()
    await page.locator('summary').filter({ hasText: 'Office respondent' }).click()
    await expect(page.getByText('Purpose of visit', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Back to daily folders' }).click()
    await expect(page.getByRole('button', { name: /December 1, 2026.*1 response/ })).toBeVisible()
    await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'ISO 17025', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'ISO 17025 Responses', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /December 1, 2026/ })).toHaveCount(0)
    await page.getByRole('button', { name: /December 2, 2026.*1 response/ }).click()
    await page.locator('summary').filter({ hasText: 'Anonymous' }).click()
    await expect(page.getByText('Quality — importance', { exact: true })).toBeVisible()
    await expect(page.getByText('Office respondent', { exact: true })).toHaveCount(0)
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath('iso-daily-responses-mobile.png'), fullPage: true })
    failResponses = true
    await page.getByRole('button', { name: 'Refresh responses' }).click()
    await expect(page.getByRole('alert')).toContainText('Temporary response loading failure')
    failResponses = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.locator('summary').filter({ hasText: 'Anonymous' })).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.getByRole('button', { name: 'Back to daily folders' }).click()
    await page.screenshot({ path: test.info().outputPath('iso-daily-folders.png'), fullPage: true })
    evaluations = [{
      id: 'print-evaluation', evaluator_name: 'Office respondent', contact_number: '',
      speaker: 'Test speaker', training_title: 'Print test training', venue: 'Test venue', training_date: '2026-12-02',
      areas_for_improvement: 'More practical exercises', future_suggestions: 'Advanced training',
      ...Object.fromEntries(RATING_FIELD_KEYS.map((key) => [key, 4])),
    } as EvaluationRow]
    await db.query("update public.feedback_forms set training_title='Print test training'")
    await db.query("insert into public.feedback_forms (slug,form_type,training_title,venue,training_date,welcome_message,is_published,section_config) values ('print-evaluation','training_evaluation','Print test training','Test venue','2026-12-02','',true,'{}')")
    await page.goto('/forms')
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    const evaluationPreview = page.getByRole('dialog', { name: 'Print forms', exact: true })
    await expect(evaluationPreview.getByRole('button', { name: 'Print / Save as PDF' })).toBeDisabled()
    await page.screenshot({ path: test.info().outputPath('forms-print-choice.png'), fullPage: true })
    await evaluationPreview.getByRole('radio', { name: /Evaluation Form/ }).check()
    await expect(evaluationPreview.getByLabel('Name (Optional):', { exact: true })).toHaveValue('')
    await evaluationPreview.getByLabel('Copy to print', { exact: true }).selectOption('evaluation-print-evaluation')
    await expect(evaluationPreview.getByLabel('Name (Optional):', { exact: true })).toHaveValue('Office respondent')
    await expect(evaluationPreview.getByText('Print test training', { exact: true }).last()).toBeVisible()
    await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printCalled = 'yes' } })
    await evaluationPreview.getByRole('button', { name: 'Print / Save as PDF' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-print-called', 'yes')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('#root')).toBeHidden()
    await expect(evaluationPreview.locator('.csf-paper')).toBeVisible()
    await expect(evaluationPreview.getByRole('button', { name: 'Close preview' })).toBeHidden()
    await page.screenshot({ path: test.info().outputPath('completed-evaluation-print.png'), fullPage: true })
    await page.emulateMedia({ media: 'screen' })
    await evaluationPreview.getByRole('button', { name: 'Close preview' }).click()
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    const csfPreview = page.getByRole('dialog', { name: 'Print forms', exact: true })
    await csfPreview.getByRole('radio', { name: /CSF/ }).check()
    await expect(csfPreview.locator('.csf-paper input').first()).toHaveValue('')
    await csfPreview.getByLabel('Copy to print', { exact: true }).selectOption({ label: await csfPreview.locator('option[value^="csf-"]').first().innerText() })
    await expect(csfPreview.locator('.csf-paper input').first()).toHaveValue('Office respondent')
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('#root')).toBeHidden()
    await expect(csfPreview.locator('.csf-paper')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('completed-csf-print.png'), fullPage: true })
    await page.emulateMedia({ media: 'screen' })
    await page.keyboard.press('Escape')
    await expect(csfPreview).not.toBeVisible()
    await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Print', exact: true }).click()
    const labPreview = page.getByRole('dialog', { name: 'Print forms', exact: true })
    await labPreview.getByRole('radio', { name: /CSF/ }).check()
    await labPreview.getByLabel('Copy to print', { exact: true }).selectOption({ label: await labPreview.locator('option[value^="lab-"]').first().innerText() })
    await expect(labPreview.getByText('Quality — importance', { exact: true })).toBeVisible()
    await labPreview.getByRole('button', { name: 'Close preview' }).click()
    await page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('link', { name: 'Dashboard', exact: true }).click()
    const report = page.locator('#reports')
    await expect(report.getByRole('heading', { name: 'Reports overview' })).toBeVisible()
    const evaluationReport = report.getByRole('article', { name: 'Training evaluations report', exact: true })
    const officeReport = report.getByRole('article', { name: 'ISO 9001 report', exact: true })
    const laboratoryReport = report.getByRole('article', { name: 'ISO 17025 report', exact: true })
    await expect(evaluationReport.locator('dd').first()).toHaveText('1')
    await expect(evaluationReport.locator('dd').nth(1)).toHaveText('4.00/ 4')
    await expect(officeReport.locator('dd').first()).toHaveText('1')
    await expect(laboratoryReport.locator('dd').nth(1)).toHaveText('5.00/ 5')
    const trend = report.getByRole('region', { name: 'Response activity graph', exact: true })
    await expect(trend.getByRole('group', { name: 'Daily submission bars' }).getByRole('button')).toHaveCount(2)
    await trend.getByRole('group', { name: 'Daily submission bars' }).getByRole('button').first().focus()
    await expect(trend.locator('.report-trend-detail')).toContainText('Dec 1, 2026')
    const ratingGraph = report.getByRole('region', { name: 'Rating distribution graph', exact: true })
    await expect(ratingGraph.getByRole('img')).toHaveAttribute('aria-label', /ISO 9001 rating distribution.*5: 1 responses/)
    await ratingGraph.getByRole('button', { name: 'Evaluation', exact: true }).click()
    await expect(ratingGraph.getByRole('img')).toHaveAttribute('aria-label', /Training evaluations rating distribution.*4: 1 responses/)
    await ratingGraph.getByRole('button', { name: 'ISO 17025', exact: true }).click()
    await expect(ratingGraph.getByRole('img')).toHaveAttribute('aria-label', /ISO 17025 rating distribution.*5: 1 responses/)
    await report.getByLabel('From date', { exact: true }).fill('2026-12-02')
    await report.getByLabel('To date', { exact: true }).fill('2026-12-02')
    await expect(officeReport.locator('dd').first()).toHaveText('0')
    await expect(laboratoryReport.locator('dd').first()).toHaveText('1')
    await expect(trend.getByRole('group', { name: 'Daily submission bars' }).getByRole('button')).toHaveCount(1)
    await report.getByLabel('From date', { exact: true }).fill('2026-12-03')
    await expect(report.getByRole('alert')).toContainText('From date must be')
    await report.getByRole('button', { name: 'All time', exact: true }).click()
    await expect(officeReport.locator('dd').first()).toHaveText('1')
    failResponses = true
    await report.getByRole('button', { name: 'Refresh reports', exact: true }).click()
    await expect(laboratoryReport.getByRole('alert')).toContainText('Report unavailable')
    await expect(officeReport.locator('dd').first()).toHaveText('1')
    failResponses = false
    await report.getByRole('button', { name: 'Refresh reports', exact: true }).click()
    await expect(laboratoryReport.locator('dd').first()).toHaveText('1')
    await report.screenshot({ path: test.info().outputPath('dashboard-reports.png') })
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await report.screenshot({ path: test.info().outputPath('dashboard-reports-mobile.png') })
  } finally {
    await db.close()
  }
})
