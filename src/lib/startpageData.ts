import {
  BACKGROUND_STYLES,
  DEFAULT_THEME,
  SEARCH_ENGINES,
} from "@/data/presets"
import {
  normalizeCustomBackground,
  readBackgroundImage,
} from "@/lib/customBackground"
import {
  getSystemPrefersDark,
  getThemePreference,
  getThemeSchedule,
  parseTimeToMinutes,
  resolveThemeMode,
} from "@/lib/theme"
import { looksLikeUrl } from "@/lib/url"
import type {
  BookmarkGroup,
  BookmarkItem,
  ExportBundle,
  NoteItem,
  ThemeSettings,
  TodoItem,
  WeatherCity,
  WeatherSnapshot,
} from "@/types/startpage"

export type BackupData = Partial<Omit<ExportBundle, "version" | "exportedAt">>

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("数据格式不正确")
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== ""
}

function optionalString(value: unknown) {
  return value === undefined || typeof value === "string"
}

function inRange(value: unknown, min: number, max: number) {
  return typeof value === "number" && value >= min && value <= max
}

function collection<T>(valid: (item: Record<string, unknown>) => boolean) {
  return (input: unknown): T[] => {
    check(Array.isArray(input))
    const ids = new Set<string>()
    for (const item of input) {
      check(record(item) && text(item.id) && !ids.has(item.id) && valid(item))
      ids.add(item.id)
    }
    return input as T[]
  }
}

const groupList = collection<BookmarkGroup>(
  (g) => g.id !== "all" && text(g.name) && optionalString(g.icon)
)

export function readGroups(value: unknown) {
  const groups = groupList(value)
  check(groups.length)
  return groups
}

export const readBookmarks = collection<BookmarkItem>(
  (b) =>
    text(b.groupId) &&
    text(b.title) &&
    text(b.url) &&
    /^https?:\/\//i.test(b.url) &&
    looksLikeUrl(b.url) &&
    optionalString(b.description) &&
    optionalString(b.icon) &&
    optionalString(b.iconColor)
)

export const readTodos = collection<TodoItem>(
  (t) =>
    text(t.text) &&
    typeof t.done === "boolean" &&
    inRange(t.createdAt, 0, 8.64e15)
)

export const readNotes = collection<NoteItem>(
  (n) =>
    typeof n.title === "string" &&
    typeof n.content === "string" &&
    inRange(n.updatedAt, 0, 8.64e15)
)

export function readEngine(value: unknown): string {
  check(text(value) && SEARCH_ENGINES.some((engine) => engine.id === value))
  return value
}

function isCity(value: unknown): value is WeatherCity {
  return (
    record(value) &&
    text(value.name) &&
    optionalString(value.admin1) &&
    optionalString(value.country) &&
    inRange(value.latitude, -90, 90) &&
    inRange(value.longitude, -180, 180)
  )
}

export function readCity(value: unknown) {
  check(isCity(value))
  return value
}

export function isWeatherSnapshot(value: unknown): value is WeatherSnapshot {
  return (
    record(value) &&
    isCity(value.city) &&
    typeof value.isDay === "boolean" &&
    [
      value.temperature,
      value.apparentTemperature,
      value.humidity,
      value.windSpeed,
      value.weatherCode,
      value.fetchedAt,
    ].every(Number.isFinite) &&
    Array.isArray(value.daily) &&
    value.daily.every(
      (day) =>
        record(day) &&
        text(day.date) &&
        Number.isFinite(Date.parse(`${day.date}T00:00:00`)) &&
        [day.tempMin, day.tempMax, day.weatherCode].every(Number.isFinite)
    )
  )
}

export function readWeatherCache(value: unknown) {
  check(value === null || isWeatherSnapshot(value))
  return value
}

