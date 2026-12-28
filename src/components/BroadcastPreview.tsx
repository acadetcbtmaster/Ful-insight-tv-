import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, MonitorPlay, CheckCircle2, Loader2 } from 'lucide-react';
import {
  BRAND_COLORS,
  BROADCAST_MODES,
  DEFAULT_LOGO_ASPECT,
  DEFAULT_LOGO_URL,
  buildOverlaySvg,
  clampNumber,
  computeBroadcastLayout,
  formatDuration,
  safeHex,
  type BroadcastConfig,
  type ImageMetadata,
  type RenderJobInfo,
  type VideoMetadata,
} from '../shared/broadcast';
import { fetchVerifiedMp4Blob } from '../utils/downloadVideo';
import { renderTextWithColorEmojis, useBroadcastEmojiResolver } from '../utils/emojiClient';

function EmojiText({ text }: { text: string }) {
  const parts = useMemo(() => renderTextWithColorEmojis(text), [text]);
  return (
    <>
      {parts.map((part, idx) =>
        typeof part === 'string' ? (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ) : (
          <img
            key={part.key}
            src={part.src}
            alt={part.alt}
            draggable={false}
            className="inline-block w-[1.14em] h-[1.14em] align-[-0.18em] mx-[0.06em] object-contain"
          />
        )
      )}
    </>
  );
}

export type PreviewMode = 'design' | 'output';

interface BroadcastPreviewProps {
  config: BroadcastConfig;
  video: VideoMetadata | null;
  image?: ImageMetadata | null;
  localPreviewUrl?: string | null;
  localPreviewKind?: 'video' | 'image' | null;
  uploading?: boolean;
  uploadProgress?: number;
  logoPreviewUrl: string | null;
  logoAspect?: number;
  previewMode: PreviewMode;
  completedJob: RenderJobInfo | null;
  cachedJobUrl?: string | null;
  onChangeMode: (mode: PreviewMode) => void;
}

