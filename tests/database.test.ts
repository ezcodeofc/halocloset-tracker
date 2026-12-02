import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { profit, totals } from '../src/lib/money';
import type { Sale, SaleLine, Snapshot } from '../src/lib/types';
let db: PGlite;
const userA = '00000000-0000-4000-8000-000000000001',
  userB = '00000000-0000-4000-8000-000000000002',
  userC = '00000000-0000-4000-8000-000000000003';
let wA: string, wB: string;
let upgradeBefore: unknown[], upgradeAfter: unknown[];
async function identity(user: string, email = 'owner@example.com', provider = 'email') {
  await db.exec(
    `reset role; set role authenticated; select set_config('request.jwt.claim.sub','${user}',false); select set_config('request.jwt.claim.email','${email}',false); select set_config('request.jwt.claim.provider','${provider}',false);`,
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
  await identity(userA);
  const existingLot = await purchase(wA, 1);
  const existingSale = await sell((await items(existingLot))[0].id);
  await rpc('record_payout', [wA, existingSale, '2026-04-08']);
  await rpc('reverse_sale', [wA, existingSale, '2026-04-09', 'refunded']);
  const financialRows = async () =>
    Promise.all(
      ['purchase_lots', 'inventory_items', 'sales', 'sale_lines', 'expenses', 'audit_events'].map(
        async (table) =>
          (
            await db.query(
              `select to_jsonb(t)-'voided_at'-'voided_by'-'void_reason'-'archived_at'-'archived_by'-'archive_reason' as row from public.${table} t order by id`,
            )
          ).rows,
      ),
    );
  upgradeBefore = await financialRows();
  await db.exec('reset role');
  await db.exec(readFileSync('supabase/migrations/202610150001_inventory_corrections.sql', 'utf8'));
  await db.exec(
    readFileSync('supabase/migrations/20261202192100_sale_price_correction.sql', 'utf8'),
  );
  await identity(userA);
  upgradeAfter = await financialRows();
});
afterAll(async () => {
  await db?.close();
});

