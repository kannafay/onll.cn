import { DEFAULT_CUSTOM_BACKGROUND } from "@/lib/customBackground"
import { shortcutModifier } from "@/lib/pageShortcuts"
import { GALLERY_BACKGROUND_IDS } from "@/types/startpage"
import type {
  BackgroundColorPreset,
  BackgroundStyleOption,
  BackgroundType,
  GalleryBackgroundType,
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
  presetVersion: "onll:preset-version",
  todos: "onll:todos:v1",
  notes: "onll:notes:v1",
  weatherCity: "onll:weather-city:v1",
  weatherCache: "onll:weather-cache:v1",
} as const

export const PRESET_CATALOG_VERSION = "2"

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
  {
    id: "grainient",
    name: "Grainient",
    subtitle: "砂砾渐变",
    description: "带细颗粒的色带随光标搅动",
  },
  {
    id: "gradient-waves",
    name: "Gradient Waves",
    subtitle: "绸缎波浪",
    description: "渐变波面向远处延伸，点击泛起亮光",
  },
  {
    id: "particles",
    name: "Particles",
    subtitle: "浮游星群",
    description: "缓缓漂移的立体粒子随指针移动",
  },
  {
    id: "shape-grid",
    name: "Shape Grid",
    subtitle: "几何光格",
    description: "移动的几何网格沿光标路径亮起",
  },
  {
    id: "side-rays",
    name: "Side Rays",
    subtitle: "斜照光束",
    description: "光束从画面侧面散开，朝指针轻轻偏转",
  },
  {
    id: "grid-scan",
    name: "Grid Scan",
    subtitle: "空间扫描",
    description: "扫描光线穿过具有纵深的网格空间",
  },
  {
    id: "iridescence",
    name: "Iridescence",
    subtitle: "流动虹彩",
    description: "光标搅动液态表面，改变虹彩褶皱",
  },
  {
    id: "ghost-fibers",
    name: "Ghost Fibers",
    subtitle: "幽光纤维",
    description: "细密的发光纤维扭转成层叠的丝带",
  },
  {
    id: "particle-rays",
    name: "Particle Rays",
    subtitle: "粒子光束",
    description: "悬停令微尘闪烁，点击在光束间荡开涟漪",
  },
  {
    id: "custom-image",
    name: "自定义图片",
    subtitle: "本地壁纸调节",
    description: "上传本地图片并微调构图与遮罩",
  },
]

