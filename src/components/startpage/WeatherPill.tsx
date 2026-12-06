import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloudDrizzleIcon,
  CloudFogIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSnowIcon,
  CloudSunIcon,
  DropletsIcon,
  LayoutGridIcon,
  Loader2Icon,
  MapPinIcon,
  MoonIcon,
  NavigationIcon,
  RefreshCwIcon,
  SearchIcon,
  SunIcon,
  WindIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { Button } from "@/components/ui/button"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { useSmoothHorizontalScroll } from "@/hooks/useSmoothHorizontalScroll"
import { gsap } from "@/lib/gsap"
import {
  ALL_CITIES,
  CITY_REGIONS,
  HOT_CITIES,
  findNearestCity,
} from "@/data/cities"
import type {
  ThemeMode,
  WeatherCity,
  WeatherSnapshot,
} from "@/types/startpage"

interface WeatherPillProps {
  city: WeatherCity
  snapshot: WeatherSnapshot | null
  themeMode: ThemeMode
  spotlightColor: string
  onChangeCity: (city: WeatherCity) => void
  onUpdateSnapshot: (snapshot: WeatherSnapshot) => void
}

const CACHE_TTL_MS = 20 * 60 * 1000
const EXPANDED_WIDTH = 336
const EXPANDED_HEIGHT = 332
const EXPANDED_OFFSET_Y = 44

const LIQUID_EASE = [0.16, 1, 0.3, 1] as const

const WEATHER_CITY_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "leave" as const,
    autoHideDelay: 450,
  },
}

const WEATHER_REGION_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "never" as const,
  },
}

const ICON_SPRING = {
  type: "spring" as const,
  stiffness: 440,
  damping: 28,
  mass: 0.7,
}

const VIEW_SLIDE_VARIANTS = {
  enter: (dir: 1 | -1) => ({
    opacity: 0,
    x: dir * 20,
    scale: 0.985,
  }),
  center: {
    opacity: 1,
    x: 0,
    scale: 1,
  },
  exit: (dir: 1 | -1) => ({
    opacity: 0,
    x: dir * -20,
    scale: 0.985,
  }),
}

const VIEW_TRANSITION = {
  duration: 0.24,
  ease: LIQUID_EASE,
}

const REGION_TABS = ["热门", ...CITY_REGIONS.map((g) => g.region)]

type WeatherKind =
  | "clear-day"
  | "clear-night"
  | "cloudy"
  | "fog"
  | "rain"
  | "snow"
  | "thunder"

interface WeatherVisual {
  kind: WeatherKind
  label: string
  Icon: typeof SunIcon
  iconColor: string
  spotlight: string
  darkBg: string
  lightBg: string
  darkBorder: string
  lightBorder: string
}

function getWeatherVisual(code: number, isDay = true): WeatherVisual {
  if (code === 0) {
    if (!isDay) {
      return {
        kind: "clear-night",
        label: "晴夜",
        Icon: MoonIcon,
        iconColor: "text-indigo-300 dark:text-indigo-300",
        spotlight: "#818CF8",
        darkBg:
          "linear-gradient(135deg, rgba(67, 56, 202, 0.34) 0%, rgba(15, 23, 42, 0.56) 100%)",
        lightBg:
          "linear-gradient(135deg, rgba(199, 210, 254, 0.62) 0%, rgba(238, 242, 255, 0.78) 100%)",
        darkBorder: "rgba(129, 140, 248, 0.28)",
        lightBorder: "rgba(99, 102, 241, 0.22)",
      }
    }
    return {
      kind: "clear-day",
      label: "晴朗",
      Icon: SunIcon,
      iconColor: "text-amber-500 dark:text-amber-300",
      spotlight: "#F59E0B",
      darkBg:
        "linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(234, 88, 12, 0.08) 55%, rgba(15, 23, 42, 0.48) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(254, 243, 199, 0.8) 0%, rgba(255, 251, 235, 0.75) 100%)",
      darkBorder: "rgba(251, 191, 36, 0.26)",
      lightBorder: "rgba(245, 158, 11, 0.26)",
    }
  }
  if (code <= 3) {
    return {
      kind: "cloudy",
      label: "多云",
      Icon: CloudSunIcon,
      iconColor: "text-sky-500 dark:text-sky-300",
      spotlight: "#38BDF8",
      darkBg:
        "linear-gradient(135deg, rgba(56, 189, 248, 0.18) 0%, rgba(100, 116, 139, 0.12) 60%, rgba(15, 23, 42, 0.5) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(224, 242, 254, 0.8) 0%, rgba(241, 245, 249, 0.76) 100%)",
      darkBorder: "rgba(56, 189, 248, 0.22)",
      lightBorder: "rgba(14, 165, 233, 0.2)",
    }
  }
  if (code === 45 || code === 48) {
    return {
      kind: "fog",
      label: "有雾",
      Icon: CloudFogIcon,
      iconColor: "text-slate-500 dark:text-slate-300",
      spotlight: "#94A3B8",
      darkBg:
        "linear-gradient(135deg, rgba(148, 163, 184, 0.22) 0%, rgba(51, 65, 85, 0.24) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(226, 232, 240, 0.82) 0%, rgba(248, 250, 252, 0.78) 100%)",
      darkBorder: "rgba(148, 163, 184, 0.24)",
      lightBorder: "rgba(100, 116, 139, 0.2)",
    }
  }
  if (code >= 51 && code <= 57) {
    return {
      kind: "rain",
      label: "毛毛雨",
      Icon: CloudDrizzleIcon,
      iconColor: "text-blue-500 dark:text-sky-300",
      spotlight: "#38BDF8",
      darkBg:
        "linear-gradient(135deg, rgba(14, 165, 233, 0.22) 0%, rgba(30, 58, 138, 0.22) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(219, 234, 254, 0.8) 0%, rgba(224, 242, 254, 0.74) 100%)",
      darkBorder: "rgba(56, 189, 248, 0.26)",
      lightBorder: "rgba(59, 130, 246, 0.22)",
    }
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      kind: "rain",
      label: "降雨",
      Icon: CloudRainIcon,
      iconColor: "text-blue-600 dark:text-blue-300",
      spotlight: "#60A5FA",
      darkBg:
        "linear-gradient(135deg, rgba(37, 99, 235, 0.28) 0%, rgba(15, 23, 42, 0.56) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(191, 219, 254, 0.76) 0%, rgba(239, 246, 255, 0.78) 100%)",
      darkBorder: "rgba(96, 165, 250, 0.28)",
      lightBorder: "rgba(59, 130, 246, 0.24)",
    }
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      kind: "snow",
      label: "降雪",
      Icon: CloudSnowIcon,
      iconColor: "text-cyan-500 dark:text-cyan-200",
      spotlight: "#7DD3FC",
      darkBg:
        "linear-gradient(135deg, rgba(186, 230, 253, 0.24) 0%, rgba(56, 189, 248, 0.12) 55%, rgba(15, 23, 42, 0.45) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(207, 250, 254, 0.82) 0%, rgba(240, 249, 255, 0.85) 100%)",
      darkBorder: "rgba(186, 230, 253, 0.3)",
      lightBorder: "rgba(6, 182, 212, 0.24)",
    }
  }
  if (code >= 95) {
    return {
      kind: "thunder",
      label: "雷阵雨",
      Icon: CloudLightningIcon,
      iconColor: "text-violet-500 dark:text-violet-300",
      spotlight: "#A78BFA",
      darkBg:
        "linear-gradient(135deg, rgba(124, 58, 237, 0.3) 0%, rgba(30, 27, 75, 0.52) 100%)",
      lightBg:
        "linear-gradient(135deg, rgba(237, 233, 254, 0.85) 0%, rgba(224, 231, 255, 0.78) 100%)",
      darkBorder: "rgba(167, 139, 250, 0.32)",
      lightBorder: "rgba(139, 92, 246, 0.26)",
    }
  }
  return {
    kind: "cloudy",
    label: "阴天",
    Icon: CloudSunIcon,
    iconColor: "text-slate-500 dark:text-slate-300",
    spotlight: "#94A3B8",
    darkBg:
      "linear-gradient(135deg, rgba(100, 116, 139, 0.22) 0%, rgba(15, 23, 42, 0.52) 100%)",
    lightBg:
      "linear-gradient(135deg, rgba(226, 232, 240, 0.78) 0%, rgba(241, 245, 249, 0.76) 100%)",
    darkBorder: "rgba(148, 163, 184, 0.22)",
    lightBorder: "rgba(100, 116, 139, 0.18)",
  }
}

