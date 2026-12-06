import { useEffect, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import {
  ArrowLeftRightIcon,
  Clock3Icon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  SCHEDULE_MAX_MINUTES,
  SCHEDULE_STEP_MINUTES,
  formatMinutesToTime,
  getScheduleLightDuration,
  getThemePreference,
  getThemeSchedule,
  parseTimeToMinutes,
  resolveThemeMode,
} from "@/lib/theme"
import type {
  ThemeMode,
  ThemePreference,
  ThemeSchedule,
  ThemeSettings,
} from "@/types/startpage"

const POPOVER_MAX_WIDTH = 312
const POPOVER_OFFSET_Y = 44

const ICON_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 30,
  mass: 0.68,
}

const TAB_PILL_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
  mass: 0.78,
}

const ACCORDION_SPRING = {
  type: "spring" as const,
  stiffness: 400,
  damping: 32,
  mass: 0.75,
}

const SLIDER_SPRING = {
  type: "spring" as const,
  stiffness: 620,
  damping: 42,
  mass: 0.42,
}

const RULER_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24] as const

type ManualPreference = "system" | "light" | "dark"
type ActiveThumb = "lightStart" | "darkStart" | null

const MODE_TABS: {
  id: ManualPreference
  label: string
  Icon: typeof SunIcon
}[] = [
  { id: "system", label: "系统", Icon: MonitorIcon },
  { id: "light", label: "浅色", Icon: SunIcon },
  { id: "dark", label: "深色", Icon: MoonIcon },
]

interface ThemeModePopoverProps {
  theme: ThemeSettings
  resolvedMode: ThemeMode
  systemDark: boolean
  spotlightColor: string
  onChangeTheme: (
    updater: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings),
    onSyncCommit?: () => void
  ) => void
}

function PreferenceIcon({
  preference,
  className,
}: {
  preference: ThemePreference
  className?: string
}) {
  if (preference === "system") return <MonitorIcon className={className} />
  if (preference === "light") return <SunIcon className={className} />
  if (preference === "dark") return <MoonIcon className={className} />
  return <Clock3Icon className={className} />
}

function formatFixedDuration(minutes: number): string {
  const safe = Math.min(SCHEDULE_MAX_MINUTES, Math.max(0, Math.round(minutes)))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  return `${String(hours).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m`
}

function snapMinutes(raw: number): number {
  const snapped =
    Math.round(raw / SCHEDULE_STEP_MINUTES) * SCHEDULE_STEP_MINUTES
  return Math.min(SCHEDULE_MAX_MINUTES, Math.max(0, snapped))
}

function resolveNonCollidingValue(
  rawMinutes: number,
  otherMinutes: number,
  prevMinutes: number
): number {
  if (rawMinutes !== otherMinutes) return rawMinutes
  const dir = prevMinutes <= otherMinutes ? -1 : 1
  const candidate = otherMinutes + dir * SCHEDULE_STEP_MINUTES
  if (candidate >= 0 && candidate <= SCHEDULE_MAX_MINUTES) return candidate
  return otherMinutes - dir * SCHEDULE_STEP_MINUTES
}

