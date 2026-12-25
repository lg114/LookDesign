Build a borderless Accordion Split Deck (`react` + Tailwind + `lucide-react`; zero external CSS) where 3 vertical panels reallocate width via synchronized 2nd-order flex springs with zero outer-width wobble.

0. Setup
- Inspect stack, theme tokens, and reduced-motion utilities.
- Confirm before editing: default tonal surfaces vs. theme tokens, controlled (`value`/`onChange`) vs. uncontrolled (`defaultValue`), and panel slots.

1. Visuals & Tokens
- Deck: `h-[168px] w-[264px] max-w-full gap-[8px]`, `container-type: inline-size`. Panels: `rounded-[14px] min-w-0 overflow-hidden`, `flexShrink: 1; flexBasis: 0%`, zero borders/shadows.
- Surfaces (Light / Dark): active `#E7E7E7`/`#282828` (weight `156`), non-touch hover `#EFEFEF`/`#222222` (`+7` weight; active yields `149`), idle `#F5F5F5`/`#1C1C1C` (`46`).
- Icon (`14px` at `top-4 left-4`, centered in `46px` strip): `#141414`/`#E5E5E5` active, `#555`/`#A8A8A8` hover, `#767676`/`#8E8E8E` idle.
- Copy (`bottom-4 left-4`): width `min(124px, max(0px, calc((100cqi - 16px) * 156 / 248 - 32px)))` (generalized by count/weights). Title `15px font-medium -0.02em` (`#141414`/`#FAFAFA`), desc `11px mt-[6px]` (`#5C5C5C`/`#969696`).

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, settles `<0.08`/`<0.25`) writes `el.style.flexGrow` (`k=380, zeta=0.78`); init in `useLayoutEffect`, never set `flexGrow` in JSX.
- Copy enter: `opacity 220ms` (`85ms` delay), `translateY 6px->0 280ms` (`65ms` delay) `cubic-bezier(.22,1,.36,1)`; exit `100ms`/`140ms` `ease-out`.
- A11y: `role="radiogroup"`/`"radio"`, `aria-checked`, roving `tabIndex`, wrapping `Arrow*`/`Home`/`End`; snap on `prefers-reduced-motion`.

3. Verify
- Seams spring with zero outer wobble; hover breathes `+7px`; icons stay fixed; copy never reflows and truncates under `264px`.
