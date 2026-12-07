import { GlassActionButton } from "@/components/ui/glass-action-button"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CommandIcon,
  DownloadIcon,
  NotebookPenIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { toast } from "sonner"
import Aurora from "@/components/Aurora"
import ColorBends from "@/components/ColorBends"
import DotGrid from "@/components/DotGrid"
import GradientASCII from "@/components/GradientASCII"
import GalleryBackground from "@/components/backgrounds/GalleryBackground"
import {
  BookmarkDialog,
  GroupDialog,
} from "@/components/startpage/BookmarkDialogs"
import { BookmarkSection } from "@/components/startpage/BookmarkSection"
import { ClockHero } from "@/components/startpage/ClockHero"
import { CommandPalette, type CommandPaletteHandle } from "@/components/startpage/CommandPalette"
import { CustomWallpaperLayer } from "@/components/startpage/CustomWallpaperLayer"
import { NotesTodoSheet } from "@/components/startpage/NotesTodoSheet"
import { SearchBar } from "@/components/startpage/SearchBar"
import { ThemeModePopover } from "@/components/startpage/ThemeModePopover"
import { ThemeSettingsPopover } from "@/components/startpage/ThemeSettingsPopover"
import { WeatherPill } from "@/components/startpage/WeatherPill"
import { MorphSurface } from "@/components/ui/morph-surface"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  BACKGROUND_COLOR_PRESETS,
  BACKGROUND_STYLES,
  DEFAULT_BOOKMARKS,
  DEFAULT_GROUPS,
  DEFAULT_NOTES,
  DEFAULT_THEME,
  DEFAULT_TODOS,
  DEFAULT_WEATHER_CITY,
  PRESET_CATALOG_VERSION,
  SEARCH_ENGINES,
  STORAGE_KEYS,
  getActiveBackgroundPreset,
  getActiveBackgroundType,
  isGalleryBackground,
  patchBackgroundPreset,
} from "@/data/presets"
import { mergeDraftItems, useLocalStorage } from "@/hooks/useLocalStorage"
import {
  DEFAULT_CUSTOM_BACKGROUND,
  formatBytes,
  loadCustomBackgroundImage,
  normalizeCustomBackground,
  processCustomBackgroundFile,
  saveCustomBackgroundImage,
} from "@/lib/customBackground"
import {
  getSystemPrefersDark,
  getThemePreference,
  getThemeSchedule,
  resolveThemeMode,
} from "@/lib/theme"
import { createId, getHostname } from "@/lib/url"
import { isPageShortcutBlocked } from "@/lib/pageShortcuts"
import type {
  AuroraIntensity,
  BookmarkGroup,
  BookmarkItem,
  ExportBundle,
  NoteItem,
  BackgroundType,
  ThemeSettings,
  TodoItem,
  WeatherCity,
  WeatherSnapshot,
} from "@/types/startpage"

const SCROLLBAR_OPTIONS = {
  overflow: { x: "hidden" as const, y: "scroll" as const },
  scrollbars: {
    theme: "os-theme-onll",
    autoHide: "scroll" as const,
    autoHideDelay: 650,
    clickScroll: true,
  },
}

const SCROLLBAR_EVENTS = {
  updated(instance: {
    elements: () => { viewport: HTMLElement }
    state: () => { hasOverflow: { x: boolean; y: boolean } }
  }) {
    const { viewport } = instance.elements()
    const { hasOverflow } = instance.state()
    if (!hasOverflow.y && viewport.scrollTop !== 0) {
      viewport.scrollTop = 0
    }
  },
}

const BACKGROUND_INTENSITY_CONFIG: Record<
  AuroraIntensity,
  {
    colorBends: {
      darkIntensity: number
      lightIntensity: number
      opacity: number
    }
    aurora: {
      darkBrightness: number
      lightBrightness: number
      height: number
      opacity: number
      glow: number
    }
    dotGrid: {
      darkOpacity: number
      lightOpacity: number
      glow: number
      ambientWave: number
    }
    gradientAscii: {
      glyphOpacity: number
      gradientOpacity: number
      glow: number
      layerOpacity: number
    }
    ambientGlow: {
      darkOpacity: number
      lightOpacity: number
    }
  }
> = {
  subtle: {
    colorBends: { darkIntensity: 0.62, lightIntensity: 0.68, opacity: 0.54 },
    aurora: {
      darkBrightness: 0.42,
      lightBrightness: 0.48,
      height: 0.34,
      opacity: 0.62,
      glow: 0.36,
    },
    dotGrid: { darkOpacity: 0.42, lightOpacity: 0.36, glow: 0.28, ambientWave: 0.16 },
    gradientAscii: {
      glyphOpacity: 0.54,
      gradientOpacity: 0.14,
      glow: 0.22,
      layerOpacity: 0.68,
    },
    ambientGlow: { darkOpacity: 0.18, lightOpacity: 0.16 },
  },
  soft: {
    colorBends: { darkIntensity: 0.96, lightIntensity: 0.9, opacity: 0.76 },
    aurora: {
      darkBrightness: 0.66,
      lightBrightness: 0.68,
      height: 0.44,
      opacity: 0.78,
      glow: 0.5,
    },
    dotGrid: { darkOpacity: 0.68, lightOpacity: 0.56, glow: 0.48, ambientWave: 0.28 },
    gradientAscii: {
      glyphOpacity: 0.76,
      gradientOpacity: 0.24,
      glow: 0.42,
      layerOpacity: 0.86,
    },
    ambientGlow: { darkOpacity: 0.26, lightOpacity: 0.23 },
  },
  vivid: {
    colorBends: { darkIntensity: 1.36, lightIntensity: 1.14, opacity: 0.94 },
    aurora: {
      darkBrightness: 0.94,
      lightBrightness: 0.9,
      height: 0.56,
      opacity: 0.92,
      glow: 0.66,
    },
    dotGrid: { darkOpacity: 0.92, lightOpacity: 0.78, glow: 0.76, ambientWave: 0.42 },
    gradientAscii: {
      glyphOpacity: 0.96,
      gradientOpacity: 0.38,
      glow: 0.68,
      layerOpacity: 1,
    },
    ambientGlow: { darkOpacity: 0.36, lightOpacity: 0.3 },
  },
}

let hasSyncedPresetCatalog = false

