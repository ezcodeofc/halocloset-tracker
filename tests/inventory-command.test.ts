import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const client = vi.hoisted(() => ({ auth: { getUser: vi.fn() }, rpc: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ serverClient: async () => client }));
import { POST } from '../src/app/api/command/route';
const workspace = '00000000-0000-4000-8000-000000000001';
const record = '00000000-0000-4000-8000-000000000002';
const request = (action: string, payload: unknown, origin = 'https://tracker.example.com') =>
  POST(
    new NextRequest('https://tracker.example.com/api/command', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action, workspace_id: workspace, payload }),
    }),
  );
beforeEach(() => {
  vi.resetAllMocks();
  client.auth.getUser.mockResolvedValue({ data: { user: { id: record } }, error: null });
  client.rpc.mockResolvedValue({ data: null, error: null });
});
it.each([
  [
    'purchase_price',
    { item_id: record, purchase_pence: 801 },
    'correct_purchase_price',
    { p_workspace: workspace, p_item: record, p_purchase_pence: 801 },
  ],
  [
    'sale_price',
    { sale_id: record, expected_gross_pence: 2000, gross_pence: 2400 },
    'correct_sale_price',
    { p_workspace: workspace, p_sale: record, p_expected_gross_pence: 2000, p_gross_pence: 2400 },
  ],
  [
    'sale_price',
    { sale_id: record, expected_gross_pence: 2000, gross_pence: 0 },
    'correct_sale_price',
    { p_workspace: workspace, p_sale: record, p_expected_gross_pence: 2000, p_gross_pence: 0 },
  ],
  [
    'void_purchase',
    { lot_id: record, reason: ' Duplicate ' },
    'void_purchase',
    { p_workspace: workspace, p_lot: record, p_reason: 'Duplicate' },
  ],
  [
    'archive',
    { item_id: record, reason: 'Damaged' },
    'archive_item',
    { p_workspace: workspace, p_item: record, p_reason: 'Damaged' },
  ],
])('sends validated %s through one authorised atomic RPC', async (action, payload, name, args) => {
  const response = await request(action as string, payload);
  expect(response.status).toBe(200);
  expect(client.auth.getUser).toHaveBeenCalledOnce();
  expect(client.rpc).toHaveBeenCalledExactlyOnceWith(name, args);
  expect(response.headers.get('cache-control')).toBe('no-store');
});
it('rejects foreign origins and missing authentication before a correction', async () => {
  expect(
    (
      await request(
        'void_purchase',
        { lot_id: record, reason: 'Duplicate' },
        'https://other.example.com',
      )
    ).status,
  ).toBe(403);
  expect(client.auth.getUser).not.toHaveBeenCalled();
  client.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await request('purchase_price', { item_id: record, purchase_pence: 1 })).status).toBe(
    401,
  );
  expect(client.rpc).not.toHaveBeenCalled();
});
it.each([
  ['purchase_price', { item_id: record, purchase_pence: -1 }],
  ['purchase_price', { item_id: record, purchase_pence: 1.5 }],
  ['purchase_price', { item_id: record, purchase_pence: 100000001 }],
  ['void_purchase', { lot_id: record, reason: '  ' }],
  ['archive', { item_id: 'invalid', reason: 'Lost' }],
])('rejects invalid %s payloads before any RPC', async (action, payload) => {
  expect((await request(action, payload)).status).toBe(400);
  expect(client.rpc).not.toHaveBeenCalled();
});
it('returns database rejection without treating it as a successful correction', async () => {
  client.rpc.mockResolvedValue({ data: null, error: { message: 'Workspace access denied' } });
  const response = await request('void_purchase', { lot_id: record, reason: 'Mistake' });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'Workspace access denied' });
});

const salePrice = { sale_id: record, expected_gross_pence: 2000, gross_pence: 2400 };

it.each([-1, 2400.5, 100_000_001, '2400', null, undefined])(
  'rejects invalid selling price %s before authentication or RPC',
  async (gross_pence) => {
    expect((await request('sale_price', { ...salePrice, gross_pence })).status).toBe(400);
    expect(client.auth.getUser).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
  },
);

it('requires same-origin authentication for sale price corrections', async () => {
  expect((await request('sale_price', salePrice, 'https://other.example.com')).status).toBe(403);
  expect(client.auth.getUser).not.toHaveBeenCalled();
  client.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
  expect((await request('sale_price', salePrice)).status).toBe(401);
  expect(client.rpc).not.toHaveBeenCalled();
});
