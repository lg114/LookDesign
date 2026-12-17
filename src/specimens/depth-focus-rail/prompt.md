Build a borderless dark Depth Focus Rail horizontal card layout component where only the centered card stays full-scale and brightest while neighboring flanking cards progressively step back in width scale, luminance, Z-depth overlap, and opacity along a continuous 2nd-order spring index coordinate (pos in [0, N-1]), supporting click-to-focus, horizontal pointer drag with velocity projection snap, and roving tabIndex keyboard arrows. Zero external CSS required; every parameter below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card data/items, icons, reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what items (title, optional subtitle/meta/icon) to populate inside the rail, and (b) whether selection should be controlled (selectedIndex/onSelect) or manage itself internally. Wait for my go-ahead.

1. Continuous Distance-Driven Spatial Rail (pure borderless tonal depth)
- Render items horizontally stacked inside a centered track (overflow-hidden container) using a single continuous spring index pos (initial center index 2 of 5 so both left and right flanking cards appear at rest):
  - For each item i, let d = i - pos and absD = Math.abs(d):
  - Non-linear X offset: sign(d) * (94 * min(absD, 1) + 72 * max(0, absD - 1)) px (for 118×144 cards, ±94px tucks flanking cards neatly behind the brighter center card while keeping all 3 primary cards inside a ~296px frame).
  - Depth scale: clamp(1 - 0.18 * min(absD, 1) - 0.12 * max(0, absD - 1), 0.64, 1) -> center 1.0, immediate neighbors 0.82, outer 0.70.
  - Opacity falloff: 1 - 0.44 * min(1, absD) within ±1.05, fading smoothly to 0 past absD = 1.70 (pointerEvents disabled when faded).
  - Pure-tonal flat Z-layering (zero borders or inset highlights): dynamically set zIndex = 30 - round(absD * 10) and interpolate surface lightness from #1E1E1E (flanking) up to #2A2A2A (center). Initialize card transforms imperatively inside useLayoutEffect before first paint so stacked cards never flash overlapping at x = 0.

2. 2nd-Order Spring Physics, Pointer Flick & Accessibility
- Drive pos inside a demand-driven rAF loop (stiffness 250, dampingRatio 0.78, dt clamped <= 32ms; stops cleanly when settled).
- Support thresholded pointer drag (> 5px before capture so normal clicks never get swallowed): map horizontal pointer delta to index units with 0.28x edge rubber-banding beyond ends, track filtered velocity, and project flick snap target round(pos + vel * 0.14). Clicking a flanking card focuses it directly; clicking the centered card advances sequentially.
- Use role="radiogroup" + role="radio" cards with aria-checked, roving tabIndex (only active card tabbable), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Home / End keyboard support. Under prefers-reduced-motion: reduce, jump pos directly without oscillation.

3. Check
- Clicking or dragging any flanking card smoothly glides it forward in Z-index and luminance to center scale 1.0 while adjacent cards step down to 0.82 behind it with zero overlap jank or edge clipping.