const RAIN_DROPS = [
  { left: "18%", delay: 0, dur: 1.15 },
  { left: "36%", delay: 0.4, dur: 1.05 },
  { left: "56%", delay: 0.2, dur: 1.2 },
  { left: "76%", delay: 0.65, dur: 1.1 },
]

const SNOW_FLAKES = [
  { left: "16%", delay: 0, dur: 3.0, size: 2.5 },
  { left: "38%", delay: 0.8, dur: 3.4, size: 2 },
  { left: "62%", delay: 0.4, dur: 2.8, size: 3 },
  { left: "82%", delay: 1.2, dur: 3.2, size: 2 },
]

const NIGHT_SPARKLES = [
  { left: "46%", top: "18%", size: 9, delay: 0.1 },
  { left: "58%", top: "30%", size: 6, delay: 1.1 },
  { left: "38%", top: "68%", size: 5, delay: 1.9 },
]

function WeatherHeroArt({
  kind,
  themeMode,
}: {
  kind: WeatherKind
  themeMode: ThemeMode
}) {
  if (kind === "clear-night") {
    return (
      <div className="relative flex size-12 shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full blur-md"
          style={{
            background:
              themeMode === "dark"
                ? "radial-gradient(circle, rgba(165,180,252,0.48) 0%, transparent 72%)"
                : "radial-gradient(circle, rgba(99,102,241,0.32) 0%, transparent 72%)",
          }}
        />
        <motion.svg
          viewBox="0 0 48 48"
          className="relative size-11 drop-shadow-[0_4px_14px_rgba(129,140,248,0.45)]"
          animate={{ y: [0, -1.8, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="onll-moon-grad" x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="48%" stopColor="#C7D2FE" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <path
            d="M34.6 29.8A13.8 13.8 0 0 1 18.2 13.4a13.9 13.9 0 0 1 1.4-6.1A15.2 15.2 0 1 0 40.7 28.4a13.9 13.9 0 0 1-6.1 1.4Z"
            fill="url(#onll-moon-grad)"
          />
          <path
            d="M35.5 11.5l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1 1.1-2.7Z"
            fill="#E0E7FF"
            opacity="0.92"
          />
          <circle cx="29.5" cy="9.5" r="1.2" fill="#C7D2FE" opacity="0.7" />
        </motion.svg>
      </div>
    )
  }

  if (kind === "clear-day") {
    return (
      <div className="relative flex size-12 shrink-0 items-center justify-center">
        <motion.span
          aria-hidden="true"
          animate={{ scale: [1, 1.14, 1], opacity: [0.55, 0.8, 0.55] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -inset-1 rounded-full blur-md"
          style={{
            background:
              "radial-gradient(circle, rgba(251,191,36,0.52) 0%, transparent 72%)",
          }}
        />
        <motion.svg
          viewBox="0 0 48 48"
          className="relative size-11 drop-shadow-[0_4px_16px_rgba(245,158,11,0.45)]"
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="onll-sun-grad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="50%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#EA580C" />
            </radialGradient>
          </defs>
          <circle cx="24" cy="24" r="13.5" fill="url(#onll-sun-grad)" />
          <circle
            cx="24"
            cy="24"
            r="17.5"
            fill="none"
            stroke="#FDE68A"
            strokeOpacity="0.28"
            strokeWidth="1.2"
          />
        </motion.svg>
      </div>
    )
  }

  if (kind === "rain" || kind === "thunder") {
    return (
      <div className="relative flex size-12 shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full blur-md"
          style={{
            background:
              kind === "thunder"
                ? "radial-gradient(circle, rgba(167,139,250,0.42) 0%, transparent 72%)"
                : "radial-gradient(circle, rgba(56,189,248,0.4) 0%, transparent 72%)",
          }}
        />
        <motion.svg
          viewBox="0 0 48 48"
          className="relative size-11 drop-shadow-[0_4px_12px_rgba(56,189,248,0.32)]"
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="onll-storm-cloud" x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor={themeMode === "dark" ? "#E2E8F0" : "#FFFFFF"} />
              <stop offset="100%" stopColor={themeMode === "dark" ? "#94A3B8" : "#CBD5E1"} />
            </linearGradient>
            <linearGradient id="onll-bolt-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M15 31h19.5a7.5 7.5 0 0 0 1.2-14.9A10.5 10.5 0 0 0 15.6 13a8.5 8.5 0 0 0-.6 18Z"
            fill="url(#onll-storm-cloud)"
          />
          {kind === "thunder" ? (
            <path
              d="M25.5 29l-4.2 7.2h3.4L22.5 43l7.4-8.8h-3.6L28.5 29h-3Z"
              fill="url(#onll-bolt-grad)"
            />
          ) : (
            <g stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round">
              <line x1="17.5" y1="34.5" x2="15.5" y2="40" />
              <line x1="24.5" y1="34.5" x2="22.5" y2="41.5" />
              <line x1="31.5" y1="34.5" x2="29.5" y2="40" />
            </g>
          )}
        </motion.svg>
      </div>
    )
  }

  if (kind === "snow") {
    return (
      <div className="relative flex size-12 shrink-0 items-center justify-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full blur-md"
          style={{
            background:
              "radial-gradient(circle, rgba(186,230,253,0.45) 0%, transparent 72%)",
          }}
        />
        <motion.svg
          viewBox="0 0 48 48"
          className="relative size-11 drop-shadow-[0_4px_12px_rgba(125,211,252,0.35)]"
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="onll-snow-cloud" x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="100%" stopColor="#BAE6FD" />
            </linearGradient>
          </defs>
          <path
            d="M15 30h19.5a7.5 7.5 0 0 0 1.2-14.9A10.5 10.5 0 0 0 15.6 12a8.5 8.5 0 0 0-.6 18Z"
            fill="url(#onll-snow-cloud)"
          />
          <g fill="#E0F2FE">
            <circle cx="17" cy="36.5" r="2" />
            <circle cx="24.5" cy="39" r="2.2" />
            <circle cx="32" cy="36.5" r="2" />
          </g>
        </motion.svg>
      </div>
    )
  }

  return (
    <div className="relative flex size-12 shrink-0 items-center justify-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full blur-md"
        style={{
          background:
            kind === "fog"
              ? "radial-gradient(circle, rgba(148,163,184,0.35) 0%, transparent 72%)"
              : "radial-gradient(circle, rgba(56,189,248,0.34) 0%, transparent 72%)",
        }}
      />
      <motion.svg
        viewBox="0 0 48 48"
        className="relative size-11 drop-shadow-[0_4px_12px_rgba(148,163,184,0.28)]"
        animate={{ y: [0, -1.5, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="onll-partly-sun" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>
          <linearGradient id="onll-glass-cloud" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor={themeMode === "dark" ? "#CBD5E1" : "#E2E8F0"} />
          </linearGradient>
        </defs>
        {kind !== "fog" && (
          <circle cx="31" cy="17" r="8.5" fill="url(#onll-partly-sun)" />
        )}
        <path
          d="M14.5 34.5h20a7.5 7.5 0 0 0 1.2-14.9A10.2 10.2 0 0 0 16 16.5a8.5 8.5 0 0 0-1.5 18Z"
          fill="url(#onll-glass-cloud)"
          fillOpacity={kind === "fog" ? 0.85 : 0.94}
        />
      </motion.svg>
    </div>
  )
}

function WeatherAtmosphere({
  kind,
  themeMode,
}: {
  kind: WeatherKind
  themeMode: ThemeMode
}) {
  if (kind === "clear-day") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <motion.span
          animate={{ scale: [1, 1.14, 1], opacity: [0.42, 0.65, 0.42] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-10 -left-8 size-36 rounded-full blur-2xl"
          style={{
            background:
              themeMode === "dark"
                ? "radial-gradient(circle, rgba(251,191,36,0.34) 0%, transparent 72%)"
                : "radial-gradient(circle, rgba(245,158,11,0.28) 0%, transparent 72%)",
          }}
        />
      </span>
    )
  }

  if (kind === "clear-night") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <span
          className="absolute -top-12 -left-10 size-40 rounded-full blur-2xl"
          style={{
            background:
              themeMode === "dark"
                ? "radial-gradient(circle, rgba(129,140,248,0.28) 0%, transparent 72%)"
                : "radial-gradient(circle, rgba(99,102,241,0.18) 0%, transparent 72%)",
          }}
        />
        {NIGHT_SPARKLES.map((star, idx) => (
          <motion.svg
            key={idx}
            viewBox="0 0 12 12"
            animate={{ opacity: [0.2, 0.85, 0.2], scale: [0.82, 1.12, 0.82] }}
            transition={{
              duration: 3.2,
              delay: star.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className={cn(
              "absolute",
              themeMode === "dark" ? "text-indigo-200/80" : "text-indigo-400/55"
            )}
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
            }}
          >
            <path
              fill="currentColor"
              d="M6 0L7.3 4.7L12 6L7.3 7.3L6 12L4.7 7.3L0 6L4.7 4.7Z"
            />
          </motion.svg>
        ))}
      </span>
    )
  }

  if (kind === "rain") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        {RAIN_DROPS.map((drop, idx) => (
          <motion.span
            key={idx}
            initial={{ y: -14, x: 4, opacity: 0 }}
            animate={{ y: 110, x: -12, opacity: [0, 0.45, 0] }}
            transition={{
              duration: drop.dur,
              delay: drop.delay,
              repeat: Infinity,
              ease: "linear",
            }}
            className={cn(
              "absolute top-0 h-3.5 w-px rotate-12 rounded-full",
              themeMode === "dark" ? "bg-sky-300/55" : "bg-blue-500/35"
            )}
            style={{ left: drop.left }}
          />
        ))}
      </span>
    )
  }

  if (kind === "snow") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        {SNOW_FLAKES.map((flake, idx) => (
          <motion.span
            key={idx}
            initial={{ y: -8, x: 0, opacity: 0 }}
            animate={{
              y: 105,
              x: [0, 5, -4, 3],
              opacity: [0, 0.7, 0.6, 0],
            }}
            transition={{
              duration: flake.dur,
              delay: flake.delay,
              repeat: Infinity,
              ease: "linear",
            }}
            className={cn(
              "absolute top-0 rounded-full",
              themeMode === "dark" ? "bg-cyan-100/75" : "bg-sky-500/40"
            )}
            style={{
              left: flake.left,
              width: flake.size,
              height: flake.size,
            }}
          />
        ))}
      </span>
    )
  }

  if (kind === "thunder") {
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <motion.span
          animate={{ opacity: [0, 0, 0.3, 0, 0.16, 0, 0] }}
          transition={{
            duration: 5.5,
            times: [0, 0.72, 0.75, 0.78, 0.81, 0.85, 1],
            repeat: Infinity,
            ease: "easeOut",
          }}
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 35% 20%, rgba(196, 181, 253, 0.45) 0%, transparent 70%)",
          }}
        />
      </span>
    )
  }

  return (
    <motion.span
      aria-hidden="true"
      animate={{ x: ["-6%", "6%", "-6%"], opacity: [0.3, 0.48, 0.3] }}
      transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
      className="pointer-events-none absolute -top-8 right-0 left-0 -z-10 h-20 blur-2xl"
      style={{
        background:
          themeMode === "dark"
            ? "radial-gradient(ellipse at 30% center, rgba(148,163,184,0.24) 0%, transparent 72%)"
            : "radial-gradient(ellipse at 30% center, rgba(125,211,252,0.3) 0%, transparent 72%)",
      }}
    />
  )
}

