import { expect, it, vi } from 'vitest';
import type { Sale } from '../src/lib/types';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../src/lib/supabase/client', () => ({ browserClient: () => ({ from }) }));
import { loadSnapshot } from '../src/lib/data';

it('loads outstanding payouts beyond the first 1,000 sales before returning the snapshot', async () => {
  const sales = Array.from({ length: 1001 }, (_, i) => ({
    id: String(i),
    state: 'completed',
    payout_on: i === 1000 ? null : '2026-10-02',
  })) as Sale[];
  const ranges: number[][] = [];
  from.mockImplementation((table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      range: async (start: number, end: number) => {
        if (table === 'sales') ranges.push([start, end]);
        return { data: table === 'sales' ? sales.slice(start, end + 1) : [], error: null };
      },
    };
    return query;
  });
  const snapshot = await loadSnapshot({ id: 'synthetic', name: 'Review', role: 'owner' });
  expect(snapshot.sales).toEqual(sales);
  expect(ranges).toEqual([
    [0, 999],
    [1000, 1999],
  ]);
  expect(snapshot.sales.filter((s) => s.state === 'completed' && s.payout_on === null)).toEqual([
    sales[1000],
  ]);
});
