Build a minimal, borderless, pure-flat dark Expandable Search component: a quiet `40x40px` circular magnifying-glass button that springs smoothly into a `228px` rounded search pill (fluidly clamped on narrow containers). Clicking opens and focuses the input; typing pops in a circular `×` button that clears without collapsing; blurring while empty or pressing `Escape` retracts smoothly back into the circle. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing header/search controls, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the default `40x40px -> 228px` centered pill or anchor it flush-right inside a header toolbar, and (b) whether to keep the exact dark neutral tokens (`#222222` idle / `#2B2B2B` hover / `#242424` open with subtle `white/18` focus ring) or bind to my theme tokens. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero harsh borders, zero static `will-change`, 2D `translate` only)
- Collapsed state: `40x40px` circle (`rounded-full bg-[#222222]`, hover `bg-[#2B2B2B]`), centered `16x16px` magnifying-glass SVG (`strokeWidth="1.9"`, `#E6E6E6 -> #FAFAFA`).
- Expanded state: springs smoothly to `min(expandedWidth, containerWidth)` (default `228px`, `bg-[#242424]`, focus `shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]`). Because the trigger button itself is `40x40px`, the icon sits centered when collapsed and at exact natural `12px` left padding when expanded.
- Input wrapper fades in as progress passes `0.16..0.78` (`opacity` + `translate(6px -> 0px, 0px)`).
- Clear button: `22x22px` soft circle (`bg-white/[0.08]`, hover `bg-white/[0.16]`) with `9.5x9.5px` `×` SVG; pops in only when expanded and `query.length > 0`.

2. Interruptible 2nd-Order Spring Engine (stops at 0% CPU when settled)
- Single demand-driven `rAF` loop (`dt <= 32ms`) drives:
  - `progress` (`k=390, zeta=0.78`): expands/retracts capsule width smoothly with gentle overshoot.
  - `scale` (`k=520, zeta=0.64`): subtle `0.93` press recoil on collapsed trigger down and soft bounce on click.
  - `clearP` (`k=480, zeta=0.72`): pops the `×` clear circle (`scale 0.62 -> 1`, `opacity 0 -> 1`).
- Always use 2D `translate(x, y)` (never `translate3d`) and `"none"` when settled at identity.

3. Interaction, Focus Safety, Accessibility & Reduced Motion
- Clicking the clear `×` cancels `pointerdown` (`preventDefault`) so the input stays focused and expanded; blurring while non-empty keeps the capsule open so active queries stay visible; blurring while empty or pressing `Escape` retracts smoothly (returning focus to the trigger on `Escape`).
- Supports controlled (`value`/`expanded`) and uncontrolled modes, `onSubmit` on `Enter`, `ResizeObserver` width clamping on narrow containers, and a non-focus-stealing preview handle (`previewOpen`, `setPreviewQuery`, `clearQuery`, `previewClose`) that remains clickable mid-demo.
- Exposes `aria-expanded`, descriptive `aria-label`, polite `sr-only role="status" aria-live="polite"` announcements, and snaps immediately under `prefers-reduced-motion: reduce`.

4. Check
- At rest it reads as a single clean circular search button; clicking smoothly expands into a pill and focuses the input; typing pops in `×`; clicking `×` clears text without closing; blurring when empty or pressing `Esc` glides cleanly back into a circle; clicking mid-auto-demo immediately opens the real input without stealing focus beforehand.
