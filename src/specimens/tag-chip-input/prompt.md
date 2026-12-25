Build a Tag Chip Input (`react` only; no CSS/icons): wrapping tag field with spring chip pop-in, WAAPI 2D FLIP reflow, exiting ghosts, duplicate wobble, comma/paste batching, `ResizeObserver` height glide, and two-step Backspace guard.

0. Setup
- Inspect stack (framework, CSS, tag/input primitives, reduced-motion); confirm uncontrolled defaults (`["Design","Motion"]`, `maxTags={6}`) vs controlled `value`/`onChange`, and Light/Dark + coral tokens vs theme.

1. Visuals & Tokens (2D transforms, no static `will-change`)
- Field (`w-[262px] max-w-full min-h-[44px] rounded-[14px]`, inner `flex-wrap gap-[6px] p-[8px]`): Light `#F2F2F2`(hover `#EBEBEB`, focus `inset 1px black/[0.16]`); Dark `#1E1E1E`(hover/focus `#222222`, focus `inset 1px white/[0.18]`). `ResizeObserver` (`height>0`) animates height (`200ms ease-out`).
- Chip (`h-[28px] rounded-[8px] pl-[9px] pr-[5px] text-[12.5px]`+`16px` `×`): Light `#E2E2E2`/`#171717` (`×` `#737373→#111`); Dark `#2E2E2E`/`#EAEAEA` (`×` `#8A8A8A→#FAFAFA`).
- Armed (1st Backspace): Light `#EF4444/12`+`#DC2626`+`rgba(220,38,38,0.36)`; Dark `#F87171/16`+`#FCA5A5`+`rgba(248,113,113,0.42)`; `190ms` `scale(1→1.045→1)`.
- Duplicate: Light `#DCDCDC`/`#111`(`black/28`); Dark `#343434`/`#FFF`(`white/34`); `240ms` `-3/+3/0px` wobble (`520ms` tint).
- Input: `h-[28px] min-w-[56px] flex-1 bg-transparent px-[4px] text-[13px]` (`#141414` ph `#8A8A8A` / `#F2F2F2` ph `#6B6B6B`, `"Add tag…"` when empty).

2. Physics & Behavior (WAAPI 2D FLIP)
- Snapshot rects before add/remove. New chips pop (`opacity 0→1`, `translate(-5px,0) scale(0.84)→scale(1)`, `280ms cubic-bezier(0.34,1.32,0.64,1)`).
- Removed chips spawn absolute ghost (`opacity 1→0, scale 1→0.76`, `190ms`) while siblings (`250ms`) & input (`240ms`) FLIP glide (`cubic-bezier(0.22,1,0.36,1)`).
- `Enter`/`,` commits; paste splits `[,\n]+`; `maxTags` shakes field (`-5/+4/-2/0`, `240ms`); empty `Backspace` arms then deletes (`ArrowLeft` at `0` arms; `Escape`/type/blur disarms). `aria-label="Remove <label>"`, `aria-live="polite"`; reduced motion skips animations.

3. Verify
- Adding tags pops chips & grows height; duplicates wobble; Backspace arms coral then fades ghost with FLIP reflow; Light & Dark clean.
