import type {
  AuroraPreset,
  BackgroundColorPreset,
  BackgroundStyleOption,
  BackgroundType,
  BookmarkGroup,
  BookmarkItem,
  NoteItem,
  SearchEngine,
  ThemeSettings,
  TodoItem,
  WeatherCity,
} from "@/types/startpage"

export const STORAGE_KEYS = {
  theme: "onll:theme:v1",
  engine: "onll:engine:v1",
  groups: "onll:groups:v1",
  bookmarks: "onll:bookmarks:v1",
  todos: "onll:todos:v1",
  notes: "onll:notes:v1",
  weatherCity: "onll:weather-city:v1",
  weatherCache: "onll:weather-cache:v1",
} as const

export const AURORA_PRESETS: AuroraPreset[] = [
  {
    id: "boreal",
    name: "深海极光",
    darkStops: ["#1D4ED8", "#0D9488", "#4338CA"],
    lightStops: ["#38BDF8", "#34D399", "#818CF8"],
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #2563EB, #0D9488, #4F46E5)",
  },
  {
    id: "nordic-dusk",
    name: "暗夜紫晶",
    darkStops: ["#5B21B6", "#9D174D", "#1E40AF"],
    lightStops: ["#C084FC", "#F472B6", "#60A5FA"],
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #7C3AED, #DB2777, #2563EB)",
  },
  {
    id: "emerald-mist",
    name: "幽林冷翠",
    darkStops: ["#047857", "#0E7490", "#1E3A8A"],
    lightStops: ["#34D399", "#22D3EE", "#60A5FA"],
    spotlight: "#2DD4BF",
    swatch: "linear-gradient(135deg, #059669, #0891B2, #1D4ED8)",
  },
  {
    id: "solar-amber",
    name: "暮光流金",
    darkStops: ["#B45309", "#9F1239", "#3730A3"],
    lightStops: ["#FBBF24", "#FB7185", "#A78BFA"],
    spotlight: "#F59E0B",
    swatch: "linear-gradient(135deg, #D97706, #E11D48, #4F46E5)",
  },
  {
    id: "glacier-silver",
    name: "冰川银霜",
    darkStops: ["#38BDF8", "#94A3B8", "#6366F1"],
    lightStops: ["#7DD3FC", "#CBD5E1", "#A5B4FC"],
    spotlight: "#93C5FD",
    swatch: "linear-gradient(135deg, #E2E8F0 0%, #7DD3FC 50%, #6366F1 100%)",
  },
  {
    id: "sakura-mist",
    name: "樱雾绯霞",
    darkStops: ["#DB2777", "#FB7185", "#9333EA"],
    lightStops: ["#F472B6", "#FDA4AF", "#C084FC"],
    spotlight: "#F472B6",
    swatch: "linear-gradient(135deg, #FDA4AF 0%, #EC4899 52%, #9333EA 100%)",
  },
  {
    id: "arctic-lime",
    name: "极地青柠",
    darkStops: ["#22C55E", "#14B8A6", "#84CC16"],
    lightStops: ["#4ADE80", "#2DD4BF", "#A3E635"],
    spotlight: "#4ADE80",
    swatch: "linear-gradient(135deg, #84CC16 0%, #22C55E 50%, #14B8A6 100%)",
  },
  {
    id: "midnight-cobalt",
    name: "午夜钴蓝",
    darkStops: ["#1D4ED8", "#3B82F6", "#312E81"],
    lightStops: ["#3B82F6", "#60A5FA", "#818CF8"],
    spotlight: "#60A5FA",
    swatch: "linear-gradient(135deg, #60A5FA 0%, #2563EB 52%, #312E81 100%)",
  },
  {
    id: "coral-horizon",
    name: "珊瑚暮海",
    darkStops: ["#F97316", "#F43F5E", "#6366F1"],
    lightStops: ["#FB923C", "#FB7185", "#818CF8"],
    spotlight: "#FB923C",
    swatch: "linear-gradient(135deg, #F97316 0%, #F43F5E 52%, #6366F1 100%)",
  },
]

