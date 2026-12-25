Build an Avatar Stack Spread (`react` only, zero external CSS): 5 overlapping `44×44px` circular avatars (`avatarUrl` + initials fallback) + `+3` overflow fanning out on hover/focus with Gaussian wave lift, gliding width-morphing nameplate pill + caret, and click-to-follow sonar ripple.

0. Setup
- Inspect stack (framework, styling, avatar tokens, reduced-motion); confirm `avatarUrl` photos + fallback vs initials-only, and Follow mode (accent ring + sonar + `Following Name`) vs custom `onSelect` before editing.

1. Visuals & Tokens
- Avatars: `44×44px rounded-full`, `2.5px` cutout ring (`#141414`/`#181818` dark, `#FFF`/`#F9F9F9` light), `object-cover` photo or `12px` semibold initials on `fallbackBg`. Online dot: `10px` (`#4ADE80`/`#16A34A`, `2px` cutout). Overflow `+N`: `#242424/#B5B5B5` dark, `#EBEBEB/#4A4A4A` light, tabular.
- Wave: rest step `31px` → up to `50px` (`ResizeObserver` clamps, ignores `w<=0`). Active `y=-7, s=1.14, z=25`; `±1` `y=-2, s=1.02, x±5`; distant `y=0.5, s=0.96, op=0.75, x±2.75`.
- Shared pill (`h-[30px] rounded-full px-3`) + `7×7px` caret: flat `#242424` dark; `#FFF ring-1 ring-black/[0.06] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.08)]` light. `[6px dot] Name · Activity` (`Following Name` / `Kai, Nina, Leo · Viewing`), `±6px` `165ms cubic-bezier(0.22,1,0.36,1)` slide; caret tracks avatar X when pill clamps.

2. Physics & Behavior
- Single demand-driven rAF (`dt<=32ms`, 0% idle CPU), 2D transforms (`"none"` at identity), no static `will-change`.
- Springs (`k/zeta`): spread `310/0.74`, item `430/0.76` (press `s=0.94, v=-1.8`), pill X/caret/W `460/0.82` (snaps on first reveal), pill vis `500/0.80` (`y 7→0, s 0.9→1`). Sync index & pill width in `useLayoutEffect`.
- Follow & A11y: click adds `2px` cutout + `2px` accent ring + `540ms cubic-bezier(0.22,1,0.36,1)` sonar (`s 1→1.42, op 0.8→0`). Touch: tap 1 inspects, tap 2 follows, outside dismisses. Keys: Arrows, `Home/End`, `Enter/Space`, `Escape`; `sr-only role="status" aria-live="polite"`, `aria-pressed`; snaps on `prefers-reduced-motion: reduce`.

3. Verify
- Tight stack at rest; elastic accordion fan-out + Gaussian wave; gliding morphing pill/caret; follow ring + sonar on click; narrow clamping & 0% idle CPU.