function formatDayLabel(isoDate: string, index: number): string {
  if (index === 0) return "今天"
  if (index === 1) return "明天"
  const date = new Date(`${isoDate}T00:00:00`)
  return new Intl.DateTimeFormat("zh-CN", { weekday: "short" }).format(date)
}

async function requestWeather(targetCity: WeatherCity): Promise<WeatherSnapshot> {
  const url = new URL("https://api.open-meteo.com/v1/forecast")
  url.searchParams.set("latitude", String(targetCity.latitude))
  url.searchParams.set("longitude", String(targetCity.longitude))
  url.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m"
  )
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min"
  )
  url.searchParams.set("forecast_days", "3")
  url.searchParams.set("timezone", "auto")

  const response = await fetch(url.toString())
  if (!response.ok) throw new Error("天气接口暂时不可用")
  const data = await response.json()

  return {
    city: targetCity,
    temperature: Math.round(data.current.temperature_2m),
    apparentTemperature: Math.round(data.current.apparent_temperature),
    humidity: Math.round(data.current.relative_humidity_2m),
    windSpeed: Math.round(data.current.wind_speed_10m),
    weatherCode: Number(data.current.weather_code),
    isDay: data.current.is_day === 1,
    daily: (data.daily.time as string[]).map((date, idx) => ({
      date,
      weatherCode: Number(data.daily.weather_code[idx]),
      tempMax: Math.round(data.daily.temperature_2m_max[idx]),
      tempMin: Math.round(data.daily.temperature_2m_min[idx]),
    })),
    fetchedAt: Date.now(),
  }
}

