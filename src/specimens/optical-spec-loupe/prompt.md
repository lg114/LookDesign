Build an Optical Spec Loupe typography component: a calm, centered editorial headline and caption at rest that transforms under the pointer into a precision circular glass loupe (`108px`, `1.72×` / click-to-toggle `2.4×`). Inside the aperture, the typography is optically magnified 1:1 while X-raying real browser-measured typographic anatomy—cap height, x-height, vermilion baseline, descender line, an `8px` architectural micro-grid, per-glyph advance slots, and a live width-bracket & HUD telemetry pill for the glyph under the crosshair. Zero external icon libraries; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, font tokens, and reduced-motion helpers) and briefly summarize what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the default display word (`"Typography"`) and editorial caption or supply custom specimen copy, and (b) whether clicking inside the loupe should toggle `1.72× <-> 2.4×` zoom (recommended) or pin the loupe in place. Wait for my go-ahead.

1. Geometry & Visual Tokens (zero static `will-change`, pure 2D transforms only)
- Resting stage: centered display word (`36px–38px`, `font-medium`, `tracking-[-0.036em]`, `#141414` light / `#FAFAFA` dark) paired with a quiet editorial caption (`12px`, `#6E6E6E` light / `#8A8A8A` dark). Zero borders or shadows on the resting stage.
- Optical lens aperture (`108×108px` `rounded-full`):
  - Light mode: `#FFFFFF` glass interior, `ring-1 ring-black/[0.14]`, crisp L2 elevation shadow (`0 14px 30px -8px rgba(0,0,0,0.18)`).
  - Dark mode: `#191919` glass interior, `ring-1 ring-white/[0.2]`, zero drop shadow.
  - Inside the rim: subtle top-left glass specular gradient, four `4px` cardinal ticks, and a gapped vermilion precision crosshair (`#E11D48` light / `#FB7185` dark) that keeps the inspected glyph contour unobstructed.
- Architectural blueprint guides revealed strictly inside the aperture:
  - `8px` micro-grid (`rgba(0,0,0,0.045)` light / `rgba(255,255,255,0.055)` dark).
  - Dashed Cap-Height (`#2563EB` / `#60A5FA`), dashed x-Height (`#0284C7` / `#38BDF8`), solid Swiss vermilion Baseline (`#E11D48` / `#FB7185`), dashed Descender line, and per-glyph advance slot dividers.
  - Active glyph highlight box + top advance-width dimension bracket + attached monospace `tabular-nums` HUD pill (`‘g’ 21.4px · desc · 1.7×`) that flips cleanly above the lens near the bottom edge.

2. Exact Typography Measurement & Optical Projection Engine (0% CPU when settled)
- Measure the true browser baseline using an adjacent zero-height `inline-block align-baseline` strut (`strutRect.top - stageRect.top`), derive `capY`, `xHeightY`, and `descenderY` via offscreen `CanvasRenderingContext2D.measureText` matching `getComputedStyle(wordEl)`, and measure every character's exact sub-pixel box using `document.createRange()` on the intact text node so native kerning stays 100% untouched. Re-measure on `ResizeObserver` (ignoring `<= 0`) and `document.fonts.ready`.
- Project stage point `(lx, ly)` to the lens center `(R, R)` at magnification `M` with pure 2D `transform: translate(R - lx * M, R - ly * M) scale(M)` (`transform-origin: 0 0`).
- Drive lens open (`k=360, zeta=0.78`), XY follow (`k=520, zeta=0.86`), and zoom (`k=340, zeta=0.80`) inside one demand-driven `rAF` loop (`dt <= 32ms`) that cancels automatically once settled.

3. Interaction, Touch, Keyboard & Reduced Motion
- Desktop hover glides the loupe smoothly across the typography and springs shut on leave; clicking toggles `1.72× <-> 2.4×` magnification.
- Touch devices support `touch-none` pointer drag inspection with tap-to-toggle zoom and release dismiss.
- Keyboard accessible (`tabIndex={0}`): focus reveals the loupe, `Arrow` keys (`Shift` for coarse steps) pan across glyphs, `Space`/`Enter` toggles zoom, `Escape` dismisses.
- Under `prefers-reduced-motion: reduce`, springs snap immediately without oscillation.

4. Check
- Resting state reads as clean, unadorned Swiss typography; hovering opens the circular glass loupe with zero alignment drift between magnified glyphs and baseline/x-height/cap-height lines; moving across `"Typography"` highlights each glyph's real advance width in real time; clicking smoothly zooms between `1.7×` and `2.4×`; leaving springs the loupe cleanly away.