describe('sale price corrections', () => {
  async function fixture(fees = 0, gross = 2000) {
    await identity(userA);
    const lot = await rpc('create_purchase', [
      wA,
      JSON.stringify({
        title: 'Synthetic trousers',
        purchased_on: '2026-12-01',
        purchase_pence: 614,
        additional_pence: 0,
        count: 1,
      }),
    ]);
    const [item] = await items(lot);
    const saleId = await rpc('record_sale', [
      wA,
      JSON.stringify({
        item_id: item.id,
        gross_pence: gross,
        shipping_pence: 0,
        fees_pence: fees,
        packaging_pence: 0,
        other_pence: 0,
        channel: 'Vinted',
        sold_on: '2026-12-02',
      }),
    ]);
    const sale = async () =>
      (
        await db.query<{ row: Sale }>('select to_jsonb(s) as row from public.sales s where id=$1', [
          saleId,
        ])
      ).rows[0].row;
    const line = async () =>
      (
        await db.query<{ row: SaleLine }>(
          'select to_jsonb(l) as row from public.sale_lines l where sale_id=$1',
          [saleId],
        )
      ).rows[0].row;
    const audit = async () =>
      (
        await db.query(
          `select workspace_id, actor_id, before_data, after_data from public.audit_events
         where table_name='sale_lines' and operation='UPDATE' and record_id=$1 order by id`,
          [(await line()).id],
        )
      ).rows;
    const correct = (amount: unknown, expected: unknown = gross, workspace = wA) =>
      rpc('correct_sale_price', [workspace, saleId, expected, amount]);
    return { lot, item, saleId, sale, line, audit, correct };
  }

  it('updates the original line, recalculates reports and records old and new prices once', async () => {
    const f = await fixture();
    const originalSale = await f.sale();
    const originalLine = await f.line();
    const activeSale = () =>
      db.query('select * from public.active_sales where sale_id=$1', [f.saleId]);
    const originalLink = (await activeSale()).rows;
    const report = (line: SaleLine) =>
      totals(
        {
          workspace: { id: wA, name: 'Business A', role: 'owner' },
          lots: [],
          items: [],
          sales: [originalSale],
          lines: [line],
          expenses: [],
          members: [],
        } satisfies Snapshot,
        '2026-12-01',
        '2026-12-31',
      );
    expect(report(originalLine)).toMatchObject({
      gross: 2000,
      profit: 1386,
      unpaid: 2000,
      receipts: 0,
    });
    await f.correct(2400);
    const updatedLine = await f.line();
    expect(await f.sale()).toEqual(originalSale);
    expect(updatedLine).toEqual({ ...originalLine, gross_pence: 2400 });
    expect(updatedLine.cost_pence).toBe(614);
    expect(profit(updatedLine)).toBe(1786);
    expect((await activeSale()).rows).toEqual(originalLink);
    expect(await items(f.lot)).toEqual([{ ...f.item, status: 'sold' }]);
    expect(report(updatedLine)).toMatchObject({
      gross: 2400,
      profit: 1786,
      unpaid: 2400,
      receipts: 0,
    });
    expect(report(updatedLine).cash).toBe(report(originalLine).cash);
    await f.correct(2400, 2400);
    await expect(f.correct(2500)).rejects.toThrow('This sale price has changed');
    expect(await f.audit()).toEqual([
      { workspace_id: wA, actor_id: userA, before_data: originalLine, after_data: updatedLine },
    ]);
  });

  it('corrects to and from zero and preserves marketplace fees', async () => {
    const f = await fixture(0, 0);
    await f.correct(1);
    await f.correct(0, 1);
    expect((await f.line()).gross_pence).toBe(0);
    expect(await f.audit()).toHaveLength(2);
    const feeSale = await fixture(199);
    await expect(feeSale.correct(198)).rejects.toThrow('cannot be lower than the marketplace fees');
    await feeSale.correct(199);
    expect(await feeSale.line()).toMatchObject({ gross_pence: 199, fees_pence: 199 });
    expect(await feeSale.audit()).toHaveLength(1);
  });

  it('rejects invalid and out-of-range amounts without writing an audit event', async () => {
    const f = await fixture();
    for (const amount of [-1, 2000.5, 100_000_001, null, 'NaN', 'Infinity', 'bad']) {
      await expect(f.correct(amount)).rejects.toThrow();
    }
    await expect(f.correct(2400, null)).rejects.toThrow('valid selling price');
    await expect(f.correct(2400, 2000.5)).rejects.toThrow('valid selling price');
    expect((await f.line()).gross_pence).toBe(2000);
    expect(await f.audit()).toHaveLength(0);
  });

  it.each(['paid', 'refunded', 'cancelled'] as const)('blocks editing a %s sale', async (state) => {
    const f = await fixture();
    if (state !== 'cancelled') await rpc('record_payout', [wA, f.saleId, '2026-12-02']);
    if (state !== 'paid') await rpc('reverse_sale', [wA, f.saleId, '2026-12-02', state]);
    await expect(f.correct(2400)).rejects.toThrow(
      'Only completed sales awaiting payout can be edited',
    );
    expect((await f.line()).gross_pence).toBe(2000);
    expect(await f.audit()).toHaveLength(0);
  });

  it('enforces workspace membership, row scoping, and read-only financial table grants', async () => {
    const f = await fixture();
    const original = await f.line();
    await expect(
      db.query('update public.sale_lines set gross_pence=2400 where id=$1', [original.id]),
    ).rejects.toThrow('permission denied');
    await identity(userB, 'other@example.com');
    await expect(f.correct(2400)).rejects.toThrow('Workspace access denied');
    await expect(f.correct(2400, 2000, wB)).rejects.toThrow(
      'Only completed sales awaiting payout can be edited',
    );
    await expect(
      db.query('select * from public.sale_lines where id=$1', [original.id]),
    ).resolves.toMatchObject({ rows: [] });
    await expect(
      db.query('select * from public.audit_events where record_id=$1', [original.id]),
    ).resolves.toMatchObject({ rows: [] });
    await db.exec("reset role; set role anon; select set_config('request.jwt.claim.sub','',false)");
    await expect(f.correct(2400)).rejects.toThrow('permission denied');
    await identity(userA);
    expect(await f.line()).toEqual(original);
    expect(await f.audit()).toHaveLength(0);
  });
});

