Build a borderless, pure-flat dark Snap-Detent Bottom Sheet layout inside a rounded viewport supporting 3 magnetic height detents (Peek 54px / Half 116px / Full 174px inside a 192px viewport) with Apple Fluid Interfaces velocity projection (flicking cleanly skips across detents with continuous release velocity into a 2nd-order spring), rubber-band overscroll past both bounds, progressive content layer reveals synced to live sheet height, and native iOS-style background canvas depth recession (shrinking, dimming, and tightening corner radius behind the rising sheet). Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing mobile drawer/modal/sheet portal, scroll-locking behavior, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this as a full-screen mobile viewport bottom sheet (using vh/dvh detents) or an embedded preview container, and (b) whether the sheet body needs internal scrolling once snapped to Full. Wait for my go-ahead.

1. Pure-Flat Viewport, Receding Background Canvas & 3-Layer Bottom Sheet (zero borders or drop shadows)
- Outer viewport container (w-[228px] h-[192px] rounded-[22px] bg-[#0D0D0D] overflow-hidden relative):
  - Background main canvas (bg-[#191919] rounded-[22px] origin-top): minimal dark cartography/map surface with a location pin and top-left badge; as sheet height rises past 92px toward 174px (recess 0..1), the canvas smoothly recedes in depth (scale 1 -> 0.912, translateY 0 -> 4.5px, opacity 1 -> 0.58, borderRadius 22 -> 17px) behind a clickable dark backdrop scrim (opacity 0 -> 0.34).
  - Bottom sheet (h-[192px] rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px], positioned imperatively via translate3d(0, VIEWPORT_H - h, 0)):
    - Top centered grab handle (30×3.5px rounded-full bg-[#4E4E4E], subtly widens scaleX 1.14 while grabbed).
    - Peek header (always visible): place title (#F5F5F5), live open status (#969696 + #22C55E dot), and a 3-dot morphing detent indicator (active pill 10px #FAFAFA, inactive 4px #4A4A4A).
    - Half layer (3-column quick actions: Route #FAFAFA/#141414, toggleable Save, Share #2E2E2E) fades & glides up continuously across h = 68..104px.
    - Full layer (two pure-flat #2C2C2C info rows) fades & glides up continuously across h = 126..164px.

2. Velocity-Projected Snap Physics, Rubber-Band Bounds & Accessibility
- Single demand-driven rAF loop drives sheet height h with a 2nd-order damped spring (k=360, c=29, dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize all imperative transforms/opacity in useLayoutEffect with zero JSX inline style conflicts.
- Pointer gestures (pointer capture + touch-none):
  - Dragging below Peek (54px) applies 0.24x rubber-band damping; dragging above Full (174px) applies 0.20x damping.
  - On release: tapping without dragging cycles Peek -> Half -> Full -> Peek; dragging computes projectedH = h + velH * 0.16, snaps to the nearest detent, and injects clamp(velH * 0.65, -920, 920) directly into hVel for zero-seam inertia continuity.
  - Clicking the backdrop scrim dismisses cleanly back to Peek.
- Keyboard & a11y: ArrowUp / ArrowDown step between Peek / Half / Full when the sheet is focused, dedicated sr-only role="status" aria-live="polite" announces detent changes, and prefers-reduced-motion snaps cleanly without spring wobble.

3. Check
- Dragging smoothly moves the sheet with rubber-band bounds; quick upward/downward flicks project cleanly across detents; raising to Full visibly shrinks and dims the background map canvas in depth; Half and Full sections reveal continuously without jumps.
