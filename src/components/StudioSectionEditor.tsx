import React, { useRef } from 'react';
import {
  ImagePlus,
  RotateCcw,
  Trash2,
  AlertCircle,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
} from 'lucide-react';
import {
  ASPECT_RATIO_META,
  BRAND_COLORS,
  BROADCAST_MODES,
  DEFAULT_LOGO_URL,
  DEFAULT_SOCIAL_LINKS,
  FRAME_DESIGNS,
  OUTPUT_QUALITY_PROFILES,
  SOCIAL_PLATFORM_META,
  SOCIAL_PLATFORM_ORDER,
  getActiveSocialLinks,
  getOutputDimensions,
  type AspectRatioId,
  type AudioModeId,
  type BroadcastConfig,
  type BroadcastMode,
  type FrameDesignId,
  type ImageMetadata,
  type ImageOutputFormat,
  type LowerThirdPosition,
  type OutputQualityId,
  type SocialLinkItem,
  type SocialPlatformId,
  type TargetFpsId,
  type TextSizeId,
  type TickerSpeedId,
  type VideoFitMode,
  type VideoMetadata,
} from '../shared/broadcast';
import { UploadPanel } from './UploadPanel';
import { STUDIO_SECTIONS, type StudioSectionId } from './StudioSidebar';
import { SocialBrandIcon } from './SocialBrandIcon';

interface StudioSectionEditorProps {
  activeSection: StudioSectionId;
  config: BroadcastConfig;
  video: VideoMetadata | null;
  image?: ImageMetadata | null;
  localPreviewUrl?: string | null;
  localPreviewKind?: 'video' | 'image' | null;
  imageFormat?: ImageOutputFormat;
  uploading: boolean;
  uploadProgress: number;
  uploadError: string | null;
  maxVideoBytes: number;
  isRendering: boolean;
  logoPreviewUrl: string | null;
  logoUploading: boolean;
  logoError: string | null;
  onSelectSection: (id: StudioSectionId) => void;
  onChange: (patch: Partial<BroadcastConfig>) => void;
  onChangeImageFormat?: (fmt: ImageOutputFormat) => void;
  onSelectVideo: (file: File) => void;
  onRemoveVideo: () => void;
  onUploadLogo: (file: File) => void;
  onRemoveLogo: () => void;
  onResetDefaults: () => void;
}

const COLOR_PRESETS: Array<{
  name: string;
  desc: string;
  primary: string;
  secondary: string;
  accent: string;
  frameBg: string;
  breakingAccent: string;
  textColor: string;
}> = [
  {
    name: 'FUL Petrol & Gold',
    desc: 'Official permanent identity',
    primary: BRAND_COLORS.primaryTeal,
    secondary: BRAND_COLORS.footerTealGreen,
    accent: BRAND_COLORS.mutedGold,
    frameBg: BRAND_COLORS.darkTealBase,
    breakingAccent: BRAND_COLORS.breakingRed,
    textColor: BRAND_COLORS.white,
  },
  {
    name: 'Deep Forest Gold',
    desc: 'Documentary & cultural series',
    primary: '#14534C',
    secondary: '#092B28',
    accent: '#C49A6C',
    frameBg: '#061A1A',
    breakingAccent: '#B91C1C',
    textColor: '#FFFFFF',
  },
  {
    name: 'Obsidian & Gold',
    desc: 'Cinema & interviews',
    primary: '#1C2E33',
    secondary: '#0F1C20',
    accent: '#B58A5A',
    frameBg: '#091114',
    breakingAccent: '#B91C1C',
    textColor: '#FFFFFF',
  },
  {
    name: 'Teal Studio Slate',
    desc: 'Clean contemporary studio',
    primary: '#1B5E63',
    secondary: '#0B2F36',
    accent: '#D4B07A',
    frameBg: '#081D24',
    breakingAccent: '#C8102E',
    textColor: '#FFFFFF',
  },
];

const SECTION_DESCRIPTIONS: Record<StudioSectionId, { title: string; subtitle: string }> = {
  media: {
    title: 'Source Video',
    subtitle: 'Upload any video from your phone or computer. Originals are never stretched.',
  },
  mode: {
    title: 'Broadcast Mode',
    subtitle: 'Pick the visual presentation style for this video without losing your media or settings.',
  },
  logo: {
    title: 'Logo & Watermark',
    subtitle: 'Manage the official transparent FUL Insight TV logo, position, size, and opacity.',
  },
  titles: {
    title: 'Titles & Lower-Third',
    subtitle: 'Edit your video title, series episode details, or hide all text for a clean video.',
  },
  contact: {
    title: 'Branding & Contact',
    subtitle: 'Control the optional bottom station strip and WhatsApp contact display.',
  },
  ticker: {
    title: 'Scrolling Ticker',
    subtitle: 'Optionally add a smooth scrolling message bar along the bottom edge.',
  },
  frame: {
    title: 'Frame & Aspect Ratio',
    subtitle: 'Choose frame styling, output dimensions, framing mode, and text positioning.',
  },
  colors: {
    title: 'Brand Color System',
    subtitle: 'Deep Petrol Teal, Muted Gold, and Dark Teal defaults — fully customizable anytime.',
  },
  export: {
    title: 'Export Quality & Audio',
    subtitle: 'Set final MP4 resolution, frame rate, and voice/audio processing before rendering.',
  },
};