export function WeatherPill({
  city,
  snapshot,
  themeMode,
  spotlightColor,
  onChangeCity,
  onUpdateSnapshot,
}: WeatherPillProps) {
  const [expanded, setExpanded] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [view, setView] = useState<"weather" | "picker">("weather")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [activeRegion, setActiveRegion] = useState<string>("热门")
  const [cityEnterBaseDelay, setCityEnterBaseDelay] = useState(0)
  const [regionMenuOpen, setRegionMenuOpen] = useState(false)
  const [filterText, setFilterText] = useState("")
  const [regionScrollEdges, setRegionScrollEdges] = useState({
    left: false,
    right: false,
  })
  const regionRailRef = useRef<HTMLDivElement>(null)

  const updateRegionScrollEdges = useCallback(() => {
    const el = regionRailRef.current
    if (!el) return
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
    const nextLeft = el.scrollLeft > 4
    const nextRight = maxScroll - el.scrollLeft > 4
    setRegionScrollEdges((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight }
    )
  }, [])

  const {
    bindRef: bindRegionRailRef,
    isDragging: isDraggingRegionRail,
    cancelMotion: cancelRegionRailMotion,
  } = useSmoothHorizontalScroll(regionRailRef, updateRegionScrollEdges)

  useEffect(() => {
    if (view !== "picker") return
    const el = regionRailRef.current
    if (!el) return
    updateRegionScrollEdges()
    const observer = new ResizeObserver(updateRegionScrollEdges)
    observer.observe(el)
    el.addEventListener("scroll", updateRegionScrollEdges, { passive: true })
    return () => {
      observer.disconnect()
      el.removeEventListener("scroll", updateRegionScrollEdges)
    }
  }, [view, updateRegionScrollEdges])

  useEffect(() => {
    if (view !== "picker") return
    const rail = regionRailRef.current
    if (!rail) return
    const target = rail.querySelector<HTMLElement>(
      `[data-weather-region="${CSS.escape(activeRegion)}"]`
    )
    if (!target) return
    const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth)
    if (maxScroll <= 2) return

    const targetLeftInRail =
      target.offsetParent === rail
        ? target.offsetLeft
        : target.getBoundingClientRect().left -
          rail.getBoundingClientRect().left +
          rail.scrollLeft
    const targetCenter = targetLeftInRail + target.offsetWidth / 2
    const targetLeft = Math.max(
      0,
      Math.min(maxScroll, targetCenter - rail.clientWidth / 2)
    )

    cancelRegionRailMotion()
    gsap.killTweensOf(rail)

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    if (reduceMotion) {
      rail.scrollLeft = targetLeft
      updateRegionScrollEdges()
      return
    }

    gsap.to(rail, {
      scrollLeft: targetLeft,
      duration: 0.42,
      ease: "power3.out",
      onUpdate: updateRegionScrollEdges,
      onComplete: updateRegionScrollEdges,
    })
  }, [activeRegion, view, cancelRegionRailMotion, updateRegionScrollEdges])

  const sameCity = Boolean(
    snapshot &&
      Math.abs(snapshot.city.latitude - city.latitude) < 0.01 &&
      Math.abs(snapshot.city.longitude - city.longitude) < 0.01
  )
  const isUpdatingCity = !sameCity || loading
  const weatherMeta = getWeatherVisual(
    snapshot?.weatherCode ?? 0,
    snapshot?.isDay ?? true
  )
  const CurrentIcon = weatherMeta.Icon

  const closeCard = useCallback(() => {
    setExpanded(false)
    setView("weather")
    setRegionMenuOpen(false)
    setFilterText("")
  }, [])

  const fetchWeather = useCallback(
    async (targetCity: WeatherCity) => {
      setLoading(true)
      setError(null)
      try {
        const nextSnapshot = await requestWeather(targetCity)
        onUpdateSnapshot(nextSnapshot)
      } catch {
        setError("天气获取失败，请稍后重试")
      } finally {
        setLoading(false)
      }
    },
    [onUpdateSnapshot]
  )

  useEffect(() => {
    const isFresh = snapshot && Date.now() - snapshot.fetchedAt < CACHE_TTL_MS
    if (sameCity && isFresh) return

    let cancelled = false
    requestWeather(city)
      .then((nextSnapshot) => {
        if (!cancelled) {
          onUpdateSnapshot(nextSnapshot)
          setError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setError("天气获取失败，请稍后重试")
      })

    return () => {
      cancelled = true
    }
  }, [city, snapshot, sameCity, onUpdateSnapshot])

  const filteredCities = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (q) {
      return ALL_CITIES.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.admin1 && c.admin1.toLowerCase().includes(q)) ||
          (c.country && c.country.toLowerCase().includes(q))
      )
    }
    if (activeRegion === "热门") return HOT_CITIES
    return (
      CITY_REGIONS.find((g) => g.region === activeRegion)?.cities ?? HOT_CITIES
    )
  }, [activeRegion, filterText])

  const handleSelectRegion = useCallback(
    (nextRegion: string) => {
      if (nextRegion === activeRegion) {
        setRegionMenuOpen(false)
        return
      }
      const currentKeys = new Set(
        filteredCities.map((c) => `${c.admin1 ?? ""}-${c.name}`)
      )
      const nextList =
        nextRegion === "热门"
          ? HOT_CITIES
          : (CITY_REGIONS.find((g) => g.region === nextRegion)?.cities ??
            HOT_CITIES)
      const hasOverlap = nextList.some((c) =>
        currentKeys.has(`${c.admin1 ?? ""}-${c.name}`)
      )
      setCityEnterBaseDelay(hasOverlap ? 0 : 0.135)
      setActiveRegion(nextRegion)
      setFilterText("")
      setRegionMenuOpen(false)
    },
    [activeRegion, filteredCities]
  )

  const handleSelectCity = (target: WeatherCity) => {
    onChangeCity(target)
    setRegionMenuOpen(false)
    setView("weather")
    setFilterText("")
  }

  const handleLocate = () => {
    if (!navigator.geolocation) {
      setError("当前浏览器不支持地理定位")
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const matched = findNearestCity(
          pos.coords.latitude,
          pos.coords.longitude
        )
        handleSelectCity(matched)
        setLocating(false)
      },
      () => {
        setError("未能获取定位权限，请手动选择城市")
        setLocating(false)
      },
      { timeout: 8000 }
    )
  }

  const iconKey =
    isUpdatingCity && !snapshot ? "loading" : `code-${snapshot?.weatherCode ?? 0}`

  const pillLabel = (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className="relative flex size-3.5 shrink-0 items-center justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={iconKey}
            initial={{
              opacity: 0,
              scale: 0.55,
              rotate: -35,
              filter: "blur(3px)",
            }}
            animate={{
              opacity: 1,
              scale: 1,
              rotate: 0,
              filter: "blur(0px)",
            }}
            exit={{
              opacity: 0,
              scale: 0.55,
              rotate: 35,
              filter: "blur(3px)",
            }}
            transition={ICON_SPRING}
            className="flex items-center justify-center"
          >
            {isUpdatingCity && !snapshot ? (
              <Loader2Icon className="size-3.5 animate-spin text-muted-foreground" />
            ) : (
              <CurrentIcon className={cn("size-3.5", weatherMeta.iconColor)} />
            )}
          </motion.span>
        </AnimatePresence>
      </span>

      <span className="max-w-20 truncate">{city.name}</span>

      <AnimatePresence initial={false}>
        {snapshot && (
          <motion.span
            key="weather-meta"
            initial={{ opacity: 0, x: -6, filter: "blur(4px)" }}
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: -6, filter: "blur(4px)" }}
            transition={{
              duration: 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="inline-flex items-center gap-2"
          >
            <span className="font-semibold tabular-nums">
              {snapshot.temperature}°C
            </span>
            <span className="hidden text-muted-foreground sm:inline">
              {weatherMeta.label}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )

  return (
    <>
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={(e) => {
          setAnchorEl(e.currentTarget)
          setExpanded(true)
        }}
        data-intro="nav"
        data-morph-trigger
        aria-expanded={expanded}
        aria-label={`查看 ${city.name} 天气详情`}
        className="glass-pill inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {pillLabel}
      </motion.button>

      <MorphSurface
        open={expanded}
        onOpenChange={(next) => {
          if (!next) closeCard()
          else setExpanded(true)
        }}
        anchorEl={anchorEl}
        placement="anchor-start"
        offsetY={EXPANDED_OFFSET_Y}
        maxWidth={EXPANDED_WIDTH}
        fixedHeight={EXPANDED_HEIGHT}
        backdrop={false}
        showCloseButton={false}
        themeMode={themeMode}
        collapsedContent={pillLabel}
        collapsedClassName="px-3.5 text-xs font-medium text-foreground"
        ariaLabel={`${city.name} 天气详情`}
        contentClassName="h-[330px] p-4"
      >
        <span
          aria-hidden="true"
          data-morph-fade
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20 opacity-45 transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 80% 100% at 24% 0%, ${weatherMeta.spotlight}26 0%, transparent 72%)`,
          }}
        />
        <LayoutGroup id="weather-card">
                <div className="relative h-full w-full">
                  <AnimatePresence
                    mode="popLayout"
                    initial={false}
                    custom={view === "picker" ? 1 : -1}
                  >
                  {view === "weather" ? (
                    <motion.div
                      key="weather-view"
                      custom={-1}
                      variants={VIEW_SLIDE_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={VIEW_TRANSITION}
                      className="flex h-full flex-col justify-between gap-3"
                    >
                      <div
                        data-morph-stagger
                        className="flex items-start justify-between gap-2"
                      >
                        <SimpleTooltip content="点击切换城市" side="top">
                          <button
                            type="button"
                            onClick={() => setView("picker")}
                            className="group -m-1.5 flex flex-col gap-0.5 rounded-xl p-1.5 text-left transition-colors hover:bg-foreground/[0.06]"
                          >
                            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <MapPinIcon className="size-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
                              <span>{city.name}</span>
                              {city.admin1 && city.admin1 !== city.name && (
                                <span className="text-xs font-normal text-muted-foreground">
                                  {city.admin1}
                                </span>
                              )}
                              <ChevronRightIcon className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {snapshot
                                ? `${weatherMeta.label} · 体感 ${snapshot.apparentTemperature}°C`
                                : "正在加载实时天气…"}
                            </p>
                          </button>
                        </SimpleTooltip>

                        <div className="flex items-center gap-0.5">
                          <SimpleTooltip content="定位当前位置" side="top">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={handleLocate}
                              disabled={locating}
                              aria-label="定位当前位置"
                            >
                              {locating ? (
                                <Loader2Icon className="animate-spin" />
                              ) : (
                                <NavigationIcon />
                              )}
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="刷新天气" side="top">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => void fetchWeather(city)}
                              disabled={loading}
                              aria-label="刷新天气"
                            >
                              <RefreshCwIcon
                                className={
                                  isUpdatingCity ? "animate-spin" : undefined
                                }
                              />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="收起" side="top">
                            <button
                              type="button"
                              onClick={closeCard}
                              aria-label="收起天气卡片"
                              className="ml-0.5 flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
                            >
                              <XIcon className="size-3.5" />
                            </button>
                          </SimpleTooltip>
                        </div>
                      </div>

                      {error && (
                        <p className="rounded-lg bg-destructive/12 px-2.5 py-1.5 text-xs text-destructive">
                          {error}
                        </p>
                      )}

                      <div
                        className={cn(
                          "flex flex-col gap-2.5 transition-opacity duration-300",
                          isUpdatingCity && snapshot && "opacity-65"
                        )}
                      >
                        <div data-morph-stagger>
                        <SpotlightCard
                          theme={themeMode}
                          spotlightColor={weatherMeta.spotlight}
                          intensity={themeMode === "dark" ? 0.16 : 0.42}
                          borderGlow={themeMode === "dark" ? 0.56 : 0.68}
                          spotlightSize={220}
                          softness={0.85}
                          proximity={56}
                          className="flex h-[94px] items-center justify-between rounded-2xl px-3.5 py-3 transition-transform duration-200 hover:-translate-y-0.5"
                          style={
                            {
                              backgroundImage:
                                themeMode === "dark"
                                  ? weatherMeta.darkBg
                                  : weatherMeta.lightBg,
                              "--spotlight-card-surface":
                                themeMode === "dark"
                                  ? "rgba(255, 255, 255, 0.03)"
                                  : "rgba(255, 255, 255, 0.55)",
                              "--spotlight-card-border":
                                themeMode === "dark"
                                  ? weatherMeta.darkBorder
                                  : weatherMeta.lightBorder,
                              "--spotlight-card-shadow":
                                themeMode === "dark"
                                  ? "inset 0 1px 0 rgba(255, 255, 255, 0.14)"
                                  : "inset 0 1px 0 rgba(255, 255, 255, 0.9)",
                            } as React.CSSProperties
                          }
                        >
                          {snapshot && (
                            <WeatherAtmosphere
                              kind={weatherMeta.kind}
                              themeMode={themeMode}
                            />
                          )}
                          {snapshot ? (
                            <>
                              <div className="flex items-center gap-2.5">
                                <WeatherHeroArt
                                  kind={weatherMeta.kind}
                                  themeMode={themeMode}
                                />
                                <div className="flex flex-col gap-0.5">
                                  <div className="relative flex h-10 items-baseline overflow-hidden">
                                    <AnimatePresence
                                      mode="popLayout"
                                      initial={false}
                                    >
                                      <motion.span
                                        key={`${snapshot.city.name}-${snapshot.temperature}`}
                                        initial={{
                                          opacity: 0,
                                          y: 12,
                                          filter: "blur(3px)",
                                        }}
                                        animate={{
                                          opacity: 1,
                                          y: 0,
                                          filter: "blur(0px)",
                                        }}
                                        exit={{
                                          opacity: 0,
                                          y: -12,
                                          filter: "blur(3px)",
                                        }}
                                        transition={ICON_SPRING}
                                        className="inline-flex items-start text-[2.35rem] leading-none font-extralight tracking-[-0.04em] text-foreground tabular-nums"
                                      >
                                        <span>{snapshot.temperature}</span>
                                        <span className="mt-0.5 text-xl font-light text-foreground/60">
                                          °
                                        </span>
                                      </motion.span>
                                    </AnimatePresence>
                                  </div>
                                  <span className="text-[11px] font-medium text-foreground/70">
                                    {weatherMeta.label}
                                    {snapshot.daily[0] && (
                                      <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">
                                        {snapshot.daily[0].tempMin}°~
                                        {snapshot.daily[0].tempMax}°
                                      </span>
                                    )}
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/[0.08] bg-background/30 px-2 py-1 text-[11px] text-foreground/85 tabular-nums dark:bg-white/[0.07]">
                                  <DropletsIcon className="size-3 text-sky-400" />
                                  <span className="text-muted-foreground">
                                    湿度
                                  </span>
                                  <span className="font-medium">
                                    {snapshot.humidity}%
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/[0.08] bg-background/30 px-2 py-1 text-[11px] text-foreground/85 tabular-nums dark:bg-white/[0.07]">
                                  <WindIcon className="size-3 text-indigo-400 dark:text-indigo-300" />
                                  <span className="text-muted-foreground">
                                    风速
                                  </span>
                                  <span className="font-medium">
                                    {snapshot.windSpeed} km/h
                                  </span>
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="flex w-full items-center justify-center gap-2 text-xs text-muted-foreground">
                              <Loader2Icon className="size-4 animate-spin" />
                              <span>加载天气中…</span>
                            </div>
                          )}
                        </SpotlightCard>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {(
                            snapshot?.daily ?? [
                              {
                                date: "p0",
                                weatherCode: 0,
                                tempMin: 0,
                                tempMax: 0,
                              },
                              {
                                date: "p1",
                                weatherCode: 0,
                                tempMin: 0,
                                tempMax: 0,
                              },
                              {
                                date: "p2",
                                weatherCode: 0,
                                tempMin: 0,
                                tempMax: 0,
                              },
                            ]
                          ).map((day, idx) => {
                            const dayVisual = getWeatherVisual(
                              day.weatherCode,
                              true
                            )
                            const DayIcon = dayVisual.Icon
                            return (
                              <div key={day.date} data-morph-stagger>
                              <SpotlightCard
                                theme={themeMode}
                                spotlightColor={spotlightColor}
                                intensity={themeMode === "dark" ? 0.14 : 0.42}
                                borderGlow={themeMode === "dark" ? 0.52 : 0.65}
                                spotlightSize={200}
                                softness={0.85}
                                proximity={52}
                                className="flex h-[94px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-center transition-transform duration-200 hover:-translate-y-0.5"
                                style={
                                  {
                                    "--spotlight-card-surface":
                                      themeMode === "dark"
                                        ? "rgba(255, 255, 255, 0.04)"
                                        : "rgba(255, 255, 255, 0.65)",
                                    "--spotlight-card-border":
                                      "var(--glass-card-border)",
                                    "--spotlight-card-shadow": "none",
                                  } as React.CSSProperties
                                }
                              >
                                {snapshot ? (
                                  <>
                                    <span className="text-[11px] text-muted-foreground">
                                      {formatDayLabel(day.date, idx)}
                                    </span>
                                    <DayIcon
                                      className={cn(
                                        "size-4 transition-colors duration-300",
                                        dayVisual.iconColor
                                      )}
                                    />
                                    <span className="text-[11px] text-muted-foreground">
                                      {dayVisual.label}
                                    </span>
                                    <span className="text-xs font-medium tabular-nums">
                                      {day.tempMin}° / {day.tempMax}°
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-xs text-muted-foreground/50">
                                    —
                                  </span>
                                )}
                              </SpotlightCard>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      <div data-morph-stagger>
                      <SpotlightCard
                        theme={themeMode}
                        spotlightColor={spotlightColor}
                        intensity={themeMode === "dark" ? 0.1 : 0.28}
                        borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                        spotlightSize={200}
                        softness={0.85}
                        proximity={44}
                        className="rounded-xl p-0"
                        style={
                          {
                            "--spotlight-card-surface":
                              "var(--glass-card-surface)",
                            "--spotlight-card-border":
                              "var(--glass-card-border)",
                            "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                            "--spotlight-card-sheen":
                              "var(--glass-surface-sheen)",
                            "--spotlight-card-shadow": "none",
                          } as React.CSSProperties
                        }
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.985 }}
                          onClick={() => setView("picker")}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <MapPinIcon className="size-3.5" />
                            切换城市
                          </span>
                          <span className="inline-flex items-center gap-1 text-foreground/80">
                            <span>{city.name}</span>
                            <ChevronRightIcon className="size-3.5" />
                          </span>
                        </motion.button>
                      </SpotlightCard>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="picker-view"
                      custom={1}
                      variants={VIEW_SLIDE_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={VIEW_TRANSITION}
                      className="flex h-full flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRegionMenuOpen(false)
                            setView("weather")
                          }}
                          className="-ml-1.5 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
                        >
                          <ChevronLeftIcon className="size-3.5" />
                          <span>返回天气</span>
                        </button>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleLocate}
                            disabled={locating}
                            className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                          >
                            {locating ? (
                              <Loader2Icon
                                data-icon="inline-start"
                                className="animate-spin"
                              />
                            ) : (
                              <NavigationIcon data-icon="inline-start" />
                            )}
                            定位当前
                          </Button>
                          <SimpleTooltip content="收起" side="top">
                            <button
                              type="button"
                              onClick={closeCard}
                              aria-label="收起天气卡片"
                              className="ml-0.5 flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
                            >
                              <XIcon className="size-3.5" />
                            </button>
                          </SimpleTooltip>
                        </div>
                      </div>

                      <SpotlightCard
                        theme={themeMode}
                        spotlightColor={spotlightColor}
                        intensity={themeMode === "dark" ? 0.1 : 0.28}
                        borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                        spotlightSize={190}
                        softness={0.85}
                        proximity={44}
                        className="glass-input-field relative flex h-9 shrink-0 items-center rounded-xl p-0"
                        style={
                          {
                            "--spotlight-card-surface":
                              "var(--glass-card-surface)",
                            "--spotlight-card-border":
                              "var(--glass-card-border)",
                            "--spotlight-card-rim":
                              "var(--glass-rim-diagonal)",
                            "--spotlight-card-sheen":
                              "var(--glass-surface-sheen)",
                            "--spotlight-card-shadow": "none",
                          } as React.CSSProperties
                        }
                      >
                        <SearchIcon className="pointer-events-none absolute left-3 size-3.5 text-muted-foreground/75" />
                        <input
                          type="text"
                          value={filterText}
                          onFocus={() => setRegionMenuOpen(false)}
                          onChange={(e) => setFilterText(e.target.value)}
                          placeholder="搜索城市或省份，如 深圳、浙江…"
                          className="h-full w-full bg-transparent pr-8 pl-8.5 text-xs text-foreground placeholder:text-muted-foreground/65 focus:outline-none"
                        />
                        {filterText ? (
                          <button
                            type="button"
                            onClick={() => setFilterText("")}
                            aria-label="清空筛选"
                            className="absolute right-2 flex size-5 items-center justify-center rounded-full bg-foreground/[0.06] text-muted-foreground transition-colors hover:bg-foreground/14 hover:text-foreground"
                          >
                            <XIcon className="size-3" />
                          </button>
                        ) : (
                          <span className="pointer-events-none absolute right-2.5 inline-flex items-center gap-1 rounded-full bg-foreground/[0.055] px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums">
                            <MapPinIcon className="size-2.5 opacity-75" />
                            <span>{city.name}</span>
                          </span>
                        )}
                      </SpotlightCard>

                      <div className="relative z-10 flex items-center gap-1.5">
                        {filterText.trim() ? (
                          <div className="flex h-8 flex-1 items-center justify-between px-1 text-[11px] text-muted-foreground">
                            <span>
                              搜索 “{filterText.trim()}”
                            </span>
                            <span className="tabular-nums">
                              {filteredCities.length} 个结果
                            </span>
                          </div>
                        ) : (
                          <>
                            <SpotlightCard
                              theme={themeMode}
                              spotlightColor={spotlightColor}
                              intensity={themeMode === "dark" ? 0.08 : 0.22}
                              borderGlow={themeMode === "dark" ? 0.3 : 0.42}
                              spotlightSize={160}
                              softness={0.85}
                              proximity={36}
                              className="flex h-8 min-w-0 flex-1 items-center rounded-full p-0.5"
                              style={
                                {
                                  "--spotlight-card-surface": "var(--glass-bg)",
                                  "--spotlight-card-border":
                                    "var(--glass-border-outer)",
                                  "--spotlight-card-rim":
                                    "var(--glass-rim-diagonal)",
                                  "--spotlight-card-sheen":
                                    "var(--glass-surface-sheen)",
                                  "--spotlight-card-shadow": "none",
                                } as React.CSSProperties
                              }
                            >
                              <motion.div
                                ref={bindRegionRailRef}
                                layoutScroll
                                className={cn(
                                  "no-scrollbar relative flex min-w-0 flex-1 items-center overflow-x-auto rounded-full select-none",
                                  isDraggingRegionRail && "cursor-grabbing"
                                )}
                                style={
                                  regionScrollEdges.left ||
                                  regionScrollEdges.right
                                    ? {
                                        WebkitMaskImage: `linear-gradient(to right, ${regionScrollEdges.left ? "transparent, black 18px" : "black, black 0px"}, ${regionScrollEdges.right ? "black calc(100% - 18px), transparent" : "black 100%, black 100%"})`,
                                        maskImage: `linear-gradient(to right, ${regionScrollEdges.left ? "transparent, black 18px" : "black, black 0px"}, ${regionScrollEdges.right ? "black calc(100% - 18px), transparent" : "black 100%, black 100%"})`,
                                      }
                                    : undefined
                                }
                              >
                                <div className="flex w-max shrink-0 items-center gap-0.5 overflow-x-clip rounded-full">
                                  {REGION_TABS.map((region) => {
                                    const active = activeRegion === region
                                    return (
                                      <button
                                        key={region}
                                        type="button"
                                        data-weather-region={region}
                                        onClick={() =>
                                          handleSelectRegion(region)
                                        }
                                        className={cn(
                                          "relative z-10 inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[11.5px] whitespace-nowrap transition-colors",
                                          active
                                            ? "font-medium text-foreground"
                                            : "text-muted-foreground hover:text-foreground"
                                        )}
                                      >
                                        {active && (
                                          <motion.span
                                            layoutId="weather-region-rail-pill"
                                            transition={{
                                              type: "spring",
                                              stiffness: 420,
                                              damping: 28,
                                              mass: 0.78,
                                            }}
                                            className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                                          />
                                        )}
                                        <span>{region}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </motion.div>
                            </SpotlightCard>

                            <SimpleTooltip
                              content={regionMenuOpen ? "收起地区面板" : "展开全部地区"}
                              side="top"
                            >
                              <SpotlightCard
                                theme={themeMode}
                                spotlightColor={spotlightColor}
                                intensity={themeMode === "dark" ? 0.1 : 0.28}
                                borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                                spotlightSize={90}
                                softness={0.85}
                                proximity={28}
                                className={cn(
                                  "shrink-0 rounded-full p-0 transition-shadow",
                                  regionMenuOpen &&
                                    "shadow-[0_0_0_1px_color-mix(in_srgb,var(--ring)_45%,var(--glass-border-outer)),0_0_0_3px_color-mix(in_srgb,var(--ring)_16%,transparent)]"
                                )}
                                style={
                                  {
                                    "--spotlight-card-surface": regionMenuOpen
                                      ? themeMode === "dark"
                                        ? "rgba(255, 255, 255, 0.14)"
                                        : "rgba(255, 255, 255, 0.92)"
                                      : "var(--glass-card-surface)",
                                    "--spotlight-card-border":
                                      "var(--glass-card-border)",
                                    "--spotlight-card-rim":
                                      "var(--glass-rim-diagonal)",
                                    "--spotlight-card-sheen":
                                      "var(--glass-surface-sheen)",
                                    "--spotlight-card-shadow": "none",
                                  } as React.CSSProperties
                                }
                              >
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.92 }}
                                  onClick={() =>
                                    setRegionMenuOpen((prev) => !prev)
                                  }
                                  aria-expanded={regionMenuOpen}
                                  aria-label="展开全部地区"
                                  className={cn(
                                    "flex size-8 items-center justify-center rounded-full transition-colors",
                                    regionMenuOpen
                                      ? "text-foreground"
                                      : "text-muted-foreground hover:text-foreground"
                                  )}
                                >
                                  <LayoutGridIcon className="size-3.5" />
                                </motion.button>
                              </SpotlightCard>
                            </SimpleTooltip>
                          </>
                        )}
                      </div>

                      <div className="relative min-h-0 flex-1">
                        <OverlayScrollbarsComponent
                          defer
                          options={WEATHER_CITY_SCROLLBAR_OPTIONS}
                          className={cn(
                            "-mx-1.5 -mt-1.5 h-[calc(100%+6px)] transition-all duration-200",
                            regionMenuOpen &&
                              "pointer-events-none scale-[0.98] opacity-20 blur-[2px]"
                          )}
                        >
                          <div className="relative grid grid-cols-2 gap-1.5 px-1.5 pt-1.5 pr-2.5 pb-1.5">
                            <AnimatePresence mode="popLayout" initial={false}>
                              {filteredCities.length === 0 ? (
                                <motion.div
                                  key="city-empty"
                                  layout="position"
                                  initial={{ opacity: 0, scale: 0.92, y: 8 }}
                                  animate={{
                                    opacity: 1,
                                    scale: 1,
                                    y: 0,
                                    transition: {
                                      duration: 0.2,
                                      ease: LIQUID_EASE,
                                    },
                                  }}
                                  exit={{
                                    opacity: 0,
                                    scale: 0.92,
                                    transition: {
                                      duration: 0.12,
                                      ease: [0.32, 0, 0.67, 0],
                                    },
                                  }}
                                  className="col-span-2 flex h-[164px] flex-col items-center justify-center gap-1.5 text-center"
                                >
                                  <span className="flex size-8 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground/70">
                                    <MapPinIcon className="size-4" />
                                  </span>
                                  <p className="text-xs text-muted-foreground">
                                    未找到匹配城市
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setFilterText("")}
                                    className="rounded-full bg-foreground/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-foreground/80 transition-colors hover:bg-foreground/12 hover:text-foreground"
                                  >
                                    清空搜索
                                  </button>
                                </motion.div>
                              ) : (
                                filteredCities.map((item, index) => {
                                  const selected = item.name === city.name
                                  const subLabel =
                                    item.admin1 && item.admin1 !== item.name
                                      ? item.admin1
                                      : item.country || "中国"
                                  const enterDelay =
                                    (filterText.trim()
                                      ? 0
                                      : cityEnterBaseDelay) +
                                    Math.min(index, 11) * 0.018
                                  return (
                                    <motion.div
                                      key={`${item.admin1 ?? ""}-${item.name}`}
                                      layout="position"
                                      initial={{
                                        opacity: 0,
                                        scale: 0.86,
                                        y: 8,
                                      }}
                                      animate={{
                                        opacity: 1,
                                        scale: 1,
                                        y: 0,
                                        transition: {
                                          scale: {
                                            type: "spring",
                                            stiffness: 420,
                                            damping: 24,
                                            mass: 0.78,
                                            delay: enterDelay,
                                          },
                                          y: {
                                            type: "spring",
                                            stiffness: 380,
                                            damping: 26,
                                            mass: 0.8,
                                            delay: enterDelay,
                                          },
                                          opacity: {
                                            duration: 0.17,
                                            ease: [0.22, 1, 0.36, 1],
                                            delay:
                                              (filterText.trim()
                                                ? 0
                                                : cityEnterBaseDelay) +
                                              Math.min(index, 11) * 0.014,
                                          },
                                        },
                                      }}
                                      exit={{
                                        opacity: 0,
                                        scale: 0.86,
                                        transition: {
                                          duration: 0.13,
                                          ease: [0.32, 0, 0.67, 0],
                                        },
                                      }}
                                      transition={{
                                        layout: {
                                          type: "spring",
                                          stiffness: 360,
                                          damping: 28,
                                          mass: 0.82,
                                        },
                                      }}
                                    >
                                      <SpotlightCard
                                        theme={themeMode}
                                        spotlightColor={spotlightColor}
                                        intensity={themeMode === "dark" ? 0.1 : 0.28}
                                        borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                                        spotlightSize={150}
                                        softness={0.85}
                                        proximity={40}
                                        className={cn(
                                          "rounded-xl p-0 transition-transform duration-150",
                                          selected &&
                                            "shadow-[0_0_0_1px_color-mix(in_srgb,var(--ring)_42%,var(--glass-border-outer))]"
                                        )}
                                        style={
                                          {
                                            "--spotlight-card-surface": selected
                                              ? themeMode === "dark"
                                                ? "rgba(255, 255, 255, 0.11)"
                                                : "rgba(255, 255, 255, 0.92)"
                                              : "var(--glass-card-surface)",
                                            "--spotlight-card-border":
                                              "var(--glass-card-border)",
                                            "--spotlight-card-rim":
                                              "var(--glass-rim-diagonal)",
                                            "--spotlight-card-sheen":
                                              "var(--glass-surface-sheen)",
                                            "--spotlight-card-shadow": "none",
                                          } as React.CSSProperties
                                        }
                                      >
                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.97 }}
                                          onClick={() => handleSelectCity(item)}
                                          className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors"
                                        >
                                          <span className="flex min-w-0 flex-col">
                                            <span
                                              className={cn(
                                                "truncate text-[12.5px] leading-tight",
                                                selected
                                                  ? "font-semibold text-foreground"
                                                  : "font-medium text-foreground/90"
                                              )}
                                            >
                                              {item.name}
                                            </span>
                                            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-muted-foreground/75">
                                              {subLabel}
                                            </span>
                                          </span>
                                          {selected ? (
                                            <span
                                              className="flex size-4.5 shrink-0 items-center justify-center rounded-full"
                                              style={{
                                                backgroundColor: `color-mix(in srgb, ${spotlightColor} 22%, transparent)`,
                                                color:
                                                  themeMode === "dark"
                                                    ? "rgba(255,255,255,0.95)"
                                                    : "rgba(15,23,42,0.9)",
                                              }}
                                            >
                                              <CheckIcon className="size-2.5 stroke-[2.6]" />
                                            </span>
                                          ) : (
                                            <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground/35 transition-transform duration-150 group-hover:translate-x-0.5" />
                                          )}
                                        </motion.button>
                                      </SpotlightCard>
                                    </motion.div>
                                  )
                                })
                              )}
                            </AnimatePresence>
                          </div>
                        </OverlayScrollbarsComponent>

                        <AnimatePresence>
                          {regionMenuOpen && (
                            <motion.div
                              key="region-glass-dropdown"
                              initial={{
                                opacity: 0,
                                y: -6,
                                scale: 0.97,
                                filter: "blur(4px)",
                              }}
                              animate={{
                                opacity: 1,
                                y: 0,
                                scale: 1,
                                filter: "blur(0px)",
                              }}
                              exit={{
                                opacity: 0,
                                y: -6,
                                scale: 0.97,
                                filter: "blur(4px)",
                              }}
                              transition={{
                                duration: 0.18,
                                ease: [0.22, 1, 0.36, 1],
                              }}
                              className="glass-surface-strong absolute inset-0 z-30 flex flex-col overflow-hidden rounded-xl shadow-xl"
                            >
                              <OverlayScrollbarsComponent
                                defer
                                options={WEATHER_REGION_SCROLLBAR_OPTIONS}
                                className="h-full"
                              >
                                <div className="grid grid-cols-3 gap-1.5 p-2 pr-3">
                                  {REGION_TABS.map((region) => {
                                    const active = activeRegion === region
                                    return (
                                      <SpotlightCard
                                        key={region}
                                        theme={themeMode}
                                        spotlightColor={spotlightColor}
                                        intensity={themeMode === "dark" ? 0.1 : 0.28}
                                        borderGlow={themeMode === "dark" ? 0.36 : 0.48}
                                        spotlightSize={110}
                                        softness={0.85}
                                        proximity={36}
                                        className={cn(
                                          "rounded-lg p-0 transition-transform duration-150 active:scale-[0.96]",
                                          active &&
                                            "shadow-[0_0_0_1px_color-mix(in_srgb,var(--ring)_42%,var(--glass-border-outer))]"
                                        )}
                                        style={
                                          {
                                            "--spotlight-card-surface": active
                                              ? themeMode === "dark"
                                                ? "rgba(255, 255, 255, 0.11)"
                                                : "rgba(255, 255, 255, 0.92)"
                                              : "var(--glass-card-surface)",
                                            "--spotlight-card-border":
                                              "var(--glass-card-border)",
                                            "--spotlight-card-rim":
                                              "var(--glass-rim-diagonal)",
                                            "--spotlight-card-sheen":
                                              "var(--glass-surface-sheen)",
                                            "--spotlight-card-shadow": "none",
                                          } as React.CSSProperties
                                        }
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleSelectRegion(region)
                                          }
                                          className={cn(
                                            "flex w-full items-center justify-center rounded-lg px-2 py-1.5 text-center text-xs transition-colors",
                                            active
                                              ? "font-medium text-foreground"
                                              : "text-foreground/78 hover:text-foreground"
                                          )}
                                        >
                                          <span className="truncate">
                                            {region}
                                          </span>
                                        </button>
                                      </SpotlightCard>
                                    )
                                  })}
                                </div>
                              </OverlayScrollbarsComponent>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                </div>
        </LayoutGroup>
      </MorphSurface>
    </>
  )
}
