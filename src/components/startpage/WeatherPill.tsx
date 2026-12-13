import { ToolbarSpotlight } from "@/components/startpage/ThemeControlSpotlight"
import { GlassCloseButton, GlassIconButton } from "@/components/ui/glass-action-button"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react"
import {
  ArrowUpRightIcon,
  ChevronRightIcon,
  CloudDrizzleIcon,
  CloudFogIcon,
  CloudLightningIcon,
  CloudOffIcon,
  CloudRainIcon,
  CloudSnowIcon,
  CloudSunIcon,
  InfoIcon,
  Loader2Icon,
  MoonIcon,
  NavigationIcon,
  RefreshCwIcon,
  SunIcon,
} from "lucide-react"
import { cn } from "cn"
import { WeatherCityPicker, type WeatherCityPickerHandle } from "@/components/startpage/WeatherCityPicker"
import { MorphBody, MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { isWeatherSnapshot } from "@/lib/startpageData"
import { findNearestCity } from "@/data/cities"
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
const FORECAST_DAYS = 5
const EXPANDED_WIDTH = 336
const EXPANDED_OFFSET_Y = 44
const WEATHER_SOURCE = "https://open-meteo.com/"
const WEATHER_LICENSE = "https://creativecommons.org/licenses/by/4.0/"
const updateClock = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

function cityRegion({ name, admin1 }: WeatherCity) {
  return admin1 === name || admin1 === name + "市" ? undefined : admin1
}

function lastUpdate(fetchedAt: number) {
  const date = new Date(fetchedAt)
  if (!Number.isFinite(date.getTime())) return "上次天气"
  const label = date.toDateString() === new Date().toDateString()
    ? updateClock.format(date)
    : `${date.getMonth() + 1}月${date.getDate()}日`
  return `${label} 更新`
}

function WeatherCredit({ fetchedAt }: { fetchedAt?: number }) {
  const linkClass =
    "inline-flex min-h-8 items-center gap-0.5 rounded-md underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
  return (
    <footer
      data-morph-stagger
      className="mt-auto flex min-h-[34px] items-center justify-between gap-1 text-[11px] text-muted-foreground"
    >
      <div className="flex items-center gap-3">
        <SimpleTooltip content="天气数据来自 Open-Meteo，数值已取整">
          <a
            href={WEATHER_SOURCE}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="天气数据来自 Open-Meteo"
            aria-description="数值已取整"
            className={linkClass}
          >
            Open-Meteo
            <ArrowUpRightIcon className="size-3" aria-hidden="true" />
          </a>
        </SimpleTooltip>
        <a
          href={WEATHER_LICENSE}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="天气数据许可 CC BY 4.0"
          className={linkClass}
        >
          CC BY 4.0
        </a>
      </div>
      {fetchedAt !== undefined && <span className="tabular-nums">{lastUpdate(fetchedAt)}</span>}
    </footer>
  )
}

const LIQUID_EASE = [0.16, 1, 0.3, 1] as const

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

function WeatherViewport({ children }: { children: React.ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const stack = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()

  // Measure only the incoming view. Animate its parent so resizing never
  // stretches the city rows or changes their scroll range.
  useLayoutEffect(() => {
    const target = frame.current
    if (!target || !stack.current || reduced) return
    const observer = new ResizeObserver(([entry]) => {
      target.style.height = `${entry.contentRect.height}px`
    })
    observer.observe(stack.current)
    return () => {
      observer.disconnect()
      target.style.height = ""
    }
  }, [reduced])

  return (
    <div
      ref={frame}
      style={{ transition: `height ${VIEW_TRANSITION.duration}s cubic-bezier(${LIQUID_EASE.join(",")})` }}
    >
      <div ref={stack} className="relative">{children}</div>
    </div>
  )
}

function WeatherView({
  ref,
  forecast = false,
  children,
}: {
  ref?: React.Ref<HTMLDivElement>
  forecast?: boolean
  children: React.ReactNode
}) {
  const present = useIsPresent()
  const reduced = useReducedMotion()
  return (
    <motion.div
      ref={ref}
      inert={!present}
      aria-hidden={!present || undefined}
      custom={forecast ? -1 : 1}
      variants={VIEW_SLIDE_VARIANTS}
      initial={reduced ? false : "enter"}
      animate="center"
      exit={reduced ? { opacity: 0 } : "exit"}
      transition={reduced ? { duration: 0 } : VIEW_TRANSITION}
      className={cn(
        "flex max-h-[min(324px,calc(var(--morph-content-limit)-1rem))] flex-col",
        forecast && "h-[324px]"
      )}
    >
      {children}
    </motion.div>
  )
}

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
}

function getWeatherVisual(code: number, isDay = true): WeatherVisual {
  if (code === 0) {
    if (!isDay) {
      return {
        kind: "clear-night",
        label: "晴夜",
        Icon: MoonIcon,
        iconColor: "text-indigo-300 dark:text-indigo-300",
      }
    }
    return {
      kind: "clear-day",
      label: "晴朗",
      Icon: SunIcon,
      iconColor: "text-amber-500 dark:text-amber-300",
    }
  }
  if (code <= 3) {
    return {
      kind: "cloudy",
      label: "多云",
      Icon: CloudSunIcon,
      iconColor: "text-sky-500 dark:text-sky-300",
    }
  }
  if (code === 45 || code === 48) {
    return {
      kind: "fog",
      label: "有雾",
      Icon: CloudFogIcon,
      iconColor: "text-slate-500 dark:text-slate-300",
    }
  }
  if (code >= 51 && code <= 57) {
    return {
      kind: "rain",
      label: "毛毛雨",
      Icon: CloudDrizzleIcon,
      iconColor: "text-blue-500 dark:text-sky-300",
    }
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      kind: "rain",
      label: "降雨",
      Icon: CloudRainIcon,
      iconColor: "text-blue-600 dark:text-blue-300",
    }
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      kind: "snow",
      label: "降雪",
      Icon: CloudSnowIcon,
      iconColor: "text-cyan-500 dark:text-cyan-200",
    }
  }
  if (code >= 95) {
    return {
      kind: "thunder",
      label: "雷阵雨",
      Icon: CloudLightningIcon,
      iconColor: "text-violet-500 dark:text-violet-300",
    }
  }
  return {
    kind: "cloudy",
    label: "阴天",
    Icon: CloudSunIcon,
    iconColor: "text-slate-500 dark:text-slate-300",
  }
}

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

