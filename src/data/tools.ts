export interface ToolDef {
  slug: string;
  name: string;
  path: string;
  description: string;
  category: 'Core' | 'Authoring' | 'Validation' | 'Media & Accessibility' | 'Packaging & Export';
  status: 'live' | 'coming-soon';
  highlights?: string[];
}

export const TOOLS: ToolDef[] = [
  {
    slug: 'render',
    name: 'QTI Renderer',
    path: '/render',
    description: 'Preview QTI 2.1, 2.2 & 3.0 items and ZIP packages with AI Fix, scoring, and TTS.',
    category: 'Core',
    status: 'live',
  },
  {
    slug: 'generate',
    name: 'QTI Builder',
    path: '/generate',
    description: 'Build QTI assessment items visually and export valid XML.',
    category: 'Core',
    status: 'live',
  },
  {
    slug: 'graph-studio',
    name: '2D & 3D Graph Studio',
    path: '/tools/graph-studio',
    description: 'Plot equations, construct geometry, shade regions, and export crisp SVG/PNG diagrams.',
    category: 'Authoring',
    status: 'live',
    highlights: ['Interactive sliders', 'Dynamic geometry & shading', 'SVG and PNG export'],
  },
  {
    slug: 'html',
    name: 'HTML Viewer',
    path: '/html',
    description: 'Side-by-side HTML & CSS previewer with adjustable panes and TTS.',
    category: 'Core',
    status: 'live',
  },
  {
    slug: 'snippet-library',
    name: 'QTI 3.0 Snippet Library',
    path: '/tools/snippet-library',
    description: 'Search QTI 3.0 XML templates for interactions, scoring, feedback, and accessible layouts.',
    category: 'Authoring',
    status: 'live',
    highlights: ['Choice, Match, Gap, Order, Hottext', 'Accessible prompt patterns', 'One-click open in Renderer'],
  },
  {
    slug: 'pdf-worksheet-export',
    name: 'Print & PDF Worksheet Export',
    path: '/tools/pdf-worksheet-export',
    description: 'Render QTI items into clean printable exam sheets and answer keys.',
    category: 'Packaging & Export',
    status: 'live',
    highlights: ['Print-ready pagination', 'Separate teacher answer key', 'MathML & SVG crisp output'],
  },
  {
    slug: 'accessibility-checker',
    name: 'QTI Accessibility Checker',
    path: '/tools/accessibility-checker',
    description: 'Audit QTI XML for WCAG 2.2 AA alt text, ARIA labels, keyboard focus, contrast, and MathML speech.',
    category: 'Media & Accessibility',
    status: 'live',
    highlights: ['WCAG 2.2 AA checks', '1-click safe auto-fixes', 'Contrast, table & audio audit'],
  },
  {
    slug: 'qti-validator',
    name: 'QTI Schema Validator',
    path: '/tools/qti-validator',
    description: 'Validate QTI 2.1, 2.2, and 3.0 XML against official IMS XSD schemas.',
    category: 'Validation',
    status: 'coming-soon',
    highlights: ['XSD 2.1 / 2.2 / 3.0 validation', 'Line-by-line error diagnostics', 'Quick-fix suggestions'],
  },
  {
    slug: 'qti-converter',
    name: 'QTI 2.1 to 3.0 Converter',
    path: '/tools/qti-converter',
    description: 'Migrate legacy QTI 2.x assessment items and tests to QTI 3.0.',
    category: 'Authoring',
    status: 'coming-soon',
    highlights: ['Automatic kebab-case tag mapping', 'Response processing upgrades', 'Batch ZIP conversion'],
  },
  {
    slug: 'ims-package-inspector',
    name: 'IMS Package Inspector',
    path: '/tools/ims-package-inspector',
    description: 'Browse imsmanifest.xml, dependencies, and assets inside QTI ZIP files.',
    category: 'Packaging & Export',
    status: 'coming-soon',
    highlights: ['Manifest tree viewer', 'Broken asset link detector', 'Resource dependency graph'],
  },
  {
    slug: 'qti-diff',
    name: 'QTI Diff & Compare',
    path: '/tools/qti-diff',
    description: 'Compare two versions of a QTI item side by side with XML and visual diffs.',
    category: 'Validation',
    status: 'coming-soon',
    highlights: ['Structured XML diff', 'Side-by-side rendered preview', 'Answer key change alerts'],
  },
];
