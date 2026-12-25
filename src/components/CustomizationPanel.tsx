import React, { useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, AlertCircle, EyeOff } from 'lucide-react';
import {
  ASPECT_RATIO_META,
  BRAND_COLORS,
  BROADCAST_MODES,
  DEFAULT_LOGO_URL,
  FRAME_DESIGNS,
  OUTPUT_QUALITY_PROFILES,
  getOutputDimensions,
  type AspectRatioId,
  type AudioModeId,
  type BroadcastConfig,
  type BroadcastMode,
  type FrameDesignId,
  type LowerThirdPosition,
  type OutputQualityId,
  type TargetFpsId,
  type TextSizeId,
  type TickerSpeedId,
  type VideoFitMode,
} from '../shared/broadcast';

type PanelTab = 'branding' | 'content' | 'layout';

interface CustomizationPanelProps {
  config: BroadcastConfig;
  logoPreviewUrl: string | null;
  logoUploading: boolean;
  logoError: string | null;
  onChange: (patch: Partial<BroadcastConfig>) => void;
  onUploadLogo: (file: File) => void;
  onRemoveLogo: () => void;
  onResetDefaults: () => void;
}

const COLOR_PRESETS: Array<{
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  frameBg: string;
  breakingAccent: string;
  textColor: string;
}> = [
  {
    name: 'FUL Petrol & Gold',
    primary: BRAND_COLORS.primaryTeal,
    secondary: BRAND_COLORS.footerTealGreen,
    accent: BRAND_COLORS.mutedGold,
    frameBg: BRAND_COLORS.darkTealBase,
    breakingAccent: BRAND_COLORS.breakingRed,
    textColor: BRAND_COLORS.white,
  },
  {
    name: 'Deep Forest Gold',
    primary: '#14534C',
    secondary: '#092B28',
    accent: '#C49A6C',
    frameBg: '#061A1A',
    breakingAccent: '#B91C1C',
    textColor: '#FFFFFF',
  },
  {
    name: 'Obsidian & Gold',
    primary: '#1C2E33',
    secondary: '#0F1C20',
    accent: '#B58A5A',
    frameBg: '#091114',
    breakingAccent: '#B91C1C',
    textColor: '#FFFFFF',
  },
  {
    name: 'Teal Studio Slate',
    primary: '#1B5E63',
    secondary: '#0B2F36',
    accent: '#D4B07A',
    frameBg: '#081D24',
    breakingAccent: '#C8102E',
    textColor: '#FFFFFF',
  },
];