export const BACKGROUND_STYLES: BackgroundStyleOption[] = [
  {
    id: "color-bends",
    name: "Color Bends",
    subtitle: "丝绸折射光带",
    description: "立体交织的流彩折光",
  },
  {
    id: "aurora",
    name: "Aurora",
    subtitle: "流动极光幕布",
    description: "柔和层次的极光光幕",
  },
  {
    id: "dot-grid",
    name: "Dot Grid",
    subtitle: "弹性光点矩阵",
    description: "细腻呼吸的微光点阵",
  },
  {
    id: "gradient-ascii",
    name: "Gradient ASCII",
    subtitle: "字符光场矩阵",
    description: "柔和渐变的极客字符光幕",
  },
]

export const COLOR_BENDS_PRESETS: BackgroundColorPreset[] = [
  {
    id: "prism-bloom",
    name: "霓虹棱镜",
    darkStops: ["#FF5C7A", "#8A5CFF", "#00FFD1", "#38BDF8"],
    lightStops: ["#FB7185", "#A78BFA", "#2DD4BF", "#38BDF8"],
    spotlight: "#A855F7",
    swatch: "linear-gradient(135deg, #FF5C7A 0%, #8A5CFF 48%, #00FFD1 100%)",
  },
  {
    id: "ocean-silk",
    name: "蔚蓝丝绸",
    darkStops: ["#0EA5E9", "#2563EB", "#2DD4BF", "#6366F1"],
    lightStops: ["#38BDF8", "#60A5FA", "#34D399", "#818CF8"],
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #0EA5E9 0%, #6366F1 52%, #2DD4BF 100%)",
  },
  {
    id: "sunset-velvet",
    name: "落日丝绒",
    darkStops: ["#FB7185", "#F59E0B", "#EC4899", "#7C3AED"],
    lightStops: ["#FDA4AF", "#FBBF24", "#F472B6", "#A78BFA"],
    spotlight: "#FB7185",
    swatch: "linear-gradient(135deg, #F59E0B 0%, #FB7185 50%, #7C3AED 100%)",
  },
  {
    id: "jade-aurora",
    name: "翡翠折光",
    darkStops: ["#10B981", "#06B6D4", "#84CC16", "#3B82F6"],
    lightStops: ["#34D399", "#22D3EE", "#A3E635", "#60A5FA"],
    spotlight: "#34D399",
    swatch: "linear-gradient(135deg, #84CC16 0%, #10B981 50%, #06B6D4 100%)",
  },
  {
    id: "champagne-pearl",
    name: "冰晶香槟",
    darkStops: ["#E2E8F0", "#F5D0A9", "#94A3B8", "#C7D2FE"],
    lightStops: ["#CBD5E1", "#FDE68A", "#93C5FD", "#E2E8F0"],
    spotlight: "#E2C290",
    swatch: "linear-gradient(135deg, #F8FAFC 0%, #F5D0A9 50%, #94A3B8 100%)",
  },
  {
    id: "crimson-obsidian",
    name: "绯夜赤焰",
    darkStops: ["#E11D48", "#EA580C", "#9F1239", "#FACC15"],
    lightStops: ["#FB7185", "#FB923C", "#F43F5E", "#FDE047"],
    spotlight: "#F43F5E",
    swatch: "linear-gradient(135deg, #9F1239 0%, #EA580C 55%, #FACC15 100%)",
  },
  {
    id: "lavender-dream",
    name: "薰衣紫雾",
    darkStops: ["#A855F7", "#818CF8", "#E879F9", "#6366F1"],
    lightStops: ["#C084FC", "#A5B4FC", "#F0ABFC", "#818CF8"],
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #E879F9 0%, #A855F7 50%, #6366F1 100%)",
  },
  {
    id: "cyber-volt",
    name: "赛博电光",
    darkStops: ["#FACC15", "#22D3EE", "#2DD4BF", "#2563EB"],
    lightStops: ["#FDE047", "#38BDF8", "#5EEAD4", "#60A5FA"],
    spotlight: "#22D3EE",
    swatch: "linear-gradient(135deg, #FACC15 0%, #22D3EE 52%, #2563EB 100%)",
  },
  {
    id: "rose-quartz",
    name: "玫瑰晶砂",
    darkStops: ["#F472B6", "#FB7185", "#FDBA74", "#C084FC"],
    lightStops: ["#F9A8D4", "#FDA4AF", "#FED7AA", "#D8B4FE"],
    spotlight: "#F472B6",
    swatch: "linear-gradient(135deg, #FDBA74 0%, #F472B6 52%, #C084FC 100%)",
  },
]