export const BACKGROUND_COLOR_PRESETS: BackgroundColorPreset[] = [
  {
    id: "prism-bloom",
    name: "霓虹棱镜",
    darkStops: ["#FF5C7A", "#8A5CFF", "#00FFD1", "#38BDF8"],
    lightStops: ["#FB7185", "#A78BFA", "#2DD4BF", "#38BDF8"],
    dotDarkBase: "#241E3A",
    dotLightBase: "#DDD6FE",
    spotlight: "#A855F7",
    swatch: "linear-gradient(135deg, #FF5C7A 0%, #8A5CFF 48%, #00FFD1 100%)",
  },
  {
    id: "ocean-silk",
    name: "蔚蓝丝绸",
    darkStops: ["#0EA5E9", "#2563EB", "#2DD4BF", "#6366F1"],
    lightStops: ["#38BDF8", "#60A5FA", "#34D399", "#818CF8"],
    dotDarkBase: "#1B283C",
    dotLightBase: "#CBD5E1",
    spotlight: "#38BDF8",
    swatch: "linear-gradient(135deg, #0EA5E9 0%, #6366F1 52%, #2DD4BF 100%)",
  },
  {
    id: "sunset-velvet",
    name: "落日丝绒",
    darkStops: ["#FB7185", "#F59E0B", "#EC4899", "#7C3AED"],
    lightStops: ["#FDA4AF", "#FBBF24", "#F472B6", "#A78BFA"],
    dotDarkBase: "#301E28",
    dotLightBase: "#FECDD3",
    spotlight: "#FB7185",
    swatch: "linear-gradient(135deg, #F59E0B 0%, #FB7185 50%, #7C3AED 100%)",
  },
  {
    id: "jade-aurora",
    name: "翡翠折光",
    darkStops: ["#10B981", "#06B6D4", "#84CC16", "#3B82F6"],
    lightStops: ["#34D399", "#22D3EE", "#A3E635", "#60A5FA"],
    dotDarkBase: "#182D2A",
    dotLightBase: "#BBF7D0",
    spotlight: "#34D399",
    swatch: "linear-gradient(135deg, #84CC16 0%, #10B981 50%, #06B6D4 100%)",
  },
  {
    id: "champagne-pearl",
    name: "冰晶香槟",
    darkStops: ["#E2E8F0", "#F5D0A9", "#94A3B8", "#C7D2FE"],
    lightStops: ["#CBD5E1", "#FDE68A", "#93C5FD", "#E2E8F0"],
    dotDarkBase: "#2B2929",
    dotLightBase: "#CBD5E1",
    spotlight: "#E2C290",
    swatch: "linear-gradient(135deg, #F8FAFC 0%, #F5D0A9 50%, #94A3B8 100%)",
  },
  {
    id: "crimson-obsidian",
    name: "绯夜赤焰",
    darkStops: ["#E11D48", "#EA580C", "#9F1239", "#FACC15"],
    lightStops: ["#FB7185", "#FB923C", "#F43F5E", "#FDE047"],
    dotDarkBase: "#311B22",
    dotLightBase: "#FECDD3",
    spotlight: "#F43F5E",
    swatch: "linear-gradient(135deg, #9F1239 0%, #EA580C 55%, #FACC15 100%)",
  },
  {
    id: "lavender-dream",
    name: "薰衣紫雾",
    darkStops: ["#A855F7", "#818CF8", "#E879F9", "#6366F1"],
    lightStops: ["#C084FC", "#A5B4FC", "#F0ABFC", "#818CF8"],
    dotDarkBase: "#26203B",
    dotLightBase: "#DDD6FE",
    spotlight: "#C084FC",
    swatch: "linear-gradient(135deg, #E879F9 0%, #A855F7 50%, #6366F1 100%)",
  },
  {
    id: "cyber-volt",
    name: "赛博电光",
    darkStops: ["#FACC15", "#22D3EE", "#2DD4BF", "#2563EB"],
    lightStops: ["#FDE047", "#38BDF8", "#5EEAD4", "#60A5FA"],
    dotDarkBase: "#1A2C34",
    dotLightBase: "#BAE6FD",
    spotlight: "#22D3EE",
    swatch: "linear-gradient(135deg, #FACC15 0%, #22D3EE 52%, #2563EB 100%)",
  },
  {
    id: "rose-quartz",
    name: "玫瑰晶砂",
    darkStops: ["#F472B6", "#FB7185", "#FDBA74", "#C084FC"],
    lightStops: ["#F9A8D4", "#FDA4AF", "#FED7AA", "#D8B4FE"],
    dotDarkBase: "#30212B",
    dotLightBase: "#FBCFE8",
    spotlight: "#F472B6",
    swatch: "linear-gradient(135deg, #FDBA74 0%, #F472B6 52%, #C084FC 100%)",
  },
]

const LEGACY_PRESET_ALIASES: Record<string, string> = {
  boreal: "ocean-silk",
  "nordic-dusk": "lavender-dream",
  "emerald-mist": "jade-aurora",
  "solar-amber": "sunset-velvet",
  "glacier-silver": "champagne-pearl",
  "sakura-mist": "rose-quartz",
  "arctic-lime": "jade-aurora",
  "midnight-cobalt": "ocean-silk",
  "coral-horizon": "crimson-obsidian",
  "dot-cyber-cyan": "ocean-silk",
  "dot-violet-pulse": "lavender-dream",
  "dot-emerald-matrix": "jade-aurora",
  "dot-amber-spark": "sunset-velvet",
  "dot-frost-silver": "champagne-pearl",
  "dot-crimson-radar": "crimson-obsidian",
  "dot-indigo-depth": "ocean-silk",
  "dot-lime-volt": "cyber-volt",
  "dot-rose-gold": "rose-quartz",
  "ascii-cobalt-glow": "ocean-silk",
  "ascii-terminal-jade": "jade-aurora",
  "ascii-cyber-orchid": "lavender-dream",
  "ascii-solar-ember": "sunset-velvet",
  "ascii-glacier-mono": "champagne-pearl",
  "ascii-crimson-neon": "crimson-obsidian",
  "ascii-sunset-wave": "sunset-velvet",
  "ascii-arctic-lime": "jade-aurora",
  "ascii-champagne-mist": "champagne-pearl",
}

export function getActiveBackgroundType(theme: ThemeSettings): BackgroundType {
  return (
    BACKGROUND_STYLES.find((style) => style.id === theme.backgroundType)?.id ??
    "color-bends"
  )
}

