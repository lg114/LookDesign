Build a borderless, pure-flat dark Shared-Bounds Grid Zoom layout component where clicking any card in a 2×2 grid smoothly springs that card from its exact quadrant bounds (x, y, width, height, radius) to fill the entire container as a detail view while sibling cards gently recede in scale (1 -> 0.90) and opacity (1 -> 0). Shared inner elements (icon badge and title/subtitle block) glide continuously to their expanded positions while expanded body copy & tags stay locked to a fixed inner width (zero line-wrap reflow) and fade in only after the card passes 38% expansion. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, card data/items, icons, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) what 4 items (title, subtitle, detail body, optional tags/icons) and container dimensions to use, and (b) whether expandedIndex should be controlled (expandedIndex/onExpandedChange) or managed internally. Wait for my go-ahead.

1. Spatial Geometry & Pure-Flat Surface Hierarchy (zero borders or inset highlights)
- Fixed logical stage (256×196px with ResizeObserver proportional scaling clamped 0.65..1 only for narrow containers):
  - 2×2 grid cells: gap 8px -> w = 124px, h = 94px, r = 14px, positioned at x = col * 132, y = row * 102.
  - Expanded detail card: x = 0, y = 0, w = 256px, h = 196px, r = 16px, z-index stays elevated (topCardIndex) throughout both open and collapse flights so a closing card never pops behind returning peers.
- Pure-flat neutral surfaces: #1C1C1C idle -> #232323 desktop hover -> #262626 expanded; icon badge #252525 -> #2E2E2E -> #343434; close button #333333 (hover #3F3F3F).
- Shared inner choreography:
  - Icon badge interpolates (12, 12, 26px) -> (16, 16, 30px); title/subtitle interpolates (12, 52) -> (16, 56).
  - Detail body & tags sit inside a fixed w-[224px] block at bottom-4 left-4 so lines never reflow while card width springs 124px -> 256px; opacity ramps smoothly via clamp((expand - 0.38) / 0.62, 0, 1) with an 8px vertical settle.

2. 2nd-Order Spring Engine & Valid Accessibility
- Drive each card's expand (stiffness 320, dampingRatio 0.84) and sibling peerDim (stiffness 280, dampingRatio 0.86) in one demand-driven rAF loop (dt clamped <= 32ms; stops completely when settled). Initialize bounds imperatively inside useLayoutEffect (zero JSX inline transform/width/height on cards) so React re-renders never flash live rAF frames.
- Never nest <button> inside <button>: render an inset full-card open <button> active only in grid mode and an independent sibling Close (X) <button> active only in expanded mode. Support 2D grid arrow keys, Escape to close with focus restoration, a dedicated sr-only role="status" aria-live="polite" region, and instant snapping under prefers-reduced-motion: reduce.

3. Check
- Clicking any of the 4 quadrants blooms that card seamlessly from its exact corner to fill the stage while peers step back; clicking Close, clicking the expanded surface, or pressing Escape glides it smoothly back into its original grid slot with zero reflow or flicker.
