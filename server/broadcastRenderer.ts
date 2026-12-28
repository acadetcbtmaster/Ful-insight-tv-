import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  BroadcastConfig,
  BroadcastLayout,
  DEFAULT_LOGO_ASPECT,
  buildOverlaySvg,
  buildTickerStripSvg,
  computeBroadcastLayout,
} from '../src/shared/broadcast.ts';
import { prepareBroadcastEmojiRenderOptions } from './emojiAssets.ts';

export interface RenderedOverlays {
  layout: BroadcastLayout;
  framePngPath: string;
  tickerPngPath: string | null;
  tickerStripWidth: number;
  logoPngPath: string | null;
}

const OFFICIAL_LOGO_PATH = path.resolve(process.cwd(), 'public', 'assets', 'ful-insight-tv-logo.png');

let cachedOfficialLogo: { buf: Buffer; aspect: number; dataUri: string; mtimeMs: number } | null = null;

export async function loadNormalizedLogo(uploadedLogoPath: string | null): Promise<{
  buf: Buffer;
  aspect: number;
  dataUri: string;
} | null> {
  const sourceLogoPath = uploadedLogoPath || OFFICIAL_LOGO_PATH;
  const isOfficial = !uploadedLogoPath;

  try {
    if (isOfficial) {
      const stat = await fs.stat(OFFICIAL_LOGO_PATH);
      if (cachedOfficialLogo && cachedOfficialLogo.mtimeMs === stat.mtimeMs) {
        return {
          buf: cachedOfficialLogo.buf,
          aspect: cachedOfficialLogo.aspect,
          dataUri: cachedOfficialLogo.dataUri,
        };
      }
      const logoBuf = await sharp(OFFICIAL_LOGO_PATH)
        .rotate()
        .resize(1400, 600, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 1, adaptiveFiltering: false })
        .toBuffer();
      const meta = await sharp(logoBuf).metadata();
      const aspect =
        meta.width && meta.height && meta.height > 0 ? meta.width / meta.height : DEFAULT_LOGO_ASPECT;
      const dataUri = `data:image/png;base64,${logoBuf.toString('base64')}`;
      cachedOfficialLogo = { buf: logoBuf, aspect, dataUri, mtimeMs: stat.mtimeMs };
      return { buf: logoBuf, aspect, dataUri };
    }

    const logoBuf = await sharp(sourceLogoPath)
      .rotate()
      .resize(1400, 600, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 1, adaptiveFiltering: false })
      .toBuffer();
    const meta = await sharp(logoBuf).metadata();
    const aspect = meta.width && meta.height && meta.height > 0 ? meta.width / meta.height : 1.0;
    const dataUri = `data:image/png;base64,${logoBuf.toString('base64')}`;
    return { buf: logoBuf, aspect, dataUri };
  } catch {
    return null;
  }
}

/**
 * Renders the broadcast frame SVG (with cached high-res official transparent logo
 * or uploaded custom logo, plus full-color emojis) and optional scrolling ticker strip
 * SVG into crisp uncompressed PNGs for ultra-fast FFmpeg compositing.
 */
export async function renderBroadcastOverlays(
  config: BroadcastConfig,
  jobDir: string,
  uploadedLogoPath: string | null
): Promise<RenderedOverlays> {
  const logoInfo = await loadNormalizedLogo(uploadedLogoPath);
  const logoDataUri = logoInfo?.dataUri ?? null;
  const logoAspect = logoInfo?.aspect ?? (uploadedLogoPath ? 1.0 : DEFAULT_LOGO_ASPECT);
  let normalizedLogoPath: string | null = null;

  if (logoInfo) {
    normalizedLogoPath = path.join(jobDir, 'logo.png');
    await fs.writeFile(normalizedLogoPath, logoInfo.buf);
  }

  const layout = computeBroadcastLayout(config, { logoAspect });
  const emojiOpts = await prepareBroadcastEmojiRenderOptions(config);

  const frameSvg = buildOverlaySvg(config, layout, {
    logoDataUri,
    logoAspect,
    omitTickerMotionText: true,
    resolveEmojiUri: emojiOpts.resolveEmojiUri,
    measureTextWidth: emojiOpts.measureTextWidth,
  });

  const framePngPath = path.join(jobDir, 'frame-overlay.png');
  const tasks: Array<Promise<unknown>> = [
    // density: 72 renders 1:1 exact SVG pixel units (cuts rasterization CPU nearly in half vs 96)
    // compressionLevel: 0 skips slow zlib since this temp file is read once by local FFmpeg & deleted
    sharp(Buffer.from(frameSvg), { density: 72 })
      .resize(layout.canvasW, layout.canvasH, { fit: 'fill' })
      .png({ compressionLevel: 0, adaptiveFiltering: false })
      .toFile(framePngPath),
  ];

  let tickerPngPath: string | null = null;
  let tickerStripWidth = 0;

  if (layout.tickerTrack && config.tickerEnabled && config.tickerText.trim().length > 0) {
    const tickerData = buildTickerStripSvg(config, layout, {
      resolveEmojiUri: emojiOpts.resolveEmojiUri,
      measureTextWidth: emojiOpts.measureTextWidth,
    });
    tickerPngPath = path.join(jobDir, 'ticker-strip.png');
    tasks.push(
      sharp(Buffer.from(tickerData.svg), {
        density: 72,
        limitInputPixels: false,
      })
        .resize(tickerData.width, layout.tickerTrack.h, { fit: 'fill' })
        .png({ compressionLevel: 0, adaptiveFiltering: false })
        .toFile(tickerPngPath)
        .then((info) => {
          tickerStripWidth = info.width || tickerData.width;
        })
    );
  }

  await Promise.all(tasks);

  return {
    layout,
    framePngPath,
    tickerPngPath,
    tickerStripWidth,
    logoPngPath: normalizedLogoPath,
  };
}
