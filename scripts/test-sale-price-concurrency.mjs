import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// Use a fresh local test database dedicated to these synthetic fixtures.
const psql = process.env.SALE_PRICE_TEST_PSQL ?? 'psql';
const port = process.env.SALE_PRICE_TEST_DB_PORT ?? '55492';
assert.match(port, /^\d+$/);
const args = [
  '-XqAt',
  '-w',
  '-v',
  'ON_ERROR_STOP=1',
  '-h',
  '127.0.0.1',
  '-p',
  port,
  '-U',
  'postgres',
  '-d',
  'sale_price_concurrency_test',
];
const run = promisify(execFile);
const query = async (sql) =>
  (await run(psql, [...args, '-c', sql], { timeout: 20000 })).stdout.trim();
const user = '00000000-0000-4000-8000-000000000111';
const actor = `set local role authenticated; set local request.jwt.claim.sub = '${user}';`;
assert.equal(
  await query("select current_database() || ':' || host(inet_server_addr())"),
  'sale_price_concurrency_test:127.0.0.1',
);
assert.equal(
  await query("select count(*) from pg_namespace where nspname in ('private','auth','storage')"),
  '0',
  'Use a fresh disposable database.',
);
await query(`
  do $$ begin
    if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  end $$;
  create schema auth;
  create table auth.users(id uuid primary key);
  insert into auth.users values('${user}');
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create schema storage;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
`);
const migrations = new URL('../supabase/migrations/', import.meta.url);
for (const migration of (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort())
  await run(psql, [...args, '-f', fileURLToPath(new URL(migration, migrations))], {
    timeout: 20000,
  });

const workspace = await query(
  `begin; ${actor} select public.create_workspace('Synthetic lock tests'); commit;`,
);
async function sale() {
  const lot = await query(`begin; ${actor} select public.create_purchase('${workspace}',
    '{"title":"Synthetic trousers","purchased_on":"2026-12-01","purchase_pence":614,"additional_pence":0,"count":1}');
    commit;`);
  const item = await query(`select id from public.inventory_items where lot_id='${lot}'`);
  return query(`begin; ${actor} select public.record_sale('${workspace}',
    '{"item_id":"${item}","gross_pence":2000,"shipping_pence":0,"fees_pence":0,"packaging_pence":0,"other_pence":0,"channel":"Vinted","sold_on":"2026-12-01"}');
    commit;`);
}

const correct = (id, price = 2400) =>
  `select public.correct_sale_price('${workspace}','${id}',2000,${price});`;
const payout = (id) => `select public.record_payout('${workspace}','${id}','2026-12-02');`;
const cancel = (id) =>
  `select public.reverse_sale('${workspace}','${id}','2026-12-02','cancelled');`;
const competing = (name, sql) =>
  query(
    `set application_name='${name}'; set statement_timeout='8s'; begin; ${actor} ${sql} commit;`,
  ).then(
    () => '',
    (error) => error.stderr,
  );

async function waitForLock(name) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const blocked = await query(`select count(*) from pg_stat_activity
      where application_name='${name}' and cardinality(pg_blocking_pids(pid)) > 0`);
    if (blocked === '1') return;
    await delay(50);
  }
  assert.fail(`${name} never waited on another transaction's lock`);
}

async function whileUncommitted(sql, runCompetitors) {
  const session = spawn(psql, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    timeout: 20000,
  });
  const exited = new Promise((resolve, reject) => {
    session.once('error', reject);
    session.once('close', resolve);
  });
  session.stdin.on('error', () => {});
  session.stderr.setEncoding('utf8');
  session.stdout.setEncoding('utf8');
  let stdout = '';
  let stderr = '';
  session.stdout.on('data', (chunk) => (stdout += chunk));
  session.stderr.on('data', (chunk) => (stderr += chunk));
  session.stdin.write(`set statement_timeout='8s'; begin; ${actor} ${sql}\n\\echo LOCK_HELD\n`);
  try {
    for (let attempt = 0; attempt < 80 && !stdout.includes('LOCK_HELD'); attempt++) {
      assert.equal(session.exitCode, null, stderr);
      await delay(25);
    }
    assert.match(stdout, /LOCK_HELD/, stderr);
    const { names, results } = runCompetitors();
    await Promise.all(names.map(waitForLock));
    session.stdin.end('commit;\n');
    assert.equal(await exited, 0, stderr);
    return await Promise.all(results);
  } finally {
    if (session.exitCode === null) session.kill();
  }
}

function race(winner, challengers) {
  return whileUncommitted(winner, () => ({
    names: challengers.map(([name]) => name),
    results: challengers.map(([name, command]) => competing(name, command)),
  }));
}

async function result(id) {
  return JSON.parse(
    await query(`select json_build_array(s.state, s.payout_on, l.gross_pence,
      (select count(*) from public.audit_events where record_id=l.id and operation='UPDATE'))
    from public.sales s join public.sale_lines l on l.sale_id=s.id where s.id='${id}'`),
  );
}

const paid = await sale();
const [lateEdit, lateCancel] = await race(payout(paid), [
  ['late_edit', correct(paid)],
  ['late_cancel', cancel(paid)],
]);
assert.match(lateEdit, /Only completed sales awaiting payout can be edited/);
assert.match(lateCancel, /Paid sales require a full refund/);
assert.deepEqual(await result(paid), ['completed', '2026-12-02', 2000, 0]);

const cancelled = await sale();
const [editCancelled, payoutCancelled] = await race(cancel(cancelled), [
  ['edit_cancelled', correct(cancelled)],
  ['payout_cancelled', payout(cancelled)],
]);
assert.match(editCancelled, /Only completed sales awaiting payout can be edited/);
assert.match(payoutCancelled, /Sale unavailable or payout already recorded/);
assert.deepEqual(await result(cancelled), ['cancelled', null, 2000, 0]);

const corrected = await sale();
const [stale] = await race(correct(corrected), [['stale_price', correct(corrected, 2600)]]);
assert.match(stale, /This sale price has changed/);
assert.deepEqual(await result(corrected), ['completed', null, 2400, 1]);

for (const [command, finalState, payoutOn] of [
  [payout, 'completed', '2026-12-02'],
  [cancel, 'cancelled', null],
]) {
  const id = await sale();
  assert.deepEqual(await race(correct(id), [['after_correction', command(id)]]), ['']);
  assert.deepEqual(await result(id), [finalState, payoutOn, 2400, 1]);
}
console.log(
  'Five independent PostgreSQL races passed, including both orders and stale corrections.',
);
