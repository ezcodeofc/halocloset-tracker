import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

// Run against each build with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55391.
const [target, mode, layout = 'desktop'] = process.argv.slice(2);
const app = new URL(target);
if (app.origin !== 'http://localhost:' + app.port || !['baseline', 'hotfix'].includes(mode))
  throw Error('Provide a localhost application URL and baseline or hotfix.');
const width = layout === 'mobile' ? 390 : 1440;
const screenshotDir = process.env.HALO_EGRESS_SCREENSHOTS;
const mock = 'http://127.0.0.1:55391';
const workspace = '10000000-0000-4000-8000-000000000001';
const otherWorkspace = '10000000-0000-4000-8000-000000000002';
const user = {
  id: '20000000-0000-4000-8000-000000000001',
  email: 'egress-fixture@example.invalid',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
};
const date = '2026-11-29';
const created = date + 'T12:00:00Z';
const jwtPart = (object) => Buffer.from(JSON.stringify(object)).toString('base64url');
const receipt = Buffer.from('%PDF-1.4\nSynthetic evidence for the local upload check.\n%%EOF\n');
const tables = { purchase_lots: [], inventory_items: [], sale_lines: [], sales: [], expenses: [] };
const objects = new Map();
const uploads = [];
const tokens = new Map();
let signedIn = false;
let role = 'owner';
let failUpload = false;
let counts;
let lastActivity = Date.now();
let pending = 0;

function purchase(data, id = randomUUID(), space = workspace) {
  tables.purchase_lots.unshift({
    id,
    workspace_id: space,
    title: data.title,
    purchased_on: date,
    source: 'Fixture',
    purchase_pence: data.purchase_pence,
    additional_pence: 0,
    created_at: created,
    photo_path: data.photo_path,
    receipt_path: data.receipt_path ?? null,
  });
  const item = {
    id: randomUUID(),
    workspace_id: space,
    lot_id: id,
    title: data.title,
    brand: '',
    category: 'Outerwear',
    size: 'M',
    sku: '',
    notes: '',
    cost_pence: data.purchase_pence,
    listing_pence: null,
    status: 'in_stock',
    created_at: created,
    photo_path: data.photo_path,
  };
  tables.inventory_items.unshift(item);
  return item;
}

function sale(item, data) {
  const id = randomUUID();
  item.status = 'sold';
  tables.sales.unshift({
    id,
    workspace_id: workspace,
    channel: 'Vinted',
    sold_on: date,
    payout_on: null,
    reference: '',
    notes: '',
    state: 'completed',
    reversed_on: null,
    created_at: created,
  });
  tables.sale_lines.unshift({
    id: randomUUID(),
    sale_id: id,
    item_id: item.id,
    workspace_id: workspace,
    gross_pence: data.gross_pence,
    cost_pence: item.cost_pence,
    shipping_pence: 0,
    fees_pence: 0,
    packaging_pence: 0,
    other_pence: 0,
  });
  return id;
}