export function isGalleryBackground(
  type: BackgroundType
): type is GalleryBackgroundType {
  return GALLERY_BACKGROUND_IDS.some((id) => id === type)
}

export function getActiveBackgroundPreset(
  theme: ThemeSettings
): BackgroundColorPreset {
  const rawId =
    theme.colorPresetId ?? theme.colorBendsPresetId ?? theme.auroraPresetId
  const normalizedId = rawId ? (LEGACY_PRESET_ALIASES[rawId] ?? rawId) : ""
  return (
    BACKGROUND_COLOR_PRESETS.find((p) => p.id === normalizedId) ??
    BACKGROUND_COLOR_PRESETS[0]
  )
}

export function patchBackgroundPreset(
  prev: ThemeSettings,
  presetId: string
): ThemeSettings {
  return {
    ...prev,
    colorPresetId: presetId,
    colorBendsPresetId: presetId,
    auroraPresetId: presetId,
  }
}

export const DEFAULT_THEME = {
  mode: "dark",
  modePreference: "dark",
  schedule: {
    lightStart: "07:00",
    darkStart: "19:00",
  },
  backgroundType: "color-bends",
  colorPresetId: "prism-bloom",
  auroraPresetId: "prism-bloom",
  colorBendsPresetId: "prism-bloom",
  auroraIntensity: "vivid",
  pointerStrength: 100,
  customBackground: DEFAULT_CUSTOM_BACKGROUND,
  showSeconds: false,
  auroraPaused: false,
} satisfies ThemeSettings