export const DOT_GRID_PRESETS: BackgroundColorPreset[] = [
  {
    id: "dot-cyber-cyan",
    name: "星际青蓝",
    darkStops: ["#1E293B", "#38BDF8", "#818CF8"],
    lightStops: ["#CBD5E1", "#0284C7", "#6366F1"],
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #38BDF8 0%, #6366F1 100%)",
  },
  {
    id: "dot-violet-pulse",
    name: "紫晶脉冲",
    darkStops: ["#27213B", "#C084FC", "#F472B6"],
    lightStops: ["#DDD6FE", "#9333EA", "#EC4899"],
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #C084FC 0%, #EC4899 100%)",
  },
  {
    id: "dot-emerald-matrix",
    name: "翡翠矩阵",
    darkStops: ["#1A2E2B", "#34D399", "#22D3EE"],
    lightStops: ["#BBF7D0", "#059669", "#0891B2"],
    spotlight: "#34D399",
    swatch: "linear-gradient(135deg, #34D399 0%, #06B6D4 100%)",
  },
  {
    id: "dot-amber-spark",
    name: "琥珀星火",
    darkStops: ["#2D241E", "#FBBF24", "#FB7185"],
    lightStops: ["#FDE68A", "#D97706", "#E11D48"],
    spotlight: "#F59E0B",
    swatch: "linear-gradient(135deg, #FBBF24 0%, #FB7185 100%)",
  },
  {
    id: "dot-frost-silver",
    name: "极简银灰",
    darkStops: ["#272C3A", "#E2E8F0", "#94A3B8"],
    lightStops: ["#CBD5E1", "#475569", "#64748B"],
    spotlight: "#94A3B8",
    swatch: "linear-gradient(135deg, #F8FAFC 0%, #64748B 100%)",
  },
  {
    id: "dot-crimson-radar",
    name: "绯红雷达",
    darkStops: ["#311C24", "#FB7185", "#F97316"],
    lightStops: ["#FECDD3", "#E11D48", "#EA580C"],
    spotlight: "#FB7185",
    swatch: "linear-gradient(135deg, #FB7185 0%, #F97316 100%)",
  },
  {
    id: "dot-indigo-depth",
    name: "深邃靛蓝",
    darkStops: ["#1E2542", "#60A5FA", "#818CF8"],
    lightStops: ["#C7D2FE", "#2563EB", "#4F46E5"],
    spotlight: "#60A5FA",
    swatch: "linear-gradient(135deg, #60A5FA 0%, #4F46E5 100%)",
  },
  {
    id: "dot-lime-volt",
    name: "荧光青柠",
    darkStops: ["#202E24", "#A3E635", "#2DD4BF"],
    lightStops: ["#D9F99D", "#65A30D", "#0D9488"],
    spotlight: "#84CC16",
    swatch: "linear-gradient(135deg, #A3E635 0%, #14B8A6 100%)",
  },
  {
    id: "dot-rose-gold",
    name: "玫瑰鎏金",
    darkStops: ["#2E222A", "#F472B6", "#FDBA74"],
    lightStops: ["#FBCFE8", "#DB2777", "#EA580C"],
    spotlight: "#F472B6",
    swatch: "linear-gradient(135deg, #FDBA74 0%, #F472B6 100%)",
  },
]