function syncPresetCatalogOnce() {
  if (hasSyncedPresetCatalog || typeof window === "undefined") return
  hasSyncedPresetCatalog = true
  try {
    const storedVersion = window.localStorage.getItem(STORAGE_KEYS.presetVersion)
    if (storedVersion === PRESET_CATALOG_VERSION) return

    const rawGroups = window.localStorage.getItem(STORAGE_KEYS.groups)
    const rawBookmarks = window.localStorage.getItem(STORAGE_KEYS.bookmarks)

    if (rawGroups) {
      const parsedGroups = JSON.parse(rawGroups) as BookmarkGroup[]
      if (Array.isArray(parsedGroups)) {
        const existingIds = new Set(parsedGroups.map((g) => g.id))
        const missingGroups = DEFAULT_GROUPS.filter(
          (g) => !existingIds.has(g.id)
        )
        if (missingGroups.length > 0) {
          window.localStorage.setItem(
            STORAGE_KEYS.groups,
            JSON.stringify([...parsedGroups, ...missingGroups])
          )
        }
      }
    }

    if (rawBookmarks) {
      const parsedBookmarks = JSON.parse(rawBookmarks) as BookmarkItem[]
      if (Array.isArray(parsedBookmarks)) {
        const existingIds = new Set(parsedBookmarks.map((b) => b.id))
        const existingHosts = new Set(
          parsedBookmarks.map((b) => getHostname(b.url).toLowerCase())
        )
        const missingBookmarks = DEFAULT_BOOKMARKS.filter(
          (b) =>
            !existingIds.has(b.id) &&
            !existingHosts.has(getHostname(b.url).toLowerCase())
        )
        if (missingBookmarks.length > 0) {
          // Insert new sites right after existing items of the same group so
          // each group stays neatly clustered in the "全部" overview
          const merged = [...parsedBookmarks]
          for (const item of missingBookmarks) {
            let lastSameGroupIdx = -1
            for (let i = merged.length - 1; i >= 0; i--) {
              if (merged[i].groupId === item.groupId) {
                lastSameGroupIdx = i
                break
              }
            }
            if (lastSameGroupIdx >= 0) {
              merged.splice(lastSameGroupIdx + 1, 0, item)
            } else {
              merged.push(item)
            }
          }
          window.localStorage.setItem(
            STORAGE_KEYS.bookmarks,
            JSON.stringify(merged)
          )
        }
      }
    }

    window.localStorage.setItem(
      STORAGE_KEYS.presetVersion,
      PRESET_CATALOG_VERSION
    )
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function App() {
  syncPresetCatalogOnce()
  const [theme, setTheme] = useLocalStorage<ThemeSettings>(
    STORAGE_KEYS.theme,
    DEFAULT_THEME
  )
  const [engineId, setEngineId] = useLocalStorage<string>(
    STORAGE_KEYS.engine,
    SEARCH_ENGINES[0].id
  )
  const [groups, setGroups] = useLocalStorage<BookmarkGroup[]>(
    STORAGE_KEYS.groups,
    DEFAULT_GROUPS
  )
  const [bookmarks, setBookmarks] = useLocalStorage<BookmarkItem[]>(
    STORAGE_KEYS.bookmarks,
    DEFAULT_BOOKMARKS
  )
  const [todos, setTodos, todoSave] = useLocalStorage<TodoItem[]>(
    STORAGE_KEYS.todos,
    DEFAULT_TODOS,
    mergeDraftItems
  )
  const [notes, setNotes, noteSave] = useLocalStorage<NoteItem[]>(
    STORAGE_KEYS.notes,
    DEFAULT_NOTES,
    mergeDraftItems
  )
  const [weatherCity, setWeatherCity] = useLocalStorage<WeatherCity>(
    STORAGE_KEYS.weatherCity,
    DEFAULT_WEATHER_CITY
  )
  const [weatherCache, setWeatherCache] =
    useLocalStorage<WeatherSnapshot | null>(STORAGE_KEYS.weatherCache, null)

  const [activeGroupId, setActiveGroupId] = useState<string>("all")
  const commandPaletteRef = useRef<CommandPaletteHandle>(null)
  const [notesOpen, setNotesOpen] = useState(false)
  const [notesAnchor, setNotesAnchor] = useState<HTMLElement | null>(null)

  const [bookmarkDialogOpen, setBookmarkDialogOpen] = useState(false)
  const [bookmarkDialogSession, setBookmarkDialogSession] = useState(0)
  const [bookmarkDialogAnchor, setBookmarkDialogAnchor] =
    useState<HTMLElement | null>(null)
  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(
    null
  )
  const [defaultDialogGroupId, setDefaultDialogGroupId] = useState<string>(
    groups[0]?.id ?? ""
  )

  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [groupDialogSession, setGroupDialogSession] = useState(0)
  const [groupDialogAnchor, setGroupDialogAnchor] =
    useState<HTMLElement | null>(null)
  const [editingGroup, setEditingGroup] = useState<BookmarkGroup | null>(null)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [resetConfirmAnchor, setResetConfirmAnchor] =
    useState<HTMLElement | null>(null)
  const [customBgImage, setCustomBgImage] = useState<string | null>(() =>
    loadCustomBackgroundImage()
  )
  const [customBgUploading, setCustomBgUploading] = useState(false)
  const commandBtnRef = useRef<HTMLButtonElement>(null)
  const notesBtnRef = useRef<HTMLButtonElement>(null)
  const [firstVisit] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.introSeen) === null
    } catch {
      return false
    }
  })
  const [playOpeningIntro] = useState(
    () =>
      firstVisit && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
  const introFinishRef = useRef<(() => void) | null>(null)
  const appRootRef = useRef<HTMLDivElement>(null)
  const themeRef = useRef<ThemeSettings>(theme)
  const themeSwitchTokenRef = useRef(0)
  const activeViewTransitionRef = useRef<ViewTransition | null>(null)
  const [backgroundClocks] = useState(() =>
    Object.fromEntries(
      BACKGROUND_STYLES.map(({ id }) => [
        id,
        { current: theme.pausedTime?.[id] ?? (id === "color-bends" ? 6 : 0) },
      ])
    ) as Record<BackgroundType, { current: number }>
  )
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  )

  const themePreference = getThemePreference(theme)
  const themeSchedule = getThemeSchedule(theme)
  const backgroundType = getActiveBackgroundType(theme)
  const activePreset = getActiveBackgroundPreset(theme)
  const bgIntensity =
    BACKGROUND_INTENSITY_CONFIG[theme.auroraIntensity] ??
    BACKGROUND_INTENSITY_CONFIG[DEFAULT_THEME.auroraIntensity]
  const pointerStrength = Math.min(
    100,
    Math.max(
      0,
      Math.round(theme.pointerStrength ?? DEFAULT_THEME.pointerStrength)
    )
  )
  const pointerFactor = pointerStrength / 55
  const pointerEnabled = pointerStrength > 0
  const customBgSettings = normalizeCustomBackground(theme.customBackground)
  const activeStops =
    theme.mode === "dark" ? activePreset.darkStops : activePreset.lightStops

  useLayoutEffect(() => {
    themeRef.current = theme
    const root = document.documentElement
    root.classList.remove("light", "dark")
    root.classList.add(theme.mode)
    root.style.setProperty("--ring", activePreset.spotlight)
  }, [theme, activePreset.spotlight])

  const handleChangeTheme = useCallback(
    (
      updater: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings),
      onSyncCommit?: () => void
    ) => {
      const prev = themeRef.current
      let next =
        typeof updater === "function"
          ? (updater as (p: ThemeSettings) => ThemeSettings)(prev)
          : updater

      if (next.auroraPaused && !prev.auroraPaused) {
        const activeBg = getActiveBackgroundType(next)
        const rawTime = backgroundClocks[activeBg].current
        const snapshotTime = Number(rawTime.toFixed(3))
        next = {
          ...next,
          pausedTime: {
            ...next.pausedTime,
            [activeBg]: snapshotTime,
          },
        }
      }

      if (next.mode === prev.mode) {
        setTheme(next)
        onSyncCommit?.()
        return
      }

      const root = document.documentElement
      const token = (themeSwitchTokenRef.current += 1)
      const reduceMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

      const applySync = () => {
        themeRef.current = next
        root.classList.remove("light", "dark")
        root.classList.add(next.mode)
        flushSync(() => {
          setTheme(next)
          onSyncCommit?.()
        })
      }

      const cleanup = () => {
        if (themeSwitchTokenRef.current === token) {
          activeViewTransitionRef.current = null
          root.classList.remove("theme-switching")
        }
      }

      root.classList.add("theme-switching")

      if (
        !reduceMotion &&
        typeof document.startViewTransition === "function"
      ) {
        const vt = document.startViewTransition(() => {
          applySync()
        })
        activeViewTransitionRef.current = vt
        vt.finished.finally(cleanup)
      } else {
        applySync()
        window.requestAnimationFrame(cleanup)
      }
    },
    [backgroundClocks, setTheme]
  )

  useEffect(() => {
    let pendingPointer: {
      pointerId: number
      x: number
      y: number
      downTarget: Element | null
    } | null = null

    const resolveTargetAt = (x: number, y: number): Element | null => {
      const hit = document.elementFromPoint(x, y)
      return hit && hit !== document.documentElement ? hit : null
    }

    const onPointerDownCapture = (event: PointerEvent) => {
      const vt = activeViewTransitionRef.current
      if (!vt || event.target !== document.documentElement) return

      // Cancel the in-flight View Transition immediately so the user's next click
      // is never swallowed and never fools outside-click listeners into auto-closing
      vt.skipTransition()
      activeViewTransitionRef.current = null
      document.documentElement.classList.remove("theme-switching")
      event.stopImmediatePropagation()

      const downTarget = resolveTargetAt(event.clientX, event.clientY)
      pendingPointer = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        downTarget,
      }
    }

    const onPointerUpCapture = (event: PointerEvent) => {
      const pending = pendingPointer
      if (!pending || pending.pointerId !== event.pointerId) return
      pendingPointer = null

      if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 14) {
        return
      }

      const replay = () => {
        const upTarget =
          resolveTargetAt(event.clientX, event.clientY) ?? pending.downTarget
        if (!upTarget) return

        const interactive = upTarget.closest<HTMLElement>(
          'button:not(:disabled), [role="tab"], [role="switch"], a[href]'
        )
        if (interactive) {
          interactive.click()
          return
        }

        // If user intentionally clicked empty background outside any open MorphSurface,
        // dispatch a fresh pointerdown on the real background element so popovers close cleanly
        if (
          !upTarget.closest(
            '[data-slot="morph-surface-shell"], [data-morph-ignore-outside], [data-morph-trigger], [data-slot="select-content"]'
          )
        ) {
          upTarget.dispatchEvent(
            new PointerEvent("pointerdown", {
              bubbles: true,
              cancelable: true,
              clientX: event.clientX,
              clientY: event.clientY,
              pointerId: event.pointerId,
              pointerType: event.pointerType,
            })
          )
        }
      }

      // If elementFromPoint already resolves live DOM synchronously, replay immediately;
      // otherwise wait one animation frame for Chromium to finish tearing down ::view-transition
      if (resolveTargetAt(event.clientX, event.clientY) || pending.downTarget) {
        replay()
      } else {
        window.requestAnimationFrame(replay)
      }
    }

    const clearPending = () => {
      pendingPointer = null
    }

    window.addEventListener("pointerdown", onPointerDownCapture, true)
    window.addEventListener("pointerup", onPointerUpCapture, true)
    window.addEventListener("pointercancel", clearPending, true)
    window.addEventListener("blur", clearPending)

    return () => {
      activeViewTransitionRef.current?.skipTransition()
      activeViewTransitionRef.current = null
      document.documentElement.classList.remove("theme-switching")
      window.removeEventListener("pointerdown", onPointerDownCapture, true)
      window.removeEventListener("pointerup", onPointerUpCapture, true)
      window.removeEventListener("pointercancel", clearPending, true)
      window.removeEventListener("blur", clearPending)
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const syncSystem = (matches: boolean) => {
      setSystemDark(matches)
      const current = themeRef.current
      if (getThemePreference(current) === "system") {
        const nextMode = matches ? "dark" : "light"
        if (current.mode !== nextMode) {
          handleChangeTheme((prev) => ({ ...prev, mode: nextMode }))
        }
      }
    }
    const onChange = (event: MediaQueryListEvent) => syncSystem(event.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [handleChangeTheme])

  useEffect(() => {
    if (themePreference !== "system" && themePreference !== "schedule") return

    const syncResolvedMode = () => {
      const current = themeRef.current
      const pref = getThemePreference(current)
      const sched = getThemeSchedule(current)
      const nextMode = resolveThemeMode(pref, sched, systemDark)
      if (current.mode !== nextMode) {
        handleChangeTheme((prev) => ({ ...prev, mode: nextMode }))
      }
    }

    syncResolvedMode()

    if (themePreference !== "schedule") return
    const timer = window.setInterval(syncResolvedMode, 30_000)
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncResolvedMode()
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [
    themePreference,
    themeSchedule.lightStart,
    themeSchedule.darkStart,
    systemDark,
    handleChangeTheme,
  ])

  useEffect(() => {
    const root = appRootRef.current
    if (!root) return

    if (firstVisit) {
      try {
        window.localStorage.setItem(STORAGE_KEYS.introSeen, "1")
      } catch {
        // The intro is optional when storage is unavailable.
      }
    }
    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    if (!playOpeningIntro || reduceMotion) {
      root.setAttribute("data-intro-phase", "done")
      return
    }

    let cancelled = false
    let raf1 = 0
    let raf2 = 0
    let fontTimer: number | null = null
    const animations: Animation[] = []

    const finishIntro = () => {
      if (cancelled) return
      cancelled = true
      introFinishRef.current = null
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      if (fontTimer !== null) window.clearTimeout(fontTimer)
      // Flip data-intro-phase BEFORE cancelling WAAPI fill:"both" animations so
      // elements transition from WAAPI opacity:1 -> CSS opacity:1 in the same frame
      // with zero blank frame, zero style rewrite, and zero React re-render.
      root.setAttribute("data-intro-phase", "done")
      for (const anim of animations) {
        anim.cancel()
      }
      animations.length = 0
    }

    introFinishRef.current = finishIntro

    const APPLE_MOTION_EASE = "cubic-bezier(0.16, 1, 0.3, 1)"
    const APPLE_FADE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)"

    const pushAnim = (
      el: Element | null,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions
    ) => {
      if (!el || typeof el.animate !== "function") return
      const anim = el.animate(keyframes, { fill: "both", ...options })
      animations.push(anim)
    }

    const startIntro = () => {
      if (cancelled) return
      const isVisible = (el: HTMLElement) => el.offsetParent !== null

      // 1. Velvet veil lift + calm stage depth breath (stage stays opacity:1 so
      // custom wallpaper backdrop-filter blur is never interrupted)
      pushAnim(
        root.querySelector("[data-intro-wake]"),
        [{ opacity: 1 }, { opacity: 0 }],
        { delay: 0, duration: 680, easing: APPLE_FADE_EASE }
      )
      pushAnim(
        root.querySelector("[data-intro-stage]"),
        [
          { transform: "scale3d(1.024, 1.024, 1)" },
          { transform: "scale3d(1, 1, 1)" },
        ],
        { delay: 0, duration: 920, easing: APPLE_MOTION_EASE }
      )
      pushAnim(
        root.querySelector('[data-intro="bg-glow"]'),
        [{ opacity: 0 }, { opacity: 1 }],
        { delay: 40, duration: 780, easing: APPLE_FADE_EASE }
      )

      // 2. Top glass nav pills — gentle left-to-right compositor glide
      const navEls = Array.from(
        root.querySelectorAll<HTMLElement>('[data-intro="nav"]')
      ).filter(isVisible)
      navEls.forEach((el, index) => {
        const delay = 40 + index * 28
        pushAnim(el, [{ opacity: 0 }, { opacity: 1 }], {
          delay,
          duration: 420,
          easing: APPLE_FADE_EASE,
        })
        pushAnim(
          el,
          [
            { transform: "translate3d(0, -6px, 0)" },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { delay, duration: 580, easing: APPLE_MOTION_EASE }
        )
      })

      // 3. Clock hero — pure GPU opacity + translate3d (zero clip-path flicker)
      const clockDigits = root.querySelector('[data-intro="clock-digits"]')
      pushAnim(clockDigits, [{ opacity: 0 }, { opacity: 1 }], {
        delay: 70,
        duration: 420,
        easing: APPLE_FADE_EASE,
      })
      pushAnim(
        clockDigits,
        [
          { transform: "translate3d(0, 14px, 0)" },
          { transform: "translate3d(0, 0, 0)" },
        ],
        { delay: 70, duration: 660, easing: APPLE_MOTION_EASE }
      )

      const clockMeta = root.querySelector('[data-intro="clock-meta"]')
      pushAnim(clockMeta, [{ opacity: 0 }, { opacity: 1 }], {
        delay: 140,
        duration: 400,
        easing: APPLE_FADE_EASE,
      })
      pushAnim(
        clockMeta,
        [
          { transform: "translate3d(0, 8px, 0)" },
          { transform: "translate3d(0, 0, 0)" },
        ],
        { delay: 140, duration: 560, easing: APPLE_MOTION_EASE }
      )

      // 4. Hero search bar + prism sheen sweep
      const searchBar = root.querySelector('[data-intro="search-bar"]')
      pushAnim(searchBar, [{ opacity: 0 }, { opacity: 1 }], {
        delay: 170,
        duration: 420,
        easing: APPLE_FADE_EASE,
      })
      pushAnim(
        searchBar,
        [
          { transform: "translate3d(0, 10px, 0)" },
          { transform: "translate3d(0, 0, 0)" },
        ],
        { delay: 170, duration: 620, easing: APPLE_MOTION_EASE }
      )

      pushAnim(
        root.querySelector("[data-intro-sheen]"),
        [
          { transform: "translate3d(-130%, 0, 0) skewX(-22deg)", opacity: 0 },
          {
            transform: "translate3d(30%, 0, 0) skewX(-22deg)",
            opacity: 0.84,
            offset: 0.28,
          },
          {
            transform: "translate3d(260%, 0, 0) skewX(-22deg)",
            opacity: 0.44,
            offset: 0.68,
          },
          { transform: "translate3d(430%, 0, 0) skewX(-22deg)", opacity: 0 },
        ],
        {
          delay: 300,
          duration: 720,
          easing: "cubic-bezier(0.37, 0, 0.63, 1)",
        }
      )

      const searchHints = root.querySelector<HTMLElement>(
        '[data-intro="search-hints"]'
      )
      if (searchHints && isVisible(searchHints)) {
        pushAnim(searchHints, [{ opacity: 0 }, { opacity: 1 }], {
          delay: 250,
          duration: 380,
          easing: APPLE_FADE_EASE,
        })
        pushAnim(
          searchHints,
          [
            { transform: "translate3d(0, 6px, 0)" },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { delay: 250, duration: 500, easing: APPLE_MOTION_EASE }
        )
      }

      // 5. Bookmark toolbar — visible-only left-to-right glide
      const toolbarEls = Array.from(
        root.querySelectorAll<HTMLElement>('[data-intro="bm-toolbar"]')
      ).filter(isVisible)
      toolbarEls.forEach((el, index) => {
        const delay = 230 + index * 28
        pushAnim(el, [{ opacity: 0 }, { opacity: 1 }], {
          delay,
          duration: 400,
          easing: APPLE_FADE_EASE,
        })
        pushAnim(
          el,
          [
            { transform: "translate3d(0, 8px, 0)" },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { delay, duration: 580, easing: APPLE_MOTION_EASE }
        )
      })

      // 6. Bookmark grid — calm diagonal frosted glass wave (translate3d + opacity
      // only, zero scale so backdrop-filter blur and text never re-rasterize/flicker)
      const cards = Array.from(
        root.querySelectorAll<HTMLElement>('[data-intro="bm-card"]')
      )
      let lastCardDelay = 300
      if (cards.length > 0) {
        const grid = cards[0].closest("[data-bookmark-grid]")
        const cols = grid
          ? getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length
          : 1
        cards.forEach((card, index) => {
          const row = Math.floor(index / cols)
          const col = index % cols
          const rowOffset =
            row <= 5 ? row * 44 : 5 * 44 + (row - 5) * 16
          const delay = 280 + rowOffset + col * 14
          if (delay > lastCardDelay) lastCardDelay = delay
          pushAnim(card, [{ opacity: 0 }, { opacity: 1 }], {
            delay,
            duration: 400,
            easing: APPLE_FADE_EASE,
          })
          pushAnim(
            card,
            [
              { transform: "translate3d(0, 11px, 0)" },
              { transform: "translate3d(0, 0, 0)" },
            ],
            { delay, duration: 600, easing: APPLE_MOTION_EASE }
          )
        })
      }

      // 7. Footer & fold-toggle whisper right after the card wave settles
      const footerEls = Array.from(
        root.querySelectorAll<HTMLElement>('[data-intro="footer"]')
      ).filter(isVisible)
      const footerDelay = Math.min(540, lastCardDelay + 60)
      footerEls.forEach((footer, index) => {
        const delay = footerDelay + index * 24
        pushAnim(footer, [{ opacity: 0 }, { opacity: 1 }], {
          delay,
          duration: 420,
          easing: APPLE_FADE_EASE,
        })
        pushAnim(
          footer,
          [
            { transform: "translate3d(0, 6px, 0)" },
            { transform: "translate3d(0, 0, 0)" },
          ],
          { delay, duration: 520, easing: APPLE_MOTION_EASE }
        )
      })

      if (animations.length === 0) {
        finishIntro()
        return
      }

      void Promise.allSettled(animations.map((anim) => anim.finished)).then(
        () => {
          finishIntro()
        }
      )
    }

    // Wait 2 painted frames (so OverlayScrollbars, WebGL frame 1, and initial layout
    // finish cleanly behind the opaque wake veil) + brief font settle cap (<=90ms),
    // so the intro starts cleanly from progress 0.000 at native 60/120Hz.
    let started = false
    const launchOnce = () => {
      if (cancelled || started) return
      started = true
      if (fontTimer !== null) {
        window.clearTimeout(fontTimer)
        fontTimer = null
      }
      startIntro()
    }

    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return
        if (document.fonts && document.fonts.status !== "loaded") {
          fontTimer = window.setTimeout(launchOnce, 90)
          void document.fonts.ready.then(launchOnce)
        } else {
          launchOnce()
        }
      })
    })

    return () => {
      cancelled = true
      if (introFinishRef.current === finishIntro) {
        introFinishRef.current = null
      }
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      if (fontTimer !== null) window.clearTimeout(fontTimer)
      for (const anim of animations) {
        anim.cancel()
      }
      animations.length = 0
    }
  }, [firstVisit, playOpeningIntro])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey ||
        event.repeat || event.isComposing || event.defaultPrevented
      ) return
      const key = event.key.toLowerCase()
      if (key !== "k" && key !== ".") return
      const alreadyOpen = key === "k" ? commandPaletteRef.current?.isOpen : notesOpen
      if (alreadyOpen) {
        const top = document.querySelector('[data-morph-top] [data-slot="morph-surface-shell"]')
        if (top?.getAttribute("aria-label") !== (key === "k" ? "全局命令面板" : "待办与便签")) return
      }
      if (!alreadyOpen && isPageShortcutBlocked(event)) return
      event.preventDefault()
      if (key === "k") {
        if (alreadyOpen) commandPaletteRef.current?.close()
        else commandPaletteRef.current?.open(commandBtnRef.current)
      } else {
        if (!alreadyOpen) setNotesAnchor(notesBtnRef.current)
        setNotesOpen(!alreadyOpen)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [notesOpen])

  const pendingTodoCount = todos.filter((item) => !item.done).length

  const finishOpeningIntro = useCallback(() => {
    if (introFinishRef.current) {
      introFinishRef.current()
      return
    }
    const root = appRootRef.current
    if (root && root.getAttribute("data-intro-phase") !== "done") {
      root.setAttribute("data-intro-phase", "done")
    }
  }, [])

  const handleSelectGroup = useCallback(
    (nextGroupId: string) => {
      finishOpeningIntro()
      setActiveGroupId(nextGroupId)
    },
    [finishOpeningIntro]
  )

  const handleOpenCreateBookmark = useCallback(
    (groupId?: string, anchorEl?: HTMLElement | null) => {
      finishOpeningIntro()
      setEditingBookmark(null)
      setDefaultDialogGroupId(groupId || groups[0]?.id || "")
      setBookmarkDialogAnchor(
        anchorEl ??
          document.querySelector<HTMLElement>(
            '[data-morph-anchor="add-bookmark"]'
          )
      )
      setBookmarkDialogSession((n) => n + 1)
      setBookmarkDialogOpen(true)
    },
    [groups, finishOpeningIntro]
  )

  const handleOpenEditBookmark = useCallback(
    (bm: BookmarkItem, anchorEl?: HTMLElement | null) => {
      finishOpeningIntro()
      setEditingBookmark(bm)
      setBookmarkDialogAnchor(anchorEl ?? null)
      setBookmarkDialogSession((n) => n + 1)
      setBookmarkDialogOpen(true)
    },
    [finishOpeningIntro]
  )

  const handleOpenCreateGroup = useCallback(
    (anchorEl?: HTMLElement | null) => {
      finishOpeningIntro()
      setEditingGroup(null)
      setGroupDialogAnchor(
        anchorEl ??
          document.querySelector<HTMLElement>(
            '[data-morph-anchor="add-group"]'
          )
      )
      setGroupDialogSession((n) => n + 1)
      setGroupDialogOpen(true)
    },
    [finishOpeningIntro]
  )

  const handleOpenEditGroup = useCallback(
    (group: BookmarkGroup, anchorEl?: HTMLElement | null) => {
      finishOpeningIntro()
      setEditingGroup(group)
      setGroupDialogAnchor(anchorEl ?? null)
      setGroupDialogSession((n) => n + 1)
      setGroupDialogOpen(true)
    },
    [finishOpeningIntro]
  )

  const handleSaveBookmark = (payload: {
    id?: string
    title: string
    url: string
    description: string
    groupId: string
    icon?: string
    iconColor?: string
  }) => {
    if (payload.id) {
      if (activeGroupId !== "all" && payload.groupId !== activeGroupId) {
        const targetTab = document.querySelector<HTMLElement>(
          `[data-tab-id="${CSS.escape(payload.groupId)}"]`
        )
        setBookmarkDialogAnchor(targetTab)
      }
      setBookmarks((prev) =>
        prev.map((item) =>
          item.id === payload.id
            ? {
                ...item,
                title: payload.title,
                url: payload.url,
                description: payload.description || undefined,
                groupId: payload.groupId,
                icon: payload.icon,
                iconColor: payload.iconColor,
              }
            : item
        )
      )
      toast.success(`已更新书签「${payload.title}」`)
    } else {
      if (
        bookmarkDialogAnchor?.dataset.morphAnchor === "empty-add-bookmark"
      ) {
        const targetTab =
          document.querySelector<HTMLElement>(
            `[data-tab-id="${CSS.escape(payload.groupId)}"]`
          ) ??
          document.querySelector<HTMLElement>(
            '[data-morph-anchor="add-bookmark"]'
          )
        setBookmarkDialogAnchor(targetTab)
      }
      const next: BookmarkItem = {
        id: createId("bm"),
        title: payload.title,
        url: payload.url,
        description: payload.description || undefined,
        groupId: payload.groupId,
        icon: payload.icon,
        iconColor: payload.iconColor,
      }
      setBookmarks((prev) => [...prev, next])
      toast.success(`已添加书签「${payload.title}」`)
    }
  }

  const handleDeleteBookmark = (bookmark: BookmarkItem) => {
    const prevIndex = bookmarks.findIndex((item) => item.id === bookmark.id)
    setBookmarks((prev) => prev.filter((item) => item.id !== bookmark.id))
    toast.success(`已删除书签「${bookmark.title}」`, {
      action: {
        label: "撤回",
        onClick: () => {
          setBookmarks((prev) => {
            if (prev.some((item) => item.id === bookmark.id)) return prev
            const copy = [...prev]
            const insertAt =
              prevIndex >= 0 && prevIndex <= copy.length
                ? prevIndex
                : copy.length
            copy.splice(insertAt, 0, bookmark)
            return copy
          })
        },
      },
    })
  }

  const handleSaveGroup = (payload: {
    id?: string
    name: string
    icon: string
  }) => {
    if (payload.id) {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === payload.id
            ? { ...g, name: payload.name, icon: payload.icon }
            : g
        )
      )
      toast.success(`已更新分组「${payload.name}」`)
    } else {
      const next: BookmarkGroup = {
        id: createId("grp"),
        name: payload.name,
        icon: payload.icon,
      }
      setGroups((prev) => [...prev, next])
      setActiveGroupId(next.id)
      toast.success(`已创建分组「${payload.name}」`)
    }
  }

  const handleReorderGroups = useCallback(
    (nextGroups: BookmarkGroup[]) => {
      setGroups(nextGroups)
    },
    [setGroups]
  )

  const handleReorderBookmarks = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return
      setBookmarks((prev) => {
        const oldIndex = prev.findIndex((b) => b.id === activeId)
        const newIndex = prev.findIndex((b) => b.id === overId)
        if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
          return prev
        }
        const copy = [...prev]
        const [moved] = copy.splice(oldIndex, 1)
        copy.splice(newIndex, 0, moved)
        return copy
      })
    },
    [setBookmarks]
  )

  const handleDeleteGroup = (group: BookmarkGroup) => {
    const fallbackGroup = groups.find((g) => g.id !== group.id)
    if (!fallbackGroup) return
    const prevGroupIndex = groups.findIndex((g) => g.id === group.id)
    const movedIds = new Set(
      bookmarks.filter((bm) => bm.groupId === group.id).map((bm) => bm.id)
    )
    setGroups((prev) => prev.filter((g) => g.id !== group.id))
    setBookmarks((prev) =>
      prev.map((bm) =>
        bm.groupId === group.id ? { ...bm, groupId: fallbackGroup.id } : bm
      )
    )
    if (activeGroupId === group.id) {
      setActiveGroupId("all")
    }
    toast.success(
      `已删除分组「${group.name}」，原有书签已移至「${fallbackGroup.name}」`,
      {
        action: {
          label: "撤回",
          onClick: () => {
            setGroups((prev) => {
              if (prev.some((g) => g.id === group.id)) return prev
              const copy = [...prev]
              const insertAt =
                prevGroupIndex >= 0 && prevGroupIndex <= copy.length
                  ? prevGroupIndex
                  : copy.length
              copy.splice(insertAt, 0, group)
              return copy
            })
            setBookmarks((prev) =>
              prev.map((bm) =>
                movedIds.has(bm.id) ? { ...bm, groupId: group.id } : bm
              )
            )
          },
        },
      }
    )
  }

  const handleExport = () => {
    const bundle: ExportBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      theme,
      engineId,
      groups,
      bookmarks,
      todos,
      notes,
      weatherCity,
    }
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `onll-startpage-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("已导出本地配置备份")
  }

  const handleImport = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<ExportBundle>
        if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
          setGroups(parsed.groups)
        }
        if (Array.isArray(parsed.bookmarks)) setBookmarks(parsed.bookmarks)
        if (Array.isArray(parsed.todos)) setTodos(parsed.todos)
        if (Array.isArray(parsed.notes)) setNotes(parsed.notes)
        if (parsed.theme) setTheme({ ...DEFAULT_THEME, ...parsed.theme })
        if (parsed.engineId) setEngineId(parsed.engineId)
        if (parsed.weatherCity) setWeatherCity(parsed.weatherCity)
        setActiveGroupId("all")
        toast.success("已导入备份配置")
      } catch {
        toast.error("导入失败：请选择有效的备份 JSON 文件")
      }
    }
    reader.readAsText(file)
  }

  const handleUploadCustomBg = useCallback(
    async (file: File) => {
      setCustomBgUploading(true)
      try {
        const processed = await processCustomBackgroundFile(file)
        const saved = saveCustomBackgroundImage(processed.dataUrl)
        if (!saved.ok) {
          toast.error(saved.error)
          return
        }
        setCustomBgImage(processed.dataUrl)
        setTheme((prev) => ({
          ...prev,
          backgroundType: "custom-image",
          customBackground: normalizeCustomBackground({
            ...DEFAULT_CUSTOM_BACKGROUND,
            ...prev.customBackground,
            fileName: file.name,
            sizeBytes: processed.sizeBytes,
            naturalWidth: processed.width,
            naturalHeight: processed.height,
          }),
        }))
        toast.success(
          processed.compressed
            ? `已自动优化并应用自定义壁纸（${formatBytes(processed.sizeBytes)}）`
            : `已应用自定义壁纸（${formatBytes(processed.sizeBytes)}）`
        )
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "上传自定义壁纸失败"
        )
      } finally {
        setCustomBgUploading(false)
      }
    },
    [setTheme]
  )

  const handleRemoveCustomBg = useCallback(() => {
    saveCustomBackgroundImage(null)
    setCustomBgImage(null)
    setTheme((prev) => ({
      ...prev,
      customBackground: {
        ...normalizeCustomBackground(prev.customBackground),
        fileName: undefined,
        sizeBytes: undefined,
        naturalWidth: undefined,
        naturalHeight: undefined,
      },
    }))
    toast.success("已移除自定义壁纸")
  }, [setTheme])

  const handleResetDefaults = () => {
    setResetConfirmOpen(false)
    saveCustomBackgroundImage(null)
    setCustomBgImage(null)
    handleChangeTheme(DEFAULT_THEME)
    setEngineId(SEARCH_ENGINES[0].id)
    setGroups(DEFAULT_GROUPS)
    setBookmarks(DEFAULT_BOOKMARKS)
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.presetVersion,
        PRESET_CATALOG_VERSION
      )
    } catch {
      // Ignore storage errors
    }
    setTodos(DEFAULT_TODOS)
    setNotes(DEFAULT_NOTES)
    setWeatherCity(DEFAULT_WEATHER_CITY)
    setWeatherCache(null)
    setActiveGroupId("all")
    toast.success("已恢复默认书签与界面设置")
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <div
          ref={appRootRef}
          data-intro-phase={playOpeningIntro ? "pending" : "done"}
          className="relative isolate h-svh w-full overflow-hidden"
        >
          <div
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
            aria-hidden="true"
          >
            <div data-intro-stage className="absolute inset-0 origin-center">
              <div data-intro="bg-glow" className="absolute inset-0">
                {BACKGROUND_COLOR_PRESETS.map((preset) => {
                  const stops =
                    theme.mode === "dark" ? preset.darkStops : preset.lightStops
                  const isActive = preset.id === activePreset.id
                  const cLeft = stops[0]
                  const cRight = stops[2] ?? stops[1] ?? stops[0]
                  return (
                    <div
                      key={preset.id}
                      data-theme-fade
                      className="absolute inset-0 transition-opacity duration-1000 ease-out"
                      style={{
                        opacity: isActive
                          ? theme.mode === "dark"
                            ? bgIntensity.ambientGlow.darkOpacity
                            : bgIntensity.ambientGlow.lightOpacity
                          : 0,
                        background: `radial-gradient(ellipse 95% 52% at 24% -8%, ${cLeft} 0%, transparent 62%), radial-gradient(ellipse 85% 48% at 78% -6%, ${cRight} 0%, transparent 60%)`,
                      }}
                    />
                  )
                })}
              </div>
              <AnimatePresence initial={false}>
                {backgroundType === "color-bends" && (
                  <motion.div
                    key="bg-color-bends"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.985 }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <ColorBends
                      colors={activeStops}
                      rotation={38}
                      autoRotate={1.4}
                      speed={0.18}
                      initialTime={theme.pausedTime?.["color-bends"] ?? 6}
                      clockRef={backgroundClocks["color-bends"]}
                      scale={1.08}
                      frequency={1.05}
                      warpStrength={1}
                      mouseInfluence={0.32 * pointerFactor}
                      parallax={0.2 * pointerFactor}
                      noise={0.04}
                      iterations={2}
                      bandWidth={5.5}
                      intensity={
                        theme.mode === "dark"
                          ? bgIntensity.colorBends.darkIntensity
                          : bgIntensity.colorBends.lightIntensity
                      }
                      opacity={bgIntensity.colorBends.opacity}
                      lightMode={theme.mode === "light"}
                      paused={theme.auroraPaused}
                      transparent
                      dpr={1}
                    />
                  </motion.div>
                )}
                {backgroundType === "aurora" && (
                  <motion.div
                    key="bg-aurora"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.985 }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <Aurora
                      colorStops={activeStops}
                      amplitude={0.82}
                      blend={0.65}
                      speed={0.45}
                      initialTime={theme.pausedTime?.aurora ?? 0}
                      clockRef={backgroundClocks.aurora}
                      height={bgIntensity.aurora.height}
                      layers={2}
                      glow={bgIntensity.aurora.glow}
                      opacity={bgIntensity.aurora.opacity}
                      brightness={
                        theme.mode === "dark"
                          ? bgIntensity.aurora.darkBrightness
                          : bgIntensity.aurora.lightBrightness
                      }
                      lightMode={theme.mode === "light"}
                      paused={theme.auroraPaused}
                      intro={false}
                      dpr={1}
                      mouseInteraction={pointerEnabled}
                      mouseStrength={0.72 * pointerFactor}
                    />
                  </motion.div>
                )}
                {backgroundType === "dot-grid" && (
                  <motion.div
                    key="bg-dot-grid"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.985 }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <DotGrid
                      dotSize={4.2}
                      gap={24}
                      baseColor={
                        theme.mode === "dark"
                          ? activePreset.dotDarkBase
                          : activePreset.dotLightBase
                      }
                      activeColor={activePreset.spotlight}
                      proximity={85 + 50 * pointerFactor}
                      strength={0.58 * pointerFactor}
                      bounce={0.52}
                      tension={0.38}
                      returnDuration={0.95}
                      swell={0.62 * Math.min(1.8, 0.25 + 0.75 * pointerFactor)}
                      stretch={0.38 * Math.min(1.8, 0.25 + 0.75 * pointerFactor)}
                      glow={bgIntensity.dotGrid.glow}
                      fade={0.35}
                      opacity={
                        theme.mode === "dark"
                          ? bgIntensity.dotGrid.darkOpacity
                          : bgIntensity.dotGrid.lightOpacity
                      }
                      ambientWave={bgIntensity.dotGrid.ambientWave}
                      initialTime={theme.pausedTime?.["dot-grid"] ?? 0}
                      clockRef={backgroundClocks["dot-grid"]}
                      intro={false}
                      mouseInteraction={pointerEnabled}
                      clickShock={pointerEnabled}
                      shockStrength={3 * pointerFactor}
                      paused={theme.auroraPaused}
                      dpr={1}
                    />
                  </motion.div>
                )}
                {backgroundType === "gradient-ascii" && (
                  <motion.div
                    key="bg-gradient-ascii"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.985 }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <GradientASCII
                      className="transition-opacity duration-[400ms] motion-reduce:transition-none"
                      style={{ opacity: bgIntensity.gradientAscii.layerOpacity }}
                      colors={activeStops}
                      shape="horizon"
                      cellSize={18}
                      density={0.78}
                      glyphOpacity={
                        theme.mode === "light"
                          ? bgIntensity.gradientAscii.glyphOpacity * 0.62
                          : bgIntensity.gradientAscii.glyphOpacity
                      }
                      glow={bgIntensity.gradientAscii.glow}
                      gradientOpacity={bgIntensity.gradientAscii.gradientOpacity}
                      depthOfField={0.35}
                      flicker={0.12}
                      softness={0.55}
                      scale={1.08}
                      flow={0.85}
                      speed={0.42}
                      grain={0.05}
                      mouseInteraction={pointerEnabled}
                      scrambleRadius={0.055 + 0.08 * pointerFactor}
                      clickEffect={pointerEnabled ? "wave" : "none"}
                      intro={false}
                      lightMode={theme.mode === "light"}
                      paused={theme.auroraPaused}
                      initialTime={theme.pausedTime?.["gradient-ascii"] ?? 0}
                      clockRef={backgroundClocks["gradient-ascii"]}
                      dpr={1}
                    />
                  </motion.div>
                )}
                {isGalleryBackground(backgroundType) && (
                  <motion.div
                    key="gallery-background"
                    data-background={backgroundType}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: "easeOut" }}
                    className="absolute inset-0"
                  >
                    <GalleryBackground
                      type={backgroundType}
                      colors={activeStops}
                      lightMode={theme.mode === "light"}
                      paused={theme.auroraPaused}
                      pointerStrength={pointerStrength}
                      intensity={
                        theme.auroraIntensity ?? DEFAULT_THEME.auroraIntensity
                      }
                      initialTime={theme.pausedTime?.[backgroundType] ?? 0}
                      clockRef={backgroundClocks[backgroundType]}
                    />
                  </motion.div>
                )}
                {backgroundType === "custom-image" && customBgImage && (
                  <motion.div
                    key="bg-custom-image"
                    initial={{ opacity: 0, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.985 }}
                    transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 overflow-hidden"
                  >
                    <CustomWallpaperLayer
                      imageDataUrl={customBgImage}
                      settings={customBgSettings}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 transition-colors duration-300"
                      style={{
                        backgroundColor:
                          theme.mode === "dark"
                            ? `rgba(6, 8, 15, ${customBgSettings.overlay / 100})`
                            : `rgba(238, 242, 248, ${customBgSettings.overlay / 100})`,
                        backdropFilter:
                          customBgSettings.blur > 0
                            ? `blur(${customBgSettings.blur}px)`
                            : undefined,
                        WebkitBackdropFilter:
                          customBgSettings.blur > 0
                            ? `blur(${customBgSettings.blur}px)`
                            : undefined,
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div
              data-intro-wake
              className="pointer-events-none absolute inset-0 opacity-0"
              style={{
                backgroundColor: theme.mode === "dark" ? "#06080f" : "#eef2f8",
              }}
            />
            <div
              data-theme-fade
              className="absolute inset-0 transition-opacity duration-1000"
              style={{
                opacity: theme.mode === "dark" ? 1 : 0,
                background:
                  "radial-gradient(ellipse 92% 84% at 50% 42%, rgba(6, 8, 15, 0.14) 0%, rgba(6, 8, 15, 0.38) 56%, rgba(6, 8, 15, 0.74) 100%)",
              }}
            />
            <div
              data-theme-fade
              className="absolute inset-0 transition-opacity duration-1000"
              style={{
                opacity: theme.mode === "light" ? 1 : 0,
                background:
                  "radial-gradient(ellipse 92% 84% at 50% 42%, rgba(238, 242, 248, 0.1) 0%, rgba(238, 242, 248, 0.3) 58%, rgba(238, 242, 248, 0.62) 100%)",
              }}
            />
            <div
              className="noise-overlay absolute inset-0"
              style={{ opacity: theme.mode === "dark" ? 0.028 : 0.016 }}
            />
          </div>

          <OverlayScrollbarsComponent
            options={SCROLLBAR_OPTIONS}
            events={SCROLLBAR_EVENTS}
            className="relative z-10 h-svh w-full"
          >
            <div className="startpage-content flex min-h-svh flex-col overflow-x-clip">
              <nav
                aria-label="顶部工具栏"
                className="relative z-30 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-5 pt-4 sm:px-6 sm:pt-5"
              >
          <WeatherPill
            city={weatherCity}
            snapshot={weatherCache}
            themeMode={theme.mode}
            spotlightColor={activePreset.spotlight}
            onChangeCity={setWeatherCity}
            onUpdateSnapshot={setWeatherCache}
          />

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              ref={commandBtnRef}
              data-intro="nav"
              data-morph-trigger
              type="button"
              onClick={(e) => commandPaletteRef.current?.open(e.currentTarget)}
              aria-label="打开命令面板"
              className="glass-pill group inline-flex size-9 items-center justify-center gap-2 rounded-full text-xs font-medium text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-auto sm:px-3"
            >
              <CommandIcon className="size-4 transition-transform duration-150 group-active:scale-90 sm:size-3.5" />
              <span className="hidden sm:inline">命令面板</span>
              <kbd className="hidden rounded-sm bg-foreground/8 px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
                Ctrl K
              </kbd>
            </button>

            <button
              ref={notesBtnRef}
              data-intro="nav"
              data-morph-trigger
              type="button"
              onClick={(e) => {
                setNotesAnchor(e.currentTarget)
                setNotesOpen(true)
              }}
              aria-label="打开便签待办"
              className="glass-pill group relative inline-flex size-9 items-center justify-center gap-2 rounded-full text-xs font-medium text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-auto sm:px-3"
            >
              <NotebookPenIcon className="size-4 transition-transform duration-150 group-active:scale-90 sm:size-3.5" />
              <span className="hidden sm:inline">便签待办</span>
              <AnimatePresence initial={false}>
                {pendingTodoCount > 0 && (
                  <motion.span
                    key="todo-badge"
                    data-morph-floating-badge
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    transition={{
                      type: "spring",
                      stiffness: 460,
                      damping: 30,
                    }}
                    className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center overflow-hidden rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums shadow-xs sm:static sm:shadow-none"
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={pendingTodoCount}
                        initial={{ y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -8, opacity: 0 }}
                        transition={{
                          type: "spring",
                          stiffness: 480,
                          damping: 32,
                        }}
                      >
                        {pendingTodoCount}
                      </motion.span>
                    </AnimatePresence>
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            <ThemeModePopover
              theme={theme}
              resolvedMode={theme.mode}
              systemDark={systemDark}
              spotlightColor={activePreset.spotlight}
              onChangeTheme={handleChangeTheme}
            />

            <ThemeSettingsPopover
              theme={theme}
              spotlightColor={activePreset.spotlight}
              customBgImage={customBgImage}
              customBgUploading={customBgUploading}
              onChangeTheme={handleChangeTheme}
              onUploadCustomBg={handleUploadCustomBg}
              onRemoveCustomBg={handleRemoveCustomBg}
              onExport={handleExport}
              onImport={handleImport}
              onRequestReset={(anchor) => {
                setResetConfirmAnchor(anchor ?? null)
                setResetConfirmOpen(true)
              }}
            />
          </div>
          </nav>

          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-7 px-5 pt-[clamp(76px,11vh,118px)] pb-8 sm:gap-11 sm:px-6 sm:pt-[clamp(96px,14vh,176px)] sm:pb-10">
            <div className="flex flex-col items-center gap-5 sm:gap-6">
            <ClockHero
              showSeconds={theme.showSeconds}
              onToggleSeconds={() =>
                setTheme((prev) => ({
                  ...prev,
                  showSeconds: !prev.showSeconds,
                }))
              }
            />
            <SearchBar
              engineId={engineId}
              themeMode={theme.mode}
              spotlightColor={activePreset.spotlight}
              onSelectEngine={setEngineId}
              onOpenCommand={(anchorEl) =>
                commandPaletteRef.current?.open(anchorEl ?? commandBtnRef.current)
              }
            />
          </div>

          <BookmarkSection
            groups={groups}
            bookmarks={bookmarks}
            activeGroupId={activeGroupId}
            themeMode={theme.mode}
            spotlightColor={activePreset.spotlight}
            onIntroInterrupt={finishOpeningIntro}
            onSelectGroup={handleSelectGroup}
            onCreateGroup={handleOpenCreateGroup}
            onEditGroup={handleOpenEditGroup}
            onDeleteGroup={handleDeleteGroup}
            onReorderGroups={handleReorderGroups}
            onReorderBookmarks={handleReorderBookmarks}
            onCreateBookmark={handleOpenCreateBookmark}
            onEditBookmark={handleOpenEditBookmark}
            onDeleteBookmark={handleDeleteBookmark}
          />
          </main>

          <footer
            data-intro="footer"
            aria-label="网站备案信息"
            className="mx-auto mt-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-4 pt-2 pb-5 text-[11px] text-muted-foreground/65 sm:px-6 sm:pb-6 sm:text-xs"
          >
            <a
              href="https://beian.miit.gov.cn/"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors duration-200 hover:text-foreground/90"
            >
              渝ICP备20008942号-6
            </a>
            <span className="hidden opacity-35 sm:inline" aria-hidden="true">
              ·
            </span>
            <a
              href="https://beian.mps.gov.cn/#/query/webSearch?code=50010202001266"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition-colors duration-200 hover:text-foreground/90"
            >
              <ShieldCheckIcon
                className="size-3.5 shrink-0 opacity-75"
                aria-hidden="true"
              />
              <span>渝公网安备50010202001266号</span>
            </a>
          </footer>
            </div>
          </OverlayScrollbarsComponent>

        <BookmarkDialog
          open={bookmarkDialogOpen}
          sessionKey={bookmarkDialogSession}
          anchorEl={bookmarkDialogAnchor}
          onOpenChange={setBookmarkDialogOpen}
          themeMode={theme.mode}
          spotlightColor={activePreset.spotlight}
          groups={groups}
          initialBookmark={editingBookmark}
          defaultGroupId={defaultDialogGroupId}
          onSave={handleSaveBookmark}
        />

        <GroupDialog
          open={groupDialogOpen}
          sessionKey={groupDialogSession}
          anchorEl={groupDialogAnchor}
          onOpenChange={setGroupDialogOpen}
          themeMode={theme.mode}
          spotlightColor={activePreset.spotlight}
          initialGroup={editingGroup}
          onSave={handleSaveGroup}
        />

        <CommandPalette
          ref={commandPaletteRef}
          bookmarks={bookmarks}
          groups={groups}
          activeEngineId={engineId}
          themeMode={theme.mode}
          backgroundType={backgroundType}
          activePresetId={activePreset.id}
          spotlightColor={activePreset.spotlight}
          onSelectEngine={(id) => {
            setEngineId(id)
            const target = SEARCH_ENGINES.find((e) => e.id === id)
            if (target) toast.success(`已切换搜索引擎为 ${target.name}`)
          }}
          onToggleThemeMode={() =>
            handleChangeTheme((prev) => {
              const nextMode = prev.mode === "dark" ? "light" : "dark"
              return {
                ...prev,
                mode: nextMode,
                modePreference: nextMode,
              }
            })
          }
          onSelectBackgroundStyle={(nextBgType) => {
            setTheme((prev) => ({ ...prev, backgroundType: nextBgType }))
            const styleMeta = BACKGROUND_STYLES.find((s) => s.id === nextBgType)
            if (styleMeta) {
              toast.success(`已切换背景风格：${styleMeta.name}`)
            }
          }}
          onSelectColorPreset={(presetId) => {
            setTheme((prev) => patchBackgroundPreset(prev, presetId))
            const preset = BACKGROUND_COLOR_PRESETS.find(
              (p) => p.id === presetId
            )
            if (preset) {
              toast.success(`已切换色彩方案：${preset.name}`)
            }
          }}
          onOpenNotesDrawer={(anchor) => {
            setNotesAnchor(anchor)
            setNotesOpen(true)
          }}
          onCreateBookmark={(anchor) =>
            handleOpenCreateBookmark(
              activeGroupId === "all" ? undefined : activeGroupId,
              anchor
            )
          }
          onCreateGroup={handleOpenCreateGroup}
        />

        <NotesTodoSheet
          open={notesOpen}
          anchorEl={notesAnchor}
          onOpenChange={setNotesOpen}
          themeMode={theme.mode}
          spotlightColor={activePreset.spotlight}
          todos={todos}
          notes={notes}
          onChangeTodos={setTodos}
          onChangeNotes={setNotes}
          todoSave={todoSave}
          noteSave={noteSave}
          onExportBackup={handleExport}
        />

        <MorphSurface
          open={resetConfirmOpen}
          onOpenChange={setResetConfirmOpen}
          anchorEl={resetConfirmAnchor}
          transparentAnchor
          placement="center"
          maxWidth={412}
          targetRadius={20}
          backdrop
          showCloseButton
          themeMode={theme.mode}
          ariaLabel="确认恢复默认设置"
          contentClassName="flex flex-col gap-4.5 p-5 text-sm"
        >
          <span
            aria-hidden="true"
            data-morph-fade
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-28"
            style={{
              background:
                "radial-gradient(ellipse 80% 100% at 28% 0%, rgba(244, 63, 94, 0.28) 0%, transparent 72%)",
            }}
          />
          <div data-morph-stagger className="flex items-start gap-3 pr-9">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/12 text-rose-500 shadow-[inset_0_1px_0_var(--glass-highlight)] dark:text-rose-400">
              <TriangleAlertIcon className="size-4.5" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-[15px] leading-snug font-semibold tracking-tight text-foreground">
                恢复默认设置？
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                此操作将重置所有自定义书签、分组、便签待办、搜索引擎与背景主题配置，恢复至初始状态。
              </p>
            </div>
          </div>

          <div
            data-morph-stagger
            className="flex items-center justify-between gap-2 border-t border-foreground/[0.07] pt-4"
          >
            <GlassActionButton
              themeMode={theme.mode}
              spotlightColor={activePreset.spotlight}
              variant="secondary"
              className="px-3.5"
              onClick={handleExport}
            >
              <DownloadIcon className="size-3.5" />
              <span>先导出备份</span>
            </GlassActionButton>

            <div className="flex items-center gap-2">
              <GlassActionButton
                themeMode={theme.mode}
                spotlightColor={activePreset.spotlight}
                variant="secondary"
                className="px-4"
                onClick={() => setResetConfirmOpen(false)}
              >
                取消
              </GlassActionButton>
              <GlassActionButton
                themeMode={theme.mode}
                spotlightColor={activePreset.spotlight}
                variant="destructive"
                className="px-4"
                onClick={handleResetDefaults}
              >
                <RotateCcwIcon className="size-3.5" />
                <span>确认重置</span>
              </GlassActionButton>
            </div>
          </div>
        </MorphSurface>

          <Toaster theme={theme.mode} position="bottom-center" />
        </div>
      </TooltipProvider>
    </MotionConfig>
  )
}

export default App
