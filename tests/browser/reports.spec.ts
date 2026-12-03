import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { exampleSnapshot } from '../../src/app/design-preview/fixtures';
import { DEMO_KEY, emptyDemo } from '../../src/lib/demo';
import type { Snapshot } from '../../src/lib/types';
import { refundedSale } from '../fixtures/report-transactions';

const crossPeriod = () => refundedSale('2026-10-03', '2026-11-02', '2026-12-01', '2027-01-02');

function navigation(page: Page, info: TestInfo) {
  return page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
}

async function demo(page: Page, data: Snapshot, date = '2026-12-03') {
  await page.clock.setFixedTime(new Date(date + 'T12:00:00Z'));
  await page.goto('/');
  await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
    key: DEMO_KEY,
    data,
  });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
}

async function reports(page: Page, info: TestInfo) {
  await navigation(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Reports/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeFocused();
}

function sections(page: Page) {
  return {
    select: page.getByLabel('Report period', { exact: true }),
    chart: page.getByRole('region', {
      name: /^(Overall profit|Total sales|Money spent in total|Money received)$/,
    }),
    monthly: page.getByRole('region', { name: 'Monthly figures' }),
    balances: page.getByRole('region', { name: 'Current balances' }),
    exports: page.getByRole('region', { name: 'CSV exports' }),
  };
}

test('monthly inspection, metric switching and CSV download share the selected dates', async ({
  page,
}, info) => {
  await demo(page, crossPeriod(), '2027-01-03');
  await reports(page, info);
  const { select, chart, monthly, exports } = sections(page);
  await expect(select).toHaveValue('last-6');
  const dates = page.getByText('1 Aug 2026 – 3 Jan 2027', { exact: true });
  await expect(dates).toBeVisible();
  await expect(chart.getByRole('status')).toContainText('−£5.00');
  const january = chart.getByRole('button', { name: /Jan 2027.*Overall profit −£30.00/ });
  await january.focus();
  await page.keyboard.press('Enter');
  await expect(january).toHaveAttribute('aria-pressed', 'true');
  await expect(chart.getByRole('status')).toContainText('−£30.00');
  const negative = await january.locator('[data-negative=true]').boundingBox();
  const positive = await chart
    .getByRole('button', { name: /Nov 2026.*Overall profit £25.00/ })
    .locator('[data-negative=false]')
    .boundingBox();
  expect(negative!.y).toBeGreaterThan(positive!.y);
  expect(negative!.height / positive!.height).toBeCloseTo(30 / 25, 1);

  await chart.getByRole('button', { name: 'Sales', exact: true }).click();
  await expect(chart.getByRole('status')).toContainText('−£50.00');
  await chart.getByRole('button', { name: 'Received', exact: true }).click();
  await expect(chart.getByRole('status')).toContainText('−£50.00');
  await expect(chart.getByRole('definition')).toHaveText(['£0.00', '−£50.00']);
  await chart
    .getByRole('button', { name: /Dec 2026.*Money received £45.00.*net cash movement \+£45.00/ })
    .click();
  await expect(chart.getByRole('definition')).toHaveText(['£0.00', '+£45.00']);
  await chart.getByRole('button', { name: 'Spending', exact: true }).click();
  const october = chart.getByRole('button', { name: /Oct 2026.*Money spent in total £20.00/ });
  if (info.project.name === 'webkit-mobile') await october.tap();
  else await october.click();
  await expect(chart.getByRole('definition')).toHaveText(['£20.00', '£0.00', '£0.00']);
  await chart.getByRole('button', { name: 'Show period total' }).click();
  await expect(chart.getByRole('status')).toContainText('Selected period');
  await expect(select).toHaveValue('last-6');
  await expect(dates).toBeVisible();

  const januaryRow = monthly.locator('details').filter({ hasText: 'Jan 2027' });
  await januaryRow.locator('summary').focus();
  await page.keyboard.press('Space');
  await expect(januaryRow.getByRole('definition')).toHaveText([
    '£0.00',
    '−£50.00',
    '−£50.00',
    '−£30.00',
    '£0.00',
    '−£30.00',
    '£0.00',
    '£0.00',
    '−£50.00',
    '−£50.00',
  ]);

  await page.getByRole('button', { name: 'Export', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(exports.getByRole('heading')).toBeFocused();
  const pending = page.waitForEvent('download');
  await exports.getByRole('button', { name: /^Sales/ }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe('halocloset-DEMO-sales-2026-08-01-2027-01-03.csv');
  expect(await readFile(await file.path(), 'utf8')).toContain('"45.00","50.00"');
});

test('shortcuts, partial UK tax-year months, custom validation and current balances', async ({
  page,
}, info) => {
  await demo(page, exampleSnapshot('awaiting'));
  const { select, chart, monthly, balances, exports } = sections(page);
  await page.getByRole('button', { name: /Monthly activity/ }).click();
  await expect(select).toHaveValue('month');
  await expect(page.getByText('1 Dec 2026 – 3 Dec 2026', { exact: true })).toBeVisible();
  await expect(balances.getByRole('definition')).toHaveText(['£855.00', '£250.00']);
  await navigation(page, info).getByRole('button', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: /^Tax-year reports/ }).click();
  await expect(select).toHaveValue('tax:2026');
  await expect(page.getByText('6 Apr 2026 – 5 Apr 2027', { exact: true })).toBeVisible();
  await expect(chart.getByRole('status')).toContainText('£850.00');
  await expect(monthly.getByText('6 Apr 2026 – 30 Apr 2026 · Partial month')).toBeVisible();
  const detailControls = monthly.getByRole('group', { name: 'Monthly figures pages' });
  await detailControls.getByRole('combobox').selectOption('2');
  await expect(monthly.getByText('1 Apr 2027 – 5 Apr 2027 · Partial month')).toBeVisible();
  await expect(select).toHaveValue('tax:2026');
  await expect(
    chart.getByRole('group', { name: 'Chart months' }).getByRole('combobox'),
  ).toHaveValue('1');

  await select.selectOption('last-month');
  await expect(page.getByText('1 Nov 2026 – 30 Nov 2026', { exact: true })).toBeVisible();
  await select.selectOption('custom');
  await page.getByLabel('Report start').fill('2025-01-01');
  await page.getByLabel('Report end').fill('');
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Enter valid start and end dates',
  );
  await expect(chart).toHaveCount(0);
  for (const button of await exports.getByRole('button').all()) await expect(button).toBeDisabled();
  await expect(balances.getByRole('definition')).toHaveText(['£855.00', '£250.00']);
  await page.getByLabel('Report end').fill('2025-01-31');
  await expect(chart.getByText('No financial activity recorded in this period.')).toBeVisible();
  await expect(chart.getByRole('button', { name: /Jan 2025.*Overall profit £0.00/ })).toBeVisible();
  await expect(exports.getByRole('button', { name: /^Items/ })).toBeEnabled();

  await navigation(page, info).getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Expenses/ })
    .click();
  await page.getByRole('button', { name: 'Dates & exports' }).click();
  await expect(select).toBeFocused();
  await expect(select).toHaveValue('last-6');
});

