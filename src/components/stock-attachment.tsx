'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, FileText, ImagePlus, Shirt } from 'lucide-react';
import type { Item } from '@/lib/types';
import { ItemPhoto } from './visuals';

const images = 'image/jpeg,image/png,image/webp';

export default function StockAttachment({
  name,
  label,
  receipt = false,
  item,
  demo,
}: {
  name: string;
  label: string;
  receipt?: boolean;
  item?: Item;
  demo: boolean;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (receipt || !file || !images.split(',').includes(file.type) || file.size > 10 * 1024 * 1024)
      return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, receipt]);

  function select(event: ChangeEvent<HTMLInputElement>, other: HTMLInputElement | null) {
    const next = event.target.files?.[0] ?? null;
    if (other) other.value = '';
    setPreview('');
    setPreviewFailed(false);
    setFile(next);
  }

  function clear() {
    if (gallery.current) gallery.current.value = '';
    if (camera.current) camera.current.value = '';
    setFile(null);
    setPreview('');
    setPreviewFailed(false);
    gallery.current?.focus();
  }

  const saved = !file && item?.photo_path;

  return (
    <div className={`stock-attachment${receipt ? ' stock-receipt' : ''}`}>
      {!receipt && (
        <div className="stock-attachment-preview">
          {preview && !previewFailed ? (
            <img
              src={preview}
              alt={`Selected ${label.toLowerCase()}`}
              onError={() => setPreviewFailed(true)}
            />
          ) : saved ? (
            <ItemPhoto item={item!} demo={demo} variant="stock" />
          ) : (
            <Shirt size={26} strokeWidth={1.4} aria-hidden="true" />
          )}
        </div>
      )}
      <div className="stock-attachment-info">
        <strong>{label}</strong>
        <p>
          {receipt ? 'Image or PDF · up to 10 MB' : 'Optional · JPG, PNG or WebP · up to 10 MB'}
        </p>
        {file && (
          <div className="stock-attachment-filename">
            <span role="status">{file.name}</span>
            <button type="button" className="text-link" onClick={clear}>
              Clear selection
            </button>
          </div>
        )}
        {saved && <small>Saved photo</small>}
        {previewFailed && <small>Preview unavailable. You can choose another file.</small>}
        <div className="stock-attachment-actions">
          <label className="stock-file-target">
            {receipt ? (
              <FileText size={16} aria-hidden="true" />
            ) : (
              <ImagePlus size={16} aria-hidden="true" />
            )}
            {receipt ? 'Choose file' : 'Choose photo'}
            <input
              ref={gallery}
              aria-label={label}
              name={name}
              type="file"
              accept={receipt ? `${images},application/pdf` : images}
              onChange={(e) => select(e, camera.current)}
            />
          </label>
          {!receipt && (
            <label className="stock-file-target">
              <Camera size={16} aria-hidden="true" /> Take a photo
              <input
                ref={camera}
                name={`camera_${name}`}
                aria-label={`Camera for ${label}`}
                type="file"
                accept={images}
                capture="environment"
                onChange={(e) => select(e, gallery.current)}
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
