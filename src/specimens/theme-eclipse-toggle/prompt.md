Build a standalone minimalist flat borderless monochrome Theme Eclipse Toggle button pairing a continuous geometric SVG sun-to-moon eclipse morph (with hover anticipation and micro-staggered radial rays) and an edge-start, rapid-click-interruptible concentric radial reveal between pure dark and pure light themes. Every SVG coordinate, neutral color token, and timing curve below matches the live demo verbatim — zero extra CSS keyframes required; adapt colors only if I explicitly ask to match a different theme.

0. Start from what exists
- Inspect my project's stack (framework, CSS setup, existing dark/light theme provider or CSS class toggle, theme tokens, and reduced-motion preferences) and summarize briefly what you found.
- Before editing, ask me one at a time (marking the recommended option): (a) whether clicking should drive my app's whole-page theme via View Transitions API (with fallback) or stay scoped to a container, (b) whether to keep the exact borderless pure-neutral monochrome styling (#141414 canvas / #222222 button dark ↔ #EAEAEA canvas / #FFFFFF button light) or bind to my existing theme tokens, and (c) button size (default 56×56px showcase or compact 36–40px header button). Wait for my go-ahead.

1. Visual & Material Tokens (strictly neutral R = G = B, flat borderless tonal surfaces, zero strokes/shadows/3D bevels)
- Dark surface: #141414 canvas, borderless raised #222222 button (hover #2B2B2B on hover-capable devices), #FAFAFA icon, focus-visible 2px outline-white/40 outline-offset-4.
- Light surface: #EAEAEA canvas, borderless #FFFFFF button (hover #F5F5F5 on hover-capable devices), #111111 icon, focus-visible 2px outline-black/40 outline-offset-4.
- Button geometry: 56×56px rounded-full (active:scale-[0.91], transition-[background-color,color,transform] 260ms cubic-bezier(0.22, 1, 0.36, 1)). Place the focusable button on z-10 above any clipped backdrop layer so its focus-visible outline is never clipped.

2. Continuous Geometric Eclipse SVG Morph + Hover Anticipation (single 24×24 SVG, unique useId() mask)
- Non-touch desktop hover anticipation (ignore e.pointerType === "touch"):
  - Whole SVG rotation (480ms cubic-bezier(0.22, 1, 0.36, 1)): Dark -16deg (hover -6deg) ↔ Light 0deg (hover +15deg).
  - Mask <circle cx="16.8" cy="7.2" r="6.2" fill="black"> inside <mask>: translates (0, 0) in dark mode (hover (0.9px, -0.9px)) to carve a crisp crescent, and translates (10px, -10px) in light mode to uncover the full disc (480ms).
  - Central disc <circle cx="12" cy="12" r="7.4" fill="currentColor" mask="url(#...)">: Dark scale(1) (pressed 0.94) ↔ Light scale(0.58) (hover 0.61, pressed 0.54) over 460ms around transformOrigin "12px 12px".
- 8 staggered radial rays (each inside <g transform="rotate(deg 12 12)"> with <line x1="12" y1="2.2" x2="12" y2="4.1" />, strokeWidth="1.75", strokeLinecap="round", transformOrigin "12px 3.15px"):
  - Light (bloom): opacity 1, translateY(0px) scaleY(1) (hover translateY(-0.55px)), staggered clockwise by 14ms per ray (opacity 240ms delay 55+idx*14ms, transform 380ms delay 45+idx*14ms, cubic-bezier(0.22, 1, 0.36, 1)).
  - Dark (collapse): opacity 0, translateY(4.2px) scaleY(0.35), collapsing swiftly inward behind the disc (150ms opacity, 260ms transform, 0ms delay).

3. Edge-Start Interruptible Concentric Reveal & Reduced Motion
- Scoped container mode (zero external CSS keyframes): render ONE single #EAEAEA <rect> masked by ONE single SVG <mask> (viewBox="0 0 100 100", preserveAspectRatio="xMidYMid slice"):
  - Keep baseLight and active waves in one atomic state ({ baseLight, waves }); mask base <rect> uses fill={baseLight ? "white" : "black"}.
  - Append each click's wave { id, toLight, startTs } up to 4 concurrent waves; if the queue exceeds 4, evict the oldest wave(s) and atomically advance baseLight to the evicted wave's toLight so the outer surface never jumps or flashes.
  - Omit the JSX r attribute on <circle cx="50" cy="50" fill={wave.toLight ? "white" : "black"}> and initialize r via ref only when !el.hasAttribute("r") so React re-renders during rapid clicks never reset in-flight wave radii back to 6.2.
  - Drive all active circles with ONE single demand-driven rAF loop (kept alive across rapid wave appends without tearing down/recreating the loop, synced via useEffect with zero render-phase ref writes) from r = 6.2 (right at the 56px button edge — zero hidden dead-zone delay) to r = 76 using easeOutExpo over 520ms. Unmounting the SVG when settled dark guarantees zero white corner bleed.
- Full-page theme mode: wrap the theme class update in document.startViewTransition when available and animate ::view-transition-new(root) from circle(28px at x y) (button radius) to circle(maxRadius at x y).
- Under prefers-reduced-motion: reduce, disable SVG transitions (motion-reduce:!transition-none) and swap baseLight instantaneously.

4. Check
- Clicking immediately launches the ripple from the button edge on frame 1, rapid multi-clicking produces smooth concentric rings with zero mid-flight shrink, frame drop, or outer-surface flash, desktop hovering gives crisp moon/sun anticipation, 8 rays bloom radially with subtle clockwise stagger, and reduced motion swaps instantaneously.