test('reports fit six viewports in both themes and handle large figures', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'The six explicit viewport sizes run once in Edge.');
  test.setTimeout(90_000);
  const gallery = process.env.REPORTS_GALLERY;
  if (gallery) await mkdir(gallery, { recursive: true });
  await demo(page, exampleSnapshot('large'));
  await reports(page, info);
  const { chart, monthly, select } = sections(page);
  const screenshot = async (file: string, fullPage = true) => {
    if (gallery)
      await page.screenshot({
        path: join(gallery, file + '.png'),
        fullPage,
        animations: 'disabled',
        timeout: 8_000,
      });
  };
  for (const theme of ['light', 'dark']) {
    await page.evaluate((current) => (document.documentElement.dataset.theme = current), theme);
    for (const width of [320, 375, 390, 430, 768, 1440]) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 1024 });
      await select.selectOption('last-6');
      await page.evaluate(() => scrollTo(0, 0));
      await expect(chart.getByRole('status')).toContainText('£8,500,000.00');
      const button = chart.getByRole('button', { name: /Nov 2026.*Overall profit/ });
      expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await screenshot(width + '-' + theme + '-reports');
      if (width === 320 || width === 1440) {
        await page.locator('summary').filter({ hasText: 'Profit reconciliation' }).click();
        await page.locator('summary').filter({ hasText: 'Cash reconciliation' }).click();
        await monthly.locator('summary').filter({ hasText: 'Nov 2026' }).click();
        expect(
          (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
            .violations,
        ).toEqual([]);
        await screenshot(width + '-' + theme + '-details');
        await monthly.locator('summary').filter({ hasText: 'Nov 2026' }).click();
        await page.locator('summary').filter({ hasText: 'Cash reconciliation' }).click();
        await page.locator('summary').filter({ hasText: 'Profit reconciliation' }).click();
      }
    }
  }

  await page.setViewportSize({ width: 390, height: 1024 });
  await demo(page, crossPeriod(), '2027-01-03');
  // Switch mobile navigation through the visible app controls after resizing.
  const more = page
    .getByRole('navigation', { name: /^(Mobile|Main) navigation$/ })
    .getByRole('button', { name: 'More', exact: true });
  await more.click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Reports/ })
    .click();
  await chart.getByRole('button', { name: 'Spending', exact: true }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot('390-light-spending');
  await chart.getByRole('button', { name: 'Sales', exact: true }).click();
  await chart.getByRole('button', { name: /Jan 2027.*Total sales/ }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot('390-light-negative-sales');
  await chart.getByRole('button', { name: 'Received', exact: true }).click();
  await expect(chart.getByRole('button', { name: /Jan 2027.*Money received/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    scrollTo(0, 0);
  });
  await screenshot('390-dark-negative-received');
  await select.selectOption('custom');
  await page.getByLabel('Report start').fill('2025-01-01');
  await page.getByLabel('Report end').fill('2025-01-31');
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot('390-dark-custom-empty');
  await select.selectOption('tax:2026');
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot('390-dark-tax-year');

  await demo(page, emptyDemo());
  await more.click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Reports/ })
    .click();
  await select.selectOption('all');
  await expect(chart.getByText('No financial activity recorded in this period.')).toBeVisible();
});

test('an incomplete snapshot keeps financial figures and CSVs unavailable', async ({
  page,
}, info) => {
  const data = exampleSnapshot('awaiting');
  data.lines.pop();
  await demo(page, data);
  await reports(page, info);
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Some sale records could not be loaded',
  );
  await expect(page.getByRole('button', { name: 'Reload workspace' })).toBeVisible();
  const { chart, balances, exports } = sections(page);
  for (const region of [chart, balances, exports]) await expect(region).toHaveCount(0);
});
