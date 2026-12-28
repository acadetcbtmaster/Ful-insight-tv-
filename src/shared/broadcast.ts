import {
  buildTextWithEmojisSvg,
  estimateTextWidthWithEmojis,
  splitTextAndEmojis,
  type EmojiUriResolver,
  type TextWidthMeasurer,
} from './emoji';

export type BroadcastMode = 'general' | 'breaking' | 'episode';
export type FrameDesignId = 'classic-news' | 'modern-glass' | 'bold-edge' | 'minimal-lower';
export type AspectRatioId = '16:9' | '9:16' | '1:1' | '4:5';
export type BrandingPosition = 'top-left' | 'top-right';
export type TextSizeId = 'compact' | 'standard' | 'large';
export type LowerThirdPosition = 'bottom' | 'elevated';
export type VideoFitMode = 'fit-blur' | 'fit-solid' | 'fill-crop';
export type TickerSpeedId = 'slow' | 'normal' | 'fast';
export type OutputQualityId = 'hd-720' | 'fhd-1080' | 'broadcast-max';
export type TargetFpsId = 'source' | '30' | '60';
export type AudioModeId = 'original' | 'normalize' | 'mute';
export type SocialPlatformId = 'whatsapp' | 'instagram' | 'facebook' | 'youtube' | 'tiktok' | 'x';

export interface SocialLinkItem {
  id: string;
  platform: SocialPlatformId;
  handle: string;
  enabled: boolean;
}

export interface BroadcastConfig {
  broadcastMode: BroadcastMode;
  stationName: string;
  logoId: string | null;
  logoScale: number;
  logoOpacity: number;
  whatsappNumber: string;
  showWhatsapp: boolean;
  contactScale: number;
  socialLinks: SocialLinkItem[];
  showBottomBranding: boolean;
  bottomBrandingText: string;
  showLowerThird: boolean;
  headlineText: string;
  subHeadlineText: string;
  seriesTitle: string;
  seasonNumber: string;
  episodeNumber: string;
  episodeTitle: string;
  breakingNewsEnabled: boolean;
  breakingNewsTitle: string;
  tickerEnabled: boolean;
  tickerLabel: string;
  tickerText: string;
  tickerSpeed: TickerSpeedId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  breakingAccentColor: string;
  frameBgColor: string;
  textColor: string;
  frameDesign: FrameDesignId;
  aspectRatio: AspectRatioId;
  brandingPosition: BrandingPosition;
  textSize: TextSizeId;
  lowerThirdPosition: LowerThirdPosition;
  videoFit: VideoFitMode;
  quality: OutputQualityId;
  targetFps: TargetFpsId;
  audioMode: AudioModeId;
}

export interface VideoMetadata {
  videoId: string;
  originalName: string;
  durationSec: number;
  durationEstimated: boolean;
  width: number;
  height: number;
  rawWidth: number;
  rawHeight: number;
  rotation: number;
  sar: number;
  fps: number;
  hasAudio: boolean;
  videoCodec: string;
  audioCodec: string | null;
  pixFmt: string | null;
  colorTransfer: string | null;
  isHdr: boolean;
  isInterlaced: boolean;
  sizeBytes: number;
  previewUrl: string;
  proxyReady: boolean;
  needsProxy: boolean;
  proxyStatus: 'none' | 'generating' | 'ready' | 'failed';
}

export type ImageOutputFormat = 'png' | 'jpg';

export interface ImageMetadata {
  imageId: string;
  originalName: string;
  width: number;
  height: number;
  sizeBytes: number;
  format: string;
  previewUrl: string;
}

export type JobStatus =
  | 'queued'
  | 'rendering_graphics'
  | 'encoding'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface RenderJobInfo {
  jobId: string;
  mediaType?: 'video' | 'image';
  outputFormat?: 'mp4' | 'png' | 'jpg';
  status: JobStatus;
  progress: number;
  stageLabel: string;
  warningMessage: string | null;
  currentTimeSec: number;
  durationSec: number;
  speed: string | null;
  etaSec: number | null;
  errorMessage: string | null;
  outputSizeBytes: number | null;
  outputFileName: string | null;
  streamUrl: string | null;
  downloadUrl: string | null;
  width: number;
  height: number;
  quality: OutputQualityId;
  fps: number;
  createdAt: string;
  completedAt: string | null;
}

export const DEFAULT_LOGO_URL = '/assets/ful-insight-tv-logo.png';
export const DEFAULT_LOGO_ASPECT = 1400 / 320;

export const BRAND_COLORS = {
  primaryTeal: '#176B68',
  mutedGold: '#B58A5A',
  darkTealBase: '#071F24',
  footerTealGreen: '#0B3433',
  breakingRed: '#B91C1C',
  white: '#FFFFFF',
  charcoal: '#132226',
} as const;

export const BROADCAST_MODES: Array<{
  id: BroadcastMode;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'general',
    label: 'General Content',
    shortLabel: 'General',
    description: 'Clean Deep Petrol Teal & Muted Gold framing for stories, interviews, documentaries & everyday videos',
  },
  {
    id: 'breaking',
    label: 'Breaking News',
    shortLabel: 'Breaking',
    description: 'Optional urgent red news accent, Breaking News tab, prominent headline & optional ticker',
  },
  {
    id: 'episode',
    label: 'Episode / Series',
    shortLabel: 'Episode',
    description: 'Refined editorial title card with series name, optional season, episode number & episode title',
  },
];

export const SOCIAL_PLATFORM_ORDER: SocialPlatformId[] = [
  'whatsapp',
  'instagram',
  'facebook',
  'youtube',
  'tiktok',
  'x',
];

export const SOCIAL_PLATFORM_META: Record<
  SocialPlatformId,
  {
    label: string;
    shortLabel: string;
    placeholder: string;
    brandColor: string;
    inputType: 'tel' | 'text';
  }
> = {
  whatsapp: {
    label: 'WhatsApp',
    shortLabel: 'WhatsApp',
    placeholder: '07053157243',
    brandColor: '#25D366',
    inputType: 'tel',
  },
  instagram: {
    label: 'Instagram',
    shortLabel: 'Instagram',
    placeholder: '@fulinsighttv',
    brandColor: '#E1306C',
    inputType: 'text',
  },
  facebook: {
    label: 'Facebook',
    shortLabel: 'Facebook',
    placeholder: 'FUL Insight TV',
    brandColor: '#1877F2',
    inputType: 'text',
  },
  youtube: {
    label: 'YouTube',
    shortLabel: 'YouTube',
    placeholder: '@FULInsightTV',
    brandColor: '#FF0000',
    inputType: 'text',
  },
  tiktok: {
    label: 'TikTok',
    shortLabel: 'TikTok',
    placeholder: '@fulinsighttv',
    brandColor: '#111827',
    inputType: 'text',
  },
  x: {
    label: 'X (Twitter)',
    shortLabel: 'X',
    placeholder: '@fulinsighttv',
    brandColor: '#111827',
    inputType: 'text',
  },
};

export const DEFAULT_SOCIAL_LINKS: SocialLinkItem[] = [
  { id: 'wa-primary', platform: 'whatsapp', handle: '07053157243', enabled: false },
  { id: 'ig-primary', platform: 'instagram', handle: '@fulinsighttv', enabled: false },
  { id: 'fb-primary', platform: 'facebook', handle: 'FUL Insight TV', enabled: false },
  { id: 'yt-primary', platform: 'youtube', handle: '@FULInsightTV', enabled: false },
  { id: 'tt-primary', platform: 'tiktok', handle: '@fulinsighttv', enabled: false },
  { id: 'x-primary', platform: 'x', handle: '@fulinsighttv', enabled: false },
];

