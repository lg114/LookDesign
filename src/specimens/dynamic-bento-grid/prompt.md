Build a borderless 2x2 Dynamic Bento Grid (`react` + Tailwind + `lucide-react`; zero external CSS) where clicking any quadrant springs both row and column tracks to `65%` with zero outer-box wobble.

0. Setup
- Inspect stack, grid/bento primitives, theme tokens, and reduced-motion utilities.
- Confirm: tonal surfaces vs. theme tokens, 4 cell slots/dimensions, and controlled (`value`/`onChange`) vs. uncontrolled (`defaultIndex`).

1. Visuals & Tokens
- Grid: `h-[196px] w-[252px] max-w-full gap-[8px]`, `container-type: inline-size`, initial `0.65fr 0.35fr` tracks, zero borders/shadows.
- Cells (`rounded-[14px] min-h-0 min-w-0 overflow-hidden`), Light / Dark: active `#E5E5E5`/`#282828`, non-touch hover `#ECECEC`/`#222222`, idle `#F4F4F4`/`#1C1C1C`.
- Icon (`14px` at `top-3.5 left-3.5`): `#141414`/`#E5E5E5` active, `#525252`/`#A3A3A3` hover, `#737373`/`#8E8E8E` idle.
- Expanded copy (`bottom-3.5 left-3.5`): width `min(130px, max(0px, calc((100cqi - 8px) * 0.65 - 28px)))` (uncapped for custom items). Metric `19px font-semibold -0.03em tabular-nums` (`#141414`/`#FAFAFA`), label `11.5px mt-[5px]` (`#666`/`#949494`).

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, settles `<.0008`/`<.005`) drives `col1`/`row1` (`k=360, zeta=.78`, clamped `.2..0.8`) onto `gridTemplateColumns`/`Rows`; init in `useLayoutEffect`, never inline tracks in JSX.
- Active targets `.65fr`; hovering inactive nudges differing axes `+.045fr`. Copy enter: `op 210ms` (`75ms` delay), `translateY 5px->0 260ms` (`55ms` delay) `cubic-bezier(.22,1,.36,1)`; exit `95ms`/`125ms` `ease-out`.
- A11y: `radiogroup`/`radio`, `aria-checked`, roving `tabIndex`, 2D keys (`ArrowLeft`/`Right` col, `ArrowUp`/`Down` row, `Home`/`End`); snap on `prefers-reduced-motion`.

3. Verify
- Clicking springs both seams with zero outer wobble; hover breathes quadrants; copy never wraps and truncates under `252px`.
