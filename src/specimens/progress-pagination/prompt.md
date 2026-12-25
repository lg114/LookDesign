Standalone GPU-composited image carousel with bare spring-linked Pagination Dots (React only; zero external CSS): velocity-inheriting spring track and same-frame dot morphing.

## 0. Setup
Inspect stack, image assets, reduced-motion hooks. Confirm theme, slides + aspect ratio (4:3 recommended), and initial index (default 1).

## 1. Visuals & Tokens
- **Wrapper**: flex-col items-center gap 14px, zero borders/shadows/dot capsule.
- **Viewport**: `aspect-[4/3] w-full overflow-hidden rounded-[20px] touch-pan-y`, L `#ECECEC`, D `#141414`.
- **Track & slides**: `flex h-full w-full gap-[6px]` (zero static `will-change`), `translate(calc(-p*100% - p*6px), 0)`. Hide slides `|p-i|>=0.999`. Full-bleed `object-cover` (`decoding="async"`, eager if `|i-init|<=1` else lazy), bottom scrim 44% (rgba 0.42->0.12@45%->0), bottom-left label 15px semibold `#FFF` (`bottom-[13px] left-[15px] tracking-[-0.02em]`).
- **Dots**: gap 3px, 22px buttons (`px-[2.5px]`), inner 7px `rounded-full` morphing 7-22px via smoothstep `t=lin^2(3-2*lin)` + `color-mix`: L `rgba(0,0,0,0.22)/#141414`, D `#686868/#FAFAFA`.

## 2. Physics & Behavior
- **Spring** (1 rAF, dt<=32ms, 0% idle CPU, `useLayoutEffect`): k=250, c=2*sqrt(250)*0.92 (~29.1), settles <0.08px & <0.4px/s.
- **Drag & wheel**: `setPointerCapture` 1:1 drag clamped [0, maxPos] (no overscroll), EMA vel 0.55*prev+0.45*inst (0 at edges); release injects `clamp(-emaVx,-2600,2600)`, projects pos+vel*0.14 (flick >220px/s steps 1). Non-passive wheel (dx*0.85) snaps after 110ms. `ResizeObserver` guards `w<=0`; disabling cleans up mid-gesture.
- **A11y**: `role="region" aria-roledescription="carousel"` + WAI-ARIA `tablist`/`tab`/`tabpanel` (`useId()`), roving tabIndex, Arrow/Home/End, `prefers-reduced-motion` snaps.

## 3. Verify
Drag, flick, wheel, and dot clicks glide smoothly with zero release hitch, hard edge stops, and same-frame dot morphing.
