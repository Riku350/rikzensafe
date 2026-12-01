import React from 'react';

interface RikzenLogoProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

/**
 * RIKZEN SAFE brand emblem: crisp shield & vault dial in modern fintech blue
 * with subtle gold RIKZEN rim & delicate radial spider-web geometry on white.
 */
export const RikzenLogo: React.FC<RikzenLogoProps> = ({
  size = 40,
  animated = false,
  className = '',
}) => {
  const blueGradId = React.useId();
  const goldGradId = React.useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="RIKZEN SAFE emblem"
    >
      <defs>
        <linearGradient id={blueGradId} x1="18" y1="10" x2="102" y2="110" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="20" y1="14" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DFC26F" />
          <stop offset="50%" stopColor="#C5A34A" />
          <stop offset="100%" stopColor="#A68532" />
        </linearGradient>
      </defs>

      {/* Clean Shield Base */}
      <path
        d="M60 10L102 26V58C102 83 84 102 60 110C36 102 18 83 18 58V26L60 10Z"
        fill="#FFFFFF"
        stroke={`url(#${blueGradId})`}
        strokeWidth="4.2"
        strokeLinejoin="round"
      />

      {/* Subtle spider-web radial geometry inside shield */}
      <g stroke="#2563EB" strokeOpacity="0.14" strokeWidth="1">
        <line x1="60" y1="58" x2="60" y2="18" />
        <line x1="60" y1="58" x2="94" y2="32" />
        <line x1="60" y1="58" x2="97" y2="64" />
        <line x1="60" y1="58" x2="82" y2="95" />
        <line x1="60" y1="58" x2="60" y2="104" />
        <line x1="60" y1="58" x2="38" y2="95" />
        <line x1="60" y1="58" x2="23" y2="64" />
        <line x1="60" y1="58" x2="26" y2="32" />
        <polygon
          points="60,40 74,46 77,60 69,73 60,76 51,73 43,60 46,46"
          fill="none"
        />
        <polygon
          points="60,26 84,36 89,61 76,84 60,91 44,84 31,61 36,36"
          fill="none"
        />
      </g>

      {/* Subtle Gold Inner Shield Accent */}
      <path
        d="M60 17L95 30.5V58C95 79 79.5 95.5 60 102.5C40.5 95.5 25 79 25 58V30.5L60 17Z"
        stroke={`url(#${goldGradId})`}
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill="#EFF6FF"
        fillOpacity="0.45"
      />

      {/* Inner Vault Dial Ring */}
      <circle
        cx="60"
        cy="58"
        r="19"
        stroke={`url(#${blueGradId})`}
        strokeWidth="3"
        fill="#FFFFFF"
      />
      <circle
        cx="60"
        cy="58"
        r="13.5"
        stroke={`url(#${goldGradId})`}
        strokeWidth="1.8"
        strokeDasharray="4 3"
        className={animated ? 'origin-[60px_58px] animate-[spin_22s_linear_infinite]' : ''}
      />

      {/* Vault Keyhole Core */}
      <circle cx="60" cy="54.5" r="4.2" fill={`url(#${blueGradId})`} />
      <path d="M58 57.5L56.5 67H63.5L62 57.5H58Z" fill={`url(#${blueGradId})`} />
    </svg>
  );
};