// The bootstrap script and React must resolve the same mode before first paint.
// Older v1 backups can contain just a subset of the current theme fields.
export function readTheme(value: unknown): ThemeSettings {
  check(
    record(value) &&
      Object.keys(value).some((key) => Object.hasOwn(DEFAULT_THEME, key))
  )
  const theme = { ...DEFAULT_THEME, ...value } as ThemeSettings
  check(
    ["dark", "light"].includes(theme.mode) &&
      text(theme.modePreference) &&
      ["dark", "light", "schedule", "system"].includes(theme.modePreference) &&
      BACKGROUND_STYLES.some(({ id }) => id === theme.backgroundType) &&
      ["subtle", "soft", "vivid"].includes(theme.auroraIntensity) &&
      inRange(theme.pointerStrength, 0, 100) &&
      typeof theme.showSeconds === "boolean" &&
      typeof theme.auroraPaused === "boolean" &&
      [
        theme.colorPresetId,
        theme.auroraPresetId,
        theme.colorBendsPresetId,
        theme.dotGridPresetId,
        theme.gradientAsciiPresetId,
      ].every(optionalString)
  )
  if (value.schedule !== undefined) {
    const schedule = value.schedule
    check(
      record(schedule) &&
        [schedule.lightStart, schedule.darkStart].every(
          (time) => text(time) && parseTimeToMinutes(time, -1) !== -1
        )
    )
  }
  if (value.pausedTime !== undefined) {
    check(
      record(value.pausedTime) &&
        Object.values(value.pausedTime).every(Number.isFinite)
    )
  }
  if (value.customBackground !== undefined) {
    const bg = value.customBackground
    check(
      record(bg) &&
        optionalString(bg.fileName) &&
        [
          bg.posX,
          bg.posY,
          bg.scale,
          bg.blur,
          bg.overlay,
          bg.opacity,
          bg.sizeBytes,
          bg.naturalWidth,
          bg.naturalHeight,
        ].every((n) => n === undefined || Number.isFinite(n))
    )
    theme.customBackground = normalizeCustomBackground(theme.customBackground)
    check(bg.fit === undefined || bg.fit === theme.customBackground.fit)
  }
  if (!value.modePreference) theme.modePreference = theme.mode
  if (!value.colorPresetId && text(value.colorBendsPresetId))
    theme.colorPresetId = value.colorBendsPresetId
  else if (!value.colorPresetId && text(value.auroraPresetId))
    theme.colorPresetId = value.auroraPresetId
  theme.mode = resolveThemeMode(
    getThemePreference(theme),
    getThemeSchedule(theme),
    getSystemPrefersDark()
  )
  return theme
}

export function hasValidGroups(
  groups: BookmarkGroup[],
  bookmarks: BookmarkItem[]
) {
  const ids = new Set(groups.map((group) => group.id))
  return ids.size > 0 && bookmarks.every((item) => ids.has(item.groupId))
}

export async function readBackup(input: unknown): Promise<BackupData> {
  check(record(input) && input.version === 1)
  const data: BackupData = {}
  if (input.groups !== undefined) data.groups = readGroups(input.groups)
  if (input.bookmarks !== undefined)
    data.bookmarks = readBookmarks(input.bookmarks)
  if (input.notes !== undefined) data.notes = readNotes(input.notes)
  if (input.todos !== undefined) data.todos = readTodos(input.todos)
  if (input.engineId !== undefined) data.engineId = readEngine(input.engineId)
  if (input.weatherCity !== undefined)
    data.weatherCity = readCity(input.weatherCity)
  if (input.theme !== undefined) {
    const theme = readTheme(input.theme)
    const image = input.customBackgroundImage
    if (image !== undefined && image !== null) {
      check(text(image))
      const size = await readBackgroundImage(image)
      data.customBackgroundImage = image
      theme.customBackground = {
        ...normalizeCustomBackground(theme.customBackground),
        ...size,
      }
    } else if (
      image === null ||
      theme.backgroundType === "custom-image" ||
      theme.customBackground?.fileName
    ) {
      // Old backups stored the file name but not the file. Never pair it with
      // a different image that happens to be on this device.
      data.customBackgroundImage = null
      theme.customBackground = DEFAULT_THEME.customBackground
      if (theme.backgroundType === "custom-image")
        theme.backgroundType = DEFAULT_THEME.backgroundType
    }
    data.theme = theme
  } else {
    check(input.customBackgroundImage === undefined)
  }
  check(Object.keys(data).length)
  return data
}
