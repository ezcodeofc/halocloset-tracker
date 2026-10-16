import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addedDay,
  addedRange,
  formatAddedDate,
  sortStock,
  withinAddedRange,
} from '../src/lib/stock-dates';
import { demoCommand, emptyDemo } from '../src/lib/demo';
import { activeInventory } from '../src/lib/inventory';

function purchase(count = 1) {
  return demoCommand(emptyDemo(), 'purchase', {
    title: 'Date fixture',
    purchased_on: '2026-01-01',
    source: '',
    purchase_pence: 1000,
    additional_pence: 0,
    count,
    photo_path: null,
    receipt_path: null,
  });
}
afterEach(() => vi.useRealTimers());

describe('UK stock dates and sorting', () => {
  it('uses London calendar dates across midnight and both DST transitions', () => {
    expect(addedDay('2026-10-14T23:30:00Z')).toBe('2026-10-15');
    expect(formatAddedDate('2026-10-14T23:30:00Z')).toBe('15 Oct 2026');
    expect(addedDay('2026-01-01T23:30:00Z')).toBe('2026-01-01');
    expect(addedDay('2026-03-29T00:59:59Z')).toBe('2026-03-29');
    expect(addedDay('2026-03-29T23:00:00Z')).toBe('2026-03-30');
    expect(addedDay('2026-10-25T00:30:00Z')).toBe('2026-10-25');
    expect(addedDay('2026-10-25T01:30:00Z')).toBe('2026-10-25');
    expect(formatAddedDate('bad')).toBe('Date unavailable');
  });

  it.each([
    ['2026-10-14T23:30:00Z', '2026-10-09', '2026-09-16', '2026-10-15'],
    ['2026-03-30T00:00:00Z', '2026-03-24', '2026-03-01', '2026-03-30'],
    ['2026-10-26T00:00:00Z', '2026-10-20', '2026-09-27', '2026-10-26'],
    ['2026-01-03T00:00:00Z', '2025-12-28', '2025-12-05', '2026-01-03'],
  ])('counts calendar days including today at %s', (now, seven, thirty, today) => {
    const custom = { from: '', to: '' };
    expect(addedRange('7', custom, new Date(now))).toEqual({ from: seven, to: today });
    expect(addedRange('30', custom, new Date(now))).toEqual({ from: thirty, to: today });
    expect(addedRange('any', { from: '2026-01-01', to: '2026-01-02' })).toEqual(custom);
  });

  it('includes both UK range endpoints and supports open, empty and reversed ranges', () => {
    const item = purchase().items[0];
    const range = { from: '2026-10-15', to: '2026-10-15' };
    for (const [timestamp, matches] of [
      ['2026-10-14T22:59:59.999Z', false],
      ['2026-10-14T23:00:00Z', true],
      ['2026-10-15T22:59:59.999Z', true],
      ['2026-10-15T23:00:00Z', false],
    ] as const) {
      expect(withinAddedRange({ ...item, created_at: timestamp }, range)).toBe(matches);
    }
    item.created_at = '2026-10-15T12:00:00Z';
    expect(withinAddedRange(item, { from: '', to: range.to })).toBe(true);
    expect(withinAddedRange(item, { from: range.from, to: '' })).toBe(true);
    expect(withinAddedRange(item, { from: '', to: '' })).toBe(true);
    expect(withinAddedRange(item, { from: '2026-10-16', to: range.to })).toBe(false);
    expect(addedRange('custom', range)).toEqual(range);
  });

  it('sorts by instants or independent purchase dates without mutating records', () => {
    const d = purchase(3);
    d.lots.push({ ...d.lots[0], id: 'other', purchased_on: '2026-09-01' });
    d.items = d.items.map((i, n) => ({
      ...i,
      id: String(n),
      lot_id: n === 0 ? 'other' : d.lots[0].id,
      created_at: ['2026-10-15T00:30:00+01:00', '2026-10-15T00:00:00Z', '2026-09-01T00:00:00Z'][n],
    }));
    const before = structuredClone(d);
    const ids = (sort: Parameters<typeof sortStock>[2]) =>
      sortStock(d.items, d.lots, sort).map((i) => i.id);
    expect(ids('added-newest')).toEqual(['1', '0', '2']);
    expect(ids('added-oldest')).toEqual(['2', '0', '1']);
    expect(ids('purchased-newest')).toEqual(['0', '1', '2']);
    expect(ids('purchased-oldest')).toEqual(['2', '1', '0']);
    expect(
      sortStock(
        d.items.filter((i) => withinAddedRange(i, { from: '2026-10-01', to: '' })),
        d.lots,
        'purchased-oldest',
      ).map((i) => i.id),
    ).toEqual(['1', '0']);
    d.items[2].created_at = d.items[1].created_at;
    expect(sortStock([d.items[2], d.items[1]], d.lots, 'added-newest').map((i) => i.id)).toEqual([
      '1',
      '2',
    ]);
    d.items[2].created_at = before.items[2].created_at;
    expect(d).toEqual(before);
  });

  it.each([1, 3])(
    'preserves creation timestamps for %i-item purchases throughout their lifecycle',
    (count) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-10-14T23:30:00Z'));
      let d = purchase(count);
      const original = structuredClone(d);
      expect(d.items.every((i) => i.created_at === '2026-10-14T23:30:00.000Z')).toBe(true);
      vi.setSystemTime(new Date('2026-11-01T12:00:00Z'));
      if (count === 1)
        d = demoCommand(d, 'purchase_price', { item_id: d.items[0].id, purchase_pence: 800 });
      else
        d = demoCommand(d, 'allocate', {
          lot_id: d.lots[0].id,
          allocations: d.items.map((i, n) => ({ id: i.id, cost_pence: n ? 250 : 500 })),
        });
      d = demoCommand(d, 'item', {
        ...d.items[0],
        title: 'Photographed later',
        photo_path: `${d.workspace.id}/later.jpg`,
        created_at: '2099-01-01T00:00:00Z',
      });
      d = demoCommand(d, 'sale', {
        item_id: d.items[0].id,
        gross_pence: 2000,
        shipping_pence: 0,
        fees_pence: 0,
        packaging_pence: 0,
        other_pence: 0,
        channel: 'Vinted',
        sold_on: '2026-10-20',
        payout_on: '2026-10-21',
        reference: '',
        notes: '',
      });
      d = demoCommand(d, 'reverse', {
        sale_id: d.sales[0].id,
        date: '2026-10-22',
        kind: 'refunded',
      });
      d = demoCommand(d, 'archive', { item_id: d.items[0].id, reason: 'Damaged return' });
      expect(d.items.map((i) => i.created_at)).toEqual(original.items.map((i) => i.created_at));
      expect(d.lots[0].purchased_on).toBe('2026-01-01');
      expect(d.lots[0].created_at).toBe(original.lots[0].created_at);
      expect(d.sales[0].sold_on).toBe('2026-10-20');
      const voided = demoCommand(original, 'void_purchase', {
        lot_id: original.lots[0].id,
        reason: 'Duplicate',
      });
      expect(activeInventory(voided).items).toEqual([]);
      expect(voided.items).toEqual(original.items);
    },
  );
});
