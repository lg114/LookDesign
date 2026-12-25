Build a borderless Adaptive Media Grid (`react` + Tailwind; zero external CSS/icon libs) that morphs 1–4 stably mounted tiles across 4 compositions via shared-coordinate 2nd-order springs, with hero-swap clicks and an optional count pill bar.

0. Setup
- Inspect stack, media data, theme tokens, and reduced-motion utilities.
- Confirm: `imageUrl` vs. custom `content` in `items`, and secondary click (promote hero vs. detail view).

1. Visuals & Tokens
- Stage: `h-[148px] w-[256px] max-w-full`, `GRID_GAP=6px`, live `ResizeObserver` (`w > 0`). Tiles (`absolute top-0 left-0 rounded-[13px] overflow-hidden`) support `surface`, `accent`, `imageUrl`/`imageAlt`, `content`, plus optional bottom-left `5px` dot + `10.5px` label (`#141414`/`#E8E8E8`, `#FAFAFA` on scrim).
- Vars (Light / Dark): surfaces `#F0F0F0/#E8F0F8/#E7F3EC/#F3ECE4` / `#232323/#1E242B/#1D2621/#272220`; accents `#525252/#2563EB/#16A34A/#B4763E` / `#E5E5E5/#60A5FA/#34D399/#E2C9B0`.
- Layouts: `1` full bleed; `2` 50/50 split; `3` `58%` left hero + 2 stacked right; `4` 2x2 quad.
- Count bar (`mt-[12px] rounded-full p-[3px]`): Light `#F2F2F2` + `#FFFFFF` pill (`ring-1 ring-black/[0.06]`) / Dark `#1B1B1B` + `#2E2E2E` pill; `30x24px` tabs (`11px tabular-nums`).

2. Physics & Behavior
- Single rAF (`dt <= 32ms`, 0% CPU settled) springs `x,y,w,h` (`330/27`), `scale` (`360/26`), `opacity` (`310/26`), and pill `x,w` (`380/28`); init in `useLayoutEffect`.
- Entering tiles spawn at target scaled `.86` / `opacity 0`; exiting shrink `.86` / `0` (`zIndex: 5`). Clicking secondary swaps with slot `0` (`zIndex: 30` until settled) and fires `onHeroSwap`. Ref: `changeCount`, `promoteSlotToHero`, `reset`.
- A11y: hidden tiles `tabIndex=-1` + `aria-hidden`; `tablist`/`tab`; `sr-only role="status"`; snap on `prefers-reduced-motion`.

3. Verify
- Switching `1/2/3/4` morphs without remounting; secondary clicks promote to hero cleanly; pill tracks count.
