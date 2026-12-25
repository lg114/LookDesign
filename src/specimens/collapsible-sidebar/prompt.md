Build a borderless Collapsible Sidebar (`react` + Tailwind + `lucide-react`: `ChevronLeft`, `Home`, `Inbox`, `Heart`, `Calendar`, `Settings`; zero external CSS) springing `192px <-> 50px` with zero icon shift and a sliding active pill.

0. Setup
- Inspect stack, nav items, theme tokens, and reduced-motion utilities.
- Confirm before editing: tonal surfaces vs. theme tokens, widths (`50`/`192px`), brand/items, and controlled vs. uncontrolled state.

1. Visuals & Tokens
- `<aside>`: `rounded-[20px] p-[9px] gap-[10px] overflow-hidden`, Light `#F3F3F3` / Dark `#222222`, zero borders/shadows.
- Header (`h-[32px]`): `24px` monogram circle (`#141414`/`#FAFAFA`, `11.5px font-bold`) + `12.5px font-semibold` brand; right-anchored `32x32px rounded-[10px]` toggle (`#E4E4E4`/`#303030`, hover `#DADADA`/`#3A3A3A`, `active:scale-[0.93]`) centers at `50px`. `ChevronLeft` (`14px`) rotates `0deg <-> 180deg` (`320ms cubic-bezier(.22,1,.36,1)`).
- Nav (`gap-[2px]`, step `34px`): `32px` `rounded-[10px]` rows, fixed `32x32px` icon slot (`15px`), `12px` labels (`#141414`/`#FAFAFA` active, `#666`/`#8A8A8A` idle). Active pill (`#E4E4E4`/`#303030`) slides via `translate(0, activeIndex * 34px)` (`300ms`).

2. Physics & Behavior
- Demand-driven rAF (`dt <= 32ms`, settles `<0.06`/`<0.25`) writes `aside.style.width` (`k=360, zeta=0.82`); init in `useLayoutEffect`, never inline `width` in JSX.
- Labels/brand: expand `opacity 200/210ms` (`55/60ms` delay) + `translateX -5/-6px->0 240/260ms` (`45ms` delay); collapse `85ms`/`105-110ms` `ease-out`.
- A11y: `<aside>`, `<nav id>`, `aria-expanded` + `aria-controls`, `aria-current="page"`, collapsed-only `title`; snap under `prefers-reduced-motion`.

3. Verify
- Chevron rotates `<` to `>`, width springs `192 <-> 50px` centering toggle; icons stay locked; active pill glides in both states.
