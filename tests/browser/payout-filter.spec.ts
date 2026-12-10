import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { demoCommand, emptyDemo, DEMO_KEY } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';
import { writeFileSync } from 'node:fs';

test.use({ serviceWorkers: 'block' });

function fixture() {
  let data = emptyDemo();
  for (const [title, payout, reverse] of [
    ['Unpaid jacket', null, null],
    ['Paid dress', '2026-10-03', null],
    ['Refunded shirt', '2026-10-03', 'refunded'],
    ['Cancelled trousers', null, 'cancelled'],
    ['Zero-value sale', null, null],
  ] as const) {
    data = demoCommand(data, 'purchase', {
      title,
      purchased_on: '2026-10-01',
      source: 'Synthetic review',
      purchase_pence: title === 'Unpaid jacket' ? 4000 : 1000,
      additional_pence: 0,
      count: 1,
      photo_path: null,
      receipt_path: null,
    });
    data = demoCommand(data, 'sale', {
      item_id: data.items.at(-1)!.id,
      gross_pence: title === 'Zero-value sale' ? 0 : title === 'Unpaid jacket' ? 10000 : 4000,
      shipping_pence: 0,
      fees_pence: 0,
      packaging_pence: 0,
      other_pence: 0,
      channel: 'Vinted',
      sold_on: '2026-10-02',
      payout_on: payout,
      reference: title,
      notes: '',
    });
    if (reverse)
      data = demoCommand(data, 'reverse', {
        sale_id: data.sales.at(-1)!.id,
        kind: reverse,
        date: '2026-10-04',
      });
  }
  data.sales.forEach((sale) => {
    sale.created_at = '2026-10-02T12:00:00Z';
  });
  return data;
}

function nav(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}
async function start(page: Page, info: TestInfo, data: Snapshot, theme = 'light') {
  // Fail closed: review/tests cannot contact any external backend.
  await page
    .context()
    .route('**/*', (route) =>
      new URL(route.request().url()).origin === new URL(info.project.use.baseURL as string).origin
        ? route.continue()
        : route.abort(),
    );
  await page.goto('/');
  await page.evaluate(
    ({ data, theme, key }) => {
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem('halocloset-theme', theme);
    },
    { data, theme, key: DEMO_KEY },
  );
  writeFileSync(info.outputPath('synthetic-review.json'), JSON.stringify(data));
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await nav(page, info).getByRole('button', { name: 'Sales', exact: true }).click();
}
const filter = (page: Page) => page.getByRole('group', { name: 'Payout selection filter' });
const all = (page: Page) => filter(page).getByRole('button', { name: 'All sales', exact: true });
const awaiting = (page: Page) =>
  filter(page).getByRole('button', { name: 'Awaiting payout', exact: true });
const summary = (page: Page) => page.getByRole('region', { name: 'Workspace sales totals' });
const awaitingProfit = (page: Page) =>
  summary(page)
    .getByRole('term')
    .filter({ hasText: /^Profit on awaiting payout items$/ })
    .locator('+ dd');
