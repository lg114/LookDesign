Build a Drag-Scrub Date Range calendar (`react` only, zero external CSS): drag-scrubbing across days, elastic start/end cap stretching, and click-start/hover/click-end selection with two spring endpoint caps over a connected range ribbon.

0. Setup
- Inspect stack (framework, styling, date utils, locale/weekdays, reduced-motion); confirm `Date` objects + month switcher vs day numbers, and controlled (`startDay`/`endDay`/`onRangeChange`) vs uncontrolled before editing.

1. Visuals & Tokens
- Card: `248×192px rounded-[16px] px-[12px] py-[10px]`, `#1C1C1C` dark / `#F4F4F4` light (`ResizeObserver` scales `0.7..1`, ignores `w<=0`).
- Header (`h-[26px]`): `12px` semibold month (`#F2F2F2`/`#141414`) + `22px` tabular pill (`#262626/#D8D8D8` dark, `#E8E8E8/#333` light, `rounded-[7px]`, e.g. `Feb 9 – 14 · 6d`). Weekdays (`10px`): `#858585`/`#666`.
- 7-col grid (`32×28px`, `gap-y-[3px]`, `rowStep=31px`):
  - Ribbon (`z-0`, `#2C2C2C`/`#E4E4E4`): start right-half (`col<6`), end left-half (`col>0`), interior full-width auto-rounded `rounded-l/r-[9px]` at `col=0/6`.
  - Endpoint caps (`z-10`, `28×28px rounded-[9px]`, `#FAFAFA`/`#141414`, end hidden on single day) under `11.5px` tabular numerals (`z-20`: endpoint `#141414`/`#FFF`, range `#E8E8E8`/`#1F1F1F`, rest `#A8A8A8`/`#666`).

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D `translate(x,y) scale(s)`, no static `will-change`; init caps in `useLayoutEffect` (no JSX inline transform).
- Springs (`k/zeta`): cap `(x,y)` `440/0.80`, press scale `480/0.72` (`0.92` grabbed, `+0.85` release kick).
- Math hit-testing via `grid.getBoundingClientRect()` + `setPointerCapture` (`>4px` threshold): grabbing either cap anchors the opposite endpoint for stretching/flipping; other days scrub fresh.
- A11y: `role="grid"`, roving `tabIndex`, 2D Arrows + `Home/End`, `Shift+Arrow` range extend, `sr-only role="status" aria-live="polite"`, snaps on `prefers-reduced-motion: reduce`.

3. Verify
- Drag-scrubbing updates ribbon & caps smoothly; grabbing endpoints stretches/flips across weeks; click & `Shift+Arrow` work with zero layout shift and 0% idle CPU.
