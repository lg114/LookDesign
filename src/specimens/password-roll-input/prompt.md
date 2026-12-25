Borderless Password Roll Input (React only; zero external CSS): staggered per-char dot/cleartext roll, 450ms typing peek, living Bezier SVG eye with gaze pupil, "Click to lock / Hold to peek".

## 0. Setup
Inspect stack, password inputs, reduced-motion hooks. Confirm theme, standalone state (recommended) vs. controlled form binding, and 450ms typing peek.

## 1. Visuals & Tokens
- **Field**: 48x264px max-w-full `rounded-[14px] pl-[16px] pr-[8px]`, flat zero borders/shadows; tonal shift focus/reveal L `#F3F3F3->#EBEBEB`, D `#1B1B1B->#222222`.
- **Viewport**: transparent `<input>` (`font-mono 14.5px`, caret `#141414`/`#FAFAFA`, selection 15% black/20% white) over 26px `w-[1ch]` cells with vertical edge mask (22%..78%). Cell: 5px dot (`#666`/`#8A8A8A`) + glyph (`#141414`/`#FAFAFA`); placeholder 13.5px (`#8A8A8A`/`#6F6F6F`).
- **Eye trigger**: 32px `rounded-[10px] touch-none` (`#666`/`#8E8E8E` hidden, `#141414`/`#FAFAFA` open, hover 6% tint), 18px `viewBox="0 0 24 24"` Bezier eye (strokeWidth 1.75), 3 lashes (1.65) closed, clipped pupil (r 1.6..2.85, deadzone 18px, max +/-1.15/+/-0.65px) open.

## 2. Physics & Behavior
- **Springs** (1 rAF, dt<=32ms, 0% idle CPU, `useLayoutEffect`): char slots (290/25, 17px roll), eyeOpen (280/23, targets 0/0.88/1), button scale (420/28, press 0.91), pupil gaze (170/21).
- **Staggers & typing**: reveal L->R 17ms/char, hide R->L 14ms/char. Typing hidden previews newest char 450ms then rolls to dot (next key rolls prior char immediately).
- **Pointer & A11y** (`setPointerCapture`, `touch-none`): pointerdown->peeking; pointerup locks visible if <230ms, else hidden (or closes if visible). Enter/Space toggles (`aria-pressed`), sr-only status, `prefers-reduced-motion` snaps with zero roll/gaze.

## 3. Verify
Click ripples L->R and locks open; hold peeks and rolls R->L on release; typing hidden peeks newest char 450ms then rolls to dot.
