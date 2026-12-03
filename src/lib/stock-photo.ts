const longestEdge = 1200;
const targetBytes = 300_000;
const maxDecodedPixels = 40_000_000;

async function hasAnimation(file: File) {
  if (file.type === 'image/jpeg') return false;
  const bytes = new DataView(await file.arrayBuffer());
  const webp = file.type === 'image/webp';
  const animation = webp ? 0x414e494d : 0x6163544c; // ANIM or acTL
  for (let offset = webp ? 12 : 8; offset + 8 <= bytes.byteLength;) {
    if (bytes.getUint32(offset + (webp ? 0 : 4)) === animation) return true;
    const length = bytes.getUint32(offset + (webp ? 4 : 0), webp);
    offset += length + (webp ? 8 + (length % 2) : 12);
  }
  return false;
}

export async function optimiseStockPhoto(file: File): Promise<File> {
  const url = URL.createObjectURL(file);
  let canvas: HTMLCanvasElement | undefined;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const edge = Math.max(width, height);
    if (!width || !height || width * height > maxDecodedPixels) return file;
    if ((edge <= longestEdge && file.size <= targetBytes) || (await hasAnimation(file)))
      return file;

    const scale = Math.min(1, longestEdge / edge);
    const surface = document.createElement('canvas');
    canvas = surface;
    surface.width = Math.max(1, Math.round(width * scale));
    surface.height = Math.max(1, Math.round(height * scale));
    const context = surface.getContext('2d', { alpha: file.type !== 'image/jpeg' });
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, surface.width, surface.height);

    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    let best: Blob = file;
    for (const quality of [0.86, 0.78, 0.7]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        surface.toBlob(resolve, type, quality),
      );
      if (!blob?.size || blob.type !== type) break;
      if (blob.size < best.size) best = blob;
      if (best.size <= targetBytes) break;
    }
    if (best === file) return file;
    const extension = type === 'image/jpeg' ? '.jpg' : '.webp';
    return new File([best], file.name.replace(/\.[^.]+$/, '') + extension, { type });
  } catch {
    return file;
  } finally {
    if (canvas) canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}
