import { describe, expect, it } from 'vitest';
import { exampleSnapshot } from '../src/app/design-preview/fixtures';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { taxYear, totals } from '../src/lib/money';
import { financialFigures } from '../src/lib/overview';
import { reportCSV } from '../src/lib/report-csv';
import { periodReport, validReportRange, type ReportRange } from '../src/lib/reporting';
import { stockAge } from '../src/lib/stock-age';
import { addedDay } from '../src/lib/stock-dates';
import type { Snapshot } from '../src/lib/types';
import { insightSales, insightStock, purchase, recordSale } from './fixtures/insights';

const full = { start: '2026-04-05', end: '2027-04-07' };

function assertPlatforms(data: Snapshot, range: ReportRange) {
  const { platforms } = periodReport(data, range);
  const canonical = financialFigures(totals(data, range.start, range.end));
  for (const key of [
    'gross',
    'revenueReversed',
    'salesAfterReversals',
    'costOfSales',
    'sellingCosts',
    'profit',
  ] as const) {
    expect(
      platforms.reduce((sum, platform) => sum + platform.figures[key], 0),
      key,
    ).toBe(canonical[key]);
  }
  return new Map(platforms.map(({ channel, figures }) => [channel, figures]));
}

describe('platform figures', () => {
  it('uses original allocation and direct costs for a bundle and dates each reversal to its original channel', () => {
    const data = insightSales();
    const bundle = data.lines.filter((line) => line.sale_id === data.sales[1].id);
    expect(bundle.map((line) => line.cost_pence)).toEqual([501, 500]);
    expect(assertPlatforms(data, full).get('Whatnot')).toMatchObject({
      gross: 2500,
      revenueReversed: 2500,
      costOfSales: 0,
      sellingCosts: 265,
      profit: -265,
    });
    expect(assertPlatforms(data, taxYear(2026)).get('Whatnot')).toMatchObject({
      salesAfterReversals: 2500,
      costOfSales: 1001,
      profit: 1234,
    });
    expect(assertPlatforms(data, taxYear(2027)).get('Whatnot')).toMatchObject({
      salesAfterReversals: -2500,
      costOfSales: -1001,
      sellingCosts: 0,
      profit: -1499,
    });
    const refund = assertPlatforms(data, { start: '2027-01-01', end: '2027-01-31' });
    expect([...refund.keys()]).toEqual(['Vinted']);
    expect(refund.get('Vinted')).toMatchObject({ salesAfterReversals: -5000, profit: -3000 });
    expect(assertPlatforms(data, { start: '2026-12-01', end: '2026-12-31' }).size).toBe(0);
  });

  it('uses corrected sale prices, records resale on its own channel and leaves platform profit independent of general expenses', () => {
    let data = insightSales();
    const returned = data.items[0];
    expect(returned.status).toBe('returned');
    data = recordSale(data, returned, 'Depop', '2027-01-03', 4000, 200, 100);
    data = demoCommand(data, 'sale_price', {
      sale_id: data.sales.at(-1)!.id,
      expected_gross_pence: 4000,
      gross_pence: 4201,
    });
    data.items[0].cost_pence = 9999; // Simulate changed inventory data; historical sale lines win.
    const before = assertPlatforms(data, full);
    expect(before.get('Vinted')).toMatchObject({ salesAfterReversals: 0, profit: -500 });
    expect(before.get('Depop')).toMatchObject({
      salesAfterReversals: 4201,
      costOfSales: 2000,
      profit: 1901,
    });
    const withExpense = demoCommand(data, 'expense', {
      title: 'Synthetic supplies',
      spent_on: '2027-01-03',
      amount_pence: 2000,
      notes: '',
    });
    expect(assertPlatforms(withExpense, full)).toEqual(before);
    expect(periodReport(withExpense, full).figures.profitAfterExpenses).toBe(
      periodReport(data, full).figures.profitAfterExpenses - 2000,
    );
  });

  it('keeps all recorded channels distinct and groups blank historical values explicitly', () => {
    let data = emptyDemo();
    const channels = [
      'Whatnot',
      'Vinted',
      'Depop',
      'eBay',
      'HaloCloset Website',
      'In Person',
      'Other',
      'Other (legacy)',
      'other (legacy)',
      ' Legacy market ',
      '',
      '   ',
    ];
    for (const channel of channels) {
      data = purchase(data, 'Synthetic item', '2026-06-01', 200);
      data = recordSale(data, data.items.at(-1)!, 'Other', '2026-06-20', 350);
      data.sales.at(-1)!.channel = channel;
    }
    const platforms = assertPlatforms(data, full);
    expect(new Set(platforms.keys())).toEqual(new Set([...channels.slice(0, -2), null]));
    expect(platforms.get(null)).toMatchObject({ salesAfterReversals: 700, profit: 300 });
    expect(platforms.get('Other')).toMatchObject({ salesAfterReversals: 350, profit: 150 });
  });
});

