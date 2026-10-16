import { test, expect } from '@playwright/test';
import { DEMO_KEY } from '../../src/lib/demo';

test('LAN HTTP demo works in a genuinely insecure browser context', async ({ page, baseURL }) => {
  const url = new URL(baseURL!);
  test.skip(
    url.protocol !== 'http:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    'Run with PLAYWRIGHT_BASE_URL set to the local-network HTTP address.',
  );
  await page.goto('/');
  expect(
    await page.evaluate(() => ({
      secure: window.isSecureContext,
      uuid: typeof crypto.randomUUID,
      random: typeof crypto.getRandomValues,
    })),
  ).toEqual({ secure: false, uuid: 'undefined', random: 'function' });
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('heading', { name: 'Your closet, in control.' })).toBeVisible();
});

test('demo starts, persists and reloads when randomUUID is unavailable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window.crypto, 'randomUUID', { value: undefined });
  });
  await page.goto('/');
  expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe('undefined');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('heading', { name: 'Your closet, in control.' })).toBeVisible();
  const saved = await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY);
  expect(JSON.parse(saved!).items).toHaveLength(8);
  await page.reload();
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('heading', { name: 'Your closet, in control.' })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY)).toBe(saved);
  expect(errors).toEqual([]);
});

test('blocked localStorage getter gives a storage-specific error', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('Denied', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Browser storage for demo records is unavailable or blocked',
  );
});

test('readable but unwritable storage is detected before entering the demo', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Denied', 'SecurityError');
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Allow website storage in Safari settings',
  );
  await expect(page.getByRole('heading', { name: 'Your closet, in control.' })).toHaveCount(0);
});

test('a full store has a distinct error', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Browser storage for demo records is full',
  );
});

test('malformed saved data is preserved and is not reported as blocked storage', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate((key) => localStorage.setItem(key, '{broken'), DEMO_KEY);
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'Saved demo data is invalid. It has not been changed.',
  );
  expect(await page.evaluate((key) => localStorage.getItem(key), DEMO_KEY)).toBe('{broken');
});

test('unavailable crypto is reported as a compatibility error', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'crypto', { value: undefined });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'This browser cannot create demo IDs',
  );
});

test('blocked IndexedDB affects attachments but allows demo records', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore the local demo' }).click();
  await expect(page.getByRole('heading', { name: 'Your closet, in control.' })).toBeVisible();
  await page.getByRole('button', { name: 'Add Stock', exact: true }).click();
  await page.getByRole('button', { name: /^Add Single Item/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Purchase price', { exact: true }).fill('12.50');
  await dialog.locator('summary').filter({ hasText: 'More Details' }).click();
  await dialog.getByLabel('Item photograph', { exact: true }).setInputFiles('public/icon-192.png');
  await dialog.getByRole('button', { name: 'Save Item' }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Demo attachment storage is unavailable or blocked',
  );
  await dialog.getByLabel('Item photograph', { exact: true }).setInputFiles([]);
  await dialog.getByRole('button', { name: 'Save Item' }).click();
  await expect(dialog).not.toBeVisible();
});