export const SEARCH_ENGINES: SearchEngine[] = [
  {
    id: "google",
    name: "Google",
    homepageUrl: "https://www.google.com/",
    urlTemplate: "https://www.google.com/search?q={q}",
    placeholder: "搜索网页或直接输入网址…",
    accent: "#4285F4",
    badge: "G",
  },
  {
    id: "bing",
    name: "Bing",
    homepageUrl: "https://www.bing.com/",
    urlTemplate: "https://www.bing.com/search?q={q}",
    placeholder: "使用必应搜索，或直接输入网址…",
    accent: "#008373",
    badge: "B",
  },
  {
    id: "baidu",
    name: "百度",
    homepageUrl: "https://www.baidu.com/",
    urlTemplate: "https://www.baidu.com/s?wd={q}",
    placeholder: "百度一下，或直接输入网址…",
    accent: "#2932E1",
    badge: "度",
  },
  {
    id: "github",
    name: "GitHub",
    homepageUrl: "https://github.com/",
    urlTemplate: "https://github.com/search?q={q}",
    placeholder: "搜索 GitHub 仓库、代码或议题…",
    accent: "#A855F7",
    badge: "GH",
  },
  {
    id: "bilibili",
    name: "Bilibili",
    homepageUrl: "https://www.bilibili.com/",
    urlTemplate: "https://search.bilibili.com/all?keyword={q}",
    placeholder: "搜索哔哩哔哩视频、UP 主或专栏…",
    accent: "#FB7299",
    badge: "B站",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    homepageUrl: "https://www.perplexity.ai/",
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
  { id: "grp-read", name: "资讯社区", icon: "globe" },
  { id: "grp-media", name: "影音云端", icon: "play" },
]

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  // 常用 (8)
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
    id: "bm-x",
    groupId: "grp-daily",
    title: "X",
    url: "https://x.com",
    description: "全球科技动态与社交广场",
  },
  {
    id: "bm-xiaohongshu",
    groupId: "grp-daily",
    title: "小红书",
    url: "https://www.xiaohongshu.com",
    description: "生活方式与灵感社区",
  },
  {
    id: "bm-zhihu",
    groupId: "grp-daily",
    title: "知乎",
    url: "https://www.zhihu.com",
    description: "中文深度问答与专栏",
  },
  {
    id: "bm-douban",
    groupId: "grp-daily",
    title: "豆瓣",
    url: "https://www.douban.com",
    description: "书影音评分与兴趣社区",
  },

  // AI 与效率 (8)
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
    id: "bm-gemini",
    groupId: "grp-ai",
    title: "Gemini",
    url: "https://gemini.google.com",
    description: "Google 多模态 AI 助手",
  },
  {
    id: "bm-deepseek",
    groupId: "grp-ai",
    title: "DeepSeek",
    url: "https://chat.deepseek.com",
    description: "深度思考与代码大模型",
  },
  {
    id: "bm-perplexity",
    groupId: "grp-ai",
    title: "Perplexity",
    url: "https://www.perplexity.ai",
    description: "AI 联网问答搜索",
  },
  {
    id: "bm-kimi",
    groupId: "grp-ai",
    title: "Kimi",
    url: "https://kimi.moonshot.cn",
    description: "长上下文中文 AI 助手",
  },
  {
    id: "bm-notion",
    groupId: "grp-ai",
    title: "Notion",
    url: "https://www.notion.so",
    description: "知识库与文档协作",
  },
  {
    id: "bm-linear",
    groupId: "grp-ai",
    title: "Linear",
    url: "https://linear.app",
    description: "极速研发项目管理",
  },

  // 开发工具 (8)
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
    id: "bm-nextjs",
    groupId: "grp-dev",
    title: "Next.js",
    url: "https://nextjs.org",
    description: "React 全栈应用框架",
  },
  {
    id: "bm-vite",
    groupId: "grp-dev",
    title: "Vite",
    url: "https://vite.dev",
    description: "下一代前端构建工具",
  },
  {
    id: "bm-cloudflare",
    groupId: "grp-dev",
    title: "Cloudflare",
    url: "https://dash.cloudflare.com",
    description: "全球边缘网络与 Workers",
  },
  {
    id: "bm-npm",
    groupId: "grp-dev",
    title: "npm",
    url: "https://www.npmjs.com",
    description: "JavaScript 包管理仓库",
  },

  // 设计灵感 (8)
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
  {
    id: "bm-dribbble",
    groupId: "grp-design",
    title: "Dribbble",
    url: "https://dribbble.com",
    description: "全球 UI 与视觉设计灵感",
  },
  {
    id: "bm-behance",
    groupId: "grp-design",
    title: "Behance",
    url: "https://www.behance.net",
    description: "Adobe 创意作品集平台",
  },
  {
    id: "bm-framer",
    groupId: "grp-design",
    title: "Framer",
    url: "https://www.framer.com",
    description: "交互原型与建站工具",
  },
  {
    id: "bm-iconfont",
    groupId: "grp-design",
    title: "Iconfont",
    url: "https://www.iconfont.cn",
    description: "阿里矢量图标管理平台",
  },

  // 资讯社区 (4)
  {
    id: "bm-v2ex",
    groupId: "grp-read",
    title: "V2EX",
    url: "https://www.v2ex.com",
    description: "创意工作者与极客社区",
  },
  {
    id: "bm-hackernews",
    groupId: "grp-read",
    title: "Hacker News",
    url: "https://news.ycombinator.com",
    description: "硅谷前沿科技与创业资讯",
  },
  {
    id: "bm-juejin",
    groupId: "grp-read",
    title: "稀土掘金",
    url: "https://juejin.cn",
    description: "中文开发者技术社区",
  },
  {
    id: "bm-linuxdo",
    groupId: "grp-read",
    title: "LINUX DO",
    url: "https://linux.do",
    description: "活跃的极客与 AI 交流社区",
  },

  // 影音云端 (4)
  {
    id: "bm-spotify",
    groupId: "grp-media",
    title: "Spotify",
    url: "https://open.spotify.com",
    description: "全球流媒体音乐平台",
  },
  {
    id: "bm-neteasemusic",
    groupId: "grp-media",
    title: "网易云音乐",
    url: "https://music.163.com",
    description: "在线音乐与歌单社区",
  },
  {
    id: "bm-yuque",
    groupId: "grp-media",
    title: "语雀",
    url: "https://www.yuque.com",
    description: "优雅的云端文档知识库",
  },
  {
    id: "bm-feishu",
    groupId: "grp-media",
    title: "飞书",
    url: "https://www.feishu.cn",
    description: "高效团队协作与云文档",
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
    text: `按 ${shortcutModifier} + K 体验全局命令面板`,
    done: false,
    createdAt: Date.now() - 1800_000,
  },
]

export const DEFAULT_NOTES: NoteItem[] = [
  {
    id: "note-welcome",
    title: "快捷提示",
    content:
      `<ul><li><p>用搜索框左侧的按钮切换搜索引擎，输入网址后按回车可直接访问。</p></li><li><p>在首页按 <code>${shortcutModifier} + K</code> 可打开命令面板。</p></li><li><p>便签支持 <code>-</code> 列表、<code>[]</code> 任务清单、<code>##</code> 标题与代码块（输入后按空格触发），可在右上角的主题设置中备份。</p></li></ul>`,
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
