export type Locale = "zh-CN" | "en-US";

export type FilterCategory = "all" | "skill" | "motion" | "visual";

export function formatCompactCount(value: number, locale: Locale): string {
  if (locale === "zh-CN") {
    if (value < 10000) {
      return String(value);
    }
    const wan = Math.round((value / 10000) * 10) / 10;
    const formatted = Number.isInteger(wan) ? String(wan) : wan.toFixed(1);
    return `${formatted}万`;
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export const MESSAGES = {
  "zh-CN": {
    collections: "收藏夹",
    filterAll: "全部",
    filterSkill: "Agent Skill",
    filterMotion: "交互动效",
    filterVisual: "整页视觉",
    demoVideo: "演示视频",
    multiScreens: "多屏截图",
    skillSource: "Skill 源码",
    specBreakdown: "规范拆解",
    designBreakdown: "设计拆解",
    copyCli: "复制指令",
    copiedCli: "已复制指令",
    copySkill: "复制 SKILL.md",
    copiedSkill: "已复制 SKILL.md",
    save: "收藏",
    saved: "已收藏",
    share: "分享",
    copiedLink: "已复制链接",
    close: "关闭",
    play: "播放",
    pause: "暂停",
    tokenPreview: "核心 Token 速览",
    skillPreviewTitle: "SKILL.md 规范约束",
    designNotesTitle: "交互与设计要点",
    emptyCategoryTitle: (label: string) => `「${label}」分类下暂无样本`,
    viewAllSpecimens: "查看全部样本",
    newFolder: "新建分组",
    folderNamePlaceholder: "输入分组名称，如：Q3 动效参考",
    create: "创建",
    cancel: "取消",
    allSaved: "全部收藏",
    openDetail: "打开详情",
    remove: "移出",
    emptyFolderHint: "当前分组暂无样本 — 浏览主页并点击卡片浮窗内的「收藏」加入",
    folderSkillCount: (count: number) => `本分组包含 ${count} 个 Agent Skill`,
    exportGroupSkills: "合并导出本组 Skill",
    exportedGroupSkills: "已复制合并 Skill",
    assignFolder: "加入分组",
    defaultFolder: "默认分组",
    viewsLabel: "浏览",
    likesLabel: "点赞",
    videoRetry: "视频加载失败，点击重试",
  },
  "en-US": {
    collections: "Collections",
    filterAll: "All",
    filterSkill: "Agent Skill",
    filterMotion: "Motion",
    filterVisual: "Full UI",
    demoVideo: "Demo Video",
    multiScreens: "Screens",
    skillSource: "SKILL.md",
    specBreakdown: "Design Spec",
    designBreakdown: "Design Notes",
    copyCli: "Copy CLI",
    copiedCli: "Copied CLI",
    copySkill: "Copy SKILL.md",
    copiedSkill: "Copied SKILL.md",
    save: "Save",
    saved: "Saved",
    share: "Share",
    copiedLink: "Link Copied",
    close: "Close",
    play: "Play",
    pause: "Pause",
    tokenPreview: "Core Tokens",
    skillPreviewTitle: "SKILL.md Constraints",
    designNotesTitle: "Interaction & Design Notes",
    emptyCategoryTitle: (label: string) => `No specimens in "${label}" yet`,
    viewAllSpecimens: "View all specimens",
    newFolder: "New Folder",
    folderNamePlaceholder: "Folder name, e.g. Q3 Motion Study",
    create: "Create",
    cancel: "Cancel",
    allSaved: "All Saved",
    openDetail: "Open",
    remove: "Remove",
    emptyFolderHint: "No specimens in this folder — open any card and click Save.",
    folderSkillCount: (count: number) =>
      `${count} Agent ${count === 1 ? "Skill" : "Skills"} in this folder`,
    exportGroupSkills: "Export Combined Skills",
    exportedGroupSkills: "Copied Combined Skills",
    assignFolder: "Folder",
    defaultFolder: "Default",
    viewsLabel: "Views",
    likesLabel: "Likes",
    videoRetry: "Playback failed, click to retry",
  },
} as const;
