import { describe, it, expect } from 'vitest';
import {
  allocate,
  pence,
  profit,
  taxYear,
  taxYearFor,
  totals,
  csv,
  reportMonths,
} from '../src/lib/money';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { saleSchema, date } from '../src/lib/validation';
const purchase = {
  title: 'Vintage bundle',
  source: 'Supplier',
  purchased_on: '2026-04-05',
  purchase_pence: 10000,
  additional_pence: 101,
  count: 3,
  photo_path: null,
  receipt_path: null,
};
function stock() {
  return demoCommand(emptyDemo(), 'purchase', purchase);
}
function sale(item_id: string) {
  return {
    item_id,
    gross_pence: 2000,
    shipping_pence: 300,
    fees_pence: 100,
    packaging_pence: 75,
    other_pence: 0,
    channel: 'Vinted',
    sold_on: '2026-04-06',
    payout_on: '2026-05-01',
    reference: '',
    notes: '',
  };
}
describe('pence and allocation', () => {
  it('parses decimal text exactly', () => {
    expect(pence('0.29')).toBe(29);
    expect(pence('160.00')).toBe(16000);
    expect(pence('3.1')).toBe(310);
  });
  it('rejects negatives, exponent and fractional pennies', () => {
    for (const n of ['-1', '1e3', '1.001', 'NaN', '1,000', '1000001'])
      expect(() => pence(n)).toThrow();
  });
  it('allocates indivisible pennies deterministically', () => {
    expect(allocate(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(allocate(2, 3)).toEqual([1, 1, 0]);
    expect(allocate(16000, 10)).toEqual(Array(10).fill(1600));
  });
  it('preserves total cost across item counts', () => {
    for (let n = 1; n <= 500; n++) {
      const a = allocate(123457, n);
      expect(a.reduce((a, b) => a + b, 0)).toBe(123457);
      expect(Math.max(...a) - Math.min(...a)).toBeLessThanOrEqual(1);
    }
  });
  it('rejects invalid allocations', () => {
    expect(() => allocate(-1, 3)).toThrow();
    expect(() => allocate(10, 0)).toThrow();
  });
});
describe('stock and sales accounting', () => {
  it('includes acquisition costs once and permits negative profit', () => {
    let d = stock();
    expect(d.items.map((i) => i.cost_pence)).toEqual([3367, 3367, 3367]);
    expect(totals(d).invested).toBe(10101);
    d = demoCommand(d, 'sale', sale(d.items[0].id));
    expect(profit(d.lines[0])).toBe(-1842);
    expect(totals(d).stockCost).toBe(6734);
    expect(totals(d).cash).toBe(1900 - 10101 - 375);
  });
  it('separates sale profit from payout cash by date', () => {
    let d = stock();
    d = demoCommand(d, 'sale', sale(d.items[0].id));
    expect(totals(d, '2026-04-06', '2026-04-30').gross).toBe(2000);
    expect(totals(d, '2026-04-06', '2026-04-30').receipts).toBe(0);
    expect(totals(d, '2026-05-01', '2026-05-31').receipts).toBe(1900);
  });
  it('rejects duplicate sale and manual sold status', () => {
    let d = stock();
    const s = sale(d.items[0].id);
    expect(() => demoCommand(d, 'item', { ...d.items[0], status: 'sold' })).toThrow();
    d = demoCommand(d, 'sale', s);
    expect(() => demoCommand(d, 'sale', s)).toThrow(/already sold/);
  });
  it('validates lot reallocation sum and complete membership', () => {
    const d = stock(),
      allocations = d.items.map((i) => ({ id: i.id, cost_pence: i.cost_pence }));
    allocations[0].cost_pence++;
    expect(() => demoCommand(d, 'allocate', { lot_id: d.lots[0].id, allocations })).toThrow(
      /equal/,
    );
    allocations[0].cost_pence--;
    const next = demoCommand(d, 'allocate', { lot_id: d.lots[0].id, allocations });
    expect(totals(next).stockCost).toBe(10101);
  });
  it('preserves original sale then reverses revenue and cost basis on return date', () => {
    let d = stock();
    d = demoCommand(d, 'sale', sale(d.items[0].id));
    d = demoCommand(d, 'reverse', { sale_id: d.sales[0].id, date: '2026-05-04', kind: 'refunded' });
    expect(totals(d, '2026-04-06', '2026-04-30').profit).toBe(-1842);
    expect(totals(d, '2026-05-01', '2026-05-31').profit).toBe(1367);
    expect(totals(d).profit).toBe(-475);
    expect(totals(d).unpaidProfit).toBe(0);
    expect(totals(d).stockCost).toBe(10101);
    expect(totals(d).refunds).toBe(2000);
    expect(d.items[0].status).toBe('returned');
    expect(d.sales).toHaveLength(1);
  });
  it('retains return history when reselling and freezes lot allocations', () => {
    let d = stock();
    d = demoCommand(d, 'sale', sale(d.items[0].id));
    d = demoCommand(d, 'reverse', { sale_id: d.sales[0].id, date: '2026-05-04', kind: 'refunded' });
    expect(() => demoCommand(d, 'sale', sale(d.items[0].id))).toThrow(/previous return/);
    d = demoCommand(d, 'sale', { ...sale(d.items[0].id), sold_on: '2026-05-05', payout_on: null });
    expect(d.sales).toHaveLength(2);
    expect(totals(d)).toMatchObject({ unpaid: 1900, unpaidProfit: -1842, profit: -2317 });
    expect(() =>
      demoCommand(d, 'allocate', {
        lot_id: d.lots[0].id,
        allocations: d.items.map((i) => ({ id: i.id, cost_pence: i.cost_pence })),
      }),
    ).toThrow(/locked/);
  });
  it('prevents payouts before sale dates and invalid calendar dates', () => {
    expect(
      saleSchema.safeParse({ ...sale(crypto.randomUUID()), payout_on: '2026-04-01' }).success,
    ).toBe(false);
    expect(date.safeParse('2026-02-30').success).toBe(false);
  });
});
describe('UK tax-year boundaries and safe exports', () => {
  it('uses 6 April through 5 April inclusively', () => {
    expect(taxYear(2026)).toEqual({ start: '2026-04-06', end: '2027-04-05' });
    expect(taxYearFor('2026-04-05')).toBe(2025);
    expect(taxYearFor('2026-04-06')).toBe(2026);
  });
  it('includes both calendar years of a UK tax year and leap February', () => {
    const months = reportMonths('2026-04-06', '2027-04-05');
    expect(months).toHaveLength(13);
    expect(months[0].start).toBe('2026-04-06');
    expect(months[12].end).toBe('2027-04-05');
    expect(reportMonths('2024-02-01', '2024-03-01')[0].end).toBe('2024-02-29');
  });
  it('preserves negative monetary cells as numeric CSV values', () => {
    expect(csv(['loss'], [['-18.42']])).toContain('"-18.42"');
    expect(csv(['title'], [['-SUM(A1)']])).toContain('"\'-SUM(A1)"');
  });
  it('escapes formulas, commas, quotes and line breaks', () => {
    expect(csv(['title'], [['=SUM(A1)'], ['a,"b"\nline']])).toContain('"\'=SUM(A1)"');
    expect(csv(['title'], [['a,"b"\nline']])).toContain('"a,""b""\nline"');
  });
});
