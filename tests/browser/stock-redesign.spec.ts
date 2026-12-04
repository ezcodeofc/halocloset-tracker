import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { DEMO_KEY, demoCommand, emptyDemo } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

const summary = (page: Page) => page.getByRole('region', { name: 'Workspace inventory totals' });

function nav(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}

function purchase(data: Snapshot, title: string, date: string, cost: number) {
  return demoCommand(data, 'purchase', {
    title,
    purchased_on: date,
    purchase_pence: cost,
    count: 1,
    additional_pence: 0,
    source: '',
    photo_path: null,
    receipt_path: null,
  });
}

async function openDemo(page: Page, data: Snapshot) {
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
    key: DEMO_KEY,
    data,
  });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
}

test('Stock keeps workspace totals separate from purchase-date filters and can reset them', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
  const first = purchase(emptyDemo(), 'Old purchase', '2026-10-08', 1500);
  const data = purchase(first, 'Recent purchase', '2026-12-02', 1800);
  for (const item of data.items) item.created_at = '2026-12-03T12:00:00.000Z';
  await openDemo(page, data);
  await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
  await expect(summary(page)).toContainText('£33.00');
  await expect(page.locator('.item-title')).toHaveCount(2);
  const filters = page.getByRole('button', { name: /^Filters and sort/ });
  await filters.click();
  await page.getByLabel('Filter by date field').selectOption('purchased');
  await page.getByRole('combobox', { name: 'Purchase date', exact: true }).selectOption('7');
  await expect(filters).toHaveAccessibleName('Filters and sort, 1 active');
  await expect(page.locator('.item-title')).toHaveText(['Recent purchase']);
  await expect(summary(page)).toContainText('£33.00');
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await expect(page.getByLabel('Filter by date field')).toHaveValue('added');
  await expect(page.getByRole('combobox', { name: 'Date added', exact: true })).toHaveValue('any');
  await expect(page.locator('.item-title')).toHaveCount(2);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Grid view', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Grid view', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'List view', exact: true }).click();
  await expect(page.getByRole('button', { name: 'List view', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Recent purchase', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit item' });
  await expect(dialog.getByRole('region', { name: 'Current item details' })).toContainText(
    '3 Dec 2026',
  );
  await expect(dialog.getByRole('region', { name: 'Current item details' })).toContainText(
    '2 Dec 2026',
  );
  await dialog.getByRole('button', { name: 'View original purchase' }).click();
  await expect(page.getByRole('region', { name: 'Items and allocated costs' })).toContainText(
    'Allocated £18.00',
  );
});

test('mobile defaults to grid, remembers List and exposes active sort with keyboard controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDemo(page, purchase(emptyDemo(), 'Synthetic canvas jacket', '2026-12-02', 2300));
  const openStock = () =>
    page
      .getByRole('navigation', { name: 'Mobile navigation' })
      .getByRole('button', { name: 'Stock', exact: true })
      .click();
  await openStock();
  const grid = page.getByRole('button', { name: 'Grid view', exact: true });
  const list = page.getByRole('button', { name: 'List view', exact: true });
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await list.click();
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await openStock();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  const filters = page.getByRole('button', { name: /^Filters and sort/ });
  await filters.focus();
  await page.keyboard.press('Enter');
  await expect(filters).toHaveAttribute('aria-expanded', 'true');
  const sort = page.getByLabel('Sort stock');
  await page.keyboard.press('Tab');
  await expect(sort).toBeFocused();
  await sort.selectOption('purchased-oldest');
  await page.keyboard.press('Escape');
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(filters).toHaveAccessibleName('Filters and sort, 1 active');
  await filters.click();
  await expect(sort).toHaveValue('purchased-oldest');
  await page.getByRole('button', { name: 'Reset all' }).click();
  await expect(sort).toHaveValue('added-newest');
  await expect(filters).toHaveAccessibleName('Filters and sort');
});

