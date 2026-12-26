import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  BroadcastConfig,
  OutputQualityId,
  RenderJobInfo,
  VideoMetadata,
} from '../src/shared/broadcast.ts';
import { OUTPUT_QUALITY_PROFILES, safeHex } from '../src/shared/broadcast.ts';
import { renderBroadcastOverlays } from './broadcastRenderer.ts';

export interface ActiveJobRecord extends RenderJobInfo {
  videoPath: string;
  jobDir: string;
  outputPath: string;
  process: ChildProcess | null;
  cancelled: boolean;
}

export interface ProbeResult {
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
}

function parseRational(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const parts = raw.split(/[/:]/).map(Number);
  if (parts.length !== 2) return null;
  const [num, den] = parts;
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) return null;
  return num / den;
}

function extractRotation(videoStream: Record<string, unknown>): number {
  const tags = (videoStream.tags && typeof videoStream.tags === 'object'
    ? videoStream.tags
    : {}) as Record<string, unknown>;
  if (tags.rotate !== undefined) {
    const r = Number(tags.rotate);
    if (Number.isFinite(r)) return ((Math.round(r) % 360) + 360) % 360;
  }
  const sideDataList = Array.isArray(videoStream.side_data_list)
    ? (videoStream.side_data_list as Array<Record<string, unknown>>)
    : [];
  for (const item of sideDataList) {
    if (item && item.rotation !== undefined) {
      const r = Number(item.rotation);
      if (Number.isFinite(r)) return ((Math.round(r) % 360) + 360) % 360;
    }
  }
  return 0;
}

function scanPacketDuration(filePath: string): Promise<number | null> {
  return new Promise((resolve) => {
    const args = [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'packet=pts_time,duration_time',
      '-of', 'csv=p=0',
      filePath,
    ];
    const proc = spawn('ffprobe', args, { shell: false });
    let stdout = '';
    const timer = setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
      resolve(null);
    }, 8_000);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (stdout.length > 2_000_000) {
        stdout = stdout.slice(-500_000);
      }
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    proc.on('close', () => {
      clearTimeout(timer);
      const lines = stdout.trim().split('\n').filter(Boolean);
      let maxEnd = 0;
      for (const line of lines.slice(-200)) {
        const [ptsStr, durStr] = line.split(',');
        const pts = Number(ptsStr);
        const dur = Number(durStr);
        if (Number.isFinite(pts) && pts >= 0) {
          const end = pts + (Number.isFinite(dur) && dur > 0 ? dur : 0);
          if (end > maxEnd) maxEnd = end;
        }
      }
      resolve(maxEnd > 0.1 ? maxEnd : null);
    });
  });
}

function selectRealVideoStream(streams: Array<Record<string, unknown>>): Record<string, unknown> | undefined {
  const candidates = streams.filter((s) => s.codec_type === 'video');
  if (candidates.length === 0) return undefined;
  // Skip embedded cover-art / album thumbnail streams (common in MP4/MKV)
  const nonAttached = candidates.find((s) => {
    const disp = (s.disposition && typeof s.disposition === 'object'
      ? s.disposition
      : {}) as Record<string, unknown>;
    return Number(disp.attached_pic ?? 0) !== 1;
  });
  return nonAttached || candidates[0];
}

export function needsBrowserProxy(ext: string, probe: ProbeResult): boolean {
  const lowerExt = ext.toLowerCase();
  const browserSafeExts = new Set(['.mp4', '.m4v', '.mov', '.webm', '.ogv']);
  const browserSafeCodecs = new Set(['h264', 'vp8', 'vp9', 'av1']);
  const pixFmt = (probe.pixFmt || '').toLowerCase();
  const isTenBit = pixFmt.includes('10le') || pixFmt.includes('10be') || pixFmt.includes('12le');

  if (!browserSafeExts.has(lowerExt)) return true;
  if (!browserSafeCodecs.has(probe.videoCodec.toLowerCase())) return true;
  if (probe.isHdr || isTenBit) return true;
  if (lowerExt === '.mov' && probe.videoCodec.toLowerCase() === 'hevc') return true;
  return false;
}