function CurrentWeather({
  snapshot,
  visual,
  themeMode,
}: {
  snapshot: WeatherSnapshot
  visual: WeatherVisual
  themeMode: ThemeMode
}) {
  return (
    <div data-morph-stagger className="flex min-h-[54px] grow items-center justify-between gap-1 whitespace-nowrap">
      <div className="-ml-1 flex items-center gap-2 max-[359px]:gap-1">
        <div className="flex items-center max-[359px]:-ml-1">
          <WeatherHeroArt kind={visual.kind} themeMode={themeMode} />
          <div className="relative flex items-center overflow-y-clip">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${snapshot.city.name}-${snapshot.temperature}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={ICON_SPRING}
                className="inline-flex items-start text-[2.375rem] leading-none font-light tracking-[-0.045em] tabular-nums max-[359px]:text-[2rem]"
              >
                {snapshot.temperature}
                <span className="mt-0.5 text-[0.6em] tracking-normal">°</span>
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[13px] font-medium">{visual.label}</div>
          <div className="text-[11px] text-muted-foreground">体感 {snapshot.apparentTemperature}°C</div>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-xs tabular-nums max-[359px]:gap-x-2">
        <dt className="text-muted-foreground">湿度</dt>
        <dd className="text-right">{snapshot.humidity}%</dd>
        <dt className="text-muted-foreground">风速</dt>
        <dd className="text-right">{snapshot.windSpeed} km/h</dd>
      </dl>
    </div>
  )
}