async function handle(request, response) {
  const url = new URL(request.url, mock);
  const path = url.pathname;
  response.setHeader('Access-Control-Allow-Origin', app.origin);
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  response.setHeader(
    'Access-Control-Allow-Headers',
    request.headers['access-control-request-headers'] ?? '*',
  );
  response.setHeader('Timing-Allow-Origin', app.origin);
  if (request.method === 'OPTIONS') return response.writeHead(204).end();
  const body = Buffer.concat(await Array.fromAsync(request));
  function json(value, status = 200) {
    const payload = Buffer.from(JSON.stringify(value));
    if (path.startsWith('/rest/v1/')) {
      counts.dbRequests++;
      counts.dbBodyBytes += payload.length;
    }
    if (path.startsWith('/auth/v1/')) counts.authRequests++;
    response
      .writeHead(status, {
        'Content-Type': 'application/json',
        'Content-Length': payload.length,
        'Cache-Control': 'no-store',
      })
      .end(payload);
  }
  if (path === '/auth/v1/token') {
    signedIn = true;
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = [
      jwtPart({ alg: 'HS256' }),
      jwtPart({ sub: user.id, exp, session_id: randomUUID() }),
      'fixture',
    ].join('.');
    return json({ access_token: token, refresh_token: 'fixture-refresh', expires_in: 3600, user });
  }
  if (path === '/auth/v1/logout') {
    signedIn = false;
    return json({});
  }
  if (!signedIn && !path.startsWith('/storage/v1/object/sign/'))
    return json({ message: 'No fixture session' }, 401);
  if (path === '/auth/v1/user') return json(user);
  if (path === '/rest/v1/workspace_members' && url.searchParams.has('user_id'))
    return json([
      { workspace_id: workspace, role, workspaces: { id: workspace, name: 'Egress fixture' } },
      {
        workspace_id: otherWorkspace,
        role: 'owner',
        workspaces: { id: otherWorkspace, name: 'Other fixture' },
      },
    ]);
  const space = url.searchParams.get('workspace_id')?.slice(3);
  if (path === '/rest/v1/workspace_members')
    return json([
      { workspace_id: space, user_id: user.id, role: space === workspace ? role : 'owner' },
    ]);
  if (path === '/rest/v1/workspace_invitations') return json([]);
  if (path === '/rest/v1/rpc/create_purchase') {
    const item = purchase(JSON.parse(body).p_data);
    item.created_at = new Date().toISOString();
    return json(item.lot_id);
  }
  if (path === '/rest/v1/rpc/record_sale') {
    const data = JSON.parse(body).p_data;
    return json(
      sale(
        tables.inventory_items.find((item) => item.id === data.item_id),
        data,
      ),
    );
  }
  if (path === '/rest/v1/rpc/edit_item') {
    const data = JSON.parse(body).p_data;
    Object.assign(
      tables.inventory_items.find((item) => item.id === data.id),
      data,
    );
    return json(data.id);
  }
  if (path.startsWith('/rest/v1/'))
    return json(tables[path.split('/').at(-1)].filter((row) => row.workspace_id === space));
  if (path.startsWith('/storage/v1/object/sign/tracker-private/')) {
    const key = decodeURIComponent(path.slice('/storage/v1/object/sign/tracker-private/'.length));
    if (request.method === 'POST') {
      counts.signRequests++;
      if (!signedIn || !objects.has(key)) return json({ message: 'Missing fixture object' }, 404);
      expect(JSON.parse(body).expiresIn).toBe(600);
      const token = randomUUID();
      tokens.set(token, key);
      return json({ signedURL: '/object/sign/tracker-private/' + key + '?token=' + token });
    }
    const object = objects.get(key);
    if (!object || tokens.get(url.searchParams.get('token')) !== key) return json({}, 404);
    response.writeHead(200, {
      'Content-Type': object.type,
      'Content-Length': object.bytes.length,
      'Cache-Control': 'private, max-age=600',
    });
    return response.end(object.bytes, () => {
      counts.imageRequests++;
      counts.imageBodyBytes += object.bytes.length;
    });
  }
  if (path.startsWith('/storage/v1/object/tracker-private/') && request.method === 'POST') {
    if (failUpload) return json({ message: 'Synthetic upload failure' }, 500);
    const form = await new Response(new Uint8Array(body), {
      headers: { 'Content-Type': request.headers['content-type'] },
    }).formData();
    const file = form.get('');
    const key = decodeURIComponent(path.slice('/storage/v1/object/tracker-private/'.length));
    const object = { bytes: Buffer.from(await file.arrayBuffer()), type: file.type };
    objects.set(key, object);
    uploads.push(object);
    return json({ Key: 'tracker-private/' + key });
  }
  return json({ message: 'Unexpected fixture path ' + path }, 404);
}

