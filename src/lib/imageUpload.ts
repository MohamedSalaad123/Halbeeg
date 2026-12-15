const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_RAW_BYTES = 10 * 1024 * 1024; // 10 MB before compression
const MAX_ENCODED_BYTES = 700 * 1024; // 700 KB after compression

export interface CompressPhotoOptions {
  maxDimension?: number;
  quality?: number;
}

export function isSafePhotoSrc(src: string | null | undefined): src is string {
  if (!src || typeof src !== 'string') return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('INVALID_IMAGE_FILE'));
    };
    img.src = objectUrl;
  });
}

function approxBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  return Math.ceil(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

export async function readAndCompressPhoto(
  file: File,
  options: CompressPhotoOptions = {}
): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('UNSUPPORTED_IMAGE_FORMAT');
  }
  if (file.size === 0 || file.size > MAX_RAW_BYTES) {
    throw new Error('IMAGE_RAW_TOO_LARGE');
  }

  const maxDimension = options.maxDimension ?? 900;
  const startQuality = options.quality ?? 0.82;

  const img = await loadFileAsImage(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('INVALID_IMAGE_FILE');
  }

  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * scale));
  const targetH = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE');
  }

  // Paint white backdrop first in case source PNG/WebP has transparency
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let quality = startQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);

  while (approxBase64Bytes(dataUrl) > MAX_ENCODED_BYTES && quality > 0.45) {
    quality = Math.max(0.45, quality - 0.12);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (approxBase64Bytes(dataUrl) > MAX_ENCODED_BYTES) {
    throw new Error('IMAGE_ENCODED_TOO_LARGE');
  }

  return dataUrl;
}
