import {
  ArrowDownToLine,
  ArrowUpRight,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  List,
  ReceiptText,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { csv, gbp, reportMonths, totals } from '@/lib/money';
import type { Snapshot } from '@/lib/types';
import { annualExample, overview, years, type ExampleYear } from './fixtures';
import styles from './preview.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const contextualPounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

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

  return (
    <>
      <PageHeading title="Overview" description="Your business at a glance." />
      <div className={styles.overviewGrid}>
        <section className={styles.hero} aria-labelledby="profit-label">
          <h2 id="profit-label">Overall profit</h2>
          <p className={styles.heroAmount}>{money(figures.profitAfterExpenses)}</p>
          <p className={styles.heroNote}>What you’ve made after costs and expenses.</p>
          <button type="button" className={styles.heroLink} onClick={history}>
            <span>All time</span>
            <span>
              Monthly activity <ArrowUpRight aria-hidden="true" size={17} />
            </span>
          </button>
        </section>

        <div className={styles.stack}>
          <section
            className={`${styles.surface} ${styles.summaryCard}`}
            aria-label="Sales and profit"
          >
            <MoneyRows
              rows={[
                ['Total sales', figures.salesAfterReversals],
                ['Profit on sold items', figures.profit],
              ]}
            />
            {!data.sales.length && <p className={styles.inlineEmpty}>No sales recorded yet.</p>}
          </section>
          <section className={`${styles.surface} ${styles.summaryCard}`} aria-label="Spending">
            <MoneyRows
              rows={[
                ['Money spent on stock', figures.purchaseSpending],
                ['Money spent in total', figures.invested],
              ]}
            />
          </section>
        </div>

        <FinancialBreakdown figures={figures} />
        <button
          type="button"
          className={`${styles.surface} ${styles.rowButton} ${styles.overviewAction}`}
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
    </>
  );
}