export function probeVideo(filePath: string): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    const args = [
      '-v', 'error',
      '-analyzeduration', '5M',
      '-probesize', '10M',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      filePath,
    ];
    const proc = spawn('ffprobe', args, { shell: false });
    let stdout = '';
    let stderr = '';

    const timer = setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
      reject(new Error('Timed out while inspecting the uploaded video file.'));
    }, 20_000);

    proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`FFprobe could not start: ${err.message}`));
    });
    proc.on('close', async (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(stderr.trim() || 'Could not inspect the uploaded video file. Please upload a valid video.'));
      }
      try {
        const parsed = JSON.parse(stdout);
        const streams: Array<Record<string, unknown>> = Array.isArray(parsed.streams) ? parsed.streams : [];
        const videoStream = selectRealVideoStream(streams);
        const audioStream = streams.find((s) => s.codec_type === 'audio');

        if (!videoStream) {
          return reject(new Error('No video track found in the uploaded file. Please upload a video file (not audio-only).'));
        }

        const rawDurationCandidates = [
          Number(parsed.format?.duration),
          Number(videoStream.duration),
          audioStream ? Number(audioStream.duration) : NaN,
        ].filter((n) => Number.isFinite(n) && n > 0.05);

        let durationSec = rawDurationCandidates[0] ?? 0;
        let durationEstimated = false;

        if (durationSec <= 0) {
          const scanned = await scanPacketDuration(filePath);
          if (scanned && scanned > 0.05) {
            durationSec = scanned;
          } else {
            durationSec = 0;
            durationEstimated = true;
          }
        }

        const rawWidth = Math.max(0, Number(videoStream.width ?? 0));
        const rawHeight = Math.max(0, Number(videoStream.height ?? 0));
        if (rawWidth <= 0 || rawHeight <= 0) {
          return reject(new Error('The uploaded video has invalid frame dimensions.'));
        }

        const rotation = extractRotation(videoStream);
        const isRotated90 = rotation === 90 || rotation === 270;
        const sarVal = parseRational(videoStream.sample_aspect_ratio);
        const sar = sarVal && sarVal > 0.25 && sarVal < 4 ? sarVal : 1;

        const dispW = isRotated90 ? rawHeight : Math.round(rawWidth * sar);
        const dispH = isRotated90 ? Math.round(rawWidth * sar) : rawHeight;

        const avgFps = parseRational(videoStream.avg_frame_rate);
        const rFps = parseRational(videoStream.r_frame_rate);
        const chosenFps =
          avgFps && avgFps >= 5 && avgFps <= 120
            ? avgFps
            : rFps && rFps >= 5 && rFps <= 120
              ? rFps
              : 30;
        const fps = Math.round(chosenFps * 100) / 100;

        const pixFmt = typeof videoStream.pix_fmt === 'string' ? videoStream.pix_fmt : null;
        const colorTransfer =
          typeof videoStream.color_transfer === 'string' ? videoStream.color_transfer : null;
        const fieldOrder =
          typeof videoStream.field_order === 'string' ? videoStream.field_order.toLowerCase() : '';
        const isInterlaced = ['tt', 'bb', 'tb', 'bt'].includes(fieldOrder);
        const isHdr =
          colorTransfer === 'smpte2084' ||
          colorTransfer === 'arib-std-b67' ||
          (pixFmt !== null && (pixFmt.includes('p10') || pixFmt.includes('p12')));

        resolve({
          durationSec: durationSec > 0 ? durationSec : 1,
          durationEstimated,
          width: dispW > 0 ? dispW : rawWidth,
          height: dispH > 0 ? dispH : rawHeight,
          rawWidth,
          rawHeight,
          rotation,
          sar,
          fps,
          hasAudio: Boolean(audioStream),
          videoCodec: String(videoStream.codec_name ?? 'unknown'),
          audioCodec: audioStream ? String(audioStream.codec_name ?? 'unknown') : null,
          pixFmt,
          colorTransfer,
          isHdr,
          isInterlaced,
        });
      } catch {
        reject(new Error('Failed to parse video metadata. The file may be corrupted.'));
      }
    });
  });
}

/**
 * Generates a lightweight browser-playable H.264/AAC preview proxy for formats/codecs
 * browsers cannot decode natively (AVI, MKV, WMV, FLV, TS, 10-bit HEVC, MPEG4, etc.).
 * Does NOT alter the original uploaded source file used for the final export.
 */
