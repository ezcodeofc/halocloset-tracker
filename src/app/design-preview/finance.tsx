import {
  ArrowDownToLine,
  ChartNoAxesColumnIncreasing,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ReceiptText,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { csv, reportMonths, totals } from '@/lib/money';
import { money } from '@/lib/overview';
import { OverviewFigures } from '@/components/overview';
import type { Snapshot } from '@/lib/types';
import { annualExample, years, type ExampleYear } from './fixtures';
import styles from './preview.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
export function formatDate(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

export { money } from '@/lib/overview';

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
  return (
    <>
      <PageHeading title="Overview" description="Your business at a glance." />
      <OverviewFigures
        data={data}
        history={history}
        annualReport={{
          label: 'Self Assessment',
          detail: '2026/27 tax year · View sample summary',
          open: reports,
        }}
      />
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
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                showExport();
              }}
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
