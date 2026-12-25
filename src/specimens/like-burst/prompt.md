Build a neutral Like Burst pill (`react`, `lucide-react`; no external CSS): 2nd-order heart spring, radial fill clip, 6-fold rose starburst on the heart, and rolling compact counter.

0. Setup
- Inspect stack (framework, Tailwind, icons/buttons, tokens, reduced-motion); summarize briefly.
- Ask: (a) neutral pill + rose heart (Recommended) vs theme tokens; (b) controlled vs local state; (c) collapse to circle at `0` (Recommended) vs show `"0"`.

1. Visuals & Tokens
- Pill (`h-[46px]`, `rounded-full`, borderless, never rose-tinted): Light `#EFEFEF` (hover `#E4E4E4`), Dark `#222222` (hover `#2A2A2A`), `active:scale-[0.95]`; `pl-[15px] pr-[17px]` when `count>0`, `px-[12px]` (`46×46`) at `0`.
- Icon (`19.5px` in `22×22`) & `14.5px` tabular count (`-0.015em`): unliked `#666666`/`#A3A3A3` (hover `#333333`/`#D4D4D4`), liked heart `#F43F6B`/`#FB5B7E`, count `#141414`/`#FAFAFA`.
- 3-tint burst SVG (`116×116` on heart): `#F43F6B`/`#FB7185`/`#FDA4AF` Light, `#FB5B7E`/`#FDA4B8`/`#FFE4EA` Dark.

2. Physics & Behavior
- Heart `rAF` (`dt<=32ms`, 0% CPU, `useLayoutEffect` init): `k=500`; Like `ζ=0.50`, `scale=0.74`, `vel=14.2`, `clip-path: circle(0%→75% at 50% 48%)` (`200ms` `easeOutExpo`, outline op `0`); Unlike `ζ=0.82`, `scale=0.88`, `vel=2.0`, clip `150ms` (`easeOutCubic`).
- Up to 4 bursts (`rot=((id*37)%36)-18`): ring `0..340ms` (`r 9→26`, `sw 2.2→0`), 6 rays `0..480ms` (`r 13→34/30`, head `easeOutExpo`, tail `easeOutCubic` +18% lag), 6 dot pairs `+30°` (`r 1.9/1.55→0`, sub `1.1→0`).
- `formatCompactCount`: `<=0` `""`, `<1K` exact, `<100K` floored tenths (`1K`,`1.2K`), `<1M` floored `K`, `>=1M` `M`. WAAPI slots (`±72%`, `220ms cubic-bezier(0.22,1,0.36,1)`, `20ms` RTL; `.`4.5, digit 8.8, `K`9.6, `M`12.5px). Same-string click nudges `translateY(±2.2px→0)` (`240ms`).
- Window `pointerup`/`cancel`/`blur` hygiene; `aria-pressed`, exact count in `aria-label`/`title`; `prefers-reduced-motion` skips motion.

3. Verify
- Pill stays neutral; `999→1K` bursts and narrows pill; `1,248→1,249` nudges `"1.2K"`; `0` collapses to `46×46` in Light/Dark.
