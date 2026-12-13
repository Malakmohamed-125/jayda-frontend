/**
 * Turns a photo from the camera or the photo library into a small JPEG data URL for an
 * identifier's document image (CL-05, provisional).
 *
 * Phone cameras produce 3–8 MB files. They are downscaled so the longest side is at most
 * {@link MAX_SIDE} px, which keeps a passport page readable at well under 1 MB.
 */
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_DATA_URL_LENGTH = 1_500_000;
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;
const PASS_THROUGH_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type DocumentImageError = 'not_an_image' | 'too_large' | 'unreadable';

export type DocumentImageResult =
  { ok: true; dataUrl: string } | { ok: false; error: DocumentImageError };

export async function prepareDocumentImage(file: File): Promise<DocumentImageResult> {
  if (!file.type.startsWith('image/')) return { ok: false, error: 'not_an_image' };
  if (file.size > MAX_SOURCE_BYTES) return { ok: false, error: 'too_large' };

  const scaled = await downscale(file);
  if (scaled) return fits(scaled);

  // No canvas decoding available (old browser, or a format it cannot decode such as HEIC on
  // Chrome): keep the original only when it is already a small JPEG, PNG or WebP.
  if (!PASS_THROUGH_TYPES.includes(file.type)) return { ok: false, error: 'unreadable' };
  const original = await readAsDataUrl(file);
  return original ? fits(original) : { ok: false, error: 'unreadable' };
}

function fits(dataUrl: string): DocumentImageResult {
  return dataUrl.length <= MAX_DATA_URL_LENGTH
    ? { ok: true, dataUrl }
    : { ok: false, error: 'too_large' };
}

async function downscale(file: File): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return dataUrl.startsWith('data:image/jpeg;base64,') ? dataUrl : null;
  } catch {
    return null;
  }
}

function readAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}
