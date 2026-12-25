Standalone Stacked Toast Deck (React + `lucide-react`; zero external CSS): 3-card perspective stack fanning open on hover/click/focus, drag/fling dismiss, bottom push.

## 0. Setup
Inspect stack, toast/portal setup, reduced-motion hooks. Confirm theme, inline preview (recommended) vs. fixed toaster, and optional auto-dismiss.

## 1. Visuals & Tokens
- **Arena**: 264x152px relative; ghost "Push toast" (26px `rounded-full mt-[12px]`, L `#666` hover 6% black/`#141414`, D `#909090` hover 7% white/`#F0F0F0`, active scale .96).
- **Card**: 46px `rounded-[13px] px-[11px] gap-[10px] origin-bottom absolute top-0 inset-x-0`. L: `ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]`, `#FFF->#EBEBEB`. D: flat `#262626->#181818`.
- **Content**: 24px badge (success `#E8F7EE`/`#16A34A` D `#1C3327`/`#34D399`; info `#E8F1FD`/`#2563EB` D `#1D2A3A`/`#60A5FA`; warning `#FEF3DC`/`#D97706` D `#332A19`/`#FBBF24`; neutral `#EFEFEF`/`#333` D `#313131`/`#E5E5E5`), title 12px (`#141414`/`#F2F2F2`), detail 11px (`#666`/`#919191`), hover 22px `X` expanded.
- **Slots**: Collapsed (d=0..2): y=82-9d, scale=1-0.06d, opacity 1/.92/.78, tone 1/.5/.12. Expanded: y=(2-d)*53, scale=1, opacity=1, tone `clamp(1-0.16d,0.65,1)`. d>=3 fades to 0 and prunes.

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU, `useLayoutEffect`, 2D only): x (380/28 return, 240/26 fling), y (360/28), scale (380/28), rotate (340/26), opacity (300/26), tone (320/27).
- **Gestures** (`setPointerCapture`, 5px lock, `touch-pan-y`): tilt `clamp(dx*0.042,-6.5,6.5)deg`, fade `1-|x|/210` (min 0.2). >=72px or flick >=480px/s (past 24px) flings +/-290px (+/-6deg). Hold expanded mid-drag. Push enters y+28, scale .92, opacity 0.
- **A11y**: focus expands, Delete/Backspace dismisses, Escape collapses, sr-only status, `prefers-reduced-motion` snaps.

## 3. Verify
Hover/tap/focus fans 3 cards; L/R drag/flick dismisses as siblings spring; Push enters below and prunes overflow at 0% CPU.
