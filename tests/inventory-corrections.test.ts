import { describe, expect, it } from 'vitest';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { activeInventory } from '../src/lib/inventory';
import { allocate, pence, totals } from '../src/lib/money';
import { commandSchema } from '../src/lib/validation';

function stock(count = 1) {
  return demoCommand(emptyDemo(), 'purchase', {
    title: 'Test stock',
    purchased_on: '2026-10-01',
    source: '',
    purchase_pence: 1000,
    additional_pence: 125,
    count,
    photo_path: null,
    receipt_path: null,
  });
}

describe('inventory corrections and shared dashboard/report totals', () => {
  it('replaces a price once, including repeated corrections and date-range reports', () => {
    const original = stock();
    let d = demoCommand(original, 'purchase_price', {
      item_id: original.items[0].id,
      purchase_pence: 800,
    });
    d = demoCommand(d, 'purchase_price', { item_id: d.items[0].id, purchase_pence: 600 });
    expect(d.lots).toHaveLength(1);
    expect(d.items[0].cost_pence).toBe(725);
    expect(totals(d)).toMatchObject({
      purchaseSpending: 725,
      stockCost: 725,
      cash: -725,
      profit: 0,
    });
    expect(totals(d, '2026-10-01', '2026-10-31').purchaseSpending).toBe(725);
    expect(totals(d, '2026-09-01', '2026-09-30').purchaseSpending).toBe(0);
    expect(original.lots[0].purchase_pence).toBe(1000);
  });
  it.each([1, 3])('hides a mistaken %i-item purchase but keeps the evidence', (count) => {
    const original = stock(count);
    const d = demoCommand(original, 'void_purchase', {
      lot_id: original.lots[0].id,
      reason: 'Duplicate',
    });
    expect(activeInventory(d).items).toHaveLength(0);
    expect(activeInventory(d).lots).toHaveLength(0);
    expect(d.items).toEqual(original.items);
    expect(d.lots[0]).toMatchObject({
      purchase_pence: 1000,
      additional_pence: 125,
      void_reason: 'Duplicate',
    });
    expect(totals(d)).toMatchObject({ purchaseSpending: 0, stockCost: 0, cash: 0, available: 0 });
  });
  it('archives unavailable stock while preserving expenditure and item profit', () => {
    const original = stock();
    const d = demoCommand(original, 'archive', { item_id: original.items[0].id, reason: 'Lost' });
    expect(d.lots).toEqual(original.lots);
    expect(activeInventory(d).items[0].status).toBe('archived');
    expect(totals(d)).toMatchObject({
      purchaseSpending: 1125,
      cash: -1125,
      stockCost: 0,
      archivedCost: 1125,
      available: 0,
      profit: 0,
    });
  });
  it('keeps deterministic penny allocation exact across small and maximum totals', () => {
    for (const total of [0, 1, 10001, 200000000]) {
      for (const count of [1, 3, 500]) {
        const values = allocate(total, count);
        expect(values.reduce((sum, value) => sum + value, 0)).toBe(total);
        expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
        expect(values).toEqual([...values].sort((a, b) => b - a));
      }
    }
    expect(pence('2000000.00', 200000000)).toBe(200000000);
    const d = stock(3);
    expect(
      commandSchema.safeParse({
        action: 'allocate',
        workspace_id: d.workspace.id,
        payload: {
          lot_id: d.lots[0].id,
          allocations: [{ id: d.items[0].id, cost_pence: 200000000 }],
        },
      }).success,
    ).toBe(true);
  });
  it('rejects invalid bundle sums without mutating the original snapshot', () => {
    const d = stock(3),
      before = structuredClone(d);
    expect(() =>
      demoCommand(d, 'allocate', {
        lot_id: d.lots[0].id,
        allocations: d.items.map((i) => ({ id: i.id, cost_pence: 1 })),
      }),
    ).toThrow(/equal/);
    expect(d).toEqual(before);
    const next = demoCommand(d, 'allocate', {
      lot_id: d.lots[0].id,
      allocations: d.items.map((i, index) => ({ id: i.id, cost_pence: index === 0 ? 1125 : 0 })),
    });
    expect(next.items.reduce((sum, i) => sum + i.cost_pence, 0)).toBe(1125);
    expect(totals(next).purchaseSpending).toBe(1125);
  });
});
