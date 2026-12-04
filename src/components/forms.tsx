'use client';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import { Check, ChevronDown, Package, ShoppingBag } from 'lucide-react';
import type { Item, Lot, Sale, SaleLine, Snapshot } from '@/lib/types';
import { statuses, channels } from '@/lib/types';
import { allocate, pence, gbp, profit } from '@/lib/money';
import { upload } from '@/lib/data';
import { saveDemoFile } from '@/lib/demo-files';
import { optimiseStockPhoto } from '@/lib/stock-photo';
import Modal from './modal';
import { itemName } from './simple-ui';
import StockAttachment from './stock-attachment';
import { formatAddedDate } from '@/lib/stock-dates';
import { saleAmounts, SaleItemHeading } from './sales';
import { money as displayMoney } from '@/lib/overview';
export type FormKind =
  | { kind: 'single' | 'bundle' | 'expense' | 'invite' }
  | { kind: 'edit' | 'sale' | 'price' | 'archive'; item: Item }
  | { kind: 'salePrice'; item: Item; line: SaleLine }
  | { kind: 'allocation' | 'remove'; lot: Lot }
  | { kind: 'payout' | 'reverse'; sale: Sale };
export const today = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
export function labelStatus(s: string) {
  return s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
export function Field({
  name,
  label,
  defaultValue = '',
  type = 'text',
  required = false,
  hint,
  min,
  max,
  step,
}: {
  name: string;
  label: string;
  defaultValue?: string | number;
  type?: string;
  required?: boolean;
  hint?: string;
  min?: string | number;
  max?: number;
  step?: string;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && (
          <span className="required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </span>
      <input
        name={name}
        aria-label={label}
        type={type}
        defaultValue={defaultValue}
        required={required}
        min={min}
        max={max}
        step={step}
        maxLength={type === 'text' ? 500 : undefined}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function MoneyField({
  name,
  label,
  value = 0,
  required = false,
}: {
  name: string;
  label: string;
  value?: number | null;
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <span className="required"> *</span>}
      </span>
      <div className="money-input">
        <span>£</span>
        <input
          name={name}
          inputMode="decimal"
          pattern="[0-9]{1,7}(\.[0-9]{1,2})?"
          defaultValue={value === null ? '' : (value / 100).toFixed(2)}
          required={required}
          placeholder="0.00"
          aria-label={label}
        />
      </div>
    </label>
  );
}
function Select({
  name,
  label,
  values,
  value,
}: {
  name: string;
  label: string;
  values: string[];
  value?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select name={name} defaultValue={value}>
        {values.map((v) => (
          <option key={v} value={v}>
            {v ? labelStatus(v) : 'Not set'}
          </option>
        ))}
      </select>
    </label>
  );
}
export default function RecordForm({
  form,
  data,
  demo,
  save,
  close,
  onSaved,
  open,
  viewPurchase,
}: {
  form: FormKind;
  data: Snapshot;
  demo: boolean;
  save: (action: string, payload: unknown) => Promise<void>;
  close: () => void;
  onSaved: () => void;
  open: (form: FormKind) => void;
  viewPurchase?: (lot: Lot) => void;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(
      form.kind === 'salePrice'
        ? salePricePreview(form.line)
        : form.kind === 'sale' && form.item.listing_pence !== null
          ? `Estimated profit ${displayMoney(form.item.listing_pence - form.item.cost_pence)}`
          : form.kind === 'bundle'
            ? 'Enter a cost to see the split.'
            : '',
    ),
    [lastPlatform, setLastPlatform] = useState('Vinted');
  const submitting = useRef(false);
  const stockEditor = form.kind === 'single' || form.kind === 'bundle' || form.kind === 'edit';
  const stockDialog =
    stockEditor ||
    form.kind === 'price' ||
    form.kind === 'allocation' ||
    form.kind === 'remove' ||
    form.kind === 'archive';
  const saleDialog =
    form.kind === 'sale' ||
    form.kind === 'salePrice' ||
    form.kind === 'payout' ||
    form.kind === 'reverse';
  const destructive = form.kind === 'archive' || form.kind === 'remove' || form.kind === 'reverse';
  const platformKey = 'halo-platform-' + (demo ? 'demo-' : 'live-') + data.workspace.id;
  useEffect(() => {
    try {
      const last = localStorage.getItem(platformKey);
      if (last && channels.includes(last as (typeof channels)[number])) setLastPlatform(last);
    } catch {}
  }, [platformKey]);
  const titles = {
    single: 'Add Single Item',
    bundle: 'Add Bundle',
    edit: 'Edit item',
    sale: 'Record sale',
    salePrice: 'Edit sale price',
    expense: 'Record a business expense',
    allocation: 'Adjust cost allocations',
    payout: 'Record a payout',
    reverse: form.kind === 'reverse' && form.sale.payout_on ? 'Return and refund' : 'Cancel sale',
    invite: 'Invite a workspace member',
    price: 'Edit purchase price',
    remove: 'Remove mistaken entry',
    archive: 'Archive item',
  };
  const item = 'item' in form ? form.item : undefined;
  const lot = item
    ? data.lots.find((l) => l.id === item.lot_id)
    : 'lot' in form
      ? form.lot
      : undefined;
  const lotItems = data.items.filter((i) => i.lot_id === lot?.id);
  const transaction = form.kind === 'payout' || form.kind === 'reverse' ? form.sale : null;
  const transactionLines = transaction
    ? data.lines.filter((line) => line.sale_id === transaction.id)
    : [];
  const transactionItem =
    transaction && data.items.find((record) => record.id === transactionLines[0]?.item_id);
  const transactionAmounts = transaction ? saleAmounts(transactionLines) : null;
  const hasHistory = lotItems.some(
    (i) => i.status === 'sold' || data.lines.some((l) => l.item_id === i.id),
  );
  const get = (f: FormData, n: string) => String(f.get(n) ?? '').trim();
  const money = (f: FormData, n: string, max?: number) => pence(get(f, n) || '0', max);
  function correctedPrice(f: FormData, line: SaleLine) {
    const price = pence(get(f, 'gross_pence'));
    if (price < line.fees_pence)
      throw new Error('The selling price cannot be lower than the marketplace fees.');
    return price;
  }
  async function file(f: FormData, n: string, existing: string | null = null) {
    let value = f.get(n);
    if (!(value instanceof File) || !value.size) value = f.get(`camera_${n}`);
    if (!(value instanceof File) || !value.size) return existing;
    if (value.size > 10 * 1024 * 1024) throw new Error('Files must be under 10 MB.');
    if (
      !(
        n === 'receipt'
          ? ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
          : ['image/jpeg', 'image/png', 'image/webp']
      ).includes(value.type)
    )
      throw new Error('Choose a supported image, or a PDF for receipts.');
    const attachment = n === 'photo' ? await optimiseStockPhoto(value) : value;
    if (demo) return saveDemoFile(attachment);
    return upload(data.workspace.id, attachment);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      switch (form.kind) {
        case 'price':
          await save('purchase_price', {
            item_id: form.item.id,
            purchase_pence: money(f, 'purchase_pence'),
          });
          break;
        case 'remove':
          if (get(f, 'confirmed') !== 'on') throw new Error('Confirm removal to continue.');
          await save('void_purchase', { lot_id: form.lot.id, reason: get(f, 'reason') });
          break;
        case 'archive':
          if (get(f, 'confirmed') !== 'on') throw new Error('Confirm archiving to continue.');
          await save('archive', { item_id: form.item.id, reason: get(f, 'reason') });
          break;
        case 'single':
        case 'bundle': {
          const count = form.kind === 'single' ? 1 : Number(get(f, 'count'));
          const details =
            form.kind === 'single'
              ? {
                  brand: get(f, 'brand'),
                  category: get(f, 'category'),
                  size: get(f, 'size'),
                  sku: get(f, 'sku'),
                  notes: get(f, 'notes'),
                  status: get(f, 'status'),
                  listing_pence: get(f, 'listing_pence') ? money(f, 'listing_pence') : null,
                }
              : undefined;
          await save('purchase', {
            title:
              get(f, 'title') ||
              (form.kind === 'single'
                ? `Item ${data.items.length + 1}`
                : `Bundle ${get(f, 'purchased_on')}`),
            purchased_on: get(f, 'purchased_on'),
            source: get(f, 'source'),
            purchase_pence: money(f, 'purchase_pence'),
            additional_pence: money(f, 'additional_pence'),
            count,
            photo_path: await file(f, 'photo'),
            receipt_path: await file(f, 'receipt'),
            item: details,
          });
          break;
        }
        case 'edit':
          await save('item', {
            id: form.item.id,
            title: get(f, 'title'),
            brand: get(f, 'brand'),
            category: get(f, 'category'),
            size: get(f, 'size'),
            sku: get(f, 'sku'),
            notes: get(f, 'notes'),
            status: get(f, 'status'),
            listing_pence: get(f, 'listing_pence') ? money(f, 'listing_pence') : null,
            photo_path: await file(f, 'photo', form.item.photo_path),
          });
          break;
        case 'sale':
          await save('sale', {
            item_id: form.item.id,
            gross_pence: money(f, 'gross_pence'),
            shipping_pence: money(f, 'shipping_pence'),
            fees_pence: money(f, 'fees_pence'),
            packaging_pence: money(f, 'packaging_pence'),
            other_pence: money(f, 'other_pence'),
            channel: get(f, 'channel'),
            sold_on: get(f, 'sold_on'),
            payout_on: get(f, 'payout_on') || null,
            reference: get(f, 'reference'),
            notes: get(f, 'notes'),
          });
          try {
            localStorage.setItem(platformKey, get(f, 'channel'));
          } catch {}
          break;
        case 'salePrice':
          await save('sale_price', {
            sale_id: form.line.sale_id,
            expected_gross_pence: form.line.gross_pence,
            gross_pence: correctedPrice(f, form.line),
          });
          break;
        case 'expense':
          await save('expense', {
            title: get(f, 'title'),
            spent_on: get(f, 'spent_on'),
            amount_pence: money(f, 'amount_pence'),
            notes: get(f, 'notes'),
          });
          break;
        case 'allocation':
          await save('allocate', {
            lot_id: form.lot.id,
            allocations: data.items
              .filter((i) => i.lot_id === form.lot.id)
              .map((i) => ({ id: i.id, cost_pence: money(f, i.id, 200_000_000) })),
          });
          break;
        case 'payout':
          await save('payout', { sale_id: form.sale.id, date: get(f, 'date') });
          break;
        case 'reverse':
          await save('reverse', {
            sale_id: form.sale.id,
            date: get(f, 'date'),
            kind: form.sale.payout_on ? 'refunded' : 'cancelled',
          });
          break;
        case 'invite':
          await save('invite', { email: get(f, 'email') });
          break;
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function update(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget);
    if (form.kind === 'salePrice') {
      try {
        setPreview(salePricePreview({ ...form.line, gross_pence: correctedPrice(f, form.line) }));
      } catch (err) {
        setPreview(err instanceof Error ? err.message : 'Check the selling price.');
      }
      return;
    }
    try {
      if (form.kind === 'bundle') {
        const a = allocate(
          money(f, 'purchase_pence') + money(f, 'additional_pence'),
          Number(get(f, 'count')),
        );
        setPreview(
          a.every((n) => n === a[0])
            ? `${gbp(a[0])} per item · ${a.length} ${a.length === 1 ? 'item' : 'items'}`
            : `${a.slice(0, 3).map(gbp).join(' / ')}${a.length > 3 ? '…' : ''} per item · exact penny split. Total ${gbp(a.reduce((sum, n) => sum + n, 0))}.`,
        );
      }
      if (form.kind === 'sale') {
        if (!get(f, 'gross_pence')) {
          setPreview('');
          return;
        }
        const gross = money(f, 'gross_pence');
        const fees = money(f, 'fees_pence');
        if (fees > gross) {
          setPreview('Platform fees cannot be higher than the sale price.');
          return;
        }
        setPreview(
          `Estimated profit ${displayMoney(
            profit({
              gross_pence: gross,
              cost_pence: form.item.cost_pence,
              fees_pence: fees,
              shipping_pence: money(f, 'shipping_pence'),
              packaging_pence: money(f, 'packaging_pence'),
              other_pence: money(f, 'other_pence'),
            }),
          )}`,
        );
      }
      if (form.kind === 'allocation') {
        setPreview(
          `Allocated ${gbp(data.items.filter((i) => i.lot_id === form.lot.id).reduce((a, i) => a + money(f, i.id, 200_000_000), 0))} of ${gbp(form.lot.purchase_pence + form.lot.additional_pence)}`,
        );
      }
    } catch {
      setPreview(
        form.kind === 'sale'
          ? 'Check the selling price and costs.'
          : 'Check the amounts and item count.',
      );
    }
  }
  return (
    <Modal
      title={titles[form.kind]}
      close={close}
      className={
        stockEditor
          ? 'stock-dialog stock-editor-dialog'
          : stockDialog
            ? 'stock-dialog'
            : saleDialog
              ? `sales-dialog${form.kind === 'sale' ? ' sales-editor-dialog' : ''}`
              : form.kind === 'expense'
                ? 'expense-dialog'
                : undefined
      }
      dismissible={!(stockDialog || saleDialog || form.kind === 'expense') || !busy}
      minimalHeader={saleDialog || form.kind === 'expense'}
    >
      <form
        onSubmit={submit}
        onInput={update}
        onInvalidCapture={(e) => {
          const details = (e.target as HTMLElement).closest('details');
          if (details) details.open = true;
        }}
      >
        {demo && !stockEditor && !saleDialog && form.kind !== 'expense' && (
          <p className="form-note">Demo workspace · saved only in this browser.</p>
        )}
        {(form.kind === 'single' || form.kind === 'bundle' || form.kind === 'edit') && (
          <>
            <StockAttachment
              name="photo"
              label={form.kind === 'bundle' ? 'Bundle photograph' : 'Item photograph'}
              demo={demo}
              item={item}
            />
            {form.kind !== 'bundle' && (
              <Field
                name="title"
                label="Item name"
                required={form.kind === 'edit'}
                defaultValue={
                  item
                    ? itemName(
                        item,
                        data.lots.find((l) => l.id === item.lot_id),
                      )
                    : ''
                }
                hint={form.kind === 'single' ? 'Optional — you can name it later.' : undefined}
              />
            )}
            {form.kind !== 'edit' && (
              <section className="stock-purchase-fields" aria-label="Purchase details">
                <h3>Purchase details</h3>
                <MoneyField
                  name="purchase_pence"
                  label={form.kind === 'bundle' ? 'Total purchase cost' : 'Purchase price'}
                  required
                  value={null}
                />
                {form.kind === 'bundle' && (
                  <Field
                    name="count"
                    label="Number of items"
                    type="number"
                    min={1}
                    max={500}
                    step="1"
                    defaultValue={1}
                    required
                  />
                )}
                <Field
                  name="purchased_on"
                  label="Date purchased"
                  type="date"
                  defaultValue={today()}
                  required
                />
              </section>
            )}
            {form.kind === 'edit' && (
              <section className="stock-saved-details" aria-label="Current item details">
                <dl>
                  <div>
                    <dt>Purchase cost</dt>
                    <dd>{gbp(item!.cost_pence)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{labelStatus(item!.status)}</dd>
                  </div>
                  <div>
                    <dt>Date added</dt>
                    <dd>{formatAddedDate(item!.created_at)}</dd>
                  </div>
                  {lot && (
                    <div>
                      <dt>Date purchased</dt>
                      <dd>{formatAddedDate(lot.purchased_on + 'T12:00:00Z')}</dd>
                    </div>
                  )}
                </dl>
                <div className="stock-detail-actions">
                  {hasHistory ? (
                    <p className="form-note">
                      This purchase has sale history, including any returns or refunds. Purchase
                      costs are locked. A financial correction workflow is required to change them.
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() =>
                        open(
                          lotItems.length === 1
                            ? { kind: 'price', item: item! }
                            : { kind: 'allocation', lot: lot! },
                        )
                      }
                    >
                      {lotItems.length === 1
                        ? 'Edit purchase price'
                        : 'Adjust bundle cost allocations'}
                    </button>
                  )}
                  {lot && viewPurchase && (
                    <button type="button" className="text-link" onClick={() => viewPurchase(lot)}>
                      <Package size={16} aria-hidden="true" /> View original purchase
                    </button>
                  )}
                  {!['sold', 'archived'].includes(item!.status) && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => open({ kind: 'sale', item: item! })}
                    >
                      <ShoppingBag size={16} aria-hidden="true" /> Record a sale
                    </button>
                  )}
                </div>
                {item?.archive_reason && (
                  <p className="form-note">Archived: {item.archive_reason}</p>
                )}
              </section>
            )}
            <details className="more-details">
              <summary>
                More Details{' '}
                <span>{form.kind === 'bundle' ? 'Receipt, supplier and costs' : 'Optional'}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </summary>
              <div>
                {form.kind === 'bundle' && (
                  <Field
                    name="title"
                    label="Bundle name"
                    hint="Optional — use a name you’ll recognise."
                  />
                )}
                {form.kind !== 'bundle' && (
                  <>
                    <div className="form-grid">
                      <Field name="brand" label="Brand" defaultValue={item?.brand} />
                      <Field name="size" label="Size" defaultValue={item?.size} />
                    </div>
                    <Select
                      name="category"
                      label="Category"
                      values={[
                        '',
                        'Tops',
                        'Bottoms',
                        'Dresses',
                        'Outerwear',
                        'Knitwear',
                        'Accessories',
                        'Footwear',
                        'Other',
                        ...(item?.category &&
                        ![
                          'Tops',
                          'Bottoms',
                          'Dresses',
                          'Outerwear',
                          'Knitwear',
                          'Accessories',
                          'Footwear',
                          'Other',
                        ].includes(item.category)
                          ? [item.category]
                          : []),
                      ]}
                      value={item?.category}
                    />
                    <div className="form-grid">
                      <Select
                        name="status"
                        label="Status"
                        values={
                          item?.status === 'sold'
                            ? ['sold']
                            : statuses.filter(
                                (s) =>
                                  s !== 'sold' && (s !== 'archived' || item?.status === 'archived'),
                              )
                        }
                        value={item?.status ?? 'in_stock'}
                      />
                      <Field name="sku" label="SKU" defaultValue={item?.sku} />
                    </div>
                    <MoneyField
                      name="listing_pence"
                      label="Planned selling price"
                      value={item?.listing_pence ?? null}
                    />
                    <label className="field">
                      <span>Notes</span>
                      <textarea name="notes" maxLength={4000} defaultValue={item?.notes} />
                    </label>
                  </>
                )}
                {form.kind !== 'edit' && (
                  <>
                    <Field name="source" label="Where you bought it / supplier" />
                    <MoneyField name="additional_pence" label="Extra buying costs" />
                    <p className="form-note">
                      Travel or other costs for this purchase are included in the items’ purchase
                      cost.
                    </p>
                  </>
                )}
                {form.kind === 'bundle' && (
                  <StockAttachment name="receipt" label="Receipt (optional)" receipt demo={demo} />
                )}
                {form.kind === 'edit' && (
                  <p className="form-note">
                    Changes are saved to this workspace. Sale history is kept.
                  </p>
                )}
              </div>
            </details>
            {form.kind === 'edit' && (
              <details className="more-details">
                <summary>More options</summary>
                <div className="inventory-options">
                  <button
                    type="button"
                    className="secondary stock-destructive"
                    onClick={() => open({ kind: 'remove', lot: lot! })}
                  >
                    Remove mistaken entry
                  </button>
                  <p className="form-note">
                    For stock entered by accident.{' '}
                    {lotItems.length > 1
                      ? 'The whole bundle is removed together.'
                      : 'Removes this purchase from stock and spending totals.'}
                  </p>
                  {!['sold', 'archived'].includes(item!.status) && (
                    <>
                      <button
                        type="button"
                        className="secondary stock-destructive"
                        onClick={() => open({ kind: 'archive', item: item! })}
                      >
                        Archive item
                      </button>
                      <p className="form-note">
                        For real stock that is lost, damaged or no longer available. The money you
                        spent stays in your records.
                      </p>
                    </>
                  )}
                </div>
              </details>
            )}
            {form.kind === 'edit' && data.lines.some((l) => l.item_id === item!.id) && (
              <details className="more-details">
                <summary>Sale history</summary>
                <div className="history">
                  {data.lines
                    .filter((l) => l.item_id === item!.id)
                    .map((l) => {
                      const sale = data.sales.find((s) => s.id === l.sale_id)!;
                      return (
                        <p key={l.id}>
                          {sale.sold_on} · {sale.channel} · {gbp(l.gross_pence)} · {sale.state}
                          {sale.reversed_on && ' on ' + sale.reversed_on}
                        </p>
                      );
                    })}
                </div>
              </details>
            )}
          </>
        )}
        {form.kind === 'sale' && (
          <>
            <SaleItemHeading item={form.item} name={itemName(form.item, lot)} demo={demo}>
              <p>Purchase cost {gbp(form.item.cost_pence)}</p>
            </SaleItemHeading>
            <MoneyField
              name="gross_pence"
              label="Sale price"
              required
              value={form.item.listing_pence ?? null}
            />
            <div className="form-grid sales-form-grid">
              <Select
                key={lastPlatform}
                name="channel"
                label="Selling platform"
                values={[...channels]}
                value={lastPlatform}
              />
              <Field name="sold_on" label="Date sold" type="date" defaultValue={today()} required />
            </div>
            <details className="more-details sales-form-details">
              <summary>
                Selling costs <span>Optional</span>
              </summary>
              <div>
                <MoneyField name="fees_pence" label="Marketplace fees" />
                <MoneyField name="shipping_pence" label="Postage you paid" />
                <div className="form-grid sales-form-grid">
                  <MoneyField name="packaging_pence" label="Packaging" />
                  <MoneyField name="other_pence" label="Other selling costs" />
                </div>
                <p className="form-note">
                  Enter the costs you paid. Platform fees are deducted from the payout.
                </p>
              </div>
            </details>
            <details className="more-details sales-form-details">
              <summary>
                Payout and order details <span>Optional</span>
              </summary>
              <div>
                <Field
                  name="payout_on"
                  label="Payout date (if received)"
                  type="date"
                  hint="Leave blank until the money arrives."
                />
                <Field name="reference" label="Order reference" />
                <label className="field">
                  <span>Notes</span>
                  <textarea name="notes" maxLength={4000} />
                </label>
              </div>
            </details>
          </>
        )}
        {form.kind === 'expense' && (
          <>
            <p className="expense-form-intro">
              Record general business spending here. Add stock purchases and direct selling costs to
              their original records so each cost is counted once.
            </p>
            <Field name="title" label="Expense description" required />
            <div className="form-grid">
              <MoneyField name="amount_pence" label="Amount paid" required />
              <Field
                name="spent_on"
                label="Date paid"
                type="date"
                defaultValue={today()}
                required
              />
            </div>
            <details className="expense-form-notes">
              <summary>
                Notes{' '}
                <span>
                  Optional <ChevronDown size={15} aria-hidden="true" />
                </span>
              </summary>
              <label className="field">
                <span>Notes</span>
                <textarea name="notes" maxLength={4000} />
              </label>
            </details>
          </>
        )}
        {form.kind === 'salePrice' && (
          <>
            <SaleItemHeading item={form.item} name={itemName(form.item, lot)} demo={demo}>
              <p>Awaiting payout</p>
            </SaleItemHeading>
            <dl className="sales-current-price">
              <div>
                <dt>Current selling price</dt>
                <dd>{gbp(form.line.gross_pence)}</dd>
              </div>
              <div>
                <dt>Purchase cost</dt>
                <dd>{gbp(form.line.cost_pence)}</dd>
              </div>
            </dl>
            <MoneyField
              name="gross_pence"
              label="Corrected selling price"
              value={form.line.gross_pence}
              required
            />
            <p className="sales-note">
              {demo
                ? 'The demo saves the corrected price in this browser.'
                : 'Saving updates the sale totals and keeps both prices in the transaction audit.'}
            </p>
          </>
        )}
        {form.kind === 'price' && (
          <>
            <p className="form-note">
              Correct the amount you paid for {itemName(form.item, lot)}. This replaces the original
              purchase price and updates stock value and cash totals together.
            </p>
            <MoneyField
              name="purchase_pence"
              label="Purchase price"
              value={lot!.purchase_pence}
              required
            />
            <p className="form-note">
              Extra buying costs of {gbp(lot!.additional_pence)} are retained and included in this
              item’s cost. This does not record another purchase.
            </p>
          </>
        )}
        {(form.kind === 'remove' || form.kind === 'archive') && (
          <>
            <p>
              <strong>{form.kind === 'remove' ? form.lot.title : itemName(item!, lot)}</strong>
            </p>
            {form.kind === 'remove' && hasHistory ? (
              <p className="error" role="alert">
                This purchase has sale history, including any payouts, returns or refunds. It cannot
                be removed. A financial correction workflow is required.
              </p>
            ) : (
              <>
                <p className="form-note">
                  {form.kind === 'remove'
                    ? `Remove ${lotItems.length > 1 ? `the whole bundle of ${lotItems.length} items` : 'this mistaken purchase'} from stock and exclude ${gbp(lot!.purchase_pence + lot!.additional_pence)} from purchase spending. Only use this for an entry created by mistake. Correction history and private attachments are kept.`
                    : 'Use this for real stock that is lost, damaged or no longer available. It will leave available inventory. Actual purchase spending and cash totals stay unchanged.'}
                </p>
                <Field
                  name="reason"
                  label={
                    form.kind === 'remove'
                      ? 'Why was this entry a mistake?'
                      : 'Why is this item no longer available?'
                  }
                  required
                />
                <label className="confirmation-check">
                  <input type="checkbox" name="confirmed" required />
                  <span>
                    {form.kind === 'remove'
                      ? `I confirm this ${lotItems.length > 1 ? 'whole bundle' : 'purchase'} was entered by mistake.`
                      : 'I confirm this item is no longer available.'}
                  </span>
                </label>
              </>
            )}
          </>
        )}
        {form.kind === 'allocation' && (
          <>
            <p className="form-note">
              All allocations must add up to{' '}
              {gbp(form.lot.purchase_pence + form.lot.additional_pence)}. Cost allocations are
              frozen after the first sale in this lot to preserve its cost basis.
            </p>
            {hasHistory && (
              <p className="error" role="alert">
                This purchase has sale history. A financial correction workflow is required to
                change its costs.
              </p>
            )}
            <button
              type="button"
              className="secondary"
              disabled={hasHistory}
              onClick={(e) => {
                const values = allocate(
                  form.lot.purchase_pence + form.lot.additional_pence,
                  lotItems.length,
                );
                const element = e.currentTarget.form!;
                [...lotItems]
                  .sort((a, b) => a.id.localeCompare(b.id))
                  .forEach((i, index) => {
                    (element.elements.namedItem(i.id) as HTMLInputElement).value = (
                      values[index] / 100
                    ).toFixed(2);
                  });
                setPreview(
                  `Split equally · exact total ${gbp(form.lot.purchase_pence + form.lot.additional_pence)}. Any extra pennies go in item ID order.`,
                );
              }}
            >
              Split equally
            </button>
            {data.items
              .filter((i) => i.lot_id === form.lot.id)
              .map((i) => (
                <MoneyField key={i.id} name={i.id} label={i.title} value={i.cost_pence} required />
              ))}
          </>
        )}
        {transaction && transactionAmounts && (
          <SaleItemHeading
            item={transactionItem || undefined}
            name={
              transactionLines.length > 1
                ? `${transactionLines.length} items sold together`
                : transactionItem
                  ? itemName(
                      transactionItem,
                      data.lots.find((lot) => lot.id === transactionItem.lot_id),
                    )
                  : 'Sale'
            }
            demo={demo}
          >
            <p>
              {transaction.channel} · {formatAddedDate(transaction.sold_on)}
            </p>
          </SaleItemHeading>
        )}
        {form.kind === 'payout' && transactionAmounts && (
          <>
            <dl className="sales-current-price">
              <div>
                <dt>Recorded payout after platform fees</dt>
                <dd>{gbp(transactionAmounts.gross - transactionAmounts.fees)}</dd>
              </div>
            </dl>
            <p className="sales-note">
              Enter the date the money arrived. Recording it updates money received and cash
              position. Sales and profit stay the same.
            </p>
            <Field
              name="date"
              label="Payout received on"
              type="date"
              defaultValue={today()}
              min={form.sale.sold_on}
              required
            />
          </>
        )}
        {form.kind === 'reverse' && transactionAmounts && (
          <>
            <p className="sales-note">
              {form.sale.payout_on
                ? 'Record a full refund and make the sold stock available to resell. The original sale and all recorded selling costs stay in your history.'
                : 'Cancel the unpaid sale and make the sold stock available to resell. Any recorded selling costs stay in your totals and the original sale stays in your history.'}
            </p>
            {form.sale.payout_on && (
              <dl className="sales-current-price">
                <div>
                  <dt>Full cash refund</dt>
                  <dd>{gbp(transactionAmounts.gross)}</dd>
                </div>
                <div>
                  <dt>Retained selling costs</dt>
                  <dd>{gbp(transactionAmounts.retained)}</dd>
                </div>
              </dl>
            )}
            <Field
              name="date"
              label={form.sale.payout_on ? 'Refund date' : 'Cancellation date'}
              type="date"
              defaultValue={today()}
              min={form.sale.payout_on ?? form.sale.sold_on}
              required
            />
          </>
        )}
        {form.kind === 'invite' && (
          <>
            <Field name="email" label="Member email address" type="email" required />
            <p className="form-note">
              The invitation appears when this email signs in to HaloCloset Tracker. It expires in
              seven days. Share the app URL with your collaborator; no invitation email is sent by
              this app.
            </p>
          </>
        )}
        {preview && (
          <div className="calculation" aria-live="polite">
            {preview}
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer>
          {(stockDialog || saleDialog) && busy && (
            <span className="stock-saving" role="status">
              Saving…
            </span>
          )}
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button
            className={destructive ? 'primary stock-destructive' : 'primary'}
            type="submit"
            disabled={
              busy || ((form.kind === 'remove' || form.kind === 'allocation') && hasHistory)
            }
          >
            {busy
              ? 'Saving…'
              : form.kind === 'remove'
                ? 'Confirm removal'
                : form.kind === 'archive'
                  ? 'Confirm archive'
                  : form.kind === 'price'
                    ? 'Save purchase price'
                    : form.kind === 'reverse'
                      ? form.sale.payout_on
                        ? 'Confirm refund'
                        : 'Confirm cancellation'
                      : form.kind === 'payout'
                        ? 'Save payout'
                        : form.kind === 'sale'
                          ? 'Confirm Sale'
                          : form.kind === 'single'
                            ? 'Save Item'
                            : form.kind === 'bundle'
                              ? 'Save Bundle'
                              : form.kind === 'edit' || form.kind === 'salePrice'
                                ? 'Save changes'
                                : form.kind === 'expense'
                                  ? 'Save expense'
                                  : 'Save record'}
            {!busy && <Check size={16} />}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function salePricePreview(line: SaleLine) {
  return `Updated item profit ${displayMoney(profit(line))}`;
}