test('photo draft can be replaced or cleared, with one stock save and the saved photo intact', async ({
  page,
}, info) => {
  await openDemo(page, emptyDemo());
  await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
  await page.getByRole('button', { name: /^Add Single Item/ }).click();
  let dialog = page.getByRole('dialog');
  let gallery = dialog.getByLabel('Item photograph', { exact: true });
  const camera = dialog.getByLabel('Camera for Item photograph');
  await expect(camera).toHaveAttribute('capture', 'environment');
  await gallery.setInputFiles('public/icon-192.png');
  await expect(dialog.getByRole('img', { name: 'Selected item photograph' })).toBeVisible();
  await camera.setInputFiles('public/icon-512.png');
  await expect(gallery).toHaveValue('');
  await expect(dialog.getByText('icon-512.png', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Clear selection' }).click();
  await expect(dialog.getByRole('img', { name: 'Selected item photograph' })).toHaveCount(0);
  await gallery.setInputFiles('public/icon-192.png');
  await dialog.getByLabel('Item name').fill('Sample photo coat');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('19.00');
  await dialog.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(dialog).toBeHidden();
  await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
  await expect(page.locator('.item-card')).toHaveCount(1);
  await expect(summary(page)).toContainText('£19.00');
  await page.getByRole('button', { name: 'Sample photo coat', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Edit item' });
  await expect(dialog.getByRole('img', { name: 'Sample photo coat', exact: true })).toBeVisible();
  gallery = dialog.getByLabel('Item photograph', { exact: true });
  await gallery.setInputFiles('public/icon-512.png');
  await dialog.getByRole('button', { name: 'Clear selection' }).click();
  await expect(dialog.getByRole('img', { name: 'Sample photo coat', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(() =>
      page
        .getByRole('img', { name: 'Sample photo coat', exact: true })
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBe(192);
});

test('Stock and its editor follow System theme and support keyboard dismissal', async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('halocloset-theme', 'system'));
  await openDemo(page, purchase(emptyDemo(), 'Sample keyboard coat', '2026-12-02', 1800));
  await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
  const html = page.locator('html');
  const item = page.getByRole('button', { name: 'Sample keyboard coat', exact: true });
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await item.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Edit item' });
  await expect(dialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
  const accent = () =>
    dialog.evaluate((element) => getComputedStyle(element).getPropertyValue('--stock-primary'));
  expect(await accent()).toBe('#afc7df');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(await accent()).toBe('#33465c');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(item).toBeFocused();
});

for (const theme of ['light', 'dark']) {
  test(`Stock and Add Stock fit the review widths in ${theme}`, async ({ page }, info) => {
    test.skip(
      !['desktop', 'webkit-mobile'].includes(info.project.name),
      'The viewport matrix runs in Edge and WebKit.',
    );
    test.setTimeout(75_000);
    await page.addInitScript((theme) => localStorage.setItem('halocloset-theme', theme), theme);
    await openDemo(
      page,
      purchase(
        purchase(
          emptyDemo(),
          'Sample long stock title for a lightweight wool overcoat in charcoal',
          '2026-10-08',
          100000000,
        ),
        'Sample scarf',
        '2026-10-01',
        0,
      ),
    );
    await page
      .getByRole('navigation')
      .getByRole('button', { name: 'Stock', exact: true })
      .filter({ visible: true })
      .click();
    for (const width of [320, 375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(summary(page)).toContainText('£1,000,000.00');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (width <= 430) {
        await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        const boxes = await page.locator('.item-card').evaluateAll((cards) =>
          cards.map((card) => {
            const { top, width, height } = card.getBoundingClientRect();
            return { top, width, height };
          }),
        );
        expect(boxes[0]).toEqual(boxes[1]);
        await expect(page.getByText('No photo yet', { exact: true })).toHaveCount(2);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        const mobile = page.getByRole('navigation', { name: 'Mobile navigation' });
        const lastAction = page
          .locator('.item-card')
          .last()
          .getByRole('button', { name: 'Mark Sold' });
        const [navBox, actionBox] = await Promise.all([
          mobile.boundingBox(),
          lastAction.boundingBox(),
        ]);
        expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(navBox!.y);
        await page.evaluate(() => scrollTo(0, 0));
      }
      if (width === 320) {
        const filter = page.getByRole('button', { name: /^Filters and sort/ });
        await filter.click();
        await page.getByLabel('Filter by date field').selectOption('purchased');
        await page
          .getByRole('combobox', { name: 'Purchase date', exact: true })
          .selectOption('custom');
        const from = page.getByLabel('Purchased from');
        const to = page.getByLabel('Purchased to');
        await from.fill('2026-10-01');
        await to.fill('2026-10-08');
        await expect(filter).toHaveAccessibleName('Filters and sort, 1 active');
        const [searchBox, filterBox, fromBox, toBox] = await Promise.all([
          page.getByRole('searchbox', { name: 'Search stock' }).locator('..').boundingBox(),
          filter.boundingBox(),
          from.boundingBox(),
          to.boundingBox(),
        ]);
        expect(searchBox!.x + searchBox!.width).toBeLessThan(filterBox!.x);
        expect(fromBox!.width).toBeGreaterThan(160);
        expect(toBox!.y).toBeGreaterThan(fromBox!.y);
        await page.getByRole('button', { name: 'Reset all' }).click();
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await page.evaluate(() => scrollTo(0, 0));
      }
      await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
      await page.getByRole('button', { name: /^Add Single Item/ }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Save Item', exact: true })).toBeVisible();
      expect(
        await dialog
          .locator('.modal-body')
          .evaluate((body) => body.scrollWidth <= body.clientWidth),
      ).toBe(true);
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
      await dialog.getByRole('button', { name: 'Close dialog' }).click();
      if (width === 375 || width === 1440) {
        const stockAxe = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        expect(
          stockAxe.violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target),
          })),
        ).toEqual([]);
      }
    }
  });
}
