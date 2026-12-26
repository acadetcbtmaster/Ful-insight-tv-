import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  escapeXml,
  formatEpisodeLines,
  getActiveSocialLinks,
  type BroadcastConfig,
} from '../src/shared/broadcast.ts';
import {
  emojiToHexCode,
  emojiToNormalizedCode,
  estimateTextWidthWithEmojis,
  extractUniqueEmojis,
  hasEmoji,
  splitTextAndEmojis,
  type EmojiUriResolver,
  type TextWidthMeasurer,
} from '../src/shared/emoji.ts';

interface IconifyJson {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
  aliases?: Record<string, { parent: string; hFlip?: boolean; vFlip?: boolean; rotate?: number }>;
}

const VALID_HEX_CODE_RE = /^[0-9a-f]{2,6}(-[0-9a-f]{2,6})*$/;
const NOTO_DIR = path.resolve(process.cwd(), 'node_modules', '@iconify-json', 'noto');
const TWEMOJI_SVG_DIR = path.resolve(process.cwd(), 'node_modules', '@twemoji', 'svg');
const MAX_CACHE_ENTRIES = 600;
const SVG_FONT_FAMILY = 'Liberation Sans, Noto Sans, DejaVu Sans, sans-serif';

const KEYCAP_MAP: Record<string, string> = {
  '30': 'keycap-0',
  '31': 'keycap-1',
  '32': 'keycap-2',
  '33': 'keycap-3',
  '34': 'keycap-4',
  '35': 'keycap-5',
  '36': 'keycap-6',
  '37': 'keycap-7',
  '38': 'keycap-8',
  '39': 'keycap-9',
  '23': 'keycap-pound',
  '2a': 'keycap-asterisk',
};

let notoLoaded = false;
let notoChars: Record<string, string> = {};
let notoData: IconifyJson | null = null;

function ensureNotoLoaded(): void {
  if (notoLoaded) return;
  notoLoaded = true;
  try {
    const charsPath = path.join(NOTO_DIR, 'chars.json');
    const iconsPath = path.join(NOTO_DIR, 'icons.json');
    notoChars = JSON.parse(fs.readFileSync(charsPath, 'utf8')) as Record<string, string>;
    notoData = JSON.parse(fs.readFileSync(iconsPath, 'utf8')) as IconifyJson;
  } catch {
    notoChars = {};
    notoData = null;
  }
}

