import React from 'react';
import type { SocialPlatformId } from '../shared/broadcast';

interface SocialBrandIconProps {
  platform: SocialPlatformId;
  size?: number;
  className?: string;
}

/**
 * Renders crisp colored vector brand icons matching the exact shapes used in the
 * server-side SVG/FFmpeg MP4 broadcast renderer.
 */
export function SocialBrandIcon({ platform, size = 22, className = '' }: SocialBrandIconProps) {
  switch (platform) {
    case 'whatsapp':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#25D366" />
          <path
            d="M12.04 5.2c-3.71 0-6.73 3.01-6.73 6.71 0 1.18.31 2.34.9 3.36L5.25 18.8l3.63-.95a6.75 6.75 0 0 0 3.16.79h.01c3.71 0 6.73-3.01 6.73-6.71 0-1.79-.7-3.48-1.97-4.75a6.68 6.68 0 0 0-4.77-1.98zm3.95 9.57c-.16.46-.95.89-1.32.95-.34.05-.77.07-1.24-.08-.29-.09-.66-.22-1.13-.42-1.99-.86-3.28-2.86-3.38-2.99-.1-.13-.81-1.08-.81-2.06 0-.98.51-1.46.7-1.66.18-.2.4-.25.53-.25h.38c.12 0 .29-.05.45.34.16.4.56 1.37.61 1.47.05.1.08.22.02.35-.07.13-.1.21-.2.33-.1.12-.21.26-.3.35-.1.1-.2.21-.09.41.12.2.52.86 1.12 1.39.77.68 1.42.89 1.62.99.2.1.32.08.43-.05.12-.13.5-.58.63-.78.13-.2.26-.16.45-.1.18.07 1.17.55 1.37.65.2.1.33.15.38.23.05.08.05.48-.11.94z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#E1306C" />
          <rect
            x="6.5"
            y="6.5"
            width="11"
            height="11"
            rx="3.2"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.65"
          />
          <circle cx="12" cy="12" r="2.7" fill="none" stroke="#FFFFFF" strokeWidth="1.65" />
          <circle cx="15.35" cy="8.65" r="0.95" fill="#FFFFFF" />
        </svg>
      );
    case 'facebook':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#1877F2" />
          <path
            d="M13.3 19.2v-6.5h2.15l.35-2.55H13.3V8.55c0-.74.22-1.25 1.28-1.25h1.34V5.02c-.23-.03-1.03-.1-1.97-.1-1.96 0-3.3 1.19-3.3 3.38v1.85H8.5v2.55h2.15v6.5h2.65z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'youtube':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#FF0000" />
          <rect x="5.4" y="7.8" width="13.2" height="8.4" rx="2.4" fill="#FFFFFF" />
          <polygon points="10.4,9.8 14.8,12 10.4,14.2" fill="#FF0000" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#0B0F14" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" />
          <path
            d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z"
            fill="#25F4EE"
            transform="translate(-0.55, -0.35)"
          />
          <path
            d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z"
            fill="#FE2C55"
            transform="translate(0.55, 0.35)"
          />
          <path
            d="M14.3 6.2c.35 1.45 1.38 2.45 2.75 2.62v1.92a4.6 4.6 0 0 1-2.65-.86v4.12a3.7 3.7 0 1 1-3.25-3.67v2a1.75 1.75 0 1 0 1.3 1.69V6.2h1.85z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'x':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="11" fill="#111827" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="1" />
          <path
            d="M14.95 6.8h1.95l-4.26 4.86 5.01 6.62h-3.92l-3.07-4.01-3.51 4.01H5.2l4.55-5.2L4.95 6.8h4.02l2.77 3.66L14.95 6.8zm-.68 10.31h1.08L8.38 7.91H7.22l7.05 9.2z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}
