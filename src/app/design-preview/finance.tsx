import {
  ArrowDownToLine,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ReceiptText,
  Shirt,
  Wallet,
} from 'lucide-react';
import { csv, gbp, reportMonths, totals } from '@/lib/money';
import type { Snapshot } from '@/lib/types';
import { annualExample, overview, years, type ExampleYear } from './fixtures';
import styles from './preview.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

export function formatDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

export function money(pence: number) {
  return gbp(pence).replace(/^-/, '−');
}

export function PageHeading({ title, description }: { title: string; description: string }) {
  return (
    <header className={styles.pageHeading}>
      <h1 tabIndex={-1}>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

export function Overview({
  data,
  reports,
  history,
}: {
  data: Snapshot;
  reports: () => void;
  history: () => void;
}) {
  const figures = overview(data);
  const comparablePayouts = figures.recovered >= 0 && figures.unpaid >= 0 && figures.netPayouts > 0;

  return (
    <>
      <PageHeading title="Overview" description="Your business at a glance." />
      <div className={styles.overviewGrid}>
        <div className={styles.stack}>
          <section className={`${styles.hero} ${styles.profit}`} aria-labelledby="profit-label">
            <h2 id="profit-label">Profit after recorded expenses</h2>
            <p className={styles.heroAmount}>{money(figures.profitAfterExpenses)}</p>
            <p className={styles.heroNote}>Sold-item profit less general business expenses.</p>
            <button type="button" className={styles.heroLink} onClick={history}>
              <span>All time</span>
              <span>
                Monthly activity <ArrowUpRight aria-hidden="true" size={17} />
              </span>
            </button>
          </section>

          <section className={`${styles.surface} ${styles.sales}`} aria-labelledby="sales-label">
            <h2 id="sales-label">Sales after refunds</h2>
            <p className={styles.salesAmount}>{money(figures.salesAfterReversals)}</p>
            {data.sales.length ? (
              <>
                <div className={styles.breakdownHeading}>
                  <h3>Net payout breakdown</h3>
                  <span>After fees and refunds</span>
                </div>
                {comparablePayouts && (
                  <div className={styles.payoutTrack} aria-hidden="true">
                    {figures.recovered > 0 && (
                      <span
                        className={styles.receivedFill}
                        style={{ flexGrow: figures.recovered }}
                      />
                    )}
                    {figures.unpaid > 0 && (
                      <span className={styles.awaitingFill} style={{ flexGrow: figures.unpaid }} />
                    )}
                  </div>
                )}
                <dl className={styles.payoutRows}>
                  <div>
                    <dt>
                      <i className={styles.receivedFill} />
                      Money received
                    </dt>
                    <dd>{money(figures.recovered)}</dd>
                  </div>
                  <div>
                    <dt>
                      <i className={styles.awaitingFill} />
                      Awaiting payout
                    </dt>
                    <dd>{money(figures.unpaid)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className={styles.inlineEmpty}>
                No sales recorded yet. Payouts will appear here once you record a sale.
              </p>
            )}
          </section>
        </div>

        <div className={styles.stack}>
          <section
            className={`${styles.surface} ${styles.position}`}
            aria-label="Stock and cash position"
          >
            <div className={styles.metricRow}>
              <span className={styles.rowIcon}>
                <Shirt size={20} aria-hidden="true" />
              </span>
              <div>
                <h2>Unsold stock</h2>
                <p>Money tied up in remaining items</p>
              </div>
              <strong className={styles.metricAmount}>{money(figures.stockCost)}</strong>
            </div>
            <div className={styles.metricRow}>
              <span className={styles.rowIcon}>
                <Wallet size={20} aria-hidden="true" />
              </span>
              <div>
                <h2>Cash position</h2>
                <p>Money received less spending</p>
              </div>
              <strong
                className={`${styles.metricAmount} ${figures.cash < 0 ? styles.negative : ''}`}
              >
                {money(figures.cash)}
              </strong>
            </div>
            <details className={styles.explanation}>
              <summary>
                Understand these figures <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <dl>
                <div>
                  <dt>Profit on sold items</dt>
                  <dd>
                    {money(figures.profit)} after the cost of the items that sold and direct selling
                    costs. General expenses of {money(figures.expenses)} come off this to give the
                    headline profit.
                  </dd>
                </div>
                <div>
                  <dt>Sales after refunds</dt>
                  <dd>Sale prices less refunds and cancellations, before platform fees.</dd>
                </div>
                <div>
                  <dt>Money received</dt>
                  <dd>
                    Recorded payouts after withheld fees, less cash refunds. Awaiting payout is the
                    amount due from completed sales after recorded fees.
                  </dd>
                </div>
                <div>
                  <dt>Unsold stock</dt>
                  <dd>
                    What you paid for stock you still hold, including items returned to stock.
                  </dd>
                </div>
                <div>
                  <dt>Cash position</dt>
                  <dd>
                    Money received less all stock purchases, non-fee selling costs and general
                    expenses. Buying stock or waiting for a payout can leave cash negative even when
                    sales are profitable.
                  </dd>
                </div>
              </dl>
            </details>
          </section>

          <button
            type="button"
            className={`${styles.surface} ${styles.rowButton} ${styles.assessmentLink}`}
            onClick={reports}
          >
            <span className={styles.rowIcon}>
              <ReceiptText size={20} aria-hidden="true" />
            </span>
            <span>
              <strong>Self Assessment</strong>
              <small>2026/27 tax year · View sample summary</small>
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );
}

const reviewItems = [
  'Reconcile platform statements',
  'Review expenses and receipts',
  'Confirm accounting method',
  'Review tax adjustments and allowances',
];

export function SelfAssessment({
  year,
  setYear,
  reviewed,
  toggleReview,
  showExport,
}: {
  year: ExampleYear;
  setYear: (year: ExampleYear) => void;
  reviewed: string[];
  toggleReview: (item: string) => void;
  showExport: () => void;
}) {
  const report = annualExample(year);
  return (
    <>
      <PageHeading
        title="Self Assessment"
        description="A sample tax-year summary of business income and expenses."
      />
      <div className={styles.yearField}>
        <label className={styles.srOnly} htmlFor="tax-year">
          Tax year
        </label>
        <select
          id="tax-year"
          value={year}
          onChange={(event) => setYear(Number(event.target.value) as ExampleYear)}
        >
          {years.map((value) => (
            <option key={value} value={value}>
              {annualExample(value).label} tax year
            </option>
          ))}
        </select>
        <p>
          {formatDate(report.start)} – {formatDate(report.end)}
        </p>
      </div>
      <div className={styles.taxGrid}>
        <div className={styles.stack}>
          <section className={`${styles.hero} ${styles.taxHero}`} aria-labelledby="tax-estimate">
            <h2 id="tax-estimate">Estimated business profit before tax</h2>
            <p className={styles.heroAmount}>{money(report.estimate)}</p>
            <p className={styles.heroNote}>Illustrative cash basis · Before tax adjustments</p>
          </section>
          <section
            className={`${styles.surface} ${styles.taxLedger}`}
            aria-labelledby="ledger-title"
          >
            <h2 id="ledger-title">Income and expenses</h2>
            <dl className={styles.ledger}>
              {report.rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{money(value)}</dd>
                </div>
              ))}
              <div className={styles.ledgerTotal}>
                <dt>Total recorded expenses</dt>
                <dd>{money(report.expenses)}</dd>
              </div>
            </dl>
          </section>
        </div>
        <div className={styles.stack}>
          <section
            className={`${styles.surface} ${styles.checklist}`}
            aria-labelledby="checklist-title"
          >
            <span className={`${styles.rowIcon} ${styles.checklistIcon}`}>
              <ClipboardCheck size={20} aria-hidden="true" />
            </span>
            <h2 id="checklist-title">Before you submit</h2>
            <p>Review the records behind the figures.</p>
            {reviewItems.map((label) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={reviewed.includes(label)}
                  onChange={() => toggleReview(label)}
                />
                {label}
              </label>
            ))}
          </section>
          <div className={styles.taxExport}>
            <button
              type="button"
              className={`${styles.surface} ${styles.rowButton}`}
              onClick={showExport}
            >
              <span className={styles.rowIcon}>
                <ArrowDownToLine size={20} aria-hidden="true" />
              </span>
              <span>
                <strong>Export tax year records</strong>
                <small>Annual sample summary · CSV</small>
              </span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
            <p>
              Sample figures for design review. Confirm your records and accounting method before
              filing.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

export function annualCsv(year: ExampleYear) {
  const report = annualExample(year);
  const content = csv(
    ['Description', 'Value'],
    [
      ['Dataset', 'Synthetic design sample'],
      ['Tax year start', report.start],
      ['Tax year end', report.end],
      ['Accounting method assumption', 'Illustrative cash basis'],
      ...report.rows.map(([label, amount]) => [label, (amount / 100).toFixed(2)]),
      ['Total recorded expenses', (report.expenses / 100).toFixed(2)],
      ['Estimated business profit before tax and adjustments', (report.estimate / 100).toFixed(2)],
    ],
  );
  return `data:text/csv;charset=utf-8,${encodeURIComponent(content)}`;
}

export function History({ data }: { data: Snapshot }) {
  return (
    <>
      <PageHeading
        title="Monthly activity"
        description="Compare sold-item profit and cash movement by month."
      />
      <div className={`${styles.surface} ${styles.history}`}>
        {reportMonths('2026-10-01', '2026-12-31')
          .reverse()
          .map((month) => {
            const values = totals(data, month.start, month.end);
            return (
              <section key={month.key}>
                <h2>{month.label}</h2>
                <dl className={styles.ledger}>
                  <div>
                    <dt>Sales after refunds</dt>
                    <dd>{money(values.gross - values.revenueReversed)}</dd>
                  </div>
                  <div>
                    <dt>Profit on sold items</dt>
                    <dd>{money(values.profit)}</dd>
                  </div>
                  <div>
                    <dt>Net cash movement</dt>
                    <dd className={values.cash < 0 ? styles.negative : undefined}>
                      {money(values.cash)}
                    </dd>
                  </div>
                </dl>
              </section>
            );
          })}
      </div>
    </>
  );
}
