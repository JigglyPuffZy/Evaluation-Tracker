import { test, expect, type Page } from '@playwright/test'
import { surveyDatabase } from './csf-fixtures'

async function landingMock(page: Page) {
  const db = await surveyDatabase()
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/supabase/')) {
      if (url.pathname.endsWith('/get_public_feedback_form')) {
        const payload = route.request().postDataJSON()
        const { rows } = await db.query<{ form: unknown }>(
          'select public.get_public_feedback_form($1) as form',
          [payload.form_slug],
        )
        return route.fulfill({ json: rows[0].form })
      }
      return route.fulfill({
        status: 403,
        json: { message: 'Test API request blocked' },
      })
    }
    return url.origin === 'http://127.0.0.1:4174'
      ? route.continue()
      : route.abort()
  })
  return db
}

test('main landing page includes ISO and workspace navigation with protected Admin access', async ({
  page,
}) => {
  const db = await landingMock(page)
  try {
    await page.setViewportSize({ width: 320, height: 900 })
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('navigation', { name: 'Survey type', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Admin', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByRole('textbox', { name: 'Email', exact: true }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await page.screenshot({
      path: test.info().outputPath('landing-mobile.png'),
    })
    await page
      .getByRole('link', {
        name: 'ISO 17025 · Laboratory services',
        exact: true,
      })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Share your experience.',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Survey', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByRole('link', {
        name: 'ISO 17025 · Laboratory services',
        exact: true,
      }),
    ).toHaveAttribute('aria-current', 'page')
    await page.getByRole('button', { name: 'Open survey', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(
      'survey link or form code',
    )
    await page
      .getByLabel('Survey link or form code', { exact: true })
      .fill('survey-test')
    await db.exec('update public.feedback_forms set is_published=false')
    await page.getByRole('button', { name: 'Open survey', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('unavailable')
    await expect(
      page.getByLabel('Survey link or form code', { exact: true }),
    ).toHaveValue('survey-test')
    await db.exec('update public.feedback_forms set is_published=true')
    await page.setViewportSize({ width: 1440, height: 950 })
    await page.screenshot({
      path: test.info().outputPath('landing-desktop.png'),
    })
    await page.getByRole('button', { name: 'Open survey', exact: true }).click()
    await expect(page).toHaveURL(/\/f\/survey-test\?survey=iso17025$/)
    await expect(page.getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '4',
    )
    await page.getByRole('link', { name: 'Admin', exact: true }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('link', { name: 'Admin', exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    await expect(
      page.getByRole('textbox', { name: 'Email', exact: true }),
    ).toBeVisible()
  } finally {
    await db.close()
  }
})

test('landing survey view accepts a shared combined link and opens its ISO 9001 customer satisfaction form', async ({
  page,
}) => {
  const db = await landingMock(page)
  try {
    await db.exec(
      "insert into public.feedback_forms(slug, form_type) values('training-test', 'training_evaluation')",
    )
    await page.goto('/login')
    await page.getByRole('link', { name: 'Survey', exact: true }).click()
    await expect(
      page.getByRole('heading', {
        name: 'Share your experience.',
        exact: true,
      }),
    ).toBeVisible()
    await page
      .getByLabel('Survey link or form code', { exact: true })
      .fill('https://example.test/f/training-test?then=survey-test')
    await page.getByRole('button', { name: 'Open survey', exact: true }).click()
    await expect(page).toHaveURL(
      'http://127.0.0.1:4174/f/survey-test?survey=iso9001',
    )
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
