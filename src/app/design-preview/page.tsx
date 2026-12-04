import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = {
  title: 'HaloCloset · Design preview',
  robots: { index: false, follow: false },
};

export default async function DesignPreviewPage() {
  if (process.env.NODE_ENV === 'development') {
    const { default: DesignPreview } = await import('./design-preview');
    return <DesignPreview />;
  }
  notFound();
}