export function generatePreviewProxy(sourcePath: string, proxyPath: string, hasAudio: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const tmpPath = `${proxyPath}.part.mp4`;
    const args: string[] = [
      '-y',
      '-threads', '0',
      '-i', sourcePath,
      '-map', '0:v:0',
      '-vf', "scale='min(640,iw)':'min(640,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p",
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-tune', 'zerolatency',
      '-crf', '28',
      '-g', '30',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
    ];
    if (hasAudio) {
      args.push('-map', '0:a:0?', '-c:a', 'aac', '-b:a', '64k', '-ar', '44100', '-ac', '2');
    } else {
      args.push('-an');
    }
    args.push(tmpPath);

    const proc = spawn('ffmpeg', args, { shell: false });
    const timer = setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
    }, 180_000);

    proc.on('error', () => {
      clearTimeout(timer);
      void fs.rm(tmpPath, { force: true }).catch(() => {});
      resolve(false);
    });
    proc.on('close', async (code) => {
      clearTimeout(timer);
      if (code === 0) {
        try {
          await fs.rename(tmpPath, proxyPath);
          resolve(true);
          return;
        } catch {
          // Fall through
        }
      }
      await fs.rm(tmpPath, { force: true }).catch(() => {});
      resolve(false);
    });
  });
}

export function checkFfmpegAvailable(): Promise<{ available: boolean; version: string }> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', ['-version'], { shell: false });
    let out = '';
    proc.stdout.on('data', (d) => { out += d.toString(); });
    proc.on('error', () => resolve({ available: false, version: 'Unavailable' }));
    proc.on('close', (code) => {
      if (code === 0) {
        const firstLine = out.split('\n')[0] || 'ffmpeg available';
        resolve({ available: true, version: firstLine.trim() });
      } else {
        resolve({ available: false, version: 'Unavailable' });
      }
    });
  });
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return cleaned || 'FUL-Insight-TV';
}

export function resolveOutputFps(sourceFps: number, targetFps: BroadcastConfig['targetFps']): number {
  if (targetFps === '60') return 60;
  if (targetFps === '30') return 30;
  // Snap source frame rate to clean constant broadcast fps
  if (sourceFps >= 48) return 60;
  if (sourceFps >= 27.5) return 30;
  if (sourceFps >= 24.5) return 25;
  if (sourceFps >= 20) return 24;
  return 30;
}

export function serializeJob(job: ActiveJobRecord): RenderJobInfo {
  return {
    jobId: job.jobId,
    mediaType: job.mediaType,
    outputFormat: job.outputFormat,
    status: job.status,
    progress: job.progress,
    stageLabel: job.stageLabel,
    warningMessage: job.warningMessage,
    currentTimeSec: job.currentTimeSec,
    durationSec: job.durationSec,
    speed: job.speed,
    etaSec: job.etaSec,
    errorMessage: job.errorMessage,
    outputSizeBytes: job.outputSizeBytes,
    outputFileName: job.outputFileName,
    streamUrl: job.streamUrl,
    downloadUrl: job.downloadUrl,
    width: job.width,
    height: job.height,
    quality: job.quality,
    fps: job.fps,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
  };
}

interface EncodeAttemptOptions {
  useAudio: boolean;
  normalizeAudio: boolean;
  useHdrTonemap: boolean;
  useDeinterlace: boolean;
  outputFps: number;
  quality: OutputQualityId;
}

