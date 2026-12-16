import { useState } from 'react';

export const GOP_GOP_LOGO_URL = '/src/assets/images/gop_gop_logo_1797335222475.jpg';
export const GOP_GOP_ICON_URL = '/src/assets/images/gop_gop_icon_1797335222565.jpg';

interface BrandMarkProps {
  variant?: 'full' | 'icon' | 'horizontal';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  className?: string;
}

function RobotFallbackSvg({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#070B19" />
      <rect x="13" y="15" width="38" height="33" rx="14" fill="#334155" />
      <rect x="18" y="21" width="28" height="19" rx="9" fill="#060A17" />
      <circle cx="26" cy="30" r="4" fill="#38BDF8" />
      <circle cx="38" cy="30" r="4" fill="#A855F7" />
      <path d="M27 36.2C29.5 38 34.5 38 37 36.2" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function BrandMark({
  variant = 'horizontal',
  size = 'md',
  showTagline = false,
  className = '',
}: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (variant === 'full') {
    const dim =
      size === 'xl'
        ? 'w-44 h-44'
        : size === 'lg'
          ? 'w-36 h-36'
          : size === 'md'
            ? 'w-28 h-28'
            : 'w-20 h-20';

    return (
      <div className={`flex flex-col items-center text-center select-none ${className}`}>
        <div
          className={`${dim} rounded-3xl overflow-hidden bg-[#070B19] border border-blue-500/25 shadow-lg shadow-indigo-950/50 flex items-center justify-center`}
        >
          {!imgFailed ? (
            <img
              src={GOP_GOP_LOGO_URL}
              alt="GOP GOP AI 3D Robot Mascot Logo"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover scale-[1.06]"
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-3">
              <RobotFallbackSvg className="w-20 h-20" />
              <span className="mt-1 font-display text-sm font-bold tracking-tight text-white">
                GOP GOP AI
              </span>
            </div>
          )}
        </div>
        {showTagline && (
          <p className="mt-3 text-sm text-slate-300 font-medium tracking-wide">
            Your Smart AI Assistant.
          </p>
        )}
      </div>
    );
  }

  if (variant === 'icon') {
    const dim =
      size === 'xl'
        ? 'w-14 h-14'
        : size === 'lg'
          ? 'w-11 h-11'
          : size === 'md'
            ? 'w-9 h-9'
            : 'w-7 h-7';
    return (
      <div
        className={`${dim} rounded-xl overflow-hidden bg-[#070B19] border border-blue-400/30 shrink-0 flex items-center justify-center ${className}`}
      >
        {!imgFailed ? (
          <img
            src={GOP_GOP_ICON_URL}
            alt="GOP GOP AI icon"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.18]"
          />
        ) : (
          <RobotFallbackSvg className="w-full h-full" />
        )}
      </div>
    );
  }

  // Horizontal lockup for top bar & sidebar
  const iconDim = size === 'lg' ? 'w-10 h-10' : size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <div
        className={`${iconDim} rounded-xl overflow-hidden bg-[#070B19] border border-blue-400/30 shrink-0 flex items-center justify-center`}
      >
        {!imgFailed ? (
          <img
            src={GOP_GOP_ICON_URL}
            alt="GOP GOP AI mascot"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.18]"
          />
        ) : (
          <RobotFallbackSvg className="w-full h-full" />
        )}
      </div>
      <div className="flex flex-col leading-none">
        <span className="font-display font-bold text-base tracking-tight text-white whitespace-nowrap">
          GOP GOP AI
        </span>
        {showTagline && (
          <span className="text-[11px] text-slate-400 mt-1 whitespace-nowrap">
            Your Smart AI Assistant.
          </span>
        )}
      </div>
    </div>
  );
}
