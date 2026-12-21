Build a composable, borderless, pure-flat dark Snap-Detent Bottom Sheet container inside a rounded viewport supporting 3 magnetic height detents (Peek 54px / Half 116px / Full 174px inside a 192px viewport) with Apple Fluid Interfaces velocity projection (flicking cleanly skips across detents with continuous release velocity into a 2nd-order spring), rubber-band overscroll past both bounds, progressive content layer reveals via `backdrop`, `backdropBadge`, `header`/`title`/`subtitle`, `halfContent`, and `fullContent` slots synced to live sheet height, and a calm full-bleed backdrop dim scrim (`0 -> 0.24`, with optional `recedeBackdrop` for iOS modal scaling). Zero external CSS or icon dependencies required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing mobile drawer/modal/sheet portal, scroll-locking behavior, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to mount this as a full-screen mobile viewport bottom sheet (using vh/dvh detents) or an embedded preview container, and (b) whether the sheet body needs internal scrolling once snapped to Full. Wait for my go-ahead.

1. Pure-Flat Composable Viewport, Receding Background Canvas & 3-Layer Sheet Slots
- Outer viewport container (`w-[228px] h-[192px] rounded-[22px] bg-[#0D0D0D] overflow-hidden relative`):
  - Background layer (`bg-[#191919] rounded-[22px] origin-top`): renders caller-supplied `backdrop` and optional top-left `backdropBadge` flush edge-to-edge behind a clickable dark backdrop scrim (default `recedeBackdrop={false}` gently dims scrim `0 -> 0.24` across `h = 64..174px` without shrinking borders or corners; pass `recedeBackdrop` to opt into classic iOS modal push-back scaling `1 -> 0.912`, translateY `0 -> 4.5px`, opacity `1 -> 0.58`, radius `22 -> 17px`, scrim `0 -> 0.34`).
  - Bottom sheet (`h-[192px] rounded-t-[20px] bg-[#242424] px-[14px] pt-[8px]`, positioned imperatively via `translate3d(0, VIEWPORT_H - h, 0)`):
    - Top centered grab handle (`30×3.5px` `rounded-full bg-[#4E4E4E]`, subtly widens `scaleX(1.14)` while grabbed).
    - Peek header (always visible): custom `header` slot or `title` (`#F5F5F5`) + `subtitle` (`#969696`), paired with an optional 3-dot morphing detent indicator (`showIndicators`, active pill `10px #FAFAFA`, inactive `4px #4A4A4A`).
    - Progressive slots: `halfContent` (node or render function receiving `{ detent, isHalfOrFull, isFull, disabled, snapToDetent, announce }`) fades & glides up across `h = 68..104px`; `fullContent` fades & glides up across `h = 126..164px`. Supports both controlled (`detent`, `onDetentChange`) and uncontrolled (`defaultDetent`) modes.

2. Velocity-Projected Snap Physics, Rubber-Band Bounds & Accessibility
- Single demand-driven rAF loop drives sheet height `h` with a 2nd-order damped spring (`k=360`, `c=29`, `dt` clamped `<= 32ms`; stops cleanly at 0% CPU when settled). Initialize all imperative transforms/opacity in `useLayoutEffect` with zero JSX inline style conflicts.
- Pointer gestures (pointer capture + `touch-none`):
  - Dragging below Peek (54px) applies `0.24x` rubber-band damping; dragging above Full (174px) applies `0.20x` damping.
  - On release: tapping without dragging cycles `Peek -> Half -> Full -> Peek`; dragging computes `projectedH = h + velH * 0.16`, snaps to the nearest detent, and injects `clamp(velH * 0.65, -920, 920)` directly into `hVel` for zero-seam inertia continuity.
  - Clicking the backdrop scrim dismisses cleanly back to Peek.
- Keyboard & a11y: `ArrowUp` / `ArrowDown` step between Peek / Half / Full when the sheet is focused, dedicated `sr-only role="status" aria-live="polite"` announces detent or consumer-triggered status updates, and `prefers-reduced-motion` snaps cleanly without spring wobble.

3. Check
- Dragging smoothly moves the sheet with rubber-band bounds; quick upward/downward flicks project cleanly across detents; raising to Full gently dims the full-bleed backdrop without exposing shrunk black borders (or recedes it when `recedeBackdrop` is enabled); custom `halfContent` and `fullContent` reveal continuously without jumps.
