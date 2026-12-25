Build a Magnetic Dropzone (`react`, `lucide-react`; no external CSS): pointer proximity pulls the well inward, leans/opens an SVG folder, squashes on drop, and sweeps a clockwise Perimeter Orbit progress stroke.

0. Setup
- Inspect stack (framework, Tailwind, upload API, MIME/size rules, reduced-motion); summarize briefly.
- Ask: (a) real upload progress vs local simulation (Recommended); (b) single (Recommended) vs multi-file.

1. Visuals & Tokens
- Well (`248×126`, `rounded-[18px]`, flat): Light `#F4F4F4→#EBEBEB`, Dark `#1B1B1B→#232323`.
- Perimeter SVG (`0 0 248 126`, `non-scaling-stroke`): dashed `rect` (`rx=17`, `1.25px`, `5 5`, `#CFCFCF→#262626` / `#383838→#D4D4D4`, op `0.24` uploading/done); top-center clockwise orbit `path` (`pathLength=100`, `1.75px`, `#141414→#16A34A` / `#FAFAFA→#34D399` flash+fade).
- Folder (`54×46`): back `#CCCCCC`/`#313131`, paper `#FFFFFF`/`#DEDEDE` (`-5.2m`), flap `#B8B8B8→#A3A3A3` / `#444444→#545454` (`skewX(-8.5m) scale(1,1-0.24m)` at `y=43`).
- File card (`rounded-[13px]`): Light `#FAFAFA→#FFFFFF` (`ring-black/[0.06]`), Dark `#212121→#252525`; `30×30` icon (`#EFEFEF`/`#303030`, pulse uploading), `12px` name (`#141414`/`#F2F2F2`), `10.5px` tabular status, `14×14` check (`#16A34A`/`#22C55E`), `24×24` `X` remove.

2. Physics & Behavior
- Single `rAF` (`dt<=32ms`, 0% CPU settled, 2D only, `useLayoutEffect` init): `magnet` (`k=360 c=26`), `wellScale` `1→0.972` (`k=380 c=26`), `leanX/Y` ±5/±3.5 (`k=280 c=22`), `folderSX/SY` (`k=460 c=21`, `+3.2/-2.8`), chip (`k=340 c=26`), `checkScale` (`k=420 c=20`, `0.42`, `v=7.8`).
- Phases: `idle → absorbing (250/50ms) → uploading (1040/320ms) → done` (orbit fade `2.15/s`).
- OS drag/drop, hidden `<input type="file">`, optional demo chip (`showDemoChip`/`hideIdleChip`, pointer capture), Enter/Space, `sr-only role="status"`, `prefers-reduced-motion` snap.

3. Verify
- Proximity pulls well/folder; drop squashes, orbits 0→100%, flashes emerald, pops check, shows remove with zero shift in Light/Dark.
