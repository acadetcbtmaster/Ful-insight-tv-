export type VerifiedMediaFormat = 'mp4' | 'png' | 'jpg';

export interface VerifiedDownloadResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
}

function getMimeType(format: VerifiedMediaFormat): string {
  if (format === 'png') return 'image/png';
  if (format === 'jpg') return 'image/jpeg';
  return 'video/mp4';
}

/**
 * Checks real binary file signatures so an HTML auth/cookie-check page can never
 * be saved disguised as an MP4 video, PNG image, or JPEG image.
 */
async function isValidMediaBlob(blob: Blob, format: VerifiedMediaFormat): Promise<boolean> {
  if (blob.size < 32) return false;
  const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  if (format === 'png') {
    return (
      head[0] === 0x89 &&
      head[1] === 0x50 &&
      head[2] === 0x4e &&
      head[3] === 0x47
    );
  }
  if (format === 'jpg') {
    return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  }
  const text = String.fromCharCode(...head);
  return text.includes('ftyp');
}

/**
 * Fetches an MP4 video or PNG/JPG image inside the authenticated app context
 * (preventing reverse-proxy "Cookie check" HTML pages from being saved as media),
 * reports live percentage and MB/s speed, validates the binary header, and returns
 * a local Blob object URL ready for instant saving or native mobile sharing.
 */
export async function fetchVerifiedMediaBlob(
  downloadUrl: string,
  fileName: string,
  format: VerifiedMediaFormat,
  onProgress?: (percent: number | null, mbPerSec?: number | null) => void
): Promise<VerifiedDownloadResult> {
  const res = await fetch(downloadUrl, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });

  if (!res.ok) {
    let msg = `Download failed (server returned ${res.status}).`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(msg);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(
      'Your browser blocked the direct download with a security cookie check. Please reopen the app in a full browser tab and tap Download again.'
    );
  }

  const expectedMime = getMimeType(format);
  const totalBytes = Number(res.headers.get('content-length') || 0);
  let blob: Blob;

  if (res.body && totalBytes > 0) {
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    const startedAt = performance.now();
    let lastEmit = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const now = performance.now();
        if (onProgress && (now - lastEmit >= 80 || received >= totalBytes)) {
          lastEmit = now;
          const elapsedSec = Math.max(0.05, (now - startedAt) / 1000);
          const mbPerSec = (received / (1024 * 1024)) / elapsedSec;
          onProgress(Math.min(100, Math.round((received / totalBytes) * 100)), mbPerSec);
        }
      }
    }
    blob = new Blob(chunks, { type: expectedMime });
  } else {
    onProgress?.(null, null);
    blob = await res.blob();
    if (blob.type !== expectedMime) {
      blob = new Blob([blob], { type: expectedMime });
    }
  }

  const valid = await isValidMediaBlob(blob, format);
  if (!valid) {
    const label = format.toUpperCase();
    throw new Error(
      `The downloaded file was not a valid ${label} file (your browser may have intercepted it). Please open the app directly in Chrome or Safari and try again.`
    );
  }

  const ext = `.${format}`;
  const safeName = fileName.toLowerCase().endsWith(ext) ? fileName : `${fileName}${ext}`;
  const url = URL.createObjectURL(blob);
  return { blob, url, fileName: safeName, mimeType: expectedMime };
}

/**
 * Backwards-compatible wrapper for MP4 video downloads and playback.
 */
export function fetchVerifiedMp4Blob(
  downloadUrl: string,
  fileName: string,
  onProgress?: (percent: number | null, mbPerSec?: number | null) => void
): Promise<VerifiedDownloadResult> {
  return fetchVerifiedMediaBlob(downloadUrl, fileName, 'mp4', onProgress);
}

/**
 * Triggers a reliable client-side save of a real MP4/PNG/JPG Blob URL.
 */
export function triggerBlobSave(blobUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Checks whether the current mobile browser supports sharing a real media File
 * straight to Photos, Gallery, Files, or WhatsApp.
 */
export function canShareMediaFile(format: VerifiedMediaFormat = 'mp4'): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
      return false;
    }
    const mime = getMimeType(format);
    const probe = new File([new Uint8Array([0])], `probe.${format}`, { type: mime });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function canShareVideoFile(): boolean {
  return canShareMediaFile('mp4');
}

export async function shareMediaFile(
  blob: Blob,
  fileName: string,
  title: string,
  mimeType: string
): Promise<boolean> {
  if (!navigator.share) return false;
  const file = new File([blob], fileName, { type: mimeType });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({
    title,
    files: [file],
  });
  return true;
}

export function shareMp4File(blob: Blob, fileName: string, title: string): Promise<boolean> {
  return shareMediaFile(blob, fileName, title, 'video/mp4');
}
