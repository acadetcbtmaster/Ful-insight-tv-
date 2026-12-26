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

/**
 * Renders the broadcast frame SVG (with high-res official transparent FUL Insight TV logo
 * or uploaded custom logo) and optional scrolling ticker strip SVG into crisp transparent
 * PNGs for FFmpeg compositing.
 */
export async function renderBroadcastOverlays(
  config: BroadcastConfig,
  jobDir: string,
  uploadedLogoPath: string | null
): Promise<RenderedOverlays> {
  const sourceLogoPath = uploadedLogoPath || OFFICIAL_LOGO_PATH;
  let logoDataUri: string | null = null;
  let logoAspect = uploadedLogoPath ? 1.0 : DEFAULT_LOGO_ASPECT;
  let normalizedLogoPath: string | null = null;

  try {
    const logoBuf = await sharp(sourceLogoPath)
      .rotate()
      .resize(1400, 600, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 6 })
      .toBuffer();
    const meta = await sharp(logoBuf).metadata();
    if (meta.width && meta.height && meta.height > 0) {
      logoAspect = meta.width / meta.height;
    }
    logoDataUri = `data:image/png;base64,${logoBuf.toString('base64')}`;
    normalizedLogoPath = path.join(jobDir, 'logo.png');
    await fs.writeFile(normalizedLogoPath, logoBuf);
  } catch {
    logoDataUri = null;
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
  await sharp(Buffer.from(frameSvg), { density: 96 })
    .resize(layout.canvasW, layout.canvasH, { fit: 'fill' })
    .png({ compressionLevel: 1 })
    .toFile(framePngPath);

  let tickerPngPath: string | null = null;
  let tickerStripWidth = 0;

  if (layout.tickerTrack && config.tickerEnabled && config.tickerText.trim().length > 0) {
    const tickerData = buildTickerStripSvg(config, layout, {
      resolveEmojiUri: emojiOpts.resolveEmojiUri,
      measureTextWidth: emojiOpts.measureTextWidth,
    });
    const singleBuf = await sharp(Buffer.from(tickerData.svg), {
      density: 96,
      limitInputPixels: false,
    })
      .resize(tickerData.width, layout.tickerTrack.h, { fit: 'fill' })
      .png({ compressionLevel: 1 })
      .toBuffer();

    const meta = await sharp(singleBuf).metadata();
    tickerStripWidth = meta.width || tickerData.width;
    tickerPngPath = path.join(jobDir, 'ticker-strip.png');
    await fs.writeFile(tickerPngPath, singleBuf);
  }

  return {
    layout,
    framePngPath,
    tickerPngPath,
    tickerStripWidth,
    logoPngPath: normalizedLogoPath,
  };
}
