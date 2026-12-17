Build a standalone borderless Collapsible Sidebar component with a top brand header and a right-anchored squircle chevron toggle (< / >) that smoothly springs between expanded (192px) and collapsed icon-rail (50px) widths via a 2nd-order spring. All icons use lucide-react (ChevronLeft, Home, Inbox, Heart, Calendar, Settings). Leading nav icons stay optically locked inside a fixed 32px slot while a sliding active indicator tracks the selected row in both states. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, navigation items/routes, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#222222 sidebar, #303030 arrow button and sliding active pill) or bind to my theme tokens, (b) collapsed/expanded widths (default 50px ↔ 192px), brand name/mark, and navigation items, and (c) whether expanded/active states should be controlled or uncontrolled. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/shadows)
- Sidebar container (<aside>): flex shrink-0 flex-col gap-[10px] overflow-hidden rounded-[20px] bg-[#222222] p-[9px]; springs between width 50px (collapsed) and 192px (expanded).
- Header row (relative flex h-[32px] w-full items-center):
  - Brand avatar + title sit on the left (24×24 rounded-full #FAFAFA monogram circle with #141414 bold initial + semibold #FAFAFA label); they fade and scale subtly out before collapsing and reappear on expansion.
  - Chevron toggle button (absolute top-0 right-0 h-[32px] w-[32px] rounded-[10px] bg-[#303030] hover:bg-[#3A3A3A]): anchored to the right edge so it sits at top-right when expanded and glides dead-center inside the 50px collapsed rail (9px + 32px + 9px = 50px). Its ChevronLeft icon rotates 0deg (<) ↔ 180deg (>) over 320ms cubic-bezier(0.22, 1, 0.36, 1).
- Zero-shift nav rail & sliding active pill:
  - Every nav button is h-[32px] w-full flex items-center overflow-hidden rounded-[10px] with a fixed 32×32px shrink-0 icon slot so icons never shift horizontally.
  - A shared absolute background pill (bg-[#303030] rounded-[10px] h-[32px]) slides vertically via translate3d(0, activeIndex * 34px, 0) and naturally morphs between a 32×32 square (collapsed) and full-width pill (expanded).
- Choreographed label reveal:
  - Opening: opacity 0 → 1 (200ms delay 55ms) & translateX -5px → 0 (240ms delay 45ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Closing: fast fade-out (85ms opacity, 105ms transform, 0ms delay) so labels vanish cleanly before the rail narrows.

2. 2nd-Order Spring Width Engine
- Drive sidebar width via a single demand-driven rAF loop (dt clamped <= 0.032s) with stiffness = 360 and damping = 2 * sqrt(360) * 0.82 (~31.1).
- Initialize sidebar width imperatively via useLayoutEffect (paired with a default Tailwind width class and zero JSX inline width style) so React re-renders never overwrite live rAF widths; sync prefers-reduced-motion inside useEffect (StrictMode-safe) and snap width immediately when enabled.

3. Accessibility
- Semantic <aside>, <nav id={navId}>, aria-expanded + aria-controls={navId} + title on the arrow toggle, aria-current="page" on the active navigation item, and aria-label plus collapsed-only title tooltips (title={expanded ? undefined : label}) on every nav button so icon-only collapsed mode stays clear on hover and screen readers.

4. Check
- Clicking the top-right arrow button rotates < into > and springs the sidebar smoothly between 192px and 50px; the toggle button glides into the centered top slot when collapsed; nav icons never shift horizontally; the active pill glides smoothly between rows in both collapsed and expanded states.
