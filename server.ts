import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { resolveEmojiPngBufferByHex } from './server/emojiAssets.ts';
import {
  DEFAULT_BROADCAST_CONFIG,
  clampNumber,
  getOutputDimensions,
  safeHex,
  type AspectRatioId,
  type AudioModeId,
  type BrandingPosition,
  type BroadcastConfig,
  type BroadcastMode,
  type FrameDesignId,
  type ImageMetadata,
  type ImageOutputFormat,
  type LowerThirdPosition,
  type OutputQualityId,
  type SocialLinkItem,
  type SocialPlatformId,
  type TargetFpsId,
  type TextSizeId,
  type TickerSpeedId,
  type VideoFitMode,
  type VideoMetadata,
} from './src/shared/broadcast.ts';
import {
  checkFfmpegAvailable,
  generatePreviewProxy,
  needsBrowserProxy,
  probeVideo,
  resolveOutputFps,
  runFfmpegJob,
  sanitizeFileName,
  serializeJob,
  type ActiveJobRecord,
} from './server/ffmpegEngine.ts';
import { renderFramedImage } from './server/imageRenderer.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Env-configurable real-world upload & retention limits
const MAX_VIDEO_MB = Math.max(50, Number(process.env.MAX_VIDEO_MB || 500));
const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_VIDEO_MINUTES = Math.max(10, Number(process.env.MAX_VIDEO_MINUTES || 60));
const MAX_LOGO_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CONCURRENT_JOBS = Math.max(1, Number(process.env.MAX_CONCURRENT_JOBS || 2));
const RETENTION_MS = Math.max(1, Number(process.env.RETENTION_HOURS || 6)) * 60 * 60 * 1000;

// Temporary media storage (outside relational DB, auto-cleaned & restart-resilient)
const TMP_ROOT = path.resolve(process.cwd(), '.tmp', 'ful-insight-tv');
const UPLOADS_DIR = path.join(TMP_ROOT, 'uploads');
const IMAGES_DIR = path.join(TMP_ROOT, 'images');
const PROXIES_DIR = path.join(TMP_ROOT, 'proxies');
const LOGOS_DIR = path.join(TMP_ROOT, 'logos');
const JOBS_DIR = path.join(TMP_ROOT, 'jobs');
const OUTPUTS_DIR = path.join(TMP_ROOT, 'outputs');
const STATE_FILE = path.join(TMP_ROOT, 'state.json');

for (const dir of [UPLOADS_DIR, IMAGES_DIR, PROXIES_DIR, LOGOS_DIR, JOBS_DIR, OUTPUTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_VIDEO_EXTS = new Set([
  '.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp', '.3g2', '.ogv',
  '.flv', '.wmv', '.ts', '.mts', '.m2ts', '.mpg', '.mpeg', '.vob', '.asf', '.f4v', '.divx',
]);
const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.tiff', '.tif']);
const BROADCAST_MODES_SET = new Set<BroadcastMode>(['general', 'breaking', 'episode']);
const FRAME_DESIGNS = new Set<FrameDesignId>(['classic-news', 'modern-glass', 'bold-edge', 'minimal-lower']);
const ASPECT_RATIOS = new Set<AspectRatioId>(['16:9', '9:16', '1:1', '4:5']);
const BRANDING_POSITIONS = new Set<BrandingPosition>(['top-left', 'top-right']);
const TEXT_SIZES = new Set<TextSizeId>(['compact', 'standard', 'large']);
const LOWER_POSITIONS = new Set<LowerThirdPosition>(['bottom', 'elevated']);
const FIT_MODES = new Set<VideoFitMode>(['fit-blur', 'fit-solid', 'fill-crop']);
const TICKER_SPEEDS = new Set<TickerSpeedId>(['slow', 'normal', 'fast']);
const OUTPUT_QUALITIES = new Set<OutputQualityId>(['hd-720', 'fhd-1080', 'broadcast-max']);
const TARGET_FPS_SET = new Set<TargetFpsId>(['source', '30', '60']);
const AUDIO_MODES = new Set<AudioModeId>(['original', 'normalize', 'mute']);
const SOCIAL_PLATFORMS = new Set<SocialPlatformId>(['whatsapp', 'instagram', 'facebook', 'youtube', 'tiktok', 'x']);

interface StoredVideo extends VideoMetadata {
  filePath: string;
  proxyPath: string | null;
  createdAtMs: number;
}

interface StoredImage extends ImageMetadata {
  filePath: string;
  mimeType: string;
  createdAtMs: number;
}

interface StoredLogo {
  logoId: string;
  filePath: string;
  createdAtMs: number;
}

interface PersistedState {
  videos: StoredVideo[];
  images?: StoredImage[];
  logos: StoredLogo[];
  jobs: Array<Omit<ActiveJobRecord, 'process' | 'cancelled'>>;
}

const videos = new Map<string, StoredVideo>();
const images = new Map<string, StoredImage>();
const logos = new Map<string, StoredLogo>();
const jobs = new Map<string, ActiveJobRecord>();

let persistTimer: NodeJS.Timeout | null = null;
function schedulePersistState(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void writePersistedState();
  }, 250);
  persistTimer.unref();
}

