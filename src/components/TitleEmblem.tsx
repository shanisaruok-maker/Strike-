import React from 'react';

export const TitleEmblem: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  return (
    <div className="flex flex-col items-center select-none">
      <svg
        viewBox="0 0 640 128"
        className={compact ? 'w-[280px] sm:w-[360px] h-auto' : 'w-[310px] sm:w-[460px] md:w-[540px] h-auto'}
        role="img"
        aria-label="TYPE STRIKE"
      >
        <defs>
          <linearGradient id="tsPlate" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id="tsAmber" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Crosshair wing accents */}
        <line x1="28" y1="64" x2="88" y2="64" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="2" />
        <polygon points="94,64 106,57 106,71" fill="#F59E0B" />
        <line x1="552" y1="64" x2="612" y2="64" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="2" />
        <polygon points="546,64 534,57 534,71" fill="#F59E0B" />

        {/* Subtle targeting bracket arcs */}
        <path d="M122 24 L112 24 L112 104 L122 104" fill="none" stroke="#94A3B8" strokeOpacity="0.32" strokeWidth="2" />
        <path d="M518 24 L528 24 L528 104 L518 104" fill="none" stroke="#94A3B8" strokeOpacity="0.32" strokeWidth="2" />

        {/* Display wordmark */}
        <text
          x="320"
          y="78"
          textAnchor="middle"
          fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif"
          fontWeight="700"
          fontSize="74"
          letterSpacing="6"
          stroke="#05080F"
          strokeWidth="8"
          paintOrder="stroke fill"
        >
          <tspan fill="url(#tsPlate)">TYPE </tspan>
          <tspan fill="url(#tsAmber)">STRIKE</tspan>
        </text>

        {/* Under-wing strike rule */}
        <rect x="200" y="96" width="240" height="3" rx="1.5" fill="#38BDF8" fillOpacity="0.65" />
        <rect x="284" y="95" width="72" height="5" rx="2.5" fill="#F59E0B" />
      </svg>
    </div>
  );
};
