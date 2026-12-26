import emojiRegex from 'emoji-regex';

export interface TextEmojiRun {
  type: 'text' | 'emoji';
  value: string;
}

export type EmojiUriResolver = (emoji: string) => string | null;
export type TextWidthMeasurer = (
  text: string,
  fontSize: number,
  fontWeight: number | string,
  letterSpacing: number
) => number;

// Bare copyright/registered/trademark symbols without emoji variation selector (FE0F)
// should render as crisp text glyphs rather than blue square emojis.
const TEXT_STYLE_SYMBOLS = new Set(['\u00a9', '\u00ae', '\u2122']);

const EMOJI_RE_GLOBAL = emojiRegex();

function escapeXmlLocal(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Splits any text into alternating plain-text and full Unicode emoji runs
 * (accurately preserving skin tones, ZWJ families, flags, keycaps & FE0F).
 */
export function splitTextAndEmojis(text: string): TextEmojiRun[] {
  if (!text) return [];
  const runs: TextEmojiRun[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(EMOJI_RE_GLOBAL)) {
    const idx = match.index ?? 0;
    const raw = match[0];
    if (TEXT_STYLE_SYMBOLS.has(raw)) {
      continue;
    }
    if (idx > lastIndex) {
      const chunk = text.slice(lastIndex, idx);
      if (runs.length > 0 && runs[runs.length - 1].type === 'text') {
        runs[runs.length - 1].value += chunk;
      } else {
        runs.push({ type: 'text', value: chunk });
      }
    }
    runs.push({ type: 'emoji', value: raw });
    lastIndex = idx + raw.length;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (runs.length > 0 && runs[runs.length - 1].type === 'text') {
      runs[runs.length - 1].value += tail;
    } else {
      runs.push({ type: 'text', value: tail });
    }
  }

  return runs;
}

export function hasEmoji(text: string): boolean {
  if (!text) return false;
  for (const match of text.matchAll(EMOJI_RE_GLOBAL)) {
    if (!TEXT_STYLE_SYMBOLS.has(match[0])) return true;
  }
  return false;
}

export function extractUniqueEmojis(texts: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const text of texts) {
    if (!text) continue;
    for (const run of splitTextAndEmojis(text)) {
      if (run.type === 'emoji' && !seen.has(run.value)) {
        seen.add(run.value);
        result.push(run.value);
      }
    }
  }
  return result;
}

/**
 * Converts a Unicode emoji sequence into lowercase hyphenated hex codepoints
 * (e.g. "🔥" -> "1f525", "🇳🇬" -> "1f1f3-1f1ec", "❤️" -> "2764-fe0f").
 */
export function emojiToHexCode(emoji: string): string {
  const cps: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) {
      cps.push(cp.toString(16));
    }
  }
  return cps.join('-');
}

export function emojiToNormalizedCode(emoji: string): string {
  const cps: string[] = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && cp !== 0xfe0f) {
      cps.push(cp.toString(16));
    }
  }
  return cps.join('-');
}

/**
 * Conservative fallback width estimator used when no exact font measurer is available.
 * Properly counts multi-codepoint emojis (like ZWJ families & flags) as ~1.16em wide.
 */
export function estimateTextWidthWithEmojis(
  text: string,
  fontSize: number,
  letterSpacing = 0
): number {
  if (!text) return 0;
  let width = 0;
  let charCount = 0;

  for (const run of splitTextAndEmojis(text)) {
    if (run.type === 'emoji') {
      width += fontSize * 1.18;
      charCount += 1;
    } else {
      for (const ch of run.value) {
        if ('iIl1.,!:|;\' '.includes(ch)) width += fontSize * 0.34;
        else if ('mwMW@%#&'.includes(ch)) width += fontSize * 0.88;
        else if (/[A-Z]/.test(ch)) width += fontSize * 0.68;
        else if (/[0-9]/.test(ch)) width += fontSize * 0.58;
        else if (ch.charCodeAt(0) > 127) width += fontSize * 0.72;
        else width += fontSize * 0.56;
        charCount += 1;
      }
    }
  }

  if (letterSpacing > 0 && charCount > 1) {
    width += letterSpacing * (charCount - 1);
  }
  return width;
}

export interface SvgTextWithEmojisParams {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  fontWeight?: number | string;
  fill: string;
  letterSpacing?: number;
  textAnchor?: 'start' | 'middle' | 'end';
  clipPath?: string;
  /** Optional suffix `<tspan>` rendered after the main text (e.g. ticker separator diamond). */
  suffix?: { text: string; fill: string };
  resolveEmojiUri?: EmojiUriResolver;
  measureTextWidth?: TextWidthMeasurer;
}