function buildFilterGraph(
  config: BroadcastConfig,
  videoMeta: VideoMetadata,
  canvasW: number,
  canvasH: number,
  videoBox: { x: number; y: number; w: number; h: number },
  tickerTrack: { x: number; y: number; w: number; h: number } | null,
  tickerStripWidth: number,
  tickerSpeedPxPerSec: number,
  hasTicker: boolean,
  opts: EncodeAttemptOptions
): string {
  const frameBgHex = safeHex(config.frameBgColor, '#06122E').replace('#', '0x');
  const filterParts: string[] = [];

  // 1. Source video normalization chain: reset timestamps, deinterlace if needed,
  // convert HDR/10-bit to BT.709 SDR when possible, normalize SAR only if non-square, lock CFR.
  const srcSteps: string[] = ['setpts=PTS-STARTPTS'];
  if (opts.useDeinterlace && videoMeta.isInterlaced) {
    srcSteps.push('yadif=mode=0:parity=-1:deint=1');
  }
  if (opts.useHdrTonemap && videoMeta.isHdr) {
    srcSteps.push(
      'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p'
    );
  } else {
    srcSteps.push('format=yuv420p');
  }
  if (Math.abs((videoMeta.sar || 1) - 1) > 0.02) {
    srcSteps.push('scale=trunc(iw*sar/2)*2:trunc(ih/2)*2:flags=bicubic');
  }
  srcSteps.push('setsar=1');
  srcSteps.push(`fps=${opts.outputFps}`);

  filterParts.push(`[0:v]${srcSteps.join(',')}[srcnorm]`);

  // 2. Canvas base (infinite color source trimmed by main video stream end)
  filterParts.push(`color=c=${frameBgHex}:s=${canvasW}x${canvasH}:r=${opts.outputFps}[base_inf]`);

  // 3. Video placement inside videoBox without distortion (Lanczos on foreground crispness,
  // fast downscaled Gaussian blur on fit-blur background for 8-15x faster rendering)
  if (config.videoFit === 'fill-crop') {
    filterParts.push(
      `[srcnorm]scale=${videoBox.w}:${videoBox.h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${videoBox.w}:${videoBox.h},setsar=1[fgvid]`
    );
    filterParts.push(`[base_inf][fgvid]overlay=${videoBox.x}:${videoBox.y}:shortest=1[stage1]`);
  } else if (config.videoFit === 'fit-blur') {
    filterParts.push(`[srcnorm]split=2[vbg_in][vfg_in]`);
    const blurW = Math.max(120, Math.round(videoBox.w / 6 / 2) * 2);
    const blurH = Math.max(120, Math.round(videoBox.h / 6 / 2) * 2);
    const blurSigma = Math.max(4, Math.round(Math.min(blurW, blurH) * 0.032));
    filterParts.push(
      `[vbg_in]scale=${blurW}:${blurH}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${blurW}:${blurH},gblur=sigma=${blurSigma},eq=brightness=-0.16:saturation=0.88,scale=${videoBox.w}:${videoBox.h}:flags=bilinear,setsar=1[vbg]`
    );
    filterParts.push(
      `[vfg_in]scale=${videoBox.w}:${videoBox.h}:force_original_aspect_ratio=decrease:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1[vfg]`
    );
    filterParts.push(`[vbg][vfg]overlay=(W-w)/2:(H-h)/2:eof_action=repeat[fgvid]`);
    filterParts.push(`[base_inf][fgvid]overlay=${videoBox.x}:${videoBox.y}:shortest=1[stage1]`);
  } else {
    // fit-solid: clean centered video inside solid dark matte
    filterParts.push(
      `[srcnorm]scale=${videoBox.w}:${videoBox.h}:force_original_aspect_ratio=decrease:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1[fgvid]`
    );
    filterParts.push(
      `[base_inf][fgvid]overlay=${videoBox.x}+(${videoBox.w}-w)/2:${videoBox.y}+(${videoBox.h}-h)/2:shortest=1[stage1]`
    );
  }

  // 4. Composite single-frame broadcast overlay PNG once (eof_action=repeat keeps it locked
  // across the entire video duration without re-decoding PNG bytes on every frame).
  if (hasTicker && tickerTrack) {
    filterParts.push(`[stage1][1:v]overlay=0:0:eof_action=repeat[stage_framed]`);

    const speed = Math.max(42, tickerSpeedPxPerSec);
    const trackW = tickerTrack.w;
    const trackH = tickerTrack.h;
    const cycleW = trackW + tickerStripWidth;
    // Animate ticker strictly within its own transparent window matching tickerTrack
    filterParts.push(`color=c=0xFFFFFF00:s=${trackW}x${trackH}:r=${opts.outputFps},format=rgba[tkbg]`);
    filterParts.push(`[2:v]format=rgba[tkstrip]`);
    filterParts.push(
      `[tkbg][tkstrip]overlay=x='${trackW}-mod(t*${speed}\\,${cycleW})':y=0:format=auto:eof_action=repeat[tk_win]`
    );
    filterParts.push(
      `[stage_framed][tk_win]overlay=x=${tickerTrack.x}:y=${tickerTrack.y}:shortest=1,format=yuv420p[vout]`
    );
  } else {
    filterParts.push(`[stage1][1:v]overlay=0:0:eof_action=repeat,format=yuv420p[vout]`);
  }

  return filterParts.join(';');
}

