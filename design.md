# QTI Player & Graph Studio — Design System (`design.md`)

Strict UI/UX reference for all pages, panels, cards, inputs, buttons, and overlays. Every new component or feature must follow these conventions.

---

## 1. Color Palette & Theme Tokens

| Token | Value | Usage |
|---|---|---|
| `--bg` | `#e6eef6` | App/workspace canvas background |
| `--card` | `#ffffff` | Primary card, modal, and panel surface |
| `--tint` | `#eef4fb` | Subtle surface tint, accordion headers, hover fills |
| `--navy` | `#15294b` | Primary brand dark navy, active pills, dark floating docks, primary buttons |
| `--navy2` | `#24427a` | Hover state for `--navy` elements |
| `--ink` | `#15294b` | Primary text & headings |
| `--mute` | `#52637c` | Secondary/muted text, captions, placeholders |
| `--line` | `#cbd7e5` | Standard borders, card outlines, dividers |
| `--edge` | `#9fb1c8` | Hover/focused input borders |
| `--bad` | `#b42318` / `#d14856` | Validation errors & destructive hover states |
| `--shadow` | `0 14px 34px rgb(21 41 75 / 0.16)` | Floating cards, popovers, zoom pill, playback dock |

---

## 2. Typography

- **Primary Font Stack:** `Figtree, "Segoe UI Variable Text", "Avenir Next", "Segoe UI", system-ui, sans-serif`
- **Base Body:** `15px / 1.55`, color `var(--ink)`
- **Monospace (equations, formulas, coordinates, HUD):** `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
- **Hierarchy:**
  - Page `h1`: `1.2rem`, `font-weight: 600`
  - Panel `h2`: `1.0rem`–`1.15rem`, `font-weight: 600`–`700`
  - Section / Accordion headers: `0.84rem`, `font-weight: 700`, color `var(--navy)`
  - Field labels: `0.8rem`, `font-weight: 700`, color `var(--ink)`, `line-height: 1.25` (always reset inherited `margin: 0` inside custom panels so `WorksheetExportPage.css` global `label` margins don't break alignment)
  - Helper text (`.worksheet-help`): `0.8rem`, color `var(--mute)`

---

## 3. Radii & Elevation

- **Outer Workspace Cards** (`.worksheet-card`, `.graph-preview`): `border-radius: 24px`, `1px solid var(--line)`, `box-shadow: var(--shadow)`
- **Inner Graph Stage** (`.graph-stage`): `border-radius: 0 0 23px 23px` (flush top against `.graph-bar`, rounded bottom matching outer card)
- **Sub-cards & Accordions** (`.dyn-card-group`, `.dyn-top-card`, `.graph-object`): `border-radius: 13px`
- **Inputs & Dropdowns:** `border-radius: 10px`, `height: 36px`, `min-height: 36px`
- **Pills, Toggles, Floating Docks, Action Buttons:** `border-radius: 99px` (or `50%` for square icon circles)

---

## 4. Buttons & Interactive Controls

1. **Primary Button (`.worksheet-primary`):**
   - `background: var(--navy)`, `border: 1px solid var(--navy)`, `color: #ffffff`, `font-weight: 600`, `border-radius: 99px`
   - Hover: `background: var(--navy2)`
2. **Secondary / Toolbar Pill Button:**
   - `background: var(--card)`, `border: 1px solid var(--line)`, `color: var(--ink)`, `border-radius: 99px`, `min-height: 2.4rem`
   - Hover: `border-color: #8fa3bd`, `background: var(--tint)`
3. **Icon-Only Toolbar Buttons (`.graph-gear`, `Fit`, `Box Select`, `Tools`, `Fullscreen`):**
   - Always use `lucide-react` or crisp 2px-stroke SVGs with `title` and `aria-label` (no verbose text labels on icon toolbar buttons).
   - Circular `36px × 36px`, `border-radius: 99px`.
4. **Compact Dark `+` / `−` Circle Buttons (`.dyn-mini-btn`):**
   - `24px × 24px`, `border-radius: 50%`, `background: var(--navy)`, `color: #ffffff`, `padding: 0`. Never inherit large pill `min-height`/`padding`.
5. **Standalone Delete / Remove Icons (`.dyn-icon-plain`):**
   - No outer border or oval pill (`border: 0`, `background: transparent`, `color: var(--mute)`), turning `#b42318` on hover.
6. **Dark Floating Docks (`.graph-zoom-float`, `.dyn-playback-dock`, `.dyn-hud`, `.dyn-cam-reset`):**
   - `background: var(--navy)`, `border: 1px solid var(--navy)`, `color: #ffffff`, `border-radius: 99px`, `box-shadow: var(--shadow)`.
   - Collapsible docks (e.g. `.dyn-playback-dock`) must lock fixed `height: 40px` (`32px` inner toggle) and expand smoothly left-to-right.
7. **Segmented Mode Toggle (`.graph-mode-toggle`):**
   - `2D | 3D | <Orbit icon>` inside a single pill track with animated `--navy` sliding indicator (`::before`).

---

## 5. Forms, Dropdowns & Sliders

- **Always use `<CustomSelect>`** (never raw `<select>`) for dropdowns so every menu has the consistent chevron icon, portal positioning (`placement="auto" | "up" | "down"`), and rounded menu card.
- **Uniform Control Sizing:** All `<input type="text">`, `<input type="number">`, and `.custom-select-trigger` controls inside inspector/settings cards must share `height: 36px`, `border-radius: 10px`, `padding: 0 0.65rem`, `border: 1px solid var(--line)`, `background: #ffffff`, `font-size: 0.84rem`–`0.86rem`.
- **Math Expression Inputs:** Include the small floating `<Keyboard size={14} />` trigger inside `.graph-math-input-wrap` (`padding-right: 2.3rem`) that opens the draggable, no-scrollbar bottom `MathKeyboard` without stealing focus.
- **Sliders:** Use `accent-color: var(--navy)`. Place numeric readouts (`tabular-nums`) inline beside the slider or cleanly in the header, never cramped.
- **Checkboxes:** Always inline (`flex-direction: row`, `align-items: center`, `gap: 0.38rem`–`0.5rem`), never stacked vertically above their label.

---

## 6. Accordion & Card Layout Rules

- **Collapsible Sections (`.dyn-card-group`):**
  - Header (`<summary>`): `background: var(--tint)`, `color: var(--navy)`, `font-weight: 700`, left icon + title, right rotating `ChevronDown` (`-90deg` when closed).
  - Body: uniform padding (`0.65rem`) and uniform vertical/grid gap (`0.5rem`).
- **Grid Alignment:**
  - Always set `align-items: end` on multi-column form grids (`.dyn-grid-2`, `.dyn-grid-3`, `.dyn-proj-grid`, `.graph-extra`) and zero out inherited `margin-top` on `label`, `input`, and `.custom-select` inside those grids so `<CustomSelect>` and `<input>` align on the exact same baseline.

---

## 7. Production CSS & Specificity Rules

- **Never rely on stylesheet import order:** Vite production builds (`npm run build`) can reorder CSS chunks relative to `npm run dev`.
- **Scope overrides with higher specificity:** Prefix Graph Studio overrides with `.graph-tool` or panel classes (e.g., `.graph-tool .worksheet-card.graph-preview { padding: 0; }`) so they always beat base rules in `WorksheetExportPage.css`.
- **Focus & Accessibility:** Preserve `:focus-visible { outline: 3px solid #2d6cdf; outline-offset: 2px; }`, `aria-label` on all icon buttons, and `box-sizing: border-box` inside panels/modals.
