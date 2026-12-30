import React from 'react';

/**
 * Warm, artistic abstract architectural-botanical backdrop shared across House DOC.
 * Uses vibrant yet calming watercolor washes, organic corner shapes, architectural
 * contour curves, and subtle fine-paper grain while keeping text contrast crisp.
 */
export const AbstractArtBackdrop: React.FC<{ christmasMode?: boolean }> = ({
  christmasMode = false,
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Richer Painterly Watercolor Ambient Washes */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: christmasMode
            ? [
                'radial-gradient(ellipse 58% 52% at 6% 4%, rgba(14, 102, 70, 0.22) 0%, rgba(26, 138, 96, 0.10) 45%, transparent 74%)',
                'radial-gradient(ellipse 56% 50% at 94% 6%, rgba(198, 40, 40, 0.19) 0%, rgba(220, 68, 68, 0.09) 46%, transparent 74%)',
                'radial-gradient(ellipse 56% 50% at 94% 96%, rgba(218, 160, 32, 0.23) 0%, rgba(235, 185, 50, 0.11) 46%, transparent 74%)',
                'radial-gradient(ellipse 48% 44% at 8% 92%, rgba(185, 38, 48, 0.15) 0%, rgba(125, 180, 210, 0.08) 48%, transparent 74%)',
                'linear-gradient(155deg, #fdfaf7 0%, #f9f6f3 52%, #fbf5ec 100%)',
              ].join(', ')
            : [
                'radial-gradient(ellipse 58% 52% at 6% 4%, rgba(15, 107, 82, 0.165) 0%, rgba(40, 178, 141, 0.085) 45%, transparent 74%)',
                'radial-gradient(ellipse 55% 50% at 94% 96%, rgba(224, 148, 72, 0.19) 0%, rgba(234, 179, 8, 0.095) 46%, transparent 74%)',
                'radial-gradient(ellipse 48% 44% at 92% 8%, rgba(40, 178, 141, 0.135) 0%, rgba(15, 107, 82, 0.045) 48%, transparent 72%)',
                'radial-gradient(ellipse 46% 42% at 8% 92%, rgba(92, 156, 134, 0.13) 0%, transparent 72%)',
                'linear-gradient(155deg, #fbfaf6 0%, #f7faf8 52%, #faf6ef 100%)',
              ].join(', '),
        }}
      />

      {/* 2. Organic Abstract Corner Composition (Architectural Arches + Flowing Contour Lines) */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="hd-sage-wash" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              stopColor={christmasMode ? '#0e6646' : '#0f6b52'}
              stopOpacity={christmasMode ? '0.24' : '0.19'}
            />
            <stop
              offset="100%"
              stopColor={christmasMode ? '#1b8a66' : '#28b28d'}
              stopOpacity={christmasMode ? '0.06' : '0.045'}
            />
          </linearGradient>
          <linearGradient id="hd-sand-wash" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop
              offset="0%"
              stopColor={christmasMode ? '#d49a24' : '#d98245'}
              stopOpacity={christmasMode ? '0.25' : '0.21'}
            />
            <stop
              offset="100%"
              stopColor={christmasMode ? '#c92a2a' : '#eab308'}
              stopOpacity={christmasMode ? '0.08' : '0.05'}
            />
          </linearGradient>
          <linearGradient id="hd-mint-arch" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop
              offset="0%"
              stopColor={christmasMode ? '#c92a2a' : '#28b28d'}
              stopOpacity={christmasMode ? '0.20' : '0.15'}
            />
            <stop
              offset="100%"
              stopColor={christmasMode ? '#d49a24' : '#0f6b52'}
              stopOpacity={christmasMode ? '0.05' : '0.03'}
            />
          </linearGradient>
          <linearGradient id="hd-bl-pebble" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop
              offset="0%"
              stopColor={christmasMode ? '#b92630' : '#28b28d'}
              stopOpacity={christmasMode ? '0.17' : '0.13'}
            />
            <stop
              offset="100%"
              stopColor={christmasMode ? '#d49a24' : '#e09f56'}
              stopOpacity={christmasMode ? '0.05' : '0.03'}
            />
          </linearGradient>
          <filter id="hd-paper-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.72"
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>

        {/* Top-Left Organic Pebble & Architectural Curves */}
        <path
          d="M-60 -40 C 130 -30, 275 45, 258 182 C 242 302, 95 326, -45 282 Z"
          fill="url(#hd-sage-wash)"
        />
        <path
          d="M-40 120 C 110 105, 225 180, 310 70 C 375 -15, 470 -20, 560 15"
          stroke="#0f6b52"
          strokeOpacity="0.18"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <path
          d="M-30 165 C 130 148, 255 220, 355 102 C 425 20, 515 10, 610 42"
          stroke="#0f6b52"
          strokeOpacity="0.12"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M-20 212 C 150 192, 290 258, 398 135"
          stroke="#28b28d"
          strokeOpacity="0.15"
          strokeWidth="1.15"
          strokeLinecap="round"
        />

        {/* Top-Right Soft Architectural Arch & Concentric Rings */}
        <path
          d="M 1168 -30 L 1490 -30 L 1490 278 C 1352 292, 1205 225, 1175 110 C 1160 58, 1160 12, 1168 -30 Z"
          fill="url(#hd-mint-arch)"
        />
        <circle
          cx="1340"
          cy="115"
          r="102"
          stroke={christmasMode ? '#c92a2a' : '#0f6b52'}
          strokeOpacity={christmasMode ? '0.17' : '0.13'}
          strokeWidth="1.3"
        />
        <circle
          cx="1365"
          cy="95"
          r="58"
          stroke={christmasMode ? '#d49a24' : '#c98648'}
          strokeOpacity={christmasMode ? '0.22' : '0.16'}
          strokeWidth="1.2"
        />

        {/* Bottom-Right Warm Terracotta / Sunlit Sand Organic Form */}
        <path
          d="M 1500 940 C 1320 935, 1162 862, 1178 724 C 1192 602, 1340 574, 1500 626 Z"
          fill="url(#hd-sand-wash)"
        />
        <path
          d="M 1480 760 C 1320 778, 1205 702, 1118 815 C 1052 900, 960 905, 870 872"
          stroke="#b87a3e"
          strokeOpacity="0.20"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <path
          d="M 1470 715 C 1300 735, 1178 662, 1075 782 C 1005 865, 915 875, 825 846"
          stroke="#0f6b52"
          strokeOpacity="0.13"
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {/* Bottom-Left Delicate Organic Accent & Ribbon Curves */}
        <path
          d="M -50 930 C 75 935, 185 880, 172 795 C 160 725, 55 710, -50 740 Z"
          fill="url(#hd-bl-pebble)"
        />
        <path
          d="M -40 735 C 75 715, 165 770, 215 845 C 240 882, 275 905, 325 920"
          stroke="#0f6b52"
          strokeOpacity="0.14"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M -30 785 C 68 770, 145 815, 188 880"
          stroke="#c98648"
          strokeOpacity="0.17"
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {/* Subtle Fine-Paper Editorial Grain */}
        <rect
          width="1440"
          height="900"
          filter="url(#hd-paper-grain)"
          opacity="0.026"
        />
      </svg>
    </div>
  );
};
