Borderless Swipe-to-Archive Row list (React + `lucide-react`; zero external CSS): floating emerald pill, magnetic icon-leap detent, height collapse, Undo/Restore.

## 0. Setup
Inspect stack & list/undo state. Confirm theme, local undo stack (recommended) vs. store, and emerald-only vs. Delete color.

## 1. Visuals & Tokens
- **List**: 266px max-w-full; slot 50px (`mb-[6px]` except last), `rounded-[14px] overflow-hidden`, flat.
- **Card** (`rounded-[14px] px-[12px] gap-[10px] touch-pan-y`): L `#F4F4F4`/`#ECECEC` hover, D `#1E1E1E`/`#232323`. 28px avatar (L `#E5E5E5`/`#333`, D `#2A2A2A`/`#D4D4D4`, 10.5px); sender 12.5px (`#141414`/`#F2F2F2`); preview 11px (`#666`/`#8F8F8F`).
- **Action pill** (`w=clamp(revealed-6,0,slotW)`, 6px gap): `rounded-[14px]`, `color-mix` L `#15803D->#16A34A` (`#FFF`), D `#1D6A44->#22995D` (`#FAFAFA`). 14px `Archive` + 11.5px label: `leap=0` centers icon in right `min(pillW,52px)`; `leap=1` springs to x=16px (or centered 64px archived), label fades `(leap-0.25)/0.65`, -5->0px.
- **Footer**: Undo pill 28px `rounded-full` (L `#EFEFEF`, D `#262626`); empty "Inbox zero" 56px (L `#F4F4F4`, D `#1A1A1A`) + "Restore all".

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU, `useLayoutEffect`, 2D only): x (360/27 dock, 260/28 dismiss), open (310/27), leap (430/26), iconScale (460/20).
- **Gestures** (`setPointerCapture`, 5px lock): resist x0.22 right, x0.35 past -190px. Arm -112px (leap->1, vel +4.8), disarm -96px (-2.2). Armed or flick <-620px/s past -42px archives (`-(slotW+16)`, open->0, vel +3); >=34px docks -58px; tap docked closes; Undo springs -190->0 (-170 all).
- **A11y**: Delete/Backspace archives, Tab reaches docked/Undo, sr-only status, `prefers-reduced-motion` snaps.

## 3. Verify
Light swipe docks 52x50px pill (6px gap); past -112px leaps icon + "Archive"; release collapses 50->0px; Undo restores.
