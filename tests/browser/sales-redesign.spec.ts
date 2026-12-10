import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_KEY, demoCommand, emptyDemo } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

test.use({ serviceWorkers: 'block' });

function stock(data: Snapshot, title: string, cost = 1500) {
  return demoCommand(data, 'purchase', {
    title,
    count: 1,
    purchased_on: '2026-10-29',
    source: 'Synthetic supplier',
    purchase_pence: cost,
    additional_pence: 0,
  });
}

function sold(data: Snapshot, title: string, price: number, paid = false, fees = 0) {
  const withStock = stock(data, title);
  return demoCommand(withStock, 'sale', {
    item_id: withStock.items.at(-1)!.id,
    gross_pence: price,
    fees_pence: fees,
    shipping_pence: 250,
    packaging_pence: 50,
    other_pence: 100,
    sold_on: '2026-11-01',
    payout_on: paid ? '2026-11-03' : null,
    channel: 'Vinted',
    reference: 'SYNTHETIC-67',
    notes: 'Synthetic order notes',
  });
}

async function openDemo(page: Page, data: Snapshot, theme = 'light') {
  const origin = new URL(test.info().project.use.baseURL as string).origin;
  await page
    .context()
    .route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
  await page.addInitScript(
    ({ key, data, theme }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem('halocloset-theme', theme);
    },
    { key: DEMO_KEY, data, theme },
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
}

const nav = (page: Page) => page.getByRole('navigation', { name: /^(Main|Mobile) navigation$/ });
const list = (page: Page) => page.getByRole('region', { name: 'Sales', exact: true });
const summary = (page: Page) => page.getByRole('region', { name: 'Workspace sales totals' });
const allSales = (page: Page) => page.getByRole('button', { name: 'All sales', exact: true });
const disclosure = (page: Page, title: string) =>
  page.getByRole('dialog').locator('summary').filter({ hasText: title });

test('incomplete sale data hides balances and transaction actions', async ({ page }) => {
  const data = sold(emptyDemo(), 'Incomplete sale', 2000);
  data.lines = [];
  await openDemo(page, data);
  await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sales unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload workspace' })).toBeVisible();
  await expect(summary(page)).toHaveCount(0);
  await expect(list(page)).toHaveCount(0);
});

test('multi-item payout and refund preserve both lines and retained costs, then return stock for resale', async ({
  page,
}) => {
  let data = sold(emptyDemo(), 'Canvas jacket', 6000, true, 550);
  data = sold(data, 'Wool scarf', 2400, true, 250);
  const sale = data.sales[0];
  data.lines[1].sale_id = sale.id;
  data.sales.pop();
  sale.payout_on = null;
  await openDemo(page, data);
  await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
  await expect(summary(page).getByRole('definition')).toHaveText('£38.00');
  await page.getByRole('searchbox', { name: 'Search sales' }).fill('wool scarf');
  const row = list(page).getByRole('button', { name: 'Canvas jacket + 1', exact: true });
  await row.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Edit sale price' })).toHaveCount(0);
  await expect(dialog.getByRole('region', { name: 'Items in this sale' })).toContainText(
    'Wool scarf',
  );
  await disclosure(page, 'Financial breakdown').click();
  await expect(dialog.getByText('SYNTHETIC-67')).toBeVisible();
  await dialog.getByRole('button', { name: 'Record payout' }).click();
  await expect(dialog.getByRole('definition')).toHaveText('£76.00');
  await dialog.getByLabel('Payout received on').fill('2026-11-03');
  await dialog.getByRole('button', { name: 'Save payout' }).click();
  await expect(row).toHaveCount(0);
  await expect(summary(page).getByRole('definition')).toHaveText('£0.00');
  await allSales(page).click();
  await row.click();
  await disclosure(page, 'Financial breakdown').click();
  await expect(dialog.locator('time[datetime="2026-11-03"]')).toBeVisible();
  await disclosure(page, 'Original purchase and stock').click();
  await expect(dialog.getByRole('button', { name: 'View stock item' })).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Return / refund' }).click();
  await expect(dialog.getByRole('definition')).toHaveText(['£84.00', '£16.00']);
  await dialog.getByLabel('Refund date').fill('2026-12-02');
  await dialog.getByRole('button', { name: 'Confirm refund' }).click();
  await expect(row).toContainText('Refunded');
  await expect(row).toContainText('Original price');
  await expect(row).not.toContainText('profit');
  await expect(summary(page).getByRole('definition')).toHaveText('£0.00');
  await row.click();
  await expect(dialog.locator('.sales-detail-amounts').getByRole('definition').last()).toHaveText(
    '−£16.00',
  );
  await disclosure(page, 'Financial breakdown').click();
  await expect(
    dialog
      .locator('dl > div')
      .filter({ has: page.getByText('Original profit', { exact: true }) })
      .getByRole('definition'),
  ).toHaveText('£38.00');
  await expect(dialog.locator('time[datetime="2026-12-02"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
  await expect(dialog.getByRole('button', { name: /^Canvas jacket/ })).toBeVisible();
  await dialog.getByRole('button', { name: /^Wool scarf/ }).click();
  await dialog.getByLabel('Sale price').fill('32.00');
  await dialog.getByRole('button', { name: 'Confirm Sale' }).click();
  await expect(list(page).getByRole('button', { name: 'Wool scarf', exact: true })).toBeVisible();
  await expect(summary(page).getByRole('definition')).toHaveText('£17.00');
  await allSales(page).click();
  await expect(row).toContainText('Refunded');
  await nav(page).getByRole('button', { name: 'Home', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Sales and profit' }).getByRole('definition'),
  ).toHaveText(['£32.00', '£1.00']);
});

test('cancels only eligible unpaid sales with retained costs and restores focus when a row leaves the filter', async ({
  page,
}) => {
  const data = sold(
    sold(emptyDemo(), 'Linen jacket', 2000),
    'Fee-bearing jumper',
    1600,
    false,
    100,
  );
  await openDemo(page, data);
  await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
  const awaitingProfit = summary(page).locator('.sales-awaiting-profit').getByRole('definition');
  await expect(awaitingProfit).toHaveText('−£3.00');
  await list(page).getByRole('button', { name: 'Fee-bearing jumper' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Cancel sale', exact: true })).toHaveCount(0);
  await expect(dialog.getByText(/fees need to be reconciled/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit sale price' }).click();
  await dialog.getByLabel('Corrected selling price').fill('0.99');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'cannot be lower than the marketplace fees',
  );
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const jacket = list(page).getByRole('button', { name: 'Linen jacket' });
  await jacket.click();
  await dialog.getByRole('button', { name: 'Cancel sale', exact: true }).click();
  await expect(dialog).toContainText('available to resell');
  await dialog.getByLabel('Cancellation date').fill('2026-12-02');
  await dialog.getByRole('button', { name: 'Confirm cancellation' }).click();
  await expect(jacket).toHaveCount(0);
  await expect(awaitingProfit).toHaveText('−£4.00');
  await expect(page.getByRole('button', { name: 'Awaiting payout', exact: true })).toBeFocused();
  await allSales(page).click();
  await expect(jacket).toContainText('Cancelled');
  await jacket.click();
  await expect(dialog.locator('.sales-detail-amounts').getByRole('definition').last()).toHaveText(
    '−£4.00',
  );
});

test('records a paid sale with optional costs, order details and payout date', async ({
  page,
}, info) => {
  await openDemo(page, stock(emptyDemo(), 'Checked wool skirt', 614));
  if (info.project.name === 'desktop') {
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
  } else {
    await nav(page).getByRole('button', { name: 'Add', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Add', exact: true })
      .getByRole('button', { name: /^Record Sale/ })
      .click();
  }
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('checked');
  await dialog.getByRole('button', { name: /^Checked wool skirt/ }).click();
  await expect(dialog.getByLabel('Sale price')).toHaveAttribute('inputmode', 'decimal');
  await expect(dialog.getByLabel('Other selling costs')).toBeHidden();
  await dialog.getByLabel('Sale price').fill('24.00');
  await dialog.getByLabel('Selling platform').selectOption('Whatnot');
  await dialog.getByLabel('Date sold').fill('2026-11-23');
  await disclosure(page, 'Selling costs').click();
  for (const [label, value] of [
    ['Marketplace fees', '2.00'],
    ['Postage you paid', '3.00'],
    ['Packaging', '0.25'],
    ['Other selling costs', '0.50'],
  ]) {
    await dialog.getByLabel(label, { exact: true }).fill(value);
  }
  await disclosure(page, 'Payout and order details').click();
  await dialog.getByLabel('Payout date (if received)').fill('2026-11-25');
  await dialog.getByLabel('Order reference').fill('DEMO-QA-24');
  await dialog.getByLabel('Notes', { exact: true }).fill('Packed together with a thank-you card.');
  await expect(dialog).toContainText('Estimated profit £12.11');
  await dialog.getByRole('button', { name: 'Confirm Sale' }).click();
  await expect(allSales(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(summary(page).getByRole('definition')).toHaveText('£0.00');
  await list(page).getByRole('button', { name: 'Checked wool skirt' }).click();
  await expect(dialog).toContainText('Paid');
  await expect(dialog).toContainText('Whatnot');
  await disclosure(page, 'Financial breakdown').click();
  await expect(dialog).toContainText('DEMO-QA-24');
  await expect(dialog).toContainText('Packed together with a thank-you card.');
  await expect(dialog.locator('time[datetime="2026-11-25"]')).toBeVisible();
  const saved = await page.evaluate(
    (key): Snapshot => JSON.parse(localStorage.getItem(key)!),
    DEMO_KEY,
  );
  expect(saved.sales).toHaveLength(1);
  expect(saved.lines[0]).toMatchObject({
    gross_pence: 2400,
    fees_pence: 200,
    shipping_pence: 300,
    packaging_pence: 25,
    other_pence: 50,
  });
});

for (const theme of ['light', 'dark']) {
  test(`wide values, keyboard focus and fixed navigation at six widths in ${theme}`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop' && info.project.name !== 'webkit-mobile',
      'Run each width in Edge and WebKit.',
    );
    const data = sold(
      sold(
        emptyDemo(),
        'A very long synthetic garment name with its second variant and size',
        100_000_000,
      ),
      'Negative margin sample',
      100,
    );
    await openDemo(page, data, theme);
    await nav(page).getByRole('button', { name: 'Sales', exact: true }).click();
    await expect(summary(page).locator('.sales-hero strong')).toHaveText('£1,000,001.00');
    await expect(
      summary(page).locator('.sales-awaiting-profit').getByRole('definition'),
    ).toHaveText('£999,963.00');
    await expect(list(page).getByRole('button', { name: 'Negative margin sample' })).toContainText(
      '−£18.00 profit',
    );
    for (const width of [320, 375, 390, 430, 768, 1440]) {
      await page.setViewportSize({
        width,
        height: width === 1440 ? 1000 : width === 375 ? 812 : 844,
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if ([375, 390, 1440].includes(width)) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: info.outputPath(`phase-8a-large-${width}.png`) });
      }
      const last = list(page).getByRole('button').last();
      await last.evaluate((el) => el.scrollIntoView({ block: 'end' }));
      const fixedNav = page.getByRole('navigation', { name: 'Mobile navigation' });
      if (await fixedNav.isVisible()) {
        const [row, bar] = await Promise.all([last.boundingBox(), fixedNav.boundingBox()]);
        expect(row!.y + row!.height).toBeLessThanOrEqual(bar!.y + 1);
      }
      await last.focus();
      await page.keyboard.press('Enter');
      const detail = page.getByRole('dialog', { name: 'Sale details' });
      const close = detail.getByRole('button', { name: 'Close dialog' });
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(detail.getByRole('button', { name: 'Cancel sale', exact: true })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      expect(
        await detail
          .locator('.modal-body')
          .evaluate((body) => body.scrollWidth <= body.clientWidth),
      ).toBe(true);
      if (width === 390)
        await page.screenshot({ path: info.outputPath('phase-8a-sale-detail-390.png') });
      if (width === 375 || width === 1440) {
        const result = await new AxeBuilder({ page })
          .include('dialog')
          .withTags(['wcag2a', 'wcag2aa'])
          .analyze();
        expect(result.violations).toEqual([]);
      }
      await page.keyboard.press('Escape');
      await expect(last).toBeFocused();
    }
  });
}
