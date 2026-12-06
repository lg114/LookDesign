import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-003",
  slug: "bilingual-text-morph",
  visualId: "bilingual-text-morph",
  titleZh: "多语言平滑切换过渡",
  titleEn: "Multilingual Text Morph",
  subtitleZh: "动效 · 多语言桌面端产品工作台",
  subtitleEn: "Animation · Multilingual web workspace",
  introZh:
    "置于完整的全幅桌面浏览器操作页面中：顶栏导航、语言切换器、双行主标题、双操作按钮以及实时多语言词条工作台协同基线过渡，零冗余背景留白。",
  introEn:
    "Presented inside an edge-to-edge desktop browser workspace—navigation, display hero, CTAs, live locale metrics, and copy tokens morph smoothly without baseline shift.",
  deviceFrame: "browser",
  stageBackdrop: "radial-gradient(ellipse at 50% 0%, #171A21 0%, #0C0C0E 72%)",
  designNotesZh: [
    "支持任意 N 种语言：基于通用 `Record<Locale, string>` 映射测量各语言宽度并显式过渡 width，相邻控件顺滑让位。",
    "基线对齐不偏移：活跃语种保持 relative 占位、其余非活跃语种全部 absolute 叠放，避免长文本把短文本中心推偏。",
    "短促微模糊错峰：180ms 淡换配合 2.5px 微模糊与 ±2px 轻过渡，相邻标签依次错峰 25ms，可直接在页面切换四种语言体验。",
  ],
  designNotesEn: [
    "Arbitrary N-language support: accepts any locale dictionary map, measures all strings off-flow, and eases container width cleanly.",
    "Locked baseline without drift: only the active locale stays relative in flow while all inactive locales sit absolute top-0 left-0.",
    "Short micro-blur & stagger: 180ms dissolve + 2.5px blur rippled across siblings at 25ms, live-testable across ZH / EN / JA / FR.",
  ],
  categories: ["component", "animation"],
  aspectRatio: 1.6,
  hasVideo: true,
  posterProgress: 0.35,
  durationMs: 4800,
  views: 0,
  likes: 16,
  hasDocs: true,
  alignFirst: true,
};
