export type ThemeMode = "dark" | "light"
export type ThemePreference = "system" | "light" | "dark" | "schedule"
export type AuroraIntensity = "subtle" | "soft" | "vivid"
export type BackgroundType =
  | "color-bends"
  | "aurora"
  | "dot-grid"
  | "gradient-ascii"

export interface ThemeSchedule {
  lightStart: string
  darkStart: string
}

export interface BackgroundColorPreset {
  id: string
  name: string
  darkStops: string[]
  lightStops: string[]
  spotlight: string
  swatch: string
}

export type AuroraPreset = BackgroundColorPreset

export interface BackgroundStyleOption {
  id: BackgroundType
  name: string
  subtitle: string
  description: string
}

export interface ThemeSettings {
  mode: ThemeMode
  modePreference?: ThemePreference
  schedule?: ThemeSchedule
  backgroundType?: BackgroundType
  auroraPresetId: string
  colorBendsPresetId?: string
  dotGridPresetId?: string
  gradientAsciiPresetId?: string
  auroraIntensity: AuroraIntensity
  pointerStrength?: number
  showSeconds: boolean
  auroraPaused: boolean
  pausedTime?: Partial<Record<BackgroundType, number>>
}

export interface SearchEngine {
  id: string
  name: string
  urlTemplate: string
  placeholder: string
  accent: string
  badge: string
}

export interface BookmarkGroup {
  id: string
  name: string
  icon?: string
}

export interface BookmarkItem {
  id: string
  groupId: string
  title: string
  url: string
  description?: string
  icon?: string
  iconColor?: string
}

export interface TodoItem {
  id: string
  text: string
  done: boolean
  createdAt: number
}

export interface NoteItem {
  id: string
  title: string
  content: string
  updatedAt: number
}

export interface WeatherCity {
  name: string
  admin1?: string
  country?: string
  latitude: number
  longitude: number
}

export interface DailyForecast {
  date: string
  weatherCode: number
  tempMax: number
  tempMin: number
}

export interface WeatherSnapshot {
  city: WeatherCity
  temperature: number
  apparentTemperature: number
  humidity: number
  windSpeed: number
  weatherCode: number
  isDay: boolean
  daily: DailyForecast[]
  fetchedAt: number
}

export interface ExportBundle {
  version: 1
  exportedAt: string
  theme: ThemeSettings
  engineId: string
  groups: BookmarkGroup[]
  bookmarks: BookmarkItem[]
  todos: TodoItem[]
  notes: NoteItem[]
  weatherCity: WeatherCity
}
