import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Image as ImageIcon,
  Download,
  Square,
  AlertCircle,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Play,
  Trash2,
  Share2,
} from 'lucide-react';
import {
  OUTPUT_QUALITY_PROFILES,
  formatBytes,
  formatDuration,
  type ImageMetadata,
  type ImageOutputFormat,
  type OutputQualityId,
  type RenderJobInfo,
  type VideoMetadata,
} from '../shared/broadcast';
import {
  canShareMediaFile,
  fetchVerifiedMediaBlob,
  shareMediaFile,
  triggerBlobSave,
  type VerifiedMediaFormat,
} from '../utils/downloadVideo';

interface RenderBarProps {
  video: VideoMetadata | null;
  image?: ImageMetadata | null;
  imageFormat?: ImageOutputFormat;
  job: RenderJobInfo | null;
  recentJobs: RenderJobInfo[];
  quality: OutputQualityId;
  starting: boolean;
  error: string | null;
  onGenerate: () => void;
  onChangeImageFormat?: (fmt: ImageOutputFormat) => void;
  onCancel: () => void;
  onSelectRecentJob: (selected: RenderJobInfo) => void;
  onDeleteRecentJob: (jobId: string) => void;
  onJobBlobReady?: (jobId: string | null, blobUrl: string | null) => void;
}

function getJobFormat(target: RenderJobInfo): VerifiedMediaFormat {
  if (target.mediaType === 'image') {
    return target.outputFormat === 'jpg' ? 'jpg' : 'png';
  }
  return 'mp4';
}

