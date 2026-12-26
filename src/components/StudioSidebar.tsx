import React from 'react';
import {
  Film,
  Tv,
  Image as ImageIcon,
  Type,
  Phone,
  ScrollText,
  LayoutTemplate,
  Palette,
  SlidersHorizontal,
} from 'lucide-react';

export type StudioSectionId =
  | 'media'
  | 'mode'
  | 'logo'
  | 'titles'
  | 'contact'
  | 'ticker'
  | 'frame'
  | 'colors'
  | 'export';

export interface StudioSectionMeta {
  id: StudioSectionId;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const STUDIO_SECTIONS: StudioSectionMeta[] = [
  { id: 'media', label: 'Media', shortDesc: 'Video or image', icon: Film },
  { id: 'mode', label: 'Mode', shortDesc: 'Broadcast style', icon: Tv },
  { id: 'logo', label: 'Logo', shortDesc: 'Size & opacity', icon: ImageIcon },
  { id: 'titles', label: 'Titles', shortDesc: 'Lower-third text', icon: Type },
  { id: 'contact', label: 'Contact', shortDesc: 'Social & handles', icon: Phone },
  { id: 'ticker', label: 'Ticker', shortDesc: 'Scrolling bar', icon: ScrollText },
  { id: 'frame', label: 'Frame', shortDesc: 'Layout & ratio', icon: LayoutTemplate },
  { id: 'colors', label: 'Colors', shortDesc: 'Brand palette', icon: Palette },
  { id: 'export', label: 'Export', shortDesc: 'Quality & format', icon: SlidersHorizontal },
];

interface StudioSidebarProps {
  activeSection: StudioSectionId;
  hasVideo: boolean;
  onSelect: (id: StudioSectionId) => void;
}

export function StudioSidebar({ activeSection, hasVideo, onSelect }: StudioSidebarProps) {
  return (
    <nav
      aria-label="Studio editing categories"
      className="bg-white border border-[#D4DFDF] rounded-xl p-2 lg:p-2.5 lg:sticky lg:top-[84px]"
    >
      {/* Desktop vertical category rail */}
      <ul className="hidden lg:flex flex-col gap-1">
        {STUDIO_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <li key={sec.id}>
              <button
                type="button"
                onClick={() => onSelect(sec.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#071F24] text-white'
                    : 'text-[#2C4449] hover:bg-[#EFF4F3] hover:text-[#0D2024]'
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                    active ? 'bg-[#176B68] text-[#F4E7D4]' : 'bg-[#F2F6F6] text-[#176B68]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5 text-[13px] font-bold leading-tight">
                    <span className="truncate">{sec.label}</span>
                    {sec.id === 'media' && hasVideo && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          active ? 'bg-[#B58A5A]' : 'bg-[#176B68]'
                        }`}
                        aria-label="Video loaded"
                      />
                    )}
                  </span>
                  <span
                    className={`block text-[11px] leading-tight mt-0.5 truncate ${
                      active ? 'text-white/70' : 'text-[#5C7377]'
                    }`}
                  >
                    {sec.shortDesc}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* Mobile & tablet horizontal scrollable category bar */}
      <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-0.5 studio-scroll">
        {STUDIO_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => onSelect(sec.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#071F24] text-white'
                  : 'bg-[#F2F6F6] text-[#2C4449] hover:bg-[#E5ECEB]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#B58A5A]' : 'text-[#176B68]'}`} />
              {sec.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