function executeFfmpegAttempt(
  job: ActiveJobRecord,
  videoMeta: VideoMetadata,
  config: BroadcastConfig,
  framePngPath: string,
  tickerPngPath: string | null,
  tickerStripWidth: number,
  tickerSpeedPxPerSec: number,
  canvasW: number,
  canvasH: number,
  videoBox: { x: number; y: number; w: number; h: number },
  tickerTrack: { x: number; y: number; w: number; h: number } | null,
  tempOutputPath: string,
  opts: EncodeAttemptOptions
): Promise<void> {
  return new Promise((resolve, reject) => {
    const profile = OUTPUT_QUALITY_PROFILES[opts.quality] || OUTPUT_QUALITY_PROFILES['fhd-1080'];
    const hasTicker = Boolean(tickerPngPath && tickerTrack);
    const filterComplex = buildFilterGraph(
      config,
      videoMeta,
      canvasW,
      canvasH,
      videoBox,
      tickerTrack,
      tickerStripWidth,
      tickerSpeedPxPerSec,
      hasTicker,
      opts
    );

    const inputs: string[] = [
      '-y',
      '-hide_banner',
      '-threads', '0',
      '-filter_threads', '0',
      '-filter_complex_threads', '0',
      '-i', job.videoPath,
      '-i', framePngPath,
    ];
    if (hasTicker && tickerPngPath) {
      inputs.push('-i', tickerPngPath);
    }

    const args: string[] = [
      ...inputs,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
    ];

    if (opts.useAudio) {
      const afChain = opts.normalizeAudio
        ? 'asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0,loudnorm=I=-16:TP=-1.5:LRA=11'
        : 'asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0';
      args.push(
        '-map', '0:a:0?',
        '-af', afChain,
        '-c:a', 'aac',
        '-b:a', profile.audioBitrate,
        '-ar', String(profile.audioRate),
        '-ac', '2'
      );
    } else {
      args.push('-an');
    }

    // Only enforce -t when duration was reliably reported by container metadata
    if (!videoMeta.durationEstimated && videoMeta.durationSec > 0.5) {
      args.push('-t', (videoMeta.durationSec + 0.05).toFixed(3));
    }

    args.push(
      '-vsync', 'cfr',
      '-r', String(opts.outputFps),
      '-c:v', 'libx264',
      '-profile:v', 'high',
      '-level', '4.1',
      '-g', String(opts.outputFps * 2),
      '-bf', '2',
      '-preset', profile.preset,
      '-crf', String(profile.crf),
      '-maxrate', profile.maxrate,
      '-bufsize', profile.bufsize,
      '-pix_fmt', 'yuv420p',
      '-colorspace', 'bt709',
      '-color_primaries', 'bt709',
      '-color_trc', 'bt709',
      '-movflags', '+faststart',
      '-progress', 'pipe:1',
      '-nostats',
      tempOutputPath
    );

    const proc = spawn('ffmpeg', args, { shell: false });
    job.process = proc;

    let progressBuffer = '';
    let stderrTail = '';
    const startedAtMs = Date.now();
    let lastActivityMs = Date.now();
    const durationSec = Math.max(0.5, videoMeta.durationSec);
    const totalUs = durationSec * 1_000_000;

    // Stall watchdog: abort cleanly if FFmpeg produces zero output for 180s
    const watchdog = setInterval(() => {
      if (Date.now() - lastActivityMs > 180_000) {
        if (!proc.killed) proc.kill('SIGKILL');
      }
    }, 10_000);

    proc.stdout.on('data', (chunk) => {
      lastActivityMs = Date.now();
      progressBuffer += chunk.toString();
      const lines = progressBuffer.split('\n');
      progressBuffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx);
        const val = line.slice(eqIdx + 1).trim();

        if (key === 'out_time_us' || key === 'out_time_ms') {
          const us = Number(val);
          if (Number.isFinite(us) && us >= 0) {
            const currentSec = us / 1_000_000;
            job.currentTimeSec = Number(currentSec.toFixed(1));
            if (!videoMeta.durationEstimated) {
              const rawPct = Math.round(6 + (Math.min(us, totalUs) / totalUs) * 92);
              job.progress = Math.max(job.progress, Math.min(98, rawPct));
              const elapsedSec = (Date.now() - startedAtMs) / 1000;
              if (currentSec > 0.3 && elapsedSec > 0.5) {
                const rate = currentSec / elapsedSec;
                const remaining = Math.max(0, (durationSec - currentSec) / Math.max(0.05, rate));
                job.etaSec = Math.round(remaining);
              }
            } else {
              // Unknown container duration: gently advance indicator up to 92%
              job.progress = Math.min(92, Math.max(job.progress, 15));
            }
          }
        } else if (key === 'speed') {
          if (val && val !== 'N/A') {
            job.speed = val;
          }
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      lastActivityMs = Date.now();
      stderrTail = (stderrTail + chunk.toString()).slice(-2400);
    });

    proc.on('error', (err) => {
      clearInterval(watchdog);
      job.process = null;
      reject(new Error(`FFmpeg failed to start: ${err.message}`));
    });
    proc.on('close', (code) => {
      clearInterval(watchdog);
      job.process = null;
      if (job.cancelled) {
        resolve();
        return;
      }
      if (code === 0) {
        resolve();
      } else {
        const lastLines = stderrTail.trim().split('\n').slice(-3).join(' ');
        reject(new Error(`FFmpeg exited with code ${code}. ${lastLines}`));
      }
    });
  });
}

