Build a borderless Disclosure Accordion (`react` + Tailwind + `lucide-react` `Plus`; zero external CSS) of stacked cards that spring to measured intrinsic height while rotating a circular `+` badge `45deg` into `x`.

0. Setup
- Inspect stack, existing FAQ/disclosure primitives, theme tokens, and reduced-motion utilities.
- Confirm: tonal surfaces vs. theme tokens, multi-open (`exclusive=false`) vs. single-open (`exclusive=true`), and items.

1. Visuals & Tokens
- Stack: `flex flex-col gap-[8px] w-[276px] max-w-full`. Cards (`rounded-[14px] overflow-hidden`, zero borders/shadows), Light / Dark: idle `#F4F4F4`/`#1D1D1D`, non-touch hover `#EFEFEF`/`#222222`, open `#EAEAEA`/`#252525`.
- Trigger (`px-[15px] py-[12px] gap-3`): `13px font-medium leading-[1.35] -0.015em` (`#333`/`#D8D8D8` -> `#141414`/`#FAFAFA`).
- `24x24px` circle badge (Light / Dark): idle `#E8E8E8`/`#2A2A2A` (`#666`/`#9A9A9A`), hover `#E2E2E2`/`#323232` (`#262626`/`#E8E8E8`, `scale(1.04)`), press `scale(.9)`, open `#DCDCDC`/`#363636` (`#141414`/`#F0F0F0`). `13px` `Plus` (`sw=2.1`) rotates `0<->45deg` (`280ms cubic-bezier(.34,1.45,.64,1)`).
- Body (`px-[15px] pt-[1px] pb-[14px] pr-[44px]`): `12px leading-[1.52]` (`#666`/`#9A9A9A`).

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, settles `<.25`/`<.8`) springs `panel.style.height` (`k=380, zeta=.88`) to `contentEl.offsetHeight`, releasing to `"auto"` open / `"0px"` closed; init in `useLayoutEffect`, never inline `height` in JSX.
- Copy enter: `op 220ms` (`45ms` delay), `translateY -4px->0 260ms` (`35ms` delay) `cubic-bezier(.22,1,.36,1)`; exit `110ms`/`130ms` `ease-out`. Clear press on `pointerleave`, `blur`, and window `pointerup`/`pointercancel`/`blur`.
- A11y: `aria-expanded`/`aria-controls`, `role="region"` + `aria-labelledby` + `inert`/`aria-hidden` closed (`contain: layout`), `ArrowUp`/`Down`/`Home`/`End` focus nav; snap on `prefers-reduced-motion`.

3. Verify
- Clicking springs height and rotates `+` `45deg`; rapid clicks reverse smoothly; arrows move focus; closed panels stay `inert`.
