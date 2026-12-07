import type { Specimen } from "@/specimens/types";

export const meta: Specimen = {
  id: "LD-002",
  slug: "theme-eclipse-toggle",
  visualId: "theme-eclipse-toggle",
  titleZh: "日蚀亮暗切换动效",
  titleEn: "Theme Eclipse Toggle",
  subtitleZh: "动效 · 日蚀圆波亮暗切换",
  subtitleEn: "Animation · Circular eclipse theme switch",
  introZh: "单组纯黑白几何 SVG 日蚀变形，配合以按钮为圆心的圆形波纹裁剪扩散切换亮暗模式。",
  introEn: "Continuous geometric eclipse SVG morph paired with a radial circular reveal between dark and light.",
  deviceFrame: "stage",
  stageBackdrop: "#0E0E0E",
  categories: ["component", "animation"],
  aspectRatio: 1,
  hasVideo: true,
  posterProgress: 0.5,
  durationMs: 4400,
  views: 0,
  likes: 16,
  hasDocs: true,
  alignFirst: true,
  designNotesZh: [
    "日蚀变形：SVG 遮罩圆斜向滑入咬合月牙，8 条射线旋转绽放",
    "圆波扩散：以按钮圆心向外 clip-path 圆形裁剪铺开亮暗层",
    "纯平黑白：零彩色与立体阴影，严格中性灰与 1px 细描边",
  ],
  designNotesEn: [
    "Eclipse morph: SVG mask circle carves the crescent while 8 rays bloom out",
    "Radial reveal: Circular clip-path sweeps smoothly from the button center",
    "Flat monochrome: Pure neutral grays with crisp 1px hairlines and zero gradients",
  ],
};
