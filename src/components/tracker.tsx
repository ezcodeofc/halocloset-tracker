'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  LayoutDashboard,
  Shirt,
  Package,
  ShoppingBag,
  ChartNoAxesCombined,
  Settings,
  Plus,
  Search,
  SlidersHorizontal,
  Grid2X2,
  List,
  ChevronDown,
  LogOut,
  Download,
  Wallet,
  Sparkles,
  Check,
  CircleHelp,
  MoreHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { browserClient, configured } from '@/lib/supabase/client';
import { loadSnapshot, loadWorkspaces, sendCommand } from '@/lib/data';
import { DEMO_KEY, demoCommand, emptyDemo, sampleDemo } from '@/lib/demo';
import { readDemoFile, clearDemoFiles } from '@/lib/demo-files';
import type { Snapshot, Workspace, Lot } from '@/lib/types';
import { statuses } from '@/lib/types';
import {
  gbp,
  totals,
  profit,
  costs,
  csv,
  taxYear,
  taxYearFor,
  inRange,
  reportMonths,
} from '@/lib/money';
import RecordForm, { type FormKind, labelStatus, today } from './forms';
import { ItemPhoto, Chart } from './visuals';
type Tab = 'overview' | 'inventory' | 'bundles' | 'sales' | 'reports' | 'settings';
const nav = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Shirt },
  { id: 'bundles', label: 'Purchases', icon: Package },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'reports', label: 'Reports', icon: ChartNoAxesCombined },
] as const;
function Wordmark() {
  return (
    <div className="brand">
      <span className="wordmark">
        halo<span>closet</span>
        <i />
      </span>
      <span className="brand-sub">TRACKER</span>
    </div>
  );
}
function Empty({
  title,
  description,
  action,
  label,
}: {
  title: string;
  description: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <div className="empty">
      <Package size={30} strokeWidth={1} />
      <h3>{title}</h3>
      <p>{description}</p>
      {action && (
        <button className="primary" onClick={action}>
          <Plus size={16} />
          {label}
        </button>
      )}
    </div>
  );
}
function Stat({
  label,
  value,
  detail,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <article className={`stat ${accent ? 'accent' : ''}`}>
      <div className="stat-label">
        {label}
        <span>{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
function FileLink({ path, demo, label }: { path: string | null; demo: boolean; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true,
      blobUrl = '';
    setUrl('');
    if (!path) return;
    if (demo) {
      readDemoFile(path)
        .then((blob) => {
          if (active && blob) {
            blobUrl = URL.createObjectURL(blob);
            setUrl(blobUrl);
          }
        })
        .catch(() => {});
    } else
      browserClient()
        .storage.from('tracker-private')
        .createSignedUrl(path, 600)
        .then(({ data }) => {
          if (active && data) setUrl(data.signedUrl);
        });
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [path, demo]);
  return path && url ? (
    <a className="text-link" href={url} target="_blank" rel="noreferrer">
      {label} <ArrowUpRight size={14} />
    </a>
  ) : null;
}
export default function Tracker() {
  const [mode, setMode] = useState<'loading' | 'auth' | 'workspace' | 'app'>('loading'),
    [demo, setDemo] = useState(false),
    [data, setData] = useState<Snapshot | null>(null),
    [workspaces, setWorkspaces] = useState<Workspace[]>([]),
    [tab, setTab] = useState<Tab>('overview'),
    [form, setForm] = useState<FormKind | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(''),
    [search, setSearch] = useState(''),
    [status, setStatus] = useState('all'),
    [view, setView] = useState<'grid' | 'list'>('grid'),
    [lotFilter, setLotFilter] = useState(''),
    [year, setYear] = useState(Number(today().slice(0, 4))),
    [start, setStart] = useState(`${today().slice(0, 4)}-01-01`),
    [end, setEnd] = useState(today().slice(0, 4) + '-12-31'),
    [invitations, setInvitations] = useState<{ id: string; workspace_id: string }[]>([]),
    [activeLot, setActiveLot] = useState<Lot | null>(null);
  const openForm = (f: FormKind) => {
    setError('');
    setForm(f);
  };
  const init = useCallback(async () => {
    if (!configured) {
      setMode('auth');
      return;
    }
    const db = browserClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) {
      setMode('auth');
      return;
    }
    setEmail(user.email ?? '');
    const ws = await loadWorkspaces();
    setWorkspaces(ws);
    const { data: inv, error: invError } = await db
      .from('workspace_invitations')
      .select('id,workspace_id')
      .eq('email', user.email?.toLowerCase())
      .is('accepted_at', null)
      .gt('expires_at', new Date().toISOString());
    if (invError) throw new Error(invError.message);
    setInvitations(inv ?? []);
    if (ws.length) {
      const next = await loadSnapshot(ws[0]);
      setData(next);
      setMode('app');
    } else setMode('workspace');
  }, []);
  useEffect(() => {
    init().catch((e) => {
      setError(e.message);
      setMode('auth');
    });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (new URLSearchParams(location.search).has('auth_error'))
      setError('The sign-in link expired or could not be verified. Request a new one.');
  }, [init]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function enterDemo() {
    setBusy(true);
    try {
      const stored = localStorage.getItem(DEMO_KEY);
      const next = stored ? JSON.parse(stored) : sampleDemo();
      setDemo(true);
      setData(next);
      setWorkspaces([next.workspace]);
      setMode('app');
      setEmail('Local demo');
      setTab('overview');
    } catch {
      setError('Browser storage is unavailable. Enable local storage to use the demo.');
    } finally {
      setBusy(false);
    }
  }
  async function save(action: string, payload: unknown) {
    if (!data) return;
    if (demo) {
      const next = demoCommand(data, action, payload);
      localStorage.setItem(DEMO_KEY, JSON.stringify(next));
      setData(next);
    } else {
      await sendCommand(action, data.workspace.id, payload);
      setData(await loadSnapshot(data.workspace));
    }
    setNotice(
      action === 'invite'
        ? 'Invitation created. Ask your collaborator to sign in.'
        : 'Record saved. Your workspace is up to date.',
    );
  }
  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await browserClient().auth.signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin + '/auth/callback' },
      });
      if (error) throw error;
      setNotice('Check your inbox for a sign-in link.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send sign-in email.');
    } finally {
      setBusy(false);
    }
  }
  async function createWorkspace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
      if (!name || name.length > 100)
        throw new Error('Enter a workspace name of up to 100 characters.');
      const { error } = await browserClient().rpc('create_workspace', { p_name: name });
      if (error) throw error;
      await init();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create workspace.');
    } finally {
      setBusy(false);
    }
  }
  async function accept(id: string) {
    setBusy(true);
    try {
      const { error } = await browserClient().rpc('accept_invitation', { p_invitation: id });
      if (error) throw error;
      await init();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept invitation.');
    } finally {
      setBusy(false);
    }
  }
  async function changeWorkspace(id: string) {
    setBusy(true);
    setActiveLot(null);
    try {
      const w = workspaces.find((w) => w.id === id)!;
      setData(await loadSnapshot(w));
      setTab('overview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Workspace could not load.');
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    setBusy(true);
    try {
      if (!demo) {
        const { error } = await browserClient().auth.signOut();
        if (error) throw error;
      }
      setData(null);
      setDemo(false);
      setWorkspaces([]);
      setInvitations([]);
      setMode('auth');
      setTab('overview');
      setError('');
      setNotice('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  }
  function go(t: Tab) {
    setTab(t);
    setSearch('');
    setLotFilter('');
    setStatus('all');
    setActiveLot(null);
  }
  function resetDemo(sample: boolean) {
    try {
      const next = sample ? sampleDemo() : emptyDemo();
      localStorage.setItem(DEMO_KEY, JSON.stringify(next));
      setData(next);
      setWorkspaces([next.workspace]);
      void clearDemoFiles().catch(() => {});
      setNotice(sample ? 'Sample demo restored.' : 'Demo cleared. Add your first local record.');
    } catch {
      setError('Browser storage is full. Clear demo attachments and try again.');
    }
  }
  const invitePanel = invitations.length > 0 && (
    <div className="panel invitation-panel">
      <h3>Workspace invitations</h3>
      {invitations.map((i) => (
        <div className="reconcile-row" key={i.id}>
          <span>Workspace {i.workspace_id.slice(0, 8)}…</span>
          <button className="secondary" disabled={busy} onClick={() => accept(i.id)}>
            Accept invitation
          </button>
        </div>
      ))}
    </div>
  );
  if (mode === 'loading')
    return (
      <main className="auth-page">
        <Wordmark />
        <p className="muted">Getting your workspace ready…</p>
      </main>
    );
  if (mode === 'auth')
    return (
      <main className="auth-layout">
        <section className="auth-story">
          <Wordmark />
          <span className="eyebrow">THE BUSINESS BEHIND YOUR BEST FINDS</span>
          <h1>
            Good taste.
            <br />
            Great margins.
          </h1>
          <p>A calmer way to keep track of your stock, sales and every little win.</p>
          <div className="auth-art">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="art-card">
              <Sparkles size={24} />
              <span>
                Make room for
                <br />
                <strong>what’s next.</strong>
              </span>
            </div>
          </div>
          <small>BUILT FOR THE BUSINESS OF SECONDHAND.</small>
        </section>
        <section className="auth-entry">
          <span className="tag">PRIVATE BETA</span>
          <h2>
            Your next chapter,
            <br />a little more organised.
          </h2>
          <p className="muted">Sign in to your private resale workspace.</p>
          <form onSubmit={signIn}>
            <label className="field">
              <span>Email address</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@halocloset.co.uk"
              />
            </label>
            <button className="primary" disabled={busy || !configured} type="submit">
              {busy ? 'Sending…' : 'Email me a sign-in link'}
              <ArrowRight size={18} />
            </button>
          </form>
          {!configured && (
            <p className="form-note">
              Supabase isn’t connected yet. Add your new tracker project’s URL and publishable key
              to .env.local to enable sign-in.
            </p>
          )}
          {process.env.NEXT_PUBLIC_ENABLE_DEMO !== 'false' && (
            <div className="demo-entry">
              <span>Take a look around first</span>
              <button className="secondary" onClick={enterDemo} disabled={busy}>
                Explore the local demo <ArrowRight size={16} />
              </button>
              <small>Clearly marked sample data. Stored only in this browser.</small>
            </div>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="success" role="status">
              {notice}
            </p>
          )}
          <p className="auth-foot">Your inventory. Your numbers. Your space.</p>
        </section>
      </main>
    );
  if (mode === 'workspace' || !data)
    return (
      <main className="auth-page">
        <Wordmark />
        <h1>Make this space yours.</h1>
        <p className="muted">Create a business workspace or accept an invitation.</p>
        {invitePanel}
        <form className="panel" onSubmit={createWorkspace}>
          <label className="field">
            <span>Business name</span>
            <input name="name" required maxLength={100} placeholder="HaloCloset" />
          </label>
          <button className="primary" disabled={busy}>
            Create workspace <ArrowRight size={16} />
          </button>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="text-link" onClick={signOut}>
          Sign out
        </button>
      </main>
    );
  const t = totals(data),
    filtered = data.items.filter(
      (i) =>
        (status === 'all' || i.status === status) &&
        (!lotFilter || i.lot_id === lotFilter) &&
        `${i.title} ${i.brand} ${i.sku} ${i.category} ${i.size}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  const recent = [...data.sales].sort(
    (a, b) => b.sold_on.localeCompare(a.sold_on) || b.created_at.localeCompare(a.created_at),
  );
  const report = totals(data, start, end);
  const purchaseCards = data.lots.filter((l) =>
    l.title.toLowerCase().includes(search.toLowerCase()),
  );
  function exportCSV(kind: 'items' | 'purchases' | 'sales' | 'expenses') {
    if (start > end) {
      setError('Start date must be on or before end date.');
      return;
    }
    let content = '';
    const pounds = (n: number) => (n / 100).toFixed(2);
    if (kind === 'items')
      content = csv(
        [
          'item_id',
          'title',
          'brand',
          'category',
          'size',
          'sku',
          'status',
          'lot_id',
          'purchase_date',
          'source',
          'allocated_cost_gbp',
          'intended_listing_gbp',
          'notes',
        ],
        data!.items
          .filter((i) =>
            inRange(data!.lots.find((l) => l.id === i.lot_id)!.purchased_on, start, end),
          )
          .map((i) => {
            const l = data!.lots.find((l) => l.id === i.lot_id)!;
            return [
              i.id,
              i.title,
              i.brand,
              i.category,
              i.size,
              i.sku,
              i.status,
              i.lot_id,
              l.purchased_on,
              l.source,
              pounds(i.cost_pence),
              i.listing_pence === null ? null : pounds(i.listing_pence),
              i.notes,
            ];
          }),
      );
    if (kind === 'purchases')
      content = csv(
        [
          'lot_id',
          'title',
          'purchased_on',
          'source',
          'purchase_gbp',
          'acquisition_gbp',
          'total_gbp',
          'item_count',
        ],
        data!.lots
          .filter((l) => inRange(l.purchased_on, start, end))
          .map((l) => [
            l.id,
            l.title,
            l.purchased_on,
            l.source,
            pounds(l.purchase_pence),
            pounds(l.additional_pence),
            pounds(l.purchase_pence + l.additional_pence),
            data!.items.filter((i) => i.lot_id === l.id).length,
          ]),
      );
    if (kind === 'sales')
      content = csv(
        [
          'sale_id',
          'item_id',
          'item_title',
          'sold_on',
          'payout_on',
          'channel',
          'reference',
          'state',
          'reversed_on',
          'gross_gbp',
          'cost_basis_gbp',
          'shipping_gbp',
          'fees_gbp',
          'packaging_gbp',
          'other_gbp',
          'original_item_profit_gbp',
          'net_payout_gbp',
          'full_refund_gbp',
          'notes',
        ],
        data!.lines
          .filter((l) => {
            const s = data!.sales.find((s) => s.id === l.sale_id)!;
            return (
              inRange(s.sold_on, start, end) ||
              inRange(s.payout_on, start, end) ||
              inRange(s.reversed_on, start, end)
            );
          })
          .map((l) => {
            const s = data!.sales.find((s) => s.id === l.sale_id)!;
            return [
              s.id,
              l.item_id,
              data!.items.find((i) => i.id === l.item_id)!.title,
              s.sold_on,
              s.payout_on,
              s.channel,
              s.reference,
              s.state,
              s.reversed_on,
              pounds(l.gross_pence),
              pounds(l.cost_pence),
              pounds(l.shipping_pence),
              pounds(l.fees_pence),
              pounds(l.packaging_pence),
              pounds(l.other_pence),
              pounds(profit(l)),
              s.payout_on ? pounds(l.gross_pence - l.fees_pence) : null,
              s.state === 'refunded' ? pounds(l.gross_pence) : null,
              s.notes,
            ];
          }),
      );
    if (kind === 'expenses')
      content = csv(
        ['expense_id', 'title', 'paid_on', 'amount_gbp', 'notes'],
        data!.expenses
          .filter((e) => inRange(e.spent_on, start, end))
          .map((e) => [e.id, e.title, e.spent_on, pounds(e.amount_pence), e.notes]),
      );
    download(`halocloset-${demo ? 'DEMO-' : ''}${kind}-${start}-${end}.csv`, content);
    setNotice(`${labelStatus(kind)} export downloaded.`);
  }
  function lotData(lot: Lot) {
    const items = data!.items.filter((i) => i.lot_id === lot.id),
      ids = new Set(items.map((i) => i.id)),
      lineIds = new Set(data!.lines.filter((l) => ids.has(l.item_id)).map((l) => l.sale_id));
    const subset = {
      ...data!,
      lots: [lot],
      items,
      lines: data!.lines.filter((l) => ids.has(l.item_id)),
      sales: data!.sales.filter((s) => lineIds.has(s.id)),
      expenses: [],
    };
    return { items, t: totals(subset) };
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Wordmark />
        <div className="workspace-switch">
          <div className="workspace-avatar">HC</div>
          <div>
            <small>YOUR WORKSPACE</small>
            <select
              aria-label="Switch workspace"
              value={data.workspace.id}
              disabled={busy || demo}
              onChange={(e) => changeWorkspace(e.target.value)}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <ChevronDown size={14} />
        </div>
        <div className="nav-label">YOUR BUSINESS</div>
        <nav aria-label="Main navigation">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => go(n.id)}
              className={tab === n.id ? 'active' : ''}
              aria-current={tab === n.id ? 'page' : undefined}
            >
              <n.icon size={19} strokeWidth={1.6} />
              <span>{n.label}</span>
              {n.id === 'inventory' && <small>{data.items.length}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="little-note">
            <Sparkles size={20} />
            <strong>Small finds. Big potential.</strong>
            <p>A little organisation goes a long way.</p>
          </div>
          <button className={tab === 'settings' ? 'active' : ''} onClick={() => go('settings')}>
            <Settings size={18} />
            Workspace settings
          </button>
          <div className="account">
            <div className="avatar">{demo ? 'D' : email.slice(0, 1).toUpperCase()}</div>
            <span>
              {demo ? 'Demo owner' : email}
              <small>{labelStatus(data.workspace.role)} · Private workspace</small>
            </span>
            <button className="icon-button" aria-label="Sign out" onClick={signOut} disabled={busy}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="breadcrumbs">
            Workspace <span>/</span>{' '}
            <strong>{nav.find((n) => n.id === tab)?.label ?? 'Settings'}</strong>
          </div>
          <div>
            <span className="private-tag">
              <span /> {demo ? 'LOCAL DEMO' : 'PRIVATE BETA'}
            </span>
            <button
              className="icon-button mobile-settings"
              aria-label="Workspace settings"
              onClick={() => go('settings')}
            >
              <Settings size={19} />
            </button>
            <span className="avatar desktop-avatar">
              {demo ? 'D' : email.slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            <span>
              <strong>Demo workspace</strong> · Illustrative data, saved only in this browser.
            </span>
            <button onClick={signOut}>
              Connect your business <ArrowRight size={14} />
            </button>
          </div>
        )}
        <main className="content" id="main-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {tab === 'overview'
                  ? 'A LITTLE MORE IN CONTROL'
                  : 'YOUR BUSINESS, BEAUTIFULLY ORGANISED'}
              </div>
              <h1>
                {tab === 'overview'
                  ? 'Your business, at a glance.'
                  : tab === 'inventory'
                    ? 'Every find, accounted for.'
                    : tab === 'bundles'
                      ? 'From haul to high potential.'
                      : tab === 'sales'
                        ? 'The wins, and the numbers.'
                        : tab === 'reports'
                          ? 'A clearer picture.'
                          : 'Your space. Your people.'}
              </h1>
              <p>
                {tab === 'overview'
                  ? 'Keep an eye on your stock, celebrate your sales, and know where you stand.'
                  : tab === 'inventory'
                    ? 'A home for your next best seller.'
                    : tab === 'bundles'
                      ? 'Track your purchases and follow every item’s journey.'
                      : tab === 'sales'
                        ? 'Record sales, keep track of payouts and preserve your history.'
                        : tab === 'reports'
                          ? 'Bookkeeping and tax-preparation aids for your resale business.'
                          : 'Manage your workspace and its authorised members.'}
              </p>
            </div>
            {tab !== 'settings' && (
              <button
                className="primary"
                onClick={() =>
                  openForm(
                    tab === 'bundles'
                      ? { kind: 'bundle' }
                      : tab === 'reports'
                        ? { kind: 'expense' }
                        : { kind: 'single' },
                  )
                }
              >
                <Plus size={18} />
                {tab === 'bundles'
                  ? 'Add purchase bundle'
                  : tab === 'reports'
                    ? 'Add expense'
                    : 'Add item'}
              </button>
            )}
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button className="text-link" onClick={() => setError('')}>
                Dismiss
              </button>
            </div>
          )}
          {busy && (
            <p className="form-note" role="status">
              Loading your workspace…
            </p>
          )}
          {tab === 'overview' && (
            <>
              <section className="stats-grid" aria-label="Business totals">
                <Stat
                  label="Gross sales revenue"
                  value={gbp(t.gross)}
                  detail="Before fees and returns · all time"
                  icon={<ArrowUpRight size={17} />}
                  accent
                />
                <Stat
                  label="Realised item profit"
                  value={gbp(t.profit)}
                  detail="After item costs and sale reversals"
                  icon={<Wallet size={17} />}
                />
                <Stat
                  label="Items sold"
                  value={String(t.sold)}
                  detail="Sales less returned / cancelled items"
                  icon={<ShoppingBag size={17} />}
                />
                <Stat
                  label="Available inventory"
                  value={String(t.available)}
                  detail={`${gbp(t.stockCost)} in unsold stock`}
                  icon={<Shirt size={17} />}
                />
              </section>
              <div className="overview-middle">
                <section className="panel chart-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Your sales story</h2>
                      <p>Little wins, adding up.</p>
                    </div>
                    <select
                      aria-label="Chart year"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                    >
                      {Array.from({ length: 7 }, (_, i) => Number(today().slice(0, 4)) - i).map(
                        (y) => (
                          <option key={y}>{y}</option>
                        ),
                      )}
                    </select>
                  </div>
                  <div className="legend">
                    <span>
                      <i />
                      Gross sales
                    </span>
                    <span>
                      <i />
                      Realised profit
                    </span>
                  </div>
                  <Chart data={data} year={year} />
                </section>
                <section className="panel cash-panel">
                  <div className="panel-heading">
                    <h2>Follow the money</h2>
                    <Wallet size={19} />
                  </div>
                  <span className="eyebrow">NET CASH MOVEMENT</span>
                  <strong className={t.cash < 0 ? 'negative' : ''}>{gbp(t.cash)}</strong>
                  <p>
                    Cash received less purchase spending,
                    <br className="desktop-break" /> paid selling costs and expenses.
                  </p>
                  <div className="cash-row">
                    <span>
                      <ArrowUpRight size={16} />
                      Cash invested / paid
                    </span>
                    <b>{gbp(t.invested)}</b>
                  </div>
                  <div className="cash-row">
                    <span>
                      <ArrowDownLeft size={16} />
                      Cash recovered
                    </span>
                    <b>{gbp(t.recovered)}</b>
                  </div>
                  <div className="cash-row">
                    <span>Awaiting payout</span>
                    <b>{gbp(t.unpaid)}</b>
                  </div>
                  <button className="text-link" onClick={() => go('reports')}>
                    View reconciliation <ArrowRight size={15} />
                  </button>
                </section>
              </div>
              <div className="overview-bottom">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Recent sales</h2>
                      <p>Good finds. New homes.</p>
                    </div>
                    <button className="text-link" onClick={() => go('sales')}>
                      View all <ArrowRight size={15} />
                    </button>
                  </div>
                  {!recent.length ? (
                    <Empty
                      title="Your first sale starts here"
                      description="Add stock, then record its sale from inventory."
                      action={() => go('inventory')}
                      label="Open inventory"
                    />
                  ) : (
                    <div className="recent-sales">
                      {recent.slice(0, 4).map((s) => {
                        const line = data.lines.find((l) => l.sale_id === s.id)!,
                          item = data.items.find((i) => i.id === line.item_id)!;
                        return (
                          <button
                            className="recent-sale"
                            key={s.id}
                            onClick={() => openForm({ kind: 'edit', item })}
                          >
                            <ItemPhoto item={item} demo={demo} />
                            <span>
                              <strong>{item.title}</strong>
                              <small>
                                {s.channel} <i>·</i> {s.sold_on}
                              </small>
                            </span>
                            <span>
                              <strong>{gbp(line.gross_pence)}</strong>
                              <small
                                className={
                                  s.state === 'completed' && profit(line) >= 0 ? 'positive' : ''
                                }
                              >
                                {s.state === 'completed'
                                  ? `${gbp(profit(line))} profit`
                                  : labelStatus(s.state)}
                              </small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
                <section className="quick-card">
                  <span className="eyebrow">FRESH FINDS?</span>
                  <Package size={35} strokeWidth={1} />
                  <h2>
                    A new haul,
                    <br />
                    without the admin.
                  </h2>
                  <p>
                    Add a whole bundle in one go.
                    <br />
                    We’ll take care of the cost split.
                  </p>
                  <button className="secondary" onClick={() => openForm({ kind: 'bundle' })}>
                    Add a purchase bundle <ArrowRight size={16} />
                  </button>
                </section>
              </div>
              <p className="quiet-foot">
                <span /> All figures in GBP · Item profit and cash movement are tracked separately.
              </p>
            </>
          )}
          {tab === 'inventory' && (
            <>
              <div className="inventory-summary">
                <span>
                  <b>{data.items.length}</b> total items
                </span>
                <span>
                  <b>{t.available}</b> available
                </span>
                <span>
                  <b>{gbp(t.stockCost)}</b> unsold stock at cost
                </span>
              </div>
              <div className="toolbar">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search inventory"
                    placeholder="Search title, brand or SKU…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  {statuses.map((s) => (
                    <option value={s} key={s}>
                      {labelStatus(s)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter purchase lot"
                  value={lotFilter}
                  onChange={(e) => setLotFilter(e.target.value)}
                >
                  <option value="">All purchases</option>
                  {data.lots.map((l) => (
                    <option value={l.id} key={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <div className="view-toggle">
                  <button
                    className={view === 'grid' ? 'active' : ''}
                    aria-label="Grid view"
                    aria-pressed={view === 'grid'}
                    onClick={() => setView('grid')}
                  >
                    <Grid2X2 size={18} />
                  </button>
                  <button
                    className={view === 'list' ? 'active' : ''}
                    aria-label="List view"
                    aria-pressed={view === 'list'}
                    onClick={() => setView('list')}
                  >
                    <List size={18} />
                  </button>
                </div>
              </div>
              {!filtered.length ? (
                <div className="panel">
                  <Empty
                    title={
                      data.items.length ? 'No matching finds' : 'Make room for your first find'
                    }
                    description={
                      data.items.length
                        ? 'Try a different search or filter.'
                        : 'Add one item or a whole purchase bundle to start tracking.'
                    }
                    action={
                      data.items.length
                        ? () => {
                            setSearch('');
                            setStatus('all');
                            setLotFilter('');
                          }
                        : () => openForm({ kind: 'single' })
                    }
                    label={data.items.length ? 'Clear filters' : 'Add your first item'}
                  />
                </div>
              ) : (
                <div className={view === 'grid' ? 'inventory-grid' : 'inventory-list'}>
                  {filtered.map((item) => {
                    const l = data.lots.find((l) => l.id === item.lot_id)!;
                    return (
                      <article className="item-card" key={item.id}>
                        <button
                          className="photo-button"
                          aria-label={`Edit ${item.title}`}
                          onClick={() => openForm({ kind: 'edit', item })}
                        >
                          <ItemPhoto item={item} demo={demo} />
                          <span className={`status status-${item.status}`}>
                            {labelStatus(item.status)}
                          </span>
                        </button>
                        <div className="item-details">
                          <small>
                            {item.brand || 'Brand not recorded'} {item.size && `· ${item.size}`}
                          </small>
                          <button
                            className="item-title"
                            onClick={() => openForm({ kind: 'edit', item })}
                          >
                            {item.title}
                          </button>
                          <span className="item-lot">
                            {l.title} · {item.sku || 'No SKU'}
                          </span>
                          <div className="item-prices">
                            <span>
                              Cost <b>{gbp(item.cost_pence)}</b>
                            </span>
                            <span>
                              Listing{' '}
                              <b>{item.listing_pence === null ? '—' : gbp(item.listing_pence)}</b>
                            </span>
                          </div>
                          <div className="item-actions">
                            <button
                              className="secondary"
                              onClick={() => openForm({ kind: 'edit', item })}
                            >
                              Edit details
                            </button>
                            {!['sold', 'archived'].includes(item.status) && (
                              <button
                                className="text-link"
                                onClick={() => openForm({ kind: 'sale', item })}
                              >
                                Record sale <ArrowRight size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
          {tab === 'bundles' && (
            <>
              {activeLot ? (
                <>
                  <button className="text-link back-link" onClick={() => setActiveLot(null)}>
                    <ArrowLeft size={16} /> All purchases
                  </button>
                  <section className="panel lot-detail">
                    <div className="panel-heading">
                      <div>
                        <h2>{activeLot.title}</h2>
                        <p>
                          {activeLot.purchased_on} · {activeLot.source || 'Source not recorded'}
                        </p>
                      </div>
                      <button
                        className="secondary"
                        onClick={() => openForm({ kind: 'allocation', lot: activeLot })}
                      >
                        Edit allocations
                      </button>
                    </div>
                    <div className="attachment-links">
                      <FileLink path={activeLot.photo_path} demo={demo} label="Bundle photo" />
                      <FileLink path={activeLot.receipt_path} demo={demo} label="Receipt" />
                    </div>
                    <p className="form-note">
                      Original expenditure{' '}
                      {gbp(activeLot.purchase_pence + activeLot.additional_pence)} = purchase{' '}
                      {gbp(activeLot.purchase_pence)} + acquisition{' '}
                      {gbp(activeLot.additional_pence)}.
                    </p>
                    {lotData(activeLot).items.map((i) => (
                      <div className="lot-item" key={i.id}>
                        <span>
                          <strong>{i.title}</strong>
                          <small>
                            {labelStatus(i.status)} · Allocated {gbp(i.cost_pence)}
                          </small>
                        </span>
                        <button
                          className="text-link"
                          onClick={() => openForm({ kind: 'edit', item: i })}
                        >
                          Edit item <ArrowRight size={14} />
                        </button>
                      </div>
                    ))}
                  </section>
                </>
              ) : (
                <>
                  <div className="toolbar">
                    <label className="search">
                      <Search size={17} />
                      <input
                        aria-label="Search purchases"
                        placeholder="Search purchase lots…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <button className="secondary" onClick={() => openForm({ kind: 'single' })}>
                      <Plus size={16} />
                      Single purchase
                    </button>
                  </div>
                  {!purchaseCards.length ? (
                    <div className="panel">
                      <Empty
                        title="Your next haul belongs here"
                        description="Single purchases and bundles share one cost ledger, so spending is counted once."
                        action={() => openForm({ kind: 'bundle' })}
                        label="Add a bundle"
                      />
                    </div>
                  ) : (
                    <div className="lots-grid">
                      {purchaseCards.map((l) => {
                        const { items, t: lt } = lotData(l);
                        return (
                          <article className="panel lot-card" key={l.id}>
                            <div className="lot-top">
                              <span className="lot-icon">
                                <Package size={23} />
                              </span>
                              <span className="tag">
                                {items.length === 1 ? 'SINGLE PURCHASE' : `${items.length} ITEMS`}
                              </span>
                            </div>
                            <h2>{l.title}</h2>
                            <p>
                              {l.purchased_on} · {l.source || 'Source not recorded'}
                            </p>
                            <div className="lot-metrics">
                              {[
                                ['Original cost', gbp(l.purchase_pence + l.additional_pence)],
                                [
                                  'Sold / remaining',
                                  `${items.filter((i) => i.status === 'sold').length} / ${items.filter((i) => i.status !== 'sold').length}`,
                                ],
                                ['Gross sales', gbp(lt.gross)],
                                ['Realised profit', gbp(lt.profit)],
                                [
                                  'Remaining stock at cost',
                                  gbp(
                                    items
                                      .filter((i) => i.status !== 'sold')
                                      .reduce((a, i) => a + i.cost_pence, 0),
                                  ),
                                ],
                                ['Net cash after expenditure', gbp(lt.cash)],
                              ].map(([label, value]) => (
                                <div key={label}>
                                  <span>{label}</span>
                                  <b>{value}</b>
                                </div>
                              ))}
                            </div>
                            <button className="text-link" onClick={() => setActiveLot(l)}>
                              View items & allocations <ArrowRight size={15} />
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {tab === 'sales' && (
            <>
              <div className="inventory-summary">
                <span>
                  <b>{gbp(t.gross)}</b> gross sales
                </span>
                <span>
                  <b>{gbp(t.profit)}</b> realised item profit
                </span>
                <span>
                  <b>{gbp(t.unpaid)}</b> awaiting payout
                </span>
              </div>
              <div className="toolbar">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search sales"
                    placeholder="Search item, channel or order reference…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <button className="secondary" onClick={() => go('inventory')}>
                  Choose an item to sell <ArrowRight size={15} />
                </button>
              </div>
              <section className="panel sales-panel">
                {!recent.length ? (
                  <Empty
                    title="A fresh start for your sales"
                    description="Record a sale from an inventory item to see it here."
                    action={() => go('inventory')}
                    label="Open inventory"
                  />
                ) : (
                  recent
                    .filter((s) => {
                      const names = data.lines
                        .filter((l) => l.sale_id === s.id)
                        .map((l) => data.items.find((i) => i.id === l.item_id)?.title)
                        .join(' ');
                      return `${names} ${s.channel} ${s.reference}`
                        .toLowerCase()
                        .includes(search.toLowerCase());
                    })
                    .map((s) => {
                      const lines = data.lines.filter((l) => l.sale_id === s.id),
                        item = data.items.find((i) => i.id === lines[0].item_id)!;
                      return (
                        <article className="sale-row" key={s.id}>
                          <ItemPhoto item={item} demo={demo} />
                          <div className="sale-info">
                            <button
                              className="item-title"
                              onClick={() => openForm({ kind: 'edit', item })}
                            >
                              {item.title}
                            </button>
                            <small>
                              {s.channel} · {s.sold_on} · {s.reference || 'No order reference'}
                            </small>
                            <span className="tag">
                              {s.state === 'completed'
                                ? s.payout_on
                                  ? `Payout ${s.payout_on}`
                                  : 'Awaiting payout'
                                : `${labelStatus(s.state)} · ${s.reversed_on}`}
                            </span>
                          </div>
                          <div className="sale-value">
                            <strong>{gbp(lines.reduce((a, l) => a + l.gross_pence, 0))}</strong>
                            <small
                              className={
                                lines.reduce((a, l) => a + profit(l), 0) >= 0
                                  ? 'positive'
                                  : 'negative'
                              }
                            >
                              {s.state === 'completed'
                                ? `${gbp(lines.reduce((a, l) => a + profit(l), 0))} item profit`
                                : `${gbp(-lines.reduce((a, l) => a + costs(l), 0))} retained costs`}
                            </small>
                          </div>
                          {s.state === 'completed' && (
                            <div className="sale-actions">
                              {!s.payout_on && (
                                <button
                                  className="secondary"
                                  onClick={() => openForm({ kind: 'payout', sale: s })}
                                >
                                  Record payout
                                </button>
                              )}
                              <button
                                className="text-link"
                                onClick={() => openForm({ kind: 'reverse', sale: s })}
                              >
                                {s.payout_on ? 'Return / refund' : 'Cancel sale'}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                )}
              </section>
            </>
          )}
          {tab === 'reports' && (
            <>
              <section className="panel report-filters">
                <label className="field">
                  <span>Summary period</span>
                  <select
                    aria-label="Report period"
                    defaultValue="year"
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value === 'custom') return;
                      if (value.startsWith('tax:')) {
                        const range = taxYear(Number(value.slice(4)));
                        setStart(range.start);
                        setEnd(range.end);
                      } else if (value === 'month') {
                        setStart(today().slice(0, 7) + '-01');
                        setEnd(today());
                      } else {
                        setStart(today().slice(0, 4) + '-01-01');
                        setEnd(today().slice(0, 4) + '-12-31');
                      }
                    }}
                  >
                    <option value="year">Current calendar year</option>
                    <option value="month">Current month</option>
                    {Array.from({ length: 6 }, (_, i) => taxYearFor(today()) - i).map((y) => (
                      <option key={y} value={`tax:${y}`}>
                        UK tax year {y}/{String(y + 1).slice(2)} · 6 Apr – 5 Apr
                      </option>
                    ))}
                    <option value="custom">Custom date range</option>
                  </select>
                </label>
                <label className="field">
                  <span>From</span>
                  <input
                    type="date"
                    aria-label="Report start"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>To</span>
                  <input
                    type="date"
                    aria-label="Report end"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
              </section>
              {start > end && (
                <p className="error" role="alert">
                  Start date must be on or before end date.
                </p>
              )}
              <section className="stats-grid report-stats">
                <Stat
                  label="Gross sales"
                  value={gbp(report.gross)}
                  detail={`${gbp(report.revenueReversed)} reversed in period`}
                  icon={<ArrowUpRight size={17} />}
                  accent
                />
                <Stat
                  label="Realised item profit"
                  value={gbp(report.profit)}
                  detail="Based on sale and reversal dates"
                  icon={<Wallet size={17} />}
                />
                <Stat
                  label="Purchase spending"
                  value={gbp(report.purchaseSpending)}
                  detail="Including acquisition costs"
                  icon={<Package size={17} />}
                />
                <Stat
                  label="Net cash movement"
                  value={gbp(report.cash)}
                  detail="Based on payment dates"
                  icon={<ArrowDownLeft size={17} />}
                />
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Item profit reconciliation</h2>
                </div>
                {[
                  ['Gross sales dated in the period', report.gross],
                  ['Less revenue reversed in the period', -report.revenueReversed],
                  ['Less sold purchase cost, net of restored stock', -report.costOfSales],
                  ['Less all direct selling costs, including fees', -report.sellingCosts],
                  ['Realised item profit', report.profit],
                ].map(([label, value]) => (
                  <div className="reconcile-row" key={label}>
                    <span>{label}</span>
                    <b>{gbp(Number(value))}</b>
                  </div>
                ))}
                <p className="form-note">
                  Unsold purchase costs stay in inventory rather than reducing item profit. General
                  business expenses are shown separately in the cash reconciliation.
                </p>
              </section>
              <div className="reports-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Cash reconciliation</h2>
                    <Wallet size={19} />
                  </div>
                  {[
                    ['Cash receipts after marketplace fees', report.receipts],
                    ['Less full cash refunds', -report.refunds],
                    ['Less purchase & acquisition spending', -report.purchaseSpending],
                    [
                      'Less shipping, packaging & other costs',
                      -(report.invested - report.purchaseSpending - report.expenses),
                    ],
                    ['Less general business expenses', -report.expenses],
                    ['Net cash movement', report.cash],
                  ].map(([label, value]) => (
                    <div className="reconcile-row" key={label}>
                      <span>{label}</span>
                      <b>{gbp(Number(value))}</b>
                    </div>
                  ))}
                  <p className="form-note">
                    Cash receipts use the payout date and gross sale value less withheld marketplace
                    fees. Non-fee selling costs are paid on the sale date. Purchases and expenses
                    use their payment dates. Unpaid sales don’t create cash receipts.
                  </p>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Export your records</h2>
                    <Download size={19} />
                  </div>
                  <p className="muted">
                    CSV files for the selected dates, ready for your own bookkeeping or accountant.
                  </p>
                  {(['items', 'purchases', 'sales', 'expenses'] as const).map((kind) => (
                    <button
                      className="export-row"
                      key={kind}
                      disabled={!start || !end || start > end}
                      onClick={() => exportCSV(kind)}
                    >
                      <span>
                        {labelStatus(kind)}
                        <small>
                          {kind === 'items'
                            ? 'Items purchased in the period, with current status'
                            : kind === 'sales'
                              ? 'Sales, payouts or reversals dated in the period'
                              : kind === 'purchases'
                                ? 'Original lot expenditure, counted once'
                                : 'General expenses paid in the period'}
                        </small>
                      </span>
                      <Download size={18} />
                    </button>
                  ))}
                </section>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Monthly summary</h2>
                </div>
                <div
                  className="table-wrap"
                  tabIndex={0}
                  role="region"
                  aria-label="Scrollable monthly summary"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Gross sales</th>
                        <th>Reversed revenue</th>
                        <th>Item profit</th>
                        <th>Purchases</th>
                        <th>Expenses</th>
                        <th>Net cash</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportMonths(start, end).map((month) => {
                        const r = totals(data, month.start, month.end);
                        return (
                          <tr key={month.key}>
                            <td>{month.label}</td>
                            {[
                              r.gross,
                              r.revenueReversed,
                              r.profit,
                              r.purchaseSpending,
                              r.expenses,
                              r.cash,
                            ].map((v, j) => (
                              <td key={j}>{gbp(v)}</td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Business expenses</h2>
                  <button className="text-link" onClick={() => openForm({ kind: 'expense' })}>
                    Add expense <Plus size={16} />
                  </button>
                </div>
                {data.expenses.filter((e) => inRange(e.spent_on, start, end)).length ? (
                  data.expenses
                    .filter((e) => inRange(e.spent_on, start, end))
                    .map((e) => (
                      <div className="reconcile-row" key={e.id}>
                        <span>
                          {e.title}
                          <small>
                            {e.spent_on} · {e.notes}
                          </small>
                        </span>
                        <b>{gbp(e.amount_pence)}</b>
                      </div>
                    ))
                ) : (
                  <p className="muted">No general expenses recorded in this period.</p>
                )}
              </section>
              <p className="quiet-foot">
                Bookkeeping and tax-preparation aids. These reports do not calculate tax liabilities
                or provide HMRC filing or approval. Archived items remain in purchase records;
                dashboard available stock excludes archived items.
              </p>
            </>
          )}
          {tab === 'settings' && (
            <div className="settings-grid">
              <section className="panel">
                <h2>Workspace details</h2>
                <p className="muted">{data.workspace.name}</p>
                <div className="reconcile-row">
                  <span>Your role</span>
                  <b>{labelStatus(data.workspace.role)}</b>
                </div>
                <div className="reconcile-row">
                  <span>Currency</span>
                  <b>GBP · integer pence</b>
                </div>
                <div className="reconcile-row">
                  <span>Workspace ID</span>
                  <code>{data.workspace.id}</code>
                </div>
                <div className="reconcile-row">
                  <span>Data mode</span>
                  <b>{demo ? 'Local demo only' : 'Connected Supabase'}</b>
                </div>
                <button className="secondary" disabled={busy} onClick={signOut}>
                  <LogOut size={16} /> {demo ? 'Exit demo' : 'Sign out'}
                </button>
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>People & access</h2>
                  {data.workspace.role === 'owner' && !demo && (
                    <button className="text-link" onClick={() => openForm({ kind: 'invite' })}>
                      Invite member <Plus size={16} />
                    </button>
                  )}
                </div>
                {data.members.map((m) => (
                  <div className="reconcile-row" key={m.user_id}>
                    <span>
                      {m.user_id}
                      <small>
                        {m.user_id === 'Local demo owner'
                          ? 'Sample identity'
                          : m.user_id.length > 20
                            ? 'User ID'
                            : ''}
                      </small>
                    </span>
                    <b>{labelStatus(m.role)}</b>
                  </div>
                ))}
                <p className="form-note">
                  Members can manage inventory and bookkeeping. Owners can invite collaborators.
                  Each business has its own workspace and access policies.
                </p>
                {invitePanel}
              </section>
              {demo ? (
                <section className="panel">
                  <h2>Your local demo</h2>
                  <p className="muted">
                    Try every stock and sales workflow. Demo records never go to Supabase or your
                    real accounts.
                  </p>
                  <div className="settings-buttons">
                    <button className="secondary" onClick={() => resetDemo(true)}>
                      Restore sample demo
                    </button>
                    <button className="secondary" onClick={() => resetDemo(false)}>
                      Start with empty demo
                    </button>
                  </div>
                </section>
              ) : (
                <section className="panel">
                  <h2>Another business?</h2>
                  <form onSubmit={createWorkspace}>
                    <label className="field">
                      <span>New workspace name</span>
                      <input name="name" required maxLength={100} />
                    </label>
                    <button className="secondary" disabled={busy}>
                      Create another workspace <Plus size={16} />
                    </button>
                  </form>
                </section>
              )}
              <section className="panel">
                <h2>Keep it close</h2>
                <p className="muted">
                  Install HaloCloset Tracker from your browser’s app menu. On iPhone, open in Safari
                  and use Share → Add to Home Screen.
                </p>
                <p className="form-note">
                  An internet connection is needed for connected financial records. Private data
                  isn’t cached for offline access.
                </p>
              </section>
            </div>
          )}
        </main>
        <footer className="app-footer">
          <span>HALOCLOSET TRACKER</span>
          <span>A little more organised. A little more you.</span>
          <span>PRIVATE BETA · 0.1</span>
        </footer>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {nav.map((n) => (
          <button
            key={n.id}
            className={tab === n.id ? 'active' : ''}
            aria-current={tab === n.id ? 'page' : undefined}
            onClick={() => go(n.id)}
          >
            <n.icon size={20} />
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
      {form && (
        <RecordForm form={form} data={data} demo={demo} save={save} close={() => setForm(null)} />
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={18} />
          {notice}
        </div>
      )}
    </div>
  );
}