function MoneyRows({
  rows,
}: {
  rows: ReadonlyArray<readonly [label: string, amount: number, total?: boolean]>;
}) {
  return (
    <dl className={styles.ledger}>
      {rows.map(([label, amount, total]) => (
        <div key={label} className={total ? styles.ledgerTotal : undefined}>
          <dt>{label}</dt>
          <dd>{money(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function FinancialBreakdown({ figures }: { figures: ReturnType<typeof overview> }) {
  const comparablePayouts = figures.recovered >= 0 && figures.unpaid >= 0 && figures.netPayouts > 0;
  const difference = contextualPounds.format(Math.abs(figures.cash) / 100);
  const cashExplanation =
    figures.cash < 0
      ? `You’ve spent ${difference} more than you’ve received so far.`
      : figures.cash > 0
        ? `You’ve received ${difference} more than you’ve spent so far.`
        : 'You’ve received exactly what you’ve spent so far.';

  return (
    <details className={`${styles.surface} ${styles.disclosure} ${styles.overviewAction}`}>
      <summary className={styles.rowButton}>
        <span className={styles.rowIcon}>
          <List size={20} aria-hidden="true" />
        </span>
        <span>
          <strong>Financial breakdown</strong>
          <small>See where your money goes.</small>
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>

      <div className={styles.breakdownGrid}>
        <section aria-labelledby="sales-payouts">
          <h2 id="sales-payouts">Sales and payouts</h2>
          <MoneyRows
            rows={[
              ['Sales before refunds', figures.gross],
              ['Refunds and cancellations', -figures.revenueReversed],
              ['Total sales', figures.salesAfterReversals, true],
            ]}
          />
          <p>Total sales accounts for refunds and cancellations before platform fees.</p>
          <div className={styles.breakdownHeading}>
            <h3>Payouts</h3>
            <span>After fees and refunds</span>
          </div>
          {comparablePayouts && (
            <div className={styles.payoutTrack} aria-hidden="true">
              {figures.recovered > 0 && (
                <span className={styles.receivedFill} style={{ flexGrow: figures.recovered }} />
              )}
              {figures.unpaid > 0 && (
                <span className={styles.awaitingFill} style={{ flexGrow: figures.unpaid }} />
              )}
            </div>
          )}
          <dl className={styles.payoutRows}>
            <div>
              <dt>
                <i className={styles.receivedFill} aria-hidden="true" />
                Money received
              </dt>
              <dd>{money(figures.recovered)}</dd>
            </div>
            <div>
              <dt>
                <i className={styles.awaitingFill} aria-hidden="true" />
                Awaiting payout
              </dt>
              <dd>{money(figures.unpaid)}</dd>
            </div>
          </dl>
          <p>
            Money received counts recorded payouts after withheld fees and cash refunds. Awaiting
            payout is what’s due from completed sales after recorded fees.
          </p>
        </section>

        <section aria-labelledby="spending">
          <h2 id="spending">Where your money went</h2>
          <MoneyRows
            rows={[
              ['Money spent on stock', figures.purchaseSpending],
              ['Other selling costs', figures.otherSellingCosts],
              ['General business expenses', figures.expenses],
              ['Money spent in total', figures.invested, true],
            ]}
          />
          <p>
            Stock spending includes all recorded purchases and acquisition costs. Other selling
            costs include postage and packaging. Platform fees already come out of payouts, so they
            don’t count again here.
          </p>
        </section>

        <section aria-labelledby="profit-reconciliation">
          <h2 id="profit-reconciliation">How profit adds up</h2>
          <MoneyRows
            rows={[
              ['Total sales', figures.salesAfterReversals],
              ['Cost of items sold', -figures.costOfSales],
              ['Platform fees', -figures.platformFees],
              ['Other selling costs', -figures.otherSellingCosts],
              ['Profit on sold items', figures.profit, true],
              ['General business expenses', -figures.expenses],
              ['Overall profit', figures.profitAfterExpenses, true],
            ]}
          />
          <p>
            Sold-item profit accounts for stock that sold and its selling costs. General business
            expenses come off next to give overall profit.
          </p>
        </section>

        <section aria-labelledby="stock-cash">
          <h2 id="stock-cash">Stock and cash</h2>
          <MoneyRows rows={[['Money in unsold stock', figures.stockCost]]} />
          <p>What you paid for stock you still hold, including items returned to stock.</p>
          <div className={styles.cashSummary}>
            <h3>Overall cash position</h3>
            <strong className={figures.cash < 0 ? styles.negative : undefined}>
              {money(figures.cash)}
            </strong>
            <p>{cashExplanation}</p>
          </div>
          <p>
            Cash position tracks recorded money in and out of the business. Your bank balance may
            differ. Payouts still due are shown under Sales and payouts.
          </p>
        </section>
      </div>
    </details>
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
  const months = reportMonths('2026-10-01', '2026-12-31').map((month) => {
    const values = totals(data, month.start, month.end);
    return {
      label: month.label,
      sales: values.gross - values.revenueReversed,
      profit: values.profit,
      cash: values.cash,
    };
  });
  const plotted = months.flatMap(({ sales, profit }) => [sales, profit]);
  const minimum = Math.min(0, ...plotted);
  const maximum = Math.max(0, ...plotted);
  const range = maximum - minimum || 1;

  return (
    <>
      <PageHeading
        title="Monthly activity"
        description="Compare sales, sold-item profit and cash movement by month."
      />
      <details className={`${styles.surface} ${styles.disclosure} ${styles.historyChart}`}>
        <summary className={styles.rowButton}>
          <span className={styles.rowIcon}>
            <ChartNoAxesColumnIncreasing size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>Monthly chart</strong>
            <small>Total sales and profit on sold items</small>
          </span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className={styles.chartContent}>
          <p>Exact amounts are listed below by month.</p>
          <div
            aria-hidden="true"
            style={{ '--zero': `${(-minimum / range) * 100}%` } as CSSProperties}
          >
            <div className={styles.chartLegend}>
              <span>
                <i className={styles.awaitingFill} />
                Total sales
              </span>
              <span>
                <i className={styles.receivedFill} />
                Profit on sold items
              </span>
            </div>
            {months.map(({ label, sales, profit }) => (
              <div className={styles.chartMonth} key={label}>
                <span>{label}</span>
                <div className={styles.chartBars}>
                  {[sales, profit].map((value, index) => (
                    <div key={index}>
                      <span
                        className={index === 0 ? styles.awaitingFill : styles.receivedFill}
                        style={{
                          marginInlineStart: `${((Math.min(0, value) - minimum) / range) * 100}%`,
                          width: `${(Math.abs(value) / range) * 100}%`,
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </details>
      <div className={`${styles.surface} ${styles.history}`}>
        {[...months].reverse().map(({ label, sales, profit, cash }) => {
          return (
            <section key={label}>
              <h2>{label}</h2>
              <dl className={styles.ledger}>
                <div>
                  <dt>Total sales</dt>
                  <dd>{money(sales)}</dd>
                </div>
                <div>
                  <dt>Profit on sold items</dt>
                  <dd>{money(profit)}</dd>
                </div>
                <div>
                  <dt>Net cash movement</dt>
                  <dd className={cash < 0 ? styles.negative : undefined}>{money(cash)}</dd>
                </div>
              </dl>
            </section>
          );
        })}
      </div>
    </>
  );
}