export const GRADIENT_ASCII_PRESETS: BackgroundColorPreset[] = [
  {
    id: "ascii-cobalt-glow",
    name: "量子钴蓝",
    darkStops: ["#1E3FD8", "#38BDF8", "#A5D8FF", "#818CF8"],
    lightStops: ["#2563EB", "#0284C7", "#60A5FA", "#6366F1"],
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #1E3FD8 0%, #38BDF8 55%, #A5D8FF 100%)",
  },
  {
    id: "ascii-terminal-jade",
    name: "终端翠绿",
    darkStops: ["#065F46", "#10B981", "#6EE7B7", "#22D3EE"],
    lightStops: ["#047857", "#059669", "#14B8A6", "#0284C7"],
    spotlight: "#34D399",
    swatch: "linear-gradient(135deg, #059669 0%, #34D399 52%, #22D3EE 100%)",
  },
  {
    id: "ascii-cyber-orchid",
    name: "赛博紫电",
    darkStops: ["#5B21B6", "#A855F7", "#F0ABFC", "#38BDF8"],
    lightStops: ["#6D28D9", "#9333EA", "#EC4899", "#3B82F6"],
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #7C3AED 0%, #E879F9 54%, #38BDF8 100%)",
  },
  {
    id: "ascii-solar-ember",
    name: "琥珀余晖",
    darkStops: ["#9A3412", "#F97316", "#FDE047", "#FB7185"],
    lightStops: ["#C2410C", "#EA580C", "#F59E0B", "#E11D48"],
    spotlight: "#F59E0B",
    swatch: "linear-gradient(135deg, #EA580C 0%, #FACC15 55%, #FB7185 100%)",
  },
  {
    id: "ascii-glacier-mono",
    name: "冰川银白",
    darkStops: ["#334155", "#94A3B8", "#E2E8F0", "#7DD3FC"],
    lightStops: ["#475569", "#64748B", "#94A3B8", "#0284C7"],
    spotlight: "#93C5FD",
    swatch: "linear-gradient(135deg, #E2E8F0 0%, #94A3B8 55%, #38BDF8 100%)",
  },
  {
    id: "ascii-crimson-neon",
    name: "绯樱字符",
    darkStops: ["#9F1239", "#F43F5E", "#FDA4AF", "#C084FC"],
    lightStops: ["#BE123C", "#E11D48", "#FB7185", "#9333EA"],
    spotlight: "#FB7185",
    swatch: "linear-gradient(135deg, #E11D48 0%, #FDA4AF 55%, #C084FC 100%)",
  },
  {
    id: "ascii-sunset-wave",
    name: "日落霓虹",
    darkStops: ["#7E22CE", "#EC4899", "#FB923C", "#FDE047"],
    lightStops: ["#7E22CE", "#DB2777", "#F97316", "#EAB308"],
    spotlight: "#F472B6",
    swatch: "linear-gradient(135deg, #9333EA 0%, #EC4899 48%, #FDBA74 100%)",
  },
  {
    id: "ascii-arctic-lime",
    name: "极地青柠",
    darkStops: ["#15803D", "#4ADE80", "#BEF264", "#2DD4BF"],
    lightStops: ["#15803D", "#16A34A", "#65A30D", "#0D9488"],
    spotlight: "#4ADE80",
    swatch: "linear-gradient(135deg, #84CC16 0%, #22C55E 52%, #2DD4BF 100%)",
  },
  {
    id: "ascii-champagne-mist",
    name: "香槟流砂",
    darkStops: ["#78716C", "#E2C290", "#FEF3C7", "#C7D2FE"],
    lightStops: ["#57534E", "#B45309", "#D97706", "#6366F1"],
    spotlight: "#E2C290",
    swatch: "linear-gradient(135deg, #FEF3C7 0%, #E2C290 52%, #94A3B8 100%)",
  },
]

export const BACKGROUND_PRESETS_MAP: Record<
  BackgroundType,
  BackgroundColorPreset[]
> = {
  "color-bends": COLOR_BENDS_PRESETS,
  aurora: AURORA_PRESETS,
  "dot-grid": DOT_GRID_PRESETS,
  "gradient-ascii": GRADIENT_ASCII_PRESETS,
}

