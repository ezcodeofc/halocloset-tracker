'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Ellipsis,
  House,
  Moon,
  Plus,
  ReceiptText,
  Shirt,
  ShoppingBag,
  Sun,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import Modal from '@/components/modal';
import { pence } from '@/lib/money';
import type { Item, Sale, SaleLine, Snapshot } from '@/lib/types';
import {
  examplePurchase,
  exampleSnapshot,
  scenarios,
  type ExampleYear,
  type Scenario,
} from './fixtures';
import {
  annualCsv,
  formatDate,
  History,
  money,
  Overview,
  PageHeading,
  SelfAssessment,
} from './finance';
import styles from './preview.module.css';

const navigation = [
  { value: 'home', label: 'Home', icon: House },
  { value: 'stock', label: 'Stock', icon: Shirt },
  { value: 'add', label: 'Add', icon: Plus },
  { value: 'sales', label: 'Sales', icon: ShoppingBag },
  { value: 'more', label: 'More', icon: Ellipsis },
] as const;

type View = Exclude<(typeof navigation)[number]['value'], 'add'> | 'assessment' | 'history';
type Sheet =
  | { kind: 'workspace' | 'add' | 'export' }
  | { kind: 'stock'; item: Item }
  | { kind: 'sale'; sale: Sale; line: SaleLine; item: Item };
type Purchase = ReturnType<typeof examplePurchase>;
const options = Object.keys(scenarios) as Scenario[];

function RowIcon({ icon: Icon }: { icon: typeof Shirt }) {
  return (
    <span className={styles.rowIcon}>
      <Icon size={20} aria-hidden="true" />
    </span>
  );
}

function Stock({
  data,
  add,
  show,
}: {
  data: Snapshot;
  add: () => void;
  show: (item: Item) => void;
}) {
  const stock = data.items.filter((item) => item.status !== 'sold');
  return (
    <>
      <PageHeading title="Stock" description="Items you still hold in this sample workspace." />
      <section className={`${styles.surface} ${styles.list}`} aria-label="Sample stock">
        {stock.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.rowButton}
            onClick={() => show(item)}
          >
            <RowIcon icon={Shirt} />
            <span>
              <strong>{item.title}</strong>
              <small>
                {item.status === 'listed'
                  ? 'Listed'
                  : item.status === 'returned'
                    ? 'Returned to stock'
                    : 'In stock'}
              </small>
            </span>
            <span className={styles.listAmount}>{money(item.cost_pence)}</span>
            <ChevronRight className={styles.listChevron} size={16} aria-hidden="true" />
          </button>
        ))}
      </section>
      <button type="button" className={styles.primary} onClick={add}>
        <Plus size={18} aria-hidden="true" /> Add sample stock
      </button>
    </>
  );
}

function saleStatus(sale: Sale) {
  if (sale.state === 'refunded') return 'Refunded';
  if (sale.state === 'cancelled') return 'Cancelled';
  return sale.payout_on ? 'Payout recorded' : 'Awaiting payout';
}

function Sales({ data, show }: { data: Snapshot; show: (sheet: Sheet) => void }) {
  return (
    <>
      <PageHeading title="Sales" description="Sample orders and their payout status." />
      {data.sales.length ? (
        <section className={`${styles.surface} ${styles.list}`} aria-label="Sample sales">
          {[...data.sales]
            .sort((a, b) => b.sold_on.localeCompare(a.sold_on))
            .map((sale) => {
              const line = data.lines.find((entry) => entry.sale_id === sale.id);
              const item = data.items.find((entry) => entry.id === line?.item_id);
              if (!line || !item) return null;
              return (
                <button
                  key={sale.id}
                  type="button"
                  className={styles.rowButton}
                  onClick={() => show({ kind: 'sale', sale, line, item })}
                >
                  <RowIcon icon={ShoppingBag} />
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {sale.channel} · {saleStatus(sale)}
                    </small>
                  </span>
                  <span className={styles.listAmount}>{money(line.gross_pence)}</span>
                  <ChevronRight className={styles.listChevron} size={16} aria-hidden="true" />
                </button>
              );
            })}
        </section>
      ) : (
        <section className={`${styles.surface} ${styles.message}`}>
          <RowIcon icon={ShoppingBag} />
          <h2>No sales yet</h2>
          <p>
            Stock and purchase spending appear in Overview while you’re waiting for your first sale.
          </p>
        </section>
      )}
    </>
  );
}

