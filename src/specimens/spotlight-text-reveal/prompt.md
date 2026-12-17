Build a standalone Spotlight Text Reveal typography component where a legible muted dark-gray headline (#4A4A4A, default two-line left-aligned copy "Hello" / "world.") is illuminated by a soft radial CSS mask overlay (#FAFAFA) that tracks the user's pointer with critically-damped 2nd-order spring inertia, rests gracefully over the upper-left corner when idle, and sweeps diagonally across all lines on click, tap, or keyboard activation. Zero external CSS required; every token and spring constant below matches the live demo verbatim.

0. Start from what exists
- Inspect my project's stack (framework, styling setup, display font family, and reduced-motion utilities) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) the display lines/copy (default ["Hello", "world."]) and font size to render, (b) whether to keep the exact monochrome darkroom palette (#4A4A4A legible base + #FAFAFA radial spotlight overlay) or bind to my existing text tokens, and (c) whether the spotlight should rest softly on the upper-left corner when idle (recommended so the light effect is immediately readable at rest) or fade out completely on pointer leave. Wait for my go-ahead.

1. Visual & Typographic Tokens (strictly monochrome, pure borderless sculptural base)
- Base text layer: legible dark-neutral #4A4A4A (always readable without pointer hover; never hidden or low-visibility black-on-black), two-line left-aligned display metrics (default ["Hello", "world."]): leading-[1.06] font-semibold tracking-[-0.035em]. Keep the surface completely borderless and unadorned (no borders, inner highlights, or background fills).
- Luminous overlay layer: identical layout stacked via absolute inset-0 with pointer-events-none and aria-hidden="true" so screen readers never read the headline twice.
- Imperative mask ownership (no re-render flash): keep only maskRepeat: "no-repeat" and WebkitMaskRepeat: "no-repeat" in the overlay's JSX style prop. Omit static maskImage / WebkitMaskImage from JSX and initialize + update them imperatively via useLayoutEffect and paintMask so parent re-renders never flash the live spotlight back to its resting spot while keeping first paint jump-free.
- Soft-feathered radial mask (applied to both maskImage and webkitMaskImage):
  radial-gradient(circle <r>px at <x>px <y>px, rgba(0,0,0,1) 0%, rgba(0,0,0,0.92) 34%, rgba(0,0,0,0.32) 66%, rgba(0,0,0,0) 100%).
- Radii: REST_RADIUS = 92px at (28%, 34%), HOVER_RADIUS = 108px on pointer tracking, SWEEP_RADIUS = 114px during click/tap/keyboard sweep.

2. Cached Layout Dimensions, Inertial Pointer Follow, Visibility Pause & StrictMode Safety
- Cache lockup dimensions with ResizeObserver into a sizeRef (reading entry.borderBoxSize[0] with offsetWidth / offsetHeight fallback) so the per-frame rAF tick never triggers synchronous layout reflows.
- Track pointermove on the surrounding stage container and compute coordinates relative to the text lockup's getBoundingClientRect() so the spotlight grazes the text naturally as the cursor approaches from outside.
- Drive (x, y) with stiffness = 220, damping = 2 * sqrt(220) * 0.92 and radius r with stiffness = 180, damping = 2 * sqrt(180) * 0.92 (dt clamped <= 0.032s); sleep the rAF loop automatically once settled.
- Clicking/tapping or pressing Enter/Space launches an 860ms cubic S-curve diagonal beam sweep across the lockup so touch and keyboard users experience the full reveal too.
- Background-tab pause protection & React 19 StrictMode safety: guard the rAF loop with document.hidden and a visibilitychange listener (cancelling pending frames when hidden, shifting in-flight sweep/auto timestamps by the hidden duration on return, and resuming cleanly); never call performance.now() or mutate refs during render — mirror reactive state into refs inside useEffect.
- Under prefers-reduced-motion: reduce, remove the mask (maskImage: "none") and render crisp static #FAFAFA text at 0.94 opacity with zero animation.

3. Check
- Text remains legible at rest with a serene spotlight glow and zero first-frame jump; moving the pointer across the stage glides the light smoothly with zero stutter or per-frame layout reads; parent re-renders never snap the live beam back to rest; leaving settles back cleanly; background tabs pause rAF without phase jumps on return; clicking/tapping or keyboard Enter/Space sweeps a beam smoothly across all lines; screen readers announce "Hello world." (or custom lines) exactly once.
