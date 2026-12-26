import { useEffect, useMemo, useState } from 'react';
import {
  emojiToHexCode,
  emojiToNormalizedCode,
  estimateTextWidthWithEmojis,
  extractUniqueEmojis,
  splitTextAndEmojis,
  type EmojiUriResolver,
  type TextWidthMeasurer,
} from '../shared/emoji';
import { formatEpisodeLines, getActiveSocialLinks, type BroadcastConfig } from '../shared/broadcast';

const clientDataUriCache = new Map<string, string | null>();
const inflightFetches = new Map<string, Promise<string | null>>();

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read emoji blob'));
    reader.readAsDataURL(blob);
  });
}

async function fetchEmojiDataUri(emoji: string): Promise<string | null> {
  const hex = emojiToHexCode(emoji);
  const norm = emojiToNormalizedCode(emoji);
  const key = hex || norm;
  if (!key) return null;
  if (clientDataUriCache.has(key)) return clientDataUriCache.get(key) ?? null;

  const existing = inflightFetches.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      let res = await fetch(`/api/emoji/${encodeURIComponent(hex)}.png`);
      if (!res.ok && norm && norm !== hex) {
        res = await fetch(`/api/emoji/${encodeURIComponent(norm)}.png`);
      }
      if (!res.ok) {
        clientDataUriCache.set(key, null);
        return null;
      }
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      clientDataUriCache.set(key, dataUrl);
      return dataUrl;
    } catch {
      return null;
    } finally {
      inflightFetches.delete(key);
    }
  })();

  inflightFetches.set(key, promise);
  return promise;
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCanvasCtx) return measureCanvasCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  measureCanvasCtx = canvas.getContext('2d');
  return measureCanvasCtx;
}

export const measurePreviewTextWidth: TextWidthMeasurer = (
  text,
  fontSize,
  fontWeight,
  letterSpacing
) => {
  if (!text) return 0;
  const ctx = getMeasureCtx();
  if (!ctx) return estimateTextWidthWithEmojis(text, fontSize, letterSpacing);

  ctx.font = `${fontWeight} ${fontSize}px "Liberation Sans", "Noto Sans", "DejaVu Sans", Arial, sans-serif`;
  const metrics = ctx.measureText(text);
  const charCount = [...text].length;
  const lsW = letterSpacing > 0 && charCount > 1 ? letterSpacing * (charCount - 1) : 0;
  return metrics.width + lsW;
};

/**
 * React hook that loads & caches full-color offline emoji PNG data URIs
 * for every emoji currently typed anywhere in the BroadcastConfig.
 */
export function useBroadcastEmojiResolver(config: BroadcastConfig): {
  resolveEmojiUri: EmojiUriResolver;
  measureTextWidth: TextWidthMeasurer;
  emojiVersion: number;
} {
  const uniqueEmojis = useMemo(() => {
    const episode = formatEpisodeLines(config);
    const handles = getActiveSocialLinks(config).map((s) => s.handle);
    return extractUniqueEmojis([
      config.stationName,
      config.headlineText,
      config.subHeadlineText,
      config.seriesTitle,
      episode.eyebrow,
      episode.title,
      config.breakingNewsTitle,
      config.bottomBrandingText,
      config.tickerLabel,
      config.tickerText,
      ...handles,
    ]);
  }, [config]);

  const signature = uniqueEmojis.join('|');
  const [emojiVersion, setEmojiVersion] = useState(0);

  useEffect(() => {
    if (uniqueEmojis.length === 0) return;
    let cancelled = false;
    const missing = uniqueEmojis.filter((em) => {
      const key = emojiToHexCode(em) || emojiToNormalizedCode(em);
      return key && !clientDataUriCache.has(key);
    });
    if (missing.length === 0) return;

    void Promise.all(missing.map((em) => fetchEmojiDataUri(em))).then(() => {
      if (!cancelled) {
        setEmojiVersion((v) => v + 1);
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const resolveEmojiUri = useMemo<EmojiUriResolver>(() => {
    // Depend on emojiVersion so overlay SVG re-renders immediately once PNGs finish loading
    void emojiVersion;
    return (emoji: string) => {
      const hex = emojiToHexCode(emoji);
      const norm = emojiToNormalizedCode(emoji);
      const key = hex || norm;
      return key ? clientDataUriCache.get(key) ?? null : null;
    };
  }, [emojiVersion]);

  return {
    resolveEmojiUri,
    measureTextWidth: measurePreviewTextWidth,
    emojiVersion,
  };
}

/**
 * Helper that returns inline React nodes replacing Unicode emojis with crisp
 * full-color `/api/emoji/:code.png` images for HTML ticker strips in preview.
 */
export function renderTextWithColorEmojis(text: string): Array<string | { key: string; src: string; alt: string }> {
  return splitTextAndEmojis(text).map((run, idx) => {
    if (run.type === 'emoji') {
      const hex = emojiToHexCode(run.value) || emojiToNormalizedCode(run.value);
      return {
        key: `${hex}-${idx}`,
        src: `/api/emoji/${encodeURIComponent(hex)}.png`,
        alt: run.value,
      };
    }
    return run.value;
  });
}