export function BroadcastPreview({
  config,
  video,
  image = null,
  localPreviewUrl = null,
  localPreviewKind = null,
  uploading = false,
  uploadProgress = 0,
  logoPreviewUrl,
  logoAspect,
  previewMode,
  completedJob,
  cachedJobUrl = null,
  onChangeMode,
}: BroadcastPreviewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const [stageWidth, setStageWidth] = useState(720);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [localDurationSec, setLocalDurationSec] = useState(0);
  const [localPlaybackFailed, setLocalPlaybackFailed] = useState(false);
  const [serverPlaybackError, setServerPlaybackError] = useState(false);
  const [streamFallbackReady, setStreamFallbackReady] = useState(false);

  const isPrefetchableJob = Boolean(
    completedJob &&
      (!completedJob.outputSizeBytes || completedJob.outputSizeBytes <= 60 * 1024 * 1024)
  );

  useEffect(() => {
    setStreamFallbackReady(false);
    if (!completedJob || cachedJobUrl || !isPrefetchableJob) return;
    const waitMs = completedJob.mediaType === 'image' ? 2500 : 8000;
    const timer = window.setTimeout(() => setStreamFallbackReady(true), waitMs);
    return () => window.clearTimeout(timer);
  }, [completedJob?.jobId, completedJob?.mediaType, cachedJobUrl, isPrefetchableJob]);

  const activeLogoUrl = logoPreviewUrl || DEFAULT_LOGO_URL;
  const activeLogoAspect = logoPreviewUrl ? (logoAspect ?? 1) : DEFAULT_LOGO_ASPECT;
  const isWideLogo = activeLogoAspect >= 1.6;
  const logoOpacity = clampNumber(config.logoOpacity, 0.95, 0.25, 1.0);

  const layout = useMemo(
    () => computeBroadcastLayout(config, { logoAspect: activeLogoAspect }),
    [config, activeLogoAspect]
  );

  // Reset local decode failure ONLY when user picks a brand new local file
  useEffect(() => {
    setLocalPlaybackFailed(false);
    setServerPlaybackError(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setLocalDurationSec(0);
  }, [localPreviewUrl]);

  // Reset server error when the server switches to a freshly ready proxy URL
  useEffect(() => {
    setServerPlaybackError(false);
  }, [video?.previewUrl]);

  const isImageActive =
    localPreviewKind === 'image' || Boolean(image && !video && localPreviewKind !== 'video');
  const activeImageSrc = isImageActive ? localPreviewUrl || image?.previewUrl || null : null;

  const useLocal = Boolean(!isImageActive && localPreviewUrl && !localPlaybackFailed);
  const activePreviewSrc = isImageActive
    ? null
    : useLocal
      ? localPreviewUrl
      : video?.proxyStatus === 'generating'
        ? null
        : video?.previewUrl ?? null;
  const effectiveDurationSec =
    video && video.durationSec > 0 ? video.durationSec : Math.max(0, localDurationSec);
  const isWaitingForProxy = Boolean(!isImageActive && !useLocal && video && video.proxyStatus === 'generating');
  const isWaitingForUnsupportedUpload = Boolean(!isImageActive && localPlaybackFailed && !video && uploading);
  const hasAnyVideo = Boolean(!isImageActive && (localPreviewUrl || video));
  const completedIsImage = completedJob?.mediaType === 'image';

  // Measure live stage width accurately so ticker text scales identically to the rendered MP4
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 40) setStageWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { resolveEmojiUri, measureTextWidth, emojiVersion } = useBroadcastEmojiResolver(config);

  const overlayDataUri = useMemo(() => {
    const svg = buildOverlaySvg(config, layout, {
      logoAspect: activeLogoAspect,
      omitLogo: isWideLogo,
      omitLogoImage: !isWideLogo && Boolean(logoPreviewUrl),
      omitTickerMotionText: true,
      resolveEmojiUri,
      measureTextWidth,
    });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, layout, activeLogoAspect, isWideLogo, logoPreviewUrl, resolveEmojiUri, measureTextWidth, emojiVersion]);

  const isPortrait = layout.canvasH > layout.canvasW;
  const maxStageWidthClass = isPortrait
    ? 'max-w-[360px]'
    : layout.canvasH === layout.canvasW
      ? 'max-w-[520px]'
      : 'max-w-full';

  const videoBoxStyle: React.CSSProperties = {
    left: `${(layout.videoBox.x / layout.canvasW) * 100}%`,
    top: `${(layout.videoBox.y / layout.canvasH) * 100}%`,
    width: `${(layout.videoBox.w / layout.canvasW) * 100}%`,
    height: `${(layout.videoBox.h / layout.canvasH) * 100}%`,
    borderRadius: layout.videoCornerRadius > 0 ? `${(layout.videoCornerRadius / layout.canvasW) * stageWidth}px` : undefined,
  };

  const tickerTrackStyle: React.CSSProperties | null = layout.tickerTrack
    ? {
        left: `${(layout.tickerTrack.x / layout.canvasW) * 100}%`,
        top: `${(layout.tickerTrack.y / layout.canvasH) * 100}%`,
        width: `${(layout.tickerTrack.w / layout.canvasW) * 100}%`,
        height: `${(layout.tickerTrack.h / layout.canvasH) * 100}%`,
      }
    : null;

  const logoIconPad = Math.round(layout.logoBug.h * 0.12);
  const logoMarkSize = layout.logoBug.h - logoIconPad * 2;
  const logoOverlayStyle: React.CSSProperties = isWideLogo
    ? {
        left: `${(layout.logoBug.x / layout.canvasW) * 100}%`,
        top: `${(layout.logoBug.y / layout.canvasH) * 100}%`,
        width: `${(layout.logoBug.w / layout.canvasW) * 100}%`,
        height: `${(layout.logoBug.h / layout.canvasH) * 100}%`,
        opacity: logoOpacity,
      }
    : {
        left: `${((layout.logoBug.x + logoIconPad) / layout.canvasW) * 100}%`,
        top: `${((layout.logoBug.y + logoIconPad) / layout.canvasH) * 100}%`,
        width: `${(logoMarkSize / layout.canvasW) * 100}%`,
        height: `${(logoMarkSize / layout.canvasH) * 100}%`,
        opacity: logoOpacity,
      };

  const exactPreviewTickerPx = Math.max(9, (layout.tickerFontSize / layout.canvasW) * stageWidth);

  const tickerDurationSec = useMemo(() => {
    const textLen = Math.max(40, config.tickerText.trim().length);
    const speedFactor = config.tickerSpeed === 'fast' ? 0.65 : config.tickerSpeed === 'slow' ? 1.45 : 1.0;
    return Math.max(10, Math.round(textLen * 0.16 * speedFactor));
  }, [config.tickerText, config.tickerSpeed]);

  const syncBgTime = (target: number) => {
    const bg = bgVideoRef.current;
    if (!bg) return;
    if (Math.abs(bg.currentTime - target) > 0.18) {
      bg.currentTime = target;
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el || (!useLocal && serverPlaybackError)) return;
    if (el.paused) {
      void el.play().catch(() => {});
      if (bgVideoRef.current) {
        bgVideoRef.current.currentTime = el.currentTime;
        void bgVideoRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
    } else {
      el.pause();
      bgVideoRef.current?.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    const next = !isMuted;
    el.muted = next;
    setIsMuted(next);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const t = Number(e.target.value);
    setCurrentTime(t);
    if (videoRef.current) videoRef.current.currentTime = t;
    if (bgVideoRef.current) bgVideoRef.current.currentTime = t;
  };

  const isBreaking = config.broadcastMode === 'breaking';
  const modeMeta = BROADCAST_MODES.find((m) => m.id === config.broadcastMode) || BROADCAST_MODES[0];
  const primaryColor = safeHex(config.primaryColor, BRAND_COLORS.primaryTeal);
  const sepColor = isBreaking
    ? safeHex(config.breakingAccentColor, BRAND_COLORS.breakingRed)
    : safeHex(config.accentColor, BRAND_COLORS.mutedGold);
  const frameBgColor = safeHex(config.frameBgColor, BRAND_COLORS.darkTealBase);
  const showRendered = previewMode === 'output' && completedJob?.streamUrl;

  return (
    <div id="preview" className="bg-white border border-[#D4DFDF] rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E3EBEB]">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-[15px] font-bold text-[#0D2024] tracking-tight whitespace-nowrap">
            Broadcast Monitor
          </h2>
          <span className="text-xs text-[#546B70] tabular-nums whitespace-nowrap">
            {modeMeta.label} · {layout.canvasW} × {layout.canvasH} · {config.aspectRatio}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF3F3] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onChangeMode('design')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              previewMode === 'design'
                ? 'bg-white text-[#0B3433] shadow-sm'
                : 'text-[#475E63] hover:text-[#0D2024]'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            Design Preview
          </button>
          <button
            type="button"
            disabled={!completedJob?.streamUrl}
            onClick={() => onChangeMode('output')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
              previewMode === 'output' && completedJob?.streamUrl
                ? 'bg-white text-[#176B68] shadow-sm'
                : 'text-[#475E63] hover:text-[#0D2024]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {completedIsImage ? 'Final Image' : 'Final MP4'}
          </button>
        </div>
      </div>

      <div className="bg-[#051418] px-4 py-5 sm:px-6 sm:py-6 flex flex-col items-center justify-center min-h-[320px]">
        <div
          ref={stageRef}
          className={`relative w-full mx-auto overflow-hidden shadow-2xl border border-[#B58A5A]/20 ${maxStageWidthClass}`}
          style={{ aspectRatio: `${layout.canvasW} / ${layout.canvasH}`, backgroundColor: frameBgColor }}
        >
          {showRendered ? (
            !cachedJobUrl && isPrefetchableJob && !streamFallbackReady ? (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#071F24] text-white px-6 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#B58A5A] mb-2.5" />
                <p className="text-sm font-semibold text-white/95">
                  {completedIsImage ? 'Loading finished image…' : 'Preparing instant playback & download…'}
                </p>
                <p className="text-xs text-white/60 mt-1">
                  Transferring once at full speed for zero wait
                </p>
              </div>
            ) : completedIsImage ? (
              <img
                src={cachedJobUrl || completedJob.streamUrl!}
                alt={completedJob.outputFileName || 'Rendered broadcast image'}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <RenderedVideoPlayer
                streamUrl={cachedJobUrl || completedJob.streamUrl!}
                downloadUrl={completedJob.downloadUrl}
                fileName={completedJob.outputFileName || 'FUL-Insight-TV.mp4'}
              />
            )
          ) : (
            <>
              <div className="absolute overflow-hidden" style={videoBoxStyle}>
                {isImageActive && activeImageSrc ? (
                  <>
                    {config.videoFit === 'fit-blur' && (
                      <img
                        src={activeImageSrc}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-75 pointer-events-none select-none"
                      />
                    )}
                    <img
                      src={activeImageSrc}
                      alt={image?.originalName || 'Selected image preview'}
                      className={`relative w-full h-full select-none ${
                        config.videoFit === 'fill-crop' ? 'object-cover' : 'object-contain'
                      }`}
                    />
                  </>
                ) : hasAnyVideo ? (
                  isWaitingForUnsupportedUpload ? (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center text-center px-6"
                      style={{ backgroundColor: frameBgColor }}
                    >
                      <Loader2 className="w-7 h-7 text-white/80 animate-spin mb-2.5" />
                      <p className="text-sm font-bold text-white/90">
                        Uploading video to prepare browser preview…
                      </p>
                      <p className="text-xs text-white/60 mt-1 tabular-nums">
                        {uploadProgress < 100
                          ? `${uploadProgress}% transferred · This format needs a quick preview conversion`
                          : 'Finalizing upload and converting preview…'}
                      </p>
                    </div>
                  ) : isWaitingForProxy ? (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center text-center px-6"
                      style={{ backgroundColor: frameBgColor }}
                    >
                      <Loader2 className="w-7 h-7 text-white/80 animate-spin mb-2.5" />
                      <p className="text-sm font-bold text-white/90">
                        Preparing smooth browser preview…
                      </p>
                      <p className="text-xs text-white/60 mt-1 max-w-sm">
                        You can generate your MP4 right away — export always uses your full original video quality.
                      </p>
                    </div>
                  ) : !activePreviewSrc || (!useLocal && serverPlaybackError) ? (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center text-center px-6"
                      style={{ backgroundColor: frameBgColor }}
                    >
                      <p className="text-sm font-bold text-white/90">
                        Video loaded and ready for FFmpeg export
                      </p>
                      <p className="text-xs text-white/60 mt-1 max-w-sm">
                        Your browser cannot preview this codec directly, but clicking Generate TV Video will convert it into a universal H.264 MP4.
                      </p>
                    </div>
                  ) : (
                    <>
                      {config.videoFit === 'fit-blur' && (
                        <video
                          ref={bgVideoRef}
                          key={`bg-${activePreviewSrc}`}
                          src={activePreviewSrc}
                          muted
                          loop
                          playsInline
                          preload={useLocal ? 'auto' : 'metadata'}
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-75 pointer-events-none"
                        />
                      )}
                      <video
                        ref={videoRef}
                        key={activePreviewSrc}
                        src={activePreviewSrc}
                        muted={isMuted}
                        loop
                        playsInline
                        preload={useLocal ? 'auto' : 'metadata'}
                        onLoadedMetadata={(e) => {
                          const d = e.currentTarget.duration;
                          if (Number.isFinite(d) && d > 0) setLocalDurationSec(d);
                        }}
                        onError={() => {
                          if (useLocal) {
                            setLocalPlaybackFailed(true);
                          } else {
                            setServerPlaybackError(true);
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const t = e.currentTarget.currentTime;
                          setCurrentTime(t);
                          syncBgTime(t);
                        }}
                        onSeeked={(e) => syncBgTime(e.currentTarget.currentTime)}
                        onPlay={() => {
                          setIsPlaying(true);
                          void bgVideoRef.current?.play().catch(() => {});
                        }}
                        onPause={() => {
                          setIsPlaying(false);
                          bgVideoRef.current?.pause();
                        }}
                        onClick={togglePlay}
                        className={`relative w-full h-full cursor-pointer ${
                          config.videoFit === 'fill-crop' ? 'object-cover' : 'object-contain'
                        }`}
                      />
                    </>
                  )
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center text-center px-6"
                    style={{
                      background: `radial-gradient(circle at 50% 42%, ${primaryColor}40 0%, ${frameBgColor} 78%)`,
                    }}
                  >
                    <p className="text-sm sm:text-base font-semibold text-white/90 tracking-tight">
                      Upload a video to preview inside the {modeMeta.label} frame
                    </p>
                    <p className="text-xs text-white/60 mt-1.5 max-w-sm">
                      Every graphic shown here is permanently rendered into the final H.264 MP4 output.
                    </p>
                  </div>
                )}
              </div>

              <img
                src={overlayDataUri}
                alt="Broadcast frame overlay preview"
                className="absolute inset-0 w-full h-full pointer-events-none select-none"
              />

              <img
                src={activeLogoUrl}
                alt={`${config.stationName || 'FUL Insight TV'} logo`}
                style={logoOverlayStyle}
                className={`absolute object-contain pointer-events-none select-none ${
                  isWideLogo ? 'drop-shadow-[0_3px_8px_rgba(0,0,0,0.52)]' : ''
                }`}
              />

              {tickerTrackStyle && config.tickerEnabled && config.tickerText.trim().length > 0 && (
                <div
                  className="absolute overflow-hidden flex items-center pointer-events-none select-none"
                  style={tickerTrackStyle}
                >
                  {isImageActive ? (
                    <div
                      className="whitespace-nowrap font-semibold leading-none px-3 truncate"
                      style={{
                        color: BRAND_COLORS.charcoal,
                        fontSize: `${exactPreviewTickerPx}px`,
                      }}
                    >
                      <EmojiText text={config.tickerText.trim()} />
                      <span className="mx-3" style={{ color: sepColor }}>
                        ◆
                      </span>
                    </div>
                  ) : (
                    <div
                      className="broadcast-ticker-track font-semibold leading-none"
                      style={
                        {
                          '--ticker-duration': `${tickerDurationSec}s`,
                          color: BRAND_COLORS.charcoal,
                          fontSize: `${exactPreviewTickerPx}px`,
                        } as React.CSSProperties
                      }
                    >
                      <span className="pr-10">
                        <EmojiText text={config.tickerText.trim()} />
                        <span className="mx-3" style={{ color: sepColor }}>
                          ◆
                        </span>
                      </span>
                      <span className="pr-10" aria-hidden="true">
                        <EmojiText text={config.tickerText.trim()} />
                        <span className="mx-3" style={{ color: sepColor }}>
                          ◆
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {!showRendered && isImageActive && uploading && (
          <div className="mt-4 w-full max-w-2xl flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#176B68]/25 border border-[#176B68]/45">
            <Loader2 className="w-3.5 h-3.5 text-[#F4E7D4] animate-spin shrink-0" />
            <span className="text-[11px] font-medium text-white/90 whitespace-nowrap tabular-nums">
              {uploadProgress < 100
                ? `Saving image for export · ${uploadProgress}%`
                : 'Preparing high-resolution image…'}
            </span>
            <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#B58A5A] transition-[width] duration-150 ease-out"
                style={{ width: `${Math.max(5, uploadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {!showRendered && activePreviewSrc && !isWaitingForProxy && !isWaitingForUnsupportedUpload && (useLocal || !serverPlaybackError) && (
          <div className="mt-4 w-full max-w-2xl space-y-2">
            <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white/8 border border-white/10">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                className="w-8 h-8 rounded-md bg-white/12 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <span className="text-[11px] font-mono text-white/80 tabular-nums w-10 shrink-0">
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, effectiveDurationSec)}
                step={0.1}
                value={Math.min(currentTime, Math.max(1, effectiveDurationSec))}
                onChange={handleSeek}
                aria-label="Preview timeline"
                className="flex-1 accent-[#B58A5A] cursor-pointer h-1.5"
              />
              <span className="text-[11px] font-mono text-white/60 tabular-nums w-10 text-right shrink-0">
                {formatDuration(effectiveDurationSec)}
              </span>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                className="w-8 h-8 rounded-md bg-white/12 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
            {uploading && (
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#176B68]/25 border border-[#176B68]/45">
                <Loader2 className="w-3.5 h-3.5 text-[#F4E7D4] animate-spin shrink-0" />
                <span className="text-[11px] font-medium text-white/90 whitespace-nowrap tabular-nums">
                  {uploadProgress < 100
                    ? `Uploading in background · ${uploadProgress}%`
                    : 'Saving & checking video for export…'}
                </span>
                <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#B58A5A] transition-[width] duration-150 ease-out"
                    style={{ width: `${Math.max(5, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function RenderedVideoPlayer({
  streamUrl,
  downloadUrl,
  fileName,
}: {
  streamUrl: string;
  downloadUrl: string | null;
  fileName: string;
}) {
  const [src, setSrc] = useState(streamUrl);
  const [triedBlob, setTriedBlob] = useState(false);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setSrc(streamUrl);
    setTriedBlob(false);
    setLoadingBlob(false);
    setPlaybackError(null);
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [streamUrl]);

  const handleError = () => {
    if (triedBlob || !downloadUrl) {
      setPlaybackError('Playback failed in this browser preview. Use Download Video below to play the MP4 on your device.');
      return;
    }
    setTriedBlob(true);
    setLoadingBlob(true);
    void fetchVerifiedMp4Blob(downloadUrl, fileName)
      .then((res) => {
        blobUrlRef.current = res.url;
        setSrc(res.url);
        setLoadingBlob(false);
      })
      .catch((err) => {
        setLoadingBlob(false);
        setPlaybackError(
          err instanceof Error
            ? err.message
            : 'Could not load the finished MP4 preview. Try reopening the app in a full browser tab.'
        );
      });
  };

  if (loadingBlob) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-black text-white px-6 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-white/80 mb-2" />
        <p className="text-xs font-semibold text-white/90">Loading verified MP4 for playback…</p>
      </div>
    );
  }

  if (playbackError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-black text-white px-6 text-center">
        <p className="text-xs font-semibold text-white/90">{playbackError}</p>
      </div>
    );
  }

  return (
    <video
      key={src}
      src={src}
      controls
      playsInline
      onError={handleError}
      className="w-full h-full object-contain bg-black"
    />
  );
}