export function CustomizationPanel({
  config,
  logoPreviewUrl,
  logoUploading,
  logoError,
  onChange,
  onUploadLogo,
  onRemoveLogo,
  onResetDefaults,
}: CustomizationPanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('branding');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const activeModeMeta = BROADCAST_MODES.find((m) => m.id === config.broadcastMode) || BROADCAST_MODES[0];
  const isBreaking = config.broadcastMode === 'breaking';
  const isEpisode = config.broadcastMode === 'episode';
  const isLogoOnly =
    !config.showLowerThird && !config.showBottomBranding && !config.showWhatsapp && !config.tickerEnabled;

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
      onChange({
        showLowerThird: true,
        showBottomBranding: true,
      });
    } else {
      onChange({
        showLowerThird: false,
        showBottomBranding: false,
        showWhatsapp: false,
        tickerEnabled: false,
        breakingNewsEnabled: false,
      });
    }
  };

  const inputCls =
    'w-full rounded-lg border border-[#C6D4D4] bg-white px-3 py-2 text-sm text-[#0D2024] placeholder:text-[#89A0A3] focus:border-[#176B68] focus:outline-none focus:ring-2 focus:ring-[#176B68]/15 transition-colors';
  const labelCls = 'block text-xs font-semibold text-[#2C4449] mb-1.5';

  return (
    <section
      id="customize"
      aria-label="Broadcast Customization"
      className="bg-white border border-[#D4DFDF] rounded-xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-[#E3EBEB]">
        <h2 className="text-[15px] font-bold text-[#0D2024] tracking-tight">
          Broadcast Design
        </h2>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475E63] hover:text-[#176B68] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset defaults
        </button>
      </div>

      {/* Prominent Broadcast Mode Selector (always visible, preserves uploaded video & settings) */}
      <div className="px-5 pt-4 pb-3 bg-[#F6F8F8] border-b border-[#E3EBEB]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-[#2C4449]">Broadcast Mode</span>
          <span className="text-[11px] font-medium text-[#546B70]">
            {isBreaking ? 'Urgent red style active' : isEpisode ? 'Series title card active' : 'Petrol Teal & Gold'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#E7EEEE] rounded-lg" role="radiogroup" aria-label="Broadcast mode">
          {BROADCAST_MODES.map((mode) => {
            const active = config.broadcastMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleModeSwitch(mode.id)}
                className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? mode.id === 'breaking'
                      ? 'bg-[#B91C1C] text-white shadow-sm'
                      : 'bg-[#0B3433] text-white shadow-sm'
                    : 'text-[#3A5257] hover:text-[#0D2024]'
                }`}
              >
                {mode.shortLabel}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-snug text-[#546B70] mt-2">
          {activeModeMeta.description}
        </p>
      </div>

      <div className="px-5 pt-3.5">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg" role="tablist">
          {(
            [
              { id: 'branding', label: 'Branding' },
              { id: 'content', label: isEpisode ? 'Episode & Text' : 'Text & News' },
              { id: 'layout', label: 'Frame & Quality' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-[#0B3433] shadow-sm'
                  : 'text-[#475E63] hover:text-[#0D2024]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {activeTab === 'branding' && (
          <>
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
              <span className={labelCls}>Logo &amp; Watermark</span>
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
              <div className="flex items-center gap-3 p-3 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9]">
                <div className="w-24 h-12 rounded-lg border border-[#B58A5A]/50 bg-[#071F24] flex items-center justify-center overflow-hidden shrink-0 px-2 py-1.5">
                  <img
                    src={logoPreviewUrl || DEFAULT_LOGO_URL}
                    alt={logoPreviewUrl ? 'Custom uploaded TV logo' : 'Official FUL Insight TV logo'}
                    className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#0D2024]">
                    {logoPreviewUrl ? 'Custom station logo active' : 'Official FUL Insight TV logo'}
                  </p>
                  <p className="text-[11px] text-[#546B70] mt-0.5">
                    Transparent PNG recommended · Max 10 MB
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={logoUploading}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B3433] bg-white border border-[#C6D4D4] hover:bg-[#EFF3F3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {logoUploading ? 'Saving…' : logoPreviewUrl ? 'Replace' : 'Upload'}
                  </button>
                  {logoPreviewUrl && (
                    <button
                      type="button"
                      onClick={onRemoveLogo}
                      title="Use official FUL Insight TV logo"
                      aria-label="Restore official logo"
                      className="p-1.5 text-[#991B1B] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {logoError && (
                <p className="mt-2 flex items-center gap-1.5 text-xs text-[#991B1B]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {logoError}
                </p>
              )}

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <span className={labelCls}>Logo Position</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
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
                        className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          config.brandingPosition === pos.id
                            ? 'bg-white text-[#0B3433] shadow-sm'
                            : 'text-[#475E63] hover:text-[#0D2024]'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="logoScale" className="text-xs font-semibold text-[#2C4449]">
                        Logo Size
                      </label>
                      <span className="text-[11px] font-mono text-[#546B70] tabular-nums">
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
                      className="w-full accent-[#176B68] cursor-pointer h-1.5"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="logoOpacity" className="text-xs font-semibold text-[#2C4449]">
                        Watermark Opacity
                      </label>
                      <span className="text-[11px] font-mono text-[#546B70] tabular-nums">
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
                      className="w-full accent-[#176B68] cursor-pointer h-1.5"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E3EBEB] space-y-3">
              <div>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <label htmlFor="bottomBrand" className="text-xs font-semibold text-[#2C4449]">
                    Bottom Branding Strip
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-[#475E63] cursor-pointer select-none">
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
                  className={`${inputCls} disabled:bg-[#F3F6F6] disabled:text-[#7D9296]`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <label htmlFor="whatsappNumber" className="text-xs font-semibold text-[#2C4449]">
                    WhatsApp Contact
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-[#475E63] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.showWhatsapp}
                      onChange={(e) => onChange({ showWhatsapp: e.target.checked })}
                      className="h-4 w-4 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                    />
                    Show on video
                  </label>
                </div>
                <input
                  id="whatsappNumber"
                  type="tel"
                  maxLength={32}
                  value={config.whatsappNumber}
                  onChange={(e) => onChange({ whatsappNumber: e.target.value })}
                  placeholder="07053157243"
                  className={`${inputCls} font-mono tabular-nums`}
                />
                <p className="text-[11px] text-[#546B70] mt-1">
                  Optional — stays off until enabled so it never crowds your video.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E3EBEB] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2C4449]">Broadcast Colors</span>
                <div className="flex items-center gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      title={preset.name}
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
                      className="w-6 h-6 rounded-md overflow-hidden border border-[#C6D4D4] hover:scale-105 transition-transform cursor-pointer flex"
                    >
                      <span className="w-1/2 h-full" style={{ backgroundColor: preset.primary }} />
                      <span className="w-1/2 h-full" style={{ backgroundColor: preset.accent }} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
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
                    className="flex flex-col gap-1.5 p-2 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9] cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-[#475E63]">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={config[item.key]}
                        onChange={(e) => onChange({ [item.key]: e.target.value.toUpperCase() })}
                        className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                      />
                      <span className="text-[11px] font-mono text-[#0D2024] tabular-nums">
                        {config[item.key]}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-[#546B70]">
                Breaking Red only applies when Breaking News Mode is active.
              </p>
            </div>
          </>
        )}

        {activeTab === 'content' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-[#D4DFDF] bg-[#F7F9F9]">
              <div>
                <span className="text-xs font-semibold text-[#0D2024]">Lower-Third Overlay</span>
                <p className="text-[11px] text-[#546B70]">
                  Show or hide all headline &amp; episode text on this video
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleCleanVideoOnly}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    isLogoOnly
                      ? 'border-[#176B68] bg-[#E8F1F0] text-[#0B3433]'
                      : 'border-[#C6D4D4] bg-white text-[#475E63] hover:text-[#0D2024]'
                  }`}
                >
                  <EyeOff className="w-3 h-3" />
                  {isLogoOnly ? 'Restore text' : 'Video & logo only'}
                </button>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B68] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showLowerThird}
                    onChange={(e) => onChange({ showLowerThird: e.target.checked })}
                    className="h-4 w-4 rounded border-[#C6D4D4] text-[#176B68] focus:ring-[#176B68]"
                  />
                  Show
                </label>
              </div>
            </div>

            {isEpisode ? (
              <div className={`space-y-3.5 ${!config.showLowerThird ? 'opacity-55' : ''}`}>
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
              <div className={`space-y-3.5 ${!config.showLowerThird ? 'opacity-55' : ''}`}>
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
              <div className="pt-2 border-t border-[#E3EBEB] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-[#0D2024]">Breaking News Banner</span>
                    <p className="text-[11px] text-[#546B70]">
                      Displays the red alert tab above the headline in Breaking News Mode
                    </p>
                  </div>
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
                  <div>
                    <label htmlFor="breakingTitle" className={labelCls}>
                      Banner Label
                    </label>
                    <input
                      id="breakingTitle"
                      type="text"
                      maxLength={40}
                      value={config.breakingNewsTitle}
                      onChange={(e) => onChange({ breakingNewsTitle: e.target.value })}
                      placeholder="BREAKING NEWS"
                      className={inputCls}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-[#E3EBEB] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#0D2024]">Bottom Scrolling Ticker</span>
                  <p className="text-[11px] text-[#546B70]">
                    Optional scrolling message bar rendered cleanly into the MP4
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

              {config.tickerEnabled && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="tickerLabel" className={labelCls}>
                        Ticker Left Label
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
                            className={`py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer ${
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
                      Scrolling Ticker Message
                    </label>
                    <textarea
                      id="tickerText"
                      rows={3}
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
                </>
              )}
            </div>
          </>
        )}

        {activeTab === 'layout' && (
          <>
            <div>
              <span className={labelCls}>Broadcast Frame Style</span>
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
                        {active && (
                          <span className="text-[11px] font-semibold text-[#B58A5A]">Selected</span>
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-[#546B70]">{design.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className={labelCls}>Output Video Aspect Ratio</span>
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
                        {dims.w} × {dims.h} · {info.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className={labelCls}>Export Quality &amp; Resolution</span>
              <div className="space-y-2">
                {(['hd-720', 'fhd-1080', 'broadcast-max'] as OutputQualityId[]).map((qId) => {
                  const prof = OUTPUT_QUALITY_PROFILES[qId];
                  const active = config.quality === qId;
                  return (
                    <button
                      key={qId}
                      type="button"
                      onClick={() => onChange({ quality: qId })}
                      className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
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
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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

            <div>
              <span className={labelCls}>Source Video Framing</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                {(
                  [
                    { id: 'fit-blur', label: 'Fit · Blur BG' },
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
              <p className="text-[11px] text-[#546B70] mt-1.5">
                Fit modes preserve the entire original frame without stretching or distorting faces.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <span className={labelCls}>Text Size</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF3F3] rounded-lg">
                  {(
                    [
                      { id: 'compact', label: 'Compact' },
                      { id: 'standard', label: 'Standard' },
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
                <span className={labelCls}>Lower-Third Position</span>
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
          </>
        )}
      </div>
    </section>
  );
}
