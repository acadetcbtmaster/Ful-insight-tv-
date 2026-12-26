import React, { useRef, useState } from 'react';
import {
  Film,
  Image as ImageIcon,
  UploadCloud,
  RefreshCw,
  Trash2,
  AlertCircle,
  Volume2,
  VolumeX,
  Loader2,
} from 'lucide-react';
import {
  formatBytes,
  formatDuration,
  type ImageMetadata,
  type VideoMetadata,
} from '../shared/broadcast';

interface UploadPanelProps {
  embedded?: boolean;
  video: VideoMetadata | null;
  image?: ImageMetadata | null;
  localPreviewUrl?: string | null;
  localPreviewKind?: 'video' | 'image' | null;
  uploading: boolean;
  uploadProgress: number;
  uploadError: string | null;
  maxVideoBytes: number;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRemoveVideo: () => void;
}

export function UploadPanel({
  embedded = false,
  video,
  image = null,
  localPreviewUrl = null,
  localPreviewKind = null,
  uploading,
  uploadProgress,
  uploadError,
  maxVideoBytes,
  disabled,
  onSelectFile,
  onRemoveVideo,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const openPicker = () => {
    if (uploading || disabled) return;
    inputRef.current?.click();
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onSelectFile(files[0]);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const maxLabel = formatBytes(maxVideoBytes);
  const hasMedia = Boolean(video || image);
  const isImageUpload = localPreviewKind === 'image';

  return (
    <section
      id="upload"
      aria-label="Media Upload"
      className={embedded ? '' : 'bg-white border border-[#D4DFDF] rounded-xl p-5'}
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          {!embedded && (
            <h2 className="text-[15px] font-bold text-[#0D2024] tracking-tight">
              Source Media
            </h2>
          )}
          <p className={`text-xs text-[#546B70] ${embedded ? '' : 'mt-0.5'}`}>
            Videos (max {maxLabel}) &amp; Images (JPG, PNG, WebP, GIF, AVIF · max 25 MB)
          </p>
        </div>
        {hasMedia && !uploading && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openPicker}
              disabled={disabled}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B3433] bg-[#EDF4F3] hover:bg-[#DCEAE8] rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Replace
            </button>
            <button
              type="button"
              onClick={onRemoveVideo}
              disabled={disabled}
              aria-label="Remove uploaded media"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/png,image/jpeg,image/webp,image/gif,image/avif,image/tiff,.mp4,.mov,.m4v,.webm,.mkv,.avi,.3gp,.3g2,.ogv,.flv,.wmv,.ts,.mts,.m2ts,.mpg,.mpeg,.vob,.asf,.f4v,.divx,.png,.jpg,.jpeg,.webp,.gif,.avif,.tif,.tiff"
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />

      {uploading ? (
        <div className="border border-[#C6D4D4] bg-[#F7F9F9] rounded-lg p-4">
          <div className="flex items-center gap-3">
            {localPreviewUrl && (
              <div className="w-20 h-14 bg-[#071F24] rounded-md overflow-hidden shrink-0 border border-[#C6D4D4]">
                {isImageUpload ? (
                  <img
                    src={localPreviewUrl}
                    alt="Selected image preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <video
                    key={`up-${localPreviewUrl}`}
                    src={localPreviewUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#0B3433]">
                {isImageUpload
                  ? 'Preview ready · Saving image…'
                  : 'Preview ready · Uploading for export…'}
              </p>
              <p className="text-xs text-[#546B70] mt-0.5 tabular-nums">
                {uploadProgress < 100
                  ? `You can start editing now · ${uploadProgress}% transferred`
                  : isImageUpload
                    ? 'Preparing high-resolution image for export…'
                    : 'Finishing quick codec & audio check…'}
              </p>
            </div>
          </div>
          <div className="mt-3 h-2 w-full bg-[#DCE6E6] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#176B68] transition-[width] duration-150 ease-out"
              style={{ width: `${Math.max(4, uploadProgress)}%` }}
            />
          </div>
        </div>
      ) : image ? (
        <div className="border border-[#D4DFDF] bg-[#F7F9F9] rounded-lg overflow-hidden">
          <div className="flex items-start gap-3.5 p-3.5">
            <div className="w-24 h-16 bg-[#071F24] rounded-md overflow-hidden shrink-0 border border-[#C6D4D4] flex items-center justify-center">
              <img
                src={localPreviewUrl || image.previewUrl}
                alt={image.originalName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0D2024]">
                <ImageIcon className="w-4 h-4 text-[#176B68] shrink-0" />
                <span className="truncate">{image.originalName}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569] tabular-nums">
                <span>{image.width} × {image.height}</span>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span className="uppercase font-mono text-[11px]">{image.format}</span>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>{formatBytes(image.sizeBytes)}</span>
              </div>
              <p className="mt-1.5 text-[11px] font-medium text-[#176B68]">
                Image mode active · Exports crisp PNG or JPG with your broadcast frame
              </p>
            </div>
          </div>
        </div>
      ) : video ? (
        <div className="border border-[#D4DFDF] bg-[#F7F9F9] rounded-lg overflow-hidden">
          <div className="flex items-start gap-3.5 p-3.5">
            <div className="w-24 h-16 bg-[#071F24] rounded-md overflow-hidden shrink-0 border border-[#C6D4D4] flex items-center justify-center">
              {!localPreviewUrl && video.proxyStatus === 'generating' ? (
                <Loader2 className="w-5 h-5 text-white/75 animate-spin" />
              ) : (
                <video
                  key={localPreviewUrl || video.previewUrl}
                  src={localPreviewUrl || video.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0D2024]">
                <Film className="w-4 h-4 text-[#176B68] shrink-0" />
                <span className="truncate">{video.originalName}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569] tabular-nums">
                <span>{video.width} × {video.height}</span>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>{video.durationEstimated ? 'Auto duration' : formatDuration(video.durationSec)}</span>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>{video.fps} fps</span>
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span>{formatBytes(video.sizeBytes)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526077]">
                <span className="uppercase font-mono text-[11px]">{video.videoCodec}</span>
                {video.rotation !== 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                    <span>Rotated {video.rotation}° (auto-corrected)</span>
                  </>
                )}
                {video.isHdr && (
                  <>
                    <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                    <span>HDR (tone-mapped to SDR)</span>
                  </>
                )}
                {video.isInterlaced && (
                  <>
                    <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                    <span>Interlaced (deinterlaced)</span>
                  </>
                )}
                <span aria-hidden="true" className="text-[#94A3B8]">·</span>
                <span className="inline-flex items-center gap-1">
                  {video.hasAudio ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#0F766E]" />
                      {video.audioCodec ? `${video.audioCodec.toUpperCase()} audio` : 'Audio detected'}
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-[#64748B]" />
                      Silent video
                    </>
                  )}
                </span>
              </div>
              {video.proxyStatus === 'generating' && (
                <p className="mt-2 text-[11px] font-medium text-[#0B1F4D]">
                  Converting browser preview for this format · Original quality is preserved for export
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={openPicker}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) handleFiles(e.dataTransfer.files);
          }}
          className={`w-full border-2 border-dashed rounded-lg px-5 py-8 text-center transition-colors cursor-pointer ${
            dragging
              ? 'border-[#B58A5A] bg-[#FBF7F1]'
              : 'border-[#C6D4D4] bg-[#F7F9F9] hover:border-[#176B68] hover:bg-[#EFF5F4]'
          }`}
        >
          <div className="w-11 h-11 mx-auto rounded-lg bg-[#176B68]/10 text-[#176B68] flex items-center justify-center mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-[#0D2024]">
            Click to upload or drag a video or image
          </p>
          <p className="text-xs text-[#546B70] mt-1">
            MP4, MOV, MKV, WebM, AVI &amp; JPG, PNG, WebP, GIF, AVIF
          </p>
        </button>
      )}

      {uploadError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}
    </section>
  );
}
