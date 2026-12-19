export type ThemeMode = "dark" | "light"
export type ThemePreference = "system" | "light" | "dark" | "schedule"
export type AuroraIntensity = "subtle" | "soft" | "vivid"
export const GALLERY_BACKGROUND_IDS = [
  "grainient",
  "gradient-waves",
  "particles",
  "shape-grid",
  "side-rays",
  "grid-scan",
  "iridescence",
  "ghost-fibers",
  "particle-rays",
] as const
export type GalleryBackgroundType = (typeof GALLERY_BACKGROUND_IDS)[number]
export type BackgroundType =
  | GalleryBackgroundType
  | "color-bends"
  | "aurora"
  | "dot-grid"
  | "gradient-ascii"
  | "custom-image"

export type CustomBackgroundFit =
  | "cover"
  | "contain"
  | "fit-width"
  | "fit-height"
  | "fill"

export interface CustomBackgroundSettings {
  fit: CustomBackgroundFit
  posX: number
  posY: number
  scale: number
  blur: number
  overlay: number
  opacity?: number
  fileName?: string
  sizeBytes?: number
  naturalWidth?: number
  naturalHeight?: number
}

export interface ThemeSchedule {
  lightStart: string
  darkStart: string
}

export interface BackgroundColorPreset {
  id: string
  name: string
  darkStops: string[]
  lightStops: string[]
  dotDarkBase: string
  dotLightBase: string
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
  colorPresetId?: string
  auroraPresetId: string
  colorBendsPresetId?: string
  dotGridPresetId?: string
  gradientAsciiPresetId?: string
  auroraIntensity: AuroraIntensity
  pointerStrength?: number
  customBackground?: CustomBackgroundSettings
  showSeconds: boolean
  auroraPaused: boolean
  pausedTime?: Partial<Record<BackgroundType, number>>
}

export interface SearchEngine {
  id: string
  name: string
  homepageUrl: string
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
  customBackgroundImage?: string | null
  engineId: string
  groups: BookmarkGroup[]
  bookmarks: BookmarkItem[]
  todos: TodoItem[]
  notes: NoteItem[]
  weatherCity: WeatherCity
}