async function access(page: Page) {
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const theme of ['light', 'dark']) {
  test(`default, All, keyboard, search, reset and unchanged records (${theme})`, async ({
    page,
  }, info) => {
    await start(page, info, fixture(), theme);
    const before = await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY);
    await expect(awaiting(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sales-row')).toHaveCount(2);
    await expect(page.locator('.sales-row .sales-row-description strong')).toHaveText([
      'Unpaid jacket',
      'Zero-value sale',
    ]);
    await expect(page.getByRole('status')).toHaveText('2 sales shown');
    for (const item of ['Unpaid jacket', 'Zero-value sale']) {
      await page.getByRole('button', { name: item, exact: true }).click();
      await expect(
        page.getByRole('dialog').getByRole('button', { name: 'Record payout', exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await access(page);
    await filter(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -80));
    await page.screenshot({
      path: `test-results/${info.project.name}-${theme}-payout-awaiting.png`,
      fullPage: false,
    });
    await awaiting(page).focus();
    await page.keyboard.press('Tab');
    await expect(all(page)).toBeFocused();
    expect(await all(page).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(all(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sales-row .sales-row-description strong')).toHaveText([
      'Unpaid jacket',
      'Paid dress',
      'Refunded shirt',
      'Cancelled trousers',
      'Zero-value sale',
    ]);
    for (const [name, action] of [
      ['Unpaid jacket', 'Record payout'],
      ['Zero-value sale', 'Record payout'],
      ['Paid dress', 'Return / refund'],
    ]) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(
        page.getByRole('dialog').getByRole('button', { name: action, exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expect(page.getByRole('status')).toHaveText('5 sales shown');
    await access(page);
    await filter(page).evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => window.scrollBy(0, -80));
    await page.screenshot({
      path: `test-results/${info.project.name}-${theme}-payout-all.png`,
      fullPage: false,
    });
    await page.getByLabel('Search sales').fill('Paid dress');
    await expect(page.locator('.sales-row')).toHaveCount(1);
    await expect(awaitingProfit(page)).toHaveText('£50.00');
    await awaiting(page).click();
    await expect(page.getByText('No matching sales', { exact: true })).toBeVisible();
    await expect(awaitingProfit(page)).toHaveText('£50.00');
    await page.getByLabel('Search sales').fill('');
    await expect(page.locator('.sales-row')).toHaveCount(2);
    await all(page).click();
    await nav(page, info).getByRole('button', { name: 'Home', exact: true }).click();
    await nav(page, info).getByRole('button', { name: 'Sales', exact: true }).click();
    await expect(awaiting(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sales-row')).toHaveCount(2);
    expect(await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY)).toBe(before);
    await all(page).click();
    await page.reload();
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    await nav(page, info).getByRole('button', { name: 'Sales', exact: true }).click();
    await expect(awaiting(page)).toHaveAttribute('aria-pressed', 'true');
  });

  test(`recording payouts removes rows, shows helpful empty state and preserves All (${theme})`, async ({
    page,
  }, info) => {
    await start(page, info, fixture(), theme);
    await expect(summary(page).locator('.sales-hero strong')).toHaveText('£100.00');
    await expect(summary(page).getByText('Money still due to you', { exact: true })).toBeVisible();
    await expect(awaitingProfit(page)).toHaveText('£50.00');
    await expect(summary(page).getByRole('term')).toHaveText(['Profit on awaiting payout items']);
    await expect(awaitingProfit(page)).toHaveClass('sales-positive');
    await page.screenshot({ path: info.outputPath('phase-8a-before-payout.png') });
    for (let i = 0; i < 2; i++) {
      await page
        .getByRole('region', { name: 'Sales', exact: true })
        .getByRole('button')
        .first()
        .click();
      await page.getByRole('button', { name: 'Record payout', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Payout received on').fill('2026-10-05');
      await dialog.getByRole('button', { name: 'Save payout' }).click();
      await expect(dialog).not.toBeVisible();
      await expect(page.locator('.sales-row')).toHaveCount(1 - i);
      await expect(summary(page).locator('.sales-hero strong')).toHaveText('£0.00');
      await expect(awaitingProfit(page)).toHaveText(i === 0 ? '−£10.00' : '£0.00');
      await expect(awaitingProfit(page)).not.toHaveClass('sales-positive');
      await access(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: info.outputPath(i === 0 ? 'phase-8a-negative.png' : 'phase-8a-all-payouts.png'),
      });
    }
    await expect(page.getByText('No sales awaiting payout', { exact: true })).toBeVisible();
    await access(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${theme}-payout-empty.png`,
      fullPage: true,
    });
    await all(page).click();
    await expect(page.locator('.sales-row')).toHaveCount(5);
    for (const item of ['Unpaid jacket', 'Zero-value sale']) {
      await page.getByRole('button', { name: item, exact: true }).click();
      const detail = page.getByRole('dialog', { name: 'Sale details' });
      await expect(detail.getByRole('button', { name: 'Record payout', exact: true })).toHaveCount(
        0,
      );
      await expect(detail.getByText('Paid', { exact: true })).toBeVisible();
      await detail.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
      await expect(detail.locator('time[datetime="2026-10-05"]')).toBeVisible();
      await page.keyboard.press('Escape');
    }
  });
}

test('empty sales keep the existing first-sale guidance', async ({ page }, info) => {
  await start(page, info, emptyDemo());
  await expect(awaitingProfit(page)).toHaveText('£0.00');
  await expect(page.getByText('No sales recorded yet', { exact: true })).toBeVisible();
  await all(page).click();
  await expect(page.getByText('No sales recorded yet', { exact: true })).toBeVisible();
});

test('opening Sales after a resale resets All and keeps the refunded sale as history', async ({
  page,
}, info) => {
  await start(page, info, fixture());
  await all(page).click();
  await nav(page, info).getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /^Refunded shirt/ }).click();
  await dialog.getByLabel('Sale price').fill('25.00');
  await dialog.getByLabel('Date sold').fill('2026-10-06');
  await dialog.getByRole('button', { name: 'Confirm Sale', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(awaiting(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sales-row')).toHaveCount(3);
  await expect(awaitingProfit(page)).toHaveText('£65.00');
  await expect(
    page.locator('.sales-row .sales-status').filter({ hasText: 'Refunded' }),
  ).toHaveCount(0);
  await all(page).click();
  await expect(page.locator('.sales-row')).toHaveCount(6);
  await expect(
    page.locator('.sales-row .sales-status').filter({ hasText: 'Refunded' }),
  ).toHaveCount(1);
});

test('filters and counts include an outstanding sale after 1,000 recorded payouts', async ({
  page,
}, info) => {
  const data = fixture();
  const paid = data.sales[1],
    line = data.lines[1];
  data.sales = Array.from({ length: 1000 }, (_, i) => ({
    ...paid,
    id: `synthetic-${i}`,
    reference: String(i),
  }));
  data.lines = data.sales.map((s, i) => ({ ...line, id: `line-${i}`, sale_id: s.id }));
  const original = fixture();
  data.sales.push(original.sales[0]);
  data.lines.push({ ...original.lines[0], item_id: data.items[0].id });
  await start(page, info, data);
  await expect(page.locator('.sales-row')).toHaveCount(1);
  await expect(page.getByRole('status')).toHaveText('1 sale shown');
  await expect(awaitingProfit(page)).toHaveText('£60.00');
  await all(page).click();
  await expect(page.locator('.sales-row')).toHaveCount(1001);
  await expect(page.getByRole('status')).toHaveText('1001 sales shown');
  await expect(awaitingProfit(page)).toHaveText('£60.00');
});