function AddStock({ save }: { save: (title: string, amount: number) => void }) {
  const [error, setError] = useState<{ field: 'title' | 'amount'; message: string } | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get('title')).trim();
    if (!title) {
      setError({ field: 'title', message: 'Enter an item name.' });
      form.querySelector('input')?.focus();
      return;
    }
    try {
      save(title, pence(String(values.get('amount'))));
    } catch (problem) {
      setError({
        field: 'amount',
        message: problem instanceof Error ? problem.message : 'Enter a valid amount.',
      });
      form.querySelector<HTMLInputElement>('[name="amount"]')?.focus();
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p>
        Try adding a sample item for this session. In the tracker, you can take or choose a photo
        directly from Add Stock.
      </p>
      <label>
        Item name
        <input
          name="title"
          maxLength={75}
          placeholder="e.g. Linen shirt"
          required
          aria-invalid={error?.field === 'title'}
          aria-describedby={error?.field === 'title' ? 'stock-error' : undefined}
        />
      </label>
      <label>
        Purchase cost (£)
        <input
          name="amount"
          inputMode="decimal"
          placeholder="0.00"
          required
          aria-invalid={error?.field === 'amount'}
          aria-describedby={error?.field === 'amount' ? 'stock-error' : undefined}
        />
      </label>
      {error && (
        <p id="stock-error" role="alert" className={styles.negative}>
          {error.message}
        </p>
      )}
      <button type="submit" className={styles.primary}>
        Add sample item
      </button>
    </form>
  );
}

