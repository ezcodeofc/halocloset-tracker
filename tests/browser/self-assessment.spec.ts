import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { exampleSnapshot } from '../../src/app/design-preview/fixtures';
import { DEMO_KEY } from '../../src/lib/demo';
import { THEME_KEY } from '../../src/lib/theme';
import type { Snapshot } from '../../src/lib/types';

async function openAssessment(page: Page, info: TestInfo, data: Snapshot, theme = 'light') {
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(
    ({ demoKey, themeKey, data, theme }) => {
      localStorage.setItem(demoKey, JSON.stringify(data));
      localStorage.setItem(themeKey, theme);
    },
    { demoKey: DEMO_KEY, themeKey: THEME_KEY, data, theme },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await page
    .getByRole('navigation', {
      name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    })
    .getByRole('button', { name: 'More', exact: true })
    .click();
  await page.getByRole('button', { name: /^Self Assessment/ }).click();
  await expect(page.getByRole('heading', { name: 'Self Assessment', exact: true })).toBeFocused();
}

test('selects UK years, downloads the summary and keeps dated payments apart from current balances', async ({
  page,
}, info) => {
  const data = exampleSnapshot('awaiting');
  data.lots[0].receipt_path = 'demo:synthetic-invoice';
  data.items[0].photo_path = 'demo:synthetic-photo';
  const assetRequests: string[] = [];
  page.on('request', (request) => {
    if (/storage\/v1|synthetic-(invoice|photo)/.test(request.url()))
      assetRequests.push(request.url());
  });
  await openAssessment(page, info, data);
  const pageBody = page.getByRole('main');
  const year = page.getByLabel('UK tax year');
  await expect(year).toHaveValue('2026');
  await expect(pageBody.getByText('Year to date through 4 December 2026')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Provisional business profit before tax' }),
  ).toContainText('£600.00');
  await expect(
    page.getByRole('region', { name: 'Trading income' }).getByRole('definition').last(),
  ).toHaveText('£1,600.00');
  await expect(
    page.getByRole('region', { name: 'Business expenses' }).getByRole('definition').last(),
  ).toHaveText('£1,000.00');

  const allowance = page.locator('details').filter({ hasText: 'Trading allowance comparison' });
  const payment = page.locator('details').filter({ hasText: 'Payment information' });
  await allowance.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(allowance.getByRole('definition')).toHaveText(['£600.00', '£600.00']);
  await payment.locator('summary').focus();
  await page.keyboard.press('Space');
  await expect(payment.getByRole('definition')).toHaveText([
    '£765.00',
    '£100.00',
    '£665.00',
    '£855.00',
  ]);
  await year.selectOption('2025');
  await expect(pageBody.getByText('Completed tax year')).toBeVisible();
  await expect(pageBody.getByText(/No sales or costs are recorded/)).toBeVisible();
  await expect(payment.getByRole('definition')).toHaveText(['£0.00', '£0.00', '£0.00', '£855.00']);
  await year.selectOption('2026');

  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download annual summary CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('halocloset-self-assessment-2026-27.csv');
  expect(await readFile(await file.path(), 'utf8')).toContain(
    '"Provisional cash basis profit before tax","600.00"',
  );
  expect(assetRequests).toEqual([]);
  await expect(pageBody.locator('img')).toHaveCount(0);
});

test('shows an incomplete estimate for a bad date and withholds totals for missing records', async ({
  page,
}, info) => {
  const data = exampleSnapshot('awaiting');
  data.lots[0].purchased_on = '2026-11-31';
  await openAssessment(page, info, data);
  await expect(page.getByText('Incomplete estimate · some dates need checking')).toBeVisible();
  await expect(page.getByText(/1 purchase date is missing or invalid/)).toBeVisible();
  await page.locator('summary').filter({ hasText: 'Trading allowance comparison' }).click();
  await expect(page.getByText(/comparison is unavailable until/)).toBeVisible();
  await page.getByRole('button', { name: 'Connect your business' }).click();
  data.lines.pop();
  await openAssessment(page, info, data);
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Some workspace records could not be loaded.',
  );
  await expect(page.getByRole('region', { name: 'Trading income' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download annual summary CSV' })).toHaveCount(0);
});

for (const theme of ['light', 'dark']) {
  test(`Self Assessment fits the viewport and passes accessibility checks in ${theme} mode`, async ({
    page,
  }, info) => {
    await openAssessment(page, info, exampleSnapshot('awaiting'), theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const panel of ['Trading allowance comparison', 'Payment information']) {
      await page.locator('summary').filter({ hasText: panel }).click();
    }
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      axe.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      page.viewportSize()!.width,
    );
    const directory = process.env.HALO_SELF_ASSESSMENT_SCREENSHOTS;
    if (directory && ['desktop', 'mobile'].includes(info.project.name)) {
      await mkdir(directory, { recursive: true });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: join(directory, `self-assessment-${info.project.name}-${theme}.png`),
        fullPage: true,
        style: '.app-shell { position: relative; } .mobile-nav { position: absolute; }',
      });
    }
  });
}
