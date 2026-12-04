import { describe, expect, it } from 'vitest';
import { exampleSnapshot } from '../src/app/design-preview/fixtures';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { totals } from '../src/lib/money';
import { financialFigures } from '../src/lib/overview';
import { assessmentYears, selfAssessment, selfAssessmentCSV } from '../src/lib/self-assessment';
import { purchase, recordSale } from './fixtures/insights';
import { refundedSale } from './fixtures/report-transactions';

const december = new Date('2026-12-04T17:00:00Z');
const april = new Date('2027-04-12T12:00:00Z');

describe('Self Assessment preparation', () => {
  it('reconciles the approved operational fixture independently of the annual profit calculation', () => {
    const data = exampleSnapshot('awaiting');
    expect(financialFigures(totals(data))).toMatchObject({
      gross: 178_000,
      revenueReversed: 18_000,
      salesAfterReversals: 160_000,
      costOfSales: 57_500,
      platformFees: 8000,
      otherSellingCosts: 6000,
      profit: 88_500,
      expenses: 3500,
      profitAfterExpenses: 85_000,
      purchaseSpending: 82_500,
      invested: 92_000,
      recovered: 66_500,
      unpaid: 85_500,
      stockCost: 25_000,
      cash: -25_500,
    });
    const report = selfAssessment(data, 2026, december)!;
    expect(report.figures).toMatchObject({
      sales: 178_000,
      reversals: 18_000,
      netSales: 160_000,
      purchases: 82_500,
      acquisition: 0,
      fees: 8000,
      postage: 4600,
      packaging: 1400,
      other: 0,
      expenses: 3500,
      totalCosts: 100_000,
      profit: 60_000,
      afterAllowance: 60_000,
      payouts: 76_500,
      cashRefunds: 10_000,
      received: 66_500,
      awaiting: 85_500,
    });
    expect(report.warnings).toEqual([
      'This period includes sales still awaiting payout. Confirm when you received the income.',
    ]);
    data.sales.find((sale) => sale.id === 'knitwear')!.payout_on = '2026-12-04';
    expect(selfAssessment(data, 2026, december)!.figures).toMatchObject({
      profit: 60_000,
      awaiting: 0,
      received: 152_000,
    });
    data.expenses.push({
      ...data.expenses[0],
      id: 'supplies-2',
      title: 'Synthetic expense',
      spent_on: '2026-12-04',
      amount_pence: 2000,
    });
    expect(selfAssessment(data, 2026, december)!.figures.profit).toBe(58_000);
  });

  it('uses London midnight at the tax boundary and clips year-to-date records to today', () => {
    let data = purchase(emptyDemo(), 'Previous year', '2027-04-05', 501);
    data = purchase(data, 'Current year', '2027-04-06', 502);
    data = purchase(data, 'Future', '2027-04-07', 503);
    data = recordSale(data, data.items[2], 'Vinted', '2027-04-07', 2500);
    data = demoCommand(data, 'expense', {
      title: 'Future supplies',
      spent_on: '2027-04-07',
      amount_pence: 2000,
      notes: '',
    });
    const londonMidnight = new Date('2027-04-05T23:00:00Z');
    const previous = selfAssessment(data, 2026, londonMidnight)!;
    const current = selfAssessment(data, 2027, londonMidnight)!;
    expect(previous).toMatchObject({
      yearToDate: false,
      end: '2027-04-05',
      figures: { profit: -501 },
    });
    expect(current).toMatchObject({
      yearToDate: true,
      tax: { start: '2027-04-06', end: '2028-04-05' },
      end: '2027-04-06',
      figures: { profit: -502, sales: 0, expenses: 0, awaiting: 0 },
    });
    expect(selfAssessment(data, 2026, new Date('2027-04-05T22:59:59Z'))!.yearToDate).toBe(true);
    expect(assessmentYears(data, '2027-04-06')).toEqual([2027, 2026]);
    const empty = selfAssessment(data, 2025, londonMidnight)!;
    expect(empty).toMatchObject({
      hasActivity: false,
      figures: { profit: 0, afterAllowance: null },
    });
    expect(() => selfAssessment(data, 2028, londonMidnight)).toThrow(RangeError);
  });

  it('uses reversal dates and payout dates separately when they cross tax years', () => {
    const data = refundedSale('2027-04-04', '2027-04-05', '2027-04-06', '2027-04-07');
    const beforePayout = selfAssessment(data, 2026, new Date('2027-04-05T12:00:00Z'))!;
    const old = selfAssessment(data, 2026, april)!;
    const next = selfAssessment(data, 2027, april)!;
    expect(beforePayout.figures).toMatchObject({ profit: 2500, received: 0, awaiting: 4500 });
    expect(old.figures).toMatchObject({
      profit: 2500,
      received: 0,
      awaiting: 0,
      afterAllowance: null,
    });
    expect(next.figures).toMatchObject({
      sales: 0,
      reversals: 5000,
      totalCosts: 0,
      profit: -5000,
      payouts: 4500,
      cashRefunds: 5000,
      received: -500,
      afterAllowance: null,
    });
    expect(old.warnings.join(' ')).toMatch(
      /reversals fall in different tax years.*payouts fall in different tax years/,
    );
    expect(next.warnings).toEqual(old.warnings);
  });

  it('books bundle spending once, keeps archived stock and skips voided purchases', () => {
    let data = purchase(emptyDemo(), 'Three items', '2026-10-01', 1001, 3);
    const [first, second, third] = data.items;
    expect(data.items.map((item) => item.cost_pence)).toEqual([334, 334, 333]);
    third.status = 'archived';
    data = recordSale(data, first, 'Vinted', '2026-11-01', 1601, 111, 124);
    data = recordSale(data, second, 'Vinted', '2026-11-01', 1602, 112, 125);
    const secondSale = data.sales.pop()!;
    const bundleSale = data.sales[0];
    data.lines.find((line) => line.sale_id === secondSale.id)!.sale_id = bundleSale.id;
    data.lots[0].additional_pence = 2;
    data.lines[0].packaging_pence = 3;
    data.lines[1].other_pence = 4;
    data = purchase(data, 'Unsold', '2026-10-01', 500);
    data = purchase(data, 'Mistaken', '2026-10-01', 25_000);
    data.lots.at(-1)!.voided_at = '2026-11-02T08:00:00Z';
    const { figures } = selfAssessment(data, 2026, december)!;
    expect(figures).toMatchObject({
      purchases: 1501,
      acquisition: 2,
      sales: 3203,
      fees: 223,
      postage: 249,
      packaging: 3,
      other: 4,
      totalCosts: 1982,
      profit: 1221,
      afterAllowance: 0,
    });
  });

  it('flags missing and malformed dates without assigning them to a neighbouring day or month', () => {
    const data = exampleSnapshot('awaiting');
    data.lots[0].purchased_on = '2026-11-31';
    data.expenses[0].spent_on = '';
    data.sales[0].sold_on = '2026-11-09T12:00:00Z';
    data.sales[1].channel = '';
    data.sales[2].payout_on = null;
    data.sales[3].reversed_on = null;
    const report = selfAssessment(data, 2026, december)!;
    expect(report).toMatchObject({
      incomplete: true,
      paymentsIncomplete: true,
      balanceIncomplete: true,
      figures: {
        purchases: 72_500,
        expenses: 0,
        sales: 108_000,
        payouts: 67_500,
        reversals: 10_000,
        awaiting: 85_500,
        afterAllowance: null,
      },
    });
    expect(report.warnings).toHaveLength(7);
    expect(selfAssessmentCSV(report)).toContain('"Status","Incomplete estimate"');
    expect(selfAssessmentCSV(report)).toContain(
      '"Record quality","1 purchase date is missing or invalid.',
    );
  });

  it('retains a loss and counts sales with a missing platform', () => {
    let data = purchase(emptyDemo(), 'Loss fixture', '2026-11-01', 2000);
    data = recordSale(data, data.items[0], 'Vinted', '2026-11-02', 1201);
    data.sales[0].channel = '';
    expect(selfAssessment(data, 2026, december)).toMatchObject({
      incomplete: false,
      figures: { profit: -799, afterAllowance: 0 },
      warnings: expect.arrayContaining([expect.stringContaining('missing a marketplace')]),
    });
  });

  it('ignores other workspaces and blocks calculation when linked records are incomplete', () => {
    const data = exampleSnapshot('awaiting');
    data.expenses.push({ ...data.expenses[0], workspace_id: 'unrelated', amount_pence: 50_000 });
    data.lots.push({ ...data.lots[0], workspace_id: 'unrelated', purchase_pence: 50_000 });
    expect(selfAssessment(data, 2026, december)!.figures.profit).toBe(60_000);
    expect(selfAssessment({ ...data, lines: data.lines.slice(1) }, 2026, december)).toBeNull();
    expect(selfAssessment({ ...data, lots: data.lots.slice(1) }, 2026, december)).toBeNull();
  });

  it('writes a single exact GBP summary with reporting dates and caveats', () => {
    const data = purchase(emptyDemo(), '=synthetic stock', '2026-11-02', 1001);
    const content = selfAssessmentCSV(selfAssessment(data, 2026, december)!);
    expect(content.startsWith('\uFEFF"Description","Value"\r\n')).toBe(true);
    expect(content).toContain('"Tax year starts","2026-04-06"');
    expect(content).toContain('"Tax year ends","2027-04-05"');
    expect(content).toContain('"Reporting period ends","2026-12-04"');
    expect(content).toContain('"Generated on (Europe/London)","2026-12-04"');
    expect(content).toContain('"Provisional cash basis profit before tax","-10.01"');
    expect(content).toContain(
      '"Trading allowance comparison","A comparison needs positive recorded trading income."',
    );
    expect(content).not.toContain('=synthetic stock');
    const approved = selfAssessmentCSV(
      selfAssessment(exampleSnapshot('awaiting'), 2026, december)!,
    );
    expect(approved).toContain('"Recorded income after trading allowance","600.00"');
  });
});