function getNotoIconSvg(iconName: string): string | null {
  ensureNotoLoaded();
  if (!notoData) return null;

  let currentName = iconName;
  let hFlip = false;
  let vFlip = false;
  let rotate = 0;

  for (let depth = 0; depth < 4; depth++) {
    const icon = notoData.icons[currentName];
    if (icon) {
      const w = icon.width ?? notoData.width ?? 128;
      const h = icon.height ?? notoData.height ?? 128;
      const transforms: string[] = [];
      if (hFlip || vFlip) {
        const sx = hFlip ? -1 : 1;
        const sy = vFlip ? -1 : 1;
        const tx = hFlip ? w : 0;
        const ty = vFlip ? h : 0;
        transforms.push(`translate(${tx} ${ty}) scale(${sx} ${sy})`);
      }
      if (rotate) {
        transforms.push(`rotate(${(rotate % 4) * 90} ${w / 2} ${h / 2})`);
      }
      const inner =
        transforms.length > 0 ? `<g transform="${transforms.join(' ')}">${icon.body}</g>` : icon.body;
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`;
    }
    const alias = notoData.aliases?.[currentName];
    if (!alias) return null;
    if (alias.hFlip) hFlip = !hFlip;
    if (alias.vFlip) vFlip = !vFlip;
    if (alias.rotate) rotate = (rotate + alias.rotate) % 4;
    currentName = alias.parent;
  }
  return null;
}

function getTwemojiSvg(hexCode: string): string | null {
  if (!VALID_HEX_CODE_RE.test(hexCode)) return null;
  const fullPath = path.resolve(TWEMOJI_SVG_DIR, `${hexCode}.svg`);
  // Confine strictly to node_modules/@twemoji/svg
  if (!fullPath.startsWith(TWEMOJI_SVG_DIR + path.sep)) return null;
  try {
    return fs.readFileSync(fullPath, 'utf8');
  } catch {
    return null;
  }
}

function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

const svgCache = new Map<string, string | null>();
const pngBufCache = new Map<string, Buffer | null>();
const pngUriCache = new Map<string, string | null>();
const textWidth100Cache = new Map<string, number>();

/**
 * Resolves a validated hyphenated hex codepoint string (e.g. "1f525", "1f1f3-1f1ec")
 * into a full-color standalone vector SVG string using local offline assets:
 *   1. Google Noto Color Emoji (@iconify-json/noto) — rich shaded keyboard-style emojis
 *   2. Twemoji (@twemoji/svg) — covers all 250+ country flags (e.g. 🇳🇬) & keycaps
 */
export function resolveEmojiSvgByHex(rawHex: string): string | null {
  const hex = rawHex.trim().toLowerCase();
  if (!VALID_HEX_CODE_RE.test(hex)) return null;
  if (svgCache.has(hex)) return svgCache.get(hex) ?? null;

  ensureNotoLoaded();
  const stripped = hex
    .split('-')
    .filter((part) => part !== 'fe0f')
    .join('-');

  let result: string | null = null;

  // 1. Keycap shortcut in Noto (e.g. "31-fe0f-20e3" or "31-20e3" -> "keycap-1")
  const strippedParts = stripped.split('-');
  if (strippedParts.length === 2 && strippedParts[1] === '20e3') {
    const keycapName = KEYCAP_MAP[strippedParts[0]];
    if (keycapName) {
      result = getNotoIconSvg(keycapName);
    }
  }

  // 2. Direct lookup in Google Noto Color Emoji
  if (!result) {
    const notoName = notoChars[hex] || notoChars[stripped];
    if (notoName) {
      result = getNotoIconSvg(notoName);
    }
  }

  // 3. Fallback to Twemoji (country flags like 🇳🇬, newer Unicode 15.0 emojis)
  if (!result) {
    result = getTwemojiSvg(hex) || (stripped !== hex ? getTwemojiSvg(stripped) : null);
  }

  setBoundedCache(svgCache, hex, result);
  return result;
}

export async function resolveEmojiPngBufferByHex(rawHex: string): Promise<Buffer | null> {
  const hex = rawHex.trim().toLowerCase();
  if (!VALID_HEX_CODE_RE.test(hex)) return null;
  if (pngBufCache.has(hex)) return pngBufCache.get(hex) ?? null;

  const svg = resolveEmojiSvgByHex(hex);
  if (!svg) {
    setBoundedCache(pngBufCache, hex, null);
    return null;
  }

  try {
    const buf = await sharp(Buffer.from(svg), { density: 144 })
      .resize(128, 128, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 6 })
      .toBuffer();
    setBoundedCache(pngBufCache, hex, buf);
    return buf;
  } catch {
    setBoundedCache(pngBufCache, hex, null);
    return null;
  }
}

export async function resolveEmojiPngDataUri(emoji: string): Promise<string | null> {
  const hex = emojiToHexCode(emoji);
  const norm = emojiToNormalizedCode(emoji);
  const cacheKey = hex || norm;
  if (!cacheKey) return null;
  if (pngUriCache.has(cacheKey)) return pngUriCache.get(cacheKey) ?? null;

  const buf =
    (await resolveEmojiPngBufferByHex(hex)) ||
    (norm && norm !== hex ? await resolveEmojiPngBufferByHex(norm) : null);

  if (!buf) {
    setBoundedCache(pngUriCache, cacheKey, null);
    return null;
  }

  const uri = `data:image/png;base64,${buf.toString('base64')}`;
  setBoundedCache(pngUriCache, cacheKey, uri);
  return uri;
}

function normalizeWeightKey(weight: number | string): string {
  const n = typeof weight === 'number' ? weight : parseInt(String(weight), 10);
  if (!Number.isFinite(n)) return '400';
  if (n >= 650) return '700';
  if (n >= 550) return '600';
  return '400';
}

/**
 * Measures the exact SVG-unit width of a plain text chunk at canonical 100px size
 * using sharp + librsvg at 72 DPI (where 1 SVG unit = 1 pixel), including leading
 * and trailing whitespace via sentinel `|` characters.
 */
async function measureChunkAt100Px(chunk: string, weightKey: string): Promise<number> {
  if (!chunk) return 0;
  const cacheKey = `${weightKey}::${chunk}`;
  const cached = textWidth100Cache.get(cacheKey);
  if (cached !== undefined) return cached;

  const canvasW = Math.min(28000, Math.max(400, Math.ceil(chunk.length * 140 + 400)));
  const emptyKey = `${weightKey}::`;

  try {
    let sentinelW = textWidth100Cache.get(emptyKey);
    if (sentinelW === undefined) {
      const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="160" viewBox="0 0 400 160"><text x="20" y="120" xml:space="preserve" font-family="${SVG_FONT_FAMILY}" font-size="100" font-weight="${weightKey}" fill="#FFFFFF">||</text></svg>`;
      const r0 = await sharp(Buffer.from(emptySvg), { density: 72 })
        .trim()
        .toBuffer({ resolveWithObject: true });
      sentinelW = r0.info.width;
      setBoundedCache(textWidth100Cache, emptyKey, sentinelW);
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="160" viewBox="0 0 ${canvasW} 160"><text x="20" y="120" xml:space="preserve" font-family="${SVG_FONT_FAMILY}" font-size="100" font-weight="${weightKey}" fill="#FFFFFF">|${escapeXml(chunk)}|</text></svg>`;
    const r = await sharp(Buffer.from(svg), { density: 72, limitInputPixels: false })
      .trim()
      .toBuffer({ resolveWithObject: true });
    const measured = Math.max(0, r.info.width - sentinelW);
    setBoundedCache(textWidth100Cache, cacheKey, measured);
    return measured;
  } catch {
    return estimateTextWidthWithEmojis(chunk, 100);
  }
}

export interface BroadcastEmojiRenderOptions {
  resolveEmojiUri: EmojiUriResolver;
  measureTextWidth: TextWidthMeasurer;
}

/**
 * Collects every emoji & adjacent plain-text chunk from all visible BroadcastConfig
 * strings, renders crisp offline full-color PNG emoji data URIs (Noto + Twemoji),
 * and pre-measures plain-text chunk widths for pixel-accurate alignment.
 * When no emojis are present, returns almost instantaneously with zero sharp calls.
 */
export async function prepareBroadcastEmojiRenderOptions(
  config: BroadcastConfig
): Promise<BroadcastEmojiRenderOptions> {
  const episode = formatEpisodeLines(config);
  const socialHandles = getActiveSocialLinks(config).map((s) => s.handle);

  const rawTexts: Array<{ text: string; weights: string[] }> = [
    { text: config.stationName || '', weights: ['700'] },
    { text: config.headlineText || '', weights: ['700'] },
    { text: config.subHeadlineText || '', weights: ['400'] },
    { text: config.seriesTitle || '', weights: ['700'] },
    { text: (config.seriesTitle || '').toUpperCase(), weights: ['700'] },
    { text: episode.eyebrow, weights: ['700'] },
    { text: episode.title, weights: ['700'] },
    { text: config.breakingNewsTitle || '', weights: ['700'] },
    { text: (config.breakingNewsTitle || '').toUpperCase(), weights: ['700'] },
    { text: config.bottomBrandingText || '', weights: ['600'] },
    { text: config.tickerLabel || '', weights: ['700'] },
    { text: (config.tickerLabel || '').toUpperCase(), weights: ['700'] },
    { text: config.tickerText || '', weights: ['600'] },
    ...socialHandles.map((h) => ({ text: h, weights: ['600', '700'] })),
    ...socialHandles.map((h) => ({ text: `WHATSAPP · ${h}`, weights: ['600'] })),
  ];

  // Also capture possible word-wrapped substrings: easiest & most reliable is to
  // split every emoji-bearing string into its words + adjacent text chunks.
  const textsWithEmoji = rawTexts.filter((entry) => hasEmoji(entry.text));
  if (textsWithEmoji.length === 0) {
    return {
      resolveEmojiUri: () => null,
      measureTextWidth: (text, fontSize, _weight, letterSpacing) =>
        estimateTextWidthWithEmojis(text, fontSize, letterSpacing),
    };
  }

  const uniqueEmojis = extractUniqueEmojis(textsWithEmoji.map((e) => e.text));
  const emojiMap = new Map<string, string>();
  await Promise.all(
    uniqueEmojis.map(async (em) => {
      const uri = await resolveEmojiPngDataUri(em);
      if (uri) emojiMap.set(em, uri);
    })
  );

  // Measure every plain-text segment & every single word inside strings with emojis
  const toMeasure = new Map<string, { chunk: string; weightKey: string }>();
  const addChunk = (chunk: string, weightKey: string) => {
    if (!chunk) return;
    const key = `${weightKey}::${chunk}`;
    if (!textWidth100Cache.has(key) && !toMeasure.has(key)) {
      toMeasure.set(key, { chunk, weightKey });
    }
  };

  for (const entry of textsWithEmoji) {
    const clean = entry.text.trim().replace(/\s+/g, ' ');
    const runs = splitTextAndEmojis(clean);
    for (const weightKey of entry.weights) {
      for (const run of runs) {
        if (run.type === 'text' && run.value) {
          addChunk(run.value, weightKey);
          const trimmedStart = run.value.trimStart();
          const trimmedEnd = run.value.trimEnd();
          const trimmed = run.value.trim();
          if (trimmedStart && trimmedStart !== run.value) addChunk(trimmedStart, weightKey);
          if (trimmedEnd && trimmedEnd !== run.value) addChunk(trimmedEnd, weightKey);
          if (trimmed && trimmed !== run.value) addChunk(trimmed, weightKey);
        }
      }
      // Measure the full text of the ticker separator just in case
      addChunk('   ◆   ', weightKey);
    }
  }

  await Promise.all(
    [...toMeasure.values()].map(({ chunk, weightKey }) => measureChunkAt100Px(chunk, weightKey))
  );

  const resolveEmojiUri: EmojiUriResolver = (emoji) => emojiMap.get(emoji) ?? null;

  const measureTextWidth: TextWidthMeasurer = (chunk, fontSize, fontWeight, letterSpacing) => {
    if (!chunk) return 0;
    const weightKey = normalizeWeightKey(fontWeight);
    const cached = textWidth100Cache.get(`${weightKey}::${chunk}`);
    if (cached !== undefined) {
      const baseW = (cached * fontSize) / 100;
      const charCount = [...chunk].length;
      const lsW = letterSpacing > 0 && charCount > 1 ? letterSpacing * (charCount - 1) : 0;
      return baseW + lsW;
    }
    return estimateTextWidthWithEmojis(chunk, fontSize, letterSpacing);
  };

  return { resolveEmojiUri, measureTextWidth };
}
