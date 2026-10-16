import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { demoCommand, emptyDemo, DEMO_KEY } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';

// Deliberately outside the UK: labels and filters must still agree on London dates.
test.use({ timezoneId: 'America/Los_Angeles' });
const nav = (page: Page, info: TestInfo) =>
  page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
function fixture() {
  let d = emptyDemo();
  for (const [title, created, purchased, count] of [
    ['Recent single', '2026-10-14T23:30:00Z', '2026-01-01', 1],
    ['Last week', '2026-10-10T10:00:00Z', '2026-09-01', 1],
    ['Earlier month', '2026-10-08T22:59:59Z', '2026-07-01', 1],
    ['Month boundary', '2026-09-15T23:00:00Z', '2026-06-01', 1],
    ['Older stock', '2026-09-15T22:59:59Z', '2026-08-01', 1],
    ['Autumn bundle', '2026-10-10T12:00:00Z', '2026-05-01', 2],
  ] as const) {
    d = demoCommand(d, 'purchase', {
      title,
      purchased_on: purchased,
      source: '',
      purchase_pence: 1000,
      additional_pence: 0,
      count,
      photo_path: null,
      receipt_path: null,
    });
    const lot = d.lots.at(-1)!;
    lot.created_at = created;
    d.items
      .filter((i) => i.lot_id === lot.id)
      .forEach((i) => {
        i.created_at = created;
      });
  }
  d.items[1].status = 'listed';
  return d;
}
async function start(page: Page, data: Snapshot, theme = 'light') {
  await page.clock.setFixedTime(new Date('2026-10-15T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(
    ({ data, theme, key }) => {
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem('halocloset-theme', theme);
    },
    { data, theme, key: DEMO_KEY },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
}
async function saved(page: Page): Promise<Snapshot> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), DEMO_KEY);
}
async function layout(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const controls = await page
    .locator('.stock-toolbar select, .stock-toolbar input[type=date]')
    .evaluateAll((els) =>
      els.map((el) => ({
        height: el.getBoundingClientRect().height,
        font: parseFloat(getComputedStyle(el).fontSize),
        fits: el.getBoundingClientRect().right <= innerWidth,
      })),
    );
  expect(controls.every((c) => c.height >= 44 && c.font >= 16 && c.fits)).toBe(true);
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
  ).toEqual([]);
}

for (const theme of ['light', 'dark']) {
  test(`date-added labels, combined filters and all sort orders (${theme})`, async ({
    page,
  }, info) => {
    await start(page, fixture(), theme);
    await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
    const before = await saved(page);
    const titles = page.locator('.item-title');
    const sort = page.getByLabel('Sort stock');
    await expect(sort).toHaveValue('added-newest');
    await expect(titles.first()).toHaveText('Recent single');
    await expect(page.locator('.item-added').first()).toHaveText('Added 15 Oct 2026');
    await expect(page.locator('.item-added time').first()).toHaveAttribute(
      'datetime',
      '2026-10-14T23:30:00Z',
    );
    await expect(titles).toHaveCount(7);
    await sort.selectOption('added-oldest');
    await expect(titles.first()).toHaveText('Older stock');
    await sort.selectOption('purchased-newest');
    await expect(titles.first()).toHaveText('Last week');
    await sort.selectOption('purchased-oldest');
    await expect(titles.first()).toHaveText('Recent single');
    await page.locator('summary').filter({ hasText: 'More filters' }).click();
    const period = page.getByRole('combobox', { name: 'Date added', exact: true });
    await period.selectOption('7');
    await expect(titles).toHaveCount(4);
    await expect(titles.first()).toHaveText('Recent single');
    await sort.selectOption('added-oldest');
    await expect(titles.first()).toHaveText('Last week');
    await period.selectOption('30');
    await expect(titles).toHaveCount(6);
    await expect(titles.first()).toHaveText('Month boundary');
    await period.selectOption('custom');
    await page.getByLabel('Added from').fill('2026-10-10');
    await page.getByLabel('Added to').fill('2026-10-15');
    await expect(titles).toHaveCount(4);
    await layout(page);
    await page.screenshot({
      path: `test-results/${info.project.name}-${theme}-stock-date-filters.png`,
      fullPage: true,
    });
    await page.getByLabel('Filter purchase lot').selectOption({ label: 'Autumn bundle' });
    await expect(titles).toHaveCount(2);
    await expect(page.locator('.item-added')).toHaveText([
      'Added 10 Oct 2026',
      'Added 10 Oct 2026',
    ]);
    await page.getByRole('button', { name: 'List view' }).click();
    await layout(page);
    await page.getByLabel('Search stock').fill('Item 1');
    await expect(titles).toHaveCount(1);
    await page.getByLabel('Search stock').fill('');
    await page.getByLabel('Filter purchase lot').selectOption('');
    await page.getByLabel('Filter status').selectOption('listed');
    await expect(titles).toHaveText(['Last week']);
    await page.getByLabel('Filter status').selectOption('all');
    await page.getByLabel('Added from').fill('2026-10-16');
    await expect(page.getByText('Choose an end date on or after the start date.')).toBeVisible();
    await expect(titles).toHaveCount(0);
    await page.getByRole('button', { name: 'Show all stock' }).click();
    await expect(period).toHaveValue('any');
    await expect(titles).toHaveCount(7);
    await period.selectOption('custom');
    await page.getByLabel('Added to').fill('2026-09-16');
    await expect(titles).toHaveText(['Older stock', 'Month boundary']);
    await page.getByLabel('Added to').fill('');
    await page.getByLabel('Added from').fill('2026-10-15');
    await expect(titles).toHaveText(['Recent single']);
    expect(await saved(page)).toEqual(before);
  });
}