describe('committed PostgreSQL migration with real RLS, local auth/storage fixtures', () => {
  it('upgrades existing purchases, refunded sales and audits without rewriting their data', () => {
    expect(upgradeAfter).toEqual(upgradeBefore);
  });
  it.each([1, 3])(
    'keeps original database creation dates through a %i-item lifecycle',
    async (count) => {
      await identity(userA);
      const lot = await purchase(wA, count);
      const rows = await items(lot);
      const dates = async () =>
        (
          await db.query(
            'select id,created_at::text from public.inventory_items where lot_id=$1 order by id',
            [lot],
          )
        ).rows;
      const original = await dates();
      expect(original).toHaveLength(count);
      expect(
        (
          await db.query<{ correct: boolean }>(
            `select bool_and(i.created_at=l.created_at and l.purchased_on='2026-04-01'::date
        and i.created_at between now()-interval '1 minute' and now()) as correct
        from public.inventory_items i join public.purchase_lots l on l.id=i.lot_id where l.id=$1`,
            [lot],
          )
        ).rows[0].correct,
      ).toBe(true);
      if (count === 1) await rpc('correct_purchase_price', [wA, rows[0].id, 8000]);
      else
        await rpc('allocate_lot', [
          wA,
          lot,
          JSON.stringify(rows.map((r, n) => ({ id: r.id, cost_pence: n ? 2500 : 5000 }))),
        ]);
      await rpc('edit_item', [
        wA,
        JSON.stringify({
          id: rows[0].id,
          title: 'Later photo',
          status: 'listed',
          photo_path: `${wA}/later.jpg`,
          created_at: '2099-01-01T00:00:00Z',
        }),
      ]);
      expect(await dates()).toEqual(original);
      const sale = await sell(rows[0].id);
      expect(await dates()).toEqual(original);
      await rpc('record_payout', [wA, sale, '2026-04-08']);
      await rpc('reverse_sale', [wA, sale, '2026-04-09', 'refunded']);
      await rpc('archive_item', [wA, rows[0].id, 'Damaged return']);
      expect(await dates()).toEqual(original);
      expect(
        (
          await db.query<{ purchased: string }>(
            'select purchased_on::text as purchased from public.purchase_lots where id=$1',
            [lot],
          )
        ).rows[0].purchased,
      ).toBe('2026-04-01');
      expect(
        (
          await db.query<{ sold: string }>(
            'select sold_on::text as sold from public.sales where id=$1',
            [sale],
          )
        ).rows[0].sold,
      ).toBe('2026-04-06');
    },
  );
  // Provider metadata is immaterial to RLS: invitations depend on authenticated email + uid.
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
  it('rejects duplicate payouts and payouts on reversed sales without changing records or audits', async () => {
    await identity(userA);
    const lot = await purchase(wA, 2),
      rows = await items(lot),
      paid = await sell(rows[0].id),
      cancelled = await sell(rows[1].id);
    await rpc('record_payout', [wA, paid, '2026-04-08']);
    await rpc('reverse_sale', [wA, cancelled, '2026-04-08', 'cancelled']);
    const evidence = async () => ({
      sales: (
        await db.query('select * from public.sales where id in ($1,$2) order by id', [
          paid,
          cancelled,
        ])
      ).rows,
      audits: (
        await db.query('select * from public.audit_events where record_id in ($1,$2) order by id', [
          paid,
          cancelled,
        ])
      ).rows,
    });
    const before = await evidence();
    for (const id of [paid, cancelled])
      await expect(rpc('record_payout', [wA, id, '2026-04-10'])).rejects.toThrow(
        'Sale unavailable or payout already recorded',
      );
    expect(await evidence()).toEqual(before);
    await rpc('reverse_sale', [wA, paid, '2026-04-09', 'refunded']);
    const refunded = await evidence();
    await expect(rpc('record_payout', [wA, paid, '2026-04-10'])).rejects.toThrow(
      'Sale unavailable or payout already recorded',
    );
    expect(await evidence()).toEqual(refunded);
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
  it('lets a new Google owner invite an existing account without changing its old workspaces', async () => {
    await identity(userA);
    const oldTest = await rpc('create_workspace', ['HaloCloset Test fixture']);
    const oldMembers = (
      await db.query(
        'select * from public.workspace_members where workspace_id in ($1,$2) order by workspace_id,user_id',
        [wA, oldTest],
      )
    ).rows;
    const oldFinancial = (
      await db.query('select * from public.purchase_lots where workspace_id=$1 order by id', [wA])
    ).rows;
    await identity(userB, 'friend@example.com', 'google');
    const friendWorkspace = await rpc('create_workspace', ['Friend HaloCloset fixture']);
    await rpc('invite_member', [friendWorkspace, 'OWNER@example.com']);
    const inv = (
      await db.query<{ id: string }>(
        'select id from public.workspace_invitations where workspace_id=$1',
        [friendWorkspace],
      )
    ).rows[0];
    await identity(userC, 'wrong@example.com', 'google');
    expect(
      (await db.query('select * from public.workspace_invitations where id=$1', [inv.id])).rows,
    ).toHaveLength(0);
    await expect(rpc('accept_invitation', [inv.id])).rejects.toThrow(/invitation/i);
    await identity(userA, 'Owner@Example.com', 'google');
    expect(
      (await db.query('select * from public.workspace_invitations where id=$1', [inv.id])).rows,
    ).toHaveLength(1);
    expect(await rpc('accept_invitation', [inv.id])).toBe(friendWorkspace);
    await expect(rpc('accept_invitation', [inv.id])).rejects.toThrow(/invitation/i);
    expect(
      (
        await db.query(
          'select role from public.workspace_members where workspace_id=$1 and user_id=$2',
          [friendWorkspace, userA],
        )
      ).rows,
    ).toEqual([{ role: 'member' }]);
    await expect(rpc('invite_member', [friendWorkspace, 'third@example.com'])).rejects.toThrow(
      /Only owners/,
    );
    const memberLot = await purchase(friendWorkspace, 1);
    const memberItem = (await items(memberLot))[0];
    await identity(userB, 'friend@example.com', 'google');
    expect((await items(memberLot))[0].id).toBe(memberItem.id);
    const sale = await sell(memberItem.id, friendWorkspace);
    const ownerLot = await purchase(friendWorkspace, 3);
    await identity(userA);
    expect(await items(ownerLot)).toHaveLength(3);
    await rpc('record_payout', [friendWorkspace, sale, '2026-04-08']);
    expect(
      (await db.query('select payout_on::text from public.sales where id=$1', [sale])).rows,
    ).toEqual([{ payout_on: '2026-04-08' }]);
    expect(
      (
        await db.query(
          'select * from public.workspace_members where workspace_id in ($1,$2) order by workspace_id,user_id',
          [wA, oldTest],
        )
      ).rows,
    ).toEqual(oldMembers);
    expect(
      (await db.query('select * from public.purchase_lots where workspace_id=$1 order by id', [wA]))
        .rows,
    ).toEqual(oldFinancial);
    await identity(userB, 'friend@example.com', 'google');
    expect(
      (
        await db.query('select * from public.inventory_items where workspace_id in ($1,$2)', [
          wA,
          oldTest,
        ])
      ).rows,
    ).toHaveLength(0);
    await expect(purchase(wA)).rejects.toThrow(/access denied/i);
  });
  it('rejects expired invitations even when the Google email matches', async () => {
    await identity(userB, 'friend@example.com', 'google');
    await rpc('invite_member', [wB, 'expired@example.com']);
    await db.exec('reset role');
    const inv = (
      await db.query<{ id: string }>(
        "update public.workspace_invitations set expires_at=now()-interval '1 day' where workspace_id=$1 and email='expired@example.com' returning id",
        [wB],
      )
    ).rows[0];
    await identity(userC, 'expired@example.com', 'google');
    expect(
      (await db.query('select * from public.workspace_invitations where id=$1', [inv.id])).rows,
    ).toHaveLength(0);
    await expect(rpc('accept_invitation', [inv.id])).rejects.toThrow(/invitation/i);
  });
});

describe('inventory correction RPCs with PostgreSQL permissions and RLS', () => {
  it('atomically corrects a standalone price, retains acquisition costs and audits both amounts', async () => {
    await identity(userA);
    const lot = await rpc('create_purchase', [
      wA,
      JSON.stringify({
        title: 'Correction',
        purchased_on: '2026-04-01',
        purchase_pence: 1000,
        additional_pence: 125,
        count: 1,
      }),
    ]);
    const item = (await items(lot))[0];
    await rpc('correct_purchase_price', [wA, item.id, 800]);
    expect((await items(lot))[0].cost_pence).toBe(925);
    expect(
      (
        await db.query(
          'select purchase_pence::integer,additional_pence::integer from public.purchase_lots where id=$1',
          [lot],
        )
      ).rows,
    ).toEqual([{ purchase_pence: 800, additional_pence: 125 }]);
    const events = (
      await db.query<{
        before_data: { purchase_pence?: number; cost_pence?: number };
        after_data: { purchase_pence?: number; cost_pence?: number };
        actor_id: string;
      }>(
        "select before_data,after_data,actor_id from public.audit_events where record_id in ($1,$2) and operation='UPDATE' order by id",
        [lot, item.id],
      )
    ).rows;
    expect(events.map((e) => e.actor_id)).toEqual([userA, userA]);
    expect(
      events.map((e) => [
        e.before_data.purchase_pence ?? e.before_data.cost_pence,
        e.after_data.purchase_pence ?? e.after_data.cost_pence,
      ]),
    ).toEqual([
      [1000, 800],
      [1125, 925],
    ]);
    for (const value of [null, -1, 100000001])
      await expect(rpc('correct_purchase_price', [wA, item.id, value])).rejects.toThrow(/Invalid/);
    expect((await items(lot))[0].cost_pence).toBe(925);
  });

  it('rolls back the lot price and audit if the item write fails', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0];
    const before = (
      await db.query('select * from public.audit_events where record_id in ($1,$2) order by id', [
        lot,
        item.id,
      ])
    ).rows;
    await db.exec(
      `reset role; create function private.test_fail_cost() returns trigger language plpgsql as $$begin if new.cost_pence=12345 then raise exception 'Injected item failure'; end if; return new; end$$; create trigger test_fail_cost before update on public.inventory_items for each row execute function private.test_fail_cost();`,
    );
    try {
      await identity(userA);
      await expect(rpc('correct_purchase_price', [wA, item.id, 12345])).rejects.toThrow(/Injected/);
      expect((await items(lot))[0].cost_pence).toBe(10000);
      expect(
        (
          await db.query(
            'select purchase_pence::integer as amount from public.purchase_lots where id=$1',
            [lot],
          )
        ).rows,
      ).toEqual([{ amount: 10000 }]);
      expect(
        (
          await db.query(
            'select * from public.audit_events where record_id in ($1,$2) order by id',
            [lot, item.id],
          )
        ).rows,
      ).toEqual(before);
    } finally {
      await db.exec(
        'reset role; drop trigger test_fail_cost on public.inventory_items; drop function private.test_fail_cost();',
      );
    }
  });

  it('voids a standalone purchase without deleting items, private attachments or evidence', async () => {
    await identity(userA);
    const path = `${wA}/retained-receipt.pdf`;
    await db.query("insert into storage.objects(bucket_id,name) values('tracker-private',$1)", [
      path,
    ]);
    const lot = await rpc('create_purchase', [
      wA,
      JSON.stringify({
        title: 'Mistake',
        purchased_on: '2026-04-01',
        purchase_pence: 500,
        additional_pence: 0,
        count: 1,
        receipt_path: path,
      }),
    ]);
    const item = (await items(lot))[0];
    await rpc('void_purchase', [wA, lot, 'Duplicate entry']);
    const rows = (
      await db.query<{
        voided_at: unknown;
        voided_by: string;
        void_reason: string;
        receipt_path: string;
        purchase_pence: number;
      }>(
        'select voided_at,voided_by,void_reason,receipt_path,purchase_pence::integer from public.purchase_lots where id=$1',
        [lot],
      )
    ).rows;
    expect(rows[0]).toMatchObject({
      voided_by: userA,
      void_reason: 'Duplicate entry',
      receipt_path: path,
      purchase_pence: 500,
    });
    expect(rows[0].voided_at).toBeTruthy();
    expect(await items(lot)).toEqual([item]);
    expect(
      (await db.query('select * from storage.objects where name=$1', [path])).rows,
    ).toHaveLength(1);
    await expect(sell(item.id)).rejects.toThrow(/removed/);
    expect(
      (await db.query('select * from public.sale_lines where item_id=$1', [item.id])).rows,
    ).toHaveLength(0);
    await expect(rpc('correct_purchase_price', [wA, item.id, 100])).rejects.toThrow(/removed/);
    await expect(
      rpc('allocate_lot', [wA, lot, JSON.stringify([{ id: item.id, cost_pence: 500 }])]),
    ).rejects.toThrow(/removed/);
    await expect(rpc('archive_item', [wA, item.id, 'Lost'])).rejects.toThrow(/unavailable/);
    await expect(
      rpc('edit_item', [wA, JSON.stringify({ ...item, title: 'Reactivated' })]),
    ).rejects.toThrow(/unavailable/);
    await expect(rpc('void_purchase', [wA, lot, 'Again'])).rejects.toThrow(/removed/);
    await expect(db.query('delete from public.purchase_lots where id=$1', [lot])).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      db.query('delete from public.inventory_items where id=$1', [item.id]),
    ).rejects.toThrow(/permission denied/);
    await identity(userB);
    expect(
      (await db.query('select * from public.audit_events where record_id=$1', [lot])).rows,
    ).toHaveLength(0);
    expect(
      (await db.query('select * from storage.objects where name=$1', [path])).rows,
    ).toHaveLength(0);
  });

  it('voids an entire unsold bundle and retains every allocation', async () => {
    await identity(userA);
    const lot = await purchase(),
      before = await items(lot);
    await expect(rpc('correct_purchase_price', [wA, before[0].id, 300])).rejects.toThrow(/bundle/);
    await expect(rpc('void_purchase', [wA, lot, ' '])).rejects.toThrow(/Explain/);
    await rpc('void_purchase', [wA, lot, 'Bundle entered twice']);
    expect(await items(lot)).toEqual(before);
    expect(
      (await db.query('select void_reason from public.purchase_lots where id=$1', [lot])).rows,
    ).toEqual([{ void_reason: 'Bundle entered twice' }]);
  });

  it('archives real stock without modifying purchase amounts or allocation', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0];
    const before = (await db.query('select * from public.purchase_lots where id=$1', [lot])).rows;
    await rpc('archive_item', [wA, item.id, 'Damaged']);
    expect((await items(lot))[0]).toMatchObject({ status: 'archived', cost_pence: 10000 });
    expect((await db.query('select * from public.purchase_lots where id=$1', [lot])).rows).toEqual(
      before,
    );
    expect(
      (
        await db.query(
          'select archive_reason,archived_by from public.inventory_items where id=$1',
          [item.id],
        )
      ).rows,
    ).toEqual([{ archive_reason: 'Damaged', archived_by: userA }]);
    await expect(sell(item.id)).rejects.toThrow(/archived/);
  });

  it('blocks correction/removal with completed, paid, refunded and cancelled sale history', async () => {
    await identity(userA);
    for (const kind of ['completed', 'paid', 'refunded', 'cancelled']) {
      const lot = await purchase(),
        rows = await items(lot),
        sale = await sell(rows[0].id);
      if (kind === 'paid' || kind === 'refunded')
        await rpc('record_payout', [wA, sale, '2026-04-07']);
      if (kind === 'refunded' || kind === 'cancelled')
        await rpc('reverse_sale', [wA, sale, '2026-04-08', kind]);
      const before = (await db.query('select * from public.sales where id=$1', [sale])).rows;
      await expect(rpc('void_purchase', [wA, lot, 'Mistake'])).rejects.toThrow(
        /financial correction/i,
      );
      await expect(rpc('correct_purchase_price', [wA, rows[1].id, 300])).rejects.toThrow(
        /financial correction/i,
      );
      await expect(rpc('allocate_lot', [wA, lot, JSON.stringify(rows)])).rejects.toThrow(
        /financial correction/i,
      );
      expect((await db.query('select * from public.sales where id=$1', [sale])).rows).toEqual(
        before,
      );
    }
  });

  it('validates exact whole pennies, all IDs and large valid allocations at the database', async () => {
    await identity(userA);
    const lot = await purchase(),
      rows = await items(lot);
    for (const bad of [
      null,
      {},
      rows.slice(1),
      rows.map((r) => ({ id: r.id, cost_pence: null })),
      rows.map((r) => ({ id: r.id, cost_pence: 3333.3 })),
    ]) {
      await expect(rpc('allocate_lot', [wA, lot, JSON.stringify(bad)])).rejects.toThrow();
    }
    const exact = rows.map((r, i) => ({ id: r.id, cost_pence: i === 0 ? 10000 : 0 }));
    await rpc('allocate_lot', [wA, lot, JSON.stringify(exact)]);
    expect((await items(lot)).map((r) => r.cost_pence)).toEqual([10000, 0, 0]);
    const large = await rpc('create_purchase', [
      wA,
      JSON.stringify({
        title: 'Large allocation',
        purchased_on: '2026-04-01',
        purchase_pence: 100000000,
        additional_pence: 100000000,
        count: 2,
      }),
    ]);
    const largeItems = await items(large);
    await rpc('allocate_lot', [
      wA,
      large,
      JSON.stringify(largeItems.map((r, i) => ({ id: r.id, cost_pence: i === 0 ? 200000000 : 0 }))),
    ]);
    expect((await items(large)).reduce((sum, i) => sum + i.cost_pence, 0)).toBe(200000000);
  });

  it('allows an invited member to correct stock, and rejects other-workspace IDs and anonymous calls', async () => {
    await identity(userA);
    const lot = await purchase(wA, 1),
      item = (await items(lot))[0];
    await identity(userC, 'helper@example.com'); // Invited by the earlier membership test.
    await rpc('correct_purchase_price', [wA, item.id, 750]);
    expect((await items(lot))[0].cost_pence).toBe(750);
    await identity(userB);
    const foreignLot = await purchase(wB, 1),
      foreignItem = (await items(foreignLot))[0];
    for (const [name, args] of [
      ['correct_purchase_price', [wA, item.id, 1]],
      ['correct_purchase_price', [wB, item.id, 1]],
      ['void_purchase', [wA, lot, 'Mistake']],
      ['void_purchase', [wB, lot, 'Mistake']],
      ['archive_item', [wA, item.id, 'Lost']],
      ['archive_item', [wB, item.id, 'Lost']],
      ['allocate_lot', [wB, foreignLot, JSON.stringify([{ id: item.id, cost_pence: 10000 }])]],
    ] as [string, unknown[]][])
      await expect(rpc(name, args)).rejects.toThrow();
    await identity(userA);
    expect((await items(lot))[0].cost_pence).toBe(750);
    await expect(rpc('correct_purchase_price', [wA, foreignItem.id, 1])).rejects.toThrow();
    await db.exec('reset role; set role anon');
    for (const [name, args] of [
      ['correct_purchase_price', [wA, item.id, 1]],
      ['void_purchase', [wA, lot, 'Mistake']],
      ['archive_item', [wA, item.id, 'Lost']],
    ] as [string, unknown[]][])
      await expect(rpc(name, args)).rejects.toThrow(/permission denied/);
  });
});
