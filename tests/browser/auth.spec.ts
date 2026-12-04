import { test, expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { examplePurchase } from '../../src/app/design-preview/fixtures';
test.use({ serviceWorkers: 'block' });

// Every Supabase request is intercepted. No real account, email or financial record is touched.
const userId = '00000000-0000-4000-8000-000000000001';
const workspaceId = '00000000-0000-4000-8000-000000000002';
const invitedWorkspace = '00000000-0000-4000-8000-000000000003';
const invitationId = '00000000-0000-4000-8000-000000000004';
async function fixture(page: Page, options: { fresh?: boolean; secureChange?: boolean } = {}) {
  let signedIn = false,
    accepted = false,
    created = false,
    verified = false;
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const user = {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'helper@example.com',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'google', providers: ['google', 'email'] },
    user_metadata: {},
    identities: [],
    created_at: new Date().toISOString(),
  };
  const jwt = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: userId, email: user.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) })).toString('base64url')}.fixture-signature`;
  await page.context().route('**/*', async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (!url.pathname.startsWith('/auth/v1/') && !url.pathname.startsWith('/rest/v1/')) {
      if (url.origin !== new URL(test.info().project.use.baseURL ?? 'http://localhost:3000').origin)
        return route.abort();
      return route.continue();
    }
    const body = request.postDataJSON() as Record<string, unknown> | null;
    calls.push({ path: url.pathname, body: body ?? {} });
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: {
          'x-supabase-api-version': '2024-01-01',
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'x-supabase-api-version',
        },
        body: JSON.stringify(data),
      });
    if (url.pathname.endsWith('/authorize'))
      return route.fulfill({ contentType: 'text/html', body: '<p>Mock Google authorization</p>' });
    if (url.pathname.endsWith('/token')) {
      if (body?.password === 'wrong')
        return json({ msg: 'Invalid login credentials', code: 'invalid_credentials' }, 400);
      signedIn = true;
      return json({
        access_token: jwt,
        refresh_token: 'fixture-refresh-token',
        token_type: 'bearer',
        expires_in: 3600,
        user,
      });
    }
    if (url.pathname.endsWith('/logout')) {
      signedIn = false;
      return json({});
    }
    if (url.pathname.endsWith('/reauthenticate')) {
      verified = true;
      return json({});
    }
    if (url.pathname.endsWith('/user')) {
      if (!signedIn) return json({ msg: 'No session', code: 'session_not_found' }, 401);
      if (
        request.method() === 'PUT' &&
        options.secureChange &&
        (!verified || body?.nonce !== '123456')
      )
        return json({ msg: 'Reauthentication required', code: 'reauthentication_needed' }, 400);
      return json(user);
    }
    if (url.pathname.startsWith('/auth/v1/')) return json({});
    if (url.pathname.endsWith('/rpc/accept_invitation')) {
      accepted = true;
      return json(invitedWorkspace);
    }
    if (url.pathname.endsWith('/rpc/create_workspace')) {
      created = true;
      return json(workspaceId);
    }
    if (url.pathname.endsWith('/workspace_invitations'))
      return json(accepted ? [] : [{ id: invitationId, workspace_id: invitedWorkspace }]);
    if (url.pathname.endsWith('/workspace_members')) {
      if (!url.searchParams.has('user_id'))
        return json([{ workspace_id: workspaceId, user_id: userId, role: 'owner' }]);
      return json([
        ...(!options.fresh || created
          ? [
              {
                workspace_id: workspaceId,
                role: 'owner',
                workspaces: { id: workspaceId, name: 'Existing HaloCloset' },
              },
            ]
          : []),
        ...(accepted
          ? [
              {
                workspace_id: invitedWorkspace,
                role: 'member',
                workspaces: { id: invitedWorkspace, name: 'Friend HaloCloset' },
              },
            ]
          : []),
      ]);
    }
    return json([]);
  });
  return calls;
}
async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('helper@example.com');
  await page.getByLabel('Password', { exact: true }).fill('fixture password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('switching Overview periods uses the loaded snapshot without Supabase calls', async ({
  page,
}) => {
  const calls = await fixture(page);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Overall profit' })).toBeVisible();
  expect(calls.some(({ path }) => path.startsWith('/rest/v1/'))).toBe(true);
  const count = calls.length;
  const commands: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/command') commands.push(request.method());
  });
  const selector = page.getByRole('group', { name: 'Overview period' });
  for (const name of ['This month', 'This year', 'All time']) {
    const button = selector.getByRole('button', { name });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  expect(calls).toHaveLength(count);
  expect(commands).toEqual([]);
});
async function more(page: Page, info: TestInfo) {
  const nav = page.getByRole('navigation', {
    name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
    exact: true,
  });
  await nav.getByRole('button', { name: 'More', exact: true }).click();
}
async function settings(page: Page, info: TestInfo, destination = 'Workspace settings') {
  await more(page, info);
  await page
    .getByRole('main')
    .getByRole('button', { name: new RegExp('^' + destination) })
    .click();
}
for (const theme of ['light', 'dark'])
  test(`auth methods, accessible controls and mobile layout (${theme})`, async ({ page }, info) => {
    await fixture(page);
    await page.addInitScript((value) => localStorage.setItem('halocloset-theme', value), theme);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0);
    await expect(page.locator('.auth-controls')).not.toContainText(/Google/i);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.getByRole('button', { name: 'Password', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
    await expect(page.getByText('New here?', { exact: false })).toContainText(
      'Use a verified email link, then set a password in Account & security.',
    );
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    await expect(page.getByRole('button', { name: /sign up|register/i })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `test-results/${info.project.name}-auth-${theme}.png`,
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Email link', exact: true }).click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
  });
test('password login, persisted cookie session, account change and logout', async ({
  page,
}, info) => {
  const calls = await fixture(page);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await settings(page, info, 'Account & security');
  await page.getByRole('button', { name: 'Set or change password' }).click();
  await page.getByLabel('New password', { exact: true }).fill('another fixture password');
  await page.getByLabel('Confirm new password').fill('another fixture password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Password saved' })).toBeVisible();
  expect(calls.filter((c) => c.path.endsWith('/user') && c.body.password)).toHaveLength(1);
  await more(page, info);
  await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByText('Existing HaloCloset', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});
test('secure password change requests and submits a reauthentication code', async ({
  page,
}, info) => {
  const calls = await fixture(page, { secureChange: true });
  await login(page);
  await settings(page, info, 'Account & security');
  await page.getByRole('button', { name: 'Set or change password' }).click();
  await page.getByLabel('New password', { exact: true }).fill('another fixture password');
  await page.getByLabel('Confirm new password').fill('another fixture password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByLabel('Email verification code')).toBeVisible();
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Email verification code').fill('123456');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Password saved' })).toBeVisible();
  expect(calls.some((c) => c.body.nonce === '123456')).toBe(true);
});
test('new user creates her own workspace; existing user accepts invitation into the invited workspace', async ({
  page,
}, info) => {
  const calls = await fixture(page, { fresh: true });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Make this space yours.' })).toBeVisible();
  await page.getByLabel('Business name').fill('Friend HaloCloset');
  await page.getByRole('button', { name: 'Create workspace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await settings(page, info);
  await expect(page.getByRole('button', { name: 'Invite member' })).toBeVisible();
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(page.getByLabel('Switch workspace')).toHaveValue(invitedWorkspace);
  await settings(page, info);
  await expect(page.getByLabel('Active workspace')).toHaveValue(invitedWorkspace);
  await expect(page.getByRole('button', { name: 'Invite member' })).toHaveCount(0);
  expect(calls.some((c) => c.body.p_invitation === invitationId)).toBe(true);
  expect(calls.filter((c) => c.path.includes('/rpc/')).map((c) => c.path)).toEqual([
    '/rest/v1/rpc/create_workspace',
    '/rest/v1/rpc/accept_invitation',
  ]);
});
test('workspace switch reloads the selected workspace in both directions', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop',
    'The existing workspace switch is in the desktop sidebar.',
  );
  await fixture(page);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await settings(page, info);
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  const workspace = page.getByLabel('Switch workspace');
  await expect(workspace).toHaveValue(invitedWorkspace);

  for (const workspaceIdToLoad of [workspaceId, invitedWorkspace]) {
    const request = page.waitForRequest((entry) => {
      const url = new URL(entry.url());
      return (
        url.pathname === '/rest/v1/inventory_items' &&
        url.searchParams.get('workspace_id') === `eq.${workspaceIdToLoad}`
      );
    });
    await workspace.selectOption(workspaceIdToLoad);
    await request;
    await expect(workspace).toHaveValue(workspaceIdToLoad);
    await expect(workspace).toBeEnabled();
    await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  }
});
test('Home, Reports and Self Assessment isolate figures during workspace switches and failed loads', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00Z'));
  await fixture(page);
  await page.route('**/rest/v1/{purchase_lots,inventory_items}?*', async (route) => {
    const url = new URL(route.request().url());
    const first = url.searchParams.get('workspace_id') === `eq.${workspaceId}`;
    const { lot, item } = examplePurchase(
      first ? 'switch-stock-first' : 'switch-stock-second',
      first ? 'First synthetic workspace coat' : 'Second synthetic workspace jacket',
      first ? 1350 : 2750,
      '2026-10-01',
      'reserved',
    );
    await route.fulfill({
      json: [
        {
          ...(url.pathname.endsWith('/purchase_lots') ? lot : item),
          workspace_id: first ? workspaceId : invitedWorkspace,
        },
      ],
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  let hold = false;
  let fail = false;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/rest/v1/expenses?*', async (route) => {
    const scope = new URL(route.request().url()).searchParams.get('workspace_id');
    if (scope === `eq.${workspaceId}` && hold) await gate;
    if (scope === `eq.${workspaceId}` && fail) {
      await route.fulfill({
        status: 500,
        json: { message: 'Synthetic workspace load failed' },
        headers: { 'access-control-allow-origin': '*' },
      });
      return;
    }
    await route.fulfill({
      json: [
        {
          id: 'fixture-expense',
          workspace_id: scope === `eq.${workspaceId}` ? workspaceId : invitedWorkspace,
          title: 'Sample expense',
          spent_on: '2026-11-02',
          amount_pence: scope === `eq.${workspaceId}` ? 1100 : 2200,
          created_at: '2026-11-02T12:00:00Z',
        },
      ],
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  const profit = page.getByRole('region', { name: 'Overall profit', exact: true });
  await login(page);
  await expect(profit).toContainText('−£11.00');
  await settings(page, info);
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(profit).toContainText('−£22.00');
  const openMore = () =>
    page
      .getByRole('navigation', {
        name: info.project.name === 'desktop' ? 'Main navigation' : 'Mobile navigation',
      })
      .getByRole('button', { name: 'More', exact: true })
      .click();
  const openAssessment = async () => {
    await openMore();
    await page
      .getByRole('main')
      .getByRole('button', { name: /^Self Assessment/ })
      .click();
  };
  const openReports = async () => {
    await openMore();
    await page
      .getByRole('main')
      .getByRole('button', { name: /^Reports/ })
      .click();
    await page.getByRole('combobox', { name: 'Report period' }).selectOption('all');
  };
  await openReports();
  const report = page.getByRole('region', { name: 'Period summary' });
  const insights = page.getByRole('region', { name: 'Business insights' });
  const stock = insights.locator('details').filter({
    has: page.getByText('Current stock insights', { exact: true }),
  });
  await expect(report.getByRole('definition').last()).toHaveText('−£22.00');
  await stock.locator(':scope > summary').click();
  await expect(stock.getByRole('definition')).toHaveText(['1', '£27.50']);
  await openAssessment();
  const assessment = page.getByRole('region', { name: 'Provisional business loss before tax' });
  const assessmentExport = page.getByRole('link', { name: 'Download annual summary CSV' });
  await expect(assessment).toContainText('−£49.50');
  if (info.project.name !== 'desktop') await settings(page, info);
  hold = true;
  fail = true;
  await page
    .getByLabel(info.project.name === 'desktop' ? 'Switch workspace' : 'Active workspace')
    .selectOption(workspaceId);
  await expect(page.getByRole('heading', { name: 'Switching workspace' })).toBeVisible();
  await expect(profit).toHaveCount(0);
  await expect(report).toHaveCount(0);
  await expect(insights).toHaveCount(0);
  await expect(assessment).toHaveCount(0);
  await expect(assessmentExport).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Monthly financial summary/ })).toHaveCount(0);
  await expect(page.getByText('−£22.00', { exact: true })).toHaveCount(0);
  release();
  await expect(page.getByRole('heading', { name: 'Workspace unavailable' })).toBeVisible();
  await expect(profit).toHaveCount(0);
  await expect(report).toHaveCount(0);
  await expect(insights).toHaveCount(0);
  await expect(assessment).toHaveCount(0);
  await expect(assessmentExport).toHaveCount(0);
  hold = false;
  fail = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(profit).toContainText('−£11.00');
  await expect(page.getByText('−£22.00', { exact: true })).toHaveCount(0);
  await openReports();
  await expect(report.getByRole('definition').last()).toHaveText('−£11.00');
  await stock.locator(':scope > summary').click();
  await expect(stock.getByRole('definition')).toHaveText(['1', '£13.50']);
  await openAssessment();
  await expect(assessment).toContainText('−£24.50');
  await expect(page.getByText('−£49.50', { exact: true })).toHaveCount(0);
});

test('signing out clears private account state in another open tab', async ({
  page,
  context,
}, info) => {
  await fixture(page);
  await login(page);
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await more(page, info);
  await page.getByRole('main').getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(other.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(other.getByLabel('Switch workspace')).toHaveCount(0);
  await other.close();
});
test('password recovery destination opens account security before workspace onboarding', async ({
  page,
}) => {
  await fixture(page, { fresh: true });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Make this space yours.' })).toBeVisible();
  await page.goto('/?account=password');
  await expect(page.getByRole('heading', { name: 'Account security' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create workspace', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Set or change password' }).click();
  await page.getByLabel('New password', { exact: true }).fill('another fixture password');
  await page.getByLabel('Confirm new password').fill('different fixture password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'do not match' })).toBeVisible();
  await page.getByLabel('Confirm new password').fill('another fixture password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Password saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue to workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Make this space yours.' })).toBeVisible();
});
test('password recovery and magic-link emails use the preserved callback', async ({ page }) => {
  const calls = await fixture(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address', { exact: true }).fill('helper@example.com');
  await page.getByRole('button', { name: 'Send password reset link' }).click();
  await expect(page.getByRole('status')).toContainText('If an account exists');
  await page.getByRole('button', { name: 'Email link', exact: true }).click();
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('status')).toContainText('Check your inbox');
  expect(calls.some((c) => c.path.endsWith('/recover'))).toBe(true);
  expect(calls.some((c) => c.path.endsWith('/otp'))).toBe(true);
});
test('invalid password stays signed out with email sign-in available', async ({ page }) => {
  const calls = await fixture(page);
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('helper@example.com');
  await page.getByLabel('Password', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Invalid login credentials' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toHaveCount(0);
  await expect(page.getByLabel('Switch workspace')).toHaveCount(0);
  expect(calls.some((c) => c.path.endsWith('/authorize'))).toBe(false);
});
