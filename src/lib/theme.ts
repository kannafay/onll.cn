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

function parseTimeToMinutes(value: string, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return fallback
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return fallback
  }
  return hours * 60 + minutes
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
  return {
    lightStart:
      theme.schedule?.lightStart || DEFAULT_THEME_SCHEDULE.lightStart,
    darkStart: theme.schedule?.darkStart || DEFAULT_THEME_SCHEDULE.darkStart,
  }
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
