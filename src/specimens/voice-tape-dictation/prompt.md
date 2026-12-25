Build a flat, borderless Voice Tape Dictation capsule (L/D). Imports: `react`, `lucide-react` (`ArrowUp`, `Check`, `Mic`, `Trash2`, `X`); no external CSS.

## 0. Setup
- Inspect stack (framework, styling, composer, Web Speech/AnalyserNode). Confirm: L/D tokens, live speech + `getAudioLevel` vs `samplePhrases`, controlled vs internal value.

## 1. Visuals & Tokens
- Shell (`274px max-w-full r=22 p=8 flex-col`, no borders/shadows): D `#1E1E1E` idle (`#262626` focus), `#232323` text (`#272727` focus), `#252525` rec, `#2C1B1E` cancel; L `#F4F4F4` (`#EDEDED`), `#F1F1F1` (`#EBEBEB`), `#EFEFEF`, `#FEE2E2`.
- Top transcript (`h:0->26 mb:0->8 px=7 13px/1.45 -0.01em`): `"Listening…"` (`#7A7A7A`/`#858585`), word reveal `250ms` (`y 2.5->0 blur 2->0 op 0->1`) + `1.5px` caret (`#141414/75`|`#FAFAFA/75`; cancel `#DC2626/80`|`#FCA5A5/75`).
- Bottom row (persistent Mic): Cancel (`28×28`, `#E2E2E2/#555`|`#323232/#B8B8B8`, `X`); center swaps `<input>` (`#141414`/`#FAFAFA`) & SVG tape (`148×26`, 39× `1.8px` bars @ `4px`, `34px/s`, edge mask, quiet `#A3A3A3`/`#878787`, peak `#141414`/`#FAFAFA`, cancel `#DC2626`/`#F87171`); Mic (`h=30`): `30` idle <-> `70` live `[5px #EF4444/#DC2626 dot · 0:00 · Check]` (`#141414/#FFF`|`#FAFAFA/#141414`) <-> `32` `Trash2` (`#DC2626`|`#CF3040`); Send (`30×30`, `ArrowUp`) when idle w/ text.

## 2. Physics & Behavior
- Single rAF (`dt<=32ms`, 0% CPU rest, `useLayoutEffect`, 2D): deck `320/27`, inhale `1->1.014` (`320/26`), pillW `380/28`, pillX `400/29`, tapeEnv `290/25`, cancelMix `1-exp(-16dt)`.
- Pointer (`touch-none`): down records; left drag `54px` shifts `-min(pull*0.48,30)px`, shrinks to `32`, flattens bars `88%`, arms discard `>=82%`. Tap `<260ms/<5px` latches; hold commits. `Enter`/`Space` toggle, `Escape` discard, `aria-pressed`, `sr-only`, `prefers-reduced-motion` snaps.

## 3. Verify
- Tap/hold unfolds transcript + tape + `[● 0:00 ✓]`; slide >=82% discards; finish folds to 46px input (L/D).
