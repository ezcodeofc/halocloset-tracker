'use client';
import {
  Fragment as ReactFragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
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
  ChevronDown,
  LogOut,
  Download,
  Wallet,
  Sparkles,
  Check,
  MoreHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { browserClient, configured } from '@/lib/supabase/client';
import { loadSnapshot, loadWorkspaces, sendCommand } from '@/lib/data';
import { demoCommand, emptyDemo, sampleDemo } from '@/lib/demo';
import { loadDemo, saveDemo } from '@/lib/demo-storage';
import { activeInventory } from '@/lib/inventory';
import { readDemoFile, clearDemoFiles } from '@/lib/demo-files';
import type { Snapshot, Workspace, Lot } from '@/lib/types';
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
import Home from './home';
import Stock from './stock';
import { AddChoice, SaleChoice, CashPosition, itemName } from './simple-ui';
import { ThemeControl } from './theme';
import { PasswordSettings, SignIn } from './auth';
type Tab =
  'overview' | 'inventory' | 'bundles' | 'sales' | 'reports' | 'settings' | 'more' | 'expenses';
const nav = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'inventory', label: 'Stock', icon: Shirt },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'more', label: 'More', icon: MoreHorizontal },
] as const;
const pageTitles: Record<Tab, string> = {
  overview: 'Overview',
  inventory: 'Stock',
  sales: 'Your sales',
  more: 'A little more',
  bundles: 'Purchases & bundles',
  reports: 'Reports',
  expenses: 'Expenses',
  settings: 'Workspace settings',
};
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
    [records, setData] = useState<Snapshot | null>(null),
    [workspaces, setWorkspaces] = useState<Workspace[]>([]),
    [tab, setTab] = useState<Tab>('overview'),
    [form, setForm] = useState<FormKind | null>(null),
    [quick, setQuick] = useState<'add' | 'sale' | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(''),
    [search, setSearch] = useState(''),
    [payoutFilter, setPayoutFilter] = useState<'awaiting' | 'all'>('awaiting'),
    [year, setYear] = useState(Number(today().slice(0, 4))),
    [reportPeriod, setReportPeriod] = useState('year'),
    [reportEntry, setReportEntry] = useState<'dates' | 'chart' | null>(null),
    [start, setStart] = useState(`${today().slice(0, 4)}-01-01`),
    [end, setEnd] = useState(today().slice(0, 4) + '-12-31'),
    [invitations, setInvitations] = useState<{ id: string; workspace_id: string }[]>([]),
    [activeLot, setActiveLot] = useState<Lot | null>(null);
  const data = records ? activeInventory(records) : null;
  const sessionVersion = useRef(0);
  const demoActive = useRef(false);
  const activeUser = useRef<string | null>(null);
  const activeWorkspace = useRef<string | undefined>(undefined);
  const requestedWorkspace = useRef<string | null>(null);
  const [workspaceSwitch, setWorkspaceSwitch] = useState<{ id: string; error?: string } | null>(
    null,
  );
  const [passwordDestination, setPasswordDestination] = useState(false);
  const workspaceId = data?.workspace.id;
  useEffect(() => {
    if (mode === 'app' && tab === 'overview' && workspaceId) window.scrollTo(0, 0);
  }, [mode, tab, workspaceId]);
  const clearSession = useCallback(() => {
    sessionVersion.current++;
    activeUser.current = null;
    activeWorkspace.current = undefined;
    requestedWorkspace.current = null;
    setWorkspaceSwitch(null);
    setBusy(false);
    setData(null);
    setWorkspaces([]);
    setInvitations([]);
    setEmail('');
    setForm(null);
    setQuick(null);
    setActiveLot(null);
    setSearch('');
    setPayoutFilter('awaiting');
    setPasswordDestination(false);
    setTab('overview');
    setMode('auth');
  }, []);
  const openForm = (f: FormKind) => {
    setError('');
    setForm(f);
  };
  const init = useCallback(
    async (preferredWorkspace?: string) => {
      const version = ++sessionVersion.current;
      if (!configured) {
        setMode('auth');
        return;
      }
      const db = browserClient();
      const {
        data: { user },
      } = await db.auth.getUser();
      if (version !== sessionVersion.current || demoActive.current) return;
      if (!user) {
        clearSession();
        return;
      }
      if (activeUser.current !== user.id) {
        activeWorkspace.current = undefined;
        setData(null);
        setForm(null);
        setQuick(null);
        setActiveLot(null);
        setTab('overview');
      }
      activeUser.current = user.id;
      if (new URLSearchParams(location.search).get('account') === 'password')
        setPasswordDestination(true);
      setEmail(user.email ?? '');
      const ws = await loadWorkspaces();
      if (version !== sessionVersion.current || demoActive.current) return;
      setWorkspaces(ws);
      const { data: inv, error: invError } = await db
        .from('workspace_invitations')
        .select('id,workspace_id')
        .eq('email', user.email?.toLowerCase())
        .is('accepted_at', null)
        .gt('expires_at', new Date().toISOString());
      if (invError) throw new Error(invError.message);
      if (version !== sessionVersion.current || demoActive.current) return;
      setInvitations(inv ?? []);
      if (ws.length) {
        const workspace =
          ws.find((w) => w.id === (preferredWorkspace ?? activeWorkspace.current)) ?? ws[0];
        const switching =
          activeWorkspace.current !== undefined && workspace.id !== activeWorkspace.current;
        if (switching) {
          requestedWorkspace.current = workspace.id;
          setWorkspaceSwitch({ id: workspace.id });
        }
        let next: Snapshot;
        try {
          next = await loadSnapshot(workspace);
        } catch (error) {
          if (!switching) throw error;
          if (version === sessionVersion.current)
            setWorkspaceSwitch({
              id: workspace.id,
              error: error instanceof Error ? error.message : 'Workspace could not load.',
            });
          return;
        }
        if (version !== sessionVersion.current || demoActive.current) return;
        activeWorkspace.current = workspace.id;
        setData(next);
        if (switching) {
          requestedWorkspace.current = null;
          setWorkspaceSwitch(null);
          setTab('overview');
        }
        setMode('app');
      } else {
        setData(null);
        setMode('workspace');
      }
    },
    [clearSession],
  );
  useEffect(() => {
    init().catch((e) => {
      setError(e.message);
      setMode('auth');
    });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (new URLSearchParams(location.search).has('auth_error'))
      setError('Sign-in could not be completed. Try again or request a new email link.');
    setPasswordDestination(new URLSearchParams(location.search).get('account') === 'password');
  }, [init]);
  useEffect(() => {
    if (!configured) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = browserClient().auth.onAuthStateChange((event, session) => {
      if (demoActive.current) return;
      if (event === 'SIGNED_OUT') {
        clearSession();
        setNotice('');
        return;
      }
      if (event === 'PASSWORD_RECOVERY') setPasswordDestination(true);
      if (event === 'SIGNED_IN' && session?.user.id !== activeUser.current) {
        clearSession();
        setMode('loading');
        // Supabase callbacks run under an auth lock: defer calls to getUser until it is released.
        timer = setTimeout(
          () =>
            init().catch((e) => {
              clearSession();
              setError(e.message);
            }),
          0,
        );
      }
    });
    const focus = () => {
      if (!demoActive.current && !requestedWorkspace.current)
        void init().catch((e) => {
          clearSession();
          setError(e.message);
        });
    };
    window.addEventListener('focus', focus);
    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
      window.removeEventListener('focus', focus);
    };
  }, [init, clearSession]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function enterDemo() {
    setBusy(true);
    setError('');
    try {
      const next = loadDemo();
      demoActive.current = true;
      sessionVersion.current++;
      setDemo(true);
      setData(next);
      setWorkspaces([next.workspace]);
      setMode('app');
      setEmail('Local demo');
      setTab('overview');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not initialise the local demo. Try again.');
    } finally {
      setBusy(false);
    }
  }
  async function save(action: string, payload: unknown) {
    if (!data) return;
    const version = sessionVersion.current;
    let next: Snapshot;
    let createdId: string | undefined;
    if (demo) {
      next = demoCommand(records!, action, payload);
      saveDemo(next);
    } else {
      const result = await sendCommand(action, data.workspace.id, payload);
      createdId = typeof result.id === 'string' ? result.id : undefined;
      next = await loadSnapshot(data.workspace);
    }
    if (version !== sessionVersion.current) return;
    setData(next);
    if (activeLot)
      setActiveLot(next.lots.find((l) => l.id === activeLot.id && !l.voided_at) ?? null);
    if (action === 'purchase' && form?.kind === 'bundle') {
      const lot = next.lots.find((l) =>
        createdId ? l.id === createdId : !data.lots.some((old) => old.id === l.id),
      );
      if (lot) {
        setTab('bundles');
        setActiveLot(lot);
      }
    }
    const newLine =
      action === 'sale'
        ? next.lines.find((l) =>
            createdId ? l.sale_id === createdId : !data.lines.some((old) => old.id === l.id),
          )
        : undefined;
    if (newLine) {
      setTab('sales');
      setPayoutFilter('awaiting');
    }
    setNotice(
      newLine
        ? `Sale saved · ${gbp(profit(newLine))} profit on this item.`
        : action === 'invite'
          ? 'Invitation created. Ask your collaborator to sign in.'
          : action === 'purchase'
            ? form?.kind === 'bundle'
              ? 'Bundle saved. Your items are ready to edit.'
              : 'Item saved.'
            : 'Saved. You’re up to date.',
    );
  }
  async function createWorkspace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
      if (!name || name.length > 100)
        throw new Error('Enter a workspace name of up to 100 characters.');
      const { data: id, error } = await browserClient().rpc('create_workspace', { p_name: name });
      if (error) throw error;
      await init(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create workspace.');
    } finally {
      setBusy(false);
    }
  }
  async function accept(id: string) {
    setBusy(true);
    setError('');
    try {
      const { data: workspaceId, error } = await browserClient().rpc('accept_invitation', {
        p_invitation: id,
      });
      if (error) throw error;
      await init(workspaceId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept invitation.');
    } finally {
      setBusy(false);
    }
  }
  async function changeWorkspace(id: string) {
    const version = ++sessionVersion.current;
    requestedWorkspace.current = id;
    setWorkspaceSwitch({ id });
    setBusy(true);
    setError('');
    setNotice('');
    setForm(null);
    setQuick(null);
    setActiveLot(null);
    try {
      const w = workspaces.find((w) => w.id === id);
      if (!w) throw new Error('That workspace is unavailable.');
      const next = await loadSnapshot(w);
      if (version !== sessionVersion.current) return;
      setData(next);
      activeWorkspace.current = w.id;
      go('overview');
      requestedWorkspace.current = null;
      setWorkspaceSwitch(null);
    } catch (e) {
      if (version === sessionVersion.current)
        setWorkspaceSwitch({
          id,
          error: e instanceof Error ? e.message : 'Workspace could not load.',
        });
    } finally {
      if (version === sessionVersion.current) setBusy(false);
    }
  }
  async function signOut() {
    setBusy(true);
    try {
      if (!demo) {
        const { error } = await browserClient().auth.signOut();
        if (error) throw error;
      }
      demoActive.current = false;
      clearSession();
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
    setReportEntry(null);
    if (t === 'sales') setPayoutFilter('awaiting');
    setSearch('');
    setActiveLot(null);
  }
  function chooseReportPeriod(period: string) {
    setReportPeriod(period);
    const date = today();
    if (period.startsWith('tax:')) {
      const range = taxYear(Number(period.slice(4)));
      setStart(range.start);
      setEnd(range.end);
    } else if (period === 'month') {
      setStart(`${date.slice(0, 7)}-01`);
      setEnd(date);
    } else if (period === 'year') {
      setStart(`${date.slice(0, 4)}-01-01`);
      setEnd(`${date.slice(0, 4)}-12-31`);
    }
  }
  function openHomeReports(entry: 'dates' | 'chart') {
    go('reports');
    window.scrollTo(0, 0);
    setReportEntry(entry);
    chooseReportPeriod(entry === 'dates' ? `tax:${taxYearFor(today())}` : 'month');
    if (entry === 'chart') setYear(Number(today().slice(0, 4)));
  }
  function resetDemo(sample: boolean) {
    try {
      const next = sample ? sampleDemo() : emptyDemo();
      saveDemo(next);
      setData(next);
      setWorkspaces([next.workspace]);
      void clearDemoFiles().catch(() => {});
      setNotice(sample ? 'Sample demo restored.' : 'Demo cleared. Add your first local record.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset the local demo. Try again.');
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
  if (workspaceSwitch)
    return (
      <main className="auth-page">
        <Wordmark />
        <h1>{workspaceSwitch.error ? 'Workspace unavailable' : 'Switching workspace'}</h1>
        {workspaceSwitch.error ? (
          <>
            <p role="alert">{workspaceSwitch.error}</p>
            <button className="primary" onClick={() => void changeWorkspace(workspaceSwitch.id)}>
              Retry
            </button>
            {workspaces.some((workspace) => workspace.id === activeWorkspace.current) ? (
              <button
                className="secondary"
                onClick={() => {
                  requestedWorkspace.current = null;
                  setWorkspaceSwitch(null);
                }}
              >
                Return to previous workspace
              </button>
            ) : (
              <button className="secondary" onClick={() => void signOut()}>
                Sign out
              </button>
            )}
          </>
        ) : (
          <p role="status">Loading the selected workspace…</p>
        )}
      </main>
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
          <SignIn
            onSignedIn={async () => {
              setError('');
              setNotice('');
              await init();
            }}
          />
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
  if (passwordDestination && !demo)
    return (
      <main className="auth-page">
        <Wordmark />
        <PasswordSettings email={email} />
        <button
          className="secondary"
          onClick={() => {
            setPasswordDestination(false);
            history.replaceState(null, '', '/');
          }}
        >
          Continue to workspace
        </button>
        <button className="text-link" disabled={busy} onClick={signOut}>
          Sign out
        </button>
      </main>
    );
  if (mode === 'workspace' || !data)
    return (
      <main className="auth-page">
        <Wordmark />
        <h1>Make this space yours.</h1>
        <p className="muted">Create a business workspace or accept an invitation.</p>
        <p className="form-note">
          Signed in as {email}. A workspace you create belongs to your account.
        </p>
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
        <PasswordSettings email={email} />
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
  const t = totals(data);
  const recent = [...data.sales].sort(
    (a, b) => b.sold_on.localeCompare(a.sold_on) || b.created_at.localeCompare(a.created_at),
  );
  // Match record_payout eligibility; cancelled sales also have no payout date.
  const payoutSales =
    payoutFilter === 'all'
      ? recent
      : recent.filter((sale) => sale.state === 'completed' && sale.payout_on === null);
  const visibleSales = payoutSales.filter((s) => {
    if (tab !== 'sales') return false;
    if (!search) return true;
    const names = data.lines
      .filter((l) => l.sale_id === s.id)
      .map((l) => data.items.find((i) => i.id === l.item_id)?.title)
      .join(' ');
    return `${names} ${s.channel} ${s.reference}`.toLowerCase().includes(search.toLowerCase());
  });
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
    <div
      className={`app-shell${tab === 'overview' ? ' overview-screen' : ''}${tab === 'inventory' || tab === 'bundles' ? ' inventory-screen' : ''}`}
    >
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
              className={
                tab === n.id ||
                (n.id === 'more' && ['bundles', 'reports', 'expenses', 'settings'].includes(tab))
                  ? 'active'
                  : ''
              }
              aria-current={tab === n.id ? 'page' : undefined}
            >
              <n.icon size={19} strokeWidth={1.6} />
              <span>{n.label}</span>
              {n.id === 'inventory' && <small aria-hidden="true">{data.items.length}</small>}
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
            Workspace <span>/</span> <strong>{pageTitles[tab]}</strong>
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
          {['bundles', 'reports', 'expenses', 'settings'].includes(tab) && (
            <button className="text-link back-link" onClick={() => go('more')}>
              <ArrowLeft size={18} />
              More
            </button>
          )}
          <div
            className={`page-heading simple-heading${tab === 'inventory' ? ' stock-heading' : ''}`}
          >
            <div>
              <div className="eyebrow">HALOCLOSET TRACKER</div>
              <h1>{pageTitles[tab]}</h1>
              {tab === 'overview' && <p>Your business at a glance.</p>}
            </div>
            {tab === 'inventory' && (
              <button className="primary" onClick={() => setQuick('add')}>
                <Plus size={19} />
                Add Stock
              </button>
            )}
            {tab === 'sales' && (
              <button className="primary" onClick={() => setQuick('sale')}>
                <Plus size={19} />
                Record Sale
              </button>
            )}
            {tab === 'bundles' && (
              <button className="primary" onClick={() => openForm({ kind: 'bundle' })}>
                <Plus size={19} />
                Add Bundle
              </button>
            )}
            {['expenses', 'reports'].includes(tab) && (
              <button className="primary" onClick={() => openForm({ kind: 'expense' })}>
                <Plus size={19} />
                Add expense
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
            <Home
              key={data.workspace.id}
              data={data}
              add={() => setQuick('add')}
              sell={() => setQuick('sale')}
              stock={() => go('inventory')}
              sales={() => go('sales')}
              edit={(item) => openForm({ kind: 'edit', item })}
              purchase={(lot) => {
                go('bundles');
                setActiveLot(lot);
              }}
              expenses={() => go('expenses')}
              history={() => openHomeReports('chart')}
              annualReports={() => openHomeReports('dates')}
              retry={() => {
                if (demo) window.location.reload();
                else void changeWorkspace(data.workspace.id);
              }}
            />
          )}
          {tab === 'inventory' && (
            <Stock
              data={data}
              demo={demo}
              purchases={() => go('bundles')}
              available={t.available}
              stockCost={t.stockCost}
              edit={(item) => openForm({ kind: 'edit', item })}
              sell={(item) => openForm({ kind: 'sale', item })}
            />
          )}
          {tab === 'bundles' && (
            <>
              {activeLot ? (
                <>
                  <button className="text-link back-link" onClick={() => setActiveLot(null)}>
                    <ArrowLeft size={16} /> All purchases
                  </button>
                  <section className="panel lot-detail">
                    <div className="panel-heading lot-detail-heading">
                      <div>
                        <h2>{activeLot.title}</h2>
                        <p>
                          Purchased{' '}
                          <time dateTime={activeLot.purchased_on}>{activeLot.purchased_on}</time> ·{' '}
                          {activeLot.source || 'Source not recorded'}
                        </p>
                      </div>
                      <button
                        className="secondary"
                        onClick={() => openForm({ kind: 'allocation', lot: activeLot })}
                      >
                        Edit allocations
                      </button>
                    </div>
                    <dl className="lot-cost-summary">
                      <div>
                        <dt>Original expenditure</dt>
                        <dd>{gbp(activeLot.purchase_pence + activeLot.additional_pence)}</dd>
                      </div>
                      <div>
                        <dt>Purchase price</dt>
                        <dd>{gbp(activeLot.purchase_pence)}</dd>
                      </div>
                      <div>
                        <dt>Extra buying costs</dt>
                        <dd>{gbp(activeLot.additional_pence)}</dd>
                      </div>
                    </dl>
                    {(activeLot.photo_path || activeLot.receipt_path) && (
                      <section className="lot-attachments" aria-label="Purchase attachments">
                        <h3>Attachments</h3>
                        <div className="attachment-links">
                          <FileLink path={activeLot.photo_path} demo={demo} label="Bundle photo" />
                          <FileLink path={activeLot.receipt_path} demo={demo} label="Receipt" />
                        </div>
                      </section>
                    )}
                    <section className="lot-items" aria-label="Items and allocated costs">
                      <h3>Items and allocated costs</h3>
                      {lotData(activeLot).items.map((i) => (
                        <div className="lot-item" key={i.id}>
                          <span>
                            <strong>{itemName(i, activeLot)}</strong>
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
                    <details className="more-details">
                      <summary>More options</summary>
                      <div>
                        <button
                          className="secondary stock-destructive"
                          onClick={() => openForm({ kind: 'remove', lot: activeLot })}
                        >
                          Remove mistaken entry
                        </button>
                        <p className="form-note">
                          Only for a purchase entered by mistake. This removes the whole purchase
                          from stock and spending totals.
                        </p>
                      </div>
                    </details>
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
                                  `${items.filter((i) => i.status === 'sold').length} / ${items.filter((i) => !['sold', 'archived'].includes(i.status)).length}`,
                                ],
                                ['Gross sales', gbp(lt.gross)],
                                ['Realised profit', gbp(lt.profit)],
                                [
                                  'Remaining stock at cost',
                                  gbp(
                                    items
                                      .filter((i) => !['sold', 'archived'].includes(i.status))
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
              <CashPosition data={data} reports={() => go('reports')} />
              <div className="inventory-summary">
                <span>
                  <b>{gbp(t.gross - t.revenueReversed)}</b> sales after refunds
                </span>
                <span>
                  <b>{gbp(t.profit)}</b> profit on sold items
                </span>
                <span>
                  <b>{gbp(t.unpaid)}</b> not yet received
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
                <button className="secondary" onClick={() => setQuick('sale')}>
                  Choose an item to sell <ArrowRight size={15} />
                </button>
              </div>
              <div className="payout-filter">
                <div className="segment" role="group" aria-label="Payout selection filter">
                  <button
                    type="button"
                    aria-pressed={payoutFilter === 'awaiting'}
                    aria-controls="payout-selection"
                    className={payoutFilter === 'awaiting' ? 'selected' : ''}
                    onClick={() => setPayoutFilter('awaiting')}
                  >
                    Awaiting payout
                  </button>
                  <button
                    type="button"
                    aria-pressed={payoutFilter === 'all'}
                    aria-controls="payout-selection"
                    className={payoutFilter === 'all' ? 'selected' : ''}
                    onClick={() => setPayoutFilter('all')}
                  >
                    All
                  </button>
                </div>
                <span role="status" className="muted">
                  {visibleSales.length} {visibleSales.length === 1 ? 'sale' : 'sales'} shown
                </span>
              </div>
              <section className="panel sales-panel" id="payout-selection" aria-label="Sales">
                {!recent.length ? (
                  <Empty
                    title="A fresh start for your sales"
                    description="Choose an item from your stock, then confirm its sale."
                    action={() => go('inventory')}
                    label="Open Stock"
                  />
                ) : !payoutSales.length && payoutFilter === 'awaiting' ? (
                  <Empty
                    title="No sales awaiting payout"
                    description="Every eligible sale has its payout recorded. Choose All to view your sales history."
                  />
                ) : !visibleSales.length ? (
                  <Empty
                    title="No matching sales"
                    description="Try a different search or choose All to search your sales history."
                  />
                ) : (
                  visibleSales.map((s) => {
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
                            {itemName(
                              item,
                              data.lots.find((l) => l.id === item.lot_id),
                            )}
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
                              <>
                                <button
                                  className="secondary"
                                  onClick={() => openForm({ kind: 'payout', sale: s })}
                                >
                                  Record payout
                                </button>
                                {lines.length === 1 && (
                                  <button
                                    className="secondary"
                                    onClick={(event) => {
                                      event.currentTarget.focus({ preventScroll: true });
                                      openForm({ kind: 'salePrice', item, line: lines[0] });
                                    }}
                                  >
                                    Edit sale
                                  </button>
                                )}
                              </>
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
              <p className="report-period">
                {start} to {end} · Profit is from sold items; expenses are separate.
              </p>
              <section className="stats-grid report-stats" aria-label="Report summary">
                <Stat
                  label="Gross sales"
                  value={gbp(report.gross)}
                  detail="Before returns and fees"
                  icon={<ShoppingBag size={19} />}
                />
                <Stat
                  label="Spending"
                  value={gbp(report.purchaseSpending)}
                  detail="Stock and acquisition costs"
                  icon={<Package size={19} />}
                />
                <Stat
                  label="Profit on sold items"
                  value={gbp(report.profit)}
                  detail="From sold items, after returns"
                  icon={<Wallet size={19} />}
                  accent
                />
                <Stat
                  label="Expenses"
                  value={gbp(report.expenses)}
                  detail="General business expenses"
                  icon={<ArrowUpRight size={19} />}
                />
              </section>
              <details className="detail-section" open={reportEntry === 'dates' ? true : undefined}>
                <summary>Date range & UK tax year</summary>
                <div>
                  {' '}
                  <section className="panel report-filters">
                    <label className="field">
                      <span>Summary period</span>
                      <select
                        aria-label="Report period"
                        value={reportPeriod}
                        onChange={(e) => chooseReportPeriod(e.target.value)}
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
                        onChange={(e) => {
                          setReportPeriod('custom');
                          setStart(e.target.value);
                        }}
                      />
                    </label>
                    <label className="field">
                      <span>To</span>
                      <input
                        type="date"
                        aria-label="Report end"
                        value={end}
                        onChange={(e) => {
                          setReportPeriod('custom');
                          setEnd(e.target.value);
                        }}
                      />
                    </label>
                  </section>
                  {start > end && (
                    <p className="error" role="alert">
                      Start date must be on or before end date.
                    </p>
                  )}
                </div>
              </details>
              <details className="detail-section" open={reportEntry === 'chart' ? true : undefined}>
                <summary>Monthly chart</summary>
                <div className="panel chart-panel">
                  <div className="panel-heading">
                    <h2>Sales & sold-item profit</h2>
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
                      Sold-item profit
                    </span>
                  </div>
                  <Chart data={data} year={year} />
                </div>
              </details>
              <details className="detail-section">
                <summary>Financial detail & CSV exports</summary>
                <div>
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
                      Unsold purchase costs stay in inventory rather than reducing item profit.
                      General business expenses are shown separately in the cash reconciliation.
                    </p>
                    <p className="form-note">
                      Current archived stock at purchase cost: {gbp(t.archivedCost)}. These items
                      are no longer in remaining inventory value. Their actual purchase spending is
                      retained; archiving does not record a refund or change sold-item profit.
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
                        Cash receipts use the payout date and gross sale value less withheld
                        marketplace fees. Non-fee selling costs are paid on the sale date. Purchases
                        and expenses use their payment dates. Unpaid sales don’t create cash
                        receipts.
                      </p>
                    </section>
                    <section className="panel">
                      <div className="panel-heading">
                        <h2>Export your records</h2>
                        <Download size={19} />
                      </div>
                      <p className="muted">
                        CSV files for the selected dates, ready for your own bookkeeping or
                        accountant.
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
                </div>
              </details>
              <p className="quiet-foot">
                Bookkeeping and tax-preparation aids. These reports do not calculate tax liabilities
                or provide HMRC filing or approval. Archived items remain in purchase records;
                dashboard stock counts and remaining inventory value exclude archived items.
              </p>
            </>
          )}
          {tab === 'more' && (
            <div className="more-grid">
              {[
                {
                  label: 'Purchases & Bundles',
                  description: 'Your hauls, items and cost splits',
                  icon: Package,
                  tab: 'bundles',
                },
                {
                  label: 'Expenses',
                  description: 'Postage supplies and business spending',
                  icon: Wallet,
                  tab: 'expenses',
                },
                {
                  label: 'Reports',
                  description: 'Charts, date ranges and CSV exports',
                  icon: ChartNoAxesCombined,
                  tab: 'reports',
                },
                {
                  label: 'Settings',
                  description: 'Your workspace, people and preferences',
                  icon: Settings,
                  tab: 'settings',
                },
              ].map((link) => (
                <button className="choice-card" key={link.tab} onClick={() => go(link.tab as Tab)}>
                  <span className="choice-icon">
                    <link.icon size={25} />
                  </span>
                  <span>
                    <strong>{link.label}</strong>
                    <small>{link.description}</small>
                  </span>
                  <ArrowRight size={19} />
                </button>
              ))}
            </div>
          )}
          {tab === 'expenses' && (
            <section className="panel expenses-list">
              <div className="panel-heading">
                <h2>Business expenses</h2>
                <span>{data.expenses.length} recorded</span>
              </div>
              {!data.expenses.length ? (
                <Empty
                  title="No expenses yet"
                  description="Record general business spending here. Stock purchases and sale costs already have their own place."
                  action={() => openForm({ kind: 'expense' })}
                  label="Add expense"
                />
              ) : (
                [...data.expenses]
                  .sort((a, b) => b.spent_on.localeCompare(a.spent_on))
                  .map((e) => (
                    <div className="reconcile-row" key={e.id}>
                      <span>
                        {e.title}
                        <small>
                          {e.spent_on}
                          {e.notes && ' · ' + e.notes}
                        </small>
                      </span>
                      <b>{gbp(e.amount_pence)}</b>
                    </div>
                  ))
              )}
            </section>
          )}
          {tab === 'settings' && (
            <div className="settings-grid">
              <ThemeControl />
              {!demo && <PasswordSettings email={email} />}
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
        {nav.map((n, i) => (
          <ReactFragment key={n.id}>
            {i === 2 && (
              <button
                className="nav-add"
                aria-label="Add"
                aria-pressed={quick === 'add'}
                onClick={() => setQuick('add')}
              >
                <span className="nav-add-icon">
                  <Plus size={25} />
                </span>
                <span>Add</span>
              </button>
            )}
            <button
              className={
                tab === n.id ||
                (n.id === 'more' && ['bundles', 'reports', 'expenses', 'settings'].includes(tab))
                  ? 'active'
                  : ''
              }
              aria-current={tab === n.id ? 'page' : undefined}
              onClick={() => go(n.id)}
            >
              <n.icon size={22} />
              <span>{n.label}</span>
            </button>
          </ReactFragment>
        ))}
      </nav>
      {quick === 'add' && (
        <AddChoice
          close={() => setQuick(null)}
          choose={(kind) => {
            setQuick(null);
            openForm({ kind });
          }}
        />
      )}
      {quick === 'sale' && (
        <SaleChoice
          data={data}
          demo={demo}
          close={() => setQuick(null)}
          add={() => setQuick('add')}
          choose={(item) => {
            setQuick(null);
            openForm({ kind: 'sale', item });
          }}
        />
      )}
      {form && (
        <RecordForm
          key={form.kind}
          form={form}
          data={data}
          demo={demo}
          save={save}
          close={() => setForm(null)}
          open={openForm}
          viewPurchase={(lot) => {
            setForm(null);
            go('bundles');
            setActiveLot(lot);
          }}
        />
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
