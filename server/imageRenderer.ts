import fs from 'node:fs/promises';
import sharp, { type OutputInfo, type OverlayOptions } from 'sharp';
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
import { loadNormalizedLogo } from './broadcastRenderer.ts';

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
 * using pure raw in-memory compositing (zero intermediate PNG encode/decode overhead)
 * and exact 72 DPI SVG rasterization for near-instant PNG or JPEG output.
 */
export async function renderFramedImage(
  sourceImagePath: string,
  config: BroadcastConfig,
  outputPath: string,
  format: ImageOutputFormat,
  uploadedLogoPath: string | null
): Promise<RenderedImageResult> {
  // 1. Load cached official logo or custom uploaded logo + prepare color emoji assets in parallel
  const [logoInfo, emojiOpts, srcRotatedRaw] = await Promise.all([
    loadNormalizedLogo(uploadedLogoPath),
    prepareBroadcastEmojiRenderOptions(config),
    sharp(sourceImagePath).rotate().toBuffer(),
  ]);

  const logoDataUri = logoInfo?.dataUri ?? null;
  const logoAspect = logoInfo?.aspect ?? (uploadedLogoPath ? 1.0 : DEFAULT_LOGO_ASPECT);

  // 2. Compute exact broadcast canvas layout matching live preview & MP4 export
  const layout = computeBroadcastLayout(config, { logoAspect });
  const { canvasW, canvasH, videoBox, videoCornerRadius, tickerTrack } = layout;
  const frameBgRgb = parseHexRgb(config.frameBgColor);

  // 3. Build stage media buffer + frame overlay + optional ticker strip IN PARALLEL using raw RGBA
  const buildStageMedia = async (): Promise<OverlayOptions> => {
    let rawMedia: { data: Buffer; info: OutputInfo };

    if (config.videoFit === 'fill-crop') {
      rawMedia = await sharp(srcRotatedRaw)
        .resize(videoBox.w, videoBox.h, { fit: 'cover', position: 'centre', kernel: 'lanczos2' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    } else if (config.videoFit === 'fit-blur') {
      const blurW = Math.max(96, Math.round(videoBox.w / 8));
      const blurH = Math.max(96, Math.round(videoBox.h / 8));
      const [bgBlurred, fgFitted] = await Promise.all([
        sharp(srcRotatedRaw)
          .resize(blurW, blurH, { fit: 'cover', position: 'centre', kernel: 'nearest' })
          .blur(6)
          .modulate({ brightness: 0.72, saturation: 0.88 })
          .resize(videoBox.w, videoBox.h, { fit: 'fill', kernel: 'cubic' })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
        sharp(srcRotatedRaw)
          .resize(videoBox.w, videoBox.h, { fit: 'inside', withoutEnlargement: false, kernel: 'lanczos2' })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
      ]);

      rawMedia = await sharp(bgBlurred.data, {
        raw: { width: bgBlurred.info.width, height: bgBlurred.info.height, channels: 4 },
      })
        .composite([
          {
            input: fgFitted.data,
            raw: { width: fgFitted.info.width, height: fgFitted.info.height, channels: 4 },
            gravity: 'center',
          },
        ])
        .raw()
        .toBuffer({ resolveWithObject: true });
    } else {
      // fit-solid: clean centered photo over solid frameBgColor matte
      const fgFitted = await sharp(srcRotatedRaw)
        .resize(videoBox.w, videoBox.h, { fit: 'inside', withoutEnlargement: false, kernel: 'lanczos2' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      rawMedia = await sharp({
        create: {
          width: videoBox.w,
          height: videoBox.h,
          channels: 4,
          background: frameBgRgb,
        },
      })
        .composite([
          {
            input: fgFitted.data,
            raw: { width: fgFitted.info.width, height: fgFitted.info.height, channels: 4 },
            gravity: 'center',
          },
        ])
        .raw()
        .toBuffer({ resolveWithObject: true });
    }

    // Apply clean rounded corners mask for Rounded Studio (modern-glass) frames
    if (videoCornerRadius > 0) {
      const r = Math.min(videoCornerRadius, Math.floor(Math.min(videoBox.w, videoBox.h) / 2));
      const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${videoBox.w}" height="${videoBox.h}"><rect x="0" y="0" width="${videoBox.w}" height="${videoBox.h}" rx="${r}" ry="${r}" fill="#FFFFFF"/></svg>`;
      const maskRaw = await sharp(Buffer.from(maskSvg), { density: 72 })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      rawMedia = await sharp(rawMedia.data, {
        raw: { width: rawMedia.info.width, height: rawMedia.info.height, channels: 4 },
      })
        .composite([
          {
            input: maskRaw.data,
            raw: { width: maskRaw.info.width, height: maskRaw.info.height, channels: 4 },
            blend: 'dest-in',
          },
        ])
        .raw()
        .toBuffer({ resolveWithObject: true });
    }

    return {
      input: rawMedia.data,
      raw: { width: rawMedia.info.width, height: rawMedia.info.height, channels: 4 },
      left: videoBox.x,
      top: videoBox.y,
    };
  };

  const buildFrameOverlay = async (): Promise<OverlayOptions> => {
    const frameSvg = buildOverlaySvg(config, layout, {
      logoDataUri,
      logoAspect,
      omitTickerMotionText: true,
      resolveEmojiUri: emojiOpts.resolveEmojiUri,
      measureTextWidth: emojiOpts.measureTextWidth,
    });
    const frameRaw = await sharp(Buffer.from(frameSvg), { density: 72 })
      .resize(canvasW, canvasH, { fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    return {
      input: frameRaw.data,
      raw: { width: frameRaw.info.width, height: frameRaw.info.height, channels: 4 },
      left: 0,
      top: 0,
    };
  };

  const buildStaticTicker = async (): Promise<OverlayOptions | null> => {
    if (!tickerTrack || !config.tickerEnabled || config.tickerText.trim().length === 0) {
      return null;
    }
    const tickerData = buildTickerStripSvg(config, layout, {
      resolveEmojiUri: emojiOpts.resolveEmojiUri,
      measureTextWidth: emojiOpts.measureTextWidth,
    });
    const cropW = Math.min(tickerTrack.w, tickerData.width);
    const tickerRaw = await sharp(Buffer.from(tickerData.svg), {
      density: 72,
      limitInputPixels: false,
    })
      .resize(tickerData.width, tickerTrack.h, { fit: 'fill' })
      .extract({ left: 0, top: 0, width: cropW, height: tickerTrack.h })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    return {
      input: tickerRaw.data,
      raw: { width: tickerRaw.info.width, height: tickerRaw.info.height, channels: 4 },
      left: tickerTrack.x,
      top: tickerTrack.y,
    };
  };

  const [stageLayer, overlayLayer, tickerLayer] = await Promise.all([
    buildStageMedia(),
    buildFrameOverlay(),
    buildStaticTicker(),
  ]);

  const composites: OverlayOptions[] = [stageLayer, overlayLayer];
  if (tickerLayer) composites.push(tickerLayer);

  // 4. Composite onto full broadcast canvas & encode fast crisp PNG or JPEG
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
      .jpeg({ quality: 91, chromaSubsampling: '4:4:4' })
      .toFile(tmpOutputPath);
  } else {
    // Fast crisp lossless PNG (adaptiveFiltering off + level 2 is ~3-4x faster than level 6)
    await pipeline.png({ compressionLevel: 2, adaptiveFiltering: false }).toFile(tmpOutputPath);
  }

  await fs.rename(tmpOutputPath, outputPath);
  const stat = await fs.stat(outputPath);

  return {
    width: canvasW,
    height: canvasH,
    sizeBytes: stat.size,
  };
}
