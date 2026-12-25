import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import {
  DEFAULT_BROADCAST_CONFIG,
  DEFAULT_LOGO_ASPECT,
  DEFAULT_LOGO_URL,
  DEFAULT_SOCIAL_LINKS,
  type BroadcastConfig,
  type RenderJobInfo,
  type SocialLinkItem,
  type VideoMetadata,
} from './shared/broadcast';
import { BroadcastPreview, type PreviewMode } from './components/BroadcastPreview';
import { RenderBar } from './components/RenderBar';
import { StudioSidebar, type StudioSectionId } from './components/StudioSidebar';
import { StudioSectionEditor } from './components/StudioSectionEditor';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const DRAFT_STORAGE_KEY = 'ful-insight-tv-studio-config-v5';

function loadSavedConfig(): BroadcastConfig {
  try {
    const raw =
      window.localStorage.getItem(DRAFT_STORAGE_KEY) ||
      window.localStorage.getItem('ful-insight-tv-studio-config-v4');
    if (!raw) {
      return {
        ...DEFAULT_BROADCAST_CONFIG,
        socialLinks: DEFAULT_SOCIAL_LINKS.map((item) => ({ ...item })),
      };
    }
    const parsed = JSON.parse(raw) as Partial<BroadcastConfig>;
    const hydratedLinks: SocialLinkItem[] =
      Array.isArray(parsed.socialLinks) && parsed.socialLinks.length > 0
        ? parsed.socialLinks
        : DEFAULT_SOCIAL_LINKS.map((item) =>
            item.platform === 'whatsapp'
              ? {
                  ...item,
                  handle:
                    typeof parsed.whatsappNumber === 'string'
                      ? parsed.whatsappNumber
                      : DEFAULT_BROADCAST_CONFIG.whatsappNumber,
                  enabled: Boolean(parsed.showWhatsapp),
                }
              : { ...item }
          );
    return {
      ...DEFAULT_BROADCAST_CONFIG,
      ...parsed,
      contactScale:
        typeof parsed.contactScale === 'number' && Number.isFinite(parsed.contactScale)
          ? Math.min(1.8, Math.max(0.8, parsed.contactScale))
          : DEFAULT_BROADCAST_CONFIG.contactScale,
      socialLinks: hydratedLinks,
      logoId: null,
    };
  } catch {
    return {
      ...DEFAULT_BROADCAST_CONFIG,
      socialLinks: DEFAULT_SOCIAL_LINKS.map((item) => ({ ...item })),
    };
  }
}

