import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('local demo: add bundle, edit item, sell, pay, refund and export', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  const navigation = page.getByRole('navigation', {
    name: testInfo.project.name === 'mobile' ? 'Mobile navigation' : 'Main navigation',
    exact: true,
  });
  await navigation.getByRole('button', { name: 'Overview' }).click();
  await expect(page.getByRole('heading', { name: 'Your business, at a glance.' })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    accessibility.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-overview.png`,
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Workspace settings', exact: true }).click();
  await page.getByRole('button', { name: 'Start with empty demo' }).click();
  await navigation.getByRole('button', { name: 'Purchases' }).click();
  await page.getByRole('button', { name: 'Add purchase bundle', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const formAccess = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    formAccess.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
  await dialog.getByLabel('Bundle title').fill('Test haul');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('100.00');
  await dialog.getByLabel('Purchase date').fill('2026-04-01');
  await dialog.getByLabel('Number of items').fill('3');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'View items & allocations' }).click();
  await expect(page.getByText('Allocated £33.34')).toBeVisible();
  await page.getByRole('button', { name: 'Edit item', exact: true }).first().click();
  await dialog.getByLabel('Item title').fill('Vintage denim jacket');
  await dialog.getByLabel('Item photograph', { exact: true }).setInputFiles('public/icon-192.png');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await navigation.getByRole('button', { name: /Inventory/ }).click();
  await expect(page.getByRole('img', { name: 'Vintage denim jacket' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Search inventory' }).fill('Vintage denim');
  await expect(page.locator('.item-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'List view', exact: true }).click();
  await expect(page.locator('.inventory-list')).toBeVisible();
  await page.getByRole('textbox', { name: 'Search inventory' }).fill('');
  await navigation.getByRole('button', { name: /Inventory/ }).click();
  await page.getByRole('button', { name: 'Record sale' }).first().click();
  await dialog.getByLabel('Gross sale price').fill('50.00');
  await dialog.getByLabel('Actual sale date').fill('2026-04-06');
  await dialog.getByLabel('Packaging', { exact: true }).fill('0.50');
  await dialog.getByRole('button', { name: 'Save sale' }).click();
  await expect(dialog).not.toBeVisible();
  await navigation.getByRole('button', { name: 'Sales', exact: true }).click();
  await expect(page.getByText('£16.16 item profit')).toBeVisible();
  await page.getByRole('button', { name: 'Record payout', exact: true }).click();
  await dialog.getByLabel('Payout received on').fill('2026-04-08');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await page.getByRole('button', { name: 'Return / refund' }).click();
  await dialog.getByLabel('Refund date', { exact: true }).fill('2026-04-09');
  await dialog.getByRole('button', { name: 'Confirm return' }).click();
  await expect(page.getByText('Refunded · 2026-04-09')).toBeVisible();
  await navigation.getByRole('button', { name: 'Reports' }).click();
  await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
  await dialog.getByLabel('Expense description').fill('Studio supplies');
  await dialog.getByLabel('Amount paid').fill('5.25');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('Studio supplies')).toBeVisible();
  await page.getByRole('combobox', { name: 'Report period' }).selectOption('tax:2026');
  await expect(page.getByRole('textbox', { name: 'Report start' })).toHaveValue('2026-04-06');
  await expect(page.getByRole('textbox', { name: 'Report end' })).toHaveValue('2027-04-05');
  await expect(page.getByRole('cell', { name: 'Apr 2027', exact: true })).toBeVisible();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Sales.*payouts/ }).click();
  expect((await downloaded).suggestedFilename()).toContain('DEMO-sales');
  const reportAccess = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    reportAccess.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-reports.png`,
    fullPage: true,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect(errors).toEqual([]);
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await navigation.getByRole('button', { name: /Inventory/ }).click();
  await expect(
    page.getByRole('button', { name: 'Vintage denim jacket', exact: true }),
  ).toBeVisible();
});
