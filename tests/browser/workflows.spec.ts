import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { demoCommand, emptyDemo, DEMO_KEY } from '../../src/lib/demo';

function navigation(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}
async function more(page: Page, info: TestInfo, name: string) {
  await navigation(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: new RegExp('^' + name) })
    .click();
}
async function details(page: Page) {
  await page.getByRole('dialog').locator('summary').filter({ hasText: 'More Details' }).click();
}
async function access(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    result.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

test('Add Stock keeps photo selection, camera input and supporting files', async ({
  page,
}, info) => {
  const openAdd = async (kind: RegExp) => {
    if (info.project.name === 'desktop') {
      await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
    } else {
      await navigation(page, info).getByRole('button', { name: 'Add', exact: true }).click();
    }
    await page.getByRole('button', { name: kind }).click();
  };
  await page.goto('/');
  await page.evaluate(
    ({ key, workspace }) => localStorage.setItem(key, JSON.stringify(workspace)),
    {
      key: DEMO_KEY,
      workspace: emptyDemo(),
    },
  );
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  const dialog = page.getByRole('dialog');

  await openAdd(/^Add Single Item/);
  await dialog.getByLabel('Item name').fill('Sample camera coat');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('12.00');
  const gallery = dialog.getByLabel('Item photograph', { exact: true });
  const camera = dialog.getByLabel('Camera for Item photograph', { exact: true });
  await expect(gallery).toBeVisible();
  await expect(camera).toBeVisible();
  await expect(camera).toHaveAttribute('capture', 'environment');
  const chooser = page.waitForEvent('filechooser');
  await gallery.click();
  await (await chooser).setFiles('public/icon-192.png');
  await expect(dialog.getByText('icon-192.png', { exact: true })).toBeVisible();
  await camera.setInputFiles('public/icon-512.png');
  await expect(gallery).toHaveValue('');
  await expect(dialog.getByText('icon-512.png', { exact: true })).toBeVisible();
  await details(page);
  await dialog.getByLabel('Brand', { exact: true }).fill('Sample label');
  await dialog.getByLabel('Size', { exact: true }).fill('M');
  await dialog.getByRole('combobox', { name: 'Category', exact: true }).selectOption('Outerwear');
  await dialog.getByRole('combobox', { name: 'Status', exact: true }).selectOption('listed');
  await dialog.getByLabel('SKU', { exact: true }).fill('SAMPLE-COAT');
  await dialog.getByLabel('Planned selling price', { exact: true }).fill('24.50');
  await dialog.getByLabel('Notes', { exact: true }).fill('Synthetic stock note');
  await dialog
    .getByLabel('Where you bought it / supplier', { exact: true })
    .fill('Sample supplier');
  await dialog.getByLabel('Extra buying costs', { exact: true }).fill('1.75');
  await dialog.getByRole('button', { name: 'Save Item', exact: true }).click();
  await expect(dialog).toBeHidden();
  const stock = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DEMO_KEY);
  expect(stock.items[0]).toMatchObject({
    title: 'Sample camera coat',
    brand: 'Sample label',
    size: 'M',
    category: 'Outerwear',
    status: 'listed',
    sku: 'SAMPLE-COAT',
    listing_pence: 2450,
    notes: 'Synthetic stock note',
    cost_pence: 1375,
  });
  expect(stock.lots[0]).toMatchObject({ source: 'Sample supplier', additional_pence: 175 });
  await navigation(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('img', { name: 'Sample camera coat', exact: true })
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBe(512);

  await navigation(page, info).getByRole('button', { name: 'Home', exact: true }).click();
  await openAdd(/^Add Bundle/);
  await dialog.getByLabel('Total purchase cost', { exact: true }).fill('10.00');
  await dialog.getByLabel('Number of items').fill('2');
  await dialog
    .getByLabel('Bundle photograph', { exact: true })
    .setInputFiles('public/icon-192.png');
  await details(page);
  await dialog.getByLabel('Bundle name').fill('Sample receipt bundle');
  let pdf = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f \n'];
  for (const body of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>',
  ]) {
    offsets.push(`${String(pdf.length).padStart(10, '0')} 00000 n \n`);
    pdf += `${offsets.length - 1} 0 obj\n${body}\nendobj\n`;
  }
  pdf += `xref\n0 4\n${offsets.join('')}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
  await dialog.getByLabel('Receipt (optional)', { exact: true }).setInputFiles({
    name: 'synthetic-receipt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf),
  });
  await dialog.getByRole('button', { name: 'Save Bundle', exact: true }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await more(page, info, 'Purchases & Bundles');
  await page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: 'Sample receipt bundle' }) })
    .getByRole('button', { name: 'View items & allocations', exact: true })
    .click();
  await expect(page.getByRole('link', { name: 'Bundle photo', exact: true })).toBeVisible();
  const receipt = page.getByRole('link', { name: 'Receipt', exact: true });
  await expect(receipt).toHaveAttribute('href', /^blob:/);
  const saved = await receipt.evaluate(async (link: HTMLAnchorElement) => {
    const response = await fetch(link.href);
    return { type: response.headers.get('content-type'), contents: await response.text() };
  });
  expect(saved).toEqual({ type: 'application/pdf', contents: pdf });
});

for (const appearance of ['light', 'dark'] as const) {
  test(`navigation, quick bundle, mark sold, payout, return, expense and reports (${appearance})`, async ({
    page,
  }, info) => {
    if (appearance === 'dark')
      await page.addInitScript(() => localStorage.setItem('halocloset-theme', 'dark'));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    const nav = navigation(page, info);
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Overall profit' })).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Sales and profit' }).getByRole('definition'),
    ).toHaveCount(2);
    await expect(
      page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition'),
    ).toHaveCount(2);
    await expect(page.getByText('Overall cash position', { exact: true })).toBeHidden();
    await expect(page.locator('.chart')).toHaveCount(0);
    await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
    await noOverflow(page);
    await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
    if (info.project.name !== 'desktop') {
      const targets = await nav.getByRole('button').evaluateAll((buttons) =>
        buttons.map((b) => ({
          width: b.getBoundingClientRect().width,
          height: b.getBoundingClientRect().height,
        })),
      );
      expect(targets.every((t) => t.width >= 44 && t.height >= 44)).toBe(true);
    }
    await access(page);
    await noOverflow(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-home.png`,
      fullPage: true,
    });
    await more(page, info, 'Workspace settings');
    await page.locator('summary').filter({ hasText: 'Your local demo' }).click();
    await page.getByRole('button', { name: 'Start with empty demo' }).click();
    await nav.getByRole('button', { name: 'Home', exact: true }).click();
    if (info.project.name !== 'desktop')
      await nav.getByRole('button', { name: 'Add', exact: true }).click();
    else await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
    await page.getByRole('button', { name: /^Add Bundle/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Bundle name')).not.toBeVisible();
    await dialog.getByLabel('Total purchase cost', { exact: true }).fill('100.00');
    await dialog.getByLabel('Date purchased').fill('2026-04-01');
    await dialog.getByLabel('Number of items').fill('3');
    await expect(dialog.getByText(/£33.34 \/ £33.33 \/ £33.33/)).toBeVisible();
    await access(page);
    await noOverflow(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-bundle-form.png`,
      fullPage: true,
    });
    await details(page);
    await dialog.getByLabel('Bundle name').fill('Test haul');
    await dialog.getByLabel('Receipt (optional)').setInputFiles('public/icon-192.png');
    await dialog.getByRole('button', { name: 'Save Bundle' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('Allocated £33.34')).toBeVisible();
    await expect(page.getByText('Item 1', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Edit item', exact: true }).first().click();
    await dialog.getByLabel('Item name').fill('Vintage denim jacket');
    await dialog
      .getByLabel('Item photograph', { exact: true })
      .setInputFiles('public/icon-192.png');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await nav.getByRole('button', { name: 'Stock', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Vintage denim jacket' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search stock' }).fill('Vintage denim');
    await expect(page.locator('.item-card')).toHaveCount(1);
    await page.getByRole('button', { name: 'List view', exact: true }).click();
    await expect(page.locator('.inventory-list')).toBeVisible();
    await page.getByRole('button', { name: 'Grid view', exact: true }).click();
    await access(page);
    await noOverflow(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-stock.png`,
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Mark Sold', exact: true }).click();
    await expect(dialog.getByLabel('Payout date (if received)')).not.toBeVisible();
    await dialog.getByLabel('Sale price').fill('50.00');
    await dialog.getByLabel('Date sold').fill('2026-04-06');
    await dialog.getByLabel('Selling platform').selectOption('Whatnot');
    const sellingCosts = dialog.locator('summary').filter({ hasText: 'Selling costs' });
    await sellingCosts.click();
    await dialog.getByLabel('Packaging', { exact: true }).fill('0.50');
    await expect(dialog.getByText('Estimated profit £16.16')).toBeVisible();
    await sellingCosts.click();
    await access(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-sale-form.png`,
      fullPage: true,
    });
    await dialog.getByRole('button', { name: 'Confirm Sale' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText('£16.16 profit', { exact: true })).toBeVisible();
    const cash = page.getByRole('region', { name: 'Stock and cash' });
    const breakdown = page.locator('summary').filter({ hasText: 'Financial breakdown' });
    await nav.getByRole('button', { name: 'Home', exact: true }).click();
    await breakdown.click();
    await expect(cash).toContainText('−£100.50');
    await nav.getByRole('button', { name: 'Sales', exact: true }).click();
    await page.getByRole('button', { name: 'Vintage denim jacket', exact: true }).click();
    await page.getByRole('button', { name: 'Record payout', exact: true }).click();
    await dialog.getByLabel('Payout received on').fill('2026-04-08');
    await dialog.getByRole('button', { name: 'Save payout' }).click();
    await nav.getByRole('button', { name: 'Home', exact: true }).click();
    await breakdown.click();
    await expect(cash).toContainText('−£50.50');
    await nav.getByRole('button', { name: 'Sales', exact: true }).click();
    await access(page);
    await noOverflow(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-sales.png`,
      fullPage: true,
    });
    await nav.getByRole('button', { name: 'Stock', exact: true }).click();
    await page.getByRole('button', { name: 'Sold', exact: true }).click();
    await expect(page.locator('.item-card')).toHaveCount(1);
    await expect(page.getByText('Profit £16.16')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark Sold', exact: true })).toHaveCount(0);
    await nav.getByRole('button', { name: 'Sales', exact: true }).click();
    await page
      .getByRole('group', { name: 'Payout selection filter' })
      .getByRole('button', { name: 'All sales', exact: true })
      .click();
    await page.getByRole('button', { name: 'Vintage denim jacket', exact: true }).click();
    await page.getByRole('button', { name: 'Return / refund' }).click();
    await dialog.getByLabel('Refund date', { exact: true }).fill('2026-04-09');
    await dialog.getByRole('button', { name: 'Confirm refund' }).click();
    await expect(page.getByText('Refunded', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Vintage denim jacket', exact: true }).click();
    await dialog.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
    await expect(dialog.locator('time[datetime="2026-04-09"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
    await dialog.getByRole('button', { name: /^Vintage denim jacket/ }).click();
    await expect(dialog.getByLabel('Selling platform')).toHaveValue('Whatnot');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    await more(page, info, 'Expenses');
    await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
    await dialog.getByLabel('Expense description').fill('Studio supplies');
    await dialog.getByLabel('Amount paid').fill('5.25');
    await dialog.getByRole('button', { name: 'Save expense' }).click();
    await expect(page.getByText('Studio supplies')).toBeVisible();
    await more(page, info, 'Reports');
    await access(page);
    await page.locator('summary').filter({ hasText: 'Date range & UK tax year' }).click();
    await page.getByRole('combobox', { name: 'Report period' }).selectOption('tax:2026');
    await expect(page.getByLabel('Report start')).toHaveValue('2026-04-06');
    await expect(page.getByLabel('Report end')).toHaveValue('2027-04-05');
    await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
    await expect(page.getByRole('cell', { name: 'Apr 2027', exact: true })).toBeVisible();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Sales.*payouts/ }).click();
    expect((await downloaded).suggestedFilename()).toContain('DEMO-sales');
    await access(page);
    await noOverflow(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${appearance}-reports.png`,
      fullPage: true,
    });
    await page.reload();
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    await nav.getByRole('button', { name: 'Stock', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Vintage denim jacket', exact: true }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('profit is £60 while received cash position is -£30; unpaid sales never count as cash', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-10-15T12:00:00Z'));
  let d = demoCommand(emptyDemo(), 'purchase', {
    title: 'Example bundle',
    purchased_on: '2026-10-01',
    source: '',
    purchase_pence: 11000,
    additional_pence: 0,
    count: 11,
    photo_path: null,
    receipt_path: null,
  });
  for (const item of d.items.slice(0, 2))
    d = demoCommand(d, 'sale', {
      item_id: item.id,
      gross_pence: 4000,
      shipping_pence: 0,
      fees_pence: 0,
      packaging_pence: 0,
      other_pence: 0,
      channel: 'Vinted',
      sold_on: '2026-10-02',
      payout_on: null,
      reference: '',
      notes: '',
    });
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
    key: DEMO_KEY,
    data: d,
  });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  const nav = navigation(page, info);
  await expect(
    page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition').first(),
  ).toHaveText('£110.00');
  await expect(
    page.getByRole('region', { name: 'Sales and profit' }).getByRole('definition').first(),
  ).toHaveText('£80.00');
  await expect(page.getByRole('region', { name: 'Overall profit' })).toContainText('£60.00');
  await page.getByRole('button', { name: /Monthly activity/ }).click();
  await expect(page.getByText('Sales & sold-item profit', { exact: true })).toBeVisible();
  await expect(
    page
      .locator('.report-stats .stat')
      .filter({ hasText: 'Profit on sold items' })
      .locator(':scope > strong'),
  ).toHaveText('£60.00');
  await nav.getByRole('button', { name: 'Sales', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Workspace sales totals' });
  const cash = page.getByRole('region', { name: 'Stock and cash' });
  const breakdown = page.locator('summary').filter({ hasText: 'Financial breakdown' });
  await expect(summary.locator('.sales-hero strong')).toHaveText('£80.00');
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await breakdown.click();
  await expect(cash).toContainText('−£110.00');
  await nav.getByRole('button', { name: 'Sales', exact: true }).click();
  for (let i = 0; i < 2; i++) {
    await page
      .getByRole('region', { name: 'Sales', exact: true })
      .getByRole('button')
      .first()
      .click();
    await page.getByRole('button', { name: 'Record payout', exact: true }).click();
    await page.getByRole('dialog').getByLabel('Payout received on').fill('2026-10-03');
    await page.getByRole('dialog').getByRole('button', { name: 'Save payout' }).click();
  }
  await expect(summary.locator('.sales-hero strong')).toHaveText('£0.00');
  await noOverflow(page);
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Overall profit' })).toContainText('£60.00');
  await expect(cash).toBeHidden();
  await breakdown.click();
  await expect(cash).toContainText('−£30.00');
  await expect(cash).toContainText('£90.00');
  await expect(cash).toContainText('You’ve spent £30 more than you’ve received so far.');
});

test('single item can be saved without a name and includes optional acquisition costs', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await more(page, info, 'Workspace settings');
  await page.locator('summary').filter({ hasText: 'Your local demo' }).click();
  await page.getByRole('button', { name: 'Start with empty demo' }).click();
  const nav = navigation(page, info);
  await nav.getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
  await page.getByRole('button', { name: /^Add Single Item/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('12.50');
  await expect(dialog.getByLabel('Brand')).not.toBeVisible();
  if (info.project.name !== 'desktop') {
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: viewport.width, height: 460 });
    await dialog.getByLabel('Purchase price', { exact: true }).focus();
    await dialog.getByRole('button', { name: 'Save Item' }).scrollIntoViewIfNeeded();
    const saveBox = await dialog.getByRole('button', { name: 'Save Item' }).boundingBox();
    expect(saveBox && saveBox.y >= 0 && saveBox.y + saveBox.height <= 460).toBeTruthy();
    expect(
      await dialog
        .getByLabel('Purchase price', { exact: true })
        .evaluate((input) => getComputedStyle(input).fontSize),
    ).toBe('16px');
    await page.setViewportSize(viewport);
  }
  await details(page);
  await dialog.getByLabel('Extra buying costs').fill('1.25');
  await dialog.getByLabel('Brand').fill('Diesel');
  await dialog.getByRole('button', { name: 'Save Item' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Spending', exact: true }).getByRole('definition').first(),
  ).toHaveText('£13.75');
  await nav.getByRole('button', { name: 'Stock', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Item 1', exact: true })).toBeVisible();
  await expect(page.locator('.item-prices')).toContainText('£13.75');
  await expect(page.getByRole('region', { name: 'Workspace inventory totals' })).toContainText(
    '£13.75',
  );
});
