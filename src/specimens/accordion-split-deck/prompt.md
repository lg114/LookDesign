Build a standalone borderless horizontal Accordion Split Deck layout component where 3 flat dark-gray vertical panels dynamically reallocate horizontal space via synchronized 2nd-order springs (zero outer-width wobble), keeping a 14px micro icon optically anchored at a fixed 16px top-left inset so it stays visible and centered inside collapsed strips (making each panel recognizable without numbers) and never shifts when expanding, while fading in structured title/description copy inside a deck-adaptive container-query wrapper that never reflows during narrowing and cleanly truncates on narrow viewports. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, existing accordion/tab/bento primitives, theme tokens, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether to keep the exact borderless pure-tonal dark surfaces (#282828 active / #222222 hover / #1C1C1C idle) or bind to my existing theme tokens, (b) whether active panel selection should be controlled (value + onChange) or uncontrolled (defaultValue), and (c) the panel count, dimensions, and icon/title/description slots for each panel. Wait for my go-ahead.

1. Visual & Spatial Tokens (pure borderless tonal hierarchy, zero strokes/highlights/shadows)
- Deck container: flex h-[168px] w-[264px] max-w-full items-stretch gap-[8px] with container-type: inline-size (total inner panel width 248px = 156px active + 46px + 46px).
- Each panel: relative min-w-0 overflow-hidden rounded-[14px] text-left, focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40.
- Pure flat tonal surfaces (no borders, no inner strokes/highlights, no drop shadows):
  - Active panel: #282828 (weight 156)
  - Inactive panel idle: #1C1C1C (weight 46)
  - Inactive panel desktop non-touch hover: #222222 with a subtle +7px anticipation breath (weight 53 while active yields to 149).
- Zero-shift optical top-left icon anchor (no numeric index labels): place each panel's 14px micro icon at absolute top-4 left-4 inside a flex h-[14px] w-[14px] items-center justify-center wrapper. Because 16px + 14px + 16px = 46px, the icon sits optically centered inside the collapsed strip and stays completely stationary when the panel expands. Keep icons always visible across all states with accessible contrast (>= 3:1): #8E8E8E idle, #A8A8A8 hover, smoothly brightening to #E5E5E5 when active.
- Choreographed content reveal & deck-adaptive anti-reflow guard: position expanded title/description at bottom-4 left-4 with width derived from the deck's inline container size — min(124px, max(0px, calc((100cqi - 16px) * 156 / 248 - 32px))) for a 3-panel deck (or generalized by panel count/weights). This yields the full 124px slot at 264px width, stays 100% constant during spring expand/collapse (zero line wrapping or ellipsis jitter), and shrinks proportionally under 264px so truncate ellipses appear cleanly instead of hard clipping:
  - Entering active: opacity 0 → 1 (220ms delay 85ms) & translateY 6px → 0 (280ms delay 65ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Exiting inactive: fast fade-out (100ms opacity, 140ms transform, 0ms delay) so content disappears cleanly before the strip narrows.

2. Synchronized 2nd-Order Spring Flex Engine (Zero Outer Wobble & React 19 StrictMode Safe)
- Drive each panel's flexGrow weight (keep only flexShrink: 1, flexBasis: "0%" in React's inline style) via a single demand-driven requestAnimationFrame loop (dt clamped <= 0.032s) with stiffness = 380 and damping = 2 * sqrt(380) * 0.78 (~30.4).
- Initialize el.style.flexGrow imperatively in useLayoutEffect before first paint (never set flexGrow in JSX style) so re-renders or StrictMode remounts never overwrite live rAF widths.
- Because flex-grow automatically normalizes across all panels inside the deck container, the outer deck width never jitters by even 0.1px while interior dividing seams glide with authentic spring overshoot.
- Sync the reduced-motion ref inside useEffect (never mutate refs during render), sleep the rAF loop when settled, and snap instantaneously to target weights whenever prefers-reduced-motion: reduce is active or toggled on.

3. Accessibility & Keyboard Navigation
- WAI-ARIA Radio Group pattern (since expanded details live inline inside each panel rather than in separate tabpanel containers): role="radiogroup" container, role="radio" buttons with aria-checked, descriptive aria-label ("Label — Description"), roving tabIndex (0 on active, -1 on inactive), and ArrowLeft / ArrowRight / ArrowUp / ArrowDown (wrapping), Home, End keyboard navigation.

4. Check
- Clicking any collapsed strip smoothly springs it open while the others compress cleanly without wobbling the outer edges; desktop hovering an inactive strip gently breathes it +7px wider; top-left micro icons remain visible in collapsed strips, brighten when active, and never jump horizontally; expanded copy fades out cleanly without reflow during collapse and truncates with ellipses on containers narrower than 264px; Arrow/Home/End keys work seamlessly.