describe('current stock age', () => {
  it('counts all and only eligible items including reserved and returned, with exact bundle costs and boundary days', () => {
    const data = insightStock(emptyDemo());
    const age = stockAge(data, '2027-01-03');
    expect(age.count).toBe(10);
    expect(age.groups.map(({ items, cost }) => [items.length, cost])).toEqual([
      [2, 1001],
      [2, 1000],
      [2, 1500],
      [1, 900],
      [3, 1050],
    ]);
    expect(age.groups[0].items.map((item) => item.cost_pence)).toEqual([501, 500]);
    expect(age.groups[0].items.map((item) => item.status)).toContain('reserved');
    expect(age.groups[2].items.map((item) => item.status)).toContain('returned');
    const items = age.groups.flatMap((group) => group.items);
    expect(new Set(items.map((item) => item.id)).size).toBe(age.count);
    expect(items.some((item) => item.title.includes('excluded'))).toBe(false);
    expect(age.groups.reduce((sum, group) => sum + group.cost, 0)).toBe(totals(data).stockCost);
    expect(totals(data).available).toBe(age.count - 1);
  });

  it('measures the original date of a returned item and uses London calendar days over DST', () => {
    const data = insightSales();
    const age = stockAge(data, '2027-04-07');
    expect(age.groups[3].items).toContain(data.items[0]);
    expect(age.groups[3].cost).toBe(3001);
    const next = purchase(emptyDemo(), 'Synthetic coat', '2026-04-01', 1000);
    expect(stockAge(next, addedDay('2026-04-30T22:59:59Z')).groups[0].cost).toBe(1000);
    expect(stockAge(next, addedDay('2026-04-30T23:00:00Z')).groups[1].cost).toBe(1000);
    expect(stockAge(emptyDemo(), '2027-01-03').count).toBe(0);
  });
});

const fields = [
  ['sales_before_refunds_gbp', 'gross'],
  ['refunds_and_cancellations_gbp', 'revenueReversed'],
  ['total_sales_gbp', 'salesAfterReversals'],
  ['cost_of_items_sold_gbp', 'costOfSales'],
  ['marketplace_fees_gbp', 'platformFees'],
  ['other_selling_costs_gbp', 'otherSellingCosts'],
  ['profit_on_sold_items_gbp', 'profit'],
  ['general_business_expenses_gbp', 'expenses'],
  ['overall_profit_gbp', 'profitAfterExpenses'],
  ['money_spent_on_stock_gbp', 'purchaseSpending'],
  ['money_spent_in_total_gbp', 'invested'],
  ['money_received_gbp', 'recovered'],
  ['net_cash_movement_gbp', 'cash'],
] as const;

function assertCSV(data: Snapshot, range: ReportRange) {
  const csv = reportCSV(data, 'monthly-summary', range);
  expect(csv[0]).toBe('\uFEFF');
  const [headers, ...rows] = csv
    .slice(1)
    .split('\r\n')
    .map((line) => {
      expect(line).toMatch(/^"[^"]*"(,"[^"]*")*$/);
      return line.slice(1, -1).split('","');
    });
  expect(headers).toEqual([
    'month',
    'period_start',
    'period_end',
    ...fields.map(([label]) => label),
  ]);
  expect(rows[0][1]).toBe(range.start);
  expect(rows.at(-1)?.[2]).toBe(range.end);
  const canonical = financialFigures(totals(data, range.start, range.end));
  for (const [index, [column, key]] of fields.entries()) {
    const sum = rows.reduce((sum, row) => {
      expect(row[index + 3]).toMatch(/^-?\d+\.\d{2}$/);
      return sum + Number(row[index + 3].replace('.', ''));
    }, 0);
    expect(sum, column).toBe(canonical[key]);
  }
  return rows;
}

describe('monthly financial summary CSV', () => {
  it('reconciles every amount for the approved scenarios, payouts, reversals and a corrupt purchase day', () => {
    for (const scenario of ['awaiting', 'received', 'empty'] as const)
      assertCSV(exampleSnapshot(scenario), full);
    const data = insightStock(insightSales());
    const rows = assertCSV(data, taxYear(2026));
    expect(rows).toHaveLength(13);
    expect(rows[0].slice(0, 3)).toEqual(['2026-04', '2026-04-06', '2026-04-30']);
    expect(rows[1].slice(3)).toEqual(Array(13).fill('0.00'));
    expect(rows.at(-1)?.slice(0, 3)).toEqual(['2027-04', '2027-04-01', '2027-04-05']);
    const december = rows.find(([month]) => month === '2026-12')!;
    const january = rows.find(([month]) => month === '2027-01')!;
    expect(december[14]).toBe('45.00');
    expect(january.slice(3, 10)).toEqual([
      '0.00',
      '50.00',
      '-50.00',
      '-20.00',
      '0.00',
      '0.00',
      '-30.00',
    ]);
    const cancellation = assertCSV(data, { start: '2027-04-06', end: '2027-04-06' });
    expect(cancellation[0].slice(3, 10)).toEqual([
      '0.00',
      '25.00',
      '-25.00',
      '-10.01',
      '0.00',
      '0.00',
      '-14.99',
    ]);
  });

  it('keeps chronological zero rows for empty and long periods, with an explicit upper bound', () => {
    const empty = assertCSV(emptyDemo(), { start: '2027-01-30', end: '2027-03-03' });
    expect(empty.map((row) => row.slice(0, 3))).toEqual([
      ['2027-01', '2027-01-30', '2027-01-31'],
      ['2027-02', '2027-02-01', '2027-02-28'],
      ['2027-03', '2027-03-01', '2027-03-03'],
    ]);
    const long = { start: '1828-01-01', end: '2027-12-31' };
    expect(assertCSV(insightSales(), long)).toHaveLength(2400);
    const tooLong = { start: '0001-01-01', end: '9999-12-31' };
    expect(validReportRange(tooLong)).toBe(false);
    expect(() => reportCSV(emptyDemo(), 'monthly-summary', tooLong)).toThrow('2,400');
  });
});
