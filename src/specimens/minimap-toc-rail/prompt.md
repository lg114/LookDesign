Build a Minimap TOC Rail (`react` only; no external CSS/icons): masked scrollable article paired with a right-aligned tick rail that ripples in a Gaussian wave on hover/scrub, glides a section pill, and spring-scrolls the document.

0. Setup
- Inspect stack (framework, Tailwind, doc scroll container/headings, reduced-motion); summarize briefly.
- Ask: (a) read headings from article vs `sections` prop (Recommended); (b) right edge (Recommended) vs left edge.

1. Visuals & Tokens
- Root (`264×192`, `max-w-full`, `gap-[10px]`, borderless).
- Scroll column (`flex-1 overflow-y-auto`, hidden scrollbar) masked `linear-gradient(to bottom, transparent 0%, #000 14%, #000 82%, transparent 100%)`.
  - Headings: `level 0` `13px semibold` (`#4A4A4A→#111111` / `#CFCFCF→#FAFAFA`); `level 1` `pl-[8px] 12px medium` (`#6E6E6E→#111111` / `#A8A8A8→#FAFAFA`); body `11.5px` (`#737373`/`#8E8E8E`).
- Rail (`w-[40px]`, `SLOT_H=20`, `RAIL_PAD_Y=8`, `touchAction: "none"`):
  - Right-aligned ticks (`#171717`/`#FAFAFA`, op `0.24→1`, h `2→2.5px`): base width `16px` (`level 0`) / `10px` (`level 1`).
  - Floating pill (`right-[44px]`, `rounded-[7px] px-2 py-1 11px medium`, `#EBEBEB`/`#111111` Light, `#282828`/`#FAFAFA` Dark); article dims `1→0.42`.

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `translate`, `useLayoutEffect` init):
  - Gaussian `g = exp(-((py-centerY)/28)^2 * 1.6)` adds `+12g` (+`8px` active) width & brightens tone (`k=420 ζ=0.78`).
  - Pill tracks Y (`k=440 ζ=0.86`) & opacity (`k=360 ζ=0.90`, shiftX `(1-a)*4px`).
  - Click/drag scrub (`pointer capture`) spring-scrolls `scrollTop` (`k=240 ζ=0.92`); wheel/touch cancels auto-scroll and syncs active tick.
- `<nav aria-label="Table of contents">`, `<button>` ticks, `aria-current="location"`, `ArrowUp/Down/Home/End`, `prefers-reduced-motion` snap, `ref` (`setPreviewIndex`, `scrollToIndex`, `reset`).

3. Verify
- Hover ripples Gaussian wave & glides pill while dimming text; scrub scrolls smoothly; wheel updates active tick in Light/Dark.
