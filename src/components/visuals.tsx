'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Camera, Shirt } from 'lucide-react';
import { readDemoFile } from '@/lib/demo-files';
import type { PhotoUrls } from '@/lib/photo-urls';
import type { Item } from '@/lib/types';

export const PhotoUrlContext = createContext<PhotoUrls | null>(null);

type Photo = {
  path: string;
  scope: PhotoUrls | null;
  demo: boolean;
  url: string | null;
};

export function ItemPhoto({
  item,
  demo,
  variant,
}: {
  item: Item;
  demo: boolean;
  variant?: 'stock';
}) {
  const urls = useContext(PhotoUrlContext);
  const holder = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const path = item.photo_path;
  const current =
    photo && photo.path === path && photo.scope === urls && photo.demo === demo ? photo : null;
  const url = current?.url;

  useEffect(() => {
    if (!path || nearViewport || !holder.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px 0px' },
    );
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, [path, nearViewport]);

  useEffect(() => {
    if (!path || !nearViewport) return;
    let active = true;
    let blobUrl: string | undefined;
    const show = (url: string | null) => {
      if (active) setPhoto({ path, scope: urls, demo, url });
    };

    if (demo) {
      void readDemoFile(path)
        .then((blob) => {
          if (!active) return;
          if (blob) blobUrl = URL.createObjectURL(blob);
          show(blobUrl ?? null);
        })
        .catch(() => show(null));
    } else {
      void urls?.get(path).then(show);
    }
    return () => {
      active = false;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [path, demo, urls, nearViewport]);

  return (
    <div
      ref={holder}
      className={`item-photo tone-${item.category === 'Bottoms' ? 1 : item.category === 'Outerwear' ? 2 : 3}`}
    >
      {url ? (
        <img
          src={url}
          alt={item.title}
          loading="lazy"
          onError={() => {
            if (path) urls?.forget(path, url);
            setPhoto((shown) => (shown?.url === url ? { ...shown, url: null } : shown));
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
            {variant === 'stock' && path
              ? current
                ? 'Photo unavailable'
                : 'Loading photo…'
              : 'No photo yet'}
          </span>
        </>
      )}
    </div>
  );
}