async function writePersistedState(): Promise<void> {
  try {
    const payload: PersistedState = {
      videos: Array.from(videos.values()),
      images: Array.from(images.values()),
      logos: Array.from(logos.values()),
      jobs: Array.from(jobs.values())
        .filter((j) => j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled')
        .map(({ process: _p, cancelled: _c, ...rest }) => rest),
    };
    const tmpFile = `${STATE_FILE}.tmp`;
    await fsp.writeFile(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
    await fsp.rename(tmpFile, STATE_FILE);
  } catch {
    // Non-fatal state snapshot issue
  }
}

function loadPersistedState(): void {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const cutoff = Date.now() - RETENTION_MS;

    if (Array.isArray(parsed.videos)) {
      for (const v of parsed.videos) {
        if (v && UUID_RE.test(v.videoId) && v.createdAtMs >= cutoff && fs.existsSync(v.filePath)) {
          const hasProxy = Boolean(v.proxyPath && fs.existsSync(v.proxyPath));
          videos.set(v.videoId, {
            ...v,
            proxyReady: hasProxy,
            proxyStatus: hasProxy ? 'ready' : v.needsProxy ? 'failed' : 'none',
            previewUrl: hasProxy ? `/api/upload/${v.videoId}/proxy` : `/api/upload/${v.videoId}/stream`,
          });
        }
      }
    }
    if (Array.isArray(parsed.images)) {
      for (const img of parsed.images) {
        if (img && UUID_RE.test(img.imageId) && img.createdAtMs >= cutoff && fs.existsSync(img.filePath)) {
          images.set(img.imageId, img);
        }
      }
    }
    if (Array.isArray(parsed.logos)) {
      for (const l of parsed.logos) {
        if (l && UUID_RE.test(l.logoId) && l.createdAtMs >= cutoff && fs.existsSync(l.filePath)) {
          logos.set(l.logoId, l);
        }
      }
    }
    if (Array.isArray(parsed.jobs)) {
      for (const j of parsed.jobs) {
        const createdMs = Date.parse(j.createdAt);
        if (
          j &&
          UUID_RE.test(j.jobId) &&
          Number.isFinite(createdMs) &&
          createdMs >= cutoff &&
          (j.status !== 'completed' || fs.existsSync(j.outputPath))
        ) {
          jobs.set(j.jobId, { ...j, process: null, cancelled: false });
        }
      }
    }
  } catch {
    // Ignore malformed state snapshot
  }
}

loadPersistedState();

function resolveConfined(baseDir: string, fileName: string): string | null {
  const resolved = path.resolve(baseDir, fileName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function clampString(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function toPublicVideo(record: StoredVideo): VideoMetadata {
  const { filePath: _fp, proxyPath: _pp, createdAtMs: _ts, ...publicMeta } = record;
  return publicMeta;
}

function validateConfig(raw: unknown): BroadcastConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const logoIdRaw = typeof src.logoId === 'string' ? src.logoId.trim() : null;
  const logoId = logoIdRaw && UUID_RE.test(logoIdRaw) && logos.has(logoIdRaw) ? logoIdRaw : null;

  const frameDesign = FRAME_DESIGNS.has(src.frameDesign as FrameDesignId)
    ? (src.frameDesign as FrameDesignId)
    : DEFAULT_BROADCAST_CONFIG.frameDesign;
  const aspectRatio = ASPECT_RATIOS.has(src.aspectRatio as AspectRatioId)
    ? (src.aspectRatio as AspectRatioId)
    : DEFAULT_BROADCAST_CONFIG.aspectRatio;
  const brandingPosition = BRANDING_POSITIONS.has(src.brandingPosition as BrandingPosition)
    ? (src.brandingPosition as BrandingPosition)
    : DEFAULT_BROADCAST_CONFIG.brandingPosition;
  const textSize = TEXT_SIZES.has(src.textSize as TextSizeId)
    ? (src.textSize as TextSizeId)
    : DEFAULT_BROADCAST_CONFIG.textSize;
  const lowerThirdPosition = LOWER_POSITIONS.has(src.lowerThirdPosition as LowerThirdPosition)
    ? (src.lowerThirdPosition as LowerThirdPosition)
    : DEFAULT_BROADCAST_CONFIG.lowerThirdPosition;
  const videoFit = FIT_MODES.has(src.videoFit as VideoFitMode)
    ? (src.videoFit as VideoFitMode)
    : DEFAULT_BROADCAST_CONFIG.videoFit;
  const tickerSpeed = TICKER_SPEEDS.has(src.tickerSpeed as TickerSpeedId)
    ? (src.tickerSpeed as TickerSpeedId)
    : DEFAULT_BROADCAST_CONFIG.tickerSpeed;
  const quality = OUTPUT_QUALITIES.has(src.quality as OutputQualityId)
    ? (src.quality as OutputQualityId)
    : DEFAULT_BROADCAST_CONFIG.quality;
  const targetFps = TARGET_FPS_SET.has(src.targetFps as TargetFpsId)
    ? (src.targetFps as TargetFpsId)
    : DEFAULT_BROADCAST_CONFIG.targetFps;
  const audioMode = AUDIO_MODES.has(src.audioMode as AudioModeId)
    ? (src.audioMode as AudioModeId)
    : DEFAULT_BROADCAST_CONFIG.audioMode;

  const broadcastMode = BROADCAST_MODES_SET.has(src.broadcastMode as BroadcastMode)
    ? (src.broadcastMode as BroadcastMode)
    : DEFAULT_BROADCAST_CONFIG.broadcastMode;
  const stationName = clampString(src.stationName, DEFAULT_BROADCAST_CONFIG.stationName, 60) || 'FUL Insight TV';
  const bottomBrandingText = clampString(src.bottomBrandingText, stationName, 60);
  const breakingNewsTitle = clampString(src.breakingNewsTitle, DEFAULT_BROADCAST_CONFIG.breakingNewsTitle, 40) || 'BREAKING NEWS';
  const tickerLabel = clampString(src.tickerLabel, DEFAULT_BROADCAST_CONFIG.tickerLabel, 28) || 'INSIGHT DESK';

  const whatsappNumber = clampString(src.whatsappNumber, DEFAULT_BROADCAST_CONFIG.whatsappNumber, 32);
  const showWhatsapp =
    typeof src.showWhatsapp === 'boolean' ? src.showWhatsapp : DEFAULT_BROADCAST_CONFIG.showWhatsapp;
  const contactScale = clampNumber(src.contactScale, DEFAULT_BROADCAST_CONFIG.contactScale, 0.8, 1.8);

  let socialLinks: SocialLinkItem[];
  if (Array.isArray(src.socialLinks)) {
    const cleaned: SocialLinkItem[] = [];
    for (let i = 0; i < Math.min(8, src.socialLinks.length); i++) {
      const rawItem = src.socialLinks[i] as Record<string, unknown> | null;
      if (!rawItem || typeof rawItem !== 'object') continue;
      const platform = SOCIAL_PLATFORMS.has(rawItem.platform as SocialPlatformId)
        ? (rawItem.platform as SocialPlatformId)
        : null;
      if (!platform) continue;
      const rawId = typeof rawItem.id === 'string' ? rawItem.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : '';
      cleaned.push({
        id: rawId || `${platform}-${i + 1}`,
        platform,
        handle: clampString(rawItem.handle, '', 60),
        enabled: Boolean(rawItem.enabled),
      });
    }
    socialLinks = cleaned;
  } else {
    socialLinks = DEFAULT_BROADCAST_CONFIG.socialLinks.map((item) =>
      item.platform === 'whatsapp'
        ? { ...item, handle: whatsappNumber, enabled: showWhatsapp }
        : { ...item }
    );
  }

  return {
    broadcastMode,
    stationName,
    logoId,
    logoScale: clampNumber(src.logoScale, DEFAULT_BROADCAST_CONFIG.logoScale, 0.6, 1.5),
    logoOpacity: clampNumber(src.logoOpacity, DEFAULT_BROADCAST_CONFIG.logoOpacity, 0.25, 1.0),
    whatsappNumber,
    showWhatsapp,
    contactScale,
    socialLinks,
    showBottomBranding:
      typeof src.showBottomBranding === 'boolean'
        ? src.showBottomBranding
        : DEFAULT_BROADCAST_CONFIG.showBottomBranding,
    bottomBrandingText,
    showLowerThird:
      typeof src.showLowerThird === 'boolean'
        ? src.showLowerThird
        : DEFAULT_BROADCAST_CONFIG.showLowerThird,
    headlineText: clampString(src.headlineText, DEFAULT_BROADCAST_CONFIG.headlineText, 160),
    subHeadlineText: clampString(src.subHeadlineText, '', 180),
    seriesTitle: clampString(src.seriesTitle, '', 80),
    seasonNumber: clampString(src.seasonNumber, '', 24),
    episodeNumber: clampString(src.episodeNumber, '', 24),
    episodeTitle: clampString(src.episodeTitle, '', 120),
    breakingNewsEnabled:
      typeof src.breakingNewsEnabled === 'boolean'
        ? src.breakingNewsEnabled
        : DEFAULT_BROADCAST_CONFIG.breakingNewsEnabled,
    breakingNewsTitle,
    tickerEnabled: typeof src.tickerEnabled === 'boolean' ? src.tickerEnabled : DEFAULT_BROADCAST_CONFIG.tickerEnabled,
    tickerLabel,
    tickerText: clampString(src.tickerText, DEFAULT_BROADCAST_CONFIG.tickerText, 800),
    tickerSpeed,
    primaryColor: safeHex(src.primaryColor as string, DEFAULT_BROADCAST_CONFIG.primaryColor),
    secondaryColor: safeHex(src.secondaryColor as string, DEFAULT_BROADCAST_CONFIG.secondaryColor),
    accentColor: safeHex(src.accentColor as string, DEFAULT_BROADCAST_CONFIG.accentColor),
    breakingAccentColor: safeHex(src.breakingAccentColor as string, DEFAULT_BROADCAST_CONFIG.breakingAccentColor),
    frameBgColor: safeHex(src.frameBgColor as string, DEFAULT_BROADCAST_CONFIG.frameBgColor),
    textColor: safeHex(src.textColor as string, DEFAULT_BROADCAST_CONFIG.textColor),
    frameDesign,
    aspectRatio,
    brandingPosition,
    textSize,
    lowerThirdPosition,
    videoFit,
    quality,
    targetFps,
    audioMode,
  };
}

function getContentTypeForExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.webm': return 'video/webm';
    case '.mov': return 'video/quicktime';
    case '.ogv': return 'video/ogg';
    case '.mkv': return 'video/x-matroska';
    case '.avi': return 'video/x-msvideo';
    case '.wmv': return 'video/x-ms-wmv';
    case '.flv': return 'video/x-flv';
    case '.3gp': return 'video/3gpp';
    case '.3g2': return 'video/3gpp2';
    case '.ts':
    case '.mts':
    case '.m2ts': return 'video/mp2t';
    case '.mpg':
    case '.mpeg': return 'video/mpeg';
    default: return 'video/mp4';
  }
}

function streamVideoWithRanges(req: Request, res: Response, filePath: string, contentType: string): void {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.status(404).json({ error: 'Video file not found or expired.' });
    return;
  }

  const fileSize = stat.size;
  const range = req.headers.range;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(fileSize - 1, Number(match[2])) : fileSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    res.setHeader('Content-Type', contentType);
    const stream = fs.createReadStream(filePath, { start, end, highWaterMark: 256 * 1024 });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }

  res.setHeader('Content-Length', fileSize);
  res.setHeader('Content-Type', contentType);
  const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

