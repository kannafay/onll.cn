import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CheckIcon,
  ChevronDownIcon,
  Clock3Icon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  getThemePreference,
  getThemeSchedule,
  resolveThemeMode,
} from "@/lib/theme"
import type {
  ThemeMode,
  ThemePreference,
  ThemeSchedule,
  ThemeSettings,
} from "@/types/startpage"

const POPOVER_MAX_WIDTH = 232
const POPOVER_OFFSET_Y = 44

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))
const MINUTES = Array.from({ length: 12 }, (_, i) =>
  String(i * 5).padStart(2, "0")
)

const TIME_SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "scroll" as const,
    autoHideDelay: 450,
  },
}

const ICON_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 30,
  mass: 0.68,
}

const ACCORDION_SPRING = {
  type: "spring" as const,
  stiffness: 400,
  damping: 32,
  mass: 0.75,
}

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

function splitTime(value: string): [string, string] {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return ["07", "00"]
  const h = String(Math.min(23, Math.max(0, Number(match[1])))).padStart(
    2,
    "0"
  )
  const m = String(Math.min(59, Math.max(0, Number(match[2])))).padStart(
    2,
    "0"
  )
  return [h, m]
}

function GlassTimeWheel({
  value,
  isDark,
  onChange,
}: {
  value: string
  isDark: boolean
  onChange: (next: string) => void
}) {
  const [hour, minute] = splitTime(value)
  const hourListRef = useRef<HTMLDivElement>(null)
  const minuteListRef = useRef<HTMLDivElement>(null)

  const minuteOptions = MINUTES.includes(minute)
    ? MINUTES
    : [...MINUTES, minute].sort()

  useEffect(() => {
    const scrollActive = (container: HTMLDivElement | null) => {
      const activeBtn = container?.querySelector<HTMLElement>(
        '[data-active-time="true"]'
      )
      activeBtn?.scrollIntoView({ block: "nearest", behavior: "instant" })
    }
    scrollActive(hourListRef.current)
    scrollActive(minuteListRef.current)
  }, [value])

  return (
    <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-foreground/[0.08] bg-foreground/[0.025] p-1.5">
      <div className="flex flex-col gap-1">
        <span className="px-1 text-center text-[10px] font-medium text-muted-foreground/75">
          时
        </span>
        <OverlayScrollbarsComponent
          defer
          options={TIME_SCROLLBAR_OPTIONS}
          className="h-32"
        >
          <div ref={hourListRef} className="flex flex-col gap-0.5 pr-1">
            {HOURS.map((h) => {
              const active = h === hour
              return (
                <button
                  key={h}
                  type="button"
                  data-active-time={active || undefined}
                  onClick={() => onChange(`${h}:${minute}`)}
                  className={cn(
                    "flex h-7 w-full items-center justify-center rounded-md text-xs tabular-nums transition-colors duration-150",
                    active
                      ? "font-medium text-foreground"
                      : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
                  )}
                  style={
                    active
                      ? {
                          backgroundColor: isDark
                            ? "color-mix(in srgb, var(--ring) 18%, rgba(255, 255, 255, 0.04))"
                            : "color-mix(in srgb, var(--ring) 14%, rgba(255, 255, 255, 0.9))",
                          boxShadow:
                            "inset 0 0 0 1px color-mix(in srgb, var(--ring) 42%, transparent)",
                        }
                      : undefined
                  }
                >
                  {h}
                </button>
              )
            })}
          </div>
        </OverlayScrollbarsComponent>
      </div>

      <div className="flex flex-col gap-1 border-l border-foreground/[0.07] pl-1.5">
        <span className="px-1 text-center text-[10px] font-medium text-muted-foreground/75">
          分
        </span>
        <OverlayScrollbarsComponent
          defer
          options={TIME_SCROLLBAR_OPTIONS}
          className="h-32"
        >
          <div ref={minuteListRef} className="flex flex-col gap-0.5 pr-1">
            {minuteOptions.map((m) => {
              const active = m === minute
              return (
                <button
                  key={m}
                  type="button"
                  data-active-time={active || undefined}
                  onClick={() => onChange(`${hour}:${m}`)}
                  className={cn(
                    "flex h-7 w-full items-center justify-center rounded-md text-xs tabular-nums transition-colors duration-150",
                    active
                      ? "font-medium text-foreground"
                      : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
                  )}
                  style={
                    active
                      ? {
                          backgroundColor: isDark
                            ? "color-mix(in srgb, var(--ring) 18%, rgba(255, 255, 255, 0.04))"
                            : "color-mix(in srgb, var(--ring) 14%, rgba(255, 255, 255, 0.9))",
                          boxShadow:
                            "inset 0 0 0 1px color-mix(in srgb, var(--ring) 42%, transparent)",
                        }
                      : undefined
                  }
                >
                  {m}
                </button>
              )
            })}
          </div>
        </OverlayScrollbarsComponent>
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
  const [editingField, setEditingField] = useState<
    "lightStart" | "darkStart" | null
  >(null)

  const preference = getThemePreference(theme)
  const schedule = getThemeSchedule(theme)
  const isDark = resolvedMode === "dark"

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) {
      setEditingField(null)
    }
  }

  const selectPreference = (nextPref: ThemePreference) => {
    onChangeTheme(
      (prev) => {
        const nextSchedule = getThemeSchedule(prev)
        const computedMode = resolveThemeMode(nextPref, nextSchedule, systemDark)
        return {
          ...prev,
          modePreference: nextPref,
          schedule: nextSchedule,
          mode: computedMode,
        }
      },
      nextPref === "schedule"
        ? undefined
        : () => {
            setEditingField(null)
            setOpen(false)
          }
    )
  }

  const updateSchedule = (patch: Partial<ThemeSchedule>) => {
    onChangeTheme((prev) => {
      const nextSchedule = {
        ...getThemeSchedule(prev),
        ...patch,
      }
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

  const tooltipLabel =
    preference === "system"
      ? `外观模式：跟随系统（${systemDark ? "深色" : "浅色"}）`
      : preference === "schedule"
        ? `外观模式：跟随时间（${schedule.lightStart}–${schedule.darkStart}）`
        : preference === "light"
          ? "外观模式：浅色"
          : "外观模式：深色"

  const options: {
    id: ThemePreference
    label: string
    hint?: string
    Icon: typeof SunIcon
  }[] = [
    { id: "system", label: "跟随系统", Icon: MonitorIcon },
    { id: "light", label: "浅色", Icon: SunIcon },
    { id: "dark", label: "深色", Icon: MoonIcon },
    {
      id: "schedule",
      label: "跟随时间",
      hint: `${schedule.lightStart}–${schedule.darkStart}`,
      Icon: Clock3Icon,
    },
  ]

  return (
    <>
      <SimpleTooltip content={tooltipLabel} side="bottom" disabled={open}>
        <button
          type="button"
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
        targetRadius={16}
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
        contentClassName="flex flex-col gap-1 p-1.5"
      >
        <span
          aria-hidden="true"
          data-morph-fade
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-16 opacity-22 transition-opacity duration-300"
          style={{
            background: `radial-gradient(ellipse 80% 100% at 80% 0%, ${spotlightColor}28 0%, transparent 72%)`,
          }}
        />

        {options.map(({ id, label, hint, Icon }) => {
          const active = preference === id
          return (
            <div key={id} data-morph-stagger>
              <SpotlightCard
                theme={resolvedMode}
                spotlightColor={spotlightColor}
                intensity={isDark ? 0.14 : 0.36}
                borderGlow={isDark ? 0.56 : 0.65}
                spotlightSize={180}
                softness={0.85}
                proximity={38}
                className="rounded-lg p-0 transition-transform duration-150 active:scale-[0.985]"
                style={
                  {
                    "--spotlight-card-surface": active
                      ? isDark
                        ? "color-mix(in srgb, var(--ring) 14%, rgba(255, 255, 255, 0.04))"
                        : "color-mix(in srgb, var(--ring) 11%, rgba(255, 255, 255, 0.88))"
                      : "transparent",
                    "--spotlight-card-border": active
                      ? "color-mix(in srgb, var(--ring) 46%, transparent)"
                      : "transparent",
                    "--spotlight-card-sheen": active
                      ? "var(--glass-surface-sheen)"
                      : undefined,
                    "--spotlight-card-shadow": "none",
                  } as React.CSSProperties
                }
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => selectPreference(id)}
                  className={cn(
                    "relative z-10 flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs transition-colors duration-150",
                    active
                      ? "font-medium text-foreground"
                      : "text-foreground/82 hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0 transition-colors",
                      active ? "text-foreground" : "text-muted-foreground"
                    )}
                    style={
                      active && isDark ? { color: spotlightColor } : undefined
                    }
                  />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {hint && (
                    <span className="text-[10.5px] font-normal text-muted-foreground/85 tabular-nums">
                      {hint}
                    </span>
                  )}
                  {active && (
                    <CheckIcon
                      className="size-3.5 shrink-0"
                      style={isDark ? { color: spotlightColor } : undefined}
                    />
                  )}
                </button>
              </SpotlightCard>
            </div>
          )
        })}

        <AnimatePresence initial={false}>
          {preference === "schedule" && (
            <motion.div
              key="schedule-time-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={ACCORDION_SPRING}
              className="overflow-hidden"
            >
              <div className="mt-0.5 border-t border-foreground/[0.08] px-0.5 pt-1.5 pb-0.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      {
                        field: "lightStart" as const,
                        label: "浅色",
                        value: schedule.lightStart,
                        Icon: SunIcon,
                      },
                      {
                        field: "darkStart" as const,
                        label: "深色",
                        value: schedule.darkStart,
                        Icon: MoonIcon,
                      },
                    ] as const
                  ).map(({ field, label, value, Icon }) => {
                    const expanded = editingField === field
                    return (
                      <button
                        key={field}
                        type="button"
                        aria-expanded={expanded}
                        aria-label={`${label}开始时间 ${value}`}
                        onClick={() =>
                          setEditingField((prev) =>
                            prev === field ? null : field
                          )
                        }
                        className={cn(
                          "flex flex-col gap-0.5 rounded-lg border px-2 py-1.5 text-left transition-all duration-150",
                          expanded
                            ? "border-[color-mix(in_srgb,var(--ring)_48%,transparent)] bg-foreground/[0.06] shadow-[0_0_0_2px_color-mix(in_srgb,var(--ring)_14%,transparent)]"
                            : "border-foreground/[0.08] bg-foreground/[0.03] hover:border-foreground/[0.16] hover:bg-foreground/[0.055]"
                        )}
                      >
                        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                          <Icon className="size-2.5" />
                          <span>{label}</span>
                        </span>
                        <span className="flex items-center justify-between text-xs font-medium text-foreground tabular-nums">
                          <span>{value}</span>
                          <ChevronDownIcon
                            className={cn(
                              "size-3 text-muted-foreground transition-transform duration-200",
                              expanded && "rotate-180"
                            )}
                          />
                        </span>
                      </button>
                    )
                  })}
                </div>

                <AnimatePresence initial={false}>
                  {editingField && (
                    <motion.div
                      key="time-wheel-drawer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={ACCORDION_SPRING}
                      className="overflow-hidden"
                    >
                      <GlassTimeWheel
                        value={schedule[editingField]}
                        isDark={isDark}
                        onChange={(nextVal) =>
                          updateSchedule({ [editingField]: nextVal })
                        }
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </MorphSurface>
    </>
  )
}
