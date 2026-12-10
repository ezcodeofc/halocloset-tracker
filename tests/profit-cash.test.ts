import { describe, expect, it } from 'vitest';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { totals } from '../src/lib/money';
function example() {
  let data = demoCommand(emptyDemo(), 'purchase', {
    title: '£110 bundle',
    purchased_on: '2026-04-01',
    source: '',
    purchase_pence: 11000,
    additional_pence: 0,
    count: 11,
    photo_path: null,
    receipt_path: null,
  });
  for (const item of data.items.slice(0, 2))
    data = demoCommand(data, 'sale', {
      item_id: item.id,
      gross_pence: 4000,
      shipping_pence: 0,
      fees_pence: 0,
      packaging_pence: 0,
      other_pence: 0,
      channel: 'Vinted',
      sold_on: '2026-04-06',
      payout_on: null,
      reference: '',
      notes: '',
    });
  return data;
}
describe('reseller dashboard: profit and cash position remain distinct', () => {
  it('shows £60 item profit and £90 remaining stock even before the £80 payout', () => {
    const result = totals(example());
    expect(result.purchaseSpending).toBe(11000);
    expect(result.gross).toBe(8000);
    expect(result.profit).toBe(6000);
    expect(result.stockCost).toBe(9000);
    expect(result.receipts).toBe(0);
    expect(result.cash).toBe(-11000);
    expect(result.unpaid).toBe(8000);
    expect(result.unpaidProfit).toBe(6000);
  });
  it('shows -£30 cash after actual payouts, without changing £60 item profit', () => {
    let data = example();
    for (const sale of data.sales)
      data = demoCommand(data, 'payout', { sale_id: sale.id, date: '2026-05-01' });
    const result = totals(data);
    expect(result.cash).toBe(-3000);
    expect(result.profit).toBe(6000);
    expect(result.unpaid).toBe(0);
    expect(result.unpaidProfit).toBe(0);
    expect(result.stockCost).toBe(9000);
    expect(totals(data, '2026-04-01', '2026-04-30').receipts).toBe(0);
    expect(totals(data, '2026-05-01', '2026-05-31').receipts).toBe(8000);
  });
  it('counts each unpaid line with its exact bundle cost and deducts direct costs once', () => {
    let data = demoCommand(emptyDemo(), 'purchase', {
      title: 'Synthetic bundle',
      purchased_on: '2026-04-01',
      source: 'Synthetic supplier',
      purchase_pence: 5999,
      additional_pence: 0,
      count: 3,
      photo_path: null,
      receipt_path: null,
    });
    const firstLine = {
      gross_pence: 5500,
      shipping_pence: 200,
      fees_pence: 500,
      packaging_pence: 50,
      other_pence: 250,
      channel: 'Vinted',
      sold_on: '2026-04-06',
      payout_on: null,
      reference: '',
      notes: '',
    };
    data = demoCommand(data, 'sale', { ...firstLine, item_id: data.items[0].id });
    data = demoCommand(data, 'sale', {
      ...firstLine,
      item_id: data.items[2].id,
      packaging_pence: 51,
    });
    // Model an existing multi-line sale from the two individually allocated lines.
    data.lines[1].sale_id = data.sales[0].id;
    data.sales.pop();
    expect(data.lines.map((line) => line.cost_pence)).toEqual([2000, 1999]);
    expect(totals(data)).toMatchObject({ unpaid: 10000, unpaidProfit: 5000, profit: 5000 });

    data = demoCommand(data, 'expense', {
      title: 'Studio supplies',
      spent_on: '2026-04-07',
      amount_pence: 500,
      notes: '',
    });
    expect(totals(data)).toMatchObject({ unpaidProfit: 5000, profit: 5000, expenses: 500 });
    expect(totals(data, '2026-05-01', '2026-05-31')).toMatchObject({
      unpaid: 10000,
      unpaidProfit: 5000,
      profit: 0,
    });
  });
  it('deducts general paid expenses from cash while keeping them separate from item profit', () => {
    let data = example();
    for (const sale of data.sales)
      data = demoCommand(data, 'payout', { sale_id: sale.id, date: '2026-05-01' });
    data = demoCommand(data, 'expense', {
      title: 'Studio supplies',
      spent_on: '2026-05-02',
      amount_pence: 500,
      notes: '',
    });
    expect(totals(data).cash).toBe(-3500);
    expect(totals(data).profit).toBe(6000);
    expect(totals(data).expenses).toBe(500);
  });
});
