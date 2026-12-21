Build a borderless, pure-flat dark Elastic Volume Slider component inspired by iOS Control Center where dragging smoothly fills a chunky rounded capsule (`236×54px`, `r=18px`), pulling past either `0%` or `100%` applies subtle hyperbolic rubber-band overscroll stretching anchored at the opposite end with restrained volume-conserving vertical compression (`sy = 1 / sx^0.42`), releasing snaps the track back via a taut 2nd-order underdamped spring, and the live fill edge cleanly slices across both a 4-tier animated speaker glyph (muted `×` / 1 / 2 / 3 waves) and tabular percentage readout for razor-sharp contrast inversion. Zero external CSS or icon libraries required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing range sliders or media controls, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether the slider should be controlled (`value` / `onValueChange`) or uncontrolled (`defaultValue`), (b) whether to display the right-side numeric percentage readout (`showValue`) or keep it icon-only, and (c) whether to build the **Full** version (recommended: elastic overscroll, threshold icon pop, 4-tier animated speaker waves, and imperative handle) or a **Lite** version (~120–180 lines: fill spring + split-contrast `clip-path` + static icon + keyboard/ARIA only, dropping overscroll stretch, wave springs, and `ref` handle). Wait for my go-ahead.

1. Pure-Flat Track Geometry, Split-Contrast Clipping & 4-Tier Speaker SVG (zero borders/shadows)
- Outer slider capsule (`role="slider"`, `h-[54px] w-[236px] max-w-full rounded-[18px] bg-[#1F1F1F] overflow-hidden`, `touchAction: "none"`):
  - Fill layer (`bg-[#F2F2F2]`, `origin-left`), driven imperatively via `scaleX(fill)`.
  - Dual-layer crisp contrast inversion (zero `mix-blend-mode` artifacts): render the speaker glyph (`20×20px`, `viewBox="0 0 24 24"`) and optional `tabular-nums` readout (`13px font-medium`) twice — base `#A3A3A3` layer over the dark track, and inverted `#141414` layer clipped strictly to the live fill edge via `clip-path: inset(0 (100 - pct)% 0 0)`.
  - Custom 4-tier geometric speaker SVG (`0%` mute `×`, `1–33%` 1 wave, `34–66%` 2 waves, `67–100%` 3 waves): solid rounded speaker cone plus concentric arcs (`r=3.6, 6.9, 10.2` centered at `(10.2, 12)`), each springing smoothly in opacity, scale, and horizontal slide.

2. Volume-Conserving Elastic Overscroll, Threshold Micro-Pop & Accessibility
- Single demand-driven rAF loop (clamped `dt <= 32ms`, stops at 0% CPU once settled; zero `will-change` bloat or infinite CSS animations):
  - Fill spring: `k=740, zeta=0.92` while dragging tightly under the pointer; `k=360, zeta=0.84` on tap jump or keyboard step.
  - Overscroll stretch: dragging past `0%` or `100%` applies `pull = (1 - exp(-over * 2.2)) * 9px`, anchors `transformOrigin` at the opposite edge (`right center` for left pull, `left center` for right pull), scales `sx = 1 + |s| / width` and `sy = 1 / sx^0.42`, nudges the speaker glyph by `stretch * 0.16` (clamped `±1.5px`), and springs back on release (`k=520, zeta=0.72`).
  - Crossing mute / low / mid / high thresholds injects a crisp micro-pop velocity into the speaker scale spring (`k=460, zeta=0.54`).
- Full keyboard support (`ArrowLeft/Right/Up/Down`, `Shift` ×5, `PageUp/Down` ×10, `Home/End`, `M` mute/restore), proper `aria-valuemin`/`aria-valuemax`/`aria-valuenow`/`aria-valuetext`, and instant snapping with zero stretch under `prefers-reduced-motion: reduce`.
- Expose imperative `ref` handle (`setValue`, `setStretch`, `releaseStretch`, `reset`) for scripted tours. Initialize all imperative transforms/clip paths in `useLayoutEffect` with zero JSX inline style conflicts.

3. Check
- Dragging smoothly scrubs volume with crisp contrast slicing over the speaker and percentage; dragging past `0%` or `100%` noticeably elongates and subtly flattens the capsule from the opposite edge before rubber-snapping back on release; crossing `0% / 34% / 67%` cleanly pops the matching sound wave arcs and mute cross.
