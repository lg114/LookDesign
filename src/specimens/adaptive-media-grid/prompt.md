Build a borderless, pure-flat dark Adaptive Media Grid layout (X / iMessage photo composer & FaceTime / Zoom call grid feel) where switching between 1, 2, 3, and 4 frames continuously morphs every tile's (x, y, width, height) using shared-coordinate 2nd-order springs rather than reflowing or remounting DOM nodes: 1 frame fills full-bleed, 2 splits evenly 50/50, 3 forms the iconic asymmetric golden composition (58% tall left hero + 2 stacked right tiles), and 4 forms a balanced 2×2 quad grid. Clicking any secondary tile promotes it directly into the primary hero slot with smooth cross-morph choreography, paired with a compact 1/2/3/4 pill selector underneath. Zero external CSS or icon libraries required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing photo gallery / video participant / media attachment data, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to bind to real image/video media items (passed via prop) or keep built-in abstract preview tiles, and (b) whether clicking a secondary tile should swap it into the hero slot or open a lightbox. Wait for my go-ahead.

1. Shared-Coordinate Media Stage & 4 Golden Compositions (zero borders or drop shadows)
- Stage container (w-[256px] max-w-full, h-[148px], relative, measured live via ResizeObserver, GRID_GAP = 6px):
  - All 4 tiles stay stably mounted (position: absolute; top: 0; left: 0; rounded-[13px]) with matte dark architectural tones (#232323 Studio, #1E242B Light, #1D2621 Form, #272220 Depth), subtle geometric SVG artwork, and a quiet bottom-left accent dot + label (#E8E8E8).
  - Exact layout targets:
    - count = 1: full bleed [0, 0, W, H]
    - count = 2: 50/50 vertical split
    - count = 3: 58% tall left hero + 42% right column split vertically into 2 tiles
    - count = 4: equal 2×2 quad grid
- Compact count selector bar below (mt-[12px], rounded-full bg-[#1B1B1B] p-[3px]) with 4 tabs (1 / 2 / 3 / 4) and an imperative sliding pure-flat active pill (bg-[#2E2E2E], x & width driven by 2nd-order spring k=380 c=28).

2. Interruptible Shared-Bounds Spring Physics & Hero Swap Accessibility
- Single demand-driven rAF loop drives every tile's x, y, width, height (k=330, c=27), scale (k=360, c=26), and opacity (k=310, c=26), plus the count selector pill (k=380, c=28; dt clamped <= 32ms; stops cleanly at 0% CPU when settled). Initialize imperative geometry synchronously in useLayoutEffect with zero JSX inline style conflicts.
- Entering tiles spawn at their exact destination bounds scaled 0.86 / opacity 0 and spring cleanly into full view while existing tiles smoothly glide aside; exiting tiles fade and scale down (zIndex 5) as remaining tiles expand across the vacated space.
- Clicking any visible secondary tile (slot > 0 when count >= 2) swaps its logical slot with slot 0 and temporarily elevates zIndex to 30 until settled so it crosses cleanly in front of the old hero.
- Keyboard & a11y: hidden tiles receive tabIndex=-1 and aria-hidden, count bar uses role="tablist"/role="tab", dedicated sr-only role="status" aria-live="polite" announces layout and focus changes, and prefers-reduced-motion snaps instantly.

3. Check
- Switching across 1 / 2 / 3 / 4 smoothly morphs all existing tiles into the new composition without remounting or jumping; clicking either right-hand tile in 3-tile mode springs it cleanly into the tall left hero slot while the previous hero shrinks into the vacated slot.
