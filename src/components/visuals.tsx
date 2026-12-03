'use client';
import { useEffect, useState } from 'react';
import { Camera, Shirt } from 'lucide-react';
import { browserClient } from '@/lib/supabase/client';
import { readDemoFile } from '@/lib/demo-files';
import type { Item } from '@/lib/types';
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