export function getActiveBackgroundType(theme: ThemeSettings): BackgroundType {
  if (
    theme.backgroundType === "aurora" ||
    theme.backgroundType === "color-bends" ||
    theme.backgroundType === "dot-grid" ||
    theme.backgroundType === "gradient-ascii"
  ) {
    return theme.backgroundType
  }
  return "color-bends"
}

export function getBackgroundPresetForType(
  theme: ThemeSettings,
  type: BackgroundType
): BackgroundColorPreset {
  const list = BACKGROUND_PRESETS_MAP[type]
  const id =
    type === "color-bends"
      ? theme.colorBendsPresetId
      : type === "aurora"
        ? theme.auroraPresetId
        : type === "dot-grid"
          ? theme.dotGridPresetId
          : theme.gradientAsciiPresetId
  return list.find((p) => p.id === id) ?? list[0]
}

export function getActiveBackgroundPreset(
  theme: ThemeSettings
): BackgroundColorPreset {
  return getBackgroundPresetForType(theme, getActiveBackgroundType(theme))
}

export function patchBackgroundPreset(
  prev: ThemeSettings,
  type: BackgroundType,
  presetId: string
): ThemeSettings {
  if (type === "color-bends") return { ...prev, colorBendsPresetId: presetId }
  if (type === "aurora") return { ...prev, auroraPresetId: presetId }
  if (type === "dot-grid") return { ...prev, dotGridPresetId: presetId }
  return { ...prev, gradientAsciiPresetId: presetId }
}

export const DEFAULT_THEME: ThemeSettings = {
  mode: "dark",
  modePreference: "dark",
  schedule: {
    lightStart: "07:00",
    darkStart: "19:00",
  },
  backgroundType: "color-bends",
  auroraPresetId: "boreal",
  colorBendsPresetId: "prism-bloom",
  dotGridPresetId: "dot-cyber-cyan",
  gradientAsciiPresetId: "ascii-cobalt-glow",
  auroraIntensity: "soft",
  pointerStrength: 55,
  showSeconds: false,
  auroraPaused: false,
}

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: "google",
    name: "Google",
    urlTemplate: "https://www.google.com/search?q={q}",
    placeholder: "搜索网页或直接输入网址…",
    accent: "#4285F4",
    badge: "G",
  },
  {
    id: "bing",
    name: "Bing",
    urlTemplate: "https://www.bing.com/search?q={q}",
    placeholder: "使用必应搜索，或直接输入网址…",
    accent: "#008373",
    badge: "B",
  },
  {
    id: "baidu",
    name: "百度",
    urlTemplate: "https://www.baidu.com/s?wd={q}",
    placeholder: "百度一下，或直接输入网址…",
    accent: "#2932E1",
    badge: "度",
  },
  {
    id: "github",
    name: "GitHub",
    urlTemplate: "https://github.com/search?q={q}",
    placeholder: "搜索 GitHub 仓库、代码或议题…",
    accent: "#A855F7",
    badge: "GH",
  },
  {
    id: "bilibili",
    name: "Bilibili",
    urlTemplate: "https://search.bilibili.com/all?keyword={q}",
    placeholder: "搜索哔哩哔哩视频、UP 主或专栏…",
    accent: "#FB7299",
    badge: "B站",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    urlTemplate: "https://www.perplexity.ai/search?q={q}",
    placeholder: "向 Perplexity 发起 AI 联网检索…",
    accent: "#22D3EE",
    badge: "AI",
  },
]