function WeatherForecast({ days }: { days: WeatherSnapshot["daily"] }) {
  if (!days.length) return null
  // The endpoints share one temperature scale across all forecast days.
  const low = Math.min(...days.map((day) => day.tempMin))
  const high = Math.max(...days.map((day) => day.tempMax))
  const position = (value: number) => high === low ? 0.5 : (value - low) / (high - low)

  return (
    <ul aria-label="天气预报" data-morph-fade className="grid grow-[2.5] auto-rows-fr border-y border-foreground/10 py-1.5">
      {days.map((day, index) => {
        const { Icon, iconColor, label } = getWeatherVisual(day.weatherCode)
        return (
          <li
            key={day.date}
            data-morph-stagger
            className="grid min-h-6 grid-cols-[2rem_1rem_3.25rem_2rem_1fr_2rem] items-center gap-2 text-[13px] whitespace-nowrap tabular-nums max-[359px]:gap-1.5"
          >
            <span>{formatDayLabel(day.date, index)}</span>
            <Icon className={cn("size-4", iconColor)} aria-hidden="true" />
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right text-muted-foreground">
              <span className="sr-only">最低</span>{day.tempMin}°
            </span>
            <span aria-hidden="true" className="relative h-1 rounded-full bg-foreground/10">
              <span
                className="absolute inset-y-0 rounded-full bg-sky-600/75 transition-[left,right] duration-300 motion-reduce:transition-none dark:bg-sky-200/80"
                style={{
                  left: `calc((100% - 4px) * ${position(day.tempMin)})`,
                  right: `calc((100% - 4px) * ${1 - position(day.tempMax)})`,
                }}
              />
            </span>
            <span className="text-right font-medium">
              <span className="sr-only">最高</span>{day.tempMax}°
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function formatDayLabel(isoDate: string, index: number): string {
  if (index === 0) return "今天"
  if (index === 1) return "明天"
  const date = new Date(`${isoDate}T00:00:00`)
  return new Intl.DateTimeFormat("zh-CN", { weekday: "short" }).format(date)
}

async function requestWeather(
  targetCity: WeatherCity,
  signal: AbortSignal
): Promise<WeatherSnapshot> {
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
  url.searchParams.set("forecast_days", String(FORECAST_DAYS))
  url.searchParams.set("timezone", "auto")

  const response = await fetch(url.toString(), { signal })
  if (!response.ok) throw new Error("天气接口暂时不可用")
  const data = await response.json()

  const snapshot = {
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
  if (!isWeatherSnapshot(snapshot)) throw new Error("天气数据不完整")
  return snapshot
}

export function WeatherPill({
  city,
  snapshot: cached,
  themeMode,
  spotlightColor,
  onChangeCity,
  onUpdateSnapshot,
}: WeatherPillProps) {
  const [expanded, setExpanded] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [view, setView] = useState<"weather" | "picker">("weather")
  const [request, setRequest] = useState<{
    city: WeatherCity
    snapshot: WeatherSnapshot | null
    status: "refresh" | "failed"
  } | null>(() =>
    // Refresh shorter forecasts once on startup, keeping the cached weather offline.
    cached && cached.daily.length < FORECAST_DAYS
      ? { city, snapshot: cached, status: "refresh" }
      : null
  )
  const [error, setError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const picker = useRef<WeatherCityPickerHandle>(null)
  const cityButton = useRef<HTMLButtonElement>(null)
  const locationRequest = useRef<symbol | null>(null)
  const restoreCityFocus = useRef(false)

  const snapshot =
    cached &&
    cached.city.name === city.name &&
    Math.abs(cached.city.latitude - city.latitude) < 0.01 &&
    Math.abs(cached.city.longitude - city.longitude) < 0.01
      ? cached
      : null
  const status =
    request?.city === city && request.snapshot === snapshot ? request.status : null
  const failed = status === "failed"
  const isUpdatingCity = status === "refresh" || (!snapshot && !failed)
  const weatherMeta = getWeatherVisual(
    snapshot?.weatherCode ?? 0,
    snapshot?.isDay ?? true
  )
  const CurrentIcon = weatherMeta.Icon
  const regionName = cityRegion(city)

  const setCardOpen = (open: boolean) => {
    if (!open) {
      locationRequest.current = null
      setLocating(false)
    }
    setExpanded(open)
  }
  const closeCard = () => setCardOpen(false)
  const resetCard = () => {
    setAnchorEl(null)
    setView("weather")
    setError(null)
  }

  const returnToWeather = () => {
    locationRequest.current = null
    setLocating(false)
    setError(null)
    restoreCityFocus.current = true
    setView("weather")
  }

  useLayoutEffect(() => {
    if (view === "weather" && expanded && restoreCityFocus.current) {
      restoreCityFocus.current = false
      cityButton.current?.focus({ preventScroll: true })
    }
  }, [view, expanded])

  useEffect(() => {
    return () => { locationRequest.current = null }
  }, [])

  useEffect(() => {
    const now = Date.now()
    const expiresAt = status === "failed"
      ? now + CACHE_TTL_MS
      : Math.min(now, snapshot?.fetchedAt ?? 0) + CACHE_TTL_MS
    if (status !== "refresh" && expiresAt > now) {
      const refresh = () => {
        if (!document.hidden) setRequest({ city, snapshot, status: "refresh" })
      }
      const resume = () => {
        if (Date.now() >= expiresAt) refresh()
      }
      const timer = window.setTimeout(refresh, expiresAt - now)
      document.addEventListener("visibilitychange", resume)
      if (status === "failed") window.addEventListener("online", refresh)
      return () => {
        window.clearTimeout(timer)
        document.removeEventListener("visibilitychange", resume)
        window.removeEventListener("online", refresh)
      }
    }

    const controller = new AbortController()
    requestWeather(city, controller.signal)
      .then((nextSnapshot) => {
        if (!controller.signal.aborted) {
          onUpdateSnapshot(nextSnapshot)
          setRequest(null)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRequest({ city, snapshot, status: "failed" })
        }
      })

    return () => controller.abort()
  }, [city, snapshot, status, onUpdateSnapshot])

  const handleSelectCity = (target: WeatherCity) => {
    setRequest(null)
    onChangeCity(target)
    returnToWeather()
  }

  const handleLocate = () => {
    if (!navigator.geolocation) {
      setError("当前浏览器不支持地理定位")
      return
    }
    // A late location result must not replace a manual choice.
    const requestId = Symbol()
    locationRequest.current = requestId
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (locationRequest.current !== requestId) return
        const matched = findNearestCity(
          pos.coords.latitude,
          pos.coords.longitude
        )
        handleSelectCity(matched)
      },
      (failure) => {
        if (locationRequest.current !== requestId) return
        setError(failure.code === 1 ? "没有定位权限，请手动选择城市" : "定位失败，请重试或手动选择城市")
        setLocating(false)
      },
      { timeout: 8000 }
    )
  }

  const iconKey = snapshot ? `code-${snapshot.weatherCode}` : failed ? "offline" : "loading"

  const pillLabel = (
    <span className="flex min-w-0 items-center gap-1 whitespace-nowrap min-[390px]:gap-1.5 sm:gap-2">
      <span
        className={cn(
          "relative flex size-3.5 shrink-0 items-center justify-center",
          snapshot
            ? "max-[344px]:hidden"
            : "max-[344px]:order-last max-[344px]:w-[2.875em]"
        )}
      >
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
            {failed && !snapshot ? (
              <CloudOffIcon className="size-3.5 text-muted-foreground" />
            ) : isUpdatingCity && !snapshot ? (
              <Loader2Icon className="size-3.5 animate-spin text-muted-foreground" />
            ) : (
              <CurrentIcon className={cn("size-3.5", weatherMeta.iconColor)} />
            )}
          </motion.span>
        </AnimatePresence>
      </span>

      <span className="min-w-0 max-w-20 truncate">{city.name}</span>

      {/* Reserve room for a signed temperature and, on wider screens, the forecast.
          Keep the source link in place while weather loads. */}
      <span
        className={cn(
          "relative inline-flex w-[2.875em] shrink-0 items-center justify-center sm:w-[6.5em]",
          !snapshot && "max-[344px]:hidden"
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {snapshot ? (
            <motion.span
              key="weather-meta"
              initial={{ opacity: 0, x: -6, filter: "blur(4px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2"
            >
              <span className="font-semibold tabular-nums">
                {snapshot.temperature}°C
              </span>
              <span className="toolbar-secondary-label hidden text-muted-foreground sm:inline">
                {weatherMeta.label}
              </span>
            </motion.span>
          ) : (
            <motion.span
              key="weather-status"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-muted-foreground"
            >
              {failed ? "暂缺" : "…"}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </span>
  )

  return (
    <>
      <div data-intro="nav" className="inline-flex min-w-0 items-center gap-0.5">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={(e) => {
            setAnchorEl(e.currentTarget)
            setExpanded(true)
          }}
          data-morph-trigger
          aria-expanded={expanded}
          aria-label={`查看 ${city.name} 天气详情`}
          aria-description={failed ? "天气获取失败" : undefined}
          className="glass-pill inline-flex h-9 min-w-0 items-center rounded-full px-1.5 text-xs font-medium text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring min-[390px]:px-2.5 sm:px-3.5"
        >
          <ToolbarSpotlight theme={themeMode} color={spotlightColor} />
          {pillLabel}
        </motion.button>
        <SimpleTooltip content="天气数据来自 Open-Meteo" side="bottom">
          <a
            href={WEATHER_SOURCE}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="天气数据来自 Open-Meteo"
            inert={!!anchorEl}
            className={cn(
              "pointer-events-auto inline-flex h-9 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-[color,opacity] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
              anchorEl && "pointer-events-none opacity-0"
            )}
          >
            <InfoIcon className="size-3.5" aria-hidden="true" />
          </a>
        </SimpleTooltip>
      </div>

      <MorphSurface
        open={expanded}
        onOpenChange={setCardOpen}
        onEscape={view === "picker" ? () => picker.current?.escape() : undefined}
        onClosed={resetCard}
        anchorEl={anchorEl}
        placement="anchor-start"
        offsetY={EXPANDED_OFFSET_Y}
        maxWidth={EXPANDED_WIDTH}
        backdrop={false}
        showCloseButton={false}
        themeMode={themeMode}
        collapsedContent={pillLabel}
        collapsedClassName="px-2.5 text-xs font-medium text-foreground sm:px-3.5"
        ariaLabel={`${city.name} 天气详情`}
        contentClassName="pt-3 pb-1"
      >
        <WeatherViewport>
          <AnimatePresence
            mode="popLayout"
            initial={false}
            custom={view === "picker" ? 1 : -1}
          >
            {view === "weather" ? (
              <WeatherView key="weather-view" forecast>
                <div
                  data-morph-stagger
                  className="mx-4 flex shrink-0 items-center justify-between gap-2"
                >
                  <SimpleTooltip content="点击切换城市" side="top">
                    <button
                      type="button"
                      aria-label={`切换城市，当前${city.name}`}
                      ref={cityButton}
                      onClick={() => setView("picker")}
                      className="group -mx-1.5 inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-[15px] font-semibold transition-colors hover:bg-foreground/[0.06]"
                    >
                      <span className="max-w-[75%] shrink-0 truncate">{city.name}</span>
                      {regionName && (
                        <span className="truncate text-xs font-normal text-muted-foreground">
                          {regionName}
                        </span>
                      )}
                      <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground motion-safe:transition-[translate,color] group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </button>
                  </SimpleTooltip>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <SimpleTooltip content="定位当前位置" side="top">
                      <GlassIconButton
                        onClick={handleLocate}
                        disabled={locating}
                        aria-label="定位当前位置"
                      >
                        {locating ? (
                          <Loader2Icon className="animate-spin" />
                        ) : (
                          <NavigationIcon />
                        )}
                      </GlassIconButton>
                    </SimpleTooltip>
                    <SimpleTooltip content="刷新天气" side="top">
                      <GlassIconButton
                        onClick={() => {
                          setError(null)
                          setRequest({ city, snapshot, status: "refresh" })
                        }}
                        disabled={isUpdatingCity}
                        aria-label="刷新天气"
                      >
                        <RefreshCwIcon
                          className={
                            isUpdatingCity ? "animate-spin" : undefined
                          }
                        />
                      </GlassIconButton>
                    </SimpleTooltip>
                    <SimpleTooltip content="收起" side="top">
                      <GlassCloseButton
                        onClick={closeCard}
                        aria-label="收起天气卡片"
                      />
                    </SimpleTooltip>
                  </div>
                </div>

                <MorphBody className="min-h-full px-4">
                  {(error || (failed && snapshot)) && (
                    <p role="alert" className="mt-2 text-xs text-destructive">
                      {error ?? "刷新失败，显示上次天气"}
                    </p>
                  )}
                  {snapshot ? (
                    <div className={cn("flex grow flex-col transition-opacity duration-300", isUpdatingCity && "opacity-65")}>
                      <CurrentWeather snapshot={snapshot} visual={weatherMeta} themeMode={themeMode} />
                      <WeatherForecast days={snapshot.daily} />
                    </div>
                  ) : (
                    <div data-morph-stagger className="flex grow flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                      {failed ? (
                        <>
                          <CloudOffIcon className="size-6" />
                          <span role="alert">天气获取失败，请稍后重试</span>
                        </>
                      ) : (
                        <>
                          <Loader2Icon className="size-5 animate-spin" />
                          <span>加载天气中…</span>
                        </>
                      )}
                    </div>
                  )}
                  <WeatherCredit fetchedAt={snapshot?.fetchedAt} />
                </MorphBody>
              </WeatherView>
            ) : (
              <WeatherView key="picker-view">
                <WeatherCityPicker
                  ref={picker}
                  city={city}
                  themeMode={themeMode}
                  spotlightColor={spotlightColor}
                  locating={locating}
                  error={error}
                  onDismissError={() => setError(null)}
                  onLocate={handleLocate}
                  onSelect={handleSelectCity}
                  onBack={returnToWeather}
                  onClose={closeCard}
                />
              </WeatherView>
            )}
          </AnimatePresence>
        </WeatherViewport>
      </MorphSurface>
    </>
  )
}
