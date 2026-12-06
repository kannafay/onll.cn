import { getHostname } from "@/lib/url"
import type { ThemeMode } from "@/types/startpage"

export interface LocalSiteIcon {
  src: string
  darkSrc?: string
  invertInDark?: boolean
}

const LOCAL_SITE_ICONS: Record<string, LocalSiteIcon> = {
  // 常用
  "github.com": {
    src: "/site-icons/github.svg",
    invertInDark: true,
  },
  "vercel.com": { src: "/site-icons/vercel.png" },
  "bilibili.com": { src: "/site-icons/bilibili.jpg" },
  "youtube.com": { src: "/site-icons/youtube.jpg" },
  "youtu.be": { src: "/site-icons/youtube.jpg" },
  "x.com": { src: "/site-icons/x.jpg" },
  "twitter.com": { src: "/site-icons/x.jpg" },
  "xiaohongshu.com": { src: "/site-icons/xiaohongshu.png" },
  "zhihu.com": { src: "/site-icons/zhihu.png" },
  "douban.com": { src: "/site-icons/douban.jpg" },

  // AI 与效率
  "chatgpt.com": { src: "/site-icons/chatgpt.jpg" },
  "chat.openai.com": { src: "/site-icons/chatgpt.jpg" },
  "openai.com": { src: "/site-icons/chatgpt.jpg" },
  "claude.ai": { src: "/site-icons/claude.svg" },
  "anthropic.com": { src: "/site-icons/claude.svg" },
  "gemini.google.com": { src: "/site-icons/gemini.svg" },
  "chat.deepseek.com": { src: "/site-icons/deepseek.svg" },
  "deepseek.com": { src: "/site-icons/deepseek.svg" },
  "perplexity.ai": { src: "/site-icons/perplexity.jpg" },
  "kimi.moonshot.cn": { src: "/site-icons/kimi.png" },
  "kimi.com": { src: "/site-icons/kimi.png" },
  "notion.so": { src: "/site-icons/notion.svg" },
  "notion.site": { src: "/site-icons/notion.svg" },
  "notion.com": { src: "/site-icons/notion.svg" },
  "linear.app": { src: "/site-icons/linear.svg" },

  // 开发工具
  "reactbits.dev": { src: "/site-icons/reactbits.png" },
  "ui.shadcn.com": { src: "/site-icons/shadcn.png" },
  "shadcn.com": { src: "/site-icons/shadcn.png" },
  "tailwindcss.com": { src: "/site-icons/tailwind.png" },
  "developer.mozilla.org": { src: "/site-icons/mdn.svg" },
  "nextjs.org": { src: "/site-icons/nextjs.png" },
  "vite.dev": { src: "/site-icons/vite.svg" },
  "vitejs.dev": { src: "/site-icons/vite.svg" },
  "dash.cloudflare.com": { src: "/site-icons/cloudflare.svg" },
  "cloudflare.com": { src: "/site-icons/cloudflare.svg" },
  "developers.cloudflare.com": { src: "/site-icons/cloudflare.svg" },
  "npmjs.com": { src: "/site-icons/npm.png" },

  // 设计灵感
  "figma.com": { src: "/site-icons/figma.svg" },
  "lucide.dev": {
    src: "/site-icons/lucide.svg",
    darkSrc: "/site-icons/lucide-dark.svg",
  },
  "excalidraw.com": { src: "/site-icons/excalidraw.svg" },
  "unsplash.com": { src: "/site-icons/unsplash.png" },
  "dribbble.com": { src: "/site-icons/dribbble.jpg" },
  "behance.net": { src: "/site-icons/behance.jpg" },
  "framer.com": { src: "/site-icons/framer.svg" },
  "iconfont.cn": { src: "/site-icons/iconfont.svg" },

  // 资讯社区
  "v2ex.com": { src: "/site-icons/v2ex.svg" },
  "news.ycombinator.com": { src: "/site-icons/hackernews.svg" },
  "juejin.cn": { src: "/site-icons/juejin.png" },
  "linux.do": { src: "/site-icons/linuxdo.png" },

  // 影音云端
  "open.spotify.com": { src: "/site-icons/spotify.jpg" },
  "spotify.com": { src: "/site-icons/spotify.jpg" },
  "music.163.com": { src: "/site-icons/neteasemusic.jpg" },
  "yuque.com": { src: "/site-icons/yuque.svg" },
  "feishu.cn": { src: "/site-icons/feishu.jpg" },
}

export function resolveLocalSiteIcon(urlOrHost: string): LocalSiteIcon | null {
  if (!urlOrHost) return null
  const host = getHostname(urlOrHost).toLowerCase()
  if (!host) return null
  if (LOCAL_SITE_ICONS[host]) return LOCAL_SITE_ICONS[host]
  // Match parent domain for common subdomains (e.g. docs.github.com -> github.com)
  const parts = host.split(".")
  if (parts.length > 2) {
    const parent = parts.slice(-2).join(".")
    if (LOCAL_SITE_ICONS[parent]) return LOCAL_SITE_ICONS[parent]
  }
  return null
}

export function resolveLocalSiteIconSrc(
  icon: LocalSiteIcon,
  themeMode: ThemeMode
): string {
  return themeMode === "dark" && icon.darkSrc ? icon.darkSrc : icon.src
}
