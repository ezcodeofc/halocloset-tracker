'use client';

import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import { taxYearFor } from '@/lib/money';
import { money } from '@/lib/overview';
import {
  allowanceRows,
  assessmentGuidance,
  assessmentYears,
  expenseRows,
  incomeRows,
  paymentRows,
  selfAssessment,
  selfAssessmentCSV,
  taxYearLabel,
} from '@/lib/self-assessment';
import { addedDay } from '@/lib/stock-dates';
import type { Snapshot } from '@/lib/types';
import styles from './self-assessment.module.css';

const dayFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const formatDay = (day: string) => dayFormat.format(new Date(day));
const cashBasis = 'https://www.gov.uk/simpler-income-tax-cash-basis';
const allowanceGuide =
  'https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income';

function Ledger({
  rows,
  figures,
  total = false,
}: {
  rows: readonly (readonly [string, string])[];
  figures: Record<string, number | null>;
  total?: boolean;
}) {
  return (
    <dl className={styles.ledger}>
      {rows.map(([label, key], index) => (
        <div key={key} className={total && index === rows.length - 1 ? styles.total : undefined}>
          <dt>{label}</dt>
          <dd>{figures[key] == null ? '—' : money(figures[key])}</dd>
        </div>
      ))}
    </dl>
  );
}

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.card}>
      <summary>
        {title}
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className={styles.disclosureBody}>{children}</div>
    </details>
  );
}

export default function SelfAssessment({
  data,
  busy = false,
  preview = false,
  retry,
}: {
  data: Snapshot | null;
  busy?: boolean;
  preview?: boolean;
  retry?: () => void;
}) {
  const id = useId();
  const today = addedDay(new Date().toISOString());
  const currentYear = taxYearFor(today);
  const [selected, setSelected] = useState<number>();
  const years = useMemo(() => (data ? assessmentYears(data, today) : []), [data, today]);
  const year = selected !== undefined && years.includes(selected) ? selected : currentYear;
  const report = useMemo(
    () => (data && !busy ? selfAssessment(data, year, new Date(`${today}T12:00:00Z`)) : null),
    [data, busy, year, today],
  );
  const className = `${styles.page}${preview ? ` ${styles.preview}` : ''}`;

  if (busy) return <p role="status">Loading Self Assessment records…</p>;
  if (!report)
    return (
      <section className={className}>
        <div className={styles.card}>
          <h2>Self Assessment unavailable</h2>
          <p role="alert">Some workspace records could not be loaded.</p>
          {retry && (
            <button className="secondary" onClick={retry}>
              Reload workspace
            </button>
          )}
        </div>
      </section>
    );

  const { figures, tax, end, yearToDate, warnings } = report;
  return (
    <div className={className}>
      <div className={styles.period}>
        <div>
          <label htmlFor={`${id}-year`}>UK tax year</label>
          <select
            id={`${id}-year`}
            value={year}
            onChange={(event) => setSelected(Number(event.target.value))}
          >
            {years.map((value) => (
              <option key={value} value={value}>
                {taxYearLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.dates} aria-live="polite">
          <strong>
            {formatDay(tax.start)} – {formatDay(tax.end)}
          </strong>
          <p>{yearToDate ? `Year to date through ${formatDay(end)}` : 'Completed tax year'}</p>
        </div>
      </div>

      <section className={styles.hero} aria-labelledby={`${id}-profit`}>
        <h2 id={`${id}-profit`}>
          Provisional business {figures.profit < 0 ? 'loss' : 'profit'} before tax
        </h2>
        <p className={styles.amount}>{report.hasActivity ? money(figures.profit) : '—'}</p>
        <p>
          {report.incomplete
            ? 'Incomplete estimate · some dates need checking'
            : 'Recorded income less recorded business costs'}
        </p>
      </section>

      {!report.hasActivity && <p role="status">{assessmentGuidance.empty}</p>}
      {warnings.length > 0 && (
        <section className={styles.warning} aria-labelledby={`${id}-warnings`}>
          <h2 id={`${id}-warnings`}>Records to check</h2>
          <ul>
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.breakdowns}>
        <section className={styles.card} aria-labelledby={`${id}-income`}>
          <h2 id={`${id}-income`}>Trading income</h2>
          <Ledger rows={incomeRows} figures={figures} total />
        </section>
        <section className={styles.card} aria-labelledby={`${id}-expenses`}>
          <h2 id={`${id}-expenses`}>Business expenses</h2>
          <Ledger rows={expenseRows} figures={figures} total />
        </section>
      </div>

      <Disclosure title="Trading allowance comparison">
        {figures.afterAllowance === null ? (
          <p>{report.allowanceUnavailable}</p>
        ) : (
          <Ledger rows={allowanceRows} figures={figures} />
        )}
        <p>
          {assessmentGuidance.allowance} <a href={allowanceGuide}>Check eligibility on GOV.UK</a>.
        </p>
      </Disclosure>

      <Disclosure title="Payment information">
        <h3>Dated cash movements</h3>
        <p>
          {formatDay(tax.start)} – {formatDay(end)}
          {report.paymentsIncomplete && ' · incomplete'}
        </p>
        <Ledger rows={paymentRows} figures={figures} total />
        <h3>Current balance across all tax years</h3>
        <p>
          As at {formatDay(today)}
          {report.balanceIncomplete && ' · incomplete'}
        </p>
        <Ledger rows={[['Current awaiting payout', 'awaiting']]} figures={figures} />
        <p>
          {assessmentGuidance.payments} Payout figures are shown separately from trading income.
        </p>
      </Disclosure>

      <section className={styles.card} aria-labelledby={`${id}-guidance`}>
        <h2 id={`${id}-guidance`}>Before you submit</h2>
        <p>{assessmentGuidance.estimate}</p>
        <p>{assessmentGuidance.verify}</p>
        <ul className={styles.links}>
          <li>
            <a href={cashBasis}>Cash basis</a>
          </li>
          <li>
            <a href={`${cashBasis}/income-and-expenses-under-cash-basis`}>
              Recording income and expenses
            </a>
          </li>
          <li>
            <a href="https://www.gov.uk/expenses-if-youre-self-employed">Allowable expenses</a>
          </li>
          <li>
            <a href="https://www.gov.uk/self-assessment-tax-returns/deadlines">Filing deadlines</a>
          </li>
        </ul>
      </section>

      <div>
        <a
          className={styles.download}
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(selfAssessmentCSV(report))}`}
          download={`halocloset-self-assessment-${taxYearLabel(year, '-')}.csv`}
        >
          <Download size={17} aria-hidden="true" />
          Download annual summary CSV
        </a>
      </div>
    </div>
  );
}
