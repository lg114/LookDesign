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
    "在全幅桌面多语言工作台中，让导航、主标题、按钮与词条在四种语言间平滑伸缩且基线零抖动。",
  introEn:
    "An edge-to-edge multilingual workspace where nav links, headlines, CTAs, and live copy tokens morph smoothly with zero baseline shift.",
  deviceFrame: "browser",
  stageBackdrop: "radial-gradient(ellipse at 50% 0%, #171A21 0%, #0C0C0E 72%)",
  designNotesZh: [
    "任意语种伸缩：离流预测量每种语言真实宽度并显式过渡 width，相邻控件自然让位。",
    "基线精确锁定：仅活跃语种保留 relative 占位，其余全部 absolute 叠放不推偏中心。",
    "微模糊错峰：180ms 淡换配合 2.5px 微模糊与 25ms 错峰，支持 ZH / EN / JA / FR 实时切换。",
  ],
  designNotesEn: [
    "Fluid width easing: Measures every locale string off-flow and animates explicit pixel width cleanly.",
    "Locked baseline: Only the active locale stays relative in flow while inactive strings sit absolute top-0 left-0.",
    "Micro-blur stagger: 180ms dissolve with 2.5px blur and 25ms sibling stagger across ZH / EN / JA / FR.",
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
