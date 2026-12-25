Build a borderless Depth Focus Rail (`react` + Tailwind + `lucide-react`; zero external CSS) where cards step back in scale, luminance, Z-depth, and opacity along a continuous 2nd-order spring coordinate (`pos` in `[0, N-1]`).

0. Setup
- Inspect stack, card data, icons, and reduced-motion utilities.
- Confirm: rail items (`title`, `subtitle`/`meta`/`icon`) and controlled (`selectedIndex`/`onSelect`) vs. uncontrolled (`defaultIndex`).

1. Visuals & Tokens
- Centered `overflow-hidden` track (`touch-action: pan-y`) with `118x144px rounded-[16px] p-3` cards (default center `2` of `5`), zero borders/shadows.
- Surface CSS vars (Light / Dark): `--rail-card-focus` `#E6E6E6`/`#2A2A2A`, `--rail-card-idle` `#F3F3F3`/`#1E1E1E`, mixed via `color-mix(in srgb, focus focusPct%, idle)`.
- Slots: `26x26px rounded-[8px]` icon (`13.5px`), `10.5px tabular-nums` meta, `13px font-semibold -0.015em` title (`#141414`/`#FAFAFA` active, `#333`/`#C4C4C4` idle), `11px` subtitle.
- Distance math (`d = i - pos`, `absD = |d|`): `x = sign(d)*(94*min(absD,1) + 72*max(0,absD-1))`; `scale = clamp(1 - .18*min(absD,1) - .12*max(0,absD-1), .64, 1)`; `opacity = 1 - .44*min(1,absD)` (`<=1.05`) fading to `0` by `1.70` (`pointerEvents: none` `<=.12`); `zIndex = 30 - round(absD*10)`.

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, settles `<.0015`/`<.008`) drives `pos` (`k=250, zeta=.78`); init transforms in `useLayoutEffect`.
- Drag: `>5px` threshold before pointer capture; `.28x` edge rubber-band; velocity filter `.45*prev + .55*inst` (clamped `±6`); flick target `round(pos + vel*.14)`. Click flanking focuses it; click center advances.
- A11y: `radiogroup`/`radio`, `aria-checked`, roving `tabIndex`, `Arrow*`/`Home`/`End`; jump `pos` on `prefers-reduced-motion`.

3. Verify
- Clicking/dragging glides flanking cards to `scale(1)` while neighbors tuck to `.82` with zero overlap flash or clipping.
