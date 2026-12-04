import type { FormEvent, ReactNode } from 'react';
import {
  ChartNoAxesCombined,
  ChevronRight,
  ArrowRight,
  LogOut,
  Monitor,
  Package,
  Plus,
  Receipt,
  ClipboardList,
  CalendarDays,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { gbp } from '@/lib/money';
import type { Expense, Member, Workspace } from '@/lib/types';
import { PasswordSettings } from './auth';
import { labelStatus } from './forms';

function SettingsRow({
  icon: Icon,
  label,
  description,
  onClick,
  action = false,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  description?: string;
  onClick: () => void;
  action?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`settings-row${action ? ' settings-action' : ''}`}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="settings-icon">
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="settings-copy">
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      {!action && <ChevronRight className="settings-chevron" size={17} aria-hidden="true" />}
    </button>
  );
}

export type MoreDestination =
  'expenses' | 'reports' | 'self-assessment' | 'bundles' | 'appearance' | 'settings' | 'account';

export function More({
  demo,
  busy,
  workspace,
  go,
  taxReports,
  signOut,
}: {
  demo: boolean;
  busy: boolean;
  workspace: Workspace;
  go: (destination: MoreDestination) => void;
  taxReports: () => void;
  signOut: () => void;
}) {
  return (
    <div className="more-layout">
      <section className="settings-group" aria-labelledby="business-settings">
        <h2 id="business-settings">Business</h2>
        <div className="settings-sheet">
          <SettingsRow
            icon={Receipt}
            label="Expenses"
            description="General business spending"
            onClick={() => go('expenses')}
          />
          <SettingsRow
            icon={ChartNoAxesCombined}
            label="Reports"
            description="Bookkeeping and CSV exports"
            onClick={() => go('reports')}
          />
          <SettingsRow
            icon={CalendarDays}
            label="Tax-year reports"
            description="UK tax-year date ranges"
            onClick={taxReports}
          />
          <SettingsRow
            icon={ClipboardList}
            label="Self Assessment"
            description="Annual summary for your tax return"
            onClick={() => go('self-assessment')}
          />
          <SettingsRow
            icon={Package}
            label="Purchases & Bundles"
            description="Purchase history and cost allocations"
            onClick={() => go('bundles')}
          />
        </div>
      </section>
      <div className="settings-stack">
        <section className="settings-group" aria-labelledby="preference-settings">
          <h2 id="preference-settings">Preferences</h2>
          <div className="settings-sheet">
            <SettingsRow
              icon={Monitor}
              label="Appearance"
              description="Light, Dark or System"
              onClick={() => go('appearance')}
            />
            <SettingsRow
              icon={Settings}
              label="Workspace settings"
              description={workspace.name}
              onClick={() => go('settings')}
            />
          </div>
        </section>
        <section className="settings-group" aria-labelledby="account-settings">
          <h2 id="account-settings">Account</h2>
          <div className="settings-sheet">
            <SettingsRow
              icon={ShieldCheck}
              label="Account & security"
              description={demo ? 'Local demo account' : 'Account details and password'}
              onClick={() => go('account')}
            />
            <SettingsRow
              icon={LogOut}
              label={demo ? 'Exit demo' : 'Sign out'}
              onClick={signOut}
              action
              disabled={busy}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

const paidDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatPaymentDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? paidDate.format(date) : value;
}

export function Expenses({
  expenses,
  total,
  reports,
}: {
  expenses: Expense[];
  total: number;
  reports: () => void;
}) {
  const ordered = expenses.toSorted(
    (a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at),
  );
  return (
    <div className="settings-stack">
      <section className="expense-total" aria-labelledby="expense-total-title">
        <div>
          <h2 id="expense-total-title">Recorded business expenses</h2>
          <strong>{gbp(total)}</strong>
          <small>All time</small>
        </div>
        <span className="settings-icon" aria-hidden="true">
          <Receipt size={22} strokeWidth={1.65} />
        </span>
      </section>
      <section className="settings-group" aria-labelledby="expense-list-title">
        <div className="expenses-list-heading">
          <h2 id="expense-list-title">Expense history</h2>
          <button type="button" className="text-link" onClick={reports}>
            Dates & exports <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        {ordered.length ? (
          <ul className="settings-sheet expense-list">
            {ordered.map((expense) => (
              <li key={expense.id}>
                <div className="settings-copy">
                  <strong>{expense.title}</strong>
                  <time dateTime={expense.spent_on}>{formatPaymentDate(expense.spent_on)}</time>
                </div>
                <b>{gbp(expense.amount_pence)}</b>
                {expense.notes && <p>{expense.notes}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="settings-sheet expense-empty">
            <strong>No expenses yet</strong>
            <p>Record a general business expense to start your payment history.</p>
          </div>
        )}
      </section>
    </div>
  );
}

export function AccountSettings({ demo, email }: { demo: boolean; email: string }) {
  return (
    <div className="settings-stack">
      <section className="settings-group" aria-labelledby="account-details">
        <h2 id="account-details">Account details</h2>
        <dl className="settings-sheet settings-facts">
          <div>
            <dt>{demo ? 'Account' : 'Email address'}</dt>
            <dd>{demo ? 'Demo owner' : email}</dd>
          </div>
        </dl>
        {demo && (
          <p className="settings-note">
            Password management is available when signed in to a connected workspace.
          </p>
        )}
      </section>
      {!demo && <PasswordSettings email={email} showEmail={false} />}
    </div>
  );
}

export function WorkspaceSettings({
  workspace,
  workspaces,
  members,
  invitations,
  demo,
  busy,
  switchWorkspace,
  createWorkspace,
  invite,
  resetDemo,
}: {
  workspace: Workspace;
  workspaces: Workspace[];
  members: Member[];
  invitations: ReactNode;
  demo: boolean;
  busy: boolean;
  switchWorkspace: (id: string) => void;
  createWorkspace: (event: FormEvent<HTMLFormElement>) => void;
  invite: () => void;
  resetDemo: (sample: boolean) => void;
}) {
  return (
    <div className="settings-stack">
      <section className="settings-group" aria-labelledby="workspace-details">
        <h2 id="workspace-details">Workspace details</h2>
        <div className="settings-sheet">
          {!demo && (
            <label className="workspace-select field">
              <span>Active workspace</span>
              <select
                value={workspace.id}
                disabled={busy}
                onChange={(event) => switchWorkspace(event.target.value)}
              >
                {workspaces.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <dl className="settings-facts">
            {demo && (
              <div>
                <dt>Active workspace</dt>
                <dd>{workspace.name}</dd>
              </div>
            )}
            <div>
              <dt>Your role</dt>
              <dd>{labelStatus(workspace.role)}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>GBP · integer pence</dd>
            </div>
            <div>
              <dt>Data mode</dt>
              <dd>{demo ? 'Local demo only' : 'Connected Supabase'}</dd>
            </div>
            <div>
              <dt>Workspace ID</dt>
              <dd>
                <code>{workspace.id}</code>
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <section className="settings-group" aria-labelledby="workspace-people">
        <h2 id="workspace-people">People & access</h2>
        <div className="settings-sheet">
          <dl className="settings-facts">
            {members.map((member) => (
              <div key={member.user_id}>
                <dt>
                  {member.user_id}
                  <small>{demo ? 'Sample identity' : 'User ID'}</small>
                </dt>
                <dd>{labelStatus(member.role)}</dd>
              </div>
            ))}
          </dl>
          {workspace.role === 'owner' && !demo && (
            <button type="button" className="text-link settings-inline-action" onClick={invite}>
              <Plus size={17} aria-hidden="true" /> Invite member
            </button>
          )}
        </div>
        <p className="settings-note">
          Members can manage inventory and bookkeeping. Owners can invite collaborators.
        </p>
      </section>
      {invitations}
      {demo ? (
        <details className="settings-sheet settings-disclosure">
          <summary>
            Your local demo <ChevronRight size={17} aria-hidden="true" />
          </summary>
          <div>
            <p className="settings-note">
              These actions replace the records and attachments saved in this browser’s demo.
            </p>
            <div className="settings-buttons">
              <button className="secondary" onClick={() => resetDemo(true)}>
                Restore sample demo
              </button>
              <button className="secondary" onClick={() => resetDemo(false)}>
                Start with empty demo
              </button>
            </div>
          </div>
        </details>
      ) : (
        <details className="settings-sheet settings-disclosure">
          <summary>
            Create another workspace <ChevronRight size={17} aria-hidden="true" />
          </summary>
          <form onSubmit={createWorkspace}>
            <label className="field">
              <span>New workspace name</span>
              <input name="name" required maxLength={100} />
            </label>
            <button className="secondary" disabled={busy}>
              Create workspace <Plus size={16} aria-hidden="true" />
            </button>
          </form>
        </details>
      )}
      <details className="settings-sheet settings-disclosure">
        <summary>
          Install HaloCloset Tracker <ChevronRight size={17} aria-hidden="true" />
        </summary>
        <div>
          <p className="settings-note">
            Install from your browser’s app menu. On iPhone, open in Safari and use Share → Add to
            Home Screen.
          </p>
          <p className="settings-note">
            Connected financial records require an internet connection. Private data isn’t cached
            for offline access.
          </p>
        </div>
      </details>
    </div>
  );
}
