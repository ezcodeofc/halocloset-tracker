import { describe, expect, it } from 'vitest';
import { exampleSnapshot } from '../src/app/design-preview/fixtures';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { reportMonths, taxYear } from '../src/lib/money';
import { reportCSV } from '../src/lib/report-csv';
import {
  periodReport,
  reportDays,
  reportTaxYears,
  resolveReportRange,
  validReportRange,
  type ReportRange,
} from '../src/lib/reporting';
import { addedDay } from '../src/lib/stock-dates';
import { refundedSale } from './fixtures/report-transactions';

const fixtures = { start: '2026-06-01', end: '2026-12-03' };

function assertMonthlyTotals(report: ReturnType<typeof periodReport>) {
  for (const key of [
    'gross',
    'revenueReversed',
    'salesAfterReversals',
    'costOfSales',
    'sellingCosts',
    'platformFees',
    'otherSellingCosts',
    'profit',
    'expenses',
    'profitAfterExpenses',
    'purchaseSpending',
    'invested',
    'receipts',
    'refunds',
    'recovered',
    'cash',
  ] as const) {
    expect(
      report.months.reduce((sum, month) => sum + month.figures[key], 0),
      key,
    ).toBe(report.figures[key]);
  }
}

describe('reporting periods', () => {
  it('uses inclusive local business dates around midnight, DST, and the calendar year boundary', () => {
    const today = addedDay('2026-05-01T23:10:00Z');
    expect(today).toBe('2026-05-02');
    expect(addedDay('2026-03-31T23:00:00Z')).toBe('2026-04-01');
    const range = (period: Parameters<typeof resolveReportRange>[0], day = today) =>
      resolveReportRange(period, day, ['2022-02-02', '2027-04-05'], fixtures);
    expect(range('month')).toEqual({ start: '2026-05-01', end: '2026-05-02' });
    expect(range('last-month', '2024-03-01')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
    expect(range('last-month', '2026-01-01')).toEqual({ start: '2025-12-01', end: '2025-12-31' });
    expect(range('last-3', '2026-01-02')).toEqual({ start: '2025-11-01', end: '2026-01-02' });
    expect(range('last-6', '2026-01-02')).toEqual({ start: '2025-08-01', end: '2026-01-02' });
    expect(range('last-12')).toEqual({ start: '2025-06-01', end: '2026-05-02' });
    expect(range('year')).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(range('tax:2026')).toEqual({ start: '2026-04-06', end: '2027-04-05' });
    expect(range('all')).toEqual({ start: '2022-02-02', end: '2027-04-05' });
    expect(range('custom')).toEqual(fixtures);
    expect(reportTaxYears(today, ['2018-04-05', '2027-04-06'], 'tax:2017')).toEqual([
      2027, 2026, 2025, 2024, 2023, 2022, 2021, 2017,
    ]);
  });

  it('rejects missing, impossible and reversed dates and preserves all months of long ranges', () => {
    for (const range of [
      { start: '', end: '2026-01-01' },
      { start: '2025-02-29', end: '2026-01-01' },
      { start: '2025-13-10', end: '2026-01-01' },
      { start: '2026-01-02', end: '2026-01-01' },
      { start: '0000-01-01', end: '2026-01-01' },
    ]) {
      expect(validReportRange(range)).toBe(false);
      expect(reportMonths(range.start, range.end)).toEqual([]);
    }
    expect(reportMonths('1900-01-01', '2026-12-03')).toHaveLength(1524);
    expect(
      reportMonths('0099-01-31', '0099-02-28').map(({ start, end, partial }) => [
        start,
        end,
        partial,
      ]),
    ).toEqual([
      ['0099-01-31', '0099-01-31', true],
      ['0099-02-01', '0099-02-28', false],
    ]);
    expect(reportMonths('9999-12-20', '9999-12-31')[0].end).toBe('9999-12-31');
  });

  it('uses a single day for an empty all-time report and retains zero months', () => {
    const data = emptyDemo();
    const today = '2026-12-03';
    expect(resolveReportRange('all', today, reportDays(data), fixtures)).toEqual({
      start: today,
      end: today,
    });
    const result = periodReport(data, fixtures);
    expect(result.hasActivity).toBe(false);
    expect(result.months).toHaveLength(7);
    expect(result.months.map((month) => month.figures.profitAfterExpenses)).toEqual(
      Array(7).fill(0),
    );
    expect(result.months.at(-1)?.partial).toBe(true);
    assertMonthlyTotals(result);
  });
});

describe('Reports reconciliation', () => {
  it('retains every approved baseline figure and keeps current balances independent of dates', () => {
    const data = exampleSnapshot('awaiting');
    const report = periodReport(data, fixtures);
    expect(report.figures).toMatchObject({
      gross: 178000,
      revenueReversed: 18000,
      salesAfterReversals: 160000,
      costOfSales: 57500,
      platformFees: 8000,
      otherSellingCosts: 6000,
      profit: 88500,
      expenses: 3500,
      profitAfterExpenses: 85000,
      purchaseSpending: 82500,
      invested: 92000,
      recovered: 66500,
      unpaid: 85500,
      stockCost: 25000,
      cash: -25500,
    });
    const empty = periodReport(data, { start: '2025-06-01', end: '2025-06-30' });
    expect(empty.figures).toMatchObject({ unpaid: 85500, stockCost: 25000, profit: 0, cash: 0 });
    assertMonthlyTotals(report);
  });

  it('changes only cash and payout amounts when the £855 outstanding payout is recorded', () => {
    const report = periodReport(exampleSnapshot('received'), fixtures);
    expect(report.figures).toMatchObject({
      salesAfterReversals: 160000,
      profit: 88500,
      profitAfterExpenses: 85000,
      recovered: 152000,
      unpaid: 0,
      cash: 60000,
      invested: 92000,
      purchaseSpending: 82500,
    });
    assertMonthlyTotals(report);
  });

  it('reconciles an additional £20 expense against the original fixture', () => {
    const base = exampleSnapshot('awaiting');
    base.workspace.id = emptyDemo().workspace.id;
    const data = demoCommand(base, 'expense', {
      title: 'Synthetic supplies',
      spent_on: '2026-12-01',
      amount_pence: 2000,
      notes: '',
    });
    const report = periodReport(data, fixtures);
    expect(report.figures).toMatchObject({
      salesAfterReversals: 160000,
      profit: 88500,
      expenses: 5500,
      profitAfterExpenses: 83000,
      purchaseSpending: 82500,
      invested: 94000,
      recovered: 66500,
      cash: -27500,
    });
    assertMonthlyTotals(report);
  });

  it('dates purchase, sale, payout and refund in four separate months and restores stock', () => {
    const data = refundedSale('2026-10-03', '2026-11-02', '2026-12-01', '2027-01-02');
    const report = periodReport(data, { start: '2026-10-01', end: '2027-01-02' });
    expect(report.months.map((month) => month.figures)).toMatchObject([
      { purchaseSpending: 2000, cash: -2000 },
      { salesAfterReversals: 5000, profit: 2500, invested: 0, recovered: 0, cash: 0 },
      { salesAfterReversals: 0, profit: 0, recovered: 4500, cash: 4500 },
      { salesAfterReversals: -5000, profit: -3000, recovered: -5000, cash: -5000 },
    ]);
    expect(report.figures).toMatchObject({
      profitAfterExpenses: -500,
      cash: -2500,
      stockCost: 2000,
    });
    expect(data.items[0]).toMatchObject({ status: 'returned', cost_pence: 2000 });
    assertMonthlyTotals(report);
    const payoutExport = reportCSV(data, 'sales', { start: '2026-12-01', end: '2026-12-01' });
    const refundExport = reportCSV(data, 'sales', { start: '2027-01-02', end: '2027-01-02' });
    expect(refundExport).toEqual(payoutExport);
    expect(refundExport).toContain('"50.00","20.00"');
    expect(refundExport).toContain('"45.00","50.00"');
    expect(
      reportCSV(data, 'sales', { start: '2026-10-03', end: '2026-10-03' }).split('\r\n'),
    ).toHaveLength(1);
  });

  it('splits adjacent 5 and 6 April events cleanly across tax years and partial months', () => {
    const data = refundedSale('2026-04-05', '2026-04-06', '2027-04-05', '2027-04-06');
    const first = periodReport(data, taxYear(2025));
    const second = periodReport(data, taxYear(2026));
    const third = periodReport(data, taxYear(2027));
    expect(first.months.at(-1)?.figures.purchaseSpending).toBe(2000);
    expect(first.figures).toMatchObject({ purchaseSpending: 2000, cash: -2000, gross: 0 });
    expect(second.months[0]).toMatchObject({
      start: '2026-04-06',
      partial: true,
      figures: { profit: 2500 },
    });
    expect(second.months.at(-1)).toMatchObject({
      end: '2027-04-05',
      partial: true,
      figures: { recovered: 4500 },
    });
    expect(second.figures).toMatchObject({ salesAfterReversals: 5000, profit: 2500, cash: 4500 });
    expect(third.months[0].figures).toMatchObject({
      salesAfterReversals: -5000,
      profit: -3000,
      recovered: -5000,
      cash: -5000,
    });
    const combined = periodReport(data, { start: '2026-04-05', end: '2027-04-06' });
    expect(combined.figures).toMatchObject({
      profitAfterExpenses: -500,
      cash: -2500,
      stockCost: 2000,
    });
    for (const report of [first, second, third, combined]) assertMonthlyTotals(report);
  });
});
