Build a borderless Copy Button (`react` + Tailwind; zero external CSS/icon libs) with hover back-sheet peek, single-stroke checkmark draw, emerald copied tint, rolling label swap, and live-measured spring width morph.

0. Setup
- Inspect stack, existing copy controls, theme tokens, and reduced-motion utilities.
- Confirm: pill (`Copy`/`Copied`) vs. `iconOnly` square, and default tonal/emerald tokens vs. theme tokens.

1. Visuals & Tokens
- Capsule: `h-[40px] rounded-[12px] text-[13px] font-medium -0.015em` (`40x40` `iconOnly`, else `14px` pad + `6px` gap measured via off-flow `ResizeObserver` spans), zero borders/shadows.
- Surfaces (Light / Dark): idle `#EFEFEF`/`#222222` (`#171717`/`#E6E6E6`), hover `#E5E5E5`/`#2B2B2B` (`#0A0A0A`/`#FAFAFA`), copied `#16A34A/12`+`#16A34A` / `#4ADE80/15`+`#4ADE80` (`180ms cubic-bezier(.22,1,.36,1)`).
- `16x16` SVG (`viewBox="0 0 24 24"`, origin `12px 12px`): front `rect(8.5,8.5,11.5,11.5,rx=2.6)`, back `M15.5 8.5V6.6A2.6 2.6 0 0 0 12.9 4H6.6A2.6 2.6 0 0 0 4 6.6v6.3A2.6 2.6 0 0 0 6.6 15.5h1.9` (`sw=1.9`); check `M5.4 12.6L9.9 17.1L18.6 7.4` (`sw=2.2`, `pathLength=1`, `strokeDasharray=1`).

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, 0% CPU settled): `morph` (`k=390, zeta=.86`; Copy scales `1->.66`, Check `.78->1`, labels roll `0->-62%`/`+62%->0` in `h-[1.3em]`), `width` (`k=620, zeta=.86`), `scale` (`k=520, zeta=.62`; press `.94`, pop `vel=2.15`/`1.8`), `peek` (`k=420, zeta=.72`; back sheet `-1.15px,-1.15px`).
- Check draws `strokeDashoffset 1->0` (`230ms`, `35ms` delay, ease-out cubic); resets after `1700ms` (re-click redraws & extends).
- Clipboard (`navigator.clipboard.writeText` + `<textarea>` fallback), `trigger()`/`reset()` ref, controlled `copied`, `aria-label`, `sr-only role="status"`, snap on `prefers-reduced-motion`.

3. Verify
- Hover peeks back sheet; click copies, pops, widens to emerald `Copied`, draws check, and resets after `1700ms`.