export function RenderBar({
  video,
  image = null,
  imageFormat = 'png',
  job,
  recentJobs,
  quality,
  starting,
  error,
  onGenerate,
  onChangeImageFormat,
  onCancel,
  onSelectRecentJob,
  onDeleteRecentJob,
  onJobBlobReady,
}: RenderBarProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [downloadSpeedMb, setDownloadSpeedMb] = useState<number | null>(null);
  const [cachedReadyId, setCachedReadyId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const cachedBlobRef = useRef<{
    jobId: string;
    blob: Blob;
    url: string;
    fileName: string;
    mimeType: string;
  } | null>(null);
  const inflightRef = useRef<{
    jobId: string;
    promise: Promise<{ jobId: string; blob: Blob; url: string; fileName: string; mimeType: string }>;
  } | null>(null);
  const activeProgressJobRef = useRef<string | null>(null);

  const isImageMode = Boolean(image && !video);
  const supportsShare = useMemo(
    () => canShareMediaFile(isImageMode ? imageFormat : 'mp4'),
    [isImageMode, imageFormat]
  );

  useEffect(() => {
    return () => {
      if (cachedBlobRef.current) {
        URL.revokeObjectURL(cachedBlobRef.current.url);
        cachedBlobRef.current = null;
      }
    };
  }, []);

  const isBusy =
    starting ||
    job?.status === 'queued' ||
    job?.status === 'rendering_graphics' ||
    job?.status === 'encoding';

  const isCompleted = job?.status === 'completed' && Boolean(job.downloadUrl);
  const completedIsImage = job?.mediaType === 'image';
  const progressValue = Math.max(0, Math.min(100, job?.progress ?? 0));
  const qualityProfile = OUTPUT_QUALITY_PROFILES[quality] || OUTPUT_QUALITY_PROFILES['fhd-1080'];
  const hasSourceMedia = Boolean(video || image);

  const getOrFetchBlob = async (target: RenderJobInfo, showProgress: boolean) => {
    if (!target.downloadUrl) {
      throw new Error('Download URL is not available yet.');
    }
    if (showProgress) {
      activeProgressJobRef.current = target.jobId;
    }
    const fmt = getJobFormat(target);
    const fileName = target.outputFileName || `FUL-Insight-TV.${fmt}`;
    if (cachedBlobRef.current && cachedBlobRef.current.jobId === target.jobId) {
      return cachedBlobRef.current;
    }
    if (inflightRef.current && inflightRef.current.jobId === target.jobId) {
      return inflightRef.current.promise;
    }
    const promise = fetchVerifiedMediaBlob(target.downloadUrl, fileName, fmt, (pct, mbPerSec) => {
      if (activeProgressJobRef.current === target.jobId) {
        setDownloadPercent(pct);
        setDownloadSpeedMb(mbPerSec ?? null);
      }
    })
      .then((fetched) => {
        if (cachedBlobRef.current && cachedBlobRef.current.jobId !== target.jobId) {
          URL.revokeObjectURL(cachedBlobRef.current.url);
        }
        const entry = { jobId: target.jobId, ...fetched };
        cachedBlobRef.current = entry;
        setCachedReadyId(target.jobId);
        onJobBlobReady?.(target.jobId, entry.url);
        return entry;
      })
      .finally(() => {
        if (inflightRef.current?.jobId === target.jobId) {
          inflightRef.current = null;
        }
        if (activeProgressJobRef.current === target.jobId) {
          activeProgressJobRef.current = null;
        }
      });

    inflightRef.current = { jobId: target.jobId, promise };
    return promise;
  };

  // Silently pre-warm completed exports <= 60 MB so Download / Share saves instantaneously
  useEffect(() => {
    if (!job || job.status !== 'completed' || !job.downloadUrl) return;
    if (job.outputSizeBytes && job.outputSizeBytes > 60 * 1024 * 1024) return;
    if (cachedBlobRef.current?.jobId === job.jobId) {
      setCachedReadyId(job.jobId);
      onJobBlobReady?.(job.jobId, cachedBlobRef.current.url);
      return;
    }
    if (inflightRef.current?.jobId === job.jobId) return;
    void getOrFetchBlob(job, false).catch(() => {
      // Ignore silent prefetch errors; manual click will retry with clear feedback
    });
  }, [job?.jobId, job?.status, job?.downloadUrl, job?.outputSizeBytes]);

  const handleVerifiedDownload = async (target: RenderJobInfo) => {
    setDownloadError(null);
    setDownloadSuccess(null);
    setDownloadingId(target.jobId);
    setDownloadPercent(cachedBlobRef.current?.jobId === target.jobId ? 100 : 0);
    setDownloadSpeedMb(null);
    try {
      const fmt = getJobFormat(target).toUpperCase();
      const entry = await getOrFetchBlob(target, true);
      triggerBlobSave(entry.url, entry.fileName);
      setDownloadSuccess(`Saved verified ${fmt} (${formatBytes(entry.blob.size)}): ${entry.fileName}`);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Could not download the file. Please try again.'
      );
    } finally {
      setDownloadingId(null);
      setDownloadPercent(null);
      setDownloadSpeedMb(null);
    }
  };

  const handleShareMedia = async (target: RenderJobInfo) => {
    setDownloadError(null);
    setDownloadSuccess(null);
    setDownloadingId(target.jobId);
    setDownloadPercent(cachedBlobRef.current?.jobId === target.jobId ? 100 : 0);
    setDownloadSpeedMb(null);
    try {
      const entry = await getOrFetchBlob(target, true);
      const shared = await shareMediaFile(
        entry.blob,
        entry.fileName,
        target.mediaType === 'image' ? 'FUL Insight TV Image' : 'FUL Insight TV Video',
        entry.mimeType
      );
      if (!shared) {
        triggerBlobSave(entry.url, entry.fileName);
      }
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setDownloadError(err.message || 'Could not share the file.');
      }
    } finally {
      setDownloadingId(null);
      setDownloadPercent(null);
      setDownloadSpeedMb(null);
    }
  };

  return (
    <div id="export" className="bg-white border border-[#D4DFDF] rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-[#0D2024] tracking-tight">
            {isImageMode ? 'Export Broadcast Image' : 'Export Broadcast MP4'}
          </h3>
          <p className="text-xs text-[#546B70] mt-0.5 tabular-nums">
            {isImageMode
              ? `${qualityProfile.shortLabel} · High-resolution ${imageFormat.toUpperCase()} frame output`
              : `${qualityProfile.shortLabel} · H.264 High Profile · ${qualityProfile.audioBitrate} stereo AAC`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isImageMode && !isBusy && onChangeImageFormat && (
            <div className="inline-flex items-center p-1 bg-[#EFF3F3] rounded-lg" role="group" aria-label="Image output format">
              {(['png', 'jpg'] as ImageOutputFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onChangeImageFormat(fmt)}
                  className={`px-2.5 py-1.5 text-[11px] font-bold uppercase rounded-md transition-colors cursor-pointer ${
                    imageFormat === fmt
                      ? 'bg-white text-[#0B3433] shadow-sm'
                      : 'text-[#475E63] hover:text-[#0D2024]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          )}

          {isBusy ? (
            isImageMode ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#176B68]/80 rounded-lg cursor-wait whitespace-nowrap"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Image…
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current" />
                Cancel
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={!hasSourceMedia}
              onClick={onGenerate}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#176B68] hover:bg-[#125653] rounded-lg transition-colors cursor-pointer disabled:bg-[#93A6A9] disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isImageMode ? (
                <>
                  <ImageIcon className="w-4 h-4" />
                  {isCompleted && completedIsImage ? 'Regenerate Image' : 'Generate TV Image'}
                </>
              ) : (
                <>
                  <Clapperboard className="w-4 h-4" />
                  {isCompleted && !completedIsImage ? 'Regenerate TV Video' : 'Generate TV Video'}
                </>
              )}
            </button>
          )}

          {isCompleted && job && (
            <>
              <button
                type="button"
                disabled={downloadingId !== null}
                onClick={() => void handleVerifiedDownload(job)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#0B3433] hover:bg-[#072424] rounded-lg transition-colors cursor-pointer disabled:opacity-65 whitespace-nowrap"
              >
                {downloadingId === job.jobId ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {downloadPercent !== null
                      ? downloadSpeedMb && downloadSpeedMb >= 0.1
                        ? `Saving ${downloadPercent}% · ${downloadSpeedMb.toFixed(1)} MB/s`
                        : `Saving ${downloadPercent}%…`
                      : 'Preparing…'}
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    {cachedReadyId === job.jobId
                      ? 'Download Instant'
                      : completedIsImage
                        ? 'Download Image'
                        : 'Download Video'}
                  </>
                )}
              </button>

              {supportsShare && (
                <button
                  type="button"
                  disabled={downloadingId !== null}
                  onClick={() => void handleShareMedia(job)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B3433] bg-[#EDF4F3] hover:bg-[#DCEAE8] rounded-lg transition-colors cursor-pointer disabled:opacity-65 whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" />
                  Save / Share
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isBusy && !isImageMode && (
        <div className="rounded-lg border border-[#D4DFDF] bg-[#F7F9F9] p-4">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-[#0B3433]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {job?.stageLabel || 'Initializing video engine…'}
            </span>
            <span className="font-mono font-bold text-[#0B3433] tabular-nums">
              {video?.durationEstimated ? 'Processing' : `${progressValue}%`}
            </span>
          </div>
          <div className="mt-2.5 h-2.5 w-full bg-[#DCE6E6] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#176B68] transition-[width] duration-300 ease-out"
              style={{ width: `${Math.max(4, progressValue)}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#475569] font-mono tabular-nums">
            <span>
              {video?.durationEstimated
                ? `${formatDuration(job?.currentTimeSec ?? 0)} processed`
                : `${formatDuration(job?.currentTimeSec ?? 0)} / ${formatDuration(job?.durationSec ?? video?.durationSec ?? 0)}`}
            </span>
            {job?.speed && (
              <>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>Speed {job.speed}</span>
              </>
            )}
            {!video?.durationEstimated && typeof job?.etaSec === 'number' && job.etaSec > 0 && (
              <>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>~{job.etaSec}s remaining</span>
              </>
            )}
          </div>
        </div>
      )}

      {isCompleted && !isBusy && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs text-[#166534]">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {completedIsImage
                ? `Final ${(job.outputFormat || 'png').toUpperCase()} broadcast image ready to preview and download`
                : 'Final broadcast MP4 ready for playback and download'}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[#15803D]">
            {job.width} × {job.height}
            {!completedIsImage ? ` · ${job.fps} fps` : ` · ${(job.outputFormat || 'png').toUpperCase()}`}
            {job.outputSizeBytes ? ` · ${formatBytes(job.outputSizeBytes)}` : ''}
          </div>
        </div>
      )}

      {downloadSuccess && !downloadError && (
        <div className="flex items-start gap-2 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-2.5 text-xs text-[#0C4A6E]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {isCompleted && !isBusy && job?.warningMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#92400E]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{job.warningMessage}</span>
        </div>
      )}

      {job?.status === 'cancelled' && !isBusy && (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#475E63]">
          Generation was cancelled. Adjust your settings and try again when ready.
        </div>
      )}

      {(error || downloadError || job?.status === 'failed') && !isBusy && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{downloadError || error || job?.errorMessage || 'Processing failed. Please try again.'}</span>
        </div>
      )}

      {recentJobs.length > 0 && (
        <div className="pt-3 border-t border-[#E3EBEB]">
          <div className="text-xs font-semibold text-[#2C4449] mb-2.5">
            Recent Exports
          </div>
          <div className="divide-y divide-[#EBF0F0] border border-[#D4DFDF] rounded-lg overflow-hidden">
            {recentJobs.slice(0, 5).map((item) => {
              const active = job?.jobId === item.jobId;
              const isDl = downloadingId === item.jobId;
              const itemIsImg = item.mediaType === 'image';
              const badgeLabel = itemIsImg
                ? (item.outputFormat || 'png').toUpperCase()
                : 'MP4';
              return (
                <div
                  key={item.jobId}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                    active ? 'bg-[#EDF4F3]' : 'bg-white hover:bg-[#F7F9F9]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#0D2024] truncate">
                      {item.outputFileName || `FUL-Insight-TV.${badgeLabel.toLowerCase()}`}
                    </div>
                    <div className="text-[11px] text-[#546B70] font-mono tabular-nums mt-0.5">
                      {item.width} × {item.height}
                      {itemIsImg
                        ? ` · ${badgeLabel}`
                        : ` · ${item.fps} fps · ${formatDuration(item.durationSec)}`}
                      {item.outputSizeBytes ? ` · ${formatBytes(item.outputSizeBytes)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectRecentJob(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B3433] bg-white border border-[#C6D4D4] hover:bg-[#EFF3F3] rounded-md transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Preview
                    </button>
                    {item.downloadUrl && (
                      <button
                        type="button"
                        disabled={downloadingId !== null}
                        onClick={() => void handleVerifiedDownload(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B3433] hover:bg-[#072424] rounded-md transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isDl ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                        {badgeLabel}
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Delete export"
                      onClick={() => {
                        if (cachedBlobRef.current?.jobId === item.jobId) {
                          URL.revokeObjectURL(cachedBlobRef.current.url);
                          cachedBlobRef.current = null;
                          setCachedReadyId((prev) => (prev === item.jobId ? null : prev));
                          onJobBlobReady?.(null, null);
                        }
                        onDeleteRecentJob(item.jobId);
                      }}
                      className="p-1.5 text-[#64748B] hover:text-[#B91C1C] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
