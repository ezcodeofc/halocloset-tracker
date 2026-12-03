'use client';
import { useEffect, useState } from 'react';
import { Camera, Shirt } from 'lucide-react';
import { browserClient } from '@/lib/supabase/client';
import { readDemoFile } from '@/lib/demo-files';
import type { Snapshot, Item } from '@/lib/types';
import { totals, gbp } from '@/lib/money';
export function ItemPhoto({
  item,
  demo,
  variant,
}: {
  item: Item;
  demo: boolean;
  variant?: 'stock';
}) {
  const [url, setUrl] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let active = true,
      blobUrl = '';
    setUrl('');
    setUnavailable(false);
    if (!item.photo_path) return;
    const missing = () => {
      if (active) setUnavailable(true);
    };
    if (demo) {
      readDemoFile(item.photo_path)
        .then((blob) => {
          if (active && blob) {
            blobUrl = URL.createObjectURL(blob);
            setUrl(blobUrl);
          } else missing();
        })
        .catch(missing);
    } else {
      browserClient()
        .storage.from('tracker-private')
        .createSignedUrl(item.photo_path, 600)
        .then(({ data }) => {
          if (active && data) setUrl(data.signedUrl);
          else missing();
        })
        .catch(missing);
    }
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [item.photo_path, demo]);
  return (
    <div
      className={`item-photo tone-${item.category === 'Bottoms' ? 1 : item.category === 'Outerwear' ? 2 : 3}`}
    >
      {url ? (
        <img
          src={url}
          alt={item.title}
          loading="lazy"
          onError={() => {
            setUrl('');
            setUnavailable(true);
          }}
        />
      ) : (
        <>
          {variant === 'stock' ? (
            <Shirt size={25} strokeWidth={1.4} aria-hidden="true" />
          ) : (
            <Camera size={25} strokeWidth={1} />
          )}
          <span>
            {variant === 'stock' && item.photo_path
              ? unavailable
                ? 'Photo unavailable'
                : 'Loading photo…'
              : 'No photo yet'}
          </span>
        </>
      )}
    </div>
  );
}
export function Chart({ data, year }: { data: Snapshot; year: number }) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const start = `${year}-${String(i + 1).padStart(2, '0')}-01`,
      end = `${year}-${String(i + 1).padStart(2, '0')}-31`;
    return totals(data, start, end);
  });
  const max = Math.max(100, ...months.flatMap((m) => [m.gross, m.profit]));
  const min = Math.min(0, ...months.map((m) => m.profit));
  const x = (i: number) => 48 + i * 57,
    y = (v: number) => 32 + ((max - v) / (max - min)) * 170;
  const baseline = y(0);
  const ticks = min < 0 ? [max, max / 2, 0, min] : [max, max / 2, 0];
  return (
    <div className="chart">
      <svg
        viewBox="0 0 720 250"
        role="img"
        aria-label={`Monthly gross sales and realised profit in ${year}. Values also available in the table below.`}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1="44" y1={y(v)} x2="700" y2={y(v)} stroke="#e7e6e1" strokeDasharray="3 5" />
            <text x="0" y={y(v) + 4} fontSize="11" fill="#626b62">
              £{Math.round(v / 100)}
            </text>
          </g>
        ))}
        {months.map((m, i) => (
          <g key={i}>
            <title>
              {new Date(year, i, 1).toLocaleDateString('en-GB', { month: 'long' })}: sales{' '}
              {gbp(m.gross)}, profit {gbp(m.profit)}
            </title>
            <rect
              x={x(i)}
              y={y(m.gross)}
              width="15"
              height={Math.max(1, baseline - y(m.gross))}
              rx="3"
              fill="var(--chart-sale)"
            />
            <rect
              x={x(i) + 18}
              y={m.profit < 0 ? baseline : y(m.profit)}
              width="15"
              height={Math.max(1, Math.abs(baseline - y(m.profit)))}
              rx="3"
              fill={m.profit < 0 ? '#be6a58' : 'var(--chart-profit)'}
            />
            <text x={x(i) + 15} y="230" textAnchor="middle" fontSize="11" fill="#626b62">
              {new Date(year, i, 1).toLocaleDateString('en-GB', { month: 'short' })}
            </text>
          </g>
        ))}
      </svg>
      <details className="chart-table">
        <summary>View monthly figures</summary>
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Gross sales</th>
              <th>Realised profit</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m, i) => (
              <tr key={i}>
                <td>{new Date(year, i, 1).toLocaleDateString('en-GB', { month: 'long' })}</td>
                <td>{gbp(m.gross)}</td>
                <td>{gbp(m.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
