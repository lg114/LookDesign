Build a Stacked Card Deck (`react` + `lucide-react` `Calendar`/`MessageCircle`/`Package`; no CSS): 3 borderless cards showing Z-depth via neutral tonal steps + scale/offset, fanning via staggered 2nd-order springs and promoting clicked cards to front with zero z-flash.

0. Setup
- Inspect stack (framework, CSS, card primitives, reduced-motion); confirm Light/Dark ladder vs theme tokens, click-to-promote vs `onSelectFront`, optional slots (`icon`/`subtitle`/`meta`).

1. Visuals & Tokens (monochrome `R=G=B`, borderless/shadowless, 2D transforms)
- Container: `h-[188px] w-[244px] max-w-full relative flex items-center justify-center`. Cards: `absolute h-[54px] w-full rounded-[14px] px-3`, `zIndex: 30-rank*10`.
- Stacked (rank 0/1/2): Light `#E8E8E8`/`#F0F0F0`/`#F7F7F7`; Dark `#2A2A2A`/`#222222`/`#1B1B1B`; Y `-8`/`+3`/`+13px` (desktop hover `-11`/`+4`/`+18px`); scale `1.00`/`0.93`/`0.86`.
- Expanded: Light `#EFEFEF`(hover `#E5E5E5`), Dark `#242424`(hover `#2B2B2B`), Y `-63`/`0`/`+63px` (`9px` gap), scale `1.00`.
- Content: fade interior `opacity: expanded||rank===0 ? 1 : 0` (`180ms`). Slots: `28px` `rounded-[8px]` icon (`black/[0.06]`/`white/[0.06]`), `12.5px` title (`#141414`/`#FAFAFA`), `11px` subtitle (`#666`/`#A0A0A0`), `10.5px tabular-nums` meta (`#666`/`#9E9E9E`).

2. Physics & Behavior (demand rAF `dt<=32ms`, 0% idle)
- Staggered springs: `k=360-rank*32`, `ζ=0.76`; omit JSX `transform`, init in `useLayoutEffect`.
- Zero-flash promote: clicking an expanded card moves it to `order[0]` (`zIndex 30`) across the `9px` gap, then collapses; outside click collapses.
- A11y: `<button>` (`tabIndex` `0` expanded/front, `-1` tucked; `aria-expanded` on front), `ArrowUp`/`ArrowDown`/`Home`/`End` in display order, `Escape`/collapse restores focus to `order[0]`; reduced motion snaps.

3. Verify
- Crisp 3-step depth in Light & Dark; hover breathes stack; click expands & promotes without flicker; keyboard nav & focus restore work.
