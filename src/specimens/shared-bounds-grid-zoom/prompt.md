Borderless Shared-Bounds Grid Zoom (React + `lucide-react`; zero external CSS): clicking any card in a 2x2 grid springs its bounds to fill the stage while peers recede and fixed-width detail reveals without reflow.

## 0. Setup
Inspect stack, card data/icons, and reduced-motion hooks. Confirm theme adaptation, 4 items/dimensions, and uncontrolled (recommended) vs. controlled `expandedIndex`.

## 1. Visuals & Tokens
- **Stage**: 256x196px logical stage (`ResizeObserver` scale 0.65..1 when narrow, guarding `w<=0`). 2x2 cells (8px gap): 124x94px r=14px at (col*132, row*102) -> expanded 256x196px r=16px at (0,0). Keep elevated zIndex (30 active / 20 last top / 10+i peers) through collapse.
- **Surfaces** (flat, zero borders/shadows; L/D): card idle `#F4F4F4`/`#1C1C1C`, hover `#ECECEC`/`#232323`, expanded `#EFEFEF`/`#262626`; icon L `#E7E7E7->#E2E2E2->#E0E0E0`, D `#252525->#2E2E2E->#343434`; close 26px `rounded-[8px]` `#E0E0E0`/`#333` (hover `#D4D4D4`/`#3F3F3F`).
- **Shared elements**: icon (12,12,26px)->(16,16,30px) (`r=size*0.3`); header (12,52)->(16,56) (13px `#141414`/`#F5F5F5`, 11px `#666`/`#8E8E8E`); fixed 224px detail (`bottom-4 left-4`) fades `clamp((ex-0.38)/0.62,0,1)` + 8px settle; close fades `(ex-0.42)/0.58` + scale .84->1.

## 2. Physics & Behavior
- **Springs** (1 rAF, `dt<=32ms`, 0% idle CPU, `useLayoutEffect` init, 2D only): expand (k=320, zeta=0.84), peer dim (k=280, zeta=0.86, scale 1->0.90, opacity 1->0).
- **A11y**: never nest `<button>` - sibling full-card open button (`aria-expanded`) and Close (X) button. 2D arrow keys + Home/End, Escape closes & restores focus, sr-only status, `prefers-reduced-motion` snaps.

## 3. Verify
Clicking any quadrant blooms from its corner as peers recede; closing or Escape glides back with zero text reflow or z-index pop.