/**
 * Renders an SVG text element with full-color embedded raster/vector emoji `<image>`
 * elements whenever emojis are present and resolved. Falls back to a plain single
 * `<text>` node when the string contains no emojis (zero overhead).
 */
export function buildTextWithEmojisSvg(params: SvgTextWithEmojisParams): string {
  const {
    text,
    x,
    y,
    fontSize,
    fontFamily,
    fontWeight = 400,
    fill,
    letterSpacing = 0,
    textAnchor = 'start',
    clipPath,
    suffix,
    resolveEmojiUri,
    measureTextWidth,
  } = params;

  const lsAttr = letterSpacing > 0 ? ` letter-spacing="${letterSpacing}"` : '';
  const clipAttr = clipPath ? ` clip-path="${clipPath}"` : '';
  const anchorAttr = textAnchor !== 'start' ? ` text-anchor="${textAnchor}"` : '';
  const suffixMarkup = suffix
    ? `<tspan fill="${suffix.fill}">${escapeXmlLocal(suffix.text)}</tspan>`
    : '';

  const runs = splitTextAndEmojis(text);
  const hasResolvedEmoji =
    Boolean(resolveEmojiUri) &&
    runs.some((run) => run.type === 'emoji' && Boolean(resolveEmojiUri!(run.value)));

  // Fast path: plain SVG text when there are no resolved color emojis
  if (!hasResolvedEmoji) {
    return `<text x="${x}" y="${y}"${anchorAttr}${clipAttr} font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}"${lsAttr} fill="${fill}">${escapeXmlLocal(text)}${suffixMarkup}</text>`;
  }

  const measure = (chunk: string): number => {
    if (!chunk) return 0;
    if (measureTextWidth) {
      return measureTextWidth(chunk, fontSize, fontWeight, letterSpacing);
    }
    return estimateTextWidthWithEmojis(chunk, fontSize, letterSpacing);
  };

  const emojiSize = fontSize * 1.12;
  const emojiPadX = fontSize * 0.08;
  // Vertically center the emoji nicely against the font cap/x-height baseline
  const emojiY = y - fontSize * 0.9;

  interface LaidOutItem {
    kind: 'text' | 'emoji' | 'suffix';
    value: string;
    uri?: string;
    width: number;
  }

  const items: LaidOutItem[] = [];
  let totalWidth = 0;

  for (const run of runs) {
    if (run.type === 'emoji') {
      const uri = resolveEmojiUri ? resolveEmojiUri(run.value) : null;
      if (uri) {
        const slotW = emojiSize + emojiPadX * 2;
        items.push({ kind: 'emoji', value: run.value, uri, width: slotW });
        totalWidth += slotW;
        continue;
      }
      // Fallback unmapped emoji as text
      const w = measure(run.value);
      items.push({ kind: 'text', value: run.value, width: w });
      totalWidth += w;
    } else if (run.value.length > 0) {
      const w = measure(run.value);
      items.push({ kind: 'text', value: run.value, width: w });
      totalWidth += w;
    }
  }

  if (suffix && suffix.text) {
    const sw = measure(suffix.text);
    items.push({ kind: 'suffix', value: suffix.text, width: sw });
    totalWidth += sw;
  }

  let cursorX = x;
  if (textAnchor === 'middle') {
    cursorX = x - totalWidth / 2;
  } else if (textAnchor === 'end') {
    cursorX = x - totalWidth;
  }

  const parts: string[] = [];
  for (const item of items) {
    if (item.kind === 'emoji' && item.uri) {
      const ix = (cursorX + emojiPadX).toFixed(2);
      const iy = emojiY.toFixed(2);
      const is = emojiSize.toFixed(2);
      parts.push(
        `<image href="${item.uri}" x="${ix}" y="${iy}" width="${is}" height="${is}" preserveAspectRatio="xMidYMid meet" />`
      );
    } else if (item.kind === 'suffix' && suffix) {
      parts.push(
        `<text x="${cursorX.toFixed(2)}" y="${y}" xml:space="preserve" font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}"${lsAttr} fill="${suffix.fill}">${escapeXmlLocal(item.value)}</text>`
      );
    } else {
      parts.push(
        `<text x="${cursorX.toFixed(2)}" y="${y}" xml:space="preserve" font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}"${lsAttr} fill="${fill}">${escapeXmlLocal(item.value)}</text>`
      );
    }
    cursorX += item.width;
  }

  return clipPath ? `<g clip-path="${clipPath}">${parts.join('')}</g>` : `<g>${parts.join('')}</g>`;
}
