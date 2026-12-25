import React, { useState } from 'react';
import { Download, Smartphone, X, Monitor } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'panel' }> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          variant === 'header'
            ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F4E7D4] bg-white/10 hover:bg-white/18 border border-[#B58A5A]/50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0'
            : 'inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B3433] hover:bg-[#176B68] rounded-lg transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white border border-[#D4DFDF] p-6 shadow-2xl text-[#0D2024]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="FUL TV app icon"
                  className="w-12 h-12 rounded-xl border border-[#B58A5A]/40 shrink-0"
                />
                <div>
                  <h3 id="pwa-install-title" className="text-base font-bold text-[#0D2024]">
                    Install FUL Insight TV
                  </h3>
                  <p className="text-xs text-[#546B70]">
                    Add the studio app to your phone or computer home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close install guide"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-[#546B70] hover:text-[#0D2024] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs text-[#2C4449]">
              {isIOS ? (
                <div className="rounded-lg border border-[#D4DFDF] bg-[#F6F9F9] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-[#0B3433]">
                    <Smartphone className="w-4 h-4 text-[#176B68]" />
                    On iPhone / iPad (Safari)
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                    <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                    <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> to launch FUL TV as a full-screen app.</li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-lg border border-[#D4DFDF] bg-[#F6F9F9] p-3.5 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-[#0B3433]">
                      <Smartphone className="w-4 h-4 text-[#176B68]" />
                      On Android (Chrome / Edge)
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                      <li>Tap the <strong>⋮ menu</strong> at the top-right of your browser.</li>
                      <li>Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                    </ol>
                  </div>
                  <div className="rounded-lg border border-[#D4DFDF] bg-[#F6F9F9] p-3.5 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-[#0B3433]">
                      <Monitor className="w-4 h-4 text-[#176B68]" />
                      On Computer (Chrome / Edge)
                    </div>
                    <p className="leading-relaxed">
                      Open this app in its own browser tab, then click the <strong>Install</strong> icon inside the address bar to add it to your desktop.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#0B3433] hover:bg-[#176B68] py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
