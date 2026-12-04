'use client';
import {
  Fragment as ReactFragment,
  useCallback,
  useEffect,
  useMemo,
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
  Settings,
  Plus,
  Search,
  ChevronDown,
  LogOut,
  Download,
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
import { PhotoUrls } from '@/lib/photo-urls';
import type { Snapshot, Workspace, Lot } from '@/lib/types';
import { gbp, totals, profit, taxYearFor } from '@/lib/money';
import { financialFigures } from '@/lib/overview';
import { addedDay } from '@/lib/stock-dates';
import {
  hasCompletePurchaseRecords,
  hasCompleteSaleRecords,
  type ReportPeriod,
} from '@/lib/reporting';
import RecordForm, { type FormKind, labelStatus } from './forms';
import { ItemPhoto, PhotoUrlContext } from './visuals';
import Reports from './reports';
import SelfAssessment from './self-assessment';
import Home from './home';
import Stock from './stock';
import { AddChoice, SaleChoice, itemName } from './simple-ui';
import Sales, { SaleDetails, awaitingPayout, type SalesView } from './sales';
import { ThemeControl } from './theme';
import { PasswordSettings, SignIn } from './auth';
import {
  AccountSettings,
  Expenses,
  More,
  WorkspaceSettings,
  type MoreDestination,
} from './secondary';
type Tab = 'overview' | 'inventory' | 'sales' | 'more' | MoreDestination;
const nav = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'inventory', label: 'Stock', icon: Shirt },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'more', label: 'More', icon: MoreHorizontal },
] as const;
const pageTitles: Record<Tab, string> = {
  overview: 'Overview',
  inventory: 'Stock',
  sales: 'Sales',
  more: 'More',
  bundles: 'Purchases & bundles',
  reports: 'Reports',
  'self-assessment': 'Self Assessment',
  expenses: 'Expenses',
  settings: 'Workspace settings',
  appearance: 'Appearance',
  account: 'Account & security',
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
function authSessionId(token?: string): string | undefined {
  try {
    const payload = token?.split('.')[1]?.replaceAll('-', '+').replaceAll('_', '/');
    if (!payload) return;
    const id: unknown = JSON.parse(atob(payload)).session_id;
    if (typeof id === 'string') return id;
  } catch {}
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
    [quick, setQuick] = useState<'add' | 'addMenu' | 'sale' | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(''),
    [search, setSearch] = useState(''),
    [payoutFilter, setPayoutFilter] = useState<SalesView>('awaiting'),
    [saleId, setSaleId] = useState<string | null>(null),
    [reportPeriod, setReportPeriod] = useState<ReportPeriod>('last-6'),
    [reportEntry, setReportEntry] = useState<'dates' | 'cash' | null>(null),
    [invitations, setInvitations] = useState<{ id: string; workspace_id: string }[]>([]),
    [activeLot, setActiveLot] = useState<Lot | null>(null);
  const data = useMemo(() => (records ? activeInventory(records) : null), [records]);
  const sessionVersion = useRef(0);
  const demoActive = useRef(false);
  const activeUser = useRef<string | null>(null);
  const activeAuthSession = useRef<string | undefined>(undefined);
  const activeWorkspace = useRef<string | undefined>(undefined);
  const requestedWorkspace = useRef<string | null>(null);
  const [workspaceSwitch, setWorkspaceSwitch] = useState<{ id: string; error?: string } | null>(
    null,
  );
  const [passwordDestination, setPasswordDestination] = useState(false);
  const workspaceId = data?.workspace.id;
  const moreDestination =
    tab !== 'overview' && tab !== 'inventory' && tab !== 'sales' && tab !== 'more';
  const secondaryScreen =
    tab === 'more' || (moreDestination && tab !== 'reports' && tab !== 'bundles');
  const heading = useRef<HTMLHeadingElement>(null);
  const sale = data?.sales.find((record) => record.id === saleId);
  useEffect(() => {
    if (mode !== 'app' || !workspaceId) return;
    if (tab === 'overview' || tab === 'sales' || tab === 'more' || moreDestination)
      window.scrollTo(0, 0);
    if (tab === 'more' || moreDestination) heading.current?.focus({ preventScroll: true });
  }, [mode, tab, workspaceId, moreDestination]);
  const photoAccess = useRef<{ role: Workspace['role']; urls: PhotoUrls } | null>(null);
  const [photoUrls, setPhotoUrls] = useState<PhotoUrls | null>(null);
  const setPhotoWorkspace = useCallback((workspace?: Workspace) => {
    const current = photoAccess.current;
    if (current?.urls.workspace === workspace?.id && current?.role === workspace?.role) return;
    current?.urls.retire();
    const urls = workspace
      ? new PhotoUrls(workspace.id, async (path, seconds) => {
          const { data } = await browserClient()
            .storage.from('tracker-private')
            .createSignedUrl(path, seconds);
          return data?.signedUrl ?? null;
        })
      : null;
    photoAccess.current = workspace && urls ? { role: workspace.role, urls } : null;
    setPhotoUrls(urls);
  }, []);
  const clearSession = useCallback(() => {
    sessionVersion.current++;
    setPhotoWorkspace();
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
    setSaleId(null);
    setQuick(null);
    setActiveLot(null);
    setSearch('');
    setPayoutFilter('awaiting');
    setPasswordDestination(false);
    setTab('overview');
    setMode('auth');
  }, [setPhotoWorkspace]);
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
        setPhotoWorkspace();
        activeWorkspace.current = undefined;
        setData(null);
        setForm(null);
        setSaleId(null);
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
      const workspace =
        ws.find((w) => w.id === (preferredWorkspace ?? activeWorkspace.current)) ?? ws[0];
      const current = photoAccess.current;
      if (
        current &&
        (workspace?.id !== current.urls.workspace || workspace?.role !== current.role)
      ) {
        setPhotoWorkspace();
        setForm(null);
        setSaleId(null);
        setQuick(null);
        setActiveLot(null);
        if (workspace?.id !== current.urls.workspace) {
          setData(null);
          setTab('overview');
        }
      }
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
      if (workspace) {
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
        setPhotoWorkspace(workspace);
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
    [clearSession, setPhotoWorkspace],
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
        activeAuthSession.current = undefined;
        clearSession();
        setNotice('');
        return;
      }
      if (event === 'PASSWORD_RECOVERY') setPasswordDestination(true);
      const id = authSessionId(session?.access_token);
      const sessionChanged = id && activeAuthSession.current && id !== activeAuthSession.current;
      if (id) activeAuthSession.current = id;
      if ((event === 'SIGNED_IN' && session?.user.id !== activeUser.current) || sessionChanged) {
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
      setPhotoWorkspace();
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
      const recordedSale = next.sales.find((record) => record.id === newLine.sale_id);
      setTab('sales');
      setSearch('');
      setPayoutFilter(recordedSale && awaitingPayout(recordedSale) ? 'awaiting' : 'all');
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
            : action === 'sale_price'
              ? 'Sale price updated.'
              : action === 'payout'
                ? 'Payout recorded.'
                : action === 'reverse' && form?.kind === 'reverse'
                  ? form.sale.payout_on
                    ? 'Refund recorded. Stock is available to resell.'
                    : 'Sale cancelled. Stock is available to resell.'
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
    setPhotoWorkspace();
    setForm(null);
    setSaleId(null);
    setQuick(null);
    setActiveLot(null);
    try {
      const w = workspaces.find((w) => w.id === id);
      if (!w) throw new Error('That workspace is unavailable.');
      const next = await loadSnapshot(w);
      if (version !== sessionVersion.current) return;
      setData(next);
      activeWorkspace.current = w.id;
      setPhotoWorkspace(w);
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
  function reloadWorkspace(id: string) {
    if (demo) window.location.reload();
    else void changeWorkspace(id);
  }
  function go(t: Tab) {
    setTab(t);
    setSaleId(null);
    setReportEntry(null);
    if (t === 'reports') setReportPeriod('last-6');
    if (t === 'sales') setPayoutFilter('awaiting');
    setSearch('');
    setActiveLot(null);
  }
  function openReports(period: ReportPeriod, entry: 'dates' | 'cash' | null = null) {
    go('reports');
    setReportPeriod(period);
    setReportEntry(entry);
  }
  function openTaxReports() {
    openReports(`tax:${taxYearFor(addedDay(new Date().toISOString()))}`);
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
  const reportError =
    tab === 'reports' && !busy && records
      ? !hasCompletePurchaseRecords(records)
        ? 'Some purchase records could not be loaded.'
        : !hasCompleteSaleRecords(data)
          ? 'Some sale records could not be loaded.'
          : null
      : null;
  const reportsAvailable = tab === 'reports' && !busy && !reportError;
  const purchaseCards = data.lots.filter((l) =>
    l.title.toLowerCase().includes(search.toLowerCase()),
  );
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
  const shell = (
    <div
      className={`app-shell${tab === 'overview' ? ' overview-screen' : ''}${tab === 'inventory' || tab === 'bundles' ? ' inventory-screen' : ''}${tab === 'sales' ? ' sales-screen' : ''}${secondaryScreen ? ' secondary-screen' : ''}${tab === 'more' ? ' more-screen' : ''}`}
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
              className={tab === n.id || (n.id === 'more' && moreDestination) ? 'active' : ''}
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
          {moreDestination && (
            <button className="text-link back-link" onClick={() => go('more')}>
              <ArrowLeft size={18} />
              More
            </button>
          )}
          <div
            className={`page-heading simple-heading${tab === 'inventory' ? ' stock-heading' : tab === 'sales' ? ' sales-heading' : ''}`}
          >
            <div>
              {tab !== 'sales' && tab !== 'reports' && !secondaryScreen && (
                <div className="eyebrow">HALOCLOSET TRACKER</div>
              )}
              <h1 ref={heading} tabIndex={tab === 'more' || moreDestination ? -1 : undefined}>
                {pageTitles[tab]}
              </h1>
              {tab === 'overview' && <p>Your business at a glance.</p>}
              {tab === 'self-assessment' && (
                <p>Review your recorded income and costs for your tax return.</p>
              )}
            </div>
            {tab === 'inventory' && (
              <button className="primary" onClick={() => setQuick('add')}>
                <Plus size={19} />
                Add Stock
              </button>
            )}
            {tab === 'sales' && (
              <button
                className="primary"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setQuick('sale');
                }}
              >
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
            {reportsAvailable && (
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  const exports = document.getElementById('report-exports-title');
                  exports?.scrollIntoView({ block: 'start' });
                  exports?.focus({ preventScroll: true });
                }}
              >
                <Download size={17} aria-hidden="true" />
                Export
              </button>
            )}
            {tab === 'expenses' && (
              <button
                className="primary"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  openForm({ kind: 'expense' });
                }}
              >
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
              history={() => openReports('month')}
              annualReports={openTaxReports}
              retry={() => reloadWorkspace(data.workspace.id)}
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
            <Sales
              data={data}
              demo={demo}
              summary={t}
              view={payoutFilter}
              setView={setPayoutFilter}
              search={search}
              setSearch={setSearch}
              open={(sale) => setSaleId(sale.id)}
              reports={() => openReports('last-6', 'cash')}
              stock={() => go('inventory')}
              retry={() => reloadWorkspace(data.workspace.id)}
            />
          )}
          {reportsAvailable && (
            <Reports
              key={data.workspace.id}
              data={data}
              current={financialFigures(t)}
              demo={demo}
              initialPeriod={reportPeriod}
              entry={reportEntry}
              addExpense={() => openForm({ kind: 'expense' })}
              openItem={(item) => openForm({ kind: 'edit', item })}
              notify={setNotice}
            />
          )}
          {reportError && (
            <section className="panel">
              <h2>Reports unavailable</h2>
              <p role="alert">{reportError} Reload your workspace to try again.</p>
              <button
                className="secondary"
                type="button"
                onClick={() => reloadWorkspace(data.workspace.id)}
              >
                Reload workspace
              </button>
            </section>
          )}

          {tab === 'self-assessment' && (
            <SelfAssessment
              key={data.workspace.id}
              data={records}
              busy={busy}
              retry={() => reloadWorkspace(data.workspace.id)}
            />
          )}
          {tab === 'more' && (
            <More
              demo={demo}
              busy={busy}
              workspace={data.workspace}
              go={go}
              taxReports={openTaxReports}
              signOut={signOut}
            />
          )}
          {tab === 'expenses' && (
            <Expenses
              expenses={data.expenses}
              total={t.expenses}
              reports={() => openReports('last-6', 'dates')}
            />
          )}
          {tab === 'appearance' && <ThemeControl />}
          {tab === 'account' && <AccountSettings demo={demo} email={email} />}
          {tab === 'settings' && (
            <WorkspaceSettings
              workspace={data.workspace}
              workspaces={workspaces}
              members={data.members}
              invitations={invitePanel}
              demo={demo}
              busy={busy}
              switchWorkspace={changeWorkspace}
              createWorkspace={createWorkspace}
              invite={() => openForm({ kind: 'invite' })}
              resetDemo={resetDemo}
            />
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
                aria-pressed={quick === 'addMenu'}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setQuick('addMenu');
                }}
              >
                <span className="nav-add-icon">
                  <Plus size={25} />
                </span>
                <span>Add</span>
              </button>
            )}
            <button
              className={tab === n.id || (n.id === 'more' && moreDestination) ? 'active' : ''}
              aria-current={tab === n.id ? 'page' : undefined}
              onClick={() => go(n.id)}
            >
              <n.icon size={22} />
              <span>{n.label}</span>
            </button>
          </ReactFragment>
        ))}
      </nav>
      {(quick === 'add' || quick === 'addMenu') && (
        <AddChoice
          key={quick}
          sell={quick === 'addMenu' ? () => setQuick('sale') : undefined}
          close={() => setQuick(null)}
          choose={(kind) => {
            setQuick(null);
            openForm({ kind });
          }}
        />
      )}
      {quick === 'sale' && !form && (
        <SaleChoice
          data={data}
          demo={demo}
          close={() => setQuick(null)}
          add={() => setQuick('add')}
          choose={(item) => openForm({ kind: 'sale', item })}
        />
      )}
      {sale && !form && (
        <SaleDetails
          sale={sale}
          data={data}
          demo={demo}
          close={() => setSaleId(null)}
          open={openForm}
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
          onSaved={() => {
            setForm(null);
            setQuick(null);
            setSaleId(null);
            if (
              tab === 'sales' &&
              payoutFilter === 'awaiting' &&
              (form.kind === 'payout' || form.kind === 'reverse')
            ) {
              requestAnimationFrame(() => document.getElementById('sales-view-awaiting')?.focus());
            }
          }}
          open={openForm}
          viewPurchase={(lot) => {
            setForm(null);
            setQuick(null);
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
  return <PhotoUrlContext value={photoUrls}>{shell}</PhotoUrlContext>;
}