// Configure streaming disk upload for ANY video file format
const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_VIDEO_EXTS.has(ext) ? ext : '.mp4';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isVideoMime = (file.mimetype || '').startsWith('video/');
    const isOctet = file.mimetype === 'application/octet-stream';
    if (isVideoMime || ALLOWED_VIDEO_EXTS.has(ext) || isOctet) {
      // Final authority is real ffprobe inspection after upload
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please select a video file (MP4, MOV, WebM, MKV, AVI, 3GP, FLV, WMV, TS, MPG).'));
    }
  },
});

// Configure memory upload for source broadcast images (re-encoded safely via sharp)
const uploadSourceImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isImageMime = (file.mimetype || '').startsWith('image/') && file.mimetype !== 'image/svg+xml';
    if (isImageMime || ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Please select a PNG, JPG, WebP, GIF, AVIF, or TIFF image.'));
    }
  },
});

// Configure memory upload for logo images so sharp re-encodes safely to PNG
const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LOGO_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isImageMime = (file.mimetype || '').startsWith('image/') && file.mimetype !== 'image/svg+xml';
    if (isImageMime || ALLOWED_IMAGE_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported logo format. Please upload a PNG, JPG, WebP, or GIF image.'));
    }
  },
});

// Periodic cleanup of expired temporary media files
async function runCleanup(): Promise<void> {
  const cutoff = Date.now() - RETENTION_MS;
  let changed = false;

  for (const [id, v] of videos) {
    if (v.createdAtMs < cutoff) {
      videos.delete(id);
      changed = true;
      await fsp.rm(v.filePath, { force: true }).catch(() => {});
      if (v.proxyPath) await fsp.rm(v.proxyPath, { force: true }).catch(() => {});
    }
  }
  for (const [id, img] of images) {
    if (img.createdAtMs < cutoff) {
      images.delete(id);
      changed = true;
      await fsp.rm(img.filePath, { force: true }).catch(() => {});
    }
  }
  for (const [id, l] of logos) {
    if (l.createdAtMs < cutoff) {
      logos.delete(id);
      changed = true;
      await fsp.rm(l.filePath, { force: true }).catch(() => {});
    }
  }
  for (const [id, j] of jobs) {
    const createdMs = Date.parse(j.createdAt);
    const isTerminal = j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled';
    if (isTerminal && createdMs < cutoff) {
      jobs.delete(id);
      changed = true;
      await fsp.rm(j.jobDir, { recursive: true, force: true }).catch(() => {});
      await fsp.rm(j.outputPath, { force: true }).catch(() => {});
    }
  }
  if (changed) schedulePersistState();
}

