import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { demoCommand, emptyDemo, DEMO_KEY } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

const nav = (page: Page, info: TestInfo) =>
  page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
async function go(page: Page, info: TestInfo, name: string) {
  await nav(page, info).getByRole('button', { name, exact: true }).click();
}
async function reports(page: Page, info: TestInfo) {
  await go(page, info, 'More');
  await page.getByRole('button', { name: /^Reports/ }).click();
  await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
}
async function expectReportCash(page: Page, info: TestInfo, amount: string) {
  await go(page, info, 'Sales');
  await page.getByRole('button', { name: 'Cash reconciliation in Reports' }).click();
  await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
  await expect(
    page.locator('.reconcile-row').filter({ hasText: 'Net cash movement' }).locator('b'),
  ).toHaveText(amount);
}
function stock(count = 1, title = 'Correction stock') {
  return demoCommand(emptyDemo(), 'purchase', {
    title,
    purchased_on: '2026-10-01',
    source: '',
    purchase_pence: 1000,
    additional_pence: 125,
    count,
    photo_path: null,
    receipt_path: null,
  });
}
async function start(page: Page, d: Snapshot, dark = false) {
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(
    ({ d, key, dark }) => {
      localStorage.setItem(key, JSON.stringify(d));
      localStorage.setItem('halocloset-theme', dark ? 'dark' : 'light');
    },
    { d, key: DEMO_KEY, dark },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
}
async function download(page: Page, kind: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: new RegExp(`^${kind}`) }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function options(page: Page) {
  await page.getByRole('dialog').locator('summary').filter({ hasText: 'More options' }).click();
}
async function homeBalances(
  page: Page,
  info: TestInfo,
  spend: string,
  stock: string,
  cash: string,
) {
  await go(page, info, 'Home');
  await expect(
    page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition'),
  ).toHaveText([spend, spend]);
  await expect(page.getByRole('region', { name: 'Overall profit', exact: true })).toContainText(
    '£0.00',
  );
  await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
  const balances = page.getByRole('region', { name: 'Stock and cash' });
  await expect(balances.getByRole('definition')).toHaveText(stock);
  await expect(balances.getByText(cash, { exact: true }).last()).toBeVisible();
}
async function accessible(page: Page) {
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map(
      (v) => ({ id: v.id, nodes: v.nodes }),
    ),
  ).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

for (const appearance of ['light', 'dark']) {
  test(`price correction updates dashboard, inventory, cash and CSVs (${appearance})`, async ({
    page,
  }, info) => {
    await start(page, stock(), appearance === 'dark');
    await go(page, info, 'Stock');
    await page.getByRole('button', { name: 'Correction stock', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Edit purchase price', exact: true }).click();
    await dialog.getByLabel('Purchase price', { exact: true }).fill('8.00');
    await accessible(page);
    await dialog.getByRole('button', { name: 'Save purchase price' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.item-prices')).toContainText('£9.25');
    await homeBalances(page, info, '£9.25', '£9.25', '−£9.25');
    await expectReportCash(page, info, '-£9.25');
    expect(await download(page, 'Purchases')).toContain('"8.00","1.25","9.25","1"');
    expect(await download(page, 'Items')).toContain('"9.25"');
  });

  test(`mistaken standalone removal requires confirmation and preserves evidence (${appearance})`, async ({
    page,
  }, info) => {
    const d = stock();
    await start(page, d, appearance === 'dark');
    await go(page, info, 'Stock');
    await page.getByRole('button', { name: 'Correction stock', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await options(page);
    await dialog.getByRole('button', { name: 'Remove mistaken entry', exact: true }).click();
    await dialog.getByLabel('Why was this entry a mistake?').fill('Duplicate');
    await dialog.getByRole('button', { name: 'Confirm removal' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('checkbox').check();
    await accessible(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-mistaken-entry.png`,
    });
    await dialog.getByRole('button', { name: 'Confirm removal' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.item-card')).toHaveCount(0);
    await homeBalances(page, info, '£0.00', '£0.00', '£0.00');
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DEMO_KEY);
    expect(saved.items).toHaveLength(1);
    expect(saved.lots[0].void_reason).toBe('Duplicate');
    await reports(page, info);
    expect(await download(page, 'Purchases')).not.toContain('Correction stock');
    expect(await download(page, 'Items')).not.toContain(d.items[0].id);
    await page.reload();
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    await go(page, info, 'Stock');
    await expect(page.locator('.item-card')).toHaveCount(0);
  });
}

test('bundle allocations stay exact and the whole unsold bundle can be voided', async ({
  page,
}, info) => {
  const d = stock(3);
  await start(page, d);
  await go(page, info, 'Stock');
  await page.locator('.item-title').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Adjust bundle cost allocations' }).click();
  await dialog.getByLabel(d.items[0].title, { exact: true }).fill('1.00');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog.getByRole('alert')).toContainText('equal');
  await dialog.getByRole('button', { name: 'Split equally' }).click();
  await expect(dialog.getByLabel(d.items[0].title, { exact: true })).toHaveValue('3.75');
  for (const [index, amount] of ['3.25', '4.00', '4.00'].entries()) {
    await dialog.getByLabel(d.items[index].title, { exact: true }).fill(amount);
  }
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('region', { name: 'Workspace inventory totals' })).toContainText(
    '£11.25',
  );
  await homeBalances(page, info, '£11.25', '£11.25', '−£11.25');
  await go(page, info, 'Stock');
  await page.locator('.item-title').first().click();
  await options(page);
  await dialog.getByRole('button', { name: 'Remove mistaken entry', exact: true }).click();
  await expect(dialog).toContainText('whole bundle of 3 items');
  await dialog.getByLabel('Why was this entry a mistake?').fill('Duplicate bundle');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(page.locator('.item-card')).toHaveCount(0);
  await homeBalances(page, info, '£0.00', '£0.00', '£0.00');
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DEMO_KEY);
  expect(saved.items).toHaveLength(3);
  expect(saved.items.map((item: { cost_pence: number }) => item.cost_pence)).toEqual([
    325, 400, 400,
  ]);
  expect(
    saved.items.reduce((sum: number, i: { cost_pence: number }) => sum + i.cost_pence, 0),
  ).toBe(1125);
});

test('archive leaves purchase spending and cash unchanged and stays in exports', async ({
  page,
}, info) => {
  await start(page, stock());
  await go(page, info, 'Stock');
  await page.locator('.item-title').first().click();
  await options(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Archive item', exact: true }).click();
  await dialog.getByLabel('Why is this item no longer available?').fill('Damaged');
  await dialog.getByRole('checkbox').check();
  await accessible(page);
  await dialog.getByRole('button', { name: 'Confirm archive' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.item-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('.item-card')).toHaveCount(1);
  await expect(page.locator('.status-archived')).toBeVisible();
  await homeBalances(page, info, '£11.25', '£0.00', '−£11.25');
  await expectReportCash(page, info, '-£11.25');
  await expect(page.getByText(/Current archived stock at purchase cost: £11.25/)).toBeVisible();
  expect(await download(page, 'Items')).toContain('"archived"');
  expect(await download(page, 'Purchases')).toContain('"11.25"');
});

test('returned items with sale history explain why simple cost editing and removal are blocked', async ({
  page,
}, info) => {
  let d = stock();
  d = demoCommand(d, 'sale', {
    item_id: d.items[0].id,
    gross_pence: 2000,
    shipping_pence: 0,
    fees_pence: 0,
    packaging_pence: 0,
    other_pence: 0,
    channel: 'Vinted',
    sold_on: '2026-10-02',
    payout_on: '2026-10-03',
    reference: '',
    notes: '',
  });
  d = demoCommand(d, 'reverse', { sale_id: d.sales[0].id, date: '2026-10-04', kind: 'refunded' });
  await start(page, d);
  await go(page, info, 'Stock');
  await page.locator('.item-title').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Purchase costs are locked/)).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Edit purchase price', exact: true }),
  ).toHaveCount(0);
  await options(page);
  await dialog.getByRole('button', { name: 'Remove mistaken entry', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('financial correction workflow');
  await expect(dialog.getByRole('button', { name: 'Confirm removal' })).toBeDisabled();
});
