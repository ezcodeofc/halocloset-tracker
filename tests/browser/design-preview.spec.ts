import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const route = '/design-preview';
const production = process.env.PLAYWRIGHT_PRODUCTION === '1';

async function selectScenario(page: Page, name: string) {
  await page.getByRole('button', { name: 'Sample workspace', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}

function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Preview navigation' });
}

function breakdown(page: Page) {
  return page.locator('summary').filter({ hasText: 'Financial breakdown' });
}

async function accessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(
    results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
  ).toEqual([]);
}

test('production serves a 404 without the sample experience', async ({ page }) => {
  test.skip(!production, 'Run this check against npm start after the production build.');
  const response = await page.goto(route);
  expect(response?.status()).toBe(404);
  await expect(nav(page)).toHaveCount(0);
  await expect(page.getByText('Overall profit', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Financial breakdown', { exact: true })).toHaveCount(0);
});

test.describe('local sample experience', () => {
  test.skip(production, 'The preview is development-only.');

  test('explains real calculation boundaries with synthetic records and no API calls', async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      if (['fetch', 'xhr'].includes(request.resourceType())) requests.push(request.url());
    });
    await page.goto(route);
    await expect(page.getByRole('region', { name: 'Overall profit', exact: true })).toContainText(
      '£850.00',
    );
    await expect(
      page.getByRole('region', { name: 'Sales and profit' }).getByRole('definition'),
    ).toHaveText(['£1,600.00', '£885.00']);
    await expect(
      page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition'),
    ).toHaveText(['£825.00', '£920.00']);
    const payouts = page.getByRole('region', { name: 'Sales and payouts' });
    const cash = page.getByRole('region', { name: 'Stock and cash' });
    await expect(payouts).toBeHidden();
    await expect(cash).toBeHidden();
    await breakdown(page).focus();
    await page.keyboard.press('Enter');
    await expect(breakdown(page)).toBeFocused();
    await expect(payouts.getByRole('definition')).toHaveText([
      '£1,780.00',
      '−£180.00',
      '£1,600.00',
      '£665.00',
      '£855.00',
    ]);
    await expect(
      page.getByRole('region', { name: 'Where your money went' }).getByRole('definition'),
    ).toHaveText(['£825.00', '£60.00', '£35.00', '£920.00']);
    await expect(
      page.getByRole('region', { name: 'How profit adds up' }).getByRole('definition'),
    ).toHaveText(['£1,600.00', '−£575.00', '−£80.00', '−£60.00', '£885.00', '−£35.00', '£850.00']);
    await expect(cash).toContainText('£250.00');
    await expect(cash).toContainText('−£255.00');
    await expect(cash).toContainText('You’ve spent £255 more than you’ve received so far.');
    await page.keyboard.press('Space');
    await expect(cash).toBeHidden();
    await page.getByRole('button', { name: /Monthly activity/ }).click();
    await expect(page.getByRole('heading', { name: 'Monthly activity', level: 1 })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Nov 2026' })).toBeVisible();
    const chart = page.locator('summary').filter({ hasText: 'Monthly chart' });
    await expect(page.getByText('Exact amounts are listed below by month.')).toBeHidden();
    await chart.click();
    await expect(page.getByText('Exact amounts are listed below by month.')).toBeVisible();
    await page.getByRole('button', { name: 'Overview', exact: true }).click();

    await selectScenario(page, 'Positive cash position');
    await breakdown(page).click();
    await expect(cash).toContainText('£600.00');
    await expect(cash).toContainText('You’ve received £600 more than you’ve spent so far.');
    await expect(payouts.getByRole('definition').nth(3)).toHaveText('£1,520.00');
    await expect(payouts.getByRole('definition').last()).toHaveText('£0.00');
    await selectScenario(page, 'No sales yet');
    await expect(page.getByText(/No sales recorded yet/)).toBeVisible();
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No sales yet' })).toBeVisible();
    await selectScenario(page, 'Unavailable example');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('simulates a load error');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('heading', { name: 'Loading sample figures' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Overall profit' })).toContainText('£850.00');
    expect(
      requests.filter(
        (url) =>
          new URL(url).pathname.startsWith('/api/') ||
          new URL(url).origin !== new URL(page.url()).origin,
      ),
    ).toEqual([]);
  });

  test('the Self Assessment entry uses the shared calculation and annual export', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
    await page.goto(route);
    await page.getByRole('button', { name: /Self Assessment/ }).click();
    await expect(page.getByRole('heading', { name: 'Self Assessment', level: 1 })).toBeFocused();
    const taxYearDates = page.getByRole('strong').filter({ hasText: /6 April .* – 5 April / });
    await expect(taxYearDates).toHaveText('6 April 2026 – 5 April 2027');
    const profit = page.getByRole('region', { name: 'Provisional business profit before tax' });
    await expect(profit).toContainText('£600.00');
    await page.getByLabel('UK tax year', { exact: true }).selectOption('2025');
    await expect(taxYearDates).toHaveText('6 April 2025 – 5 April 2026');
    await expect(page.getByText(/No sales or costs are recorded/)).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download annual summary CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('halocloset-self-assessment-2025-26.csv');
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const contents = await readFile(downloadPath!, 'utf8');
    expect(contents).toContain('"Period type","Completed tax year"');
    expect(contents).toContain('"Status","No sales or costs are recorded for these dates.');
    await page.getByLabel('UK tax year', { exact: true }).selectOption('2026');
    await expect(profit).toContainText('£600.00');
  });

  test('bottom sheet validates a purchase and updates the in-memory stock and cash', async ({
    page,
  }) => {
    let releaseScripts = () => {};
    const scripts = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (request) => {
      await scripts;
      await request.continue();
    });
    const add = nav(page).getByRole('button', { name: 'Add', exact: true });
    try {
      await page.goto(route, { waitUntil: 'commit' });
      await expect(add).toBeDisabled();
    } finally {
      releaseScripts();
    }
    await page.waitForLoadState('load');
    await expect(add).toBeEnabled();
    await add.focus();
    await expect(add).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add stock', exact: true });
    await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button', { name: 'Add sample item' })).toBeFocused();
    await dialog.getByLabel('Item name').fill('Linen jacket');
    await dialog.getByLabel('Purchase cost (£)').fill('bad');
    await dialog.getByRole('button', { name: 'Add sample item' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Enter a positive GBP amount');
    await dialog.getByLabel('Purchase cost (£)').fill('12.55');
    await dialog.getByRole('button', { name: 'Add sample item' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('Linen jacket added');
    await expect(page.getByRole('button', { name: /Linen jacket/ })).toContainText('£12.55');
    await nav(page).getByRole('button', { name: 'Home', exact: true }).click();
    await expect(
      page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition'),
    ).toHaveText(['£837.55', '£932.55']);
    await breakdown(page).click();
    await expect(page.getByRole('region', { name: 'Stock and cash' })).toContainText('−£267.55');
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await page.getByRole('button', { name: /Knitwear collection/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Expected payout');
    await expect(page.getByRole('dialog')).toContainText('£855.00');
  });

  test('large balances, responsive layout and accessible contrast in both themes', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'The desktop project checks every requested width.');
    test.setTimeout(60_000);
    await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
    await page.goto(route);
    await selectScenario(page, 'Large balances');
    for (const width of [375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      for (const theme of ['Light mode', 'Dark mode']) {
        const mode = page.getByRole('button', { name: theme });
        await mode.click();
        await expect(mode).toHaveAttribute('aria-pressed', 'true');
        await expect(
          page.getByRole('region', { name: 'Overall profit', exact: true }),
        ).toContainText('£8,500,000.00');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        if (width === 375 || width === 1440) await accessible(page);
        await breakdown(page).click();
        await expect(page.getByText('−£2,550,000.00', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        if (width === 375 || width === 1440) await accessible(page);
        await breakdown(page).click();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Self Assessment/ }).click();
    await expect(
      page.getByRole('region', { name: 'Provisional business profit before tax' }),
    ).toContainText('£6,000,000.00');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await accessible(page);
    await page.getByRole('button', { name: 'Light mode' }).click();
    await accessible(page);
    await page.locator('summary').filter({ hasText: 'Trading allowance comparison' }).click();
    await page.locator('summary').filter({ hasText: 'Payment information' }).click();
    await expect(page.getByRole('link', { name: 'Download annual summary CSV' })).toBeVisible();
    await accessible(page);
  });
});
