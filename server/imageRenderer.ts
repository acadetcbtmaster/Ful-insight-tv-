import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import {
  BRAND_COLORS,
  DEFAULT_LOGO_ASPECT,
  buildOverlaySvg,
  buildTickerStripSvg,
  computeBroadcastLayout,
  safeHex,
  type BroadcastConfig,
  type ImageOutputFormat,
} from '../src/shared/broadcast.ts';
import { prepareBroadcastEmojiRenderOptions } from './emojiAssets.ts';

const OFFICIAL_LOGO_PATH = path.resolve(process.cwd(), 'public', 'assets', 'ful-insight-tv-logo.png');

export interface RenderedImageResult {
  width: number;
  height: number;
  sizeBytes: number;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number; alpha: number } {
  const clean = safeHex(hex, BRAND_COLORS.darkTealBase).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
    alpha: 1,
  };
}

/**
 * Renders any uploaded image inside the full FUL Insight TV broadcast frame
 * (official logo, broadcast mode plate, lower-third, episode card, multi-platform
 * social icons & scaled handles, optional static ticker bar) into a high-resolution
 * PNG or JPEG matching the live Broadcast Monitor pixel-for-pixel.
 */
export async function renderFramedImage(
  sourceImagePath: string,
  config: BroadcastConfig,
  outputPath: string,
  format: ImageOutputFormat,
  uploadedLogoPath: string | null
): Promise<RenderedImageResult> {
  // 1. Load official transparent FUL Insight TV logo or custom uploaded logo
  const sourceLogoPath = uploadedLogoPath || OFFICIAL_LOGO_PATH;
  let logoDataUri: string | null = null;
  let logoAspect = uploadedLogoPath ? 1.0 : DEFAULT_LOGO_ASPECT;

  try {
    const logoBuf = await sharp(sourceLogoPath)
      .rotate()
      .resize(1400, 600, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 1 })
      .toBuffer();
    const logoMeta = await sharp(logoBuf).metadata();
    if (logoMeta.width && logoMeta.height && logoMeta.height > 0) {
      logoAspect = logoMeta.width / logoMeta.height;
    }
    logoDataUri = `data:image/png;base64,${logoBuf.toString('base64')}`;
  } catch {
    logoDataUri = null;
  }

  // 2. Compute exact broadcast canvas layout matching live preview & MP4 export
  const layout = computeBroadcastLayout(config, { logoAspect });
  const { canvasW, canvasH, videoBox, videoCornerRadius, tickerTrack } = layout;
  const frameBgRgb = parseHexRgb(config.frameBgColor);

  // 3. Prepare source photo buffer inside videoBox according to videoFit mode
  const srcRotatedBuf = await sharp(sourceImagePath).rotate().toBuffer();
  let stageMediaBuf: Buffer;

  if (config.videoFit === 'fill-crop') {
    stageMediaBuf = await sharp(srcRotatedBuf)
      .resize(videoBox.w, videoBox.h, { fit: 'cover', position: 'centre' })
      .png({ compressionLevel: 1 })
      .toBuffer();
  } else if (config.videoFit === 'fit-blur') {
    const blurW = Math.max(120, Math.round(videoBox.w / 6));
    const blurH = Math.max(120, Math.round(videoBox.h / 6));
    const bgBlurred = await sharp(srcRotatedBuf)
      .resize(blurW, blurH, { fit: 'cover', position: 'centre' })
      .blur(8)
      .modulate({ brightness: 0.72, saturation: 0.88 })
      .resize(videoBox.w, videoBox.h, { fit: 'fill' })
      .png({ compressionLevel: 1 })
      .toBuffer();

    const fgFitted = await sharp(srcRotatedBuf)
      .resize(videoBox.w, videoBox.h, { fit: 'inside', withoutEnlargement: false })
      .toBuffer();

    stageMediaBuf = await sharp(bgBlurred)
      .composite([{ input: fgFitted, gravity: 'center' }])
      .png({ compressionLevel: 1 })
      .toBuffer();
  } else {
    // fit-solid: clean centered photo over solid frameBgColor matte
    const fgFitted = await sharp(srcRotatedBuf)
      .resize(videoBox.w, videoBox.h, { fit: 'inside', withoutEnlargement: false })
      .toBuffer();

    stageMediaBuf = await sharp({
      create: {
        width: videoBox.w,
        height: videoBox.h,
        channels: 4,
        background: frameBgRgb,
      },
    })
      .composite([{ input: fgFitted, gravity: 'center' }])
      .png({ compressionLevel: 1 })
      .toBuffer();
  }

  // Apply clean rounded corners mask for Rounded Studio (modern-glass) frames
  if (videoCornerRadius > 0) {
    const r = Math.min(videoCornerRadius, Math.floor(Math.min(videoBox.w, videoBox.h) / 2));
    const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${videoBox.w}" height="${videoBox.h}"><rect x="0" y="0" width="${videoBox.w}" height="${videoBox.h}" rx="${r}" ry="${r}" fill="#FFFFFF"/></svg>`;
    const maskBuf = await sharp(Buffer.from(maskSvg)).png().toBuffer();
    stageMediaBuf = await sharp(stageMediaBuf)
      .ensureAlpha()
      .composite([{ input: maskBuf, blend: 'dest-in' }])
      .png({ compressionLevel: 1 })
      .toBuffer();
  }

  // 4. Render full-canvas broadcast frame overlay PNG (exact same SVG as video engine, with full-color emojis)
  const emojiOpts = await prepareBroadcastEmojiRenderOptions(config);
  const frameSvg = buildOverlaySvg(config, layout, {
    logoDataUri,
    logoAspect,
    omitTickerMotionText: true,
    resolveEmojiUri: emojiOpts.resolveEmojiUri,
    measureTextWidth: emojiOpts.measureTextWidth,
  });
  const frameOverlayBuf = await sharp(Buffer.from(frameSvg), { density: 96 })
    .resize(canvasW, canvasH, { fit: 'fill' })
    .png({ compressionLevel: 1 })
    .toBuffer();

  const composites: OverlayOptions[] = [
    { input: stageMediaBuf, left: videoBox.x, top: videoBox.y },
    { input: frameOverlayBuf, left: 0, top: 0 },
  ];

  // 5. Optional static ticker text cropped cleanly into the ticker track window
  if (tickerTrack && config.tickerEnabled && config.tickerText.trim().length > 0) {
    const tickerData = buildTickerStripSvg(config, layout, {
      resolveEmojiUri: emojiOpts.resolveEmojiUri,
      measureTextWidth: emojiOpts.measureTextWidth,
    });
    const fullStripBuf = await sharp(Buffer.from(tickerData.svg), {
      density: 96,
      limitInputPixels: false,
    })
      .resize(tickerData.width, tickerTrack.h, { fit: 'fill' })
      .png({ compressionLevel: 1 })
      .toBuffer();

    const cropW = Math.min(tickerTrack.w, tickerData.width);
    const croppedStripBuf = await sharp(fullStripBuf)
      .extract({ left: 0, top: 0, width: cropW, height: tickerTrack.h })
      .png({ compressionLevel: 1 })
      .toBuffer();

    composites.push({ input: croppedStripBuf, left: tickerTrack.x, top: tickerTrack.y });
  }

  // 6. Composite onto full broadcast canvas & encode crisp PNG or high-quality JPG
  const tmpOutputPath = `${outputPath}.part.${format === 'jpg' ? 'jpg' : 'png'}`;
  const pipeline = sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 4,
      background: frameBgRgb,
    },
  }).composite(composites);

  if (format === 'jpg') {
    await pipeline
      .flatten({ background: { r: frameBgRgb.r, g: frameBgRgb.g, b: frameBgRgb.b } })
      .jpeg({ quality: 93, mozjpeg: true })
      .toFile(tmpOutputPath);
  } else {
    await pipeline.png({ compressionLevel: 6 }).toFile(tmpOutputPath);
  }

  await fs.rename(tmpOutputPath, outputPath);
  const stat = await fs.stat(outputPath);

  return {
    width: canvasW,
    height: canvasH,
    sizeBytes: stat.size,
  };
}
