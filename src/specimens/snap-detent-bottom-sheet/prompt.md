Composable Snap-Detent Bottom Sheet (React only; zero external CSS/icons): 3 height detents (54/116/174px in 192px viewport), velocity-projected spring snapping, rubber-band bounds, progressive slots.

## 0. Setup
Inspect stack, drawer/portal/scroll-lock, reduced-motion hooks. Confirm theme, embedded vs. full-screen `dvh` sheet (recommended), and internal scrolling at Full.

## 1. Visuals & Tokens
- **Viewport**: 228x192px `rounded-[22px] overflow-hidden relative`; L `#EFEFEF ring-1 ring-black/[0.06]`, D `#0D0D0D`.
- **Backdrop & scrim**: `rounded-[22px] origin-top` (`#E8E8E8`/`#191919`) with `backdrop` + `backdropBadge`. Default `recedeBackdrop={false}` dims scrim 0->0.24 (h=64..174); `recedeBackdrop={true}` pushes back (h=92..174: scale 1->.912, y 0->4.5px, opacity 1->.58, r 22->17px, scrim 0->.34).
- **Sheet**: 192px `rounded-t-[20px] px-[14px] pt-[8px]`, `translate(0, 192-h)`. L `#FFF ring-1 ring-black/[0.06] shadow-[0_-4px_16px_-2px_rgba(0,0,0,0.08)]`, D flat `#242424`. Handle 30x3.5px (`#D0D0D0`/`#4E4E4E`, `scaleX(1.14)` dragging).
- **Slots**: Peek `header` or title/subtitle (13/10.5px, `#141414`/`#666` L, `#F5F5F5`/`#969696` D) + optional 3-dot indicator (10/4px, `#141414`/`#CCC` L, `#FAFAFA`/`#4A4A4A` D); `halfContent` fades/glides 8->0px (h=68..104); `fullContent` 10->0px (h=126..164), render-prop passes `{ detent, isHalfOrFull, isFull, disabled, snapToDetent, announce }`.

## 2. Physics & Behavior
- **Spring** (1 rAF, dt<=32ms, 0% idle CPU, `useLayoutEffect`): h (k=360, c=29), settles <0.12px & <0.6px/s.
- **Gestures** (`setPointerCapture`, `touch-none`): rubber-band 0.24x below 54px, 0.20x above 174px; tap (<=4px) cycles 0->1->2->0; release projects h+velH*0.16 to nearest detent, injects `clamp(velH*0.65,-920,920)` into hVel. Scrim click snaps to 0.
- **A11y**: ArrowUp/ArrowDown step detents, sr-only status, `prefers-reduced-motion` snaps.

## 3. Verify
Drag respects rubber-band bounds; flicks project across detents; `halfContent`/`fullContent` reveal continuously; scrim click dismisses.
