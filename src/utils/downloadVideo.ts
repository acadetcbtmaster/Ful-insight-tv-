export interface VerifiedDownloadResult {
  blob: Blob;
  url: string;
  fileName: string;
}

/**
 * Checks whether the first 64 bytes look like a real ISO BMFF / MP4 video (contains 'ftyp').
 * Guarantees we never save an HTML auth/error page disguised as an .mp4 file.
 */
async function isValidMp4Blob(blob: Blob): Promise<boolean> {
  if (blob.size < 32) return false;
  const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
  const text = String.fromCharCode(...head);
  return text.includes('ftyp');
}

/**
 * Fetches an MP4 inside the authenticated app context (preventing reverse-proxy
 * "Cookie check" HTML pages from being saved as .mp4 on mobile browsers),
 * reports real download progress, validates the binary MP4 header, and returns
 * a local Blob object URL ready for saving or native playback.
 */
export async function fetchVerifiedMp4Blob(
  downloadUrl: string,
  fileName: string,
  onProgress?: (percent: number | null) => void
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
      'Your browser blocked the direct video download with a security cookie check. Please reopen the app in a full browser tab and tap Download again.'
    );
  }

  const totalBytes = Number(res.headers.get('content-length') || 0);
  let blob: Blob;

  if (res.body && totalBytes > 0) {
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onProgress?.(Math.min(100, Math.round((received / totalBytes) * 100)));
      }
    }
    blob = new Blob(chunks, { type: 'video/mp4' });
  } else {
    onProgress?.(null);
    blob = await res.blob();
    if (blob.type !== 'video/mp4') {
      blob = new Blob([blob], { type: 'video/mp4' });
    }
  }

  const valid = await isValidMp4Blob(blob);
  if (!valid) {
    throw new Error(
      'The downloaded file was not a valid playable MP4 (your browser may have intercepted it). Please open the app directly in Chrome or Safari and try again.'
    );
  }

  const safeName = fileName.toLowerCase().endsWith('.mp4') ? fileName : `${fileName}.mp4`;
  const url = URL.createObjectURL(blob);
  return { blob, url, fileName: safeName };
}

/**
 * Triggers a reliable client-side save of a real MP4 Blob URL.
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
 * Checks whether the current mobile browser supports sharing a real MP4 File
 * straight to Gallery, Files, or WhatsApp.
 */
export function canShareVideoFile(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
      return false;
    }
    const probe = new File([new Uint8Array([0])], 'probe.mp4', { type: 'video/mp4' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareMp4File(blob: Blob, fileName: string, title: string): Promise<boolean> {
  if (!navigator.share) return false;
  const file = new File([blob], fileName, { type: 'video/mp4' });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({
    title,
    files: [file],
  });
  return true;
}
