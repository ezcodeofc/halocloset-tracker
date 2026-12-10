import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { exampleSnapshot } from '../../src/app/design-preview/fixtures';
import { DEMO_KEY, demoCommand, emptyDemo } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

function example(): Snapshot {
  const data = exampleSnapshot('awaiting');
  const ids = new Map(
    [data.workspace, ...data.lots, ...data.items, ...data.sales].map(({ id }, i) => [
      id,
      `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    ]),
  );
  const id = (key: string) => ids.get(key)!;
  const workspace = { ...data.workspace, id: id(data.workspace.id) };
  return {
    workspace,
    lots: data.lots.map((lot) => ({ ...lot, id: id(lot.id), workspace_id: workspace.id })),
    items: data.items.map((item) => ({
      ...item,
      id: id(item.id),
      lot_id: id(item.lot_id),
      workspace_id: workspace.id,
    })),
    sales: data.sales.map((sale) => ({ ...sale, id: id(sale.id), workspace_id: workspace.id })),
    lines: data.lines.map((line) => ({
      ...line,
      id: id(line.id),
      sale_id: id(line.sale_id),
      item_id: id(line.item_id),
      workspace_id: workspace.id,
    })),
    expenses: data.expenses.map((expense) => ({ ...expense, workspace_id: workspace.id })),
    members: [],
  };
}

async function openDemo(page: Page, data: Snapshot) {
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
    key: DEMO_KEY,
    data,
  });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
}

function navigation(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}

const breakdown = (page: Page) =>
  page.locator('summary').filter({ hasText: 'Financial breakdown' });
const profit = (page: Page) => page.getByRole('region', { name: 'Overall profit', exact: true });
const sales = (page: Page) =>
  page.getByRole('region', { name: 'Sales and profit', exact: true }).getByRole('definition');
const spending = (page: Page) =>
  page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition');

test('a £20 general expense reconciles across Expenses, Home, Reports and the dated export', async ({
  page,
}, info) => {
  await openDemo(page, example());
  const nav = navigation(page, info);
  const main = page.getByRole('main');
  const more = main.getByRole('button', { name: 'More', exact: true });
  const expenses = main.getByRole('button', { name: /^Expenses/ });
  const allExpenses = page.getByRole('region', { name: 'Recorded business expenses' });
  const summary = page.getByRole('region', { name: 'Period summary' });
  const cash = page.getByRole('region', { name: 'Stock and cash' });
  const assertHome = async (overall: string, outlay: string, cashPosition: string) => {
    await expect(profit(page)).toContainText(overall);
    await expect(sales(page)).toHaveText(['£1,600.00', '£885.00']);
    await expect(spending(page)).toHaveText(['£825.00', outlay]);
    await breakdown(page).click();
    await expect(cash).toContainText(cashPosition);
  };
  await assertHome('£850.00', '£920.00', '−£255.00');
  await nav.getByRole('button', { name: 'More', exact: true }).click();
  await main.getByRole('button', { name: /^Tax-year reports/ }).click();
  await expect(page.getByLabel('Report period')).toHaveValue('tax:2026');
  await expect(summary).toContainText('£35.00');
  await more.click();
  await expenses.click();
  await expect(allExpenses).toContainText('£35.00');
  const add = main.getByRole('button', { name: 'Add expense', exact: true });
  await add.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Record a business expense' });
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await expect(dialog.getByLabel('Date paid')).toHaveValue('2026-12-03');
  const amount = dialog.getByLabel('Amount paid');
  await expect(amount).toHaveAttribute('inputmode', 'decimal');
  await dialog.getByLabel('Expense description').fill('Sample label supplies');
  await dialog.getByLabel('Date paid').fill('2026-12-01');
  await amount.fill('invalid');
  const save = dialog.getByRole('button', { name: 'Save expense' });
  await save.click();
  await expect(amount).toBeFocused();
  await expect(dialog).toBeVisible();
  await amount.fill('20.00');
  await dialog.locator('summary').filter({ hasText: 'Notes' }).click();
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('Synthetic receipt reference');
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  await expect(page.getByRole('status')).toContainText('Saved');
  await expect(allExpenses).toContainText('£55.00');
  const latest = page
    .getByRole('region', { name: 'Expense history' })
    .getByRole('listitem')
    .first();
  await expect(latest).toContainText('Sample label supplies');
  await expect(latest).toContainText('£20.00');
  await expect(latest).toContainText('1 Dec 2026');
  await expect(latest).toContainText('Synthetic receipt reference');
  await main.getByRole('button', { name: 'Dates & exports' }).click();
  await expect(summary).toContainText('£55.00');
  await expect(summary).toContainText('£885.00');
  await main.locator('summary').filter({ hasText: 'Cash reconciliation' }).click();
  const reconciliation = main.locator('details').filter({ hasText: 'Cash reconciliation' });
  await expect(reconciliation.getByText('−£825.00', { exact: true })).toBeVisible();
  await expect(reconciliation.getByText('−£275.00', { exact: true }).first()).toBeVisible();
  await page.getByLabel('Report period').selectOption('custom');
  await page.getByLabel('Report start').fill('2026-12-01');
  await page.getByLabel('Report end').fill('2026-12-01');
  const pending = page.waitForEvent('download');
  await main.getByRole('button', { name: /^Expenses General expenses/ }).click();
  const file = await pending;
  const rows = (await readFile((await file.path())!, 'utf8')).trim().split(/\r?\n/);
  expect(rows).toHaveLength(2);
  expect(rows[1]).toContain('2026-12-01');
  expect(rows[1]).toContain('Sample label supplies');
  expect(rows[1]).toContain('20.00');
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await assertHome('£830.00', '£940.00', '−£275.00');
});

test('actual Home reconciles the approved example before and after the recorded payout', async ({
  page,
}, info) => {
  await openDemo(page, example());
  await expect(profit(page)).toContainText('£850.00');
  await expect(sales(page)).toHaveText(['£1,600.00', '£885.00']);
  await expect(spending(page)).toHaveText(['£825.00', '£920.00']);
  const payoutRows = page
    .getByRole('region', { name: 'Sales and payouts' })
    .getByRole('definition');
  const stockCash = page.getByRole('region', { name: 'Stock and cash' });
  await expect(stockCash).toBeHidden();
  await breakdown(page).focus();
  await page.keyboard.press('Enter');
  await expect(payoutRows).toHaveText(['£1,780.00', '−£180.00', '£1,600.00', '£665.00', '£855.00']);
  await expect(
    page.getByRole('region', { name: 'How profit adds up' }).getByRole('definition'),
  ).toHaveText(['£1,600.00', '−£575.00', '−£80.00', '−£60.00', '£885.00', '−£35.00', '£850.00']);
  await expect(stockCash).toContainText('£250.00');
  await expect(stockCash).toContainText('−£255.00');
  await expect(stockCash).toContainText('You’ve spent £255 more than you’ve received so far.');
  const nav = navigation(page, info);
  await nav.getByRole('button', { name: 'Sales', exact: true }).click();
  const salesSummary = page.getByRole('region', { name: 'Workspace sales totals' });
  await expect(salesSummary.getByRole('definition')).toHaveText([
    '£515.00',
    '£1,600.00',
    '£885.00',
  ]);
  await expect(salesSummary.locator('.sales-hero strong')).toHaveText('£855.00');
  await page.getByRole('region', { name: 'Sales', exact: true }).getByRole('button').click();
  await page.getByRole('button', { name: 'Record payout', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Payout received on').fill('2026-11-29');
  await page.getByRole('dialog').getByRole('button', { name: 'Save payout' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(salesSummary.locator('.sales-hero strong')).toHaveText('£0.00');
  await expect(salesSummary.getByRole('definition')).toHaveText(['£0.00', '£1,600.00', '£885.00']);
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(profit(page)).toContainText('£850.00');
  await expect(sales(page).first()).toHaveText('£1,600.00');
  await breakdown(page).click();
  await expect(payoutRows).toHaveText(['£1,780.00', '−£180.00', '£1,600.00', '£1,520.00', '£0.00']);
  await expect(stockCash).toContainText('£600.00');
  await page.getByRole('button', { name: /Tax-year reports/ }).click();
  await expect(page.getByRole('combobox', { name: 'Report period' })).toHaveValue('tax:2026');
  await expect(page.getByText('6 Apr 2026 – 5 Apr 2027', { exact: true })).toBeVisible();
  await expect(page.getByText('Illustrative cash basis')).toHaveCount(0);
});

test('empty, stock, corrected price, sale, expense and Edit sale refresh Home', async ({
  page,
}, info) => {
  await openDemo(page, emptyDemo());
  await expect(profit(page)).toContainText('£0.00');
  await expect(sales(page)).toHaveText(['£0.00', '£0.00']);
  await expect(page.getByText('No sales recorded yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
  await page.getByRole('button', { name: /^Add Single Item/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name').fill('Synthetic wool coat');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('20.00');
  await dialog.getByRole('button', { name: 'Save Item', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(spending(page)).toHaveText(['£20.00', '£20.00']);
  await expect(profit(page)).toContainText('£0.00');
  const nav = navigation(page, info);
  await nav.getByRole('button', { name: 'Stock', exact: true }).click();
  await page.getByRole('button', { name: 'Synthetic wool coat', exact: true }).click();
  await dialog.getByRole('button', { name: 'Edit purchase price', exact: true }).click();
  await dialog.getByLabel('Purchase price', { exact: true }).fill('25.00');
  await dialog.getByRole('button', { name: 'Save purchase price', exact: true }).click();
  await expect(dialog).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(spending(page)).toHaveText(['£25.00', '£25.00']);
  await nav.getByRole('button', { name: 'Stock', exact: true }).click();
  await page.getByRole('button', { name: 'Mark Sold', exact: true }).click();
  await dialog.getByLabel('Sale price').fill('50.00');
  await dialog.getByRole('button', { name: 'Confirm Sale', exact: true }).click();
  await expect(dialog).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(sales(page)).toHaveText(['£50.00', '£25.00']);
  await nav.getByRole('button', { name: 'Sales', exact: true }).click();
  await page
    .getByRole('region', { name: 'Sales', exact: true })
    .getByRole('button', { name: 'Synthetic wool coat' })
    .click();
  await page.getByRole('button', { name: 'Edit sale price', exact: true }).click();
  await dialog.getByLabel('Corrected selling price').fill('55.00');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(sales(page)).toHaveText(['£55.00', '£30.00']);
  await page.getByRole('button', { name: /Tax-year reports/ }).click();
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  await dialog.getByLabel('Expense description').fill('Synthetic supplies');
  await dialog.getByLabel('Amount paid', { exact: true }).fill('35.00');
  await dialog.getByRole('button', { name: 'Save expense', exact: true }).click();
  await expect(dialog).toBeHidden();
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(profit(page)).toContainText('−£5.00');
  await expect(sales(page)).toHaveText(['£55.00', '£30.00']);
  await expect(spending(page)).toHaveText(['£25.00', '£60.00']);
});

test('Overview period buttons keep workspace balances and records while updating dated amounts', async ({
  page,
}, info) => {
  const data = example();
  data.expenses[0].spent_on = '2026-12-01';
  data.expenses.push({
    ...data.expenses[0],
    id: 'future-synthetic-expense',
    amount_pence: 2000,
    spent_on: '2026-12-04',
  });
  await openDemo(page, data);
  const saved = await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY);
  const selector = page.getByRole('group', { name: 'Overview period' });
  const all = selector.getByRole('button', { name: 'All time', pressed: true });
  const month = selector.getByRole('button', { name: 'This month' });
  const year = selector.getByRole('button', { name: 'This year' });
  const payouts = page.getByRole('region', { name: 'Sales and payouts' });
  const stockCash = page.getByRole('region', { name: 'Stock and cash' });
  const payoutTrack = payouts.locator('[class*="payoutTrack"]');

  await expect(profit(page)).toContainText('£830.00');
  await breakdown(page).click();
  await expect(payoutTrack).toBeVisible();
  await expect(stockCash.getByRole('heading', { name: 'Overall cash position' })).toBeVisible();
  await all.focus();
  await page.keyboard.press('Tab');
  await expect(month).toBeFocused();
  await page.keyboard.press('Space');
  await expect(month).toHaveAttribute('aria-pressed', 'true');
  await expect(month).toBeFocused();
  await expect(profit(page)).toContainText('−£35.00');
  await expect(profit(page).getByText('This month', { exact: true })).toBeVisible();
  await expect(stockCash.getByRole('heading', { name: 'Net cash movement' })).toBeVisible();
  await expect(stockCash).toContainText('−£35.00');
  await expect(payoutTrack).toHaveCount(0);
  await expect(payouts).toContainText('£855.00');
  await expect(stockCash).toContainText('£250.00');

  await year.click();
  await expect(year).toHaveAttribute('aria-pressed', 'true');
  await expect(profit(page)).toContainText('£850.00');
  await expect(profit(page).getByText('This year', { exact: true })).toBeVisible();
  await expect(payouts).toContainText('£665.00');
  await expect(payouts).toContainText('£855.00');
  await expect(stockCash).toContainText('£250.00');
  await expect(payoutTrack).toHaveCount(0);
  await month.click();
  await navigation(page, info).getByRole('button', { name: 'Sales', exact: true }).click();
  const salesSummary = page.getByRole('region', { name: 'Workspace sales totals' });
  await expect(salesSummary.locator('.sales-hero strong')).toHaveText('£855.00');
  await expect(salesSummary.getByRole('definition')).toHaveText([
    '£515.00',
    '£1,600.00',
    '£885.00',
  ]);
  expect(await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY)).toBe(saved);
});

test('Overview distinguishes an empty period from a workspace without recorded activity', async ({
  page,
}) => {
  await openDemo(page, example());
  const selector = page.getByRole('group', { name: 'Overview period' });
  await selector.getByRole('button', { name: 'This month' }).click();
  await expect(
    page.getByText('No activity recorded in this period.', { exact: true }),
  ).toBeVisible();
  await openDemo(page, emptyDemo());
  await selector.getByRole('button', { name: 'This month' }).click();
  await expect(page.getByText('No activity recorded yet.', { exact: true })).toBeVisible();
});

test('negative net receipts remain visible while the proportional chart is omitted', async ({
  page,
}) => {
  const data = example();
  // Keep the refunded order and its withheld fee, plus an order awaiting payout.
  const paid = data.sales.shift()!;
  data.lines = data.lines.filter((line) => line.sale_id !== paid.id);
  await openDemo(page, data);
  await breakdown(page).click();
  const payouts = page.getByRole('region', { name: 'Sales and payouts' });
  await expect(payouts).toContainText('−£10.00');
  await expect(payouts).toContainText('£855.00');
  await expect(payouts.locator('[class*="payoutTrack"]')).toHaveCount(0);
});

test('an incomplete sale snapshot shows a recovery message instead of partial balances', async ({
  page,
}) => {
  const data = example();
  data.lines.pop();
  await openDemo(page, data);
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Some sale records could not be loaded',
  );
  await expect(profit(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reload dashboard' })).toBeVisible();
});

test('bundle allocation survives a refund and resale without recovering the retained fee', async ({
  page,
}) => {
  const bundle = demoCommand(emptyDemo(), 'purchase', {
    title: 'Sample two-item bundle',
    count: 2,
    purchased_on: '2026-11-01',
    purchase_pence: 4000,
    additional_pence: 0,
    photo_path: null,
    receipt_path: null,
    source: '',
  });
  const item = bundle.items[0];
  const allocated = demoCommand(bundle, 'allocate', {
    lot_id: bundle.lots[0].id,
    allocations: [
      { id: item.id, cost_pence: 1000 },
      { id: bundle.items[1].id, cost_pence: 3000 },
    ],
  });
  const sale = {
    item_id: item.id,
    gross_pence: 6000,
    fees_pence: 500,
    shipping_pence: 0,
    packaging_pence: 0,
    other_pence: 0,
    channel: 'Vinted',
    sold_on: '2026-11-02',
    payout_on: '2026-11-03',
    reference: '',
    notes: '',
  };
  const sold = demoCommand(allocated, 'sale', sale);
  const returned = demoCommand(sold, 'reverse', {
    sale_id: sold.sales[0].id,
    date: '2026-11-04',
    kind: 'refunded',
  });
  const resold = demoCommand(returned, 'sale', {
    ...sale,
    gross_pence: 5000,
    fees_pence: 0,
    sold_on: '2026-11-12',
    payout_on: null,
  });
  await openDemo(page, resold);
  await expect(profit(page)).toContainText('£35.00');
  await expect(spending(page)).toHaveText(['£40.00', '£40.00']);
  await breakdown(page).click();
  await expect(page.getByRole('region', { name: 'Stock and cash' })).toContainText('£30.00');
  await expect(page.getByRole('region', { name: 'Stock and cash' })).toContainText('−£45.00');
  await expect(page.getByRole('region', { name: 'Sales and payouts' })).toContainText('−£5.00');
});

test('large amounts stay readable in the real Home in both themes', async ({ page }, info) => {
  test.skip(
    !['desktop', 'webkit-mobile'].includes(info.project.name),
    'Desktop Edge and mobile WebKit cover the width and theme matrix.',
  );
  await openDemo(page, exampleSnapshot('large'));
  for (const width of [375, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((theme) => localStorage.setItem('halocloset-theme', theme), theme);
      await page.reload();
      await page.getByRole('button', { name: 'Explore the local demo' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(profit(page)).toContainText('£8,500,000.00');
      await breakdown(page).click();
      await expect(page.getByRole('region', { name: 'Stock and cash' })).toContainText(
        '−£2,550,000.00',
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (width === 375 || width === 1440) {
        const result = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(
          result.violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target),
          })),
        ).toEqual([]);
      }
    }
  }
  await page.evaluate(() => localStorage.setItem('halocloset-theme', 'system'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(profit(page)).toHaveCSS('background-color', 'rgb(48, 68, 93)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(profit(page)).toHaveCSS('background-color', 'rgb(43, 57, 77)');
});