/**
 * Starts a hardened, broadcast-quality FFmpeg video compositing job with automatic
 * HDR-to-SDR tone mapping, rotation/SAR correction, deinterlacing, VFR audio/video sync,
 * atomic MP4 finalization, and graceful fallback retries for tricky source files.
 */
export async function runFfmpegJob(
  job: ActiveJobRecord,
  videoMeta: VideoMetadata,
  config: BroadcastConfig,
  uploadedLogoPath: string | null,
  onStateChange?: () => void
): Promise<void> {
  const tempOutputPath = `${job.outputPath}.part.mp4`;
  try {
    await fs.mkdir(job.jobDir, { recursive: true });
    job.status = 'rendering_graphics';
    job.stageLabel = 'Rendering broadcast frame graphics…';
    job.progress = 3;
    onStateChange?.();

    const overlays = await renderBroadcastOverlays(config, job.jobDir, uploadedLogoPath);
    if (job.cancelled) {
      job.status = 'cancelled';
      job.stageLabel = 'Cancelled by user';
      onStateChange?.();
      return;
    }

    const { layout, framePngPath, tickerPngPath, tickerStripWidth } = overlays;
    const { canvasW, canvasH, videoBox, tickerTrack, tickerSpeedPxPerSec } = layout;
    const outputFps = resolveOutputFps(videoMeta.fps, config.targetFps || 'source');
    const quality: OutputQualityId = config.quality || 'fhd-1080';
    const wantAudio = videoMeta.hasAudio && config.audioMode !== 'mute';
    const wantNormalize = wantAudio && config.audioMode === 'normalize';

    job.width = canvasW;
    job.height = canvasH;
    job.fps = outputFps;
    job.quality = quality;
    job.status = 'encoding';
    job.stageLabel = `Compositing ${canvasW}×${canvasH} broadcast MP4 at ${outputFps} fps…`;
    job.progress = 6;
    onStateChange?.();

    const attempts: Array<{ opts: EncodeAttemptOptions; warning?: string }> = [
      {
        opts: {
          useAudio: wantAudio,
          normalizeAudio: wantNormalize,
          useHdrTonemap: videoMeta.isHdr,
          useDeinterlace: videoMeta.isInterlaced,
          outputFps,
          quality,
        },
      },
    ];

    // Fallback 1: If HDR tonemapping or loudness filter failed on unusual metadata, retry with clean SDR/standard audio
    if (videoMeta.isHdr || wantNormalize) {
      attempts.push({
        opts: {
          useAudio: wantAudio,
          normalizeAudio: false,
          useHdrTonemap: false,
          useDeinterlace: videoMeta.isInterlaced,
          outputFps,
          quality,
        },
        warning: videoMeta.isHdr
          ? 'Rendered using standard color conversion for maximum device compatibility.'
          : 'Original audio was kept without loudness normalization due to source audio format.',
      });
    }

    // Fallback 2: If a corrupted audio track still causes failure, export the video cleanly without audio
    if (wantAudio) {
      attempts.push({
        opts: {
          useAudio: false,
          normalizeAudio: false,
          useHdrTonemap: false,
          useDeinterlace: false,
          outputFps,
          quality,
        },
        warning: 'The uploaded audio track could not be decoded and was skipped so your video could still be exported.',
      });
    }

    let succeeded = false;
    let lastError: Error | null = null;

    for (let i = 0; i < attempts.length; i++) {
      if (job.cancelled) break;
      const attempt = attempts[i];
      if (i > 0) {
        job.progress = 8;
        job.currentTimeSec = 0;
        job.stageLabel = attempt.opts.useAudio
          ? 'Retrying in high-compatibility mode…'
          : 'Retrying without corrupted audio track…';
        await fs.rm(tempOutputPath, { force: true }).catch(() => {});
        onStateChange?.();
      }
      try {
        await executeFfmpegAttempt(
          job,
          videoMeta,
          config,
          framePngPath,
          tickerPngPath,
          tickerStripWidth,
          tickerSpeedPxPerSec,
          canvasW,
          canvasH,
          videoBox,
          tickerTrack,
          tempOutputPath,
          attempt.opts
        );
        if (!job.cancelled) {
          succeeded = true;
          job.warningMessage = attempt.warning ?? null;
        }
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Unknown FFmpeg error');
      }
    }

    if (job.cancelled) {
      job.status = 'cancelled';
      job.stageLabel = 'Cancelled by user';
      await fs.rm(tempOutputPath, { force: true }).catch(() => {});
      onStateChange?.();
      return;
    }

    if (!succeeded) {
      await fs.rm(tempOutputPath, { force: true }).catch(() => {});
      throw lastError || new Error('Video encoding failed.');
    }

    // Verify the finalized output is a real non-empty MP4 and atomically promote it
    const stat = await fs.stat(tempOutputPath);
    if (stat.size < 1024) {
      await fs.rm(tempOutputPath, { force: true }).catch(() => {});
      throw new Error('The generated MP4 file was empty. Please verify your source video.');
    }
    await fs.rename(tempOutputPath, job.outputPath);

    // Measure actual output duration cleanly when source container lacked duration
    let finalDuration = job.durationSec;
    if (videoMeta.durationEstimated) {
      try {
        const outMeta = await probeVideo(job.outputPath);
        if (outMeta.durationSec > 0.1) finalDuration = outMeta.durationSec;
      } catch {
        // Keep estimate
      }
    }

    const stamp = crypto.createHash('sha256').update(job.jobId).digest('hex').slice(0, 6);
    const cleanStation = sanitizeFileName(config.stationName || 'FUL-Insight-TV');
    const qualityTag = quality === 'hd-720' ? '720p' : '1080p';
    job.outputFileName = `${cleanStation}-${config.aspectRatio.replace(':', 'x')}-${qualityTag}-${stamp}.mp4`;
    job.outputSizeBytes = stat.size;
    job.durationSec = finalDuration;
    job.progress = 100;
    job.currentTimeSec = Number(finalDuration.toFixed(1));
    job.etaSec = 0;
    job.status = 'completed';
    job.stageLabel = 'Broadcast MP4 ready to preview and download';
    job.streamUrl = `/api/jobs/${job.jobId}/stream`;
    job.downloadUrl = `/api/jobs/${job.jobId}/download`;
    job.completedAt = new Date().toISOString();
    onStateChange?.();
  } catch (err) {
    await fs.rm(tempOutputPath, { force: true }).catch(() => {});
    if (job.cancelled) {
      job.status = 'cancelled';
      job.stageLabel = 'Cancelled by user';
      onStateChange?.();
      return;
    }
    job.status = 'failed';
    job.stageLabel = 'Processing failed';
    job.errorMessage = err instanceof Error ? err.message : 'An unexpected error occurred during video rendering.';
    onStateChange?.();
  } finally {
    // Always reclaim temporary overlay PNG files once encoding ends
    await fs.rm(job.jobDir, { recursive: true, force: true }).catch(() => {});
  }
}
