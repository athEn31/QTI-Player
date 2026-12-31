import React from 'react';

interface SeoHeroGraphicProps {
  variant?: 'features' | 'workflow' | 'faq' | 'about';
}

const SeoHeroGraphic: React.FC<SeoHeroGraphicProps> = ({ variant = 'features' }) => {
  if (variant === 'workflow') {
    return (
      <div className="seo-hero-graphic" aria-hidden="true">
        <svg viewBox="0 0 420 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="210" cy="140" r="120" fill="#d9e6f5" />

          {/* Connecting pipeline path */}
          <path
            d="M118 78 H210 C228 78 228 140 210 140 H126 C108 140 108 206 126 206 H276"
            stroke="#9eb1c7"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />

          {/* Step 1 */}
          <g transform="translate(36 44)">
            <rect width="164" height="62" rx="14" fill="#ffffff" stroke="#15294b" strokeWidth="2" />
            <rect x="12" y="14" width="28" height="28" rx="8" fill="#15294b" />
            <text x="22.5" y="32.5" fill="#ffffff" fontSize="13" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">1</text>
            <text x="50" y="27" fill="#15294b" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Import QTI / Math</text>
            <rect x="50" y="36" width="84" height="6" rx="3" fill="#52637c" fillOpacity="0.4" />
          </g>

          {/* Step 2 */}
          <g transform="translate(220 44)">
            <rect width="164" height="62" rx="14" fill="#ffffff" stroke="#cbd7e5" strokeWidth="2" />
            <rect x="12" y="14" width="28" height="28" rx="8" fill="#e3ecf8" />
            <text x="22" y="32.5" fill="#15294b" fontSize="13" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">2</text>
            <text x="50" y="27" fill="#15294b" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Plot &amp; Construct</text>
            <path d="M52 44 C64 32, 82 48, 98 34" stroke="#2d6cdf" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Step 3 */}
          <g transform="translate(36 172)">
            <rect width="164" height="62" rx="14" fill="#ffffff" stroke="#cbd7e5" strokeWidth="2" />
            <rect x="12" y="14" width="28" height="28" rx="8" fill="#e9f7ef" />
            <text x="22" y="32.5" fill="#13733f" fontSize="13" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">3</text>
            <text x="50" y="27" fill="#15294b" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Test &amp; Audit</text>
            <rect x="50" y="36" width="58" height="14" rx="7" fill="#e9f7ef" />
            <text x="59" y="46" fill="#13733f" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">WCAG AA</text>
          </g>

          {/* Step 4 */}
          <g transform="translate(220 172)">
            <rect width="164" height="62" rx="14" fill="#15294b" />
            <rect x="12" y="14" width="28" height="28" rx="8" fill="#ffffff" fillOpacity="0.16" />
            <text x="22" y="32.5" fill="#ffffff" fontSize="13" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">4</text>
            <text x="50" y="27" fill="#ffffff" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Export Clean</text>
            <text x="50" y="44" fill="#d9e6f5" fontSize="9.5" fontWeight="600" fontFamily="Figtree, system-ui, sans-serif">XML · SVG · PDF</text>
          </g>
        </svg>
      </div>
    );
  }

  if (variant === 'faq') {
    return (
      <div className="seo-hero-graphic" aria-hidden="true">
        <svg viewBox="0 0 420 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="218" cy="142" r="120" fill="#d9e6f5" />

          {/* Main Q&A card */}
          <g transform="translate(44 36)">
            <rect width="290" height="196" rx="20" fill="#ffffff" stroke="#15294b" strokeWidth="2" />
            {/* Topic pills */}
            <rect x="18" y="18" width="60" height="20" rx="10" fill="#15294b" />
            <text x="28" y="31.5" fill="#ffffff" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">QTI 3.0</text>
            <rect x="84" y="18" width="56" height="20" rx="10" fill="#e3ecf8" />
            <text x="95" y="31.5" fill="#15294b" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">2D / 3D</text>
            <rect x="146" y="18" width="56" height="20" rx="10" fill="#e9f7ef" />
            <text x="157" y="31.5" fill="#13733f" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">AI Fix</text>

            {/* Question row 1 (expanded) */}
            <rect x="18" y="52" width="254" height="66" rx="12" fill="#f7fafe" stroke="#2d6cdf" strokeWidth="1.5" />
            <circle cx="36" cy="71" r="9" fill="#15294b" />
            <text x="33" y="74.5" fill="#ffffff" fontSize="10" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">?</text>
            <rect x="52" y="66" width="140" height="8" rx="4" fill="#15294b" fillOpacity="0.85" />
            <rect x="30" y="88" width="222" height="6" rx="3" fill="#52637c" fillOpacity="0.45" />
            <rect x="30" y="100" width="170" height="6" rx="3" fill="#52637c" fillOpacity="0.35" />

            {/* Question row 2 */}
            <rect x="18" y="128" width="254" height="24" rx="10" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.2" />
            <rect x="30" y="137" width="150" height="6" rx="3" fill="#15294b" fillOpacity="0.65" />
            <path d="M250 137l4 4 4-4" stroke="#15294b" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />

            {/* Question row 3 */}
            <rect x="18" y="159" width="254" height="24" rx="10" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.2" />
            <rect x="30" y="168" width="124" height="6" rx="3" fill="#15294b" fillOpacity="0.65" />
            <path d="M250 168l4 4 4-4" stroke="#15294b" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </g>

          {/* Floating Answer Badge */}
          <g transform="translate(274 188)">
            <rect width="114" height="46" rx="14" fill="#13733f" />
            <circle cx="24" cy="23" r="10" fill="#ffffff" fillOpacity="0.2" />
            <path d="M19.5 23l3 3 5.5-6" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="42" y="27" fill="#ffffff" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Answers</text>
          </g>
        </svg>
      </div>
    );
  }

  if (variant === 'about') {
    return (
      <div className="seo-hero-graphic" aria-hidden="true">
        <svg viewBox="0 0 420 280" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="212" cy="140" r="120" fill="#d9e6f5" />

          {/* Browser-first workspace frame */}
          <g transform="translate(46 42)">
            <rect width="318" height="190" rx="18" fill="#ffffff" stroke="#15294b" strokeWidth="2" />
            <path d="M2 34H316" stroke="#cbd7e5" strokeWidth="1.5" />
            <circle cx="20" cy="18" r="4.5" fill="#cbd7e5" />
            <circle cx="34" cy="18" r="4.5" fill="#cbd7e5" />
            <circle cx="48" cy="18" r="4.5" fill="#cbd7e5" />
            <rect x="74" y="11" width="160" height="14" rx="7" fill="#e3ecf8" />

            {/* 3 pillar blocks inside */}
            <rect x="20" y="52" width="84" height="114" rx="12" fill="#f7fafe" stroke="#cbd7e5" strokeWidth="1.4" />
            <rect x="34" y="66" width="26" height="26" rx="8" fill="#15294b" />
            <path d="M41 79l4 4 8-8" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="32" y="112" fill="#15294b" fontSize="10" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Standards</text>
            <rect x="32" y="124" width="56" height="6" rx="3" fill="#52637c" fillOpacity="0.4" />
            <rect x="32" y="136" width="42" height="6" rx="3" fill="#52637c" fillOpacity="0.3" />

            <rect x="117" y="52" width="84" height="114" rx="12" fill="#f7fafe" stroke="#cbd7e5" strokeWidth="1.4" />
            <rect x="131" y="66" width="26" height="26" rx="8" fill="#2d6cdf" />
            <circle cx="144" cy="79" r="6" stroke="#ffffff" strokeWidth="2" />
            <text x="129" y="112" fill="#15294b" fontSize="10" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Precision</text>
            <rect x="129" y="124" width="56" height="6" rx="3" fill="#52637c" fillOpacity="0.4" />
            <rect x="129" y="136" width="42" height="6" rx="3" fill="#52637c" fillOpacity="0.3" />

            <rect x="214" y="52" width="84" height="114" rx="12" fill="#e9f7ef" stroke="#a9dfc0" strokeWidth="1.4" />
            <rect x="228" y="66" width="26" height="26" rx="8" fill="#13733f" />
            <rect x="236" y="77" width="10" height="7" rx="1.5" stroke="#ffffff" strokeWidth="1.6" />
            <path d="M238.5 77v-2a2.5 2.5 0 0 1 5 0v2" stroke="#ffffff" strokeWidth="1.6" />
            <text x="226" y="112" fill="#13733f" fontSize="10" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Private</text>
            <rect x="226" y="124" width="56" height="6" rx="3" fill="#13733f" fillOpacity="0.4" />
            <rect x="226" y="136" width="42" height="6" rx="3" fill="#13733f" fillOpacity="0.3" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="seo-hero-graphic" aria-hidden="true">
      <svg viewBox="0 0 420 280" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Soft backdrop circle */}
        <circle cx="220" cy="142" r="122" fill="#d9e6f5" />
        <circle cx="322" cy="72" r="36" fill="#e3ecf8" stroke="#cbd7e5" strokeWidth="1.5" />

        {/* Back card: Graph Studio mini preview */}
        <g transform="translate(168 24)">
          <rect width="228" height="162" rx="18" fill="#ffffff" stroke="#cbd7e5" strokeWidth="2" />
          <rect x="14" y="14" width="66" height="18" rx="9" fill="#e3ecf8" />
          <text x="24" y="26.5" fill="#15294b" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">
            GRAPH 2D
          </text>
          {/* Grid lines */}
          <path d="M24 52H208M24 78H208M24 104H208M24 130H208" stroke="#eef3f8" strokeWidth="1.2" />
          <path d="M54 44V142M92 44V142M130 44V142M168 44V142M206 44V142" stroke="#eef3f8" strokeWidth="1.2" />
          {/* Axes */}
          <path d="M24 104H208M112 44V142" stroke="#9eb1c7" strokeWidth="1.5" />
          {/* Shaded region under curve */}
          <path
            d="M72 104 C88 64, 128 60, 152 104 Z"
            fill="#2d6cdf"
            fillOpacity="0.18"
          />
          {/* Smooth curve */}
          <path
            d="M32 132 C68 128, 86 58, 118 64 C146 70, 166 126, 202 56"
            stroke="#15294b"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Intersection / dependent points */}
          <circle cx="72" cy="104" r="4.5" fill="#2d6cdf" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="152" cy="104" r="4.5" fill="#2d6cdf" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="118" cy="64" r="4.5" fill="#13733f" stroke="#ffffff" strokeWidth="1.5" />
        </g>

        {/* Front card: QTI Item + QA Check */}
        <g transform="translate(22 86)">
          <rect width="236" height="168" rx="18" fill="#ffffff" stroke="#15294b" strokeWidth="2" />
          <rect x="16" y="16" width="58" height="18" rx="9" fill="#15294b" />
          <text x="27" y="28.5" fill="#ffffff" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">
            QTI ITEM
          </text>
          <rect x="150" y="16" width="70" height="18" rx="9" fill="#e9f7ef" stroke="#a9dfc0" strokeWidth="1" />
          <text x="161" y="28.5" fill="#13733f" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">
            WCAG AA
          </text>

          <rect x="16" y="48" width="176" height="8" rx="4" fill="#15294b" fillOpacity="0.85" />
          <rect x="16" y="63" width="132" height="7" rx="3.5" fill="#52637c" fillOpacity="0.45" />

          <rect x="16" y="84" width="204" height="28" rx="10" fill="#f7fafe" stroke="#cbd7e5" strokeWidth="1.2" />
          <circle cx="32" cy="98" r="6" fill="#ffffff" stroke="#9eb1c7" strokeWidth="1.5" />
          <rect x="46" y="94.5" width="96" height="7" rx="3.5" fill="#52637c" fillOpacity="0.55" />

          <rect x="16" y="120" width="204" height="30" rx="10" fill="#e9f7ef" stroke="#13733f" strokeWidth="1.5" />
          <circle cx="32" cy="135" r="7" fill="#13733f" />
          <path d="M28.8 135.2l2.1 2.1 4.2-4.4" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="46" y="131.5" width="114" height="7" rx="3.5" fill="#13733f" fillOpacity="0.8" />
        </g>

        {/* Floating XML / Export pill */}
        <g transform="translate(274 204)">
          <rect width="124" height="44" rx="14" fill="#15294b" />
          <path d="M22 20l-5 4 5 4m12-8 5 4-5 4m-4-10-4 12" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <text x="50" y="29" fill="#ffffff" fontSize="11" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">
            XML · SVG
          </text>
        </g>
      </svg>
    </div>
  );
};

export default SeoHeroGraphic;