export function StudioSectionEditor({
  activeSection,
  config,
  video,
  image = null,
  localPreviewUrl,
  localPreviewKind = null,
  imageFormat = 'png',
  uploading,
  uploadProgress,
  uploadError,
  maxVideoBytes,
  isRendering,
  logoPreviewUrl,
  logoUploading,
  logoError,
  onSelectSection,
  onChange,
  onChangeImageFormat,
  onSelectVideo,
  onRemoveVideo,
  onUploadLogo,
  onRemoveLogo,
  onResetDefaults,
}: StudioSectionEditorProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const currentIdx = STUDIO_SECTIONS.findIndex((s) => s.id === activeSection);
  const prevSection = currentIdx > 0 ? STUDIO_SECTIONS[currentIdx - 1] : null;
  const nextSection = currentIdx < STUDIO_SECTIONS.length - 1 ? STUDIO_SECTIONS[currentIdx + 1] : null;
  const meta = SECTION_DESCRIPTIONS[activeSection];

  const isBreaking = config.broadcastMode === 'breaking';
  const isEpisode = config.broadcastMode === 'episode';
  const isLogoOnly =
    !config.showLowerThird &&
    !config.showBottomBranding &&
    getActiveSocialLinks(config).length === 0 &&
    !config.tickerEnabled;

  const handleModeSwitch = (mode: BroadcastMode) => {
    if (mode === 'breaking') {
      onChange({
        broadcastMode: 'breaking',
        breakingNewsEnabled: true,
        showLowerThird: true,
      });
    } else if (mode === 'episode') {
      onChange({
        broadcastMode: 'episode',
        breakingNewsEnabled: false,
        showLowerThird: true,
      });
    } else {
      onChange({
        broadcastMode: 'general',
        breakingNewsEnabled: false,
      });
    }
  };

  const handleToggleCleanVideoOnly = () => {
    if (isLogoOnly) {
      onChange({ showLowerThird: true, showBottomBranding: true });
    } else {
      const currentLinks = Array.isArray(config.socialLinks) ? config.socialLinks : [];
      onChange({
        showLowerThird: false,
        showBottomBranding: false,
        showWhatsapp: false,
        socialLinks: currentLinks.map((item) => ({ ...item, enabled: false })),
        tickerEnabled: false,
        breakingNewsEnabled: false,
      });
    }
  };

  const inputCls =
    'w-full rounded-lg border border-[#C6D4D4] bg-white px-3 py-2.5 text-sm text-[#0D2024] placeholder:text-[#89A0A3] focus:border-[#176B68] focus:outline-none focus:ring-2 focus:ring-[#176B68]/15 transition-colors';
  const labelCls = 'block text-xs font-semibold text-[#2C4449] mb-1.5';

  return (
    <section
      id="studio-editor"
      className="bg-white border border-[#D4DFDF] rounded-xl overflow-hidden flex flex-col"
    >
      {/* Dedicated Section Header */}
      <div className="px-5 py-4 border-b border-[#E3EBEB] bg-[#F8FAFA] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-semibold text-[#176B68] tabular-nums">
              0{currentIdx + 1} / 0{STUDIO_SECTIONS.length}
            </span>
            <h2 className="text-[16px] font-bold text-[#0D2024] tracking-tight truncate">
              {meta.title}
            </h2>
          </div>
          <p className="text-xs text-[#546B70] mt-1 leading-relaxed">{meta.subtitle}</p>
        </div>
        {activeSection !== 'media' && (
          <button
            type="button"
            onClick={onResetDefaults}
            title="Reset all broadcast settings to defaults"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#475E63] hover:text-[#0D2024] bg-white border border-[#D4DFDF] hover:bg-[#EFF3F3] rounded-md transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      {/* Dedicated Section Body */}
      <div className="p-5 flex-1 space-y-5">
        {activeSection === 'media' && (
          <UploadPanel
            embedded
            video={video}
            image={image}
            localPreviewUrl={localPreviewUrl}
            localPreviewKind={localPreviewKind}
            uploading={uploading}
            uploadProgress={uploadProgress}
            uploadError={uploadError}
            maxVideoBytes={maxVideoBytes}
            disabled={isRendering}
            onSelectFile={onSelectVideo}
            onRemoveVideo={onRemoveVideo}
          />
        )}

        {activeSection === 'mode' && (
          <div className="space-y-3">
            {BROADCAST_MODES.map((mode) => {
              const active = config.broadcastMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleModeSwitch(mode.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? mode.id === 'breaking'
                        ? 'border-[#B91C1C] bg-[#FEF6F6]'
                        : 'border-[#176B68] bg-[#EDF4F3]'
                      : 'border-[#D4DFDF] bg-white hover:bg-[#F7F9F9]'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {/* Miniature broadcast layout preview */}
                    <div
                      className="w-20 h-12 rounded-md border shrink-0 relative overflow-hidden p-1"
                      style={{
                        backgroundColor: '#071F24',
                        borderColor: mode.id === 'breaking' ? '#B91C1C' : '#B58A5A',
                      }}
                    >
                      <div className="w-6 h-1.5 rounded-sm bg-white/80" />
                      {mode.id === 'breaking' ? (
                        <>
                          <div className="w-7 h-1.5 bg-[#B91C1C] mt-3.5" />
                          <div className="w-full h-2.5 bg-[#0B3433] border-l-2 border-[#B91C1C]" />
                          <div className="w-full h-1.5 bg-[#F2F2F2] mt-0.5 flex">
                            <span className="w-4 h-full bg-[#B91C1C]" />
                          </div>
                        </>
                      ) : mode.id === 'episode' ? (
                        <div className="mt-4 w-[88%] h-4 bg-[#0B3433]/95 border-l-2 border-[#B58A5A] px-1 flex flex-col justify-center gap-0.5">
                          <span className="w-7 h-0.5 bg-[#B58A5A]" />
                          <span className="w-11 h-1 bg-white/90" />
                        </div>
                      ) : (
                        <div className="mt-4.5 w-[78%] h-3 bg-[#0B3433]/90 border-l-2 border-[#B58A5A] px-1 flex items-center">
                          <span className="w-9 h-1 bg-white/85" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0D2024]">{mode.label}</span>
                        {active && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                              mode.id === 'breaking' ? 'text-[#B91C1C]' : 'text-[#176B68]'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#546B70] mt-1 leading-relaxed">
                        {mode.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {activeSection === 'logo' && (
          <>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif,.avif"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLogo(file);
                if (logoInputRef.current) logoInputRef.current.value = '';
              }}
              className="hidden"
            />

            {/* Dual dark/light preview card for transparent logo readability */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="h-24 rounded-xl border border-[#B58A5A]/45 bg-[#071F24] flex items-center justify-center p-4">
                <img
                  src={logoPreviewUrl || DEFAULT_LOGO_URL}
                  alt="Logo on dark background"
                  style={{ opacity: config.logoOpacity }}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                />
              </div>
              <div className="h-24 rounded-xl border border-[#D4DFDF] bg-[#E8EEEF] flex items-center justify-center p-4">
                <img
                  src={logoPreviewUrl || DEFAULT_LOGO_URL}
                  alt="Logo on bright background"
                  style={{ opacity: config.logoOpacity }}
                  className="max-h-full max-w-full object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.3)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9]">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0D2024]">
                  {logoPreviewUrl ? 'Custom station logo active' : 'Official FUL Insight TV logo'}
                </p>
                <p className="text-[11px] text-[#546B70] mt-0.5">
                  Transparent PNG, JPG, WebP, or GIF · Max 10 MB
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={logoUploading}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B3433] bg-white border border-[#C6D4D4] hover:bg-[#EFF3F3] rounded-lg transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {logoUploading ? 'Saving…' : logoPreviewUrl ? 'Replace' : 'Upload custom'}
                </button>
                {logoPreviewUrl && (
                  <button
                    type="button"
                    onClick={onRemoveLogo}
                    title="Restore official FUL Insight TV logo"
                    className="p-2 text-[#991B1B] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {logoError && (
              <p className="flex items-center gap-1.5 text-xs text-[#991B1B]">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {logoError}
              </p>
            )}

            <div>
              <label htmlFor="stationName" className={labelCls}>
                TV Station Name
              </label>
              <input
                id="stationName"
                type="text"
                maxLength={60}
                value={config.stationName}
                onChange={(e) => onChange({ stationName: e.target.value })}
                placeholder="FUL Insight TV"
                className={inputCls}
              />
            </div>

            <div>
              <span className={labelCls}>Logo Corner Position</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'top-left', label: 'Top Left' },
                    { id: 'top-right', label: 'Top Right' },
                  ] as const
                ).map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => onChange({ brandingPosition: pos.id })}
                    className={`py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      config.brandingPosition === pos.id
                        ? 'border-[#0B3433] bg-[#0B3433] text-white'
                        : 'border-[#D4DFDF] bg-white text-[#2C4449] hover:bg-[#F7F9F9]'
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 pt-1">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="logoScale" className="text-xs font-semibold text-[#2C4449]">
                    Logo Size
                  </label>
                  <span className="text-xs font-mono font-semibold text-[#176B68] tabular-nums">
                    {Math.round(config.logoScale * 100)}%
                  </span>
                </div>
                <input
                  id="logoScale"
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={config.logoScale}
                  onChange={(e) => onChange({ logoScale: Number(e.target.value) })}
                  className="w-full accent-[#176B68] cursor-pointer h-2"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="logoOpacity" className="text-xs font-semibold text-[#2C4449]">
                    Watermark Opacity
                  </label>
                  <span className="text-xs font-mono font-semibold text-[#176B68] tabular-nums">
                    {Math.round(config.logoOpacity * 100)}%
                  </span>
                </div>
                <input
                  id="logoOpacity"
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={config.logoOpacity}
                  onChange={(e) => onChange({ logoOpacity: Number(e.target.value) })}
                  className="w-full accent-[#176B68] cursor-pointer h-2"
                />
              </div>
            </div>
          </>
        )}

        {activeSection === 'titles' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9]">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0D2024] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.showLowerThird}
                  onChange={(e) => onChange({ showLowerThird: e.target.checked })}
                  className="h-4 w-4 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                />
                Show lower-third overlay
              </label>
              <button
                type="button"
                onClick={handleToggleCleanVideoOnly}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  isLogoOnly
                    ? 'border-[#176B68] bg-[#EDF4F3] text-[#0B3433]'
                    : 'border-[#C6D4D4] bg-white text-[#475E63] hover:text-[#0D2024]'
                }`}
              >
                <EyeOff className="w-3 h-3" />
                {isLogoOnly ? 'Restore text' : 'Video & logo only'}
              </button>
            </div>

            {isEpisode ? (
              <div className={`space-y-4 ${!config.showLowerThird ? 'opacity-50' : ''}`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="seriesTitle" className={labelCls}>
                      Series Title
                    </label>
                    <input
                      id="seriesTitle"
                      type="text"
                      maxLength={80}
                      value={config.seriesTitle}
                      onChange={(e) => onChange({ seriesTitle: e.target.value })}
                      placeholder="CAMPUS STORIES"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="seasonNumber" className={labelCls}>
                      Season (Optional)
                    </label>
                    <input
                      id="seasonNumber"
                      type="text"
                      maxLength={24}
                      value={config.seasonNumber}
                      onChange={(e) => onChange({ seasonNumber: e.target.value })}
                      placeholder="1"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="episodeNumber" className={labelCls}>
                      Episode No.
                    </label>
                    <input
                      id="episodeNumber"
                      type="text"
                      maxLength={24}
                      value={config.episodeNumber}
                      onChange={(e) => onChange({ episodeNumber: e.target.value })}
                      placeholder="01"
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="episodeTitle" className={labelCls}>
                      Episode Title
                    </label>
                    <input
                      id="episodeTitle"
                      type="text"
                      maxLength={120}
                      value={config.episodeTitle}
                      onChange={(e) => onChange({ episodeTitle: e.target.value })}
                      placeholder="The Beginning"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="subHeadlineText" className={labelCls}>
                    Short Description (Optional)
                  </label>
                  <input
                    id="subHeadlineText"
                    type="text"
                    maxLength={180}
                    value={config.subHeadlineText}
                    onChange={(e) => onChange({ subHeadlineText: e.target.value })}
                    placeholder="Brief episode summary or presenter credit"
                    className={inputCls}
                  />
                </div>
              </div>
            ) : (
              <div className={`space-y-4 ${!config.showLowerThird ? 'opacity-50' : ''}`}>
                <div>
                  <label htmlFor="headlineText" className={labelCls}>
                    {isBreaking ? 'Breaking News Headline' : 'Video Title / Headline'}
                  </label>
                  <input
                    id="headlineText"
                    type="text"
                    maxLength={160}
                    value={config.headlineText}
                    onChange={(e) => onChange({ headlineText: e.target.value })}
                    placeholder="Enter video title or headline…"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label htmlFor="subHeadlineText" className={labelCls}>
                    Short Description (Optional)
                  </label>
                  <input
                    id="subHeadlineText"
                    type="text"
                    maxLength={180}
                    value={config.subHeadlineText}
                    onChange={(e) => onChange({ subHeadlineText: e.target.value })}
                    placeholder="Optional subtitle, speaker name, or location"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {isBreaking && (
              <div className="pt-3 border-t border-[#E3EBEB] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#0D2024]">Red Breaking Banner</span>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#B91C1C] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.breakingNewsEnabled}
                      onChange={(e) => onChange({ breakingNewsEnabled: e.target.checked })}
                      className="h-4 w-4 rounded border-[#C6D4D4] text-[#B91C1C] focus:ring-[#B91C1C]"
                    />
                    Enabled
                  </label>
                </div>
                {config.breakingNewsEnabled && (
                  <input
                    id="breakingTitle"
                    type="text"
                    maxLength={40}
                    value={config.breakingNewsTitle}
                    onChange={(e) => onChange({ breakingNewsTitle: e.target.value })}
                    placeholder="BREAKING NEWS"
                    className={inputCls}
                  />
                )}
              </div>
            )}
          </>
        )}

        {activeSection === 'contact' && (() => {
          const socialLinks: SocialLinkItem[] =
            Array.isArray(config.socialLinks) && config.socialLinks.length > 0
              ? config.socialLinks
              : DEFAULT_SOCIAL_LINKS.map((item) =>
                  item.platform === 'whatsapp'
                    ? { ...item, handle: config.whatsappNumber, enabled: config.showWhatsapp }
                    : { ...item }
                );
          const activeContacts = getActiveSocialLinks({ ...config, socialLinks });
          const defaultIds = new Set(DEFAULT_SOCIAL_LINKS.map((d) => d.id));

          const syncLinks = (next: SocialLinkItem[]) => {
            const firstWa = next.find((item) => item.platform === 'whatsapp');
            onChange({
              socialLinks: next,
              whatsappNumber: firstWa ? firstWa.handle : config.whatsappNumber,
              showWhatsapp: firstWa ? firstWa.enabled : false,
            });
          };

          const updateLink = (id: string, patch: Partial<SocialLinkItem>) => {
            syncLinks(socialLinks.map((item) => (item.id === id ? { ...item, ...patch } : item)));
          };

          const addSocialLink = (platform: SocialPlatformId) => {
            if (socialLinks.length >= 8) return;
            const meta = SOCIAL_PLATFORM_META[platform];
            const newItem: SocialLinkItem = {
              id: `${platform}-${Date.now().toString(36)}`,
              platform,
              handle: meta.placeholder,
              enabled: true,
            };
            syncLinks([...socialLinks, newItem]);
          };

          const removeSocialLink = (id: string) => {
            syncLinks(socialLinks.filter((item) => item.id !== id));
          };

          const sizePercent = Math.round((config.contactScale || 1.0) * 100);
          const previewScale = Math.min(1.38, Math.max(0.82, config.contactScale || 1.0));

          return (
            <div className="space-y-4">
              {/* Live Mini Footer Bar Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#546B70]">
                    Live Footer Preview
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-[#176B68] tabular-nums">
                    {activeContacts.length} active · {sizePercent}%
                  </span>
                </div>
                <div
                  className="rounded-lg overflow-hidden border border-[#C6D4D4] px-3 py-2.5 flex items-center gap-3 min-h-[48px]"
                  style={{
                    backgroundColor: config.secondaryColor,
                    borderTop: `2.5px solid ${config.broadcastMode === 'breaking' ? config.breakingAccentColor : config.accentColor}`,
                  }}
                >
                  {config.showBottomBranding && (config.bottomBrandingText || config.stationName).trim() && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="w-[3px] h-3.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor:
                            config.broadcastMode === 'breaking' ? config.breakingAccentColor : config.accentColor,
                        }}
                      />
                      <span className="text-[11px] font-semibold text-white/90 tracking-wide whitespace-nowrap">
                        {(config.bottomBrandingText || config.stationName).trim()}
                      </span>
                    </div>
                  )}

                  {activeContacts.length > 0 ? (
                    <div
                      className={`flex items-center gap-2.5 overflow-x-auto studio-scroll flex-1 min-w-0 ${
                        config.showBottomBranding ? 'justify-end' : 'justify-center'
                      }`}
                    >
                      {activeContacts.map((item, idx) => (
                        <React.Fragment key={item.id}>
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <SocialBrandIcon
                              platform={item.platform}
                              size={Math.round(14 * previewScale)}
                            />
                            <span
                              className="font-bold text-white whitespace-nowrap leading-none"
                              style={{ fontSize: `${Math.round(10 * previewScale)}px` }}
                            >
                              {item.handle}
                            </span>
                          </span>
                          {idx < activeContacts.length - 1 && (
                            <span
                              className="w-px shrink-0 opacity-45"
                              style={{
                                height: `${Math.round(10 * previewScale)}px`,
                                backgroundColor:
                                  config.broadcastMode === 'breaking' ? config.breakingAccentColor : config.accentColor,
                              }}
                              aria-hidden="true"
                            />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  ) : (
                    <span className="flex-1 text-right text-[11px] text-white/55 italic truncate">
                      Toggle on any social media below to show it
                    </span>
                  )}
                </div>
              </div>

              {/* Contact & Social Size Control */}
              <div className="p-3.5 rounded-xl border border-[#D4DFDF] bg-[#F7F9F9] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label htmlFor="contactScale" className="text-xs font-bold text-[#0D2024]">
                      Contact &amp; Social Size
                    </label>
                    <p className="text-[11px] text-[#546B70] mt-0.5">
                      Enlarge icons &amp; usernames so viewers can read them easily
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#176B68] tabular-nums shrink-0">
                    {sizePercent}%
                  </span>
                </div>
                <input
                  id="contactScale"
                  type="range"
                  min={0.8}
                  max={1.8}
                  step={0.05}
                  value={config.contactScale || 1.0}
                  onChange={(e) => onChange({ contactScale: Number(e.target.value) })}
                  className="w-full accent-[#176B68] cursor-pointer h-2"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'Standard', value: 1.0 },
                    { label: 'Large', value: 1.35 },
                    { label: 'Extra Large', value: 1.7 },
                  ].map((preset) => {
                    const isSelected = Math.abs((config.contactScale || 1.0) - preset.value) < 0.04;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onChange({ contactScale: preset.value })}
                        className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'border-[#0B3433] bg-[#0B3433] text-white'
                            : 'border-[#D4DFDF] bg-white text-[#2C4449] hover:bg-[#EFF3F3]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Station Name Strip */}
              <div className="p-3.5 rounded-xl border border-[#D4DFDF] bg-[#F7F9F9] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-[#0D2024]">Bottom Station Strip</span>
                    <p className="text-[11px] text-[#546B70] mt-0.5">
                      Turn off to center social handles across the full width
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#176B68] cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      checked={config.showBottomBranding}
                      onChange={(e) => onChange({ showBottomBranding: e.target.checked })}
                      className="h-4 w-4 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                    />
                    Show
                  </label>
                </div>
                <input
                  id="bottomBrand"
                  type="text"
                  maxLength={60}
                  disabled={!config.showBottomBranding}
                  value={config.bottomBrandingText}
                  onChange={(e) => onChange({ bottomBrandingText: e.target.value })}
                  placeholder="FUL Insight TV"
                  className={`${inputCls} disabled:bg-[#EFF3F3] disabled:text-[#7D9296]`}
                />
              </div>

              {/* Multi-Platform Social Media & WhatsApp Links */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0D2024]">WhatsApp &amp; Social Media Links</span>
                  <span className="text-[11px] text-[#546B70]">Up to 8 handles</span>
                </div>

                <div className="space-y-2">
                  {socialLinks.map((item) => {
                    const meta = SOCIAL_PLATFORM_META[item.platform];
                    const isCustom = !defaultIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded-xl border transition-colors ${
                          item.enabled
                            ? 'border-[#176B68]/45 bg-[#F2F8F7]'
                            : 'border-[#D4DFDF] bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <SocialBrandIcon platform={item.platform} size={24} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[11px] font-bold text-[#0D2024] truncate">
                                {meta.label}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                {isCustom && (
                                  <button
                                    type="button"
                                    onClick={() => removeSocialLink(item.id)}
                                    title={`Remove ${meta.label}`}
                                    className="text-[#991B1B] hover:bg-[#FEF2F2] p-0.5 rounded transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#176B68] cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={item.enabled}
                                    onChange={(e) => updateLink(item.id, { enabled: e.target.checked })}
                                    className="h-3.5 w-3.5 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                                  />
                                  Show
                                </label>
                              </div>
                            </div>
                            <input
                              type={meta.inputType}
                              maxLength={60}
                              value={item.handle}
                              onChange={(e) => updateLink(item.id, { handle: e.target.value })}
                              placeholder={meta.placeholder}
                              className={`w-full px-2.5 py-1.5 text-xs bg-white border border-[#C6D4D4] rounded-md text-[#0D2024] placeholder-[#82979B] focus:outline-none focus:ring-2 focus:ring-[#176B68] focus:border-[#176B68] ${
                                item.platform === 'whatsapp' ? 'font-mono tabular-nums' : ''
                              }`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {socialLinks.length < 8 && (
                  <div className="pt-1.5">
                    <span className="block text-[11px] font-semibold text-[#546B70] mb-1.5">
                      Add another handle:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SOCIAL_PLATFORM_ORDER.map((platform) => (
                        <button
                          key={platform}
                          type="button"
                          onClick={() => addSocialLink(platform)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#2C4449] bg-white border border-[#D4DFDF] hover:border-[#176B68] hover:text-[#0B3433] rounded-md transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#176B68]" />
                          <SocialBrandIcon platform={platform} size={14} />
                          {SOCIAL_PLATFORM_META[platform].shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {activeSection === 'ticker' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9]">
              <div>
                <span className="text-xs font-bold text-[#0D2024]">Enable Scrolling Ticker</span>
                <p className="text-[11px] text-[#546B70] mt-0.5">
                  Renders smoothly across the bottom bar inside the final MP4
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#176B68] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.tickerEnabled}
                  onChange={(e) => onChange({ tickerEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                />
                Enabled
              </label>
            </div>

            <div className={`space-y-4 ${!config.tickerEnabled ? 'opacity-50' : ''}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="tickerLabel" className={labelCls}>
                    Left Badge Label
                  </label>
                  <input
                    id="tickerLabel"
                    type="text"
                    maxLength={28}
                    value={config.tickerLabel}
                    onChange={(e) => onChange({ tickerLabel: e.target.value })}
                    placeholder="INSIGHT DESK"
                    className={inputCls}
                  />
                </div>
                <div>
                  <span className={labelCls}>Scroll Speed</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                    {(['slow', 'normal', 'fast'] as TickerSpeedId[]).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onChange({ tickerSpeed: spd })}
                        className={`py-2 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
                          config.tickerSpeed === spd
                            ? 'bg-white text-[#0B3433] shadow-sm'
                            : 'text-[#475E63] hover:text-[#0D2024]'
                        }`}
                      >
                        {spd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="tickerText" className={labelCls}>
                  Ticker Message
                </label>
                <textarea
                  id="tickerText"
                  rows={4}
                  maxLength={800}
                  value={config.tickerText}
                  onChange={(e) => onChange({ tickerText: e.target.value })}
                  placeholder="Enter updates, announcements, or credits to scroll…"
                  className={`${inputCls} resize-none leading-relaxed`}
                />
                <p className="text-[11px] text-[#546B70] text-right mt-1 tabular-nums">
                  {config.tickerText.length}/800
                </p>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'frame' && (
          <div className="space-y-5">
            <div>
              <span className={labelCls}>Frame Style</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FRAME_DESIGNS.map((design) => {
                  const active = config.frameDesign === design.id;
                  return (
                    <button
                      key={design.id}
                      type="button"
                      onClick={() => onChange({ frameDesign: design.id as FrameDesignId })}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#176B68] bg-[#EDF4F3]'
                          : 'border-[#D4DFDF] bg-white hover:bg-[#F7F9F9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-[#0D2024]">{design.name}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#176B68]" />}
                      </div>
                      <p className="text-[11px] leading-snug text-[#546B70]">{design.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className={labelCls}>Output Aspect Ratio</span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ASPECT_RATIO_META) as AspectRatioId[]).map((ratio) => {
                  const info = ASPECT_RATIO_META[ratio];
                  const dims = getOutputDimensions(ratio, config.quality);
                  const active = config.aspectRatio === ratio;
                  return (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => onChange({ aspectRatio: ratio })}
                      className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0B3433] bg-[#0B3433] text-white'
                          : 'border-[#D4DFDF] bg-white text-[#0D2024] hover:bg-[#F7F9F9]'
                      }`}
                    >
                      <div className="text-xs font-bold">{info.label}</div>
                      <div
                        className={`text-[11px] mt-0.5 tabular-nums ${
                          active ? 'text-white/80' : 'text-[#546B70]'
                        }`}
                      >
                        {dims.w} × {dims.h}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className={labelCls}>Source Media Framing</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                {(
                  [
                    { id: 'fit-blur', label: 'Fit · Blur' },
                    { id: 'fit-solid', label: 'Fit · Solid' },
                    { id: 'fill-crop', label: 'Fill · Crop' },
                  ] as Array<{ id: VideoFitMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChange({ videoFit: mode.id })}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      config.videoFit === mode.id
                        ? 'bg-white text-[#0B3433] shadow-sm'
                        : 'text-[#475E63] hover:text-[#0D2024]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <span className={labelCls}>Text Size</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                  {(
                    [
                      { id: 'compact', label: 'Small' },
                      { id: 'standard', label: 'Normal' },
                      { id: 'large', label: 'Large' },
                    ] as Array<{ id: TextSizeId; label: string }>
                  ).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => onChange({ textSize: sz.id })}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        config.textSize === sz.id
                          ? 'bg-white text-[#0B3433] shadow-sm'
                          : 'text-[#475E63] hover:text-[#0D2024]'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className={labelCls}>Title Position</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                  {(
                    [
                      { id: 'bottom', label: 'Docked' },
                      { id: 'elevated', label: 'Elevated' },
                    ] as Array<{ id: LowerThirdPosition; label: string }>
                  ).map((lp) => (
                    <button
                      key={lp.id}
                      type="button"
                      onClick={() => onChange({ lowerThirdPosition: lp.id })}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        config.lowerThirdPosition === lp.id
                          ? 'bg-white text-[#0B3433] shadow-sm'
                          : 'text-[#475E63] hover:text-[#0D2024]'
                      }`}
                    >
                      {lp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'colors' && (
          <div className="space-y-5">
            <div>
              <span className={labelCls}>Quick Brand Palettes</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      onChange({
                        primaryColor: preset.primary,
                        secondaryColor: preset.secondary,
                        accentColor: preset.accent,
                        frameBgColor: preset.frameBg,
                        breakingAccentColor: preset.breakingAccent,
                        textColor: preset.textColor,
                      })
                    }
                    className="flex items-center gap-3 p-2.5 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9] hover:border-[#176B68] hover:bg-[#EDF4F3] text-left transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-md overflow-hidden border border-[#C6D4D4] shrink-0 grid grid-cols-2 grid-rows-2">
                      <span style={{ backgroundColor: preset.primary }} />
                      <span style={{ backgroundColor: preset.accent }} />
                      <span style={{ backgroundColor: preset.frameBg }} />
                      <span style={{ backgroundColor: preset.secondary }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0D2024] truncate">{preset.name}</div>
                      <div className="text-[11px] text-[#546B70] truncate">{preset.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={labelCls}>Custom Color Tokens</span>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'primaryColor', label: 'Primary Teal' },
                    { key: 'accentColor', label: 'Gold Accent' },
                    { key: 'frameBgColor', label: 'Frame Base' },
                    { key: 'secondaryColor', label: 'Footer Bar' },
                    { key: 'breakingAccentColor', label: 'Breaking Red' },
                    { key: 'textColor', label: 'Text Color' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-3 p-2.5 rounded-lg border border-[#D4DFDF] bg-white hover:bg-[#F7F9F9] cursor-pointer transition-colors"
                  >
                    <input
                      type="color"
                      value={config[item.key]}
                      onChange={(e) => onChange({ [item.key]: e.target.value.toUpperCase() })}
                      className="w-8 h-8 rounded-md border border-[#C6D4D4] bg-transparent p-0 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0D2024] truncate">{item.label}</div>
                      <div className="text-[11px] font-mono text-[#546B70] tabular-nums">
                        {config[item.key]}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-[#546B70] mt-2">
                Breaking Red is only applied when Breaking News Mode is active.
              </p>
            </div>
          </div>
        )}

        {activeSection === 'export' && (
          <div className="space-y-5">
            <div>
              <span className={labelCls}>Output Quality &amp; Bitrate</span>
              <div className="space-y-2">
                {(['hd-720', 'fhd-1080', 'broadcast-max'] as OutputQualityId[]).map((qId) => {
                  const prof = OUTPUT_QUALITY_PROFILES[qId];
                  const active = config.quality === qId;
                  return (
                    <button
                      key={qId}
                      type="button"
                      onClick={() => onChange({ quality: qId })}
                      className={`w-full text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'border-[#176B68] bg-[#EDF4F3]'
                          : 'border-[#D4DFDF] bg-white hover:bg-[#F7F9F9]'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#0D2024]">{prof.label}</div>
                        <div className="text-[11px] text-[#546B70] mt-0.5">{prof.description}</div>
                      </div>
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          active ? 'text-[#176B68] font-bold' : 'text-[#546B70]'
                        }`}
                      >
                        {prof.audioBitrate} AAC
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {image || localPreviewKind === 'image' ? (
              <div>
                <span className={labelCls}>Image Output Format</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'png', label: 'PNG (Lossless)', desc: 'Sharpest text, logos & graphics' },
                      { id: 'jpg', label: 'JPG (Compact)', desc: 'Smaller size for WhatsApp & social' },
                    ] as Array<{ id: ImageOutputFormat; label: string; desc: string }>
                  ).map((opt) => {
                    const active = imageFormat === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeImageFormat?.(opt.id)}
                        className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0B3433] bg-[#0B3433] text-white'
                            : 'border-[#D4DFDF] bg-white text-[#0D2024] hover:bg-[#F7F9F9]'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className={`text-[11px] mt-0.5 ${active ? 'text-white/75' : 'text-[#546B70]'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <span className={labelCls}>Frame Rate</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                    {(
                      [
                        { id: 'source', label: 'Match' },
                        { id: '30', label: '30 fps' },
                        { id: '60', label: '60 fps' },
                      ] as Array<{ id: TargetFpsId; label: string }>
                    ).map((fpsOpt) => (
                      <button
                        key={fpsOpt.id}
                        type="button"
                        onClick={() => onChange({ targetFps: fpsOpt.id })}
                        className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          config.targetFps === fpsOpt.id
                            ? 'bg-white text-[#0B3433] shadow-sm'
                            : 'text-[#475E63] hover:text-[#0D2024]'
                        }`}
                      >
                        {fpsOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className={labelCls}>Audio Processing</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                    {(
                      [
                        { id: 'original', label: 'Original' },
                        { id: 'normalize', label: 'Boost' },
                        { id: 'mute', label: 'Mute' },
                      ] as Array<{ id: AudioModeId; label: string }>
                    ).map((aOpt) => (
                      <button
                        key={aOpt.id}
                        type="button"
                        onClick={() => onChange({ audioMode: aOpt.id })}
                        className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          config.audioMode === aOpt.id
                            ? 'bg-white text-[#0B3433] shadow-sm'
                            : 'text-[#475E63] hover:text-[#0D2024]'
                        }`}
                      >
                        {aOpt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section Stepper Footer */}
      <div className="px-5 py-3 border-t border-[#E3EBEB] bg-[#F8FAFA] flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!prevSection}
          onClick={() => prevSection && onSelectSection(prevSection.id)}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#2C4449] bg-white border border-[#D4DFDF] hover:bg-[#EFF3F3] rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {prevSection ? prevSection.label : 'Start'}
        </button>

        <span className="text-[11px] text-[#5C7377] hidden sm:inline">
          Live changes update monitor instantly
        </span>

        <button
          type="button"
          disabled={!nextSection}
          onClick={() => nextSection && onSelectSection(nextSection.id)}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B3433] hover:bg-[#176B68] rounded-lg transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          {nextSection ? nextSection.label : 'Done'}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
