Build a Goo Morph Menu (`react` only; zero external CSS/icons): a circular `42px` button that pulls open with slow-then-fast jelly resistance, streams 4 menu droplets out through a viscous SVG alpha-threshold metaball bridge, flows its active selection droplet like liquid between items, and sucks everything back with an underdamped overshoot snap.

0. Setup
- Inspect stack (framework, Tailwind/CSS, reduced-motion); confirm custom `defaultOpen` (`false`), `defaultActiveId`/`activeId`, `onActiveChange`, and `onOpenChange`.

1. Visuals & Tokens (two-layer architecture: filtered SVG silhouettes + razor-sharp DOM icons)
- Layer 1 (SVG `viewBox="-134 -44 268 88"`, `25px` blur margin, `colorInterpolationFilters="sRGB"`):
  - Outer goo filter (`stdDeviation="6.2"`, alpha-only `feColorMatrix` `22 -9.5` preserves pure flat ink): Light `#171717`, Dark flat `#242424` (zero rings/shadows). Trigger ellipse (`r=21`), bridging neck ellipse, and 4 item circles (`r=21`, `38px` pitch -> `4px` overlap fuses cleanly into a seamless `156×42px` pill separated `19px` from the `-88px` trigger).
  - Inner selection goo filter (`stdDeviation="4.2"`, alpha matrix `18 -7.5`): Light `#FFFFFF`, Dark `#F0F0F0` droplet (`r=15.5`) built from lead, trailing, and dynamic midpoint bridge circles.
- Layer 2 (un-filtered foreground DOM buttons tracking live spring coordinates): crisp `15px` inline SVG tool icons (`Select`, `Draw`, `Frame`, `Comment`) + rotating `+ -> ×` trigger; active icon inverts cleanly to `#141414`.

2. Physics & Tactile Feel (single demand-driven rAF, `dt<=32ms`, 0% idle CPU)
- Viscous slow-then-fast expand: first `115ms` builds jelly tension (quadratic pull + trigger elongation) before breaking surface tension (`-115` velocity surge) and releasing item droplets sequentially (`46ms` stagger, `270/0.76`) across a stretching liquid neck.
- Liquid selection transfer: fast lead spring (`430/0.76` + directional velocity kick) paired with slower trailing spring (`195/0.74`) and thinning midpoint bridge stretches into a true liquid teardrop when jumping across options.
- Suction collapse + rebound snap: items pull inward in reverse order (`28ms` stagger, `420/0.74`) straight to origin, re-forming the liquid bridge and firing an underdamped rebound pop (`520/0.46`, `v=-6.4`) right as the final trailing droplet snaps home.
- A11y & Perf: `aria-expanded` trigger + `role="radiogroup"` / `role="radio"` with `ArrowLeft`/`ArrowRight`/`Escape`; `sr-only role="status"`; reduced motion snaps cleanly; 0% idle CPU when settled.

3. Verify
- Opens with tangible slow-then-fast jelly resistance and visible viscous streaming; switching items flows like liquid without jumping; closing sucks items back into a crisp overshoot rebound snap; icons remain razor-sharp in Light & Dark at 0% idle CPU.