export default function DesignPreview() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [view, setView] = useState<View>('home');
  const [financeParent, setFinanceParent] = useState<'home' | 'more'>('home');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [interactive, setInteractive] = useState(false);
  const [scenario, setScenario] = useState<Scenario>('awaiting');
  const [loading, setLoading] = useState(false);
  const [added, setAdded] = useState<Purchase[]>([]);
  const [notice, setNotice] = useState('');
  const [year, setYear] = useState<ExampleYear>(2026);
  const [reviewed, setReviewed] = useState<Partial<Record<ExampleYear, string[]>>>({});
  const main = useRef<HTMLElement>(null);
  const previousView = useRef(view);
  const available = scenario === 'unavailable' ? null : exampleSnapshot(scenario);
  const data = available && {
    ...available,
    lots: [...available.lots, ...added.map(({ lot }) => lot)],
    items: [...added.map(({ item }) => item), ...available.items],
  };

  useEffect(() => setInteractive(true), []);

  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    window.scrollTo(0, 0);
    main.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    if (!loading) return;
    const retry = window.setTimeout(() => {
      setScenario('awaiting');
      setLoading(false);
    }, 600);
    return () => window.clearTimeout(retry);
  }, [loading]);

  function selectScenario(value: Scenario) {
    if (value !== scenario) setAdded([]);
    setScenario(value);
    setLoading(false);
    setNotice('');
    setView('home');
    setSheet(null);
  }

  function openFinance(target: 'assessment' | 'history', parent: 'home' | 'more') {
    if (target === 'assessment' && parent === 'home') setYear(2026);
    setFinanceParent(parent);
    setView(target);
    setNotice('');
  }

  function addPurchase(title: string, amount: number) {
    setAdded((current) => [
      ...current,
      examplePurchase(`added-${current.length}`, title, amount, '2026-12-02'),
    ]);
    setSheet(null);
    setView('stock');
    setNotice(`${title} added to sample stock.`);
  }

  const finance = view === 'assessment' || view === 'history';
  const needsDataset =
    view === 'home' || view === 'stock' || view === 'sales' || view === 'history';

  return (
    <div className={styles.shell} data-preview-theme={theme}>
      <a className={styles.skip} href="#design-main">
        Skip to content
      </a>
      <header className={styles.masthead}>
        <div className={styles.topbar}>
          <button
            className={styles.brand}
            type="button"
            aria-label="HaloCloset home"
            onClick={() => setView('home')}
          >
            <span className={styles.brandMark} aria-hidden="true" />
            <span>HaloCloset</span>
          </button>
          <div className={styles.previewLabel}>
            <i aria-hidden="true" /> Sample data
          </div>
          <div className={styles.headerControls}>
            <div className={styles.themeToggle} role="group" aria-label="Preview theme">
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Light mode"
                aria-pressed={theme === 'light'}
                onClick={() => setTheme('light')}
              >
                <Sun size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Dark mode"
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme('dark')}
              >
                <Moon size={16} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.account}`}
              aria-label="Sample workspace"
              aria-haspopup="dialog"
              onClick={() => setSheet({ kind: 'workspace' })}
            >
              <UserRound size={19} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main
        ref={main}
        id="design-main"
        className={`${styles.content} ${view === 'home' || view === 'assessment' ? '' : styles.narrow}`}
      >
        {finance && (
          <button type="button" className={styles.back} onClick={() => setView(financeParent)}>
            <ChevronLeft size={18} aria-hidden="true" />{' '}
            {financeParent === 'home' ? 'Overview' : 'More'}
          </button>
        )}
        <div role="status" className={notice ? styles.notice : styles.srOnly}>
          {notice}
        </div>
        {needsDataset && !data ? (
          <>
            <PageHeading
              title={
                view === 'stock'
                  ? 'Stock'
                  : view === 'sales'
                    ? 'Sales'
                    : view === 'history'
                      ? 'Monthly activity'
                      : 'Overview'
              }
              description="Sample workspace"
            />
            <section className={`${styles.surface} ${styles.message}`} aria-busy={loading}>
              {loading ? (
                <>
                  <h2>Loading sample figures</h2>
                  <div className={styles.skeleton} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                </>
              ) : (
                <>
                  <RowIcon icon={CircleAlert} />
                  <h2>Sample figures are unavailable</h2>
                  <p role="alert">
                    This example simulates a load error. Retry to return to the Awaiting payout
                    sample.
                  </p>
                  <button type="button" className={styles.primary} onClick={() => setLoading(true)}>
                    Retry
                  </button>
                </>
              )}
            </section>
          </>
        ) : (
          <>
            {view === 'home' && data && (
              <Overview
                data={data}
                reports={() => openFinance('assessment', 'home')}
                history={() => openFinance('history', 'home')}
              />
            )}
            {view === 'stock' && data && (
              <Stock
                data={data}
                add={() => setSheet({ kind: 'add' })}
                show={(item) => setSheet({ kind: 'stock', item })}
              />
            )}
            {view === 'sales' && data && <Sales data={data} show={setSheet} />}
            {view === 'history' && data && <History data={data} />}
            {view === 'assessment' && (
              <SelfAssessment
                year={year}
                setYear={setYear}
                reviewed={reviewed[year] ?? []}
                toggleReview={(item) =>
                  setReviewed((all) => {
                    const current = all[year] ?? [];
                    return {
                      ...all,
                      [year]: current.includes(item)
                        ? current.filter((entry) => entry !== item)
                        : [...current, item],
                    };
                  })
                }
                showExport={() => setSheet({ kind: 'export' })}
              />
            )}
            {view === 'more' && (
              <>
                <PageHeading title="More" description="Reports and sample workspace settings." />
                <section
                  className={`${styles.surface} ${styles.list}`}
                  aria-label="Reports and settings"
                >
                  <button
                    type="button"
                    className={styles.rowButton}
                    onClick={() => openFinance('assessment', 'more')}
                  >
                    <RowIcon icon={ReceiptText} />
                    <span>
                      <strong>Self Assessment</strong>
                      <small>See the tax-year example</small>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.rowButton}
                    onClick={() => openFinance('history', 'more')}
                  >
                    <RowIcon icon={TrendingUp} />
                    <span>
                      <strong>Monthly activity</strong>
                      <small>Review sales, profit and cash</small>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.rowButton}
                    aria-haspopup="dialog"
                    onClick={() => setSheet({ kind: 'workspace' })}
                  >
                    <RowIcon icon={UserRound} />
                    <span>
                      <strong>Sample workspace</strong>
                      <small>{scenarios[scenario]}</small>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </section>
              </>
            )}
          </>
        )}
      </main>

      <footer className={styles.dock}>
        <nav className={styles.navigation} aria-label="Preview navigation">
          {navigation.map(({ value, label, icon: Icon }) => {
            const active = value === (finance ? financeParent : view);
            return (
              <button
                key={value}
                type="button"
                className={value === 'add' ? styles.addNav : undefined}
                aria-current={active ? 'true' : undefined}
                aria-haspopup={value === 'add' ? 'dialog' : undefined}
                disabled={value === 'add' && (!data || !interactive)}
                onClick={() => {
                  if (value === 'add') setSheet({ kind: 'add' });
                  else {
                    setNotice('');
                    setView(value);
                  }
                }}
              >
                <span>
                  <Icon size={21} aria-hidden="true" />
                </span>
                {label}
              </button>
            );
          })}
        </nav>
      </footer>

      {sheet?.kind === 'workspace' && (
        <Modal title="Sample workspace" close={() => setSheet(null)}>
          <p>Choose a scenario to see how the design handles different balances and states.</p>
          <div className={styles.scenarioList} aria-label="Sample scenarios" role="group">
            {options.map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={scenario === value}
                onClick={() => selectScenario(value)}
              >
                {scenarios[value]}
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {sheet?.kind === 'add' && (
        <Modal title="Add stock" close={() => setSheet(null)}>
          <AddStock save={addPurchase} />
        </Modal>
      )}
      {sheet?.kind === 'stock' && (
        <Modal title={sheet.item.title} close={() => setSheet(null)}>
          <dl className={styles.ledger}>
            <div>
              <dt>Purchase cost</dt>
              <dd>{money(sheet.item.cost_pence)}</dd>
            </div>
            <div>
              <dt>Added to stock</dt>
              <dd>{formatDate(sheet.item.created_at.slice(0, 10))}</dd>
            </div>
          </dl>
        </Modal>
      )}
      {sheet?.kind === 'sale' && (
        <Modal title={sheet.item.title} close={() => setSheet(null)}>
          <p>
            {sheet.sale.channel} · {saleStatus(sheet.sale)}
          </p>
          <dl className={styles.ledger}>
            <div>
              <dt>Sale price</dt>
              <dd>{money(sheet.line.gross_pence)}</dd>
            </div>
            <div>
              <dt>Marketplace fees</dt>
              <dd>{money(-sheet.line.fees_pence)}</dd>
            </div>
            {sheet.sale.state === 'completed' && (
              <div>
                <dt>{sheet.sale.payout_on ? 'Recorded payout' : 'Expected payout'}</dt>
                <dd>{money(sheet.line.gross_pence - sheet.line.fees_pence)}</dd>
              </div>
            )}
            {sheet.sale.state === 'refunded' && (
              <div>
                <dt>Recorded cash refund</dt>
                <dd>{money(-sheet.line.gross_pence)}</dd>
              </div>
            )}
          </dl>
        </Modal>
      )}
      {sheet?.kind === 'export' && (
        <Modal title="Export tax year records" close={() => setSheet(null)}>
          <p>
            Download the totals shown for this sample tax year, including the assumptions and date
            range.
          </p>
          <a
            className={styles.primary}
            href={annualCsv(year)}
            download={`halocloset-sample-tax-year-${year}.csv`}
          >
            Download sample CSV
          </a>
        </Modal>
      )}
    </div>
  );
}
