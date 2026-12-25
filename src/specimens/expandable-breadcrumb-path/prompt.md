Build a tactile Expandable Breadcrumb Path (`Studio / ··· / Specs`): `···` springs open hidden middle levels horizontally w/ zero snap, one shared hover pill glides across items, and ancestor clicks trim deeper levels w/ an inline restore button. Imports: `react`; no external CSS/icons.

## 0. Setup
- Inspect stack (framework, styling, breadcrumb/router, reduced-motion). Confirm: light/dark tokens, default 4-level path vs `segments`, in-place trim + restore vs `onNavigate`.

## 1. Visuals & Tokens
- Items: `13px -0.01em h=26 px-2 r=7`. Root: `12.5×12.5` folder SVG; ancestors `#666666`/`#969696` (`hover #141414`/`#FAFAFA`); current `font-medium #141414`/`#FAFAFA`. Separators: `11×11` chevrons (`#B8B8B8`/`#4D4D4D`).
- Shared hover pill: `h=26 r=7`, L `black/5.5` / D `white/8`. Restore circle: `22×22` (L `black/5` / D `white/7`), opens only when `activeDepth < maxDepth`.

## 2. Physics & Behavior
- Hidden probes measure widths (`>0` guard + `ResizeObserver`).
- Single rAF (`dt<=32ms`, 0% CPU rest, zero static `will-change`, 2D `translate(x,y)` & `"none"` at identity):
  - Ellipsis, segment slots (`translate(-6px->0,0)`), restore: `k=340 ζ=0.78`.
  - Hover pill `(pillX,pillW)` `480/0.82` & `pillVis` `520/0.80` reading live rects after width updates on same frame.
- A11y: `···` unfolds middle; outside click or expanded final leaf refolds; ancestor trims + `onNavigate(seg,idx)`. `<nav aria-label="Breadcrumb">`, `aria-current="page"`, `aria-expanded`, `tabIndex=-1` hidden, `sr-only` status, `prefers-reduced-motion` snaps. `ref`: `previewExpanded`, `previewHover`, `previewDepth`, `reset`.

## 3. Verify
- Rests as `Studio / ··· / Specs`; hover glides pill; `···` fans `Design / Motion`; `Design` trims + restore; outside refolds in L/D.
