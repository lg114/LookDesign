Build a Tactile Ratchet Stepper (`react` + `lucide-react` `Minus`/`Plus`; no CSS): monochrome pill (`0–12`, init `5`) with ±1 taps, pointer-captured hold-to-repeat, rubber-band drag scrub, wall recoil, grab squeeze, 2nd-order springs, and rolling digits.

0. Setup
- Inspect stack (framework, CSS, icons, tokens, reduced-motion); confirm Light/Dark monochrome vs custom tokens, `min`/`max`/`defaultValue` (`0`/`12`/`5`), standalone vs controlled.

1. Visuals & Tokens (monochrome `R=G=B`, 2D transforms, no static `will-change`)
- Track (`208×52px` / compact `156–186×46px`, `p-[4px]`, `rounded-full`): Light `#EAEAEA`; Dark flat `#0C0C0C` (no border/shadow).
- ± Buttons (`52×44px`, `17px` `stroke-1.65`, `150ms`, `tabIndex={-1}`, `hover:hover`): idle `55%` (hover `90%`, `black/[0.05]`/`white/[0.04]`); active `#141414`/`#FFF` (`scale-[0.88]`); limit `22%` `aria-disabled`; blocked recoil `320ms` `80%`+`scale-[0.86]`.
- Thumb (`min-w-[70px] h-[44px] px-4 rounded-full`, `touchAction:none`): Light `#FFF`+`ring-black/[0.06..0.08]`+shadow; Dark flat `#242424→#2A2A2A→#2E2E2E`.
- Digits (`#141414`/`#FAFAFA`, `14×30px` `21px tabular-nums`, width `220ms`): vertical mask `18–82%`, place-value keys, `24ms` stagger, `clamp(130,320,round(360-k*0.52))ms` `cubic-bezier(0.22,1,0.36,1)`, `±72%` Y+`scale(.92)`+`blur(2.5px)`.

2. Physics & Behavior (`k=300, res=1, rate=1`; demand rAF `dt<=32ms`)
- Hold ±: `setPointerCapture`, `320ms` then `max(58,170-c*14)/rate`ms; lean `shell=±2.2`, `thumb=±1.4`; stop at limit.
- Drag: grab `scale=0.96`; `rubber=sign(dx)*maxPull*|dx|/(|dx|+resDiv)` (`28`/`32*res`; wall `13`/`64*res`); chase `dt*28`, `shell=0.16*rubber`. Past `10px`, step `(320-min(1,(|dx|-10)/86)^1.3*255)/rate`ms; single wall recoil until reverse.
- Springs: thumb `k, ζ=0.58+((k-140)/320)*0.2`; shell `0.9k, ζ=0.78`; tick `360+0.6k, c=28` (`tickVel+=1.5..1.8`, `shellVel+=±30`). Shake `sin(48t)e^(-12t)*5*dir` (`0.34s`). Pull fades opposing ± (`1-0.45p`) & nudges active (`±1.8px`, `1-0.08p`).
- A11y: `spinbutton`, non-passive focused wheel (`|d|>=2`), Arrows/`Home`/`End`, dblclick `default↔min`; reduced motion skips springs/blur/shake.

3. Verify
- Flat dark/crisp light; smooth squeeze & single wall recoil at `0`/`12`; hold survives drift; wheel blocks scroll; 0% idle CPU.
