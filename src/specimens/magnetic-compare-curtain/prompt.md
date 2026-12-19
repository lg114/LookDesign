Build a borderless, pure-flat dark Magnetic Compare Curtain layout (`Before / After` split comparison slider) accepting arbitrary `before` and `after` React slots with pixel-sharp `clip-path` slicing, a crisp vertical divider hairline with a tactile circular grab handle that widens and gently squishes while held, soft magnetic detent wells around `0%`, `50%`, and `100%` with velocity-projected snapping on release, corner labels that fade smoothly as the curtain passes over them, and double-click centering back to `50%`. Zero external CSS or icon libraries required; imports only `react`.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing media/image/UI comparison views, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to pass real photos (`<img>`) or React UI layers into `before`/`after`, and (b) whether the divider should snap magnetically to `[0, 0.5, 1]` or move completely freehand. Wait for my go-ahead.

1. Pure-Flat Composable Curtain Shell & Smart Corner Labels (zero borders/shadows)
- Outer container (`w-[256px] max-w-full h-[164px]`, `touchAction: "none"`) wrapping an inner `rounded-[18px] bg-[#181818] overflow-hidden` media frame (so the circular knob stays unclipped at `0%`/`100%` while the vertical seam stays cleanly clipped inside the corners):
  - Complementary subpixel-sealed clipping (zero bleed at any DPR): `after` layer uses `inset(0 0 0 calc(pct% - 0.5px))` and `before` layer uses `inset(0 calc((100 - pct)% - 0.5px) 0 0)` underneath the opaque `1.75px #FAFAFA` divider line; hide the fully obscured layer (`visibility: hidden`, active layer `clipPath: none`) at `0%` and `100%`.
  - Optional `beforeLabel` / `afterLabel` corner pills (`bg-black/55 rounded-full text-[9.5px] font-medium text-[#DFDFDF]`) fade cleanly to `opacity: 0` as the split line approaches each edge (`0.16..0.30` left, `0.70..0.84` right).
  - Vertical divider (`1.75px #FAFAFA`) positioned via `translate3d(xPx, 0, 0)` (fading gracefully within `3.5%` of extreme corners) paired with an unclipped centered `24×24px` circular grab handle (`bg-[#FAFAFA] text-[#141414]`) containing crisp opposing `‹ ›` SVG chevrons.

2. Magnetic Detents, Tactile Handle Squish & Accessibility
- Single demand-driven rAF loop (clamped `dt <= 32ms`, stops at 0% CPU once settled; zero `will-change` bloat or infinite CSS animations):
  - Split position spring: `k=680, zeta=0.90` while dragging; `k=340, zeta=0.82` on release, tap-jump, double-click, or keyboard step.
  - Handle hold squish spring (`k=480, zeta=0.68`): pressing scales knob to `scale(1.20, 0.86)` and widens the hairline slightly (`scaleX(1.45)`).
  - Soft drag wells (`radius 0.042` around `0.5`, `0.028` around `0`/`1`, `55%` pull factor); on release, project `pos + vel * 0.085` and snap cleanly to any detent within `0.11`, otherwise settle freely where released.
- Double-click anywhere smoothly springs to `0.5`. Full keyboard support on the `role="slider"` handle (`ArrowLeft/Right` ±5%, `Shift` ±1%, `Home`/`End`, `Enter`/`Space` → `50%`) with proper `aria-valuemin`/`aria-valuemax`/`aria-valuenow`/`aria-valuetext` and `prefers-reduced-motion: reduce` instant snapping.
- Expose imperative `ref` handle (`setPosition`, `reset`). Initialize clip path, divider transform, and label opacity in `useLayoutEffect`.

3. Check
- Dragging the curtain smoothly reveals `before` and `after` with crisp pixel alignment and no layout shift; holding widens and subtly squishes the handle; flicking near `0%`, `50%`, or `100%` snaps magnetically; double-clicking springs smoothly back to `50%`.
