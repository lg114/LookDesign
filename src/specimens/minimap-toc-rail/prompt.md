Build a minimal, borderless, pure-flat dark Minimap TOC Rail layout component pairing a softly masked scrollable document column with a right-aligned column of horizontal outline ticks. Hovering or scrubbing vertically along the rail ripples neighboring ticks outward in a Gaussian proximity wave (`sigma = 28px`) via 2nd-order springs, glides a single floating section title pill alongside the cursor, and smoothly scrolls the content column to the active heading. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing documentation scroll container or heading list, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to feed headings dynamically from an existing article container or accept a `sections` prop array, and (b) whether the rail should sit on the right edge (recommended) or left edge. Wait for my go-ahead.

1. Spatial Layout & Pure Tonal Hierarchy (zero borders, zero shadows)
- Root container: `flex h-[192px] w-[264px] max-w-full items-center gap-[10px]` (scale height to full viewport height in real doc layouts).
- Scrollable article column (`flex-1 min-w-0 overflow-y-auto` with hidden scrollbar) masked vertically with `linear-gradient(to bottom, transparent 0%, #000 14%, #000 82%, transparent 100%)` so lines enter and exit smoothly.
  - Primary sections (`level: 0`): `13px font-semibold` heading (`#CFCFCF` idle -> `#FAFAFA` active); nested subsections (`level: 1`): indented `pl-[8px]`, `12px font-medium` (`#A8A8A8` -> `#FAFAFA`); body copy `11.5px text-[#8E8E8E]`.
- Right-aligned minimap rail (`w-[40px]`, `SLOT_H = 20px`, `RAIL_PAD_Y = 8px`, `touchAction: "none"`):
  - Idle ticks right-anchored (`justify-end`): `16px` wide for `level: 0`, `10px` for `level: 1`, `2px` tall (`2.5px` active/hovered), `rounded-full`, monochrome `#4E4E4E` -> `#FAFAFA`.
  - Single floating label pill (`bg-[#282828] text-[#FAFAFA] rounded-[7px] px-[8px] py-[4px] text-[11px] font-medium`) rides vertically at `right-[44px]` next to the hovered/scrubbed tick (`opacity: 0` at rest), while the article column softly dims (`opacity: 1 -> 0.42`) in lockstep so the floating pill stays razor-legible over any line.

2. Synchronized 2nd-Order Spring Engine (single demand-driven rAF loop, 0% CPU at rest)
- Gaussian hover wave: `g = exp(-((pointerY - centerY) / 28)^2 * 1.6)` adds up to `+12px` width (`+8px` extra for the active tick) and brightens tone toward `#FAFAFA` (`k = 420, zeta = 0.78`).
- Gliding floating pill tracks hovered tick Y (`k = 440, zeta = 0.86`) and opacity (`k = 360, zeta = 0.9`).
- Clicking or vertically dragging (`pointer capture`) along the rail drives spring-interpolated `scrollTop` (`k = 240, zeta = 0.92`), while manual wheel/touch scrolling immediately yields and updates the active tick in real time.

3. Keyboard, Accessibility & Reduced Motion
- Wrap ticks in `<nav aria-label="Table of contents">` with native `<button>` items, `aria-current="location"`, `ArrowUp`/`ArrowDown`/`Home`/`End` focus movement, crisp `focus-visible` outlines, imperative `ref` (`setPreviewIndex`, `scrollToIndex`, `reset`), and instant zero-oscillation fallback under `prefers-reduced-motion: reduce`.

4. Check
- Resting rail shows calm right-aligned ticks with the top section highlighted and no floating pill; hovering down the rail smoothly ripples nearby ticks into a soft Gaussian wave while the floating label glides between section titles; clicking or dragging scrubs the document smoothly, and wheel-scrolling the text updates the active tick back cleanly.
