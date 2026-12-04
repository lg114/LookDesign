import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-002",
  slug: "optical-type-scale",
  visualId: "optical-type-scale",
  titleZh: "光学排版节奏与字距",
  titleEn: "Optical Type Scale & Rhythm",
  subtitleZh: "排版 · 反向字距补偿与 58ch 约束",
  subtitleEn: "Typography · Inverse tracking & 58ch",
  introZh:
    "以真实「版本更新日志」卡片演示光学排版法则，无需分割线即可建立清晰的主次秩序。",
  introEn:
    "Demonstrates optical typography hierarchy on a real release-note card with zero divider lines.",
  designNotesZh: [
    "反向字距补偿：字号越大的主标题自动收紧负字距，顶部小号眉题反而放宽正字距以防粘连。",
    "主次行高与行宽约束：标题行高紧锁 1.08，正文宽松保留 1.65 并严格封顶 58ch。",
    "可拖拽右边缘在手机窄宽至桌面宽屏间拉动，开启标尺即可直观看见 58ch 安全墙与实时排印读数。",
  ],
  designNotesEn: [
    "Inverse tracking compensation: display headlines tighten negatively while micro badges open wider to breathe.",
    "Asymmetric leading & measure: tight 1.08 headline leading vs 1.65 body leading clamped at max 58ch.",
    "Drag the right edge from 270px to 700px and toggle Guides to inspect the 58ch measure wall live.",
  ],
  categories: ["typography", "layout"],
  aspectRatio: 0.8,
  hasVideo: true,
  posterProgress: 0.45,
  durationMs: 5200,
  views: 0,
  likes: 14,
  hasDocs: true,
  alignFirst: true,
  controls: [
    { key: "scale", labelZh: "字阶比例", labelEn: "Scale", min: 1.12, max: 1.42, step: 0.02, defaultValue: 1.28, unit: "×" },
    { key: "tracking", labelZh: "字距补偿", labelEn: "Tracking", min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.0, unit: "×" },
    { key: "leading", labelZh: "行高节奏", labelEn: "Leading", min: 0.75, max: 1.35, step: 0.05, defaultValue: 1.0, unit: "×" },
  ],
};
