import React from 'react';

interface StepGraphicProps {
  step: '1' | '2' | '3' | '4';
}

const StepGraphic: React.FC<StepGraphicProps> = ({ step }) => {
  if (step === '1') {
    return (
      <div className="seo-step-graphic" aria-hidden="true">
        <svg viewBox="0 0 260 156" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="260" height="156" rx="14" fill="#f7fafe" stroke="#d3deeb" strokeWidth="1.5" />
          {/* File drop / XML block */}
          <rect x="16" y="16" width="132" height="124" rx="12" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.5" />
          <rect x="28" y="28" width="44" height="16" rx="8" fill="#15294b" />
          <text x="38" y="39" fill="#ffffff" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">XML</text>
          <rect x="28" y="54" width="96" height="6" rx="3" fill="#15294b" fillOpacity="0.8" />
          <rect x="38" y="68" width="84" height="6" rx="3" fill="#2d6cdf" fillOpacity="0.6" />
          <rect x="38" y="82" width="72" height="6" rx="3" fill="#52637c" fillOpacity="0.4" />
          <rect x="28" y="96" width="92" height="6" rx="3" fill="#15294b" fillOpacity="0.7" />
          <rect x="28" y="114" width="54" height="14" rx="7" fill="#e3ecf8" />
          <text x="37" y="124" fill="#15294b" fontSize="8" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">QTI 3.0</text>

          {/* Right side: ZIP & Snippets */}
          <rect x="160" y="16" width="84" height="56" rx="12" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.5" />
          <path d="M180 34h16l4 4h18a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-38a4 4 0 0 1-4-4V38a4 4 0 0 1 4-4z" fill="#e3ecf8" stroke="#15294b" strokeWidth="1.4" />
          <text x="188" y="51" fill="#15294b" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">.ZIP</text>

          <rect x="160" y="84" width="84" height="56" rx="12" fill="#15294b" />
          <path d="M182 104l-5 4 5 4m14-8 5 4-5 4" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          <text x="174" y="128" fill="#d9e6f5" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">SNIPPETS</text>
        </svg>
      </div>
    );
  }

  if (step === '2') {
    return (
      <div className="seo-step-graphic" aria-hidden="true">
        <svg viewBox="0 0 260 156" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="260" height="156" rx="14" fill="#f7fafe" stroke="#d3deeb" strokeWidth="1.5" />
          {/* Coordinate grid */}
          <rect x="16" y="16" width="228" height="96" rx="12" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.5" />
          <path d="M28 40H232M28 64H232M28 88H232" stroke="#eef3f8" strokeWidth="1.2" />
          <path d="M64 24V104M112 24V104M160 24V104M208 24V104" stroke="#eef3f8" strokeWidth="1.2" />
          <path d="M28 82H232M112 24V104" stroke="#9eb1c7" strokeWidth="1.4" />
          {/* Shaded bounded region */}
          <path d="M74 82 C94 40, 146 38, 174 82 Z" fill="#2d6cdf" fillOpacity="0.2" />
          <path d="M36 96 C72 90, 92 34, 128 42 C160 50, 182 94, 224 34" stroke="#15294b" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="74" cy="82" r="4" fill="#2d6cdf" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="174" cy="82" r="4" fill="#2d6cdf" stroke="#ffffff" strokeWidth="1.5" />
          <rect x="168" y="24" width="66" height="18" rx="9" fill="#e3ecf8" />
          <text x="177" y="36" fill="#15294b" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">Area 6.75</text>

          {/* Slider bar */}
          <rect x="16" y="120" width="228" height="22" rx="11" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.2" />
          <text x="26" y="134" fill="#15294b" fontSize="8.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">a = 1.5</text>
          <path d="M68 131H228" stroke="#d3deeb" strokeWidth="3" strokeLinecap="round" />
          <path d="M68 131H154" stroke="#2d6cdf" strokeWidth="3" strokeLinecap="round" />
          <circle cx="154" cy="131" r="5.5" fill="#15294b" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  if (step === '3') {
    return (
      <div className="seo-step-graphic" aria-hidden="true">
        <svg viewBox="0 0 260 156" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="260" height="156" rx="14" fill="#f7fafe" stroke="#d3deeb" strokeWidth="1.5" />
          {/* Rendered interaction check */}
          <rect x="16" y="16" width="228" height="84" rx="12" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.5" />
          <rect x="28" y="28" width="122" height="7" rx="3.5" fill="#15294b" fillOpacity="0.85" />
          <rect x="28" y="44" width="204" height="22" rx="8" fill="#e9f7ef" stroke="#13733f" strokeWidth="1.4" />
          <circle cx="41" cy="55" r="5.5" fill="#13733f" />
          <path d="M38.5 55l1.8 1.8 3.6-3.8" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="53" y="52" width="96" height="6" rx="3" fill="#13733f" fillOpacity="0.8" />
          <rect x="28" y="72" width="204" height="18" rx="7" fill="#f7fafe" stroke="#d3deeb" strokeWidth="1.2" />
          <circle cx="41" cy="81" r="4.5" fill="#ffffff" stroke="#9eb1c7" strokeWidth="1.4" />
          <rect x="53" y="78" width="76" height="5.5" rx="2.75" fill="#52637c" fillOpacity="0.45" />

          {/* Bottom QA badges: WCAG AA + TTS + AI Fix */}
          <rect x="16" y="112" width="84" height="28" rx="9" fill="#e9f7ef" stroke="#a9dfc0" strokeWidth="1.2" />
          <text x="27" y="129.5" fill="#13733f" fontSize="9" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">WCAG AA ✓</text>

          <rect x="108" y="112" width="60" height="28" rx="9" fill="#e3ecf8" stroke="#cbd7e5" strokeWidth="1.2" />
          <text x="125" y="129.5" fill="#15294b" fontSize="9" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">TTS</text>

          <rect x="176" y="112" width="68" height="28" rx="9" fill="#15294b" />
          <text x="191" y="129.5" fill="#ffffff" fontSize="9" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">AI Fix</text>
        </svg>
      </div>
    );
  }

  return (
    <div className="seo-step-graphic" aria-hidden="true">
      <svg viewBox="0 0 260 156" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="260" height="156" rx="14" fill="#f7fafe" stroke="#d3deeb" strokeWidth="1.5" />
        {/* Worksheet preview */}
        <rect x="20" y="16" width="116" height="124" rx="12" fill="#ffffff" stroke="#15294b" strokeWidth="1.8" />
        <rect x="32" y="28" width="64" height="7" rx="3.5" fill="#15294b" />
        <rect x="32" y="42" width="90" height="5" rx="2.5" fill="#52637c" fillOpacity="0.45" />
        <rect x="32" y="56" width="92" height="32" rx="7" fill="#f7fafe" stroke="#cbd7e5" strokeWidth="1.2" />
        <path d="M40 80 C54 64, 72 64, 92 78" stroke="#2d6cdf" strokeWidth="2" strokeLinecap="round" />
        <rect x="32" y="98" width="44" height="6" rx="3" fill="#52637c" fillOpacity="0.45" />
        <rect x="32" y="110" width="76" height="6" rx="3" fill="#52637c" fillOpacity="0.35" />
        <rect x="32" y="122" width="52" height="6" rx="3" fill="#13733f" fillOpacity="0.6" />

        {/* Export format pills */}
        <rect x="150" y="22" width="90" height="32" rx="10" fill="#15294b" />
        <text x="167" y="41.5" fill="#ffffff" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">QTI XML</text>

        <rect x="150" y="62" width="90" height="32" rx="10" fill="#ffffff" stroke="#cbd7e5" strokeWidth="1.5" />
        <text x="166" y="81.5" fill="#15294b" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">SVG / PNG</text>

        <rect x="150" y="102" width="90" height="32" rx="10" fill="#e9f7ef" stroke="#a9dfc0" strokeWidth="1.4" />
        <text x="162" y="121.5" fill="#13733f" fontSize="9.5" fontWeight="700" fontFamily="Figtree, system-ui, sans-serif">PDF + Key</text>
      </svg>
    </div>
  );
};

export default StepGraphic;
