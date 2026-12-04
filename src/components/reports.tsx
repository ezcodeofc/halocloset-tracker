import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Download, Plus } from 'lucide-react';
import { monthIndex, taxYear } from '@/lib/money';
import { money } from '@/lib/overview';
import { addedDay } from '@/lib/stock-dates';
import { reportCSV, reportExports, type ReportExport } from '@/lib/report-csv';
import {
  periodReport,
  reportDays,
  reportPresets,
  reportRangeError,
  reportTaxYears,
  resolveReportRange,
  type FinancialFigures,
  type ReportMonth,
  type ReportPeriod,
  type ReportRange,
} from '@/lib/reporting';
import { stockAge } from '@/lib/stock-age';
import type { Item, Snapshot } from '@/lib/types';
import ReportChart, { MonthPager, netMovement, REPORT_MONTHS_PER_PAGE } from './report-chart';
import ReportInsights from './report-insights';
import styles from './reports.module.css';

const dateLabel = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function dateText(date: string) {
  return dateLabel.format(new Date(date));
}

function formatDates({ start, end }: ReportRange) {
  return start === end ? dateText(start) : dateText(start) + ' – ' + dateText(end);
}

type FigureRow = [label: string, pence: number, kind?: 'total' | 'net'];

function Figures({ rows }: { rows: FigureRow[] }) {
  return (
    <dl className={styles.figures}>
      {rows.map(([label, value, kind]) => (
        <div key={label} data-total={!!kind}>
          <dt>{label}</dt>
          <dd>{kind === 'net' ? netMovement(value) : money(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function MonthlyFigures({ months, today }: { months: ReportMonth[]; today: string }) {
  const [page, setPage] = useState(0);
  const first = page * REPORT_MONTHS_PER_PAGE;
  return (
    <section className={styles.section} aria-labelledby="report-monthly-title">
      <h2 id="report-monthly-title">Monthly figures</h2>
      <MonthPager months={months} page={page} onPage={setPage} label="Monthly figures pages" />
      <div className={styles.disclosures}>
        {months.slice(first, first + REPORT_MONTHS_PER_PAGE).map((month) => {
          const f = month.figures;
          return (
            <details key={month.key}>
              <summary>
                <span>
                  {month.label}
                  {month.partial && <small>{formatDates(month)} · Partial month</small>}
                  {!month.partial && month.start <= today && today < month.end && (
                    <small>In progress</small>
                  )}
                </span>
                <span className={styles.monthProfit}>
                  <small>Overall profit</small>
                  <b>{money(f.profitAfterExpenses)}</b>
                </span>
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <Figures
                rows={[
                  ['Sales before refunds', f.gross],
                  ['Refunds and cancellations', -f.revenueReversed],
                  ['Total sales', f.salesAfterReversals, 'total'],
                  ['Profit on sold items', f.profit],
                  ['General business expenses', -f.expenses],
                  ['Overall profit', f.profitAfterExpenses, 'total'],
                  ['Money spent on stock', f.purchaseSpending],
                  ['Money spent in total', f.invested],
                  ['Money received', f.recovered],
                  ['Net cash movement', f.cash, 'net'],
                ]}
              />
            </details>
          );
        })}
      </div>
    </section>
  );
}

type ReportEntry = 'dates' | 'cash' | null;

export default function Reports({
  data,
  current,
  demo,
  initialPeriod,
  entry,
  addExpense,
  openItem,
  notify,
}: {
  data: Snapshot;
  current: FinancialFigures;
  demo: boolean;
  initialPeriod: ReportPeriod;
  entry: ReportEntry;
  addExpense: () => void;
  openItem: (item: Item) => void;
  notify: (message: string) => void;
}) {
  const today = addedDay(new Date().toISOString());
  const [period, setPeriod] = useState(initialPeriod);
  const [metricIndex, setMetricIndex] = useState(0);
  const [custom, setCustom] = useState({ start: today, end: today });
  const periodSelect = useRef<HTMLSelectElement>(null);
  const cashDetails = useRef<HTMLDetailsElement>(null);
  const days = useMemo(() => reportDays(data), [data]);
  const stock = useMemo(() => stockAge(data, today), [data, today]);
  const { start, end } = resolveReportRange(period, today, days, custom);
  const rangeError = reportRangeError({ start, end });
  const valid = rangeError === null;
  const report = useMemo(
    () => (valid ? periodReport(data, { start, end }) : null),
    [data, end, start, valid],
  );
  const figures = report?.figures;
  const hasPartialMonths = report && (report.months[0].partial || report.months.at(-1)?.partial);
  const chartDay = today < start ? start : today > end ? end : today;

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (entry === 'dates') periodSelect.current?.focus();
      if (entry === 'cash' && cashDetails.current) {
        cashDetails.current.open = true;
        cashDetails.current.querySelector('summary')?.focus();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [entry]);

  function exportFile(kind: ReportExport) {
    if (!report) return;
    const content = reportCSV(data, kind, { start, end }, report);
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'halocloset-' + (demo ? 'DEMO-' : '') + kind + '-' + start + '-' + end + '.csv';
    link.click();
    URL.revokeObjectURL(url);
    notify(reportExports[kind].label + ' export downloaded.');
  }

  return (
    <div className={styles.reports}>
      <section className={styles.period} aria-label="Reporting dates">
        <label htmlFor="report-period">Report period</label>
        <select
          id="report-period"
          ref={periodSelect}
          value={period}
          onChange={(event) => {
            const next = event.target.value as ReportPeriod;
            if (next === 'custom') setCustom({ start, end });
            setPeriod(next);
          }}
        >
          {reportPresets.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <optgroup label="UK tax years">
            {reportTaxYears(today, days, period).map((year) => (
              <option key={year} value={'tax:' + year}>
                UK tax year {year}–{String(year + 1).slice(-2)}
                {taxYear(year).start <= today && today <= taxYear(year).end ? ' (current)' : ''}
              </option>
            ))}
          </optgroup>
          <option value="all">All time</option>
          <option value="custom">Custom date range</option>
        </select>
        {period === 'custom' && (
          <div className={styles.customDates}>
            <label>
              Report start
              <input
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={custom.start}
                aria-invalid={!valid}
                onChange={(event) => setCustom({ ...custom, start: event.target.value })}
              />
            </label>
            <label>
              Report end
              <input
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={custom.end}
                aria-invalid={!valid}
                onChange={(event) => setCustom({ ...custom, end: event.target.value })}
              />
            </label>
          </div>
        )}
        {valid ? (
          <div className={styles.dates} role="status">
            <strong>{formatDates({ start, end })}</strong>
            {start <= today && end > today && <span>In progress</span>}
            {hasPartialMonths && <span>Includes partial months</span>}
          </div>
        ) : (
          <p role="alert" className={styles.dateError}>
            {rangeError}
          </p>
        )}
      </section>

      {report && figures && (
        <>
          <ReportChart
            key={start + end}
            figures={figures}
            months={report.months}
            hasActivity={report.hasActivity}
            formatDates={formatDates}
            metricIndex={metricIndex}
            setMetric={setMetricIndex}
            today={today}
            initialPage={Math.floor(
              (monthIndex(chartDay) - monthIndex(start)) / REPORT_MONTHS_PER_PAGE,
            )}
          />
          <div className={styles.summaries}>
            <section className={styles.section} aria-labelledby="report-summary-title">
              <h2 id="report-summary-title">Period summary</h2>
              <Figures
                rows={[
                  ['Total sales', figures.salesAfterReversals],
                  ['Profit on sold items', figures.profit],
                  ['General business expenses', figures.expenses],
                  ['Overall profit', figures.profitAfterExpenses, 'total'],
                ]}
              />
            </section>
            <section className={styles.section} aria-labelledby="report-cash-title">
              <h2 id="report-cash-title">Cash movement</h2>
              <Figures
                rows={[
                  ['Money received', figures.recovered],
                  ['Money spent in total', figures.invested],
                  ['Net cash movement', figures.cash, 'net'],
                ]}
              />
              <p>Cash recorded in the selected period.</p>
            </section>
          </div>
        </>
      )}

      <ReportInsights
        platforms={report?.platforms}
        stock={stock}
        stockCost={current.stockCost}
        openItem={openItem}
      />

      <section className={styles.balances} aria-labelledby="report-balances-title">
        <h2 id="report-balances-title">Current balances</h2>
        <p>These balances reflect the workspace today, regardless of the report dates.</p>
        <Figures
          rows={[
            ['Awaiting payout', current.unpaid],
            ['Money in unsold stock', current.stockCost],
          ]}
        />
      </section>

      {report && figures && (
        <>
          <section className={styles.section} aria-labelledby="report-reconciliation-title">
            <h2 id="report-reconciliation-title">Financial reconciliation</h2>
            <div className={styles.disclosures}>
              <details>
                <summary>
                  Profit reconciliation <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <Figures
                  rows={[
                    ['Sales before refunds', figures.gross],
                    ['Refunds and cancellations', -figures.revenueReversed],
                    ['Total sales', figures.salesAfterReversals, 'total'],
                    ['Cost of items sold, net of restored stock', -figures.costOfSales],
                    ['Marketplace fees', -figures.platformFees],
                    ['Other selling costs', -figures.otherSellingCosts],
                    ['Profit on sold items', figures.profit, 'total'],
                    ['General business expenses', -figures.expenses],
                    ['Overall profit', figures.profitAfterExpenses, 'total'],
                  ]}
                />
                <p>
                  Sale prices and direct costs use the sale date. Refunds and cancellations reverse
                  the sale value and restore its allocated stock cost on the reversal date. Recorded
                  selling costs stay in the original sale period. Historical figures reflect the
                  latest bookkeeping corrections.
                </p>
                <p>
                  Current archived stock at purchase cost:{' '}
                  <strong>{money(current.archivedCost)}</strong>. Archiving takes items out of the
                  unsold-stock balance and keeps their spending in the original purchase period.
                  Profit stays as recorded when an item is archived.
                </p>
              </details>
              <details ref={cashDetails}>
                <summary>
                  Cash reconciliation <ChevronDown size={18} aria-hidden="true" />
                </summary>
                <Figures
                  rows={[
                    ['Recorded payouts after withheld fees', figures.receipts],
                    ['Cash refunds', -figures.refunds],
                    ['Money received', figures.recovered, 'total'],
                    ['Stock expenditure', -figures.purchaseSpending],
                    ['Other selling costs', -figures.otherSellingCosts],
                    ['General business expenses', -figures.expenses],
                    ['Money spent in total', figures.invested, 'total'],
                    ['Net cash movement', figures.cash, 'net'],
                  ]}
                />
                <p>
                  Payouts and cash refunds use the dates they were recorded against. Postage,
                  packaging and other costs paid by the business use the sale date. Withheld fees
                  already reduce payouts.
                </p>
                <p>
                  All-time tracker cash position: <strong>{money(current.cash)}</strong>. This is
                  recorded cash movement across the full history. Bank balances also reflect opening
                  balances and activity outside the tracker.
                </p>
              </details>
            </div>
          </section>
          <MonthlyFigures key={start + end} months={report.months} today={today} />
          <section className={styles.section} aria-labelledby="report-expenses-title">
            <div className={styles.sectionHeading}>
              <h2 id="report-expenses-title">Business expenses</h2>
              <button
                className="text-link"
                type="button"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  addExpense();
                }}
              >
                <Plus size={17} aria-hidden="true" /> Add expense
              </button>
            </div>
            {report.expenses.length ? (
              <ul className={styles.expenseList}>
                {report.expenses.map((expense) => (
                  <li key={expense.id}>
                    <div>
                      <strong>{expense.title}</strong>
                      <time dateTime={expense.spent_on}>{dateText(expense.spent_on)}</time>
                    </div>
                    <b>{money(expense.amount_pence)}</b>
                    {expense.notes && <p>{expense.notes}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.emptyNote}>No general expenses recorded in this period.</p>
            )}
          </section>
        </>
      )}

      <section className={styles.section} aria-labelledby="report-exports-title">
        <h2 id="report-exports-title" tabIndex={-1} className={styles.exportsHeading}>
          CSV exports
        </h2>
        <p>
          {valid
            ? 'Export records dated ' + formatDates({ start, end }) + '.'
            : 'Choose valid report dates to enable exports.'}
        </p>
        <div className={styles.exports}>
          {(Object.keys(reportExports) as ReportExport[]).map((kind) => (
            <button type="button" key={kind} disabled={!valid} onClick={() => exportFile(kind)}>
              <span>
                <strong>{reportExports[kind].label}</strong>
                <small>{reportExports[kind].detail}</small>
              </span>
              <Download size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
        <p>
          The Sales CSV includes records with a sale, payout or reversal dated in the selected
          period. Its original gross sale values can include sales made outside those dates. Use
          Total sales in the report for sales after refunds and cancellations.
        </p>
      </section>
    </div>
  );
}
