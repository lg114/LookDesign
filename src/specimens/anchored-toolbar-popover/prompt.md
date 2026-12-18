Build a borderless, pure-flat dark Anchored Toolbar Popover shell component (`items?: ToolbarPopoverItem[]`, `brand?: ReactNode`, controlled or uncontrolled `openTab`) where multiple compact toolbar triggers share a single anchored floating window that blooms straight from whichever trigger is clicked and continuously morphs its horizontal anchor offset, width, measured height, and `transform-origin` via 2nd-order damped spring physics when switching across tabs while open. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, top-bar chrome, existing popover/dropdown patterns, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the standalone stage-anchored implementation (ideal for embedded headers, previews, and deterministic spring morphing) or promote the floating panel into the browser top layer via HTML `popover="auto"` + CSS Anchor Positioning (`position-area`, `@supports`), and (b) what `brand` slot and `items` (triggers, optional corner badges, target widths, and custom panel contents) to pass into the component. Wait for my go-ahead.

1. Composable Pure-Tonal Toolbar & Shared Popover Shell (zero hardcoded domain content, zero borders)
- Expose generic props `{ items, brand, openTab, defaultOpenTab, onOpenTabChange, announcement, disabled, onInteract, className }` so callers supply any custom trigger icons, corner badges, target panel widths, and panel JSX via `items`.
- Top toolbar bar (`bg-[#0C0C0C] rounded-[14px] h-[36px] pr-[5px] pl-[11px]`): renders `brand` on the left and a cluster of `28×26px rounded-[9px]` icon trigger buttons on the right, sharing one sliding active background capsule (`bg-[#242424]`) visible while open.
- Shared floating popover window (`bg-[#1C1C1C] rounded-[15px] overflow-hidden`, soft ambient shadow `0 14px 32px -6px rgba(0, 0, 0, 0.55)`, anchored `6px` beneath the bar) with inner tonal blocks in `bg-[#242424]` (`hover: #2B2B2B`), `#F5F5F5` primary ink, and `#8E8E8E` muted metadata.

2. Origin-Locked 2nd-Order Spring Physics & Morphing
- Drive 5 scalar channels in one demand-driven `requestAnimationFrame` loop (`dt <= 32ms`, sleeping cleanly at rest):
  - Open scale/drop progress (`0..1`, `stiffness = 440, zeta = 0.84`): scales `0.92 -> 1`, translates `y = -6px -> 0`, fades `opacity = clamp(open * 1.35, 0, 1)`.
  - Dynamic `transformOrigin = "${originX}px 0px"` pinned to the active trigger's horizontal center relative to the panel's clamped `left` offset.
  - Shared window `left`, `width`, and `ResizeObserver`-measured natural `height`: snap immediately when blooming from closed so the panel opens straight out of the clicked trigger, then smoothly interpolate (`stiffness = 380, zeta = 0.84`) whenever switching tabs while open or mutating inner panel height.
  - Active toolbar highlight pill (`pillX`, `pillW`): `stiffness = 420, zeta = 0.82`.
  - Inner content applies a subtle `180ms` directional cross-transition (`±7px` along tab index change) only when switching tabs while already open.

3. Accessibility, Dismissal & Fallbacks
- Expose `aria-expanded` and `aria-controls` on each trigger button (omitting `role="menu"` / `aria-haspopup="menu"` because `item.content` may contain arbitrary interactive controls rather than a strict ARIA menu contract), set `inert` and `aria-hidden` when closed, close on outside pointerdown or `Escape` (restoring focus to the active trigger), support `ArrowLeft` / `ArrowRight` focus navigation across triggers, and snap all transitions under `prefers-reduced-motion: reduce`.

4. Check
- Passing custom `items` renders each trigger with its icon/badge and morphs the shared floating window across tabs cleanly in position, width, and measured height; clicking outside or pressing `Escape` dismisses cleanly and restores focus.
