Build a standalone borderless 2×2 Dynamic Bento Grid layout component where clicking any cell simultaneously springs both its row height and column width to 65% of the fixed container via synchronized 2nd-order fractional grid-track springs (zero outer-dimension wobble), keeping a clean 14px top-left micro icon always visible in compressed quadrants (no redundant numeric indices) while choreographing metric/label content inside a grid-adaptive container-query wrapper so copy never reflows during compression and cleanly truncates on narrow containers. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing grid/bento layouts, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#282828 active / #222222 hover / #1C1C1C idle) or bind to my existing theme tokens, (b) the 4 cell titles, metric values, icon slots, and container dimensions, and (c) whether selection should be controlled (value + onChange) or uncontrolled (defaultIndex). Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/highlights/shadows)
- Outer grid: grid h-[196px] w-[252px] max-w-full grid-cols-2 grid-rows-2 gap-[8px] with container-type: inline-size; zero 1px borders, inset highlights, or shadows.
- Cells: relative min-h-0 min-w-0 overflow-hidden rounded-[14px], #282828 active, #222222 desktop non-touch hover, #1C1C1C idle.
- Top-left icon anchor (no numeric index labels): place each cell's 14px micro icon at absolute top-3.5 left-3.5 inside a flex h-[14px] w-[14px] items-center justify-center wrapper so collapsed quadrants stay clean and immediately recognizable without numbers, and the icon stays stationary when expanding. Keep accessible contrast across all states: #8E8E8E idle, #A3A3A3 hover, brightening to #E5E5E5 when active.
- Expanded primary slot & grid-adaptive anti-reflow guard: position metric/label content at bottom-3.5 left-3.5 with width derived from the grid's inline container size — min(130px, max(0px, calc((100cqi - 8px) * 0.65 - 28px))) (or without the 130px cap for custom wider grids). Because 100cqi tracks the outer grid rather than the animating cell, the slot width stays 100% constant during spring compression (zero line-wrap jitter) while shrinking proportionally below 252px so truncate ellipses appear cleanly instead of hard clipping. Fade in after opening (210ms opacity delay 75ms, 260ms transform delay 55ms) and exit fast (95ms opacity, 125ms transform, 0ms delay) before the quadrant compresses.

2. Synchronized 2D Fractional Track Spring Engine (Zero Outer Wobble & React 19 StrictMode Safe)
- Drive two normalized scalar springs col1 and row1 (stiffness = 360, damping = 2 * sqrt(360) * 0.78) in a single demand-driven rAF loop and apply gridTemplateColumns = "<col1>fr <1-col1>fr" and gridTemplateRows = "<row1>fr <1-row1>fr" directly on the container ref.
- Initialize tracks imperatively in useLayoutEffect before first paint (never set gridTemplateColumns/gridTemplateRows in JSX inline style) so re-renders or StrictMode remounts never fight live rAF values.
- Active cell targets 0.65fr along both axes; hovering an inactive cell applies a subtle 0.045fr anticipation nudge along any differing axis.
- Sync the reduced-motion ref inside useEffect (never mutate refs during render) and snap instantaneously to target track ratios whenever prefers-reduced-motion: reduce is active or toggled on.

3. Accessibility & 2D Keyboard Navigation
- WAI-ARIA Radio Group pattern (role="radiogroup" + role="radio" with aria-checked, descriptive aria-label like "Daily Steps, 8,420", and roving tabIndex) with 2D arrow support (ArrowLeft/ArrowRight toggle column, ArrowUp/ArrowDown toggle row, Home/End jump to first/last).

4. Check
- Clicking any quadrant smoothly springs both dividing seams at once without jittering the outer box; desktop hover subtly breathes the hovered quadrant; top-left icons stay legible in collapsed quadrants and brighten when active; expanded metric/label content fades cleanly without line-wrap reflow during collapse and truncates with ellipses on containers narrower than 252px.
