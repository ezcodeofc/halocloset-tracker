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
  });
  it('shows -£30 cash after actual payouts, without changing £60 item profit', () => {
    let data = example();
    for (const sale of data.sales)
      data = demoCommand(data, 'payout', { sale_id: sale.id, date: '2026-05-01' });
    const result = totals(data);
    expect(result.cash).toBe(-3000);
    expect(result.profit).toBe(6000);
    expect(result.stockCost).toBe(9000);
    expect(totals(data, '2026-04-01', '2026-04-30').receipts).toBe(0);
    expect(totals(data, '2026-05-01', '2026-05-31').receipts).toBe(8000);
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
