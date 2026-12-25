Build a View Mode Morph (`react` + `lucide-react`; no CSS): 4 cards morphing across List (4×1), Grid (2×2), and Focus (1 hero + 3 stacked) via 2nd-order rAF springs on outer bounds and inner elements with zero text distortion or reflow.

0. Setup
- Inspect stack (framework, CSS, icons, data, reduced-motion); confirm all 3 modes (`list`/`grid`/`focus`) vs `list↔grid`, and controlled (`mode`/`focusedIndex`) vs uncontrolled.

1. Visuals & Tokens (monochrome `R=G=B`, borderless dark / crisp light, 2D transforms)
- Header (`h-[28px] mb-[8px]`): `Mode · Item` (`11px`), switcher (`rounded-[9px] p-[3px]`, `#F0F0F0`/`#1A1A1A`) with 3 `26×22px` buttons (`title`) & sliding pill (`rounded-[6px]`, Light `#FFF`+ring/shadow, Dark flat `#2D2D2D`).
- Stage (`260×162px`, total `260×198px`, `ResizeObserver` `width>0` scale `0.6..1`):
  - List: `x=0,y=slot*42,w=260,h=36,r=11`; icon `22px` `(8,7)`, text `(39,5)`.
  - Grid: `x=(slot%2)*134,y=floor(slot/2)*85,w=126,h=77,r=13`; icon `24px` `(11,10)`, text `(11,41)`.
  - Focus: hero (`0`) `x=0,y=0,w=132,h=162,r=14`, icon `28px` `(12,12)`, text `(12,52)`, footer `heroOp=1`; stack (`1..3`) `x=140,y=(slot-1)*56,w=120,h=50,r=11`, icon `22px` `(9,14)`, text `(38,12)`.
- Surfaces: Light `#F4F4F4`(`#ECECEC`), focused `#E6E6E6`(`#E0E0E0`), hero `#E4E4E4`(`#DEDEDE`); Dark `#1A1A1A`(`#212121`), focused `#282828`(`#2D2D2D`), hero `#2B2B2B`(`#303030`). Icon wells: `#EAEAEA`/`#232323` idle, `#D8D8D8`/`#373737` focused, `#D4D4D4`/`#3B3B3B` hero. Focused `z-20`, others `10-idx`.

2. Physics & Behavior (demand rAF `dt<=32ms`, `useLayoutEffect` init, 0% idle)
- Outer `(x,y,w,h)`: cascaded `k=[370,342,318,296]` (`ζ=0.81`); radius & inner `(r,ix,iy,isize,tx,ty,heroOp)`: `k=400,ζ=0.84` (footer slides `+(1-op)*6px`); pill `k=430,ζ=0.82`.
- Clicking focuses any card; in Focus mode clicking a stack card promotes it to hero live.
- A11y: switcher `role="group"`+`aria-pressed`+Arrows/`Home`/`End`; stage `listbox`/`option` (`aria-selected`, roving `tabIndex`, Arrows/`Home`/`End`); reduced motion snaps.

3. Verify
- List/Grid/Focus glides bounds, icons & text without stretching; Focus clicks swap hero live; Light & Dark clean at 0% idle CPU.