setInterval(() => {
  void runCleanup();
}, 15 * 60 * 1000).unref();

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const ff = await checkFfmpegAvailable();
    res.json({
      status: ff.available ? 'ok' : 'degraded',
      ffmpegAvailable: ff.available,
      maxVideoBytes: MAX_VIDEO_BYTES,
      maxVideoMinutes: MAX_VIDEO_MINUTES,
      maxLogoBytes: MAX_LOGO_BYTES,
    });
  });

  // Serve crisp offline full-color emoji PNGs (Google Noto Color Emoji + Twemoji flags)
  // so live browser preview and exported videos/images always match with real color emojis.
  app.get('/api/emoji/:code.png', async (req, res) => {
    const rawCode = String(req.params.code || '').toLowerCase();
    if (!/^[0-9a-f]{2,6}(-[0-9a-f]{2,6})*$/.test(rawCode)) {
      res.status(400).end();
      return;
    }
    const buf = await resolveEmojiPngBufferByHex(rawCode);
    if (!buf) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  });

  // Upload ANY real video and inspect true metadata via ffprobe (incl. rotation, SAR, HDR, interlaced, unknown duration)
  app.post('/api/upload', uploadVideo.single('video'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a video file to upload.' });
      return;
    }

    const confinedPath = resolveConfined(UPLOADS_DIR, file.filename);
    if (!confinedPath) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    try {
      const info = await probeVideo(confinedPath);
      if (!info.durationEstimated && info.durationSec > MAX_VIDEO_MINUTES * 60) {
        await fsp.rm(confinedPath, { force: true }).catch(() => {});
        res.status(400).json({ error: `Please upload a video shorter than ${MAX_VIDEO_MINUTES} minutes.` });
        return;
      }

      const videoId = crypto.randomUUID();
      const ext = path.extname(file.originalname || file.filename).toLowerCase();
      const safeName = path.basename(file.originalname || 'uploaded-video.mp4').slice(0, 140);
      const shouldProxy = needsBrowserProxy(ext, info);
      const proxyPath = shouldProxy ? resolveConfined(PROXIES_DIR, `${videoId}.mp4`) : null;

      const record: StoredVideo = {
        videoId,
        originalName: safeName,
        durationSec: info.durationSec,
        durationEstimated: info.durationEstimated,
        width: info.width,
        height: info.height,
        rawWidth: info.rawWidth,
        rawHeight: info.rawHeight,
        rotation: info.rotation,
        sar: info.sar,
        fps: info.fps,
        hasAudio: info.hasAudio,
        videoCodec: info.videoCodec,
        audioCodec: info.audioCodec,
        pixFmt: info.pixFmt,
        colorTransfer: info.colorTransfer,
        isHdr: info.isHdr,
        isInterlaced: info.isInterlaced,
        sizeBytes: file.size,
        previewUrl: `/api/upload/${videoId}/stream`,
        proxyReady: false,
        needsProxy: shouldProxy && Boolean(proxyPath),
        proxyStatus: shouldProxy && proxyPath ? 'generating' : 'none',
        filePath: confinedPath,
        proxyPath,
        createdAtMs: Date.now(),
      };
      videos.set(videoId, record);
      schedulePersistState();

      // Build fast browser-playable preview proxy asynchronously for non-native formats
      if (shouldProxy && proxyPath) {
        void generatePreviewProxy(confinedPath, proxyPath, info.hasAudio).then((ok) => {
          const current = videos.get(videoId);
          if (!current) {
            void fsp.rm(proxyPath, { force: true }).catch(() => {});
            return;
          }
          if (ok) {
            current.proxyReady = true;
            current.proxyStatus = 'ready';
            current.previewUrl = `/api/upload/${videoId}/proxy`;
          } else {
            current.proxyStatus = 'failed';
          }
          schedulePersistState();
        });
      }

      res.status(201).json(toPublicVideo(record));
    } catch (err) {
      await fsp.rm(confinedPath, { force: true }).catch(() => {});
      const message = err instanceof Error ? err.message : 'Unable to inspect the uploaded video file.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/upload/:videoId', (req, res) => {
    const { videoId } = req.params;
    if (!UUID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }
    const record = videos.get(videoId);
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'Uploaded video not found or expired.' });
      return;
    }
    res.json(toPublicVideo(record));
  });

  app.get('/api/upload/:videoId/stream', (req, res) => {
    const { videoId } = req.params;
    if (!UUID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }
    const record = videos.get(videoId);
    if (!record) {
      res.status(404).json({ error: 'Uploaded video not found or expired.' });
      return;
    }
    streamVideoWithRanges(req, res, record.filePath, getContentTypeForExt(record.filePath));
  });

  app.get('/api/upload/:videoId/proxy', (req, res) => {
    const { videoId } = req.params;
    if (!UUID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }
    const record = videos.get(videoId);
    if (!record || !record.proxyPath || !record.proxyReady) {
      res.status(404).json({ error: 'Preview proxy is not ready yet.' });
      return;
    }
    streamVideoWithRanges(req, res, record.proxyPath, 'video/mp4');
  });

  app.delete('/api/upload/:videoId', async (req, res) => {
    const { videoId } = req.params;
    if (!UUID_RE.test(videoId)) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }
    const record = videos.get(videoId);
    if (record) {
      videos.delete(videoId);
      schedulePersistState();
      await fsp.rm(record.filePath, { force: true }).catch(() => {});
      if (record.proxyPath) await fsp.rm(record.proxyPath, { force: true }).catch(() => {});
    }
    res.json({ deleted: true });
  });

  // Upload ANY real image (PNG, JPG, WebP, GIF, AVIF, TIFF) and auto-orient safely via sharp
  app.post('/api/upload-image', uploadSourceImage.single('image'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select an image file to upload.' });
      return;
    }

    const imageId = crypto.randomUUID();
    const outPath = resolveConfined(IMAGES_DIR, `${imageId}.png`);
    if (!outPath) {
      res.status(400).json({ error: 'Invalid image path.' });
      return;
    }

    try {
      const metaIn = await sharp(file.buffer).metadata();
      if (!metaIn.width || !metaIn.height) {
        res.status(400).json({ error: 'Invalid image dimensions.' });
        return;
      }
      // Auto-orient phone photos & cap absurdly huge dimensions at 4096px for fast crisp output
      const info = await sharp(file.buffer)
        .rotate()
        .resize(4096, 4096, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 2 })
        .toFile(outPath);

      const safeName = path.basename(file.originalname || 'uploaded-image.png').slice(0, 140);
      const record: StoredImage = {
        imageId,
        originalName: safeName,
        width: info.width,
        height: info.height,
        sizeBytes: file.size,
        format: (metaIn.format || 'png').toUpperCase(),
        previewUrl: `/api/upload-image/${imageId}/file`,
        filePath: outPath,
        mimeType: 'image/png',
        createdAtMs: Date.now(),
      };
      images.set(imageId, record);
      schedulePersistState();
      const { filePath: _fp, mimeType: _mt, createdAtMs: _ts, ...publicMeta } = record;
      res.status(201).json(publicMeta);
    } catch {
      await fsp.rm(outPath, { force: true }).catch(() => {});
      res.status(400).json({ error: 'Invalid image file. Please upload a valid PNG, JPG, WebP, GIF, AVIF, or TIFF image.' });
    }
  });

  app.get('/api/upload-image/:imageId/file', (req, res) => {
    const { imageId } = req.params;
    if (!UUID_RE.test(imageId)) {
      res.status(400).json({ error: 'Invalid image ID.' });
      return;
    }
    const record = images.get(imageId);
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'Uploaded image not found or expired.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType || 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const stream = fs.createReadStream(record.filePath, { highWaterMark: 256 * 1024 });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });

  app.delete('/api/upload-image/:imageId', async (req, res) => {
    const { imageId } = req.params;
    if (!UUID_RE.test(imageId)) {
      res.status(400).json({ error: 'Invalid image ID.' });
      return;
    }
    const record = images.get(imageId);
    if (record) {
      images.delete(imageId);
      schedulePersistState();
      await fsp.rm(record.filePath, { force: true }).catch(() => {});
    }
    res.json({ deleted: true });
  });

  // Upload and safely re-encode custom TV station logo to PNG (auto-rotated for phone photos)
  app.post('/api/logo', uploadLogo.single('logo'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a PNG, JPG, WebP, or GIF logo image.' });
      return;
    }

    const logoId = crypto.randomUUID();
    const outPath = resolveConfined(LOGOS_DIR, `${logoId}.png`);
    if (!outPath) {
      res.status(400).json({ error: 'Invalid logo path.' });
      return;
    }

    try {
      const info = await sharp(file.buffer)
        .rotate()
        .resize(1400, 600, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 6 })
        .toFile(outPath);

      const aspect = info.width && info.height ? info.width / info.height : 1;
      logos.set(logoId, { logoId, filePath: outPath, createdAtMs: Date.now() });
      schedulePersistState();
      res.status(201).json({
        logoId,
        url: `/api/logo/${logoId}`,
        width: info.width,
        height: info.height,
        aspect,
      });
    } catch {
      res.status(400).json({ error: 'Invalid image file. Please upload a valid PNG, JPG, WebP, or GIF logo.' });
    }
  });

  app.get('/api/logo/:logoId', (req, res) => {
    const { logoId } = req.params;
    if (!UUID_RE.test(logoId)) {
      res.status(400).json({ error: 'Invalid logo ID.' });
      return;
    }
    const record = logos.get(logoId);
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'Logo not found.' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const stream = fs.createReadStream(record.filePath);
    stream.on('error', () => res.status(500).end());
    stream.pipe(res);
  });

  app.delete('/api/logo/:logoId', async (req, res) => {
    const { logoId } = req.params;
    if (!UUID_RE.test(logoId)) {
      res.status(400).json({ error: 'Invalid logo ID.' });
      return;
    }
    const record = logos.get(logoId);
    if (record) {
      logos.delete(logoId);
      schedulePersistState();
      await fsp.rm(record.filePath, { force: true }).catch(() => {});
    }
    res.json({ deleted: true });
  });

  // List recent exports (completed jobs sorted newest first)
  app.get('/api/jobs', (_req, res) => {
    const recent = Array.from(jobs.values())
      .filter((j) => j.status === 'completed' && fs.existsSync(j.outputPath))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 12)
      .map(serializeJob);
    res.json({ jobs: recent });
  });

  // Start a real FFmpeg broadcast compositing job
  app.post('/api/generate', (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const videoId = typeof body.videoId === 'string' ? body.videoId.trim() : '';

    if (!UUID_RE.test(videoId)) {
      res.status(400).json({ error: 'Please upload a video before generating.' });
      return;
    }
    const videoRecord = videos.get(videoId);
    if (!videoRecord || !fs.existsSync(videoRecord.filePath)) {
      res.status(404).json({ error: 'Uploaded video was not found or has expired. Please upload it again.' });
      return;
    }

    const activeCount = Array.from(jobs.values()).filter(
      (j) => j.status === 'queued' || j.status === 'rendering_graphics' || j.status === 'encoding'
    ).length;
    if (activeCount >= MAX_CONCURRENT_JOBS) {
      res.status(429).json({ error: 'Another video is currently rendering. Please wait a moment and try again.' });
      return;
    }

    const config = validateConfig(body.config);
    const dims = getOutputDimensions(config.aspectRatio, config.quality);
    const outputFps = resolveOutputFps(videoRecord.fps, config.targetFps);
    const logoPath = config.logoId ? logos.get(config.logoId)?.filePath ?? null : null;

    const jobId = crypto.randomUUID();
    const jobDir = resolveConfined(JOBS_DIR, jobId);
    const outputPath = resolveConfined(OUTPUTS_DIR, `${jobId}.mp4`);
    if (!jobDir || !outputPath) {
      res.status(500).json({ error: 'Could not initialize job workspace.' });
      return;
    }

    const job: ActiveJobRecord = {
      jobId,
      status: 'queued',
      progress: 0,
      stageLabel: 'Queued for video processing…',
      warningMessage: null,
      currentTimeSec: 0,
      durationSec: videoRecord.durationSec,
      speed: null,
      etaSec: null,
      errorMessage: null,
      outputSizeBytes: null,
      outputFileName: null,
      streamUrl: null,
      downloadUrl: null,
      width: dims.w,
      height: dims.h,
      quality: config.quality,
      fps: outputFps,
      createdAt: new Date().toISOString(),
      completedAt: null,
      videoPath: videoRecord.filePath,
      jobDir,
      outputPath,
      process: null,
      cancelled: false,
    };

    jobs.set(jobId, job);

    // Kick off FFmpeg processing asynchronously in the background
    void runFfmpegJob(job, videoRecord, config, logoPath, () => schedulePersistState());

    res.status(202).json(serializeJob(job));
  });

  // Generate a high-resolution framed broadcast image (PNG or JPG) instantaneously via sharp
  app.post('/api/generate-image', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const imageId = typeof body.imageId === 'string' ? body.imageId.trim() : '';
    const format: ImageOutputFormat = body.format === 'jpg' ? 'jpg' : 'png';

    if (!UUID_RE.test(imageId)) {
      res.status(400).json({ error: 'Please upload an image before generating.' });
      return;
    }
    const imageRecord = images.get(imageId);
    if (!imageRecord || !fs.existsSync(imageRecord.filePath)) {
      res.status(404).json({ error: 'Uploaded image was not found or has expired. Please upload it again.' });
      return;
    }

    const config = validateConfig(body.config);
    const logoPath = config.logoId ? logos.get(config.logoId)?.filePath ?? null : null;
    const jobId = crypto.randomUUID();
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const outputPath = resolveConfined(OUTPUTS_DIR, `${jobId}.${ext}`);
    const jobDir = resolveConfined(JOBS_DIR, jobId);
    if (!outputPath || !jobDir) {
      res.status(500).json({ error: 'Could not initialize image export workspace.' });
      return;
    }

    try {
      const rendered = await renderFramedImage(imageRecord.filePath, config, outputPath, format, logoPath);
      const stamp = crypto.createHash('sha256').update(jobId).digest('hex').slice(0, 6);
      const cleanStation = sanitizeFileName(config.stationName || 'FUL-Insight-TV');
      const qualityTag = config.quality === 'hd-720' ? '720p' : '1080p';
      const outputFileName = `${cleanStation}-${config.aspectRatio.replace(':', 'x')}-${qualityTag}-${stamp}.${ext}`;
      const nowIso = new Date().toISOString();

      const job: ActiveJobRecord = {
        jobId,
        mediaType: 'image',
        outputFormat: format,
        status: 'completed',
        progress: 100,
        stageLabel: `Broadcast ${format.toUpperCase()} image ready to preview and download`,
        warningMessage: null,
        currentTimeSec: 0,
        durationSec: 0,
        speed: null,
        etaSec: 0,
        errorMessage: null,
        outputSizeBytes: rendered.sizeBytes,
        outputFileName,
        streamUrl: `/api/jobs/${jobId}/image`,
        downloadUrl: `/api/jobs/${jobId}/download`,
        width: rendered.width,
        height: rendered.height,
        quality: config.quality,
        fps: 0,
        createdAt: nowIso,
        completedAt: nowIso,
        videoPath: imageRecord.filePath,
        jobDir,
        outputPath,
        process: null,
        cancelled: false,
      };
      jobs.set(jobId, job);
      schedulePersistState();
      res.status(201).json(serializeJob(job));
    } catch (err) {
      await fsp.rm(outputPath, { force: true }).catch(() => {});
      const message = err instanceof Error ? err.message : 'Could not render the framed broadcast image.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'Render job not found or expired.' });
      return;
    }
    res.json(serializeJob(job));
  });

  app.post('/api/jobs/:jobId/cancel', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'Render job not found.' });
      return;
    }
    if (job.status === 'queued' || job.status === 'rendering_graphics' || job.status === 'encoding') {
      job.cancelled = true;
      if (job.process && !job.process.killed) {
        job.process.kill('SIGTERM');
      }
      job.status = 'cancelled';
      job.stageLabel = 'Generation cancelled';
      schedulePersistState();
    }
    res.json(serializeJob(job));
  });

  app.delete('/api/jobs/:jobId', async (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (job) {
      if (job.process && !job.process.killed) {
        job.cancelled = true;
        job.process.kill('SIGTERM');
      }
      jobs.delete(jobId);
      schedulePersistState();
      await fsp.rm(job.jobDir, { recursive: true, force: true }).catch(() => {});
      await fsp.rm(job.outputPath, { force: true }).catch(() => {});
    }
    res.json({ deleted: true });
  });

  app.get('/api/jobs/:jobId/stream', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (!job || job.status !== 'completed') {
      res.status(404).json({ error: 'Rendered video is not available yet.' });
      return;
    }
    streamVideoWithRanges(req, res, job.outputPath, 'video/mp4');
  });

  app.get('/api/jobs/:jobId/image', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (!job || job.status !== 'completed' || job.mediaType !== 'image' || !fs.existsSync(job.outputPath)) {
      res.status(404).json({ error: 'Rendered image is not available yet.' });
      return;
    }
    const mime = job.outputFormat === 'jpg' ? 'image/jpeg' : 'image/png';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    const stream = fs.createReadStream(job.outputPath, { highWaterMark: 1024 * 1024 });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });

  app.get('/api/jobs/:jobId/download', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_RE.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const job = jobs.get(jobId);
    if (!job || job.status !== 'completed' || !fs.existsSync(job.outputPath)) {
      res.status(404).json({ error: 'Rendered file is not available for download.' });
      return;
    }
    const isImage = job.mediaType === 'image';
    const contentType = isImage
      ? job.outputFormat === 'jpg'
        ? 'image/jpeg'
        : 'image/png'
      : 'video/mp4';
    const fileName = job.outputFileName || (isImage ? 'FUL-Insight-TV.png' : 'FUL-Insight-TV.mp4');
    const stat = fs.statSync(job.outputPath);
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${fileName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );
    res.setHeader('Content-Length', stat.size);
    const stream = fs.createReadStream(job.outputPath, { highWaterMark: 1024 * 1024 });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });

  // Clean error handler for multer & JSON parse errors
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) {
      next(err);
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error:
            req.path === '/api/logo'
              ? 'Logo must be 10 MB or smaller.'
              : req.path === '/api/upload-image'
                ? 'Image must be 25 MB or smaller.'
                : `Video file must be ${MAX_VIDEO_MB} MB or smaller.`,
        });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof Error) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FUL Insight TV Frame Video Engine listening on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
