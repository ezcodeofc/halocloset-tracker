import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
let db: PGlite;
const userA = '00000000-0000-4000-8000-000000000001',
  userB = '00000000-0000-4000-8000-000000000002',
  userC = '00000000-0000-4000-8000-000000000003';
let wA: string, wB: string;
async function identity(user: string, email = 'owner@example.com') {
  await db.exec(
    `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${user}',false); select set_config('request.jwt.claim.email','${email}',false);`,
  );
}
async function rpc(name: string, args: unknown[] = []) {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(',');
  const r = await db.query<Record<string, unknown>>(
    `select public.${name}(${placeholders}) as result`,
    args,
  );
  return r.rows[0].result as string;
}
async function purchase(workspace = wA, count = 3) {
  return rpc('create_purchase', [
    workspace,
    JSON.stringify({
      title: 'Test lot',
      purchased_on: '2026-04-01',
      source: 'Fixture',
      purchase_pence: 10000,
      additional_pence: 0,
      count,
      photo_path: null,
      receipt_path: null,
    }),
  ]);
}
async function items(lot: string) {
  return (
    await db.query<{ id: string; cost_pence: number; status: string }>(
      'select id,cost_pence::integer,status from public.inventory_items where lot_id=$1 order by created_at,id',
      [lot],
    )
  ).rows;
}
async function sell(item: string, workspace = wA) {
  return rpc('record_sale', [
    workspace,
    JSON.stringify({
      item_id: item,
      gross_pence: 5000,
      shipping_pence: 0,
      fees_pence: 0,
      packaging_pence: 50,
      other_pence: 0,
      channel: 'Vinted',
      sold_on: '2026-04-06',
      payout_on: null,
      reference: 'TEST',
      notes: '',
    }),
  ]);
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values('${userA}'),('${userB}'),('${userC}'); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',current_setting('request.jwt.claim.email',true))$$; grant usage on schema auth to authenticated,anon; grant execute on all functions in schema auth to authenticated,anon;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security; create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$; grant usage on schema storage to authenticated; grant select,insert on storage.objects to authenticated; grant execute on function storage.foldername(text) to authenticated;`);
  await db.exec(readFileSync('supabase/migrations/202610130001_tracker.sql', 'utf8'));
  await identity(userA);
  wA = await rpc('create_workspace', ['Business A']);
  await identity(userB, 'other@example.com');
  wB = await rpc('create_workspace', ['Business B']);
});
afterAll(async () => {
  await db?.close();
});
describe('committed PostgreSQL migration with real RLS, local auth/storage fixtures', () => {
  it('isolates businesses for reads and rejects unauthorised writes', async () => {
    await identity(userA);
    await purchase();
    await identity(userB, 'other@example.com');
    const ws = await db.query<{ id: string }>('select id from public.workspaces');
    expect(ws.rows.map((r) => r.id)).toEqual([wB]);
    const rows = await db.query('select * from public.inventory_items where workspace_id=$1', [wA]);
    expect(rows.rows).toHaveLength(0);
    await expect(purchase(wA)).rejects.toThrow(/access denied/i);
    await expect(
      db.query(
        "insert into public.expenses(workspace_id,title,spent_on,amount_pence) values($1,'Intrusion','2026-04-01',1)",
        [wA],
      ),
    ).rejects.toThrow(/permission denied/);
  });
  it('creates exact lot allocations and rolls back a failing purchase', async () => {
    await identity(userA);
    const lot = await purchase();
    const rows = await items(lot);
    expect(rows.map((r) => r.cost_pence).sort()).toEqual([3333, 3333, 3334]);
    const before = (await db.query('select * from public.purchase_lots')).rows.length;
    await expect(
      rpc('create_purchase', [
        wA,
        JSON.stringify({
          title: 'Invalid',
          purchased_on: '2026-04-01',
          purchase_pence: -100,
          additional_pence: 0,
          count: 3,
        }),
      ]),
    ).rejects.toThrow();
    expect((await db.query('select * from public.purchase_lots')).rows.length).toBe(before);
  });
  it('rejects duplicate sales at the database and preserves status atomically', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0];
    await sell(item.id);
    await expect(sell(item.id)).rejects.toThrow(/already sold/);
    expect((await items(lot))[0].status).toBe('sold');
    expect(
      (await db.query('select * from public.sale_lines where item_id=$1', [item.id])).rows,
    ).toHaveLength(1);
    await expect(
      db.query("update public.inventory_items set status='listed' where id=$1", [item.id]),
    ).rejects.toThrow(/permission denied/);
  });
  it('validates allocations, rejects duplicate IDs and freezes sold cost bases', async () => {
    await identity(userA);
    const lot = await purchase(),
      rows = await items(lot);
    await expect(
      rpc('allocate_lot', [
        wA,
        lot,
        JSON.stringify(rows.map((r) => ({ id: r.id, cost_pence: 100 }))),
      ]),
    ).rejects.toThrow(/equal/);
    await expect(
      rpc('allocate_lot', [
        wA,
        lot,
        JSON.stringify(rows.map(() => ({ id: rows[0].id, cost_pence: 3333 }))),
      ]),
    ).rejects.toThrow(/Duplicate/);
    await rpc('allocate_lot', [
      wA,
      lot,
      JSON.stringify(rows.map((r, i) => ({ id: r.id, cost_pence: i === 0 ? 5000 : 2500 }))),
    ]);
    expect((await items(lot)).reduce((a, r) => a + r.cost_pence, 0)).toBe(10000);
    await sell(rows[0].id);
    await expect(rpc('allocate_lot', [wA, lot, JSON.stringify(rows)])).rejects.toThrow(/locked/);
  });
  it('blocks sales of other businesses’ items', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0];
    await identity(userB, 'other@example.com');
    await expect(sell(item.id, wB)).rejects.toThrow(/not found/);
    await expect(sell(item.id, wA)).rejects.toThrow(/access denied/i);
  });
  it('permits invited members while reserving invitations for owners', async () => {
    await identity(userA);
    await rpc('invite_member', [wA, 'helper@example.com']);
    await identity(userC, 'helper@example.com');
    const inv = (
      await db.query<{ id: string }>(
        'select id from public.workspace_invitations where workspace_id=$1',
        [wA],
      )
    ).rows[0];
    await rpc('accept_invitation', [inv.id]);
    expect(await purchase(wA, 1)).toBeTruthy();
    await expect(rpc('invite_member', [wA, 'fourth@example.com'])).rejects.toThrow(/Only owners/);
    expect((await db.query('select * from public.workspaces where id=$1', [wB])).rows).toHaveLength(
      0,
    );
  });
  it('restricts private storage prefixes and attachment references', async () => {
    await identity(userA);
    await db.query("insert into storage.objects(bucket_id,name) values('tracker-private',$1)", [
      `${wA}/photo.jpg`,
    ]);
    await expect(
      db.query("insert into storage.objects(bucket_id,name) values('tracker-private',$1)", [
        `${wB}/photo.jpg`,
      ]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      rpc('create_purchase', [
        wA,
        JSON.stringify({
          title: 'Bad photo',
          purchased_on: '2026-04-01',
          purchase_pence: 100,
          additional_pence: 0,
          count: 1,
          photo_path: `${wB}/secret.jpg`,
        }),
      ]),
    ).rejects.toThrow(/file path/);
    await identity(userB, 'other@example.com');
    expect(
      (await db.query('select * from storage.objects where name=$1', [`${wA}/photo.jpg`])).rows,
    ).toHaveLength(0);
  });
  it('preserves sales and audit history through cancellation and resale', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0],
      sale = await sell(item.id);
    await rpc('reverse_sale', [wA, sale, '2026-04-07', 'cancelled']);
    expect((await items(lot))[0].status).toBe('returned');
    await expect(rpc('reverse_sale', [wA, sale, '2026-04-08', 'cancelled'])).rejects.toThrow(
      /already reversed/,
    );
    await rpc('record_sale', [
      wA,
      JSON.stringify({
        item_id: item.id,
        gross_pence: 500,
        shipping_pence: 0,
        fees_pence: 0,
        packaging_pence: 0,
        other_pence: 0,
        channel: 'Whatnot',
        sold_on: '2026-04-08',
        payout_on: '2026-04-09',
      }),
    ]);
    expect(
      (await db.query('select * from public.sale_lines where item_id=$1', [item.id])).rows,
    ).toHaveLength(2);
    expect(
      (await db.query('select * from public.audit_events where record_id=$1', [sale])).rows,
    ).toHaveLength(2);
  });
  it('rejects invalid payout and reversal dates at the database', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      sale = await sell((await items(lot))[0].id);
    await expect(rpc('record_payout', [wA, sale, '2026-04-01'])).rejects.toThrow();
    await rpc('record_payout', [wA, sale, '2026-04-08']);
    await expect(rpc('reverse_sale', [wA, sale, '2026-04-07', 'refunded'])).rejects.toThrow();
    await rpc('reverse_sale', [wA, sale, '2026-04-09', 'refunded']);
  });
});
