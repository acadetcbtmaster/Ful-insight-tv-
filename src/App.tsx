import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import {
  DEFAULT_BROADCAST_CONFIG,
  DEFAULT_LOGO_ASPECT,
  type BroadcastConfig,
  type RenderJobInfo,
  type VideoMetadata,
} from './shared/broadcast';
import { UploadPanel } from './components/UploadPanel';
import { CustomizationPanel } from './components/CustomizationPanel';
import { BroadcastPreview, type PreviewMode } from './components/BroadcastPreview';
import { RenderBar } from './components/RenderBar';

const DRAFT_STORAGE_KEY = 'ful-insight-tv-studio-config-v4';

function loadSavedConfig(): BroadcastConfig {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BROADCAST_CONFIG };
    const parsed = JSON.parse(raw) as Partial<BroadcastConfig>;
    return {
      ...DEFAULT_BROADCAST_CONFIG,
      ...parsed,
      logoId: null,
    };
  } catch {
    return { ...DEFAULT_BROADCAST_CONFIG };
  }
}

export default function App() {
  const [config, setConfig] = useState<BroadcastConfig>(() => loadSavedConfig());
  const [maxVideoBytes, setMaxVideoBytes] = useState<number>(500 * 1024 * 1024);
  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [logoAspect, setLogoAspect] = useState<number>(DEFAULT_LOGO_ASPECT);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);

  const [job, setJob] = useState<RenderJobInfo | null>(null);
  const [recentJobs, setRecentJobs] = useState<RenderJobInfo[]>([]);
  const [startingJob, setStartingJob] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('design');

  const pollTimerRef = useRef<number | null>(null);
  const proxyPollRef = useRef<number | null>(null);

  const isRendering =
    startingJob ||
    job?.status === 'queued' ||
    job?.status === 'rendering_graphics' ||
    job?.status === 'encoding';

  // Fetch real server upload limits and recent persisted exports on boot
  const fetchRecentJobs = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs');
      if (!res.ok) return;
      const data = (await res.json()) as { jobs?: RenderJobInfo[] };
      if (Array.isArray(data.jobs)) {
        setRecentJobs(data.jobs);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { maxVideoBytes?: number } | null) => {
        if (d?.maxVideoBytes && d.maxVideoBytes > 0) {
          setMaxVideoBytes(d.maxVideoBytes);
        }
      })
      .catch(() => {});
    void fetchRecentJobs();
  }, [fetchRecentJobs]);

  // Poll video proxy status when non-native codecs/containers are generating a browser preview proxy
  useEffect(() => {
    if (proxyPollRef.current !== null) {
      window.clearInterval(proxyPollRef.current);
      proxyPollRef.current = null;
    }
    if (!video || video.proxyStatus !== 'generating') return;

    const targetId = video.videoId;
    proxyPollRef.current = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/upload/${targetId}`);
        if (!res.ok) return;
        const updated = (await res.json()) as VideoMetadata;
        setVideo((prev) => (prev && prev.videoId === targetId ? updated : prev));
        if (updated.proxyStatus !== 'generating' && proxyPollRef.current !== null) {
          window.clearInterval(proxyPollRef.current);
          proxyPollRef.current = null;
        }
      } catch {
        // Retry next interval
      }
    }, 1500);

    return () => {
      if (proxyPollRef.current !== null) {
        window.clearInterval(proxyPollRef.current);
        proxyPollRef.current = null;
      }
    };
  }, [video?.videoId, video?.proxyStatus]);

  useEffect(() => {
    try {
      const { logoId: _skip, ...persistable } = config;
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore storage quota issues
    }
  }, [config]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const pollJobStatus = useCallback(
    (jobId: string) => {
      stopPolling();

      const tick = async () => {
        try {
          const res = await fetch(`/api/jobs/${jobId}`);
          const data = (await res.json()) as RenderJobInfo & { error?: string };
          if (!res.ok) {
            stopPolling();
            setRenderError(data.error || 'Lost track of the rendering job.');
            return;
          }
          setJob(data);
          if (data.status === 'completed') {
            stopPolling();
            setPreviewMode('output');
            void fetchRecentJobs();
          } else if (data.status === 'failed' || data.status === 'cancelled') {
            stopPolling();
            if (data.status === 'failed') {
              setRenderError(data.errorMessage || 'Video processing failed.');
            }
          }
        } catch {
          // Transient poll hiccup; retry on next tick
        }
      };

      void tick();
      pollTimerRef.current = window.setInterval(() => {
        void tick();
      }, 650);
    },
    [fetchRecentJobs, stopPolling]
  );

  const handleConfigChange = useCallback((patch: Partial<BroadcastConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetDefaults = useCallback(() => {
    setConfig((prev) => ({
      ...DEFAULT_BROADCAST_CONFIG,
      logoId: prev.logoId,
    }));
  }, []);

  const handleSelectVideo = useCallback(
    (file: File) => {
      setUploadError(null);
      setRenderError(null);
      setUploading(true);
      setUploadProgress(0);

      const previousVideoId = video?.videoId ?? null;
      const formData = new FormData();
      formData.append('video', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        setUploading(false);
        try {
          const payload = JSON.parse(xhr.responseText || '{}') as VideoMetadata & { error?: string };
          if (xhr.status >= 200 && xhr.status < 300 && payload.videoId) {
            if (previousVideoId) {
              void fetch(`/api/upload/${previousVideoId}`, { method: 'DELETE' }).catch(() => {});
            }
            setVideo(payload);
            setJob(null);
            setPreviewMode('design');
            setUploadProgress(100);
          } else {
            setUploadError(payload.error || 'Could not upload the selected video file.');
          }
        } catch {
          setUploadError('Server returned an unexpected response during upload.');
        }
      };

      xhr.onerror = () => {
        setUploading(false);
        setUploadError('Upload failed due to a network error. Please try again.');
      };

      xhr.send(formData);
    },
    [video]
  );

  const handleRemoveVideo = useCallback(() => {
    if (!video) return;
    const id = video.videoId;
    stopPolling();
    setVideo(null);
    setJob(null);
    setRenderError(null);
    setUploadError(null);
    setUploadProgress(0);
    setPreviewMode('design');
    void fetch(`/api/upload/${id}`, { method: 'DELETE' }).catch(() => {});
  }, [stopPolling, video]);

  const handleUploadLogo = useCallback(
    async (file: File) => {
      setLogoError(null);
      setLogoUploading(true);
      const prevLogoId = config.logoId;
      try {
        const formData = new FormData();
        formData.append('logo', file);
        const res = await fetch('/api/logo', { method: 'POST', body: formData });
        const data = (await res.json()) as { logoId?: string; url?: string; aspect?: number; error?: string };
        if (!res.ok || !data.logoId || !data.url) {
          setLogoError(data.error || 'Failed to upload logo image.');
          return;
        }
        if (prevLogoId) {
          void fetch(`/api/logo/${prevLogoId}`, { method: 'DELETE' }).catch(() => {});
        }
        setConfig((prev) => ({ ...prev, logoId: data.logoId ?? null }));
        setLogoAspect(typeof data.aspect === 'number' && data.aspect > 0 ? data.aspect : 1);
        setLogoPreviewUrl(data.url);
      } catch {
        setLogoError('Could not upload logo due to a network error.');
      } finally {
        setLogoUploading(false);
      }
    },
    [config.logoId]
  );

  const handleRemoveLogo = useCallback(() => {
    const id = config.logoId;
    setConfig((prev) => ({ ...prev, logoId: null }));
    setLogoPreviewUrl(null);
    setLogoAspect(DEFAULT_LOGO_ASPECT);
    setLogoError(null);
    if (id) {
      void fetch(`/api/logo/${id}`, { method: 'DELETE' }).catch(() => {});
    }
  }, [config.logoId]);

  const handleGenerate = useCallback(async () => {
    if (!video || isRendering) return;
    setRenderError(null);
    setStartingJob(true);
    setPreviewMode('design');

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId: video.videoId, config }),
      });
      const data = (await res.json()) as RenderJobInfo & { error?: string };
      if (!res.ok || !data.jobId) {
        setRenderError(data.error || 'Could not start video generation.');
        return;
      }
      setJob(data);
      pollJobStatus(data.jobId);
    } catch {
      setRenderError('Network error while starting video generation. Please try again.');
    } finally {
      setStartingJob(false);
    }
  }, [config, isRendering, pollJobStatus, video]);

  const handleCancel = useCallback(async () => {
    if (!job?.jobId) return;
    stopPolling();
    try {
      const res = await fetch(`/api/jobs/${job.jobId}/cancel`, { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as RenderJobInfo;
        setJob(data);
      }
    } catch {
      // Ignore network hiccup on cancel
    }
  }, [job?.jobId, stopPolling]);

  const handleSelectRecentJob = useCallback((selected: RenderJobInfo) => {
    setJob(selected);
    setRenderError(null);
    setPreviewMode('output');
    document.getElementById('preview')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, []);

  const handleDeleteRecentJob = useCallback(
    async (jobId: string) => {
      try {
        await fetch(`/api/jobs/${jobId}`, { method: 'DELETE' });
        setRecentJobs((prev) => prev.filter((item) => item.jobId !== jobId));
        if (job?.jobId === jobId) {
          setJob(null);
          setPreviewMode('design');
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [job?.jobId]
  );

  const handleHeaderAction = () => {
    if (video && !isRendering) {
      void handleGenerate();
      document.getElementById('export')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
      document.getElementById('upload')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F5F5] text-[#0D2024]">
      <header className="bg-[#071F24] border-b border-[#B58A5A]/35">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-white font-display whitespace-nowrap shrink-0"
          >
            FUL Insight <span className="text-[#B58A5A]">TV</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/75">
            <a href="#upload" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Upload
            </a>
            <a href="#customize" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Customize
            </a>
            <a href="#preview" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Preview
            </a>
            <a href="#export" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Export
            </a>
          </nav>

          <button
            type="button"
            disabled={isRendering}
            onClick={handleHeaderAction}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#176B68] hover:bg-[#1E827E] border border-[#B58A5A]/45 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Clapperboard className="w-3.5 h-3.5" />
            {video ? 'Generate Video' : 'Upload Video'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#0D2024] font-display">
              FUL Insight TV Frame Video Engine
            </h1>
            <p className="text-sm text-[#546B70] mt-1">
              Powered by MenMex Digital Solution Team · General, Episode &amp; Breaking News broadcast MP4 exports
            </p>
          </div>
          <div className="text-xs text-[#546B70] tabular-nums whitespace-nowrap">
            H.264 MP4 · AAC Audio{config.showWhatsapp && config.whatsappNumber ? ` · WhatsApp ${config.whatsappNumber}` : ''}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 xl:col-span-4 space-y-5">
            <UploadPanel
              video={video}
              uploading={uploading}
              uploadProgress={uploadProgress}
              uploadError={uploadError}
              maxVideoBytes={maxVideoBytes}
              disabled={isRendering}
              onSelectFile={handleSelectVideo}
              onRemoveVideo={handleRemoveVideo}
            />

            <CustomizationPanel
              config={config}
              logoPreviewUrl={logoPreviewUrl}
              logoUploading={logoUploading}
              logoError={logoError}
              onChange={handleConfigChange}
              onUploadLogo={handleUploadLogo}
              onRemoveLogo={handleRemoveLogo}
              onResetDefaults={handleResetDefaults}
            />
          </div>

          <div className="lg:col-span-7 xl:col-span-8 space-y-5 lg:sticky lg:top-6">
            <BroadcastPreview
              config={config}
              video={video}
              logoPreviewUrl={logoPreviewUrl}
              logoAspect={logoAspect}
              previewMode={previewMode}
              completedJob={job?.status === 'completed' ? job : null}
              onChangeMode={setPreviewMode}
            />

            <RenderBar
              video={video}
              job={job}
              recentJobs={recentJobs}
              quality={config.quality}
              starting={startingJob}
              error={renderError}
              onGenerate={() => void handleGenerate()}
              onCancel={() => void handleCancel()}
              onSelectRecentJob={handleSelectRecentJob}
              onDeleteRecentJob={(id) => void handleDeleteRecentJob(id)}
            />
          </div>
        </div>
      </main>

      <footer className="mt-10 border-t border-[#D4DFDF] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#546B70]">
          <span>FUL Insight TV Frame Video Engine</span>
          <span>Powered by MenMex Digital Solution Team</span>
        </div>
      </footer>
    </div>
  );
}