function DaylightRangeSlider({
  lightMinutes,
  darkMinutes,
  isDark,
  spotlightColor,
  activeThumb,
  onActiveThumbChange,
  onPreviewChange,
  onCommit,
}: {
  lightMinutes: number
  darkMinutes: number
  isDark: boolean
  spotlightColor: string
  activeThumb: ActiveThumb
  onActiveThumbChange: (thumb: ActiveThumb) => void
  onPreviewChange: (nextLight: number, nextDark: number) => void
  onCommit: (nextLight: number, nextDark: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const latestRef = useRef<[number, number]>([lightMinutes, darkMinutes])
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const [swapCount, setSwapCount] = useState(0)
  const [nowMinutes, setNowMinutes] = useState(() => {
    const d = new Date()
    return d.getHours() * 60 + d.getMinutes()
  })

  useEffect(() => {
    latestRef.current = [lightMinutes, darkMinutes]
  }, [lightMinutes, darkMinutes])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date()
      setNowMinutes(d.getHours() * 60 + d.getMinutes())
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  const clientXToMinutes = (clientX: number): number => {
    const track = trackRef.current
    if (!track) return 0
    const rect = track.getBoundingClientRect()
    const ratio = Math.min(
      1,
      Math.max(0, (clientX - rect.left) / Math.max(1, rect.width))
    )
    return snapMinutes(ratio * SCHEDULE_MAX_MINUTES)
  }

  const applyThumbValue = (
    thumb: "lightStart" | "darkStart",
    rawMinutes: number
  ): [number, number] => {
    const [curLight, curDark] = latestRef.current
    if (thumb === "lightStart") {
      const nextLight = resolveNonCollidingValue(rawMinutes, curDark, curLight)
      latestRef.current = [nextLight, curDark]
      return [nextLight, curDark]
    }
    const nextDark = resolveNonCollidingValue(rawMinutes, curLight, curDark)
    latestRef.current = [curLight, nextDark]
    return [curLight, nextDark]
  }

  const startDrag = (
    thumb: "lightStart" | "darkStart",
    event: React.PointerEvent<HTMLElement>
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()

    dragCleanupRef.current?.()

    const captureTarget = event.currentTarget
    const pointerId = event.pointerId
    try {
      captureTarget.setPointerCapture?.(pointerId)
    } catch {
      // Ignore synthetic events without active pointerId
    }

    onActiveThumbChange(thumb)

    let finished = false
    const updateFromClientX = (clientX: number) => {
      const [prevLight, prevDark] = latestRef.current
      const mins = clientXToMinutes(clientX)
      const [nl, nd] = applyThumbValue(thumb, mins)
      if (nl !== prevLight || nd !== prevDark) {
        onPreviewChange(nl, nd)
      }
    }

    updateFromClientX(event.clientX)

    const finishDrag = (shouldCommit: boolean) => {
      if (finished) return
      finished = true
      cleanup()
      onActiveThumbChange(null)
      if (shouldCommit) {
        const [nl, nd] = latestRef.current
        onCommit(nl, nd)
      }
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        finishDrag(true)
        return
      }
      updateFromClientX(e.clientX)
    }

    const onUp = () => finishDrag(true)
    const onBlur = () => finishDrag(true)
    const onVisibility = () => {
      if (document.visibilityState !== "visible") finishDrag(true)
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      window.removeEventListener("blur", onBlur)
      document.removeEventListener("visibilitychange", onVisibility)
      captureTarget.removeEventListener("lostpointercapture", onUp)
      try {
        if (captureTarget.hasPointerCapture?.(pointerId)) {
          captureTarget.releasePointerCapture(pointerId)
        }
      } catch {
        // Ignore if already released
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null
      }
    }

    dragCleanupRef.current = () => finishDrag(false)

    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    window.addEventListener("blur", onBlur)
    document.addEventListener("visibilitychange", onVisibility)
    captureTarget.addEventListener("lostpointercapture", onUp)
  }

  const handleTrackPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    const clickedMins = clientXToMinutes(event.clientX)
    const distLight = Math.abs(clickedMins - lightMinutes)
    const distDark = Math.abs(clickedMins - darkMinutes)
    const targetThumb: "lightStart" | "darkStart" =
      distLight <= distDark ? "lightStart" : "darkStart"
    startDrag(targetThumb, event)
  }

  const handleThumbKeyDown = (
    thumb: "lightStart" | "darkStart",
    event: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    const step = event.shiftKey ? 60 : SCHEDULE_STEP_MINUTES
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? step
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -step
          : 0
    if (delta === 0) return
    event.preventDefault()
    const current = thumb === "lightStart" ? lightMinutes : darkMinutes
    const [nl, nd] = applyThumbValue(thumb, snapMinutes(current + delta))
    onPreviewChange(nl, nd)
    onCommit(nl, nd)
  }

  const handleSwap = () => {
    const [curLight, curDark] = latestRef.current
    setSwapCount((n) => n + 1)
    latestRef.current = [curDark, curLight]
    onPreviewChange(curDark, curLight)
    onCommit(curDark, curLight)
  }

  const lightPct = (lightMinutes / SCHEDULE_MAX_MINUTES) * 100
  const darkPct = (darkMinutes / SCHEDULE_MAX_MINUTES) * 100
  const isWrapped = lightMinutes > darkMinutes
  const nowPct = (nowMinutes / SCHEDULE_MAX_MINUTES) * 100
  const lightDuration = getScheduleLightDuration(lightMinutes, darkMinutes)

  const lightTimeStr = formatMinutesToTime(lightMinutes)
  const darkTimeStr = formatMinutesToTime(darkMinutes)

  const durationText =
    lightDuration === SCHEDULE_MAX_MINUTES
      ? "全天浅色 24h"
      : lightDuration === 0
        ? "全天深色 24h"
        : `浅色 ${formatFixedDuration(lightDuration)}`

  const dayGradient = isDark
    ? "linear-gradient(90deg, rgba(251, 191, 36, 0.86) 0%, rgba(56, 189, 248, 0.88) 52%, rgba(251, 146, 60, 0.86) 100%)"
    : "linear-gradient(90deg, rgba(245, 158, 11, 0.86) 0%, rgba(14, 165, 233, 0.86) 52%, rgba(249, 115, 22, 0.86) 100%)"

  const wrappedLeftGradient = isDark
    ? "linear-gradient(90deg, rgba(56, 189, 248, 0.85) 0%, rgba(251, 146, 60, 0.86) 100%)"
    : "linear-gradient(90deg, rgba(14, 165, 233, 0.84) 0%, rgba(249, 115, 22, 0.86) 100%)"

  const wrappedRightGradient = isDark
    ? "linear-gradient(90deg, rgba(251, 191, 36, 0.86) 0%, rgba(56, 189, 248, 0.85) 100%)"
    : "linear-gradient(90deg, rgba(245, 158, 11, 0.86) 0%, rgba(14, 165, 233, 0.84) 100%)"

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <div
          className={cn(
            "flex w-[72px] shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 transition-[border-color,background-color,box-shadow,transform] duration-150",
            activeThumb === "lightStart"
              ? "scale-[1.03] border-amber-400/60 bg-amber-400/14 shadow-[0_0_12px_-4px_rgba(251,191,36,0.45)]"
              : "border-foreground/[0.08] bg-foreground/[0.03]"
          )}
        >
          <SunIcon className="size-3 shrink-0 text-amber-500 dark:text-amber-300" />
          <div className="flex flex-col">
            <span className="text-[9.5px] leading-[12px] text-muted-foreground/85">
              浅色
            </span>
            <span className="text-xs leading-[15px] font-semibold text-foreground tabular-nums">
              {lightTimeStr}
            </span>
          </div>
        </div>

        <SimpleTooltip
          content="点击交换浅色与深色时段"
          side="top"
          disabled={activeThumb !== null}
        >
          <button
            type="button"
            onClick={handleSwap}
            aria-label="交换浅色与深色时段"
            className="inline-flex w-[106px] shrink-0 items-center justify-center gap-1 rounded-full border border-foreground/[0.09] bg-foreground/[0.04] px-2 py-1 text-[10px] font-medium whitespace-nowrap text-muted-foreground tabular-nums transition-[border-color,background-color,color,transform] duration-150 hover:border-foreground/20 hover:bg-foreground/[0.08] hover:text-foreground active:scale-95"
          >
            <span>{durationText}</span>
            <span
              className="inline-flex shrink-0 items-center justify-center opacity-75 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `rotate(${swapCount * 180}deg)` }}
            >
              <ArrowLeftRightIcon className="size-2.5" />
            </span>
          </button>
        </SimpleTooltip>

        <div
          className={cn(
            "flex w-[72px] shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 transition-[border-color,background-color,box-shadow,transform] duration-150",
            activeThumb === "darkStart"
              ? "scale-[1.03] border-[color-mix(in_srgb,var(--ring)_60%,transparent)] bg-[color-mix(in_srgb,var(--ring)_14%,transparent)]"
              : "border-foreground/[0.08] bg-foreground/[0.03]"
          )}
        >
          <MoonIcon
            className="size-3 shrink-0 text-indigo-500 dark:text-indigo-300"
            style={isDark ? { color: spotlightColor } : undefined}
          />
          <div className="flex flex-col">
            <span className="text-[9.5px] leading-[12px] text-muted-foreground/85">
              深色
            </span>
            <span className="text-xs leading-[15px] font-semibold text-foreground tabular-nums">
              {darkTimeStr}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1 px-4">
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          className="relative flex h-7 cursor-pointer touch-none items-center select-none"
        >
          <div
            className={cn(
              "relative h-2 w-full overflow-hidden rounded-full border",
              isDark
                ? "border-white/[0.08] bg-slate-900/80"
                : "border-slate-900/[0.08] bg-slate-900/[0.09]"
            )}
          >
            {!isWrapped ? (
              <motion.span
                key="schedule-bar-normal"
                initial={false}
                animate={{
                  left: `${lightPct}%`,
                  width: `${Math.max(0, darkPct - lightPct)}%`,
                }}
                transition={SLIDER_SPRING}
                className="absolute inset-y-0 rounded-full"
                style={{ background: dayGradient }}
              />
            ) : (
              <>
                <motion.span
                  key="schedule-bar-wrapped-left"
                  initial={false}
                  animate={{ left: "0%", width: `${darkPct}%` }}
                  transition={SLIDER_SPRING}
                  className="absolute inset-y-0 rounded-r-full"
                  style={{ background: wrappedLeftGradient }}
                />
                <motion.span
                  key="schedule-bar-wrapped-right"
                  initial={false}
                  animate={{
                    left: `${lightPct}%`,
                    width: `${Math.max(0, 100 - lightPct)}%`,
                  }}
                  transition={SLIDER_SPRING}
                  className="absolute inset-y-0 rounded-l-full"
                  style={{ background: wrappedRightGradient }}
                />
              </>
            )}
          </div>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 z-10 h-3.5 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900/80 ring-1 ring-white/90 dark:bg-white dark:ring-0 dark:shadow-[0_0_6px_rgba(255,255,255,0.95)]"
            style={{ left: `${Math.min(99, Math.max(1, nowPct))}%` }}
          />

          <motion.button
            type="button"
            role="slider"
            aria-label="浅色开始时间"
            aria-valuemin={0}
            aria-valuemax={SCHEDULE_MAX_MINUTES}
            aria-valuenow={lightMinutes}
            aria-valuetext={lightTimeStr}
            initial={false}
            animate={{
              left: `${lightPct}%`,
              scale: activeThumb === "lightStart" ? 1.12 : 1,
            }}
            whileHover={{ scale: activeThumb === "lightStart" ? 1.12 : 1.08 }}
            transition={SLIDER_SPRING}
            onPointerDown={(e) => startDrag("lightStart", e)}
            onKeyDown={(e) => handleThumbKeyDown("lightStart", e)}
            className={cn(
              "absolute top-1/2 flex size-5.5 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing",
              activeThumb === "lightStart" ? "z-30" : "z-20"
            )}
            style={{
              backgroundColor: isDark
                ? "rgba(24, 28, 42, 0.96)"
                : "rgba(255, 255, 255, 0.98)",
              borderColor:
                activeThumb === "lightStart"
                  ? "rgba(251, 191, 36, 0.92)"
                  : isDark
                    ? "rgba(251, 191, 36, 0.62)"
                    : "rgba(245, 158, 11, 0.65)",
              boxShadow:
                activeThumb === "lightStart"
                  ? "0 0 0 3px rgba(251, 191, 36, 0.24), 0 4px 12px -2px rgba(0, 0, 0, 0.35)"
                  : "0 2px 8px -2px rgba(0, 0, 0, 0.3)",
            }}
          >
            <SunIcon className="size-3 text-amber-500 dark:text-amber-300" />
          </motion.button>

          <motion.button
            type="button"
            role="slider"
            aria-label="深色开始时间"
            aria-valuemin={0}
            aria-valuemax={SCHEDULE_MAX_MINUTES}
            aria-valuenow={darkMinutes}
            aria-valuetext={darkTimeStr}
            initial={false}
            animate={{
              left: `${darkPct}%`,
              scale: activeThumb === "darkStart" ? 1.12 : 1,
            }}
            whileHover={{ scale: activeThumb === "darkStart" ? 1.12 : 1.08 }}
            transition={SLIDER_SPRING}
            onPointerDown={(e) => startDrag("darkStart", e)}
            onKeyDown={(e) => handleThumbKeyDown("darkStart", e)}
            className={cn(
              "absolute top-1/2 flex size-5.5 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing",
              activeThumb === "darkStart" ? "z-30" : "z-20"
            )}
            style={{
              backgroundColor: isDark
                ? "rgba(24, 28, 42, 0.96)"
                : "rgba(255, 255, 255, 0.98)",
              borderColor:
                activeThumb === "darkStart"
                  ? `color-mix(in srgb, ${spotlightColor} 92%, white)`
                  : `color-mix(in srgb, ${spotlightColor} 64%, transparent)`,
              boxShadow:
                activeThumb === "darkStart"
                  ? `0 0 0 3px color-mix(in srgb, ${spotlightColor} 26%, transparent), 0 4px 12px -2px rgba(0, 0, 0, 0.35)`
                  : "0 2px 8px -2px rgba(0, 0, 0, 0.3)",
            }}
          >
            <MoonIcon
              className="size-3 text-indigo-500 dark:text-indigo-300"
              style={isDark ? { color: spotlightColor } : undefined}
            />
          </motion.button>
        </div>

        <div
          aria-hidden="true"
          className="relative -mt-0.5 flex h-1.5 w-full items-center justify-between"
        >
          {RULER_TICKS.map((hour) => {
            const major = hour % 6 === 0
            return (
              <span
                key={hour}
                className={cn(
                  "rounded-full",
                  major
                    ? "h-1.5 w-px bg-foreground/22"
                    : "h-1 w-px bg-foreground/11"
                )}
              />
            )
          })}
        </div>

        <div className="-mx-2 flex items-center justify-between text-[10px] text-muted-foreground/70 tabular-nums">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      </div>
    </div>
  )
}