export const DEFAULT_BROADCAST_CONFIG: BroadcastConfig = {
  broadcastMode: 'general',
  stationName: 'FUL Insight TV',
  logoId: null,
  logoScale: 0.9,
  logoOpacity: 0.95,
  whatsappNumber: '07053157243',
  showWhatsapp: false,
  contactScale: 1.0,
  socialLinks: DEFAULT_SOCIAL_LINKS.map((item) => ({ ...item })),
  showBottomBranding: true,
  bottomBrandingText: 'FUL Insight TV',
  showLowerThird: true,
  headlineText: 'Campus Stories & Community Spotlight',
  subHeadlineText: 'Original production by FUL Insight TV',
  seriesTitle: 'CAMPUS STORIES',
  seasonNumber: '1',
  episodeNumber: '01',
  episodeTitle: 'The Beginning',
  breakingNewsEnabled: false,
  breakingNewsTitle: 'BREAKING NEWS',
  tickerEnabled: false,
  tickerLabel: 'INSIGHT DESK',
  tickerText:
    'Welcome to FUL Insight TV — Original stories, academic highlights, interviews, documentaries, and community reports. Contact WhatsApp on 07053157243.',
  tickerSpeed: 'normal',
  primaryColor: BRAND_COLORS.primaryTeal,
  secondaryColor: BRAND_COLORS.footerTealGreen,
  accentColor: BRAND_COLORS.mutedGold,
  breakingAccentColor: BRAND_COLORS.breakingRed,
  frameBgColor: BRAND_COLORS.darkTealBase,
  textColor: BRAND_COLORS.white,
  frameDesign: 'classic-news',
  aspectRatio: '16:9',
  brandingPosition: 'top-left',
  textSize: 'standard',
  lowerThirdPosition: 'bottom',
  videoFit: 'fit-blur',
  quality: 'fhd-1080',
  targetFps: 'source',
  audioMode: 'original',
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BroadcastLayout {
  canvasW: number;
  canvasH: number;
  videoBox: Rect;
  videoCornerRadius: number;
  outerPadding: number;
  tickerTrack: Rect | null;
  tickerLabelBox: Rect | null;
  tickerHeight: number;
  tickerFontSize: number;
  tickerSpeedPxPerSec: number;
  footerBar: Rect | null;
  lowerThird: Rect | null;
  breakingBadge: Rect | null;
  logoBug: Rect;
}

export const OUTPUT_QUALITY_PROFILES: Record<
  OutputQualityId,
  {
    label: string;
    shortLabel: string;
    description: string;
    crf: number;
    preset: string;
    audioBitrate: string;
    audioRate: number;
    maxrate: string;
    bufsize: string;
    dimensions: Record<AspectRatioId, { w: number; h: number }>;
  }
> = {
  'hd-720': {
    label: 'Standard HD (720p)',
    shortLabel: '720p HD',
    description: 'Sharp 720p · Ultra-fast export & download for WhatsApp & social',
    crf: 23,
    preset: 'ultrafast',
    audioBitrate: '160k',
    audioRate: 48000,
    maxrate: '3500k',
    bufsize: '7000k',
    dimensions: {
      '16:9': { w: 1280, h: 720 },
      '9:16': { w: 720, h: 1280 },
      '1:1': { w: 720, h: 720 },
      '4:5': { w: 720, h: 900 },
    },
  },
  'fhd-1080': {
    label: 'Full HD (1080p)',
    shortLabel: '1080p Full HD',
    description: 'Crisp Full HD · Very fast export & download · Recommended default',
    crf: 22,
    preset: 'superfast',
    audioBitrate: '192k',
    audioRate: 48000,
    maxrate: '6500k',
    bufsize: '13000k',
    dimensions: {
      '16:9': { w: 1920, h: 1080 },
      '9:16': { w: 1080, h: 1920 },
      '1:1': { w: 1080, h: 1080 },
      '4:5': { w: 1080, h: 1350 },
    },
  },
  'broadcast-max': {
    label: 'Broadcast Max (1080p+)',
    shortLabel: '1080p Max',
    description: 'High-bitrate studio master · Sharp detail & rich 256k audio',
    crf: 18,
    preset: 'veryfast',
    audioBitrate: '256k',
    audioRate: 48000,
    maxrate: '12000k',
    bufsize: '24000k',
    dimensions: {
      '16:9': { w: 1920, h: 1080 },
      '9:16': { w: 1080, h: 1920 },
      '1:1': { w: 1080, h: 1080 },
      '4:5': { w: 1080, h: 1350 },
    },
  },
};

export const ASPECT_RATIO_META: Record<AspectRatioId, { label: string; desc: string }> = {
  '16:9': { label: '16:9 Landscape', desc: 'TV / YouTube / Facebook' },
  '9:16': { label: '9:16 Portrait', desc: 'Status / Reels / TikTok' },
  '1:1': { label: '1:1 Square', desc: 'Instagram / Feed' },
  '4:5': { label: '4:5 Feed', desc: 'Social Portrait' },
};

export function getOutputDimensions(aspectRatio: AspectRatioId, quality: OutputQualityId = 'fhd-1080'): { w: number; h: number } {
  const profile = OUTPUT_QUALITY_PROFILES[quality] || OUTPUT_QUALITY_PROFILES['fhd-1080'];
  return profile.dimensions[aspectRatio] || profile.dimensions['16:9'];
}

export const FRAME_DESIGNS: Array<{ id: FrameDesignId; name: string; description: string }> = [
  {
    id: 'classic-news',
    name: 'Editorial Frame',
    description: 'Minimal dark teal frame, hairline muted gold border & subtle corner ticks keeping video central',
  },
  {
    id: 'modern-glass',
    name: 'Rounded Studio',
    description: 'Clean rounded viewport with dark teal bezel, thin gold trim & floating rounded title card',
  },
  {
    id: 'bold-edge',
    name: 'Broadcast Band',
    description: 'Structured top and bottom dark teal bands with crisp corner brackets for formal reports & news',
  },
  {
    id: 'minimal-lower',
    name: 'Minimal Border',
    description: 'Maximum unobstructed video area with ultra-thin border, subtle logo & lightweight lower-third',
  },
];

export const TEXT_SIZE_SCALES: Record<TextSizeId, number> = {
  compact: 0.88,
  standard: 1.0,
  large: 1.14,
};

export const TICKER_SPEED_PX: Record<TickerSpeedId, number> = {
  slow: 68,
  normal: 102,
  fast: 148,
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function safeHex(color: string | undefined, fallback: string): string {
  if (!color || !HEX_COLOR_RE.test(color.trim())) {
    return fallback;
  }
  return color.trim().toUpperCase();
}

export function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = safeHex(hex, BRAND_COLORS.primaryTeal).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function computeEven(n: number): number {
  const rounded = Math.round(n);
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/**
 * Formats the Episode / Series eyebrow and main title consistently for both
 * live studio preview and server FFmpeg SVG rendering.
 */
export function formatEpisodeLines(config: BroadcastConfig): { eyebrow: string; title: string } {
  const series = (config.seriesTitle || '').trim().toUpperCase();
  const rawSeason = (config.seasonNumber || '').trim();
  const seasonLabel = rawSeason
    ? /^season\b/i.test(rawSeason)
      ? rawSeason.toUpperCase()
      : `SEASON ${rawSeason.toUpperCase()}`
    : '';
  const eyebrowParts: string[] = [];
  if (series) {
    eyebrowParts.push(/^series\b/i.test(series) ? series : `SERIES: ${series}`);
  }
  if (seasonLabel) {
    eyebrowParts.push(seasonLabel);
  }
  const eyebrow = eyebrowParts.join('  ·  ') || 'ORIGINAL SERIES';

  const rawEp = (config.episodeNumber || '').trim();
  const epLabel = rawEp
    ? /^(ep|episode)\b/i.test(rawEp)
      ? rawEp.toUpperCase()
      : `EPISODE ${rawEp.toUpperCase()}`
    : '';
  const epTitle = (config.episodeTitle || '').trim();
  const title =
    epLabel && epTitle
      ? `${epLabel} – ${epTitle}`
      : epTitle || epLabel || config.headlineText || 'Featured Episode';

  return { eyebrow, title };
}

/**
 * Estimates rendered text width conservatively for Liberation Sans / Noto Sans Bold,
 * accurately treating multi-codepoint emojis (flags, ZWJ families, skin tones) as ~1.18em.
 */
function estimateTextWidthPx(text: string, fontSize: number): number {
  return estimateTextWidthWithEmojis(text, fontSize);
}

/**
 * Shrinks a font size so single-line text always fits within maxWidthPx without clipping.
 */
function fitSingleLineFontSize(text: string, baseSize: number, maxWidthPx: number, minRatio = 0.52): number {
  if (!text) return baseSize;
  const estW = estimateTextWidthPx(text, baseSize);
  if (estW <= maxWidthPx) return Math.round(baseSize);
  const ratio = Math.max(minRatio, maxWidthPx / Math.max(1, estW));
  return Math.max(11, Math.round(baseSize * ratio));
}

/**
 * Returns the ordered list of active (enabled and non-empty) social/contact handles
 * to render in both the live studio preview and the exported MP4 footer bar.
 * Falls back gracefully to legacy whatsappNumber/showWhatsapp when socialLinks is absent.
 */
export function getActiveSocialLinks(config: BroadcastConfig): SocialLinkItem[] {
  const list = Array.isArray(config.socialLinks) ? config.socialLinks : [];
  if (list.length > 0) {
    return list
      .filter((item) => item && item.enabled && typeof item.handle === 'string' && item.handle.trim().length > 0)
      .map((item) => ({ ...item, handle: item.handle.trim() }));
  }
  const legacyNum = (config.whatsappNumber || '').trim();
  if (config.showWhatsapp && legacyNum.length > 0) {
    return [{ id: 'wa-primary', platform: 'whatsapp', handle: legacyNum, enabled: true }];
  }
  return [];
}

export function computeBroadcastLayout(
  config: BroadcastConfig,
  options?: { logoAspect?: number }
): BroadcastLayout {
  const dims = getOutputDimensions(config.aspectRatio, config.quality || 'fhd-1080');
  const canvasW = dims.w;
  const canvasH = dims.h;
  const isPortrait = canvasH > canvasW;
  const baseUnit = Math.min(canvasW, canvasH);
  const fontScale = TEXT_SIZE_SCALES[config.textSize] || 1;
  const logoAspect = options?.logoAspect ?? (config.logoId ? 1.0 : DEFAULT_LOGO_ASPECT);
  const isWideLogo = logoAspect >= 1.6;
  const logoScale = clampNumber(config.logoScale, 0.9, 0.6, 1.5);
  const contactScale = clampNumber(config.contactScale, 1.0, 0.8, 1.8);
  const isBreaking = config.broadcastMode === 'breaking';
  const isEpisode = config.broadcastMode === 'episode';

  const tickerEnabled = config.tickerEnabled && config.tickerText.trim().length > 0;
  const tickerHeight = tickerEnabled ? Math.round(baseUnit * (isPortrait ? 0.062 : 0.056)) : 0;

  const hasBottomBrand = config.showBottomBranding && (config.bottomBrandingText || config.stationName || '').trim().length > 0;
  const activeContacts = getActiveSocialLinks(config);
  const hasContacts = activeContacts.length > 0;
  const showFooter = hasBottomBrand || hasContacts;
  const baseFooterRatio = isPortrait ? 0.054 : 0.048;
  const footerHeight = showFooter
    ? Math.round(
        Math.min(
          baseUnit * 0.145,
          hasContacts
            ? baseUnit * baseFooterRatio * (0.58 + 0.50 * contactScale)
            : baseUnit * (isPortrait ? 0.054 : 0.046)
        )
      )
    : 0;

  let outerPadding = Math.round(baseUnit * 0.015);
  let topBandH = Math.round(baseUnit * 0.015);
  let videoCornerRadius = 0;

  if (config.frameDesign === 'modern-glass') {
    outerPadding = Math.round(baseUnit * 0.024);
    topBandH = Math.round(baseUnit * 0.024);
    videoCornerRadius = Math.round(baseUnit * 0.018);
  } else if (config.frameDesign === 'bold-edge') {
    outerPadding = Math.round(baseUnit * 0.016);
    topBandH = Math.round(baseUnit * (isPortrait ? 0.106 : 0.092));
    videoCornerRadius = 0;
  } else if (config.frameDesign === 'minimal-lower') {
    outerPadding = Math.round(baseUnit * 0.008);
    topBandH = Math.round(baseUnit * 0.008);
    videoCornerRadius = 0;
  }

  const bottomReserved = footerHeight + tickerHeight + (showFooter || tickerEnabled ? 0 : outerPadding);
  const videoX = computeEven(outerPadding);
  const videoY = computeEven(topBandH);
  const videoW = computeEven(canvasW - outerPadding * 2);
  const rawVideoH = canvasH - topBandH - bottomReserved;
  const videoH = computeEven(Math.max(200, rawVideoH));

  const footerBar: Rect | null = showFooter
    ? {
        x: 0,
        y: canvasH - tickerHeight - footerHeight,
        w: canvasW,
        h: footerHeight,
      }
    : null;

  let tickerLabelBox: Rect | null = null;
  let tickerTrack: Rect | null = null;
  const tickerFontSize = Math.round(Math.max(14, tickerHeight * 0.43 * Math.min(1.1, fontScale)));

  if (tickerEnabled) {
    const labelText = (config.tickerLabel || 'UPDATE').trim().toUpperCase();
    const labelFontSize = Math.round(Math.max(12, tickerHeight * 0.35));
    const desiredLabelW = estimateTextWidthPx(labelText, labelFontSize) + labelFontSize * 2.5;
    const labelW = Math.round(
      Math.min(canvasW * 0.34, Math.max(baseUnit * 0.17, desiredLabelW))
    );
    const ty = canvasH - tickerHeight;
    tickerLabelBox = { x: 0, y: ty, w: labelW, h: tickerHeight };
    tickerTrack = { x: labelW, y: ty, w: canvasW - labelW, h: tickerHeight };
  }

  // Top-left (default) or top-right Logo / Watermark Bug scaled proportionally
  let logoW: number;
  let logoH: number;
  let logoPadX: number;
  let logoY: number;

  if (isWideLogo) {
    const baseMaxW =
      config.frameDesign === 'bold-edge'
        ? canvasW * 0.34
        : isPortrait
          ? canvasW * 0.44
          : canvasW * 0.255;
    const baseMaxH =
      config.frameDesign === 'bold-edge'
        ? topBandH * 0.72
        : baseUnit * (config.frameDesign === 'minimal-lower' ? 0.072 : 0.086);
    const maxW = Math.min(canvasW * 0.56, baseMaxW * logoScale);
    const maxH = baseMaxH * logoScale;
    logoW = Math.round(Math.min(maxW, maxH * logoAspect));
    logoH = Math.round(logoW / logoAspect);
    logoPadX =
      config.frameDesign === 'bold-edge'
        ? outerPadding + Math.round(baseUnit * 0.016)
        : videoX + Math.round(baseUnit * 0.028);
    logoY =
      config.frameDesign === 'bold-edge'
        ? Math.round((topBandH - logoH) / 2)
        : videoY + Math.round(baseUnit * 0.026);
  } else {
    const baseLogoH = baseUnit * (config.frameDesign === 'minimal-lower' ? 0.062 : 0.072);
    logoH = Math.round(baseLogoH * logoScale);
    const stationName = (config.stationName || 'FUL Insight TV').trim();
    const baseLogoFontSize = logoH * 0.32;
    const logoTextW = estimateTextWidthPx(stationName, baseLogoFontSize) + logoH * 0.44;
    logoW = Math.round(Math.min(canvasW * 0.64, Math.max(logoH * 2.2, logoH * 1.0 + logoTextW)));
    logoPadX =
      config.frameDesign === 'bold-edge'
        ? outerPadding + Math.round(baseUnit * 0.014)
        : videoX + Math.round(baseUnit * 0.026);
    logoY =
      config.frameDesign === 'bold-edge'
        ? Math.round((topBandH - logoH) / 2)
        : videoY + Math.round(baseUnit * 0.024);
  }
  const logoX = config.brandingPosition === 'top-right' ? canvasW - logoPadX - logoW : logoPadX;

  const logoBug: Rect = {
    x: Math.max(8, logoX),
    y: Math.max(6, logoY),
    w: logoW,
    h: logoH,
  };

  // Flexible Lower-Third & Episode / Breaking News stack
  let lowerThird: Rect | null = null;
  let breakingBadge: Rect | null = null;
  const bottomAnchorY = footerBar ? footerBar.y : tickerTrack ? tickerTrack.y : videoY + videoH;

  if (config.showLowerThird) {
    const hasSub = config.subHeadlineText.trim().length > 0;
    const lowerPadSide =
      config.frameDesign === 'minimal-lower'
        ? Math.round(baseUnit * 0.028)
        : videoX + Math.round(baseUnit * 0.028);
    // In General / Episode mode, keep lower-third nicely sized so it doesn't dominate the frame
    const maxCardRatio = isBreaking ? 1.0 : isPortrait ? 1.0 : 0.78;
    const fullAvailW = canvasW - lowerPadSide * 2;
    const lowerW = Math.round(fullAvailW * maxCardRatio);
    const ltAccentBarW = Math.round(Math.max(4, baseUnit * (isBreaking ? 0.01 : 0.0055)));
    const ltMaxWEst = lowerW - ltAccentBarW - Math.round(baseUnit * 0.056);

    const topPad = Math.round(baseUnit * 0.018);
    const bottomPad = Math.round(baseUnit * 0.018);
    let innerH = 0;

    if (isEpisode) {
      const { eyebrow, title } = formatEpisodeLines(config);
      const eyebrowSize = Math.round(Math.max(12, baseUnit * 0.0185 * fontScale));
      const titleSize = Math.round(Math.max(18, baseUnit * 0.034 * fontScale));
      const subSize = Math.round(Math.max(13, baseUnit * 0.021 * fontScale));
      const titleLines = wrapTextToLines(title, ltMaxWEst, titleSize, 2);
      const lineCount = Math.max(1, titleLines.length);
      const eyebrowGap = Math.round(baseUnit * 0.009);
      const titleBlockH = lineCount === 2 ? Math.round(titleSize * 2.2) : Math.round(titleSize * 1.18);
      const subGap = hasSub ? Math.round(baseUnit * 0.01) : 0;
      const subBlockH = hasSub ? Math.round(subSize * 1.2) : 0;
      // Only use eyebrow when string is present
      const eyebrowH = eyebrow ? eyebrowSize + eyebrowGap : 0;
      innerH = eyebrowH + titleBlockH + subGap + subBlockH;
    } else {
      const headlineSizeEst = Math.round(
        Math.max(18, baseUnit * (isBreaking ? (hasSub ? 0.038 : 0.042) : (hasSub ? 0.033 : 0.037)) * fontScale)
      );
      const subSizeEst = Math.round(Math.max(13, baseUnit * (isBreaking ? 0.0225 : 0.0205) * fontScale));
      const actualHeadlineLines = wrapTextToLines(
        config.headlineText.trim() || 'FUL Insight TV',
        ltMaxWEst,
        headlineSizeEst,
        2
      );
      const lineCount = Math.max(1, actualHeadlineLines.length);
      const headlineBlockH = lineCount === 2 ? Math.round(headlineSizeEst * 2.22) : Math.round(headlineSizeEst * 1.18);
      const subGap = hasSub ? Math.round(baseUnit * 0.012) : 0;
      const subBlockH = hasSub ? Math.round(subSizeEst * 1.22) : 0;
      innerH = headlineBlockH + subGap + subBlockH;
    }

    const minLowerH = Math.round(baseUnit * (hasSub || isEpisode ? 0.098 : 0.072));
    const lowerH = Math.max(minLowerH, topPad + innerH + bottomPad);
    const liftOffset =
      config.lowerThirdPosition === 'elevated'
        ? Math.round(baseUnit * 0.052)
        : config.frameDesign === 'modern-glass'
          ? Math.round(baseUnit * 0.026)
          : Math.round(baseUnit * 0.022);
    const lowerY = bottomAnchorY - liftOffset - lowerH;

    lowerThird = {
      x: lowerPadSide,
      y: lowerY,
      w: lowerW,
      h: lowerH,
    };

    // Breaking News red badge ONLY renders in Breaking News Mode when enabled
    if (isBreaking && config.breakingNewsEnabled && config.breakingNewsTitle.trim().length > 0) {
      const bText = config.breakingNewsTitle.trim().toUpperCase();
      const bFontSize = Math.round(Math.max(13, baseUnit * 0.0235 * Math.min(1.12, fontScale)));
      const bH = Math.round(bFontSize * 1.95);
      const slantExtra = config.frameDesign === 'classic-news' ? Math.round(baseUnit * 0.022) : 0;
      const bW = Math.round(
        Math.min(lowerW * 0.78, Math.max(baseUnit * 0.22, estimateTextWidthPx(bText, bFontSize) + bFontSize * 2.8 + slantExtra))
      );
      breakingBadge = {
        x: lowerThird.x,
        y: lowerThird.y - bH,
        w: bW,
        h: bH,
      };
    }
  }

  return {
    canvasW,
    canvasH,
    videoBox: { x: videoX, y: videoY, w: videoW, h: videoH },
    videoCornerRadius,
    outerPadding,
    tickerTrack,
    tickerLabelBox,
    tickerHeight,
    tickerFontSize,
    tickerSpeedPxPerSec: Math.round((TICKER_SPEED_PX[config.tickerSpeed] || 102) * (baseUnit / 720)),
    footerBar,
    lowerThird,
    breakingBadge,
    logoBug,
  };
}

/**
 * Deterministic word-wrapper tuned for Liberation Sans / Noto Sans Bold metrics.
 * Works identically in browser preview and server SVG rasterization.
 */
export function wrapTextToLines(text: string, maxWidthPx: number, fontSizePx: number, maxLines: number): string[] {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidthPx(candidate, fontSizePx) <= maxWidthPx) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) {
          let last = lines[maxLines - 1];
          while (last.length > 1 && estimateTextWidthPx(`${last}...`, fontSizePx) > maxWidthPx) {
            last = last.slice(0, -1).trimEnd();
          }
          lines[maxLines - 1] = `${last}...`;
          return lines;
        }
      }
      if (estimateTextWidthPx(word, fontSizePx) > maxWidthPx) {
        // Split into atomic emoji + character units so we never slice inside an emoji sequence
        const units: string[] = [];
        for (const run of splitTextAndEmojis(word)) {
          if (run.type === 'emoji') {
            units.push(run.value);
          } else {
            for (const ch of run.value) units.push(ch);
          }
        }
        let clipped = '';
        for (const unit of units) {
          if (clipped && estimateTextWidthPx(clipped + unit, fontSizePx) > maxWidthPx) break;
          clipped += unit;
        }
        current = clipped;
      } else {
        current = word;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.min(r, w / 2, h / 2);
  if (radius <= 0) {
    return `M${x},${y} H${x + w} V${y + h} H${x} Z`;
  }
  return [
    `M${x + radius},${y}`,
    `H${x + w - radius}`,
    `A${radius},${radius} 0 0 1 ${x + w},${y + radius}`,
    `V${y + h - radius}`,
    `A${radius},${radius} 0 0 1 ${x + w - radius},${y + h}`,
    `H${x + radius}`,
    `A${radius},${radius} 0 0 1 ${x},${y + h - radius}`,
    `V${y + radius}`,
    `A${radius},${radius} 0 0 1 ${x + radius},${y}`,
    'Z',
  ].join(' ');
}

function buildSocialIconSvg(platform: SocialPlatformId, cx: number, cy: number, size: number): string {
  const r = size / 2;
  const scale = size / 24;
  const tx = (cx - r).toFixed(2);
  const ty = (cy - r).toFixed(2);
  const sc = scale.toFixed(4);

  switch (platform) {
    case 'whatsapp':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#25D366" />
      <path d="M12.04 5.2c-3.71 0-6.73 3.01-6.73 6.71 0 1.18.31 2.34.9 3.36L5.25 18.8l3.63-.95a6.75 6.75 0 0 0 3.16.79h.01c3.71 0 6.73-3.01 6.73-6.71 0-1.79-.7-3.48-1.97-4.75a6.68 6.68 0 0 0-4.77-1.98zm3.95 9.57c-.16.46-.95.89-1.32.95-.34.05-.77.07-1.24-.08-.29-.09-.66-.22-1.13-.42-1.99-.86-3.28-2.86-3.38-2.99-.1-.13-.81-1.08-.81-2.06 0-.98.51-1.46.7-1.66.18-.2.4-.25.53-.25h.38c.12 0 .29-.05.45.34.16.4.56 1.37.61 1.47.05.1.08.22.02.35-.07.13-.1.21-.2.33-.1.12-.21.26-.3.35-.1.1-.2.21-.09.41.12.2.52.86 1.12 1.39.77.68 1.42.89 1.62.99.2.1.32.08.43-.05.12-.13.5-.58.63-.78.13-.2.26-.16.45-.1.18.07 1.17.55 1.37.65.2.1.33.15.38.23.05.08.05.48-.11.94z" fill="#FFFFFF" />
    </g>`;
    case 'instagram':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#E1306C" />
      <rect x="6.5" y="6.5" width="11" height="11" rx="3.2" fill="none" stroke="#FFFFFF" stroke-width="1.65" />
      <circle cx="12" cy="12" r="2.7" fill="none" stroke="#FFFFFF" stroke-width="1.65" />
      <circle cx="15.35" cy="8.65" r="0.95" fill="#FFFFFF" />
    </g>`;
    case 'facebook':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path d="M13.3 19.2v-6.5h2.15l.35-2.55H13.3V8.55c0-.74.22-1.25 1.28-1.25h1.34V5.02c-.23-.03-1.03-.1-1.97-.1-1.96 0-3.3 1.19-3.3 3.38v1.85H8.5v2.55h2.15v6.5h2.65z" fill="#FFFFFF" />
    </g>`;
    case 'youtube':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#FF0000" />
      <rect x="5.4" y="7.8" width="13.2" height="8.4" rx="2.4" fill="#FFFFFF" />
      <polygon points="10.4,9.8 14.8,12 10.4,14.2" fill="#FF0000" />
    </g>`;
    case 'tiktok':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#0B0F14" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1" />
      <path d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z" fill="#25F4EE" transform="translate(-0.55, -0.35)" />
      <path d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z" fill="#FE2C55" transform="translate(0.55, 0.35)" />
      <path d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z" fill="#FFFFFF" />
    </g>`;
    case 'x':
      return `
    <g transform="translate(${tx}, ${ty}) scale(${sc})">
      <circle cx="12" cy="12" r="11" fill="#111827" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="1" />
      <path d="M14.95 6.8h1.95l-4.26 4.86 5.01 6.62h-3.92l-3.07-4.01-3.51 4.01H5.2l4.55-5.2L4.95 6.8h4.02l2.77 3.66L14.95 6.8zm-.68 10.31h1.08L8.38 7.91H7.22l7.05 9.2z" fill="#FFFFFF" />
    </g>`;
  }
}

function buildDefaultLogoMarkSvg(x: number, y: number, size: number, primary: string, gold: string): string {
  const s = size / 64;
  return `
    <g transform="translate(${x}, ${y}) scale(${s.toFixed(4)})">
      <rect x="2" y="2" width="60" height="60" rx="10" fill="${primary}" stroke="${gold}" stroke-width="2.5" />
      <text x="32" y="34" text-anchor="middle" font-family="Liberation Sans, Noto Sans, DejaVu Sans, sans-serif" font-size="21" font-weight="700" letter-spacing="0.5" fill="#FFFFFF">FUL</text>
      <text x="32" y="52" text-anchor="middle" font-family="Liberation Sans, Noto Sans, DejaVu Sans, sans-serif" font-size="11" font-weight="700" letter-spacing="2" fill="${gold}">TV</text>
    </g>
  `;
}

/**
 * Generates the complete full-canvas broadcast frame overlay SVG with a transparent
 * viewport window for the real FFmpeg video stream.
 * - General Content Mode (default): Deep Petrol Teal + Muted Gold, ZERO red, ZERO breaking badge.
 * - Breaking News Mode (optional): Red breaking accent + optional BREAKING NEWS label.
 * - Episode / Series Mode (optional): Teal + Muted Gold editorial series plate.
 * Guaranteed zero `LIVE` indicators anywhere in the graphic.
 */
export function buildOverlaySvg(
  config: BroadcastConfig,
  layout: BroadcastLayout,
  options?: {
    logoDataUri?: string | null;
    logoAspect?: number;
    omitLogo?: boolean;
    omitLogoImage?: boolean;
    omitTickerMotionText?: boolean;
    resolveEmojiUri?: EmojiUriResolver;
    measureTextWidth?: TextWidthMeasurer;
  }
): string {
  const resolveEmojiUri = options?.resolveEmojiUri;
  const measureTextWidth = options?.measureTextWidth;
  const isBreaking = config.broadcastMode === 'breaking';
  const isEpisode = config.broadcastMode === 'episode';

  const primary = safeHex(config.primaryColor, BRAND_COLORS.primaryTeal);
  const secondary = safeHex(config.secondaryColor, BRAND_COLORS.footerTealGreen);
  const gold = safeHex(config.accentColor, BRAND_COLORS.mutedGold);
  const breakingRed = safeHex(config.breakingAccentColor, BRAND_COLORS.breakingRed);
  const frameBg = safeHex(config.frameBgColor, BRAND_COLORS.darkTealBase);
  const textColor = safeHex(config.textColor, BRAND_COLORS.white);
  const activeAccent = isBreaking ? breakingRed : gold;

  const fontFamily = 'Liberation Sans, Noto Sans, DejaVu Sans, sans-serif';
  const fontScale = TEXT_SIZE_SCALES[config.textSize] || 1;
  const baseUnit = Math.min(layout.canvasW, layout.canvasH);
  const logoAspect = options?.logoAspect ?? (config.logoId ? 1.0 : DEFAULT_LOGO_ASPECT);
  const isWideLogo = Boolean((options?.logoDataUri || options?.omitLogo) && logoAspect >= 1.6);
  const logoOpacity = clampNumber(config.logoOpacity, 0.95, 0.25, 1.0);

  const { canvasW, canvasH, videoBox, videoCornerRadius, footerBar, lowerThird, breakingBadge, logoBug, tickerLabelBox, tickerTrack } = layout;

  const outerPath = `M0,0 H${canvasW} V${canvasH} H0 Z`;
  const innerPath = roundedRectPath(videoBox.x, videoBox.y, videoBox.w, videoBox.h, videoCornerRadius);
  const framePath = `${outerPath} ${innerPath}`;

  // Clean hairline bezel (thin muted gold border, red only in Breaking News mode)
  const bezelStrokeW = config.frameDesign === 'minimal-lower' ? 1.2 : Math.max(1.5, Math.round(baseUnit * 0.002));
  const bezelColor = isBreaking ? hexToRgba(breakingRed, 0.55) : hexToRgba(gold, 0.52);
  const bezelOutline = `<path d="${innerPath}" fill="none" stroke="${bezelColor}" stroke-width="${bezelStrokeW}" />`;

  // Subtle corner accents (small, architectural, restrained)
  const cornerLen = Math.round(baseUnit * (config.frameDesign === 'bold-edge' ? 0.045 : 0.03));
  const cornerStroke = Math.max(2, Math.round(baseUnit * (config.frameDesign === 'bold-edge' ? 0.004 : 0.0028)));
  const cornerColor = isBreaking ? breakingRed : gold;
  const cornerBrackets =
    config.frameDesign === 'classic-news' || config.frameDesign === 'bold-edge'
      ? `
        <path d="M${videoBox.x},${videoBox.y + cornerLen} V${videoBox.y} H${videoBox.x + cornerLen}" fill="none" stroke="${cornerColor}" stroke-width="${cornerStroke}" opacity="0.88" />
        <path d="M${videoBox.x + videoBox.w - cornerLen},${videoBox.y} H${videoBox.x + videoBox.w} V${videoBox.y + cornerLen}" fill="none" stroke="${cornerColor}" stroke-width="${cornerStroke}" opacity="0.88" />
        <path d="M${videoBox.x},${videoBox.y + videoBox.h - cornerLen} V${videoBox.y + videoBox.h} H${videoBox.x + cornerLen}" fill="none" stroke="${cornerColor}" stroke-width="${cornerStroke}" opacity="0.88" />
        <path d="M${videoBox.x + videoBox.w - cornerLen},${videoBox.y + videoBox.h} H${videoBox.x + videoBox.w} V${videoBox.y + videoBox.h - cornerLen}" fill="none" stroke="${cornerColor}" stroke-width="${cornerStroke}" opacity="0.88" />
      `
      : '';

  const ruleH = Math.max(2, Math.round(baseUnit * (isBreaking ? 0.004 : 0.0022)));
  const topAccentLine =
    config.frameDesign === 'bold-edge'
      ? `<rect x="0" y="${videoBox.y - ruleH}" width="${canvasW}" height="${ruleH}" fill="${activeAccent}" />`
      : '';

  // Subtle top-band opposite side descriptor for Broadcast Band mode (only when enabled)
  const topBandRightInfo = (() => {
    if (config.frameDesign !== 'bold-edge') return '';
    if (isEpisode && (config.seriesTitle || '').trim()) {
      const rx = config.brandingPosition === 'top-right' ? layout.outerPadding + 20 : canvasW - layout.outerPadding - 20;
      const anchor = config.brandingPosition === 'top-right' ? 'start' : 'end';
      const availW = Math.max(120, canvasW - logoBug.w - layout.outerPadding * 3 - 40);
      const infoText = (config.seriesTitle || '').trim().toUpperCase();
      const infoSize = fitSingleLineFontSize(infoText, baseUnit * 0.022, availW, 0.62);
      return buildTextWithEmojisSvg({
        text: infoText,
        x: rx,
        y: Math.round(videoBox.y / 2 + infoSize * 0.34),
        fontFamily,
        fontSize: infoSize,
        fontWeight: 700,
        letterSpacing: 1.6,
        fill: gold,
        textAnchor: anchor,
        resolveEmojiUri,
        measureTextWidth,
      });
    }
    const activeWa = getActiveSocialLinks(config).find((item) => item.platform === 'whatsapp');
    if (activeWa) {
      const rx = config.brandingPosition === 'top-right' ? layout.outerPadding + 20 : canvasW - layout.outerPadding - 20;
      const anchor = config.brandingPosition === 'top-right' ? 'start' : 'end';
      const availW = Math.max(120, canvasW - logoBug.w - layout.outerPadding * 3 - 40);
      const infoText = `WHATSAPP · ${activeWa.handle}`;
      const infoSize = fitSingleLineFontSize(infoText, baseUnit * 0.021, availW, 0.62);
      return buildTextWithEmojisSvg({
        text: infoText,
        x: rx,
        y: Math.round(videoBox.y / 2 + infoSize * 0.34),
        fontFamily,
        fontSize: infoSize,
        fontWeight: 600,
        letterSpacing: 0.9,
        fill: hexToRgba('#FFFFFF', 0.85),
        textAnchor: anchor,
        resolveEmojiUri,
        measureTextWidth,
      });
    }
    return '';
  })();

  // Logo / Watermark Bug (top-left default or top-right, proportional scale + opacity)
  const rawStationTitle = (config.stationName || 'FUL Insight TV').trim();
  const logoIconPad = Math.round(logoBug.h * 0.12);
  const logoMarkSize = logoBug.h - logoIconPad * 2;
  const logoMarkX = logoBug.x + logoIconPad;
  const logoMarkY = logoBug.y + logoIconPad;
  const logoTextX = logoMarkX + logoMarkSize + Math.round(logoBug.h * 0.2);
  const logoTextMaxW = Math.max(40, logoBug.x + logoBug.w - logoTextX - Math.round(logoBug.h * 0.18));
  const logoFontSize = fitSingleLineFontSize(rawStationTitle, Math.max(14, logoBug.h * 0.31), logoTextMaxW, 0.56);
  const logoTextY = logoBug.y + Math.round(logoBug.h / 2 + logoFontSize * 0.34);

  const logoImageElement = options?.omitLogoImage
    ? ''
    : options?.logoDataUri
      ? `<image href="${options.logoDataUri}" x="${logoMarkX}" y="${logoMarkY}" width="${logoMarkSize}" height="${logoMarkSize}" preserveAspectRatio="xMidYMid meet" />`
      : buildDefaultLogoMarkSvg(logoMarkX, logoMarkY, logoMarkSize, primary, gold);

  const logoStripH = Math.max(2, Math.round(logoBug.h * 0.045));
  const logoBugSvg = options?.omitLogo
    ? ''
    : isWideLogo
      ? `
        <g opacity="${logoOpacity.toFixed(2)}" filter="url(#logoSoftShadow)">
          <image href="${options!.logoDataUri}" x="${logoBug.x}" y="${logoBug.y}" width="${logoBug.w}" height="${logoBug.h}" preserveAspectRatio="xMidYMid meet" />
        </g>
      `
      : `
        <g opacity="${logoOpacity.toFixed(2)}" filter="url(#tvShadow)">
          <rect x="${logoBug.x}" y="${logoBug.y}" width="${logoBug.w}" height="${logoBug.h}" rx="${Math.round(logoBug.h * 0.12)}" fill="${hexToRgba(frameBg, 0.88)}" stroke="${hexToRgba(gold, 0.48)}" stroke-width="${Math.max(1.2, Math.round(baseUnit * 0.0018))}" />
          <rect x="${logoBug.x}" y="${logoBug.y + logoBug.h - logoStripH}" width="${logoBug.w}" height="${logoStripH}" fill="${activeAccent}" />
          ${logoImageElement}
          ${buildTextWithEmojisSvg({
            text: rawStationTitle,
            x: logoTextX,
            y: logoTextY,
            clipPath: 'url(#logoClip)',
            fontFamily,
            fontSize: logoFontSize,
            fontWeight: 700,
            fill: textColor,
            resolveEmojiUri,
            measureTextWidth,
          })}
        </g>
      `;

  // Breaking News red badge ONLY in Breaking News Mode
  let breakingSvg = '';
  if (breakingBadge) {
    const rawBreaking = config.breakingNewsTitle.trim().toUpperCase();
    const slant = config.frameDesign === 'classic-news' ? Math.round(baseUnit * 0.02) : 0;
    const bMaxW = Math.max(60, breakingBadge.w - slant - Math.round(baseUnit * 0.036));
    const bFontSize = fitSingleLineFontSize(
      rawBreaking,
      Math.max(13, baseUnit * 0.0235 * Math.min(1.12, fontScale)),
      bMaxW,
      0.58
    );
    const badgePath =
      slant > 0
        ? `M${breakingBadge.x},${breakingBadge.y} H${breakingBadge.x + breakingBadge.w - slant} L${breakingBadge.x + breakingBadge.w},${breakingBadge.y + breakingBadge.h} H${breakingBadge.x} Z`
        : roundedRectPath(breakingBadge.x, breakingBadge.y, breakingBadge.w, breakingBadge.h, config.frameDesign === 'modern-glass' ? Math.round(breakingBadge.h * 0.2) : 0);
    breakingSvg = `
      <g filter="url(#tvShadow)">
        <path d="${badgePath}" fill="${breakingRed}" />
        ${buildTextWithEmojisSvg({
          text: rawBreaking,
          x: breakingBadge.x + Math.round(baseUnit * 0.024),
          y: breakingBadge.y + Math.round(breakingBadge.h / 2 + bFontSize * 0.35),
          fontFamily,
          fontSize: bFontSize,
          fontWeight: 700,
          letterSpacing: 1.2,
          fill: '#FFFFFF',
          resolveEmojiUri,
          measureTextWidth,
        })}
      </g>
    `;
  }

  // Lower-Third Plate (General / Episode / Breaking News — completely hideable!)
  let lowerThirdSvg = '';
  let lowerClipSvg = '';
  if (lowerThird) {
    const hasSub = config.subHeadlineText.trim().length > 0;
    const ltRadius = config.frameDesign === 'modern-glass' ? Math.round(baseUnit * 0.012) : 2;
    const ltAccentBarW = Math.round(Math.max(4, baseUnit * (isBreaking ? 0.01 : 0.0055)));
    const ltTextX = lowerThird.x + ltAccentBarW + Math.round(baseUnit * 0.026);
    const ltMaxTextW = lowerThird.w - ltAccentBarW - Math.round(baseUnit * 0.056);

    let ltTextSvg = '';
    if (isEpisode) {
      const { eyebrow, title } = formatEpisodeLines(config);
      const eyebrowSize = Math.round(Math.max(12, baseUnit * 0.0185 * fontScale));
      const titleSize = Math.round(Math.max(18, baseUnit * 0.034 * fontScale));
      const subSize = Math.round(Math.max(13, baseUnit * 0.021 * fontScale));
      const titleLines = wrapTextToLines(title, ltMaxTextW, titleSize, 2);
      const lineGap = Math.round(titleSize * 1.15);
      const eyebrowGap = Math.round(baseUnit * 0.009);
      const eyebrowH = eyebrow ? eyebrowSize + eyebrowGap : 0;
      const titleBlockH = titleLines.length >= 2 ? lineGap + titleSize : titleSize;
      const subGap = hasSub ? Math.round(baseUnit * 0.01) : 0;
      const subBlockH = hasSub ? subSize : 0;
      const subLines = hasSub ? wrapTextToLines(config.subHeadlineText, ltMaxTextW, subSize, 1) : [];
      const totalContentH = eyebrowH + titleBlockH + subGap + subBlockH;
      const contentTopY = lowerThird.y + Math.round((lowerThird.h - totalContentH) / 2);

      const eyebrowY = contentTopY + Math.round(eyebrowSize * 0.85);
      const titleStartY = contentTopY + eyebrowH + Math.round(titleSize * 0.84);
      const subY = contentTopY + eyebrowH + titleBlockH + subGap + Math.round(subSize * 0.82);

      const fittedEyebrow = eyebrow ? fitSingleLineFontSize(eyebrow, eyebrowSize, ltMaxTextW, 0.65) : eyebrowSize;
      ltTextSvg = `
        ${
          eyebrow
            ? buildTextWithEmojisSvg({
                text: eyebrow,
                x: ltTextX,
                y: eyebrowY,
                fontFamily,
                fontSize: fittedEyebrow,
                fontWeight: 700,
                letterSpacing: 1.4,
                fill: gold,
                resolveEmojiUri,
                measureTextWidth,
              })
            : ''
        }
        ${buildTextWithEmojisSvg({
          text: titleLines[0] || '',
          x: ltTextX,
          y: titleStartY,
          fontFamily,
          fontSize: titleSize,
          fontWeight: 700,
          fill: textColor,
          resolveEmojiUri,
          measureTextWidth,
        })}
        ${
          titleLines.length >= 2
            ? buildTextWithEmojisSvg({
                text: titleLines[1],
                x: ltTextX,
                y: titleStartY + lineGap,
                fontFamily,
                fontSize: titleSize,
                fontWeight: 700,
                fill: textColor,
                resolveEmojiUri,
                measureTextWidth,
              })
            : ''
        }
        ${
          hasSub
            ? buildTextWithEmojisSvg({
                text: subLines[0] || '',
                x: ltTextX,
                y: subY,
                fontFamily,
                fontSize: subSize,
                fontWeight: 400,
                fill: hexToRgba(textColor, 0.84),
                resolveEmojiUri,
                measureTextWidth,
              })
            : ''
        }
      `;
    } else {
      const headlineSize = Math.round(
        Math.max(18, baseUnit * (isBreaking ? (hasSub ? 0.038 : 0.042) : (hasSub ? 0.033 : 0.037)) * fontScale)
      );
      const subSize = Math.round(Math.max(13, baseUnit * (isBreaking ? 0.0225 : 0.0205) * fontScale));
      const headlineLines = wrapTextToLines(config.headlineText.trim() || 'FUL Insight TV', ltMaxTextW, headlineSize, 2);
      const subLines = hasSub ? wrapTextToLines(config.subHeadlineText, ltMaxTextW, subSize, 1) : [];

      const lineGap = Math.round(headlineSize * 1.15);
      const subGap = hasSub ? Math.round(baseUnit * 0.012) : 0;
      const headlineBlockH = headlineLines.length >= 2 ? lineGap + headlineSize : headlineSize;
      const subBlockH = hasSub ? subSize : 0;
      const totalContentH = headlineBlockH + subGap + subBlockH;
      const contentTopY = lowerThird.y + Math.round((lowerThird.h - totalContentH) / 2);

      if (headlineLines.length >= 2) {
        const hY1 = contentTopY + Math.round(headlineSize * 0.84);
        const hY2 = hY1 + lineGap;
        const sY = contentTopY + headlineBlockH + subGap + Math.round(subSize * 0.82);
        ltTextSvg = `
          ${buildTextWithEmojisSvg({
            text: headlineLines[0],
            x: ltTextX,
            y: hY1,
            fontFamily,
            fontSize: headlineSize,
            fontWeight: 700,
            fill: textColor,
            resolveEmojiUri,
            measureTextWidth,
          })}
          ${buildTextWithEmojisSvg({
            text: headlineLines[1],
            x: ltTextX,
            y: hY2,
            fontFamily,
            fontSize: headlineSize,
            fontWeight: 700,
            fill: textColor,
            resolveEmojiUri,
            measureTextWidth,
          })}
          ${
            hasSub
              ? buildTextWithEmojisSvg({
                  text: subLines[0] || '',
                  x: ltTextX,
                  y: sY,
                  fontFamily,
                  fontSize: subSize,
                  fontWeight: 400,
                  fill: hexToRgba(textColor, 0.84),
                  resolveEmojiUri,
                  measureTextWidth,
                })
              : ''
          }
        `;
      } else if (hasSub) {
        const hY = contentTopY + Math.round(headlineSize * 0.84);
        const sY = contentTopY + headlineBlockH + subGap + Math.round(subSize * 0.82);
        ltTextSvg = `
          ${buildTextWithEmojisSvg({
            text: headlineLines[0] || '',
            x: ltTextX,
            y: hY,
            fontFamily,
            fontSize: headlineSize,
            fontWeight: 700,
            fill: textColor,
            resolveEmojiUri,
            measureTextWidth,
          })}
          ${buildTextWithEmojisSvg({
            text: subLines[0] || '',
            x: ltTextX,
            y: sY,
            fontFamily,
            fontSize: subSize,
            fontWeight: 400,
            fill: hexToRgba(textColor, 0.84),
            resolveEmojiUri,
            measureTextWidth,
          })}
        `;
      } else {
        const centerY = lowerThird.y + Math.round(lowerThird.h / 2 + headlineSize * 0.34);
        ltTextSvg = buildTextWithEmojisSvg({
          text: headlineLines[0] || '',
          x: ltTextX,
          y: centerY,
          fontFamily,
          fontSize: headlineSize,
          fontWeight: 700,
          fill: textColor,
          resolveEmojiUri,
          measureTextWidth,
        });
      }
    }

    const plateFill = isBreaking ? hexToRgba(secondary, 0.94) : hexToRgba(frameBg, 0.84);
    const topHairlineColor = isBreaking ? hexToRgba('#FFFFFF', 0.25) : hexToRgba(gold, 0.42);
    const topHairlineH = Math.max(1.2, Math.round(baseUnit * 0.0018));

    lowerClipSvg = `<clipPath id="lowerClip"><rect x="${lowerThird.x + ltAccentBarW}" y="${lowerThird.y}" width="${lowerThird.w - ltAccentBarW - 6}" height="${lowerThird.h}" /></clipPath>`;
    lowerThirdSvg = `
      <g filter="url(#tvShadow)">
        <rect x="${lowerThird.x}" y="${lowerThird.y}" width="${lowerThird.w}" height="${lowerThird.h}" rx="${ltRadius}" fill="${plateFill}" />
        <rect x="${lowerThird.x}" y="${lowerThird.y}" width="${ltAccentBarW}" height="${lowerThird.h}" fill="${activeAccent}" />
        <rect x="${lowerThird.x + ltAccentBarW}" y="${lowerThird.y}" width="${lowerThird.w - ltAccentBarW}" height="${topHairlineH}" fill="${topHairlineColor}" />
        <g clip-path="url(#lowerClip)">${ltTextSvg}</g>
      </g>
    `;
  }

  // Optional Bottom Branding + Multi-Platform Social Media & Contact Bar (scalable with contactScale)
  let footerSvg = '';
  if (footerBar) {
    const contactScale = clampNumber(config.contactScale, 1.0, 0.8, 1.8);
    const footerPadX = Math.round(baseUnit * 0.028);
    const footerAccentW = Math.max(3, Math.round(baseUnit * 0.0038));
    const rawBottomBrand = (config.bottomBrandingText || config.stationName || 'FUL Insight TV').trim();
    const showBrand = config.showBottomBranding && rawBottomBrand.length > 0;
    const activeContacts = getActiveSocialLinks(config);
    const footerMidY = footerBar.y + Math.round(footerBar.h / 2);

    const isPortrait = canvasH > canvasW;
    const baseContactFont = baseUnit * (isPortrait ? 0.021 : 0.0185) * contactScale;
    let contactFontSize = Math.round(Math.min(footerBar.h * 0.48, Math.max(13, baseContactFont)));
    let iconSize = Math.round(Math.min(footerBar.h * 0.64, contactFontSize * 1.46));
    let iconTextGap = Math.round(iconSize * 0.34);
    let itemGap = Math.round(Math.max(14, iconSize * 0.92));

    const maxBrandZoneW = showBrand
      ? activeContacts.length > 0
        ? Math.min(canvasW * 0.28, Math.max(160, canvasW * 0.24))
        : canvasW - footerPadX * 2 - footerAccentW - 24
      : 0;
    const baseBrandFont = Math.max(13, Math.min(baseUnit * 0.02, footerBar.h * 0.38));
    const brandFontSize = showBrand
      ? fitSingleLineFontSize(rawBottomBrand, baseBrandFont, Math.max(90, maxBrandZoneW), 0.56)
      : baseBrandFont;
    const brandTotalW = showBrand
      ? footerAccentW + Math.round(baseUnit * 0.014) + estimateTextWidthPx(rawBottomBrand, brandFontSize)
      : 0;

    // Smart anti-collision fitting for enabled social handles
    let socialSvg = '';
    if (activeContacts.length > 0) {
      const availSocialW = showBrand
        ? Math.max(140, canvasW - footerPadX * 2 - brandTotalW - Math.round(baseUnit * 0.04))
        : Math.max(160, canvasW - footerPadX * 2);

      const measureTotal = (fSize: number, iSize: number, itGap: number, igGap: number) => {
        let sum = 0;
        for (let i = 0; i < activeContacts.length; i++) {
          sum += iSize + itGap + estimateTextWidthPx(activeContacts[i].handle, fSize);
          if (i < activeContacts.length - 1) sum += igGap;
        }
        return sum;
      };

      const rawTotal = measureTotal(contactFontSize, iconSize, iconTextGap, itemGap);
      if (rawTotal > availSocialW) {
        const shrink = Math.max(0.46, availSocialW / Math.max(1, rawTotal));
        contactFontSize = Math.max(11, Math.round(contactFontSize * shrink));
        iconSize = Math.max(15, Math.round(iconSize * shrink));
        iconTextGap = Math.max(5, Math.round(iconTextGap * shrink));
        itemGap = Math.max(10, Math.round(itemGap * shrink));
      }

      const fittedTotal = measureTotal(contactFontSize, iconSize, iconTextGap, itemGap);
      let cursorX = showBrand
        ? canvasW - footerPadX - fittedTotal
        : Math.round((canvasW - fittedTotal) / 2);

      // Guard left boundary if branding is on
      if (showBrand) {
        const minLeft = footerPadX + brandTotalW + Math.round(baseUnit * 0.025);
        if (cursorX < minLeft) cursorX = minLeft;
      }

      const parts: string[] = [];
      for (let i = 0; i < activeContacts.length; i++) {
        const item = activeContacts[i];
        const iconCx = cursorX + iconSize / 2;
        const textX = cursorX + iconSize + iconTextGap;
        const textW = estimateTextWidthPx(item.handle, contactFontSize);
        parts.push(`
          ${buildSocialIconSvg(item.platform, iconCx, footerMidY, iconSize)}
          ${buildTextWithEmojisSvg({
            text: item.handle,
            x: Math.round(textX),
            y: footerMidY + Math.round(contactFontSize * 0.35),
            fontFamily,
            fontSize: contactFontSize,
            fontWeight: 700,
            letterSpacing: 0.25,
            fill: hexToRgba('#FFFFFF', 0.96),
            resolveEmojiUri,
            measureTextWidth,
          })}
        `);
        cursorX += iconSize + iconTextGap + textW;
        if (i < activeContacts.length - 1) {
          const sepX = Math.round(cursorX + itemGap / 2);
          const sepH = Math.round(iconSize * 0.56);
          parts.push(
            `<rect x="${sepX}" y="${footerMidY - Math.round(sepH / 2)}" width="1.2" height="${sepH}" fill="${hexToRgba(activeAccent, 0.45)}" />`
          );
          cursorX += itemGap;
        }
      }
      socialSvg = parts.join('');
    }

    const brandSvg = showBrand
      ? `
        <rect x="${footerPadX}" y="${footerMidY - Math.round(Math.min(footerBar.h * 0.19, brandFontSize * 0.6))}" width="${footerAccentW}" height="${Math.round(Math.min(footerBar.h * 0.38, brandFontSize * 1.2))}" fill="${activeAccent}" />
        ${buildTextWithEmojisSvg({
          text: rawBottomBrand,
          x: footerPadX + footerAccentW + Math.round(baseUnit * 0.014),
          y: footerMidY + Math.round(brandFontSize * 0.35),
          fontFamily,
          fontSize: brandFontSize,
          fontWeight: 600,
          letterSpacing: 0.8,
          fill: hexToRgba('#FFFFFF', 0.92),
          resolveEmojiUri,
          measureTextWidth,
        })}
      `
      : '';

    footerSvg = `
      <g>
        <rect x="${footerBar.x}" y="${footerBar.y}" width="${footerBar.w}" height="${footerBar.h}" fill="${secondary}" />
        <rect x="${footerBar.x}" y="${footerBar.y}" width="${footerBar.w}" height="${Math.max(1.5, Math.round(baseUnit * 0.0022))}" fill="${activeAccent}" opacity="0.92" />
        ${brandSvg}
        ${socialSvg}
      </g>
    `;
  }

  // Optional Scrolling Ticker Track Background & Left Label
  let tickerSvg = '';
  if (tickerLabelBox && tickerTrack) {
    const rawLabelText = (config.tickerLabel || 'UPDATE').trim().toUpperCase();
    const labelFontSize = fitSingleLineFontSize(
      rawLabelText,
      Math.max(12, tickerLabelBox.h * 0.35),
      Math.max(50, tickerLabelBox.w - Math.round(tickerLabelBox.h * 0.5)),
      0.58
    );
    const labelBg = isBreaking ? breakingRed : primary;
    const labelTextFill = isBreaking ? '#FFFFFF' : '#FFFFFF';
    tickerSvg = `
      <g>
        <rect x="${tickerTrack.x}" y="${tickerTrack.y}" width="${tickerTrack.w}" height="${tickerTrack.h}" fill="#F6F7F6" />
        <rect x="${tickerTrack.x}" y="${tickerTrack.y}" width="${tickerTrack.w}" height="1.5" fill="${hexToRgba(activeAccent, 0.45)}" />
        <rect x="${tickerLabelBox.x}" y="${tickerLabelBox.y}" width="${tickerLabelBox.w}" height="${tickerLabelBox.h}" fill="${labelBg}" />
        <rect x="${tickerLabelBox.x + tickerLabelBox.w - 3}" y="${tickerLabelBox.y}" width="3" height="${tickerLabelBox.h}" fill="${activeAccent}" />
        ${buildTextWithEmojisSvg({
          text: rawLabelText,
          x: tickerLabelBox.x + Math.round(tickerLabelBox.w / 2),
          y: tickerLabelBox.y + Math.round(tickerLabelBox.h / 2 + labelFontSize * 0.35),
          fontFamily,
          fontSize: labelFontSize,
          fontWeight: 700,
          letterSpacing: 1.0,
          fill: labelTextFill,
          textAnchor: 'middle',
          resolveEmojiUri,
          measureTextWidth,
        })}
      </g>
    `;
  }

  const shadowStd = Math.max(4, Math.round(baseUnit * 0.007));
  const shadowDy = Math.max(2, Math.round(baseUnit * 0.004));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
  <defs>
    <filter id="tvShadow" x="-10%" y="-15%" width="120%" height="145%">
      <feDropShadow dx="0" dy="${shadowDy}" stdDeviation="${shadowStd}" flood-color="#000000" flood-opacity="0.38" />
    </filter>
    <filter id="logoSoftShadow" x="-12%" y="-25%" width="128%" height="170%">
      <feDropShadow dx="0" dy="${Math.max(2, Math.round(baseUnit * 0.004))}" stdDeviation="${Math.max(4, Math.round(baseUnit * 0.007))}" flood-color="#000000" flood-opacity="0.52" />
    </filter>
    <clipPath id="logoClip">
      <rect x="${logoTextX}" y="${logoBug.y}" width="${logoTextMaxW}" height="${logoBug.h}" />
    </clipPath>
    ${lowerClipSvg}
  </defs>
  <path d="${framePath}" fill="${frameBg}" fill-rule="evenodd" />
  ${bezelOutline}
  ${cornerBrackets}
  ${topAccentLine}
  ${topBandRightInfo}
  ${logoBugSvg}
  ${breakingSvg}
  ${lowerThirdSvg}
  ${footerSvg}
  ${tickerSvg}
</svg>`;
}

/**
 * Generates a wide transparent SVG strip of the scrolling ticker text for FFmpeg animation.
 * Uses crisp charcoal text with muted gold (or red in Breaking News Mode) separators.
 */
export function buildTickerStripSvg(
  config: BroadcastConfig,
  layout: BroadcastLayout,
  options?: {
    resolveEmojiUri?: EmojiUriResolver;
    measureTextWidth?: TextWidthMeasurer;
  }
): { svg: string; width: number; height: number } {
  const cleanText = (config.tickerText || '').trim().replace(/\s+/g, ' ');
  const isBreaking = config.broadcastMode === 'breaking';
  const sepColor = isBreaking
    ? safeHex(config.breakingAccentColor, BRAND_COLORS.breakingRed)
    : safeHex(config.accentColor, BRAND_COLORS.mutedGold);
  const fontSize = layout.tickerFontSize;
  const height = layout.tickerHeight;
  const sep = '   ◆   ';
  const padRight = Math.round(fontSize * 3.2);
  const estWidth = estimateTextWidthPx(cleanText, fontSize) + estimateTextWidthPx(sep, fontSize) + padRight + 40;
  const width = Math.min(28000, Math.max(600, Math.ceil(estWidth * 1.12)));
  const textY = Math.round(height / 2 + fontSize * 0.35);

  const tickerTextSvg = buildTextWithEmojisSvg({
    text: cleanText,
    x: 20,
    y: textY,
    fontFamily: 'Liberation Sans, Noto Sans, DejaVu Sans, sans-serif',
    fontSize,
    fontWeight: 600,
    fill: BRAND_COLORS.charcoal,
    suffix: { text: sep, fill: sepColor },
    resolveEmojiUri: options?.resolveEmojiUri,
    measureTextWidth: options?.measureTextWidth,
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="transparent" />
  ${tickerTextSvg}
</svg>`;

  return { svg, width, height };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 10 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}