export default function App() {
  const [config, setConfig] = useState<BroadcastConfig>(() => loadSavedConfig());
  const [activeSection, setActiveSection] = useState<StudioSectionId>('media');
  const [maxVideoBytes, setMaxVideoBytes] = useState<number>(500 * 1024 * 1024);
  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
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
  const localBlobRef = useRef<string | null>(null);

  const clearLocalPreview = useCallback(() => {
    if (localBlobRef.current) {
      URL.revokeObjectURL(localBlobRef.current);
      localBlobRef.current = null;
    }
    setLocalPreviewUrl(null);
  }, []);

  useEffect(() => () => {
    if (localBlobRef.current) {
      URL.revokeObjectURL(localBlobRef.current);
      localBlobRef.current = null;
    }
  }, []);

  const isRendering =
    startingJob ||
    job?.status === 'queued' ||
    job?.status === 'rendering_graphics' ||
    job?.status === 'encoding';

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

  useEffect(() => {
    if (proxyPollRef.current !== null) {
      window.clearInterval(proxyPollRef.current);
      proxyPollRef.current = null;
    }
    if (!video || video.proxyStatus !== 'generating') return;

    const targetId = video.videoId;
    const pollProxy = async () => {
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
    };

    proxyPollRef.current = window.setInterval(() => {
      void pollProxy();
    }, 600);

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
      socialLinks: DEFAULT_SOCIAL_LINKS.map((item) => ({ ...item })),
      logoId: prev.logoId,
    }));
  }, []);

  const handleSelectVideo = useCallback(
    (file: File) => {
      // Immediately create a local blob URL so the user sees & can edit the video with ZERO wait
      if (localBlobRef.current) {
        URL.revokeObjectURL(localBlobRef.current);
        localBlobRef.current = null;
      }
      let nextBlobUrl: string | null = null;
      try {
        nextBlobUrl = URL.createObjectURL(file);
        localBlobRef.current = nextBlobUrl;
      } catch {
        nextBlobUrl = null;
      }
      setLocalPreviewUrl(nextBlobUrl);
      setPreviewMode('design');
      setJob(null);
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
            clearLocalPreview();
            setUploadError(payload.error || 'Could not upload the selected video file.');
          }
        } catch {
          clearLocalPreview();
          setUploadError('Server returned an unexpected response during upload.');
        }
      };

      xhr.onerror = () => {
        setUploading(false);
        clearLocalPreview();
        setUploadError('Upload failed due to a network error. Please try again.');
      };

      xhr.send(formData);
    },
    [clearLocalPreview, video]
  );

  const handleRemoveVideo = useCallback(() => {
    clearLocalPreview();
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
  }, [clearLocalPreview, stopPolling, video]);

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
      setActiveSection('media');
      document.getElementById('studio-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F5F5] text-[#0D2024]">
      {/* Sticky Broadcast Studio Header */}
      <header className="sticky top-0 z-30 bg-[#071F24] border-b border-[#B58A5A]/35">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-3 min-w-0 shrink-0">
            <img
              src={DEFAULT_LOGO_URL}
              alt="FUL Insight TV"
              className="h-7 sm:h-8 w-auto object-contain shrink-0"
            />
            <span className="hidden sm:inline-block h-5 w-px bg-white/15 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-semibold tracking-wide text-white/75 whitespace-nowrap">
              Frame Video Studio
            </span>
          </a>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              disabled={isRendering}
              onClick={handleHeaderAction}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-bold text-white bg-[#176B68] hover:bg-[#1E827E] border border-[#B58A5A]/45 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Clapperboard className="w-3.5 h-3.5" />
              {video ? 'Generate Video' : 'Upload Video'}
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Column Categorized Studio Workstation */}
      <main id="top" className="flex-1 w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[196px_minmax(340px,430px)_minmax(0,1fr)] gap-5 items-start">
          {/* Column 1: Dedicated Category Navigation Rail */}
          <StudioSidebar
            activeSection={activeSection}
            hasVideo={Boolean(video)}
            onSelect={(sec) => {
              setActiveSection(sec);
            }}
          />

          {/* Column 2: Focused Editor Panel for the Active Category */}
          <StudioSectionEditor
            activeSection={activeSection}
            config={config}
            video={video}
            localPreviewUrl={localPreviewUrl}
            uploading={uploading}
            uploadProgress={uploadProgress}
            uploadError={uploadError}
            maxVideoBytes={maxVideoBytes}
            isRendering={isRendering}
            logoPreviewUrl={logoPreviewUrl}
            logoUploading={logoUploading}
            logoError={logoError}
            onSelectSection={setActiveSection}
            onChange={handleConfigChange}
            onSelectVideo={handleSelectVideo}
            onRemoveVideo={handleRemoveVideo}
            onUploadLogo={handleUploadLogo}
            onRemoveLogo={handleRemoveLogo}
            onResetDefaults={handleResetDefaults}
          />

          {/* Column 3: Expansive Broadcast Monitor & Export Dock */}
          <div className="space-y-5 lg:sticky lg:top-[84px]">
            <BroadcastPreview
              config={config}
              video={video}
              localPreviewUrl={localPreviewUrl}
              uploading={uploading}
              uploadProgress={uploadProgress}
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

      <footer className="mt-8 border-t border-[#D4DFDF] bg-white">
        <div className="max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#546B70]">
          <span>FUL Insight TV Frame Video Engine</span>
          <span>Powered by MenMex Digital Solution Team</span>
        </div>
      </footer>

      <OfflineIndicator />
    </div>
  );
}
