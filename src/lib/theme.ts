import type {
  ThemeMode,
  ThemePreference,
  ThemeSchedule,
  ThemeSettings,
} from "@/types/startpage"

export const DEFAULT_THEME_SCHEDULE: ThemeSchedule = {
  lightStart: "07:00",
  darkStart: "19:00",
}

export const SCHEDULE_STEP_MINUTES = 15
export const SCHEDULE_MAX_MINUTES = 24 * 60

export function parseTimeToMinutes(value: string, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return fallback
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return fallback
  }
  if (hours === 24 && minutes === 0) return SCHEDULE_MAX_MINUTES
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return fallback
  }
  return hours * 60 + minutes
}

export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.min(
    SCHEDULE_MAX_MINUTES,
    Math.max(0, Math.round(totalMinutes))
  )
  if (clamped === SCHEDULE_MAX_MINUTES) return "24:00"
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

export function getScheduleLightDuration(
  lightMinutes: number,
  darkMinutes: number
): number {
  if (lightMinutes === darkMinutes) return 0
  if (lightMinutes < darkMinutes) return darkMinutes - lightMinutes
  return SCHEDULE_MAX_MINUTES - lightMinutes + darkMinutes
}

export function formatScheduleDuration(minutes: number): string {
  const safe = Math.min(SCHEDULE_MAX_MINUTES, Math.max(0, Math.round(minutes)))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  if (mins === 0) return `${hours}h`
  if (hours === 0) return `${mins}m`
  return `${hours}h ${mins}m`
}

export function normalizeScheduleMinutes(
  rawLight: number,
  rawDark: number
): [number, number] {
  const light = Math.min(SCHEDULE_MAX_MINUTES, Math.max(0, Math.round(rawLight)))
  let dark = Math.min(SCHEDULE_MAX_MINUTES, Math.max(0, Math.round(rawDark)))
  if (light === dark) {
    dark =
      light + SCHEDULE_STEP_MINUTES <= SCHEDULE_MAX_MINUTES
        ? light + SCHEDULE_STEP_MINUTES
        : light - SCHEDULE_STEP_MINUTES
  }
  return [light, dark]
}

export function normalizeThemeSchedule(schedule: ThemeSchedule): ThemeSchedule {
  const rawLight = parseTimeToMinutes(schedule.lightStart, 7 * 60)
  const rawDark = parseTimeToMinutes(schedule.darkStart, 19 * 60)
  const [light, dark] = normalizeScheduleMinutes(rawLight, rawDark)
  return {
    lightStart: formatMinutesToTime(light),
    darkStart: formatMinutesToTime(dark),
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined") return true
  return (
    window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true
  )
}

export function getThemePreference(theme: ThemeSettings): ThemePreference {
  if (
    theme.modePreference === "system" ||
    theme.modePreference === "light" ||
    theme.modePreference === "dark" ||
    theme.modePreference === "schedule"
  ) {
    return theme.modePreference
  }
  return theme.mode === "light" ? "light" : "dark"
}

export function getThemeSchedule(theme: ThemeSettings): ThemeSchedule {
  return normalizeThemeSchedule({
    lightStart:
      theme.schedule?.lightStart || DEFAULT_THEME_SCHEDULE.lightStart,
    darkStart: theme.schedule?.darkStart || DEFAULT_THEME_SCHEDULE.darkStart,
  })
}

export function resolveThemeMode(
  preference: ThemePreference,
  schedule: ThemeSchedule,
  systemDark: boolean,
  now: Date = new Date()
): ThemeMode {
  if (preference === "light") return "light"
  if (preference === "dark") return "dark"
  if (preference === "system") return systemDark ? "dark" : "light"

  const lightMin = parseTimeToMinutes(schedule.lightStart, 7 * 60)
  const darkMin = parseTimeToMinutes(schedule.darkStart, 19 * 60)
  const nowMin = now.getHours() * 60 + now.getMinutes()

  if (lightMin === darkMin) return "dark"
  if (lightMin < darkMin) {
    return nowMin >= lightMin && nowMin < darkMin ? "light" : "dark"
  }
  return nowMin >= lightMin || nowMin < darkMin ? "light" : "dark"
}
