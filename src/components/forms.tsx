'use client';
import { useState, useRef, type FormEvent } from 'react';
import { Camera, Upload, ArrowRight, Check } from 'lucide-react';
import type { Item, Lot, Sale, Snapshot } from '@/lib/types';
import { statuses, channels } from '@/lib/types';
import { allocate, pence, gbp, costs } from '@/lib/money';
import { upload } from '@/lib/data';
import { saveDemoFile } from '@/lib/demo-files';
import Modal from './modal';
export type FormKind =
  | { kind: 'single' | 'bundle' | 'expense' | 'invite' }
  | { kind: 'edit' | 'sale'; item: Item }
  | { kind: 'allocation'; lot: Lot }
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
            {labelStatus(v)}
          </option>
        ))}
      </select>
    </label>
  );
}
function PhotoInput({
  name,
  label = 'Item photograph',
  receipt = false,
}: {
  name: string;
  label?: string;
  receipt?: boolean;
}) {
  const [filename, setFilename] = useState('');
  const gallery = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  return (
    <div className="photo-picker">
      <label className="upload">
        <Upload size={21} />
        <span>
          <strong>{filename || label}</strong>
          <small>
            {receipt ? 'Image or PDF · up to 10 MB' : 'Choose an image · optional · up to 10 MB'}
          </small>
        </span>
        <input
          ref={gallery}
          aria-label={label}
          name={name}
          type="file"
          accept={
            receipt
              ? 'image/jpeg,image/png,image/webp,application/pdf'
              : 'image/jpeg,image/png,image/webp'
          }
          onChange={(e) => {
            setFilename(e.target.files?.[0]?.name ?? '');
            if (camera.current) camera.current.value = '';
          }}
        />
      </label>
      {!receipt && (
        <label className="camera-trigger">
          <Camera size={15} /> Take a photo
          <input
            ref={camera}
            name={`camera_${name}`}
            aria-label={`Camera for ${label}`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => {
              setFilename(e.target.files?.[0]?.name ?? '');
              if (gallery.current) gallery.current.value = '';
            }}
          />
        </label>
      )}
    </div>
  );
}
export default function RecordForm({
  form,
  data,
  demo,
  save,
  close,
}: {
  form: FormKind;
  data: Snapshot;
  demo: boolean;
  save: (action: string, payload: unknown) => Promise<void>;
  close: () => void;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState('');
  const titles = {
    single: 'Add an item',
    bundle: 'Add a purchase bundle',
    edit: 'Edit item',
    sale: 'Record a sale',
    expense: 'Record a business expense',
    allocation: 'Adjust cost allocations',
    payout: 'Record a payout',
    reverse: 'Return or cancel a sale',
    invite: 'Invite a workspace member',
  };
  const item = 'item' in form ? form.item : undefined;
  const get = (f: FormData, n: string) => String(f.get(n) ?? '').trim();
  const money = (f: FormData, n: string) => pence(get(f, n) || '0');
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
    if (demo) return saveDemoFile(value);
    return upload(data.workspace.id, value);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      switch (form.kind) {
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
            title: get(f, 'title'),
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
              .map((i) => ({ id: i.id, cost_pence: money(f, i.id) })),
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
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }
  function update(e: FormEvent<HTMLFormElement>) {
    const f = new FormData(e.currentTarget);
    try {
      if (form.kind === 'bundle') {
        const a = allocate(
          money(f, 'purchase_pence') + money(f, 'additional_pence'),
          Number(get(f, 'count')),
        );
        setPreview(
          `${a.length} items · ${a.map(gbp).slice(0, 3).join(', ')}${a.length > 3 ? '…' : ''}. Total ${gbp(a.reduce((a, n) => a + n, 0))}.`,
        );
      }
      if (form.kind === 'sale') {
        setPreview(
          `Realised item profit: ${gbp(money(f, 'gross_pence') - form.item.cost_pence - ['shipping_pence', 'fees_pence', 'packaging_pence', 'other_pence'].reduce((a, n) => a + money(f, n), 0))}`,
        );
      }
      if (form.kind === 'allocation') {
        setPreview(
          `Allocated ${gbp(data.items.filter((i) => i.lot_id === form.lot.id).reduce((a, i) => a + money(f, i.id), 0))} of ${gbp(form.lot.purchase_pence + form.lot.additional_pence)}`,
        );
      }
    } catch {
      setPreview('Check the amounts and item count.');
    }
  }
  return (
    <Modal title={titles[form.kind]} close={close}>
      <form onSubmit={submit} onInput={update}>
        {demo && <p className="form-note">Demo workspace · saved only in this browser.</p>}
        {(form.kind === 'single' || form.kind === 'bundle' || form.kind === 'edit') && (
          <>
            <PhotoInput
              name="photo"
              label={form.kind === 'bundle' ? 'Bundle photograph' : 'Item photograph'}
            />
            <Field
              name="title"
              label={form.kind === 'bundle' ? 'Bundle title' : 'Item title'}
              required
              defaultValue={item?.title}
            />
            {(form.kind === 'single' || form.kind === 'edit') && (
              <>
                <div className="form-grid">
                  <Field name="brand" label="Brand" defaultValue={item?.brand} />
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
                  <Field name="size" label="Size" defaultValue={item?.size} />
                  <Field name="sku" label="SKU" defaultValue={item?.sku} />
                </div>
                <div className="form-grid">
                  <Select
                    name="status"
                    label="Status"
                    values={
                      item?.status === 'sold' ? ['sold'] : statuses.filter((s) => s !== 'sold')
                    }
                    value={item?.status ?? 'in_stock'}
                  />
                  <MoneyField
                    name="listing_pence"
                    label="Intended listing price"
                    value={item?.listing_pence ?? null}
                  />
                </div>
              </>
            )}
            {form.kind !== 'edit' && (
              <>
                <div className="form-grid">
                  <MoneyField name="purchase_pence" label="Purchase price" required />
                  <MoneyField name="additional_pence" label="Acquisition costs" />
                </div>
                <div className="form-grid">
                  <Field
                    name="purchased_on"
                    label="Purchase date"
                    type="date"
                    defaultValue={today()}
                    required
                  />
                  <Field name="source" label="Source / supplier" />
                </div>
                {form.kind === 'bundle' && (
                  <>
                    <Field
                      name="count"
                      label="Number of items"
                      type="number"
                      min={1}
                      max={500}
                      step="1"
                      defaultValue={1}
                      required
                      hint="Creates individual items with exact penny allocations."
                    />
                    <PhotoInput name="receipt" label="Receipt (optional)" receipt />
                  </>
                )}
              </>
            )}
            {form.kind === 'edit' && (
              <p className="form-note">
                Purchase cost {gbp(item!.cost_pence)} · edit cost allocations in the original
                purchase lot.
              </p>
            )}
            {form.kind !== 'bundle' && (
              <label className="field">
                <span>Notes</span>
                <textarea name="notes" maxLength={4000} defaultValue={item?.notes} />
              </label>
            )}
            {form.kind === 'edit' && data.lines.some((l) => l.item_id === item!.id) && (
              <div className="history">
                <h3>Sale history</h3>
                {data.lines
                  .filter((l) => l.item_id === item!.id)
                  .map((l) => {
                    const s = data.sales.find((s) => s.id === l.sale_id)!;
                    return (
                      <p key={l.id}>
                        {s.sold_on} · {s.channel} · {gbp(l.gross_pence)} · {s.state}
                        {s.reversed_on && ` on ${s.reversed_on}`}
                      </p>
                    );
                  })}
              </div>
            )}
          </>
        )}
        {form.kind === 'sale' && (
          <>
            <div className="form-note">
              <strong>{form.item.title}</strong>
              <br />
              Allocated purchase cost {gbp(form.item.cost_pence)}
            </div>
            <div className="form-grid">
              <MoneyField
                name="gross_pence"
                label="Gross sale price"
                required
                value={form.item.listing_pence ?? 0}
              />
              <Select name="channel" label="Marketplace" values={[...channels]} value="Vinted" />
              <Field
                name="sold_on"
                label="Actual sale date"
                type="date"
                defaultValue={today()}
                required
              />
              <Field name="payout_on" label="Payout date (if received)" type="date" />
            </div>
            <h3>Direct selling costs</h3>
            <div className="form-grid">
              <MoneyField name="shipping_pence" label="Seller-paid shipping" />
              <MoneyField name="fees_pence" label="Marketplace fees" />
              <MoneyField name="packaging_pence" label="Packaging" />
              <MoneyField name="other_pence" label="Other selling costs" />
            </div>
            <p className="form-note">
              Fees are withheld from the payout. Shipping, packaging and other costs are treated as
              paid on the sale date. Record only costs you bear.
            </p>
            <Field name="reference" label="Marketplace order reference" />
            <label className="field">
              <span>Notes</span>
              <textarea name="notes" maxLength={4000} />
            </label>
          </>
        )}
        {form.kind === 'expense' && (
          <>
            <Field name="title" label="Expense description" required />
            <div className="form-grid">
              <Field
                name="spent_on"
                label="Date paid"
                type="date"
                defaultValue={today()}
                required
              />
              <MoneyField name="amount_pence" label="Amount paid" required />
            </div>
            <label className="field">
              <span>Notes</span>
              <textarea name="notes" maxLength={4000} />
            </label>
            <p className="form-note">
              General business expenses only. Item purchases and direct selling costs are recorded
              in their own workflows to avoid double counting.
            </p>
          </>
        )}
        {form.kind === 'allocation' && (
          <>
            <p className="form-note">
              All allocations must add up to{' '}
              {gbp(form.lot.purchase_pence + form.lot.additional_pence)}. Cost allocations are
              frozen after the first sale in this lot to preserve its cost basis.
            </p>
            {data.items
              .filter((i) => i.lot_id === form.lot.id)
              .map((i) => (
                <MoneyField key={i.id} name={i.id} label={i.title} value={i.cost_pence} required />
              ))}
          </>
        )}
        {form.kind === 'payout' && (
          <>
            <p className="form-note">
              Record the date funds actually arrived. Gross sale value minus marketplace fees is
              treated as the cash receipt.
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
        {form.kind === 'reverse' && (
          <>
            <p className="form-note">
              {form.sale.payout_on
                ? 'Record a full refund and return the item to stock. The original sale and costs stay in history.'
                : 'Cancel this unpaid sale and return the item to stock. Any incurred shipping and packaging costs stay in history.'}{' '}
              Partial refunds are not supported in this beta.
            </p>
            <Field
              name="date"
              label={form.sale.payout_on ? 'Refund date' : 'Cancellation date'}
              type="date"
              defaultValue={today()}
              min={form.sale.payout_on ?? form.sale.sold_on}
              required
            />
            <p className="form-note">
              {form.sale.payout_on
                ? `Full cash refund: ${gbp(data.lines.filter((l) => l.sale_id === form.sale.id).reduce((a, l) => a + l.gross_pence, 0))}. Marketplace fees and direct selling costs are not assumed to be refunded.`
                : 'An unpaid sale with marketplace fees requires fee reconciliation before cancellation.'}
            </p>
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
          <button type="button" className="secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={busy}>
            {busy
              ? 'Saving…'
              : form.kind === 'reverse'
                ? 'Confirm return'
                : form.kind === 'sale'
                  ? 'Save sale'
                  : 'Save record'}
            {!busy && <Check size={16} />}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
