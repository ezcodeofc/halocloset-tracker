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
  await expect(page.getByText('Profit after recorded expenses')).toHaveCount(0);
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
    await expect(
      page.getByRole('region', { name: 'Profit after recorded expenses' }),
    ).toContainText('£850.00');
    await expect(page.getByRole('region', { name: 'Sales after refunds' })).toContainText(
      '£1,600.00',
    );
    await expect(page.getByRole('region', { name: 'Sales after refunds' })).toContainText(
      '£665.00',
    );
    await expect(page.getByRole('region', { name: 'Sales after refunds' })).toContainText(
      '£855.00',
    );
    await expect(page.getByRole('region', { name: 'Stock and cash position' })).toContainText(
      '−£255.00',
    );
    const details = page.getByText('Understand these figures', { exact: true });
    await details.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Buying stock or waiting for a payout/)).toBeVisible();
    await page.getByRole('button', { name: /Monthly activity/ }).click();
    await expect(page.getByRole('heading', { name: 'Monthly activity', level: 1 })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Nov 2026' })).toBeVisible();
    await page.getByRole('button', { name: 'Overview', exact: true }).click();

    await selectScenario(page, 'Positive cash position');
    await expect(page.getByRole('region', { name: 'Stock and cash position' })).toContainText(
      '£600.00',
    );
    await expect(page.getByRole('region', { name: 'Sales after refunds' })).toContainText(
      '£1,520.00',
    );
    await selectScenario(page, 'No sales yet');
    await expect(page.getByText(/No sales recorded yet/)).toBeVisible();
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No sales yet' })).toBeVisible();
    await selectScenario(page, 'Unavailable example');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('simulates a load error');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByRole('heading', { name: 'Loading sample figures' })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Profit after recorded expenses' }),
    ).toContainText('£850.00');
    expect(
      requests.filter(
        (url) =>
          new URL(url).pathname.startsWith('/api/') ||
          new URL(url).origin !== new URL(page.url()).origin,
      ),
    ).toEqual([]);
  });

  test('year selector changes dates and sample CSV, and checklist stays separate by year', async ({
    page,
  }) => {
    await page.goto(route);
    await page.getByRole('button', { name: /Self Assessment/ }).click();
    await expect(page.getByRole('heading', { name: 'Self Assessment', level: 1 })).toBeFocused();
    await expect(page.getByText('6 April 2026 – 5 April 2027')).toBeVisible();
    await expect(page.getByText('£4,230.00', { exact: true })).toBeVisible();
    const statement = page.getByRole('checkbox', { name: 'Reconcile platform statements' });
    await statement.check();
    await page.getByLabel('Tax year', { exact: true }).selectOption('2025');
    await expect(statement).not.toBeChecked();
    await expect(page.getByText('6 April 2025 – 5 April 2026')).toBeVisible();
    await expect(page.getByText('£3,340.00', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Export tax year records/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Export tax year records' });
    const downloadPromise = page.waitForEvent('download');
    await dialog.getByRole('link', { name: 'Download sample CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('halocloset-sample-tax-year-2025.csv');
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const contents = await readFile(downloadPath!, 'utf8');
    expect(contents).toContain('Synthetic design sample');
    expect(contents).toContain('"Estimated business profit before tax and adjustments","3340.00"');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /Export tax year records/ })).toBeFocused();
    await page.getByLabel('Tax year', { exact: true }).selectOption('2026');
    await expect(statement).toBeChecked();
  });

  test('bottom sheet validates a purchase and updates the in-memory stock and cash', async ({
    page,
  }) => {
    await page.goto(route);
    const add = nav(page).getByRole('button', { name: 'Add', exact: true });
    await add.focus();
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
    await expect(page.getByRole('region', { name: 'Stock and cash position' })).toContainText(
      '−£267.55',
    );
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await page.getByRole('button', { name: /Knitwear collection/ }).click();
    await expect(page.getByRole('dialog')).toContainText('Expected payout');
    await expect(page.getByRole('dialog')).toContainText('£855.00');
  });

  test('large balances, responsive layout and accessible contrast in both themes', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop', 'The desktop project checks every requested width.');
    await page.goto(route);
    await selectScenario(page, 'Large balances');
    for (const width of [375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 850 });
      for (const theme of ['Light mode', 'Dark mode']) {
        const mode = page.getByRole('button', { name: theme });
        await mode.click();
        await expect(mode).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByText('£8,500,000.00', { exact: true })).toBeVisible();
        await expect(page.getByText('−£2,550,000.00', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        if (width === 375 || width === 1440) await accessible(page);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /Self Assessment/ }).click();
    await accessible(page);
    await page.getByRole('button', { name: 'Light mode' }).click();
    await accessible(page);
    await page.getByRole('button', { name: /Export tax year records/ }).click();
    await accessible(page);
  });
});