export function ThemeModePopover({
  theme,
  resolvedMode,
  systemDark,
  spotlightColor,
  onChangeTheme,
}: ThemeModePopoverProps) {
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const [activeThumb, setActiveThumb] = useState<ActiveThumb>(null)
  const [draftRange, setDraftRange] = useState<[number, number] | null>(null)
  const [animatingAccordion, setAnimatingAccordion] = useState(false)

  const preference = getThemePreference(theme)
  const schedule = getThemeSchedule(theme)
  const isDark = resolvedMode === "dark"
  const isScheduleActive = preference === "schedule"
  const lastManualPrefRef = useRef<ManualPreference>(
    preference === "schedule" ? resolvedMode : preference
  )

  useEffect(() => {
    if (preference !== "schedule") {
      lastManualPrefRef.current = preference
    }
  }, [preference])

  const committedLightMin = parseTimeToMinutes(schedule.lightStart, 7 * 60)
  const committedDarkMin = parseTimeToMinutes(schedule.darkStart, 19 * 60)
  const displayLightMin = draftRange ? draftRange[0] : committedLightMin
  const displayDarkMin = draftRange ? draftRange[1] : committedDarkMin
  const displayLightStr = formatMinutesToTime(displayLightMin)
  const displayDarkStr = formatMinutesToTime(displayDarkMin)
  const displayLightDuration = getScheduleLightDuration(
    displayLightMin,
    displayDarkMin
  )
  const displayWrapped = displayLightMin > displayDarkMin

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) {
      setActiveThumb(null)
      setDraftRange(null)
    }
  }

  const selectPreference = (nextPref: ThemePreference) => {
    if (nextPref !== "schedule") {
      lastManualPrefRef.current = nextPref
      setActiveThumb(null)
      setDraftRange(null)
    }
    onChangeTheme((prev) => {
      const nextSchedule = getThemeSchedule(prev)
      const computedMode = resolveThemeMode(nextPref, nextSchedule, systemDark)
      return {
        ...prev,
        modePreference: nextPref,
        schedule: nextSchedule,
        mode: computedMode,
      }
    })
  }

  const toggleSchedule = () => {
    if (isScheduleActive) {
      selectPreference(lastManualPrefRef.current)
    } else {
      selectPreference("schedule")
    }
  }

  const commitScheduleRange = (nextLightMin: number, nextDarkMin: number) => {
    setDraftRange(null)
    const nextSchedule: ThemeSchedule = {
      lightStart: formatMinutesToTime(nextLightMin),
      darkStart: formatMinutesToTime(nextDarkMin),
    }
    onChangeTheme((prev) => {
      const nextPref = getThemePreference(prev)
      const nextMode = resolveThemeMode(nextPref, nextSchedule, systemDark)
      return {
        ...prev,
        modePreference: nextPref,
        schedule: nextSchedule,
        mode: nextMode,
      }
    })
  }

  const previewResolvedMode = resolveThemeMode(
    "schedule",
    { lightStart: displayLightStr, darkStart: displayDarkStr },
    systemDark
  )

  const scheduleSummaryText = (() => {
    if (!isScheduleActive) {
      return `${schedule.lightStart} 浅色 · ${schedule.darkStart} 深色`
    }
    if (displayLightDuration === SCHEDULE_MAX_MINUTES) {
      return "全天浅色 · 00:00–24:00"
    }
    if (displayLightDuration === 0) {
      return "全天深色 · 24:00–00:00"
    }
    const modeLabel = previewResolvedMode === "dark" ? "当前深色" : "当前浅色"
    return displayWrapped
      ? `${modeLabel} · ${displayLightStr}–次日 ${displayDarkStr}`
      : `${modeLabel} · ${displayLightStr}–${displayDarkStr}`
  })()

  const tooltipLabel =
    preference === "system"
      ? `外观模式：跟随系统（${systemDark ? "深色" : "浅色"}）`
      : preference === "schedule"
        ? `外观模式：定时切换（${schedule.lightStart}–${schedule.darkStart}）`
        : preference === "light"
          ? "外观模式：浅色"
          : "外观模式：深色"

  return (
    <>
      <SimpleTooltip content={tooltipLabel} side="bottom" disabled={open}>
        <button
          type="button"
          data-intro="nav"
          onClick={(e) => {
            setAnchorEl(e.currentTarget)
            setOpen(true)
          }}
          aria-expanded={open}
          aria-label="切换外观模式"
          className="glass-pill group relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={preference}
              initial={{ opacity: 0, rotate: -35, scale: 0.72 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 35, scale: 0.72 }}
              transition={ICON_SPRING}
              className="flex items-center justify-center transition-transform duration-150 group-active:scale-90"
            >
              <PreferenceIcon preference={preference} className="size-4" />
            </motion.span>
          </AnimatePresence>
        </button>
      </SimpleTooltip>

      <MorphSurface
        open={open}
        onOpenChange={handleOpenChange}
        anchorEl={anchorEl}
        placement="anchor-end"
        offsetY={POPOVER_OFFSET_Y}
        maxWidth={POPOVER_MAX_WIDTH}
        targetRadius={18}
        backdrop={false}
        showCloseButton={false}
        isolateViewTransition
        themeMode={resolvedMode}
        collapsedContent={
          <PreferenceIcon
            preference={preference}
            className="size-4 text-foreground/85"
          />
        }
        collapsedClassName="justify-center"
        ariaLabel="外观模式"
        contentClassName="flex flex-col gap-3 p-3.5"
      >
        <span
          aria-hidden="true"
          data-morph-fade
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20 opacity-22 transition-opacity duration-300"
          style={{
            background: `radial-gradient(ellipse 80% 100% at 80% 0%, ${spotlightColor}28 0%, transparent 72%)`,
          }}
        />

        <LayoutGroup id="appearance-mode-popover">
          <div
            data-morph-stagger
            className="flex items-center justify-between gap-2 px-0.5"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <span className="relative flex size-4 items-center justify-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={preference}
                    initial={{
                      opacity: 0,
                      rotate: -38,
                      scale: 0.65,
                      filter: "blur(2px)",
                    }}
                    animate={{
                      opacity: 1,
                      rotate: 0,
                      scale: 1,
                      filter: "blur(0px)",
                    }}
                    exit={{
                      opacity: 0,
                      rotate: 38,
                      scale: 0.65,
                      filter: "blur(2px)",
                    }}
                    transition={ICON_SPRING}
                    className="flex items-center justify-center"
                  >
                    <PreferenceIcon
                      preference={preference}
                      className="size-3.5 text-muted-foreground"
                    />
                  </motion.span>
                </AnimatePresence>
              </span>
              <span>外观模式</span>
            </div>
            <SimpleTooltip content="收起" side="top">
              <button
                type="button"
                onClick={() => handleOpenChange(false)}
                aria-label="收起外观模式面板"
                className="flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            </SimpleTooltip>
          </div>

          <div data-morph-stagger>
            <SpotlightCard
              theme={resolvedMode}
              spotlightColor={spotlightColor}
              intensity={isDark ? 0.13 : 0.36}
              borderGlow={isDark ? 0.52 : 0.65}
              spotlightSize={200}
              softness={0.85}
              proximity={44}
              className="grid grid-cols-3 gap-0.5 rounded-full p-1"
              style={
                {
                  "--spotlight-card-surface": "var(--glass-bg)",
                  "--spotlight-card-border": "var(--glass-border-outer)",
                  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                  "--spotlight-card-shadow": "none",
                } as React.CSSProperties
              }
            >
              {MODE_TABS.map(({ id, label, Icon }) => {
                const selected = preference === id
                return (
                  <motion.button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => selectPreference(id)}
                    className={cn(
                      "relative z-10 flex h-8 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors duration-200",
                      selected
                        ? "text-foreground"
                        : isScheduleActive
                          ? "text-muted-foreground/65 hover:text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {selected && (
                      <motion.span
                        layoutId="appearance-mode-tab-pill"
                        transition={TAB_PILL_SPRING}
                        className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                      />
                    )}
                    <Icon
                      className={cn(
                        "size-3.5 shrink-0 transition-opacity",
                        selected ? "opacity-100" : "opacity-65"
                      )}
                      style={
                        selected && isDark
                          ? { color: spotlightColor }
                          : undefined
                      }
                    />
                    <span>{label}</span>
                  </motion.button>
                )
              })}
            </SpotlightCard>
          </div>

          <div data-morph-stagger>
            <SpotlightCard
              theme={resolvedMode}
              spotlightColor={spotlightColor}
              intensity={isDark ? 0.11 : 0.3}
              borderGlow={isDark ? 0.44 : 0.56}
              spotlightSize={210}
              softness={0.85}
              proximity={44}
              className="rounded-xl p-0 transition-colors duration-200"
              style={
                {
                  "--spotlight-card-surface": isScheduleActive
                    ? isDark
                      ? "color-mix(in srgb, var(--ring) 10%, rgba(255, 255, 255, 0.045))"
                      : "color-mix(in srgb, var(--ring) 8%, rgba(255, 255, 255, 0.82))"
                    : isDark
                      ? "rgba(255, 255, 255, 0.03)"
                      : "rgba(255, 255, 255, 0.52)",
                  "--spotlight-card-border": isScheduleActive
                    ? "color-mix(in srgb, var(--ring) 38%, transparent)"
                    : "var(--glass-card-border)",
                  "--spotlight-card-shadow": "none",
                } as React.CSSProperties
              }
            >
              <div className="relative z-10 flex flex-col p-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isScheduleActive}
                  onClick={toggleSchedule}
                  className="flex w-full items-center justify-between gap-2.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-lg border transition-colors duration-200",
                        isScheduleActive
                          ? "border-transparent text-foreground"
                          : "border-foreground/[0.08] bg-foreground/[0.04] text-muted-foreground"
                      )}
                      style={
                        isScheduleActive
                          ? {
                              backgroundColor: isDark
                                ? "color-mix(in srgb, var(--ring) 20%, rgba(255, 255, 255, 0.04))"
                                : "color-mix(in srgb, var(--ring) 16%, rgba(255, 255, 255, 0.9))",
                              color: isDark ? spotlightColor : undefined,
                            }
                          : undefined
                      }
                    >
                      <Clock3Icon className="size-3.5" />
                    </span>
                    <div className="flex min-w-0 flex-col">
                      <span className="text-xs leading-[16px] font-medium text-foreground">
                        定时切换
                      </span>
                      <span className="truncate text-[10.5px] leading-[15px] text-muted-foreground/85 tabular-nums">
                        {scheduleSummaryText}
                      </span>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200",
                      isScheduleActive
                        ? "border-transparent"
                        : "border-foreground/[0.12] bg-foreground/[0.08]"
                    )}
                    style={
                      isScheduleActive
                        ? {
                            backgroundColor: isDark
                              ? "color-mix(in srgb, var(--ring) 72%, rgba(255, 255, 255, 0.14))"
                              : "color-mix(in srgb, var(--ring) 84%, #0f172a 10%)",
                          }
                        : undefined
                    }
                  >
                    <motion.span
                      layout
                      transition={TAB_PILL_SPRING}
                      className={cn(
                        "block size-3.5 rounded-full bg-white shadow-xs",
                        isScheduleActive ? "ml-auto" : "mr-auto"
                      )}
                    />
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isScheduleActive && (
                    <motion.div
                      key="schedule-slider-panel"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={ACCORDION_SPRING}
                      onAnimationStart={() => setAnimatingAccordion(true)}
                      onAnimationComplete={() => setAnimatingAccordion(false)}
                      className={
                        animatingAccordion
                          ? "overflow-hidden"
                          : "overflow-visible"
                      }
                    >
                      <div className="mt-2.5 border-t border-foreground/[0.08] pt-2.5">
                        <DaylightRangeSlider
                          lightMinutes={displayLightMin}
                          darkMinutes={displayDarkMin}
                          isDark={isDark}
                          spotlightColor={spotlightColor}
                          activeThumb={activeThumb}
                          onActiveThumbChange={setActiveThumb}
                          onPreviewChange={(nl, nd) => setDraftRange([nl, nd])}
                          onCommit={commitScheduleRange}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </SpotlightCard>
          </div>
        </LayoutGroup>
      </MorphSurface>
    </>
  )
}
