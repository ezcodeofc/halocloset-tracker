import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { DEMO_KEY, demoCommand, emptyDemo } from '../../src/lib/demo';
import { THEME_KEY } from '../../src/lib/theme';

function nav(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}

async function settings(page: Page, info: TestInfo, destination = 'Appearance') {
  await nav(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: new RegExp('^' + destination) })
    .click();
}

async function accessible(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(result.violations.map((v) => ({ id: v.id, nodes: v.nodes }))).toEqual([]);
}

test('theme defaults to light, persists, follows System live and leaves records unchanged', async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  const before = await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY);
  await settings(page, info);
  const themes = page.getByRole('group', { name: 'Colour theme' });
  await expect(themes.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await themes.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#181c21');
  await accessible(page);
  await page.screenshot({
    path: `test-results/${info.project.name}-dark-settings.png`,
    fullPage: true,
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await settings(page, info);
  await expect(themes.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await themes.getByRole('button', { name: 'System', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await settings(page, info);
  await expect(themes.getByRole('button', { name: 'System', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await themes.getByRole('button', { name: 'Light', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f7f6f2');
  expect(await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY)).toBe(before);
  await accessible(page);
});

test('dark presentation covers all screens, details, empty states and shared forms', async ({
  page,
}, info) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'dark'), THEME_KEY);
  await page.goto('/');
  await accessible(page);
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await accessible(page);
  await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
  await accessible(page);
  await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
  await page.screenshot({
    path: `test-results/${info.project.name}-dark-home.png`,
    fullPage: true,
  });
  for (const name of ['Stock', 'Sales', 'More']) {
    await nav(page, info).getByRole('button', { name, exact: true }).click();
    await accessible(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.getByRole('button', { name: /^Purchases & Bundles/ }).click();
  await accessible(page);
  await nav(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /^Reports/ }).click();
  await page.locator('summary').filter({ hasText: 'Monthly chart' }).click();
  await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
  await accessible(page);
  await page.screenshot({
    path: `test-results/${info.project.name}-dark-reports.png`,
    fullPage: true,
  });
  await settings(page, info, 'Workspace settings');
  await page.locator('summary').filter({ hasText: 'Your local demo' }).click();
  await page.getByRole('button', { name: 'Start with empty demo' }).click();
  await nav(page, info).getByRole('button', { name: 'Home', exact: true }).click();
  await accessible(page);
  for (const name of ['Stock', 'Sales']) {
    await nav(page, info).getByRole('button', { name, exact: true }).click();
    await accessible(page);
  }
  await nav(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /^Expenses/ }).click();
  await accessible(page);
  await page.getByRole('button', { name: 'Add expense', exact: true }).first().click();
  await accessible(page);
  await page.getByRole('dialog').getByLabel('Expense description').fill('Presentation check');
  await page.getByRole('dialog').getByLabel('Amount paid').fill('5.00');
  await page.getByRole('button', { name: 'Save expense', exact: true }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await accessible(page);
});

for (const theme of ['light', 'dark']) {
  test(`secondary screens fit six widths with accessible controls (${theme})`, async ({
    page,
  }, info) => {
    test.skip(
      !['desktop', 'webkit-mobile'].includes(info.project.name),
      'Run each width in Edge and WebKit.',
    );
    test.setTimeout(60_000);
    await page.addInitScript(({ key, theme }) => localStorage.setItem(key, theme), {
      key: THEME_KEY,
      theme,
    });
    await page.goto('/');
    const snapshot = demoCommand(emptyDemo(), 'expense', {
      title: 'Long synthetic general business expense description for a narrow screen',
      amount_pence: 100_000_000,
      spent_on: '2026-11-28',
      notes: 'Reference'.repeat(30),
    });
    await page.evaluate(
      ({ key, snapshot }) => localStorage.setItem(key, JSON.stringify(snapshot)),
      { key: DEMO_KEY, snapshot },
    );
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    const main = page.getByRole('main');
    for (const width of [320, 375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 760 });
      const menu = page.getByRole('navigation', {
        name: width <= 760 ? 'Mobile navigation' : 'Main navigation',
        exact: true,
      });
      await menu.getByRole('button', { name: 'Home', exact: true }).click();
      await menu.getByRole('button', { name: 'More', exact: true }).click();
      await expect(main.getByRole('heading', { name: 'More', exact: true })).toBeFocused();
      for (const [button, heading] of [
        [/^Appearance/, 'Appearance'],
        [/^Account & security/, 'Account & security'],
        [/^Workspace settings/, 'Workspace settings'],
        [/^Expenses/, 'Expenses'],
      ] as const) {
        const row = main.getByRole('button', { name: button });
        expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await row.click();
        await expect(
          main.getByRole('heading', { name: heading, exact: true, level: 1 }),
        ).toBeFocused();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        if (width === 320 || width === 1440) await accessible(page);
        if (heading === 'Expenses') {
          await expect(main.getByText('£1,000,000.00', { exact: true })).toHaveCount(2);
          const add = main.getByRole('button', { name: 'Add expense', exact: true });
          await add.click();
          const dialog = page.getByRole('dialog');
          await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
          await page.keyboard.press('Shift+Tab');
          await expect(dialog.getByRole('button', { name: 'Save expense' })).toBeFocused();
          await dialog.locator('summary').filter({ hasText: 'Notes' }).click();
          await dialog.getByRole('textbox', { name: 'Notes' }).fill('Synthetic notes');
          expect(
            await dialog.locator('.modal-panel').evaluate((panel) => panel.scrollWidth),
          ).toBeLessThanOrEqual(width);
          if (width === 320 || width === 1440) await accessible(page);
          await page.keyboard.press('Escape');
          await expect(add).toBeFocused();
        }
        await main.getByRole('button', { name: 'More', exact: true }).click();
      }
      if (width === 320 || width === 1440) await accessible(page);
      if (width <= 760) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const exit = await main.getByRole('button', { name: 'Exit demo' }).boundingBox();
        const dock = await menu.boundingBox();
        expect(exit!.y + exit!.height).toBeLessThanOrEqual(dock!.y + 1);
      }
    }
  });
}

async function balancedPanel(page: Page, safeTop = 16, safeBottom = 16) {
  const panel = page.locator('.modal-panel');
  await expect(panel).toBeVisible();
  await expect
    .poll(async () => {
      const box = await panel.boundingBox();
      const viewport = page.viewportSize()!;
      return (
        box &&
        Math.abs(box.x + box.width / 2 - viewport.width / 2) < 2 &&
        Math.abs(
          box.y + box.height / 2 - (safeTop + (viewport.height - safeTop - safeBottom) / 2),
        ) < 2
      );
    })
    .toBe(true);
  const box = (await panel.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(560);
  expect(box.x).toBeGreaterThanOrEqual(15);
  expect(box.y).toBeGreaterThanOrEqual(safeTop - 1);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height - safeBottom + 1);
  const close = (await page
    .getByRole('button', { name: 'Close dialog', exact: true })
    .boundingBox())!;
  const header = (await page.locator('.modal-header').boundingBox())!;
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
  expect(Math.abs(close.y + close.height / 2 - (header.y + header.height / 2))).toBeLessThan(2);
  expect(
    await page.locator('.modal-body').evaluate((body) => body.scrollWidth <= body.clientWidth),
  ).toBe(true);
}

test('shared overlays are centred, contain scroll, preserve focus and fit notch and keyboard viewports', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await page.evaluate(() => window.scrollTo(0, 240));
  const trigger = page.getByRole('button', { name: 'Add Stock', exact: true });
  // Safari deliberately does not focus buttons on pointer clicks; establish keyboard focus
  // explicitly so this check verifies restoration consistently in every browser.
  await trigger.focus();
  await trigger.press('Enter');
  const scrollBefore = await page.evaluate(() => parseFloat(document.body.style.top));
  await balancedPanel(page);
  await expect(page.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(
    await page.getByRole('dialog').evaluate((dialog) => dialog.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await page.evaluate(() => document.body.style.position)).toBe('');
  expect(await page.evaluate(() => window.scrollY)).toBe(Math.abs(scrollBefore));
  await trigger.click();
  await page.getByRole('button', { name: /^Add Single Item/ }).click();
  await balancedPanel(page);
  await page.getByRole('dialog').locator('summary').filter({ hasText: 'More Details' }).click();
  await page.getByRole('button', { name: 'Save Item', exact: true }).scrollIntoViewIfNeeded();
  await balancedPanel(page);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await trigger.click();
  await page.getByRole('button', { name: /^Add Bundle/ }).click();
  await balancedPanel(page);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
  await balancedPanel(page);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Purchase cost/ })
    .first()
    .click();
  await balancedPanel(page);
  if (info.project.name !== 'desktop') {
    // Simulate Dynamic Island / home indicator insets independently of host hardware.
    await page.addStyleTag({ content: ':root { --safe-top: 59px; --safe-bottom: 34px; }' });
    await balancedPanel(page, 59, 34);
    const original = page.viewportSize()!;
    await page.setViewportSize({ width: original.width, height: 420 });
    await page.getByLabel('Sale price', { exact: true }).fill('45.00');
    await balancedPanel(page, 59, 34);
    const save = page.getByRole('button', { name: 'Confirm Sale', exact: true });
    await save.scrollIntoViewIfNeeded();
    const box = (await save.boundingBox())!;
    expect(box.y).toBeGreaterThan(59);
    expect(box.y + box.height).toBeLessThanOrEqual(420 - 34);
    await expect(page.getByRole('button', { name: 'Close dialog' })).toBeInViewport();
    await page.screenshot({ path: `test-results/${info.project.name}-keyboard-safe-area.png` });
    await page.setViewportSize(original);
    await page.getByRole('button', { name: 'Close dialog' }).click();
    const bottomNav = nav(page, info);
    expect(
      await bottomNav.evaluate((element) => parseFloat(getComputedStyle(element).paddingBottom)),
    ).toBe(44);
    const home = (await bottomNav
      .getByRole('button', { name: 'Home', exact: true })
      .boundingBox())!;
    expect(home.y + home.height).toBeLessThanOrEqual(original.height - 34);
  }
});

test('sales after refunds excludes reversals while profit, actual cash and Reports stay distinct', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-10-14T12:00:00Z'));
  let data = demoCommand(emptyDemo(), 'purchase', {
    title: 'Refund example',
    purchased_on: '2026-09-01',
    source: '',
    purchase_pence: 3000,
    additional_pence: 0,
    count: 3,
    photo_path: null,
    receipt_path: null,
  });
  for (const item of data.items) {
    data = demoCommand(data, 'sale', {
      item_id: item.id,
      gross_pence: 4000,
      shipping_pence: 0,
      fees_pence: item.id === data.items[2].id ? 0 : 200,
      packaging_pence: 0,
      other_pence: 0,
      channel: 'Vinted',
      sold_on: '2026-09-02',
      payout_on: item.id === data.items[2].id ? null : '2026-09-03',
      reference: '',
      notes: '',
    });
  }
  data = demoCommand(data, 'reverse', {
    sale_id: data.sales[0].id,
    kind: 'refunded',
    date: '2026-10-02',
    notes: '',
  });
  data = demoCommand(data, 'reverse', {
    sale_id: data.sales[2].id,
    kind: 'cancelled',
    date: '2026-10-03',
    notes: '',
  });
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
    key: DEMO_KEY,
    data,
  });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  const sales = page.getByRole('region', { name: 'Sales and profit' });
  await expect(sales.getByRole('definition')).toHaveText(['£40.00', '£26.00']);
  await page.getByRole('button', { name: /Monthly activity/ }).click();
  await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
  const row = (label: string) =>
    page.locator('.reconcile-row').filter({ hasText: label }).locator('b');
  await expect(row('Gross sales dated in the period')).toHaveText('£0.00');
  await expect(row('Less revenue reversed in the period')).toHaveText('-£80.00');
  await expect(row('Realised item profit')).toHaveText('-£60.00');
  await nav(page, info).getByRole('button', { name: 'Sales', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Workspace sales totals' }).getByRole('definition'),
  ).toHaveText(['£40.00', '£26.00']);
  await nav(page, info).getByRole('button', { name: 'Home', exact: true }).click();
  await page.locator('summary').filter({ hasText: 'Financial breakdown' }).click();
  await expect(page.getByRole('region', { name: 'Stock and cash' })).toContainText('£6.00');
  await nav(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /^Reports/ }).click();
  await page.locator('summary').filter({ hasText: 'Date range & UK tax year' }).click();
  await page.getByRole('combobox', { name: 'Report period' }).selectOption('year');
  await expect(
    page.locator('.stat').filter({ hasText: 'Gross sales' }).locator(':scope > strong'),
  ).toHaveText('£120.00');
  await page.locator('summary').filter({ hasText: 'Financial detail & CSV exports' }).click();
  await expect(
    page
      .locator('.reconcile-row')
      .filter({ hasText: 'Less revenue reversed in the period' })
      .locator('b'),
  ).toHaveText('-£80.00');
  await expect(
    page.locator('.reconcile-row').filter({ hasText: 'Less full cash refunds' }).locator('b'),
  ).toHaveText('-£40.00');
});