export const DEFAULT_GROUPS: BookmarkGroup[] = [
  { id: "grp-daily", name: "常用", icon: "compass" },
  { id: "grp-ai", name: "AI 与效率", icon: "sparkles" },
  { id: "grp-dev", name: "开发工具", icon: "code" },
  { id: "grp-design", name: "设计灵感", icon: "palette" },
]

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    id: "bm-github",
    groupId: "grp-daily",
    title: "GitHub",
    url: "https://github.com",
    description: "代码托管与开源协作",
  },
  {
    id: "bm-vercel",
    groupId: "grp-daily",
    title: "Vercel",
    url: "https://vercel.com",
    description: "前端部署与边缘托管",
  },
  {
    id: "bm-bilibili",
    groupId: "grp-daily",
    title: "哔哩哔哩",
    url: "https://www.bilibili.com",
    description: "视频与学习社区",
  },
  {
    id: "bm-youtube",
    groupId: "grp-daily",
    title: "YouTube",
    url: "https://www.youtube.com",
    description: "全球视频平台",
  },
  {
    id: "bm-chatgpt",
    groupId: "grp-ai",
    title: "ChatGPT",
    url: "https://chatgpt.com",
    description: "AI 对话与写作助手",
  },
  {
    id: "bm-claude",
    groupId: "grp-ai",
    title: "Claude",
    url: "https://claude.ai",
    description: "长文本与编程助手",
  },
  {
    id: "bm-perplexity",
    groupId: "grp-ai",
    title: "Perplexity",
    url: "https://www.perplexity.ai",
    description: "AI 联网问答搜索",
  },
  {
    id: "bm-notion",
    groupId: "grp-ai",
    title: "Notion",
    url: "https://www.notion.so",
    description: "知识库与文档协作",
  },
  {
    id: "bm-reactbits",
    groupId: "grp-dev",
    title: "React Bits",
    url: "https://reactbits.dev",
    description: "React 动效组件库",
  },
  {
    id: "bm-shadcn",
    groupId: "grp-dev",
    title: "shadcn/ui",
    url: "https://ui.shadcn.com",
    description: "现代 React 组件体系",
  },
  {
    id: "bm-tailwind",
    groupId: "grp-dev",
    title: "Tailwind CSS",
    url: "https://tailwindcss.com",
    description: "原子化 CSS 文档",
  },
  {
    id: "bm-mdn",
    groupId: "grp-dev",
    title: "MDN Web Docs",
    url: "https://developer.mozilla.org",
    description: "Web 标准技术文档",
  },
  {
    id: "bm-figma",
    groupId: "grp-design",
    title: "Figma",
    url: "https://www.figma.com",
    description: "在线界面设计协作",
  },
  {
    id: "bm-lucide",
    groupId: "grp-design",
    title: "Lucide Icons",
    url: "https://lucide.dev",
    description: "极简矢量图标库",
  },
  {
    id: "bm-excalidraw",
    groupId: "grp-design",
    title: "Excalidraw",
    url: "https://excalidraw.com",
    description: "手绘风格白板草图",
  },
  {
    id: "bm-unsplash",
    groupId: "grp-design",
    title: "Unsplash",
    url: "https://unsplash.com",
    description: "高质摄影图库",
  },
]

export const DEFAULT_TODOS: TodoItem[] = [
  {
    id: "todo-1",
    text: "整理常用书签分组，按自己的习惯增删卡片",
    done: false,
    createdAt: Date.now() - 3600_000,
  },
  {
    id: "todo-2",
    text: "按 Ctrl + K 体验全局命令面板",
    done: false,
    createdAt: Date.now() - 1800_000,
  },
]

export const DEFAULT_NOTES: NoteItem[] = [
  {
    id: "note-welcome",
    title: "快捷提示",
    content:
      "<ul><li><p>搜索框聚焦时按 <code>Tab</code> 可快速切换搜索引擎，直接输入网址可回车访问。</p></li><li><p>按 <code>Ctrl + K</code>（macOS 为 <code>⌘ + K</code>）随时唤起全局命令面板。</p></li><li><p>便签支持 <code>-</code> 列表、<code>[]</code> 任务清单、<code>##</code> 标题与代码块（输入后按空格触发），自动保存并可在右上角一键备份。</p></li></ul>",
    updatedAt: Date.now(),
  },
]

export const DEFAULT_WEATHER_CITY: WeatherCity = {
  name: "上海",
  admin1: "上海市",
  country: "中国",
  latitude: 31.2304,
  longitude: 121.4737,
}