for (const count of [1, 3]) {
  test(`new ${count === 1 ? 'standalone' : 'bundle'} dates survive later photos, corrections and sale`, async ({
    page,
  }, info) => {
    await start(page, emptyDemo());
    if (info.project.name === 'desktop')
      await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
    else await nav(page, info).getByRole('button', { name: 'Add', exact: true }).click();
    await page
      .getByRole('button', { name: count === 1 ? /^Add Single Item/ : /^Add Bundle/ })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Date purchased').fill('2026-01-01');
    await dialog
      .getByLabel(count === 1 ? 'Purchase price' : 'Total purchase cost', { exact: true })
      .fill('12.00');
    if (count > 1) await dialog.getByLabel('Number of items').fill(String(count));
    await dialog
      .getByRole('button', { name: count === 1 ? 'Save Item' : 'Save Bundle', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
    await expect(page.locator('.item-added')).toHaveText(Array(count).fill('Added 15 Oct 2026'));
    const original = await saved(page);
    expect(original.items.every((i) => i.created_at === '2026-10-15T12:00:00.000Z')).toBe(true);
    expect(original.lots[0].purchased_on).toBe('2026-01-01');
    const selectedName = await page.locator('.item-title').first().innerText();
    await page.clock.setFixedTime(new Date('2026-11-01T12:00:00Z'));
    await page.locator('.item-title').first().click();
    if (count === 1) {
      await dialog.getByRole('button', { name: 'Edit purchase price', exact: true }).click();
      await dialog.getByLabel('Purchase price', { exact: true }).fill('10.00');
      await dialog.getByRole('button', { name: 'Save purchase price', exact: true }).click();
    } else {
      await dialog.getByRole('button', { name: 'Adjust bundle cost allocations' }).click();
      await dialog.getByRole('button', { name: 'Split equally' }).click();
      await dialog.getByRole('button', { name: 'Save record', exact: true }).click();
    }
    await expect(dialog).not.toBeVisible();
    await page.getByRole('button', { name: selectedName, exact: true }).click();
    await dialog.locator('input[type=file][name=photo]').setInputFiles('public/icon-192.png');
    await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    const card = page
      .locator('.item-card')
      .filter({ has: page.getByRole('button', { name: selectedName, exact: true }) });
    await expect(card.locator('.item-added')).toHaveText('Added 15 Oct 2026');
    await card.getByRole('button', { name: 'Mark Sold', exact: true }).click();
    await dialog.getByLabel('Sale price').fill('20.00');
    await dialog.getByLabel('Date sold').fill('2026-11-01');
    await dialog.getByRole('button', { name: 'Confirm Sale', exact: true }).click();
    await expect(dialog).not.toBeVisible();
    await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
    await page.getByRole('button', { name: 'Sold', exact: true }).click();
    await expect(page.locator('.item-added')).toHaveText('Added 15 Oct 2026');
    const after = await saved(page);
    expect(after.items.map((i) => [i.id, i.created_at])).toEqual(
      original.items.map((i) => [i.id, i.created_at]),
    );
    expect(after.lots[0].purchased_on).toBe(original.lots[0].purchased_on);
    expect(after.sales[0].sold_on).toBe('2026-11-01');
    await page.reload();
    await page.getByRole('button', { name: 'Explore the local demo' }).click();
    await nav(page, info).getByRole('button', { name: 'Stock', exact: true }).click();
    await page.getByRole('button', { name: 'Sold', exact: true }).click();
    await expect(page.locator('.item-added')).toHaveText('Added 15 Oct 2026');
  });
}