const server = createServer((request, response) => {
  lastActivity = Date.now();
  pending++;
  response.once('close', () => {
    pending--;
    lastActivity = Date.now();
  });
  handle(request, response).catch((error) => {
    console.error(error);
    response.writeHead(500).end();
  });
});
await new Promise((resolve, reject) =>
  server.once('error', reject).listen(55391, '127.0.0.1', resolve),
);
let browser;
const results = [];
const newCounts = () => ({
  imageRequests: 0,
  imageBodyBytes: 0,
  signRequests: 0,
  dbRequests: 0,
  dbBodyBytes: 0,
  authRequests: 0,
});
counts = newCounts();

try {
  browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({
    viewport: { width, height: layout === 'mobile' ? 844 : 1000 },
    serviceWorkers: 'block',
  });
  // Leave browser HTTP caching enabled. There is no Playwright routing or live backend.
  const fixturePhoto = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 3000;
      canvas.height = 2200;
      const context = canvas.getContext('2d');
      const pixels = context.createImageData(canvas.width, canvas.height);
      let seed = 862314;
      for (let offset = 0; offset < pixels.data.length; offset += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const x = (offset / 4) % canvas.width;
        const y = Math.floor(offset / 4 / canvas.width);
        const seam = (x % 450 < 4 ? 54 : 0) + (y % 360 < 5 ? 26 : 0);
        const weave = (seed >>> 26) + (x % 4) * 5 + (y % 4) * 4;
        pixels.data[offset] = 31 + weave + seam;
        pixels.data[offset + 1] = 54 + weave + seam;
        pixels.data[offset + 2] = 102 + weave + seam;
        pixels.data[offset + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.97).split(',')[1];
    }),
    'base64',
  );
  for (let n = 36; n >= 1; n--) {
    const title = 'Fixture coat ' + String(n).padStart(2, '0');
    const key = workspace + '/legacy-' + n + '.jpg';
    objects.set(key, { bytes: fixturePhoto, type: 'image/jpeg' });
    const item = purchase({ title, photo_path: key, purchase_pence: 500 });
    item.created_at = new Date(Date.parse(created) + (37 - n) * 1000).toISOString();
    if (n >= 31) sale(item, { gross_pence: 1800 });
  }
  const otherPath = otherWorkspace + '/other-coat.jpg';
  objects.set(otherPath, { bytes: fixturePhoto, type: 'image/jpeg' });
  purchase(
    { title: 'Other coat', photo_path: otherPath, purchase_pence: 500 },
    randomUUID(),
    otherWorkspace,
  );
  const navigation = page.getByRole('navigation', {
    name: layout === 'mobile' ? 'Mobile navigation' : 'Main navigation',
  });
  const go = async (name) => {
    await navigation.getByRole('button', { name, exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
  };
  const add = () =>
    layout === 'mobile'
      ? go('Add')
      : page.getByRole('button', { name: 'Add Stock', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  const home = page.getByRole('heading', { name: /^(Overview|Your closet, in control\.)$/ });
  const cards = page.locator('.simple-stock .item-card');
  let redesigned = false;
  const editFirst = () =>
    cards
      .first()
      .locator(redesigned ? '.item-title' : '.photo-button')
      .click();
  const topPhoto = () =>
    expect
      .poll(() =>
        cards
          .first()
          .locator('img')
          .evaluateAll((images) => images[0]?.naturalWidth ?? 0),
      )
      .toBeGreaterThan(0);
  async function capture(name) {
    if (!screenshotDir || mode !== 'hotfix') return;
    await mkdir(screenshotDir, { recursive: true });
    for (const theme of ['light', 'dark']) {
      await page.evaluate((newValue) => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'halocloset-theme', newValue }));
      }, theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.screenshot({
        path: join(screenshotDir, layout + '-' + theme + '-' + name + '.png'),
        animations: 'disabled',
      });
    }
  }
  const settle = () => expect.poll(() => !pending && Date.now() - lastActivity >= 650).toBe(true);
  async function phase(name, action) {
    counts = newCounts();
    lastActivity = Date.now();
    await page.evaluate(() => performance.clearResourceTimings());
    await action();
    await settle();
    const browserTiming = await page.evaluate(() => {
      const entries = performance.getEntriesByType('resource');
      return {
        imageCacheHits: entries.filter(
          (entry) =>
            entry.initiatorType === 'img' &&
            entry.name.includes('/storage/v1/object/sign/') &&
            entry.transferSize === 0,
        ).length,
        appCommandRequests: entries.filter(
          (entry) => new URL(entry.name).pathname === '/api/command',
        ).length,
      };
    });
    results.push({ name, ...counts, ...browserTiming });
  }
  await phase('Home / fresh context', async () => {
    await page.goto(app.href);
    await page.getByLabel('Email address', { exact: true }).fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill('fixture password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(home).toBeVisible();
    redesigned = (await page.locator('.overview-screen').count()) > 0;
  });
  await phase('Stock / first open', async () => {
    await go('Stock');
    await expect(cards).toHaveCount(30);
    await topPhoto();
  });
  await capture('stock');
  await phase('Stock / one viewport scroll', async () => {
    await page.evaluate(() => window.scrollBy(0, innerHeight));
  });
  await phase('Sales / first open', async () => {
    await go('Sales');
    if (redesigned) await expect(page.locator('.sales-row img').first()).toBeVisible();
  });
  await capture('sales');
  await phase('Stock / reopen', async () => {
    await go('Stock');
    await topPhoto();
  });
  await phase('Sales / reopen', () => go('Sales'));
  await phase('Stock / reopen again', async () => {
    await go('Stock');
    await topPhoto();
  });
  await phase('Item details', async () => {
    const cardUrl = await cards.first().locator('img').getAttribute('src');
    await editFirst();
    await expect(dialog.getByRole('heading', { name: 'Edit item' })).toBeVisible();
    if (redesigned) {
      const saved = dialog.locator('.stock-attachment-preview img');
      await expect
        .poll(() => saved.evaluateAll((images) => images[0]?.naturalWidth ?? 0))
        .toBeGreaterThan(0);
      if (mode === 'hotfix') await expect(saved).toHaveAttribute('src', cardUrl);
      await capture('stock-attachment');
    }
    await page.keyboard.press('Escape');
  });
  if (redesigned) {
    await go('Sales');
    await expect(page.locator('.sales-row img').first()).toBeVisible();
    await settle();
    await phase('Sale details', async () => {
      const rowUrl = await page.locator('.sales-row img').first().getAttribute('src');
      await page.locator('.sales-row-button').first().click();
      const photo = dialog.locator('.sales-photo img').first();
      await expect(photo).toBeVisible();
      if (mode === 'hotfix') await expect(photo).toHaveAttribute('src', rowUrl);
      await capture('sale-details');
      await page.keyboard.press('Escape');
    });
    await phase('Sale picker', async () => {
      if (layout === 'mobile') {
        await go('Add');
        await dialog.getByRole('button', { name: /^Record Sale/ }).click();
      } else {
        await page.getByRole('button', { name: 'Record Sale', exact: true }).click();
      }
      await expect(dialog.locator('.picker-item img').first()).toBeVisible();
      await capture('sale-picker');
      await page.keyboard.press('Escape');
    });
    await go('Stock');
    await topPhoto();
    await settle();
  }
  await phase('Browser focus', async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => counts.dbRequests).toBeGreaterThanOrEqual(8);
  });
  await phase('Add Stock / gallery', async () => {
    await add();
    await page.getByRole('button', { name: /^Add Single Item/ }).click();
    await dialog.getByLabel('Item name', { exact: true }).fill('New fixture coat');
    await dialog.getByLabel('Purchase price', { exact: true }).fill('5.00');
    await dialog.getByLabel('Item photograph', { exact: true }).setInputFiles({
      name: 'fixture.jpg',
      mimeType: 'image/jpeg',
      buffer: fixturePhoto,
    });
    await dialog.getByRole('button', { name: 'Save Item' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(cards).toHaveCount(31);
  });
  const original = uploads[0];
  const newPhoto = page.getByRole('img', { name: 'New fixture coat' });
  await newPhoto.scrollIntoViewIfNeeded();
  await expect
    .poll(() => newPhoto.evaluate((image) => image.naturalWidth))
    .toBe(mode === 'hotfix' ? 1200 : 3000);
  if (mode === 'hotfix') expect(original.bytes.length).toBeLessThan(fixturePhoto.length * 0.2);
  else expect(original.bytes.equals(fixturePhoto)).toBe(true);
  await phase('Record sale', async () => {
    await cards
      .filter({ hasText: 'New fixture coat' })
      .getByRole('button', { name: 'Mark Sold' })
      .click();
    await dialog.getByLabel('Sale price', { exact: true }).fill('18.00');
    await dialog.getByRole('button', { name: 'Confirm Sale' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByText(/Sale saved.*£13\.00 profit/)).toBeVisible();
  });
  if (mode === 'hotfix' && layout === 'desktop') {
    expect(results.find((p) => p.name === 'Stock / first open').signRequests).toBeLessThan(30);
    expect(results.filter((p) => p.name.includes('/ reopen')).map((p) => p.signRequests)).toEqual([
      0, 0, 0,
    ]);
    await go('Stock');
    await topPhoto();
    const oldUrl = await cards.first().locator('img').getAttribute('src');
    role = 'member';
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect
      .poll(() =>
        cards
          .first()
          .locator('img')
          .getAttribute('src', { timeout: 500 })
          .catch(() => null),
      )
      .not.toBe(oldUrl);
    await topPhoto();
    await editFirst();
    const orientation = Buffer.from(
      'ffe1002245786966000049492a0008000000010012010300010000000600000000000000',
      'hex',
    );
    await dialog.getByLabel('Camera for Item photograph').setInputFiles({
      name: 'captured.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.concat([fixturePhoto.subarray(0, 2), orientation, fixturePhoto.subarray(2)]),
    });
    failUpload = true;
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByText('Synthetic upload failure')).toBeVisible();
    await expect(dialog.getByText('captured.jpg')).toBeVisible();
    failUpload = false;
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).not.toBeVisible();
    await expect
      .poll(() =>
        cards
          .first()
          .locator('img')
          .evaluate((image) => [image.naturalWidth, image.naturalHeight]),
      )
      .toEqual([880, 1200]);
    expect(uploads.at(-1).bytes.length).toBeLessThan(fixturePhoto.length * 0.2);
    await page.getByLabel('Switch workspace').selectOption(otherWorkspace);
    await expect(home).toBeVisible();
    await go('Stock');
    await expect(page.getByRole('img', { name: 'Other coat' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Fixture coat 01' })).toHaveCount(0);
    await page.getByLabel('Switch workspace').selectOption(workspace);
    await expect(home).toBeVisible();
    await go('Stock');
    await topPhoto();
    await expect(page.getByRole('img', { name: 'Other coat' })).toHaveCount(0);
  }
  await phase('Add Bundle / receipt', async () => {
    await go('Stock');
    await add();
    await page.getByRole('button', { name: /^Add Bundle/ }).click();
    await dialog.getByLabel('Total purchase cost').fill('10.00');
    await dialog.getByLabel('Number of items').fill('2');
    await dialog.locator('summary').filter({ hasText: 'More Details' }).click();
    await dialog.getByLabel('Receipt (optional)').setInputFiles({
      name: 'synthetic.pdf',
      mimeType: 'application/pdf',
      buffer: receipt,
    });
    await dialog.getByRole('button', { name: 'Save Bundle' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole('link', { name: 'Receipt' })).toBeVisible();
  });
  expect(uploads.at(-1).bytes.equals(receipt)).toBe(true);
  if (mode === 'hotfix' && layout === 'desktop') {
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page.getByLabel('Email address', { exact: true })).toBeVisible();
    await expect(page.locator('img[src*="/storage/v1/"]')).toHaveCount(0);
  }
  console.log(
    JSON.stringify(
      {
        mode,
        layout,
        redesigned,
        inputBytes: fixturePhoto.length,
        uploadedPhotoBytes: original.bytes.length,
        receiptBytes: receipt.length,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
