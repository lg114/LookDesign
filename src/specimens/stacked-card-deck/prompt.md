Build a standalone borderless Stacked Card Deck layout component where 3 flat dark-gray cards convey physical Z-depth purely through a neutral tonal ladder (#2A2A2A → #222222 → #1B1B1B) and stepped scale/offset—zero borders, zero drop shadows—expanding symmetrically into an evenly spaced list via staggered per-card 2nd-order springs, and letting the user click any expanded card to promote it cleanly to the front as the deck collapses. Support optional icon, subtitle, and right-aligned index/meta slots cleanly, fading tucked-card interiors to 0 opacity so back cards never peek underneath. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing card/notification/popover primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark ladder (#2A2A2A / #222222 / #1B1B1B stacked ↔ #242424 expanded) or map to my existing theme tokens, (b) whether clicking an expanded card should promote it to the front while collapsing (default) or trigger a custom onSelect action, and (c) which optional slots (icon / subtitle / meta) to render inside each card. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure tonal Z-depth, strictly neutral R = G = B, zero strokes/shadows)
- Deck container: relative flex h-[188px] w-[244px] max-w-full items-center justify-center (fits cleanly on both desktop and mobile stages).
- Each card: absolute flex h-[54px] w-full items-center rounded-[14px] px-3 text-left, focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Pure tonal depth ladder (no borders, no box-shadow):
  - Collapsed (by rank 0 / 1 / 2): background #2A2A2A (front) → #222222 (mid) → #1B1B1B (back), zIndex 30 / 20 / 10, Y offset -8px / +3px / +13px, scale 1.00 / 0.93 / 0.86.
  - Collapsed desktop hover breath (non-touch only): gently fans Y offsets to -11px / +4px / +18px as subtle click anticipation.
  - Expanded: all 3 cards equalize to #242424 (desktop hover #2B2B2B), Y offset -63px / 0px / +63px (crisp 9px gap between 54px cards), scale 1.00.
- Clean occluded content fade: fade the entire interior content wrapper opacity to 0 for tucked non-front cards (expanded || rank === 0 ? 1 : 0 over 180ms) so multi-line titles, subtitles, or icons never peek beneath the front card's bottom edge.
- Optional structured slots inside each card: optional 28×28 rounded-[8px] bg-white/[0.06] leading icon badge, single-line title (12.5px font-medium text-[#FAFAFA]), optional truncated 1-line subtitle (11px text-[#A0A0A0]), and optional right-aligned meta/index (10.5px tabular-nums text-[#9E9E9E]).

2. Staggered Per-Card 2nd-Order Spring Engine & Zero-Flash Front Promotion
- Track each card's (y, yVel, scale, scaleVel) in a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s). Omit transform from JSX inline style and initialize card transforms imperatively inside useLayoutEffect via applyCardTransforms() so React re-renders never overwrite live rAF transforms while keeping the first painted frame jump-free.
- Stagger stiffness cleanly by rank: k = 360 - rank * 32, damping = 2 * sqrt(k) * 0.76, so the front card leads briskly and deeper cards follow with organic weight and subtle micro-overshoot.
- Zero-flash promotion: when expanded (cards have a 9px non-overlapping gap), clicking any card immediately moves it to index 0 (zIndex 30) and sets expanded = false; because cards do not overlap at click time, raising zIndex has zero visual pop, and the chosen card glides smoothly to the front while the other two tuck cleanly behind it.
- Sleep the rAF loop once all cards settle; subscribe to prefers-reduced-motion: reduce and mirror it into a ref inside useEffect (never mutating refs during render for React 19 StrictMode safety), snapping all springs instantaneously to their targets whenever reduced motion is enabled.

3. Accessibility & Keyboard Interaction
- Render each card as a semantic <button type="button"> (tabIndex 0 when expanded or front card, -1 when tucked behind; aria-expanded on the front card).
- While expanded, support ArrowUp / ArrowDown (cycling) and Home / End to move keyboard focus in visual display order (order), Enter/Space to toggle or promote & collapse, and Escape or clicking outside the deck to collapse.
- Whenever collapsing while focus is still inside the deck (e.g. from a non-front card via Escape, keyboard activation, or click), safely move focus to the new front card (nextOrder[0]) so focus is never stranded on a tucked tabIndex={-1} card.

4. Check
- Stacked deck displays crisp 3-step borderless tonal depth (#2A2A2A / #222222 / #1B1B1B) with zero borders or shadows and crisp single/two-line card content; desktop hovering breathes the stack open slightly; clicking fans all 3 cards symmetrically apart; clicking any expanded card promotes it smoothly to the front with zero z-index flicker; while expanded, ArrowUp/ArrowDown/Home/End move focus in display order and Escape or card selection collapses with focus restored to the front card.
