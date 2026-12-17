Build a borderless, pure-flat dark Drag-Scrub Date Range calendar component supporting three seamless selection gestures — direct pointer drag-scrub across days, grabbing either existing start/end white endpoint cap to stretch or shrink the range like an elastic band, and classic click-start / hover-preview / click-end selection — with two floating 2nd-order spring endpoint caps (#FAFAFA with #141414 numerals) gliding smoothly over a connected flat #2C2C2C range ribbon that auto-rounds across week boundaries. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing date utilities or range picker state, locale/weekday conventions, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind to real Date objects (startDate/endDate + month switcher) or day numbers for a single month, and (b) whether selection should be controlled (value/onChange) or managed internally. Wait for my go-ahead.

1. Calendar Geometry & Pure-Flat Connected Ribbon (zero borders or inset highlights)
- Outer calendar card (248×192px, rounded-[16px], bg-[#1C1C1C], px-[12px] py-[10px], with ResizeObserver proportional scaling clamped 0.7..1 only for narrow containers):
  - Top bar (h-[26px] mb-[6px]): left month label (#F2F2F2 semibold), right live range summary pill (bg-[#262626] rounded-[7px] text-[#D8D8D8] tabular-nums, e.g. "Feb 9 – 14 · 6d").
  - Weekday header (7 cols, text-[#858585] for AA contrast).
  - 7-column day grid (32×28px cells, gap-y-[3px], rowStep = 31px):
    - Connected range strip (z-0, bg-[#2C2C2C]): start cell connects right-half (left-1/2 right-0 unless col=6), end cell connects left-half (left-0 right-1/2 unless col=0), interior cells span full width and auto-round outer week edges (rounded-l-[9px] on Sunday col=0, rounded-r-[9px] on Saturday col=6).
    - Two floating endpoint caps (z-10, 28×28px rounded-[9px] bg-[#FAFAFA]) glide beneath day numerals (z-20, #141414 semibold on endpoints, #E8E8E8 inside range, #A8A8A8 outside). Hide end cap cleanly when start === end.

2. 2nd-Order Spring Endpoints, Grid Math Hit-Testing & Accessibility
- Drive both start and end cap (x, y, scale) inside one demand-driven rAF loop (position stiffness 440 dampingRatio 0.80; press scale stiffness 480 dampingRatio 0.72 targeting 0.92 while grabbed and +0.85 bounce kick on release; dt clamped <= 32ms; stops cleanly when settled). Initialize cap positions imperatively inside useLayoutEffect (zero JSX inline transform on caps) so React re-renders never flash live rAF frames.
- Map pointer coordinates directly from gridRef.getBoundingClientRect() (pure math, zero elementFromPoint overhead) with pointer capture (> 4px drag threshold): pressing an existing start/end cap anchors the opposite endpoint so dragging stretches or flips the range seamlessly; pressing any other day scrubs a new range from that anchor.
- Support roving tabIndex 2D arrow-key navigation, Shift+Arrow range extension, dedicated sr-only role="status" aria-live="polite" announcements, and instant snapping under prefers-reduced-motion: reduce.

3. Check
- Dragging across days scrubs a live connected range smoothly; grabbing either white endpoint stretches or shrinks the interval (even crossing past the opposite edge or wrapping across weeks); clicking twice or using Shift+Arrow selects cleanly with zero layout shift.
