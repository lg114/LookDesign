Build a Magnetic Compare Curtain (`Before / After` split slider; `react` only, no external CSS): subpixel-sealed `clip-path` slicing, squishing handle, magnetic detents `[0, 0.5, 1]`, fading labels, and double-click centering.

0. Setup
- Inspect stack (framework, Tailwind, media/UI slots, reduced-motion); summarize briefly.
- Ask: (a) images vs React UI layers in `before`/`after`; (b) magnetic detents `[0, 0.5, 1]` (Recommended) vs freehand drag.

1. Visuals & Tokens
- Outer (`256×164`, `max-w-full`, `touchAction: "none"`) wraps inner `rounded-[18px] overflow-hidden` frame (`#F3F3F3`/`#181818`) so handle stays unclipped at `0%`/`100%`.
- Subpixel-sealed clip: `after` `inset(0 0 0 calc(pct% - 0.5px))`, `before` `inset(0 calc((100 - pct)% - 0.5px) 0 0)`; hide obscured layer (`visibility: hidden`, active `clipPath: none`) at `<=0.001`/`>=0.999`.
- Corner pills (`10px`, `bg-black/55 text-[9.5px] #DFDFDF`): fade `0.16..0.30` left / `0.70..0.84` right.
- Divider (`1.75px`, `#FFFFFF` glow Light / `#FAFAFA` flat Dark, fades within `3.5%` of edges) + unclipped `24×24` handle (`#FFFFFF` ring/shadow Light, `#FAFAFA` flat Dark, `#141414` `‹ ›`).

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU, 2D `translate`, `useLayoutEffect` init, `ResizeObserver` `<=0` guard):
  - Split: `k=680 ζ=0.90` drag; `k=340 ζ=0.82` release/jump/keys.
  - Press (`k=480 ζ=0.68`): knob `scale(1+0.2p, 1-0.14p)`, line `scaleX(1+0.45p)`.
- Magnetic wells (`r=0.042` at `0.5`, `0.028` at `0`/`1`, `55%` pull); release projects `pos + vel*0.085` (vel decays over `75ms` idle) snapping within `0.11`. Double-click springs to `0.5`.
- `role="slider"` (`aria-valuemin/max/now/text`): `ArrowLeft/Right` ±5% (`Shift` ±1%), `Home`/`End`, `Enter`/`Space`→`50%`; `prefers-reduced-motion` snaps; `ref` (`setPosition`, `reset`).

3. Verify
- Seam-free slicing; hold squishes knob & widens line; flick near `0%`/`50%`/`100%` snaps; double-click centers; keyboard & Light/Dark work.
