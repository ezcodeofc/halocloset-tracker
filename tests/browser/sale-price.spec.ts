import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { demoCommand, emptyDemo, DEMO_KEY } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

test.use({ serviceWorkers: 'block' });

const title = 'Brown Cargo Trousers';

function recordSale(
  snapshot: Snapshot,
  item: string,
  price: number,
  payout: string | null = null,
  reversal?: 'cancelled' | 'refunded',
) {
  const withStock = demoCommand(snapshot, 'purchase', {
    title: item,
    purchased_on: '2026-11-25',
    source: 'Synthetic review',
    purchase_pence: 614,
    additional_pence: 0,
    count: 1,
  });
  const sold = demoCommand(withStock, 'sale', {
    item_id: withStock.items.at(-1)!.id,
    gross_pence: price,
    shipping_pence: 0,
    fees_pence: 0,
    packaging_pence: 0,
    other_pence: 0,
    channel: 'Vinted',
    sold_on: '2026-12-01',
    payout_on: payout,
    reference: 'DEMO',
    notes: '',
  });
  return reversal
    ? demoCommand(sold, 'reverse', {
        sale_id: sold.sales.at(-1)!.id,
        date: '2026-12-02',
        kind: reversal,
      })
    : sold;
}

async function openSales(page: Page, info: TestInfo, snapshot: Snapshot, theme = 'light') {
  const origin = new URL(info.project.use.baseURL as string).origin;
  await page
    .context()
    .route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'));
  await page.addInitScript(
    ({ key, snapshot, theme }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(snapshot));
      localStorage.setItem('halocloset-theme', theme);
    },
    { key: DEMO_KEY, snapshot, theme },
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await page
    .getByRole('navigation', {
      name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    })
    .getByRole('button', { name: 'Sales', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

function saleRow(page: Page, item: string) {
  return page.locator('.sales-row').filter({
    has: page.getByRole('button', { name: item, exact: true }),
  });
}

for (const theme of ['light', 'dark']) {
  test(`previews and saves the corrected price in ${theme} mode`, async ({ page }, info) => {
    const snapshot = recordSale(emptyDemo(), title, 2000);
    await openSales(page, info, snapshot, theme);
    if (theme === 'light' && info.project.name === 'desktop')
      await writeFile(info.outputPath('synthetic-review.json'), JSON.stringify(snapshot));
    const row = saleRow(page, title);
    const trigger = row.getByRole('button');
    const summary = page.getByRole('region', { name: 'Workspace sales totals' });
    await expect(summary.locator('.sales-hero strong')).toHaveText('£20.00');
    await expect(summary.locator('.sales-awaiting-profit').getByRole('definition')).toHaveText(
      '£13.86',
    );
    await trigger.click();
    const sale = page.getByRole('dialog', { name: 'Sale details' });
    const edit = sale.getByRole('button', { name: 'Edit sale price' });
    await expect(sale.getByRole('button', { name: 'Record payout' })).toBeVisible();
    await expect(sale.getByRole('button', { name: 'Cancel sale' })).toBeVisible();
    await edit.click();
    const dialog = page.getByRole('dialog', { name: 'Edit sale price' });
    const price = dialog.getByRole('textbox', { name: 'Corrected selling price' });
    await expect(dialog).toContainText(title);
    await expect(dialog.getByRole('definition')).toHaveText(['£20.00', '£6.14']);
    await expect(price).toHaveValue('20.00');
    await expect(dialog).toContainText('Updated item profit £13.86');
    await price.fill('24.00');
    await expect(dialog).toContainText('Updated item profit £17.86');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
    await page.screenshot({ path: info.outputPath(`edit-sale-${theme}.png`) });

    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(sale.getByRole('button', { name: 'Close dialog' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(row).toContainText('£20.00');
    await edit.click();
    await expect(price).toHaveValue('20.00');
    await price.fill('24.00');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toContainText('£24.00');
    await expect(row).toContainText('£17.86 profit');
    await expect(summary.locator('.sales-hero strong')).toHaveText('£24.00');
    await expect(summary.locator('.sales-awaiting-profit').getByRole('definition')).toHaveText(
      '£17.86',
    );
    const nav = page.getByRole('navigation', {
      name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    });
    await nav.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(
      page.getByRole('region', { name: 'Sales and profit' }).getByRole('definition'),
    ).toHaveText(['£24.00', '£17.86']);
    await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
    const payouts = page.getByRole('region', { name: 'Sales and payouts' }).getByRole('definition');
    await expect(payouts).toHaveText(['£24.00', '£0.00', '£24.00', '£0.00', '£24.00']);
    await nav.getByRole('button', { name: 'Sales', exact: true }).click();
    await page.getByRole('button', { name: 'Cash reconciliation in Reports' }).click();
    const report = page.getByRole('region', { name: 'Period summary' });
    await expect(report.getByRole('definition')).toHaveText([
      '£24.00',
      '£17.86',
      '£0.00',
      '£17.86',
    ]);
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Sales.*payouts/ }).click();
    const exported = await readFile(await (await downloaded).path(), 'utf8');
    expect(exported).toContain('"24.00"');
    expect(exported).toContain('"17.86"');
  });
}

test('restricts historical sales and handles invalid or zero prices', async ({ page }, info) => {
  let snapshot = recordSale(emptyDemo(), 'Unpaid item', 0);
  snapshot = recordSale(snapshot, 'Paid item', 2000, '2026-12-02');
  snapshot = recordSale(snapshot, 'Refunded item', 2000, '2026-12-02', 'refunded');
  snapshot = recordSale(snapshot, 'Cancelled item', 2000, null, 'cancelled');
  await openSales(page, info, snapshot);
  await page
    .getByRole('group', { name: 'Payout selection filter' })
    .getByRole('button', { name: 'All sales', exact: true })
    .click();
  for (const item of ['Paid item', 'Refunded item', 'Cancelled item']) {
    await expect(saleRow(page, item)).toBeVisible();
    await saleRow(page, item).getByRole('button').click();
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Edit sale price' }),
    ).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  const unpaid = saleRow(page, 'Unpaid item');
  await unpaid.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit sale price' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit sale price' });
  const price = dialog.getByRole('textbox', { name: 'Corrected selling price' });
  const save = dialog.getByRole('button', { name: 'Save changes' });
  await expect(price).toHaveValue('0.00');
  for (const invalid of ['-1', '0.001', 'no', '']) {
    await price.fill(invalid);
    await save.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toContainText('Updated item profit');
  }
  await price.fill('0.01');
  await save.click();
  await expect(unpaid).toContainText('£0.01');
  await unpaid.getByRole('button').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Edit sale price' }).click();
  await price.fill('0.00');
  await expect(dialog).toContainText('Updated item profit −£6.14');
  await save.click();
  await expect(unpaid).toContainText('£0.00');
  await unpaid.getByRole('button').click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Edit sale price' }),
  ).toBeVisible();
});
