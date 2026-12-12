import { ToolbarSpotlight } from "@/components/startpage/ThemeControlSpotlight"
import { PageBackground } from "@/components/startpage/PageBackground"
import { GlassActionButton } from "@/components/ui/glass-action-button"
import { animateOpeningIntro, completeOpeningIntro } from "@/lib/openingIntro"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { StartpageScrollLayout } from "@/components/startpage/StartpageScrollLayout"
import {
  CommandIcon,
  DownloadIcon,
  NotebookPenIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SquareTerminalIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { toast } from "sonner"
import {
  BookmarkDialog,
  GroupDialog,
} from "@/components/startpage/BookmarkDialogs"
import { BookmarkSection, type BookmarkSectionHandle } from "@/components/startpage/BookmarkSection"
import { ClockHero } from "@/components/startpage/ClockHero"
import { CommandPalette, type CommandPaletteHandle } from "@/components/startpage/CommandPalette"
import { EngineIcon } from "@/components/startpage/EngineIcon"
import { NotesTodoSheet } from "@/components/startpage/NotesTodoSheet"
import { SearchBar } from "@/components/startpage/SearchBar"
import { ThemeModePopover } from "@/components/startpage/ThemeModePopover"
import { ThemeSettingsPopover } from "@/components/startpage/ThemeSettingsPopover"
import { WeatherPill } from "@/components/startpage/WeatherPill"
import { MorphBody, MorphSurface } from "@/components/ui/morph-surface"
import { Toaster } from "@/components/ui/sonner"
import { SimpleTooltip, TooltipProvider } from "@/components/ui/tooltip"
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
  patchBackgroundPreset,
} from "@/data/presets"
import { mergeFormEdit, useBookmarkStorage } from "@/hooks/useBookmarkStorage"
import {
  commitStorage,
  isUnsaved,
  mergeDraftItems,
  useLocalStorage,
  type StorageChange,
} from "@/hooks/useLocalStorage"
import {
  CUSTOM_BG_STORAGE_KEY,
  DEFAULT_CUSTOM_BACKGROUND,
  formatBytes,
  loadCustomBackgroundImage,
  normalizeCustomBackground,
  processCustomBackgroundFile,
} from "@/lib/customBackground"
import {
  hasValidGroups,
  readBackup,
  readBookmarks,
  readCity,
  readEngine,
  readGroups,
  readNotes,
  readTheme,
  readTodos,
  readWeatherCache,
  type BackupData,
} from "@/lib/startpageData"
import {
  getSystemPrefersDark,
  getThemePreference,
  getThemeSchedule,
  resolveThemeMode,
} from "@/lib/theme"
import { createId, getHostname } from "@/lib/url"
import { isApplePlatform, isPageShortcutBlocked, shortcutModifier } from "@/lib/pageShortcuts"
import type {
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

let hasSyncedPresetCatalog = false
const BEFORE_IMPORT_KEY = "onll:before-import:v1"
const PaletteIcon = isApplePlatform ? CommandIcon : SquareTerminalIcon

function restoreAt<T extends { id: string }>(items: T[], item: T, index: number) {
  if (items.some((entry) => entry.id === item.id)) return items
  const copy = [...items]
  copy.splice(index < 0 ? copy.length : index, 0, item)
  return copy
}

function importSummary(data: BackupData, hasWallpaper: boolean) {
  const contents = [
    data.groups && `${data.groups.length} 个分组`,
    data.bookmarks && `${data.bookmarks.length} 个书签`,
    data.notes && `${data.notes.length} 篇便签`,
    data.todos && `${data.todos.length} 条待办`,
    data.theme && "主题",
    data.customBackgroundImage && "壁纸",
    data.engineId && "搜索引擎",
    data.weatherCity && "天气城市",
  ].filter(Boolean)
  return (
    <>
      将覆盖本机对应数据：
      {contents.map((item, index) => (
        <span key={item} className="inline-block">
          {item}{index === contents.length - 1 ? "。" : "、"}
        </span>
      ))}
      {hasWallpaper && data.customBackgroundImage === null && "当前壁纸将被移除。"}
    </>
  )
}

function syncPresetCatalogOnce() {
  if (hasSyncedPresetCatalog || typeof window === "undefined") return
  hasSyncedPresetCatalog = true
  try {
    const storedVersion = window.localStorage.getItem(STORAGE_KEYS.presetVersion)
    if (storedVersion === PRESET_CATALOG_VERSION) return

    const rawGroups = window.localStorage.getItem(STORAGE_KEYS.groups)
    const rawBookmarks = window.localStorage.getItem(STORAGE_KEYS.bookmarks)

    if (rawGroups) {
      const parsedGroups = readGroups(JSON.parse(rawGroups))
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
      const parsedBookmarks = readBookmarks(JSON.parse(rawBookmarks))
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
  const [theme, setTheme, themeSave] = useLocalStorage<ThemeSettings>(
    STORAGE_KEYS.theme,
    DEFAULT_THEME,
    readTheme
  )
  const [engineId, setEngineId, engineSave] = useLocalStorage<string>(
    STORAGE_KEYS.engine,
    SEARCH_ENGINES[0].id,
    readEngine
  )
  const {
    groups,
    bookmarks,
    hasDraft: hasBookmarkDraft,
    getLibrary,
    save: saveLibrary,
    prepareGroups,
    prepareBookmarks,
  } = useBookmarkStorage()
  const [todos, setTodos, todoSave] = useLocalStorage<TodoItem[]>(
    STORAGE_KEYS.todos,
    DEFAULT_TODOS,
    readTodos,
    mergeDraftItems
  )
  const [notes, setNotes, noteSave] = useLocalStorage<NoteItem[]>(
    STORAGE_KEYS.notes,
    DEFAULT_NOTES,
    readNotes,
    mergeDraftItems
  )
  const [weatherCity, setWeatherCity, citySave] = useLocalStorage<WeatherCity>(
    STORAGE_KEYS.weatherCity,
    DEFAULT_WEATHER_CITY,
    readCity
  )
  const [weatherCache, setWeatherCache, cacheSave] =
    useLocalStorage<WeatherSnapshot | null>(STORAGE_KEYS.weatherCache, null, readWeatherCache)

  const bookmarkSectionRef = useRef<BookmarkSectionHandle>(null)
  const addedBookmarkRef = useRef<{ item: BookmarkItem; saved: boolean } | null>(null)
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
  const [defaultDialogGroupId, setDefaultDialogGroupId] = useState("")

  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [groupDialogSession, setGroupDialogSession] = useState(0)
  const [groupDialogAnchor, setGroupDialogAnchor] =
    useState<HTMLElement | null>(null)
  const [editingGroup, setEditingGroup] = useState<BookmarkGroup | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmAnchor, setConfirmAnchor] =
    useState<HTMLElement | null>(null)
  const [pendingImport, setPendingImport] = useState<BackupData | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [previousImport, setPreviousImport] = useState(() => {
    try {
      return sessionStorage.getItem(BEFORE_IMPORT_KEY)
    } catch {
      return null
    }
  })
  const [customBgImage, setCustomBgImage] = useState<string | null>(() =>
    loadCustomBackgroundImage()
  )
  const [customBgUploading, setCustomBgUploading] = useState(false)
  useEffect(() => {
    const syncImage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (!event.key || event.key === CUSTOM_BG_STORAGE_KEY)) {
        setCustomBgImage(loadCustomBackgroundImage())
      }
    }
    window.addEventListener("storage", syncImage)
    return () => window.removeEventListener("storage", syncImage)
  }, [])
  const commandBtnRef = useRef<HTMLButtonElement>(null)
  const notesBtnRef = useRef<HTMLButtonElement>(null)
  const [playOpeningIntro] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
  const introFinishRef = useRef<(() => void) | null>(null)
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
  useLayoutEffect(() => {
    themeRef.current = theme
    const root = document.documentElement
    root.classList.remove("light", "dark")
    root.classList.add(theme.mode)
    root.style.setProperty("--theme-accent", activePreset.spotlight)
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
    const root = document.getElementById("startpage")
    if (!root) return

    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    )
    if (
      !playOpeningIntro ||
      motionPreference.matches ||
      root.dataset.introPhase === "done"
    ) {
      completeOpeningIntro(root)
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
      motionPreference.removeEventListener("change", onMotionChange)
      if (raf1) window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
      if (fontTimer !== null) window.clearTimeout(fontTimer)
      // Flip data-intro-phase BEFORE cancelling WAAPI fill:"both" animations so
      // elements transition from WAAPI opacity:1 -> CSS opacity:1 in the same frame
      // with zero blank frame, zero style rewrite, and zero React re-render.
      completeOpeningIntro(root)
      for (const anim of animations) {
        anim.cancel()
      }
      animations.length = 0
    }

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) finishIntro()
    }
    motionPreference.addEventListener("change", onMotionChange)
    introFinishRef.current = finishIntro

    const APPLE_MOTION_EASE = "cubic-bezier(0.16, 1, 0.3, 1)"
    const APPLE_FADE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)"

    const pushAnim = (
      el: Element | null,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions
    ) => {
      const anim = animateOpeningIntro(el, keyframes, options)
      if (anim) animations.push(anim)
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
      motionPreference.removeEventListener("change", onMotionChange)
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
  }, [playOpeningIntro])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey ||
        event.repeat || event.isComposing || event.defaultPrevented
      ) return
      const key = event.key.toLowerCase()
      if (key !== "k" && key !== ".") return
      const alreadyOpen = key === "k" ? commandPaletteRef.current?.isOpen : notesOpen
      if (key === "k" && !alreadyOpen && commandPaletteRef.current?.resumeReturn()) {
        event.preventDefault()
        return
      }
      if (key === "." && !alreadyOpen) {
        const returning = document.querySelector(
          '[data-slot="morph-surface-shell"][aria-label="待办与便签"][data-state="closed"]'
        )
        if (returning && !returning.closest("[inert]")) {
          event.preventDefault()
          setNotesOpen(true)
          return
        }
      }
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
  const hasUnsaved =
    hasBookmarkDraft || isUnsaved(todoSave.status) || isUnsaved(noteSave.status)
  const unsavedSettings =
    isUnsaved(themeSave.status) || isUnsaved(engineSave.status) || isUnsaved(citySave.status)

  useEffect(() => {
    if (!unsavedSettings) return
    const id = toast.warning("设置未保存到本机，刷新后将还原", { duration: Infinity })
    return () => { toast.dismiss(id) }
  }, [unsavedSettings])

  useEffect(() => {
    if (!hasUnsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = "改动尚未保存"
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasUnsaved])

  const finishOpeningIntro = useCallback(() => {
    if (introFinishRef.current) {
      introFinishRef.current()
      return
    }
    const root = document.getElementById("startpage")
    if (root && root.getAttribute("data-intro-phase") !== "done") {
      completeOpeningIntro(root)
    }
  }, [])

  const handleOpenCreateBookmark = useCallback(
    (groupId?: string, anchorEl?: HTMLElement | null) => {
      finishOpeningIntro()
      setEditingBookmark(null)
      setDefaultDialogGroupId(groupId ?? "")
      setBookmarkDialogAnchor(
        anchorEl ??
          document.querySelector<HTMLElement>(
            '[data-morph-anchor="add-bookmark"]'
          )
      )
      setBookmarkDialogSession((n) => n + 1)
      setBookmarkDialogOpen(true)
    },
    [finishOpeningIntro]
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
            '[data-morph-anchor="manage-groups"]'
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
      const library = getLibrary()
      const current = library.bookmarks.find((item) => item.id === payload.id)
      if (!current || !editingBookmark) return "deleted" as const
      const merged = mergeFormEdit(editingBookmark, current, {
        ...payload,
        id: current.id,
        description: payload.description || undefined,
      })
      if (!merged) return "changed" as const
      const activeGroupId = bookmarkSectionRef.current?.activeGroupId ?? "all"
      if (activeGroupId !== "all" && merged.groupId !== activeGroupId) {
        const targetTab = document.querySelector<HTMLElement>(
          `[data-tab-id="${CSS.escape(merged.groupId)}"]`
        )
        setBookmarkDialogAnchor(targetTab)
      }
      const saved = library.save({
        bookmarks: (prev) =>
          prev.map((item) => (item.id === merged.id ? merged : item)),
      })
      if (saved) toast.success(`已更新书签「${merged.title}」`)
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
      const saved = saveLibrary({ bookmarks: (prev) => [...prev, next] })
      addedBookmarkRef.current = { item: next, saved }
    }
    return null
  }

  const handleBookmarkClosed = () => {
    const result = addedBookmarkRef.current
    if (!result) return
    addedBookmarkRef.current = null
    // After the form returns, release the parent so neither the command modal
    // nor a compact picker can block the notification's view/retry action.
    bookmarkSectionRef.current?.closePicker()
    if (commandPaletteRef.current?.isOpen) commandPaletteRef.current.close()
    if (!result.saved) return
    const added = result.item
    toast.success(`已添加书签「${added.title}」`, {
      action: {
        label: "查看",
        onClick() {
          // Let Sonner restore its opener before the card takes focus.
          const focused = document.activeElement
          if (focused instanceof HTMLElement && focused.closest("[data-sonner-toast]")) focused.blur()
          bookmarkSectionRef.current?.reveal(added.id)
        },
      },
    })
  }

  const handleDeleteBookmark = (bookmark: BookmarkItem) => {
    const prevIndex = bookmarks.findIndex((item) => item.id === bookmark.id)
    const saved = saveLibrary({
      bookmarks: (prev) => prev.filter((item) => item.id !== bookmark.id),
    })
    if (!saved) return
    toast.success(`已删除书签「${bookmark.title}」`, {
      action: {
        label: "撤回",
        onClick: () => {
          saveLibrary({ bookmarks: (prev) => restoreAt(prev, bookmark, prevIndex) })
        },
      },
    })
  }

  const handleSaveGroup = (payload: {
    id?: string
    name: string
    icon?: string
  }) => {
    if (payload.id) {
      const library = getLibrary()
      const current = library.groups.find((group) => group.id === payload.id)
      if (!current || !editingGroup) return "deleted" as const
      const merged = mergeFormEdit(editingGroup, current, { ...payload, id: current.id })
      if (!merged) return "changed" as const
      const saved = library.save({
        groups: (prev) => prev.map((g) => (g.id === merged.id ? merged : g)),
      })
      if (saved) toast.success(`已更新分组「${merged.name}」`)
    } else {
      const next: BookmarkGroup = {
        id: createId("grp"),
        name: payload.name,
        icon: payload.icon,
      }
      const saved = saveLibrary({ groups: (prev) => [...prev, next] })
      bookmarkSectionRef.current?.selectGroup(next.id)
      if (saved) toast.success(`已创建分组「${payload.name}」`)
    }
    return null
  }

  const handleReorderGroups = useCallback(
    (nextGroups: BookmarkGroup[]) => {
      saveLibrary({ groups: () => nextGroups })
    },
    [saveLibrary]
  )

  const handleReorderBookmarks = useCallback(
    (activeId: string, overId: string) => {
      if (activeId === overId) return
      saveLibrary({
        bookmarks: (prev) => {
          const oldIndex = prev.findIndex((b) => b.id === activeId)
          const newIndex = prev.findIndex((b) => b.id === overId)
          if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return prev
          const copy = [...prev]
          const [moved] = copy.splice(oldIndex, 1)
          copy.splice(newIndex, 0, moved)
          return copy
        },
      })
    },
    [saveLibrary]
  )

  const handleDeleteGroup = (group: BookmarkGroup) => {
    const fallbackGroup = groups.find((g) => g.id !== group.id)
    if (!fallbackGroup) return
    const prevGroupIndex = groups.findIndex((g) => g.id === group.id)
    const movedIds = new Set(
      bookmarks.filter((bm) => bm.groupId === group.id).map((bm) => bm.id)
    )
    const saved = saveLibrary({
      groups: (prev) => prev.filter((g) => g.id !== group.id),
      bookmarks: (prev) => prev.map((bm) =>
        bm.groupId === group.id ? { ...bm, groupId: fallbackGroup.id } : bm
      ),
    })
    if (bookmarkSectionRef.current?.activeGroupId === group.id) {
      bookmarkSectionRef.current.selectGroup("all")
    }
    if (!saved) return
    toast.success(
      `已删除分组「${group.name}」，原有书签已移至「${fallbackGroup.name}」`,
      {
        action: {
          label: "撤回",
          onClick: () => {
            saveLibrary({
              groups: (prev) => restoreAt(prev, group, prevGroupIndex),
              bookmarks: (prev) => prev.map((bm) =>
                movedIds.has(bm.id) && bm.groupId === fallbackGroup.id
                  ? { ...bm, groupId: group.id } : bm
              ),
            })
          },
        },
      }
    )
  }

  const getBackup = (): ExportBundle => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    theme,
    customBackgroundImage: customBgImage,
    engineId,
    groups,
    bookmarks,
    todos,
    notes,
    weatherCity,
  })

  const handleExport = () => {
    const backup = getBackup()
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `onll-startpage-backup-${backup.exportedAt.slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast.success("已导出本地配置备份")
  }

  const checkImport = (data: BackupData) => {
    if (!data.groups && !data.bookmarks) return null
    if (hasBookmarkDraft && (!data.groups || !data.bookmarks)) {
      return "请先保存书签和分组草稿，再单独导入其中一项"
    }
    if (!hasValidGroups(data.groups ?? groups, data.bookmarks ?? bookmarks)) {
      return "导入失败：书签所属分组不存在"
    }
    return null
  }

  const handleImport = async (source: File | string, anchor: HTMLElement | null) => {
    setSettingsError(null)
    try {
      const raw = typeof source === "string" ? source : await source.text()
      const data = await readBackup(JSON.parse(raw))
      const error = checkImport(data)
      if (error) {
        setSettingsError(error)
        return
      }
      setConfirmError(null)
      setPendingImport(data)
      setConfirmAnchor(anchor)
      setConfirmOpen(true)
    } catch {
      setSettingsError("导入失败：请选择有效的 JSON 备份")
    }
  }

  const handleConfirm = () => {
    const data: BackupData = pendingImport ?? {
      groups: DEFAULT_GROUPS,
      bookmarks: DEFAULT_BOOKMARKS,
      theme: DEFAULT_THEME,
      customBackgroundImage: null,
      engineId: SEARCH_ENGINES[0].id,
      notes: DEFAULT_NOTES,
      todos: DEFAULT_TODOS,
      weatherCity: DEFAULT_WEATHER_CITY,
    }
    // A different tab may have changed the other half of a partial backup
    // while the confirmation dialog was open.
    const error = checkImport(data)
    if (error) {
      setConfirmError(error)
      return
    }
    const changes: StorageChange[] = []
    if (data.groups) changes.push(prepareGroups(data.groups, true))
    if (data.bookmarks) changes.push(prepareBookmarks(data.bookmarks, true))
    if (data.notes) changes.push(noteSave.prepare(data.notes, true))
    if (data.todos) changes.push(todoSave.prepare(data.todos, true))
    if (data.theme) {
      const next = { ...data.theme }
      // A legacy theme-only file leaves this browser's image and its settings together.
      if (data.customBackgroundImage === undefined && customBgImage) {
        next.customBackground = theme.customBackground
      }
      next.mode = resolveThemeMode(getThemePreference(next), getThemeSchedule(next), getSystemPrefersDark())
      changes.push(themeSave.prepare(next))
    }
    if (data.engineId) changes.push(engineSave.prepare(data.engineId))
    if (data.weatherCity) changes.push(citySave.prepare(data.weatherCity))
    if (data.customBackgroundImage !== undefined) {
      changes.push({ key: CUSTOM_BG_STORAGE_KEY, raw: data.customBackgroundImage })
    }
    if (data.groups || data.bookmarks) {
      // Do not repopulate a deliberately empty import on the next launch,
      // even if bad data prevented the startup migration from finishing.
      changes.push({ key: STORAGE_KEYS.presetVersion, raw: PRESET_CATALOG_VERSION })
    }
    if (!pendingImport) changes.push(cacheSave.prepare(null))
    if (!commitStorage(changes)) {
      setConfirmError("保存失败，请释放空间或检查浏览器存储权限")
      return
    }
    if (data.customBackgroundImage !== undefined) setCustomBgImage(data.customBackgroundImage)
    if (data.groups || data.bookmarks) bookmarkSectionRef.current?.selectGroup("all")
    if (pendingImport) {
      const previous = JSON.stringify(getBackup())
      setPreviousImport(previous)
      try {
        sessionStorage.setItem(BEFORE_IMPORT_KEY, previous)
      } catch {
        // Keep the in-memory copy even if this tab's storage is full.
      }
    }
    setConfirmError(null)
    setConfirmOpen(false)
    toast.success(pendingImport ? "已导入备份配置" : "已恢复默认书签与界面设置")
  }

  const saveWallpaper = (image: string | null, nextTheme: ThemeSettings) => {
    const saved = commitStorage([
      { key: CUSTOM_BG_STORAGE_KEY, raw: image },
      themeSave.prepare(nextTheme),
    ])
    if (saved) setCustomBgImage(image)
    else setSettingsError("保存壁纸失败，请释放空间或检查浏览器存储权限")
    return saved
  }

  const handleUploadCustomBg = async (file: File) => {
    setSettingsError(null)
    setCustomBgUploading(true)
    try {
      const processed = await processCustomBackgroundFile(file)
      const current = themeRef.current
      const saved = saveWallpaper(processed.dataUrl, {
        ...current,
        backgroundType: "custom-image",
        customBackground: normalizeCustomBackground({
          ...DEFAULT_CUSTOM_BACKGROUND,
          ...current.customBackground,
          fileName: file.name,
          sizeBytes: processed.sizeBytes,
          naturalWidth: processed.width,
          naturalHeight: processed.height,
        }),
      })
      if (saved) {
        toast.success(processed.compressed
          ? `已自动优化并应用自定义壁纸（${formatBytes(processed.sizeBytes)}）`
          : "已应用自定义壁纸")
      }
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : "上传自定义壁纸失败")
    } finally {
      setCustomBgUploading(false)
    }
  }

  const handleRemoveCustomBg = () => {
    setSettingsError(null)
    const saved = saveWallpaper(null, {
      ...theme,
      customBackground: {
        ...normalizeCustomBackground(theme.customBackground),
        fileName: undefined,
        sizeBytes: undefined,
        naturalWidth: undefined,
        naturalHeight: undefined,
      },
    })
    if (saved) toast.success("已移除自定义壁纸")
  }

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
        <div className="relative isolate h-svh w-full overflow-hidden">
          <div
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
            aria-hidden="true"
          >
            <div data-intro-stage className="absolute inset-0 origin-center">
              <PageBackground theme={theme} customBgImage={customBgImage} backgroundClocks={backgroundClocks} />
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

          <StartpageScrollLayout
            toolbar={
              <>
                <WeatherPill
                  city={weatherCity}
                  snapshot={weatherCache}
                  themeMode={theme.mode}
                  spotlightColor={activePreset.spotlight}
                  onChangeCity={setWeatherCity}
                  onUpdateSnapshot={setWeatherCache}
                />

                <div className="flex shrink-0 items-center gap-1.5 max-[360px]:gap-1 sm:gap-2">
                  <button
                    ref={commandBtnRef}
                    data-intro="nav"
                    data-morph-trigger
                    type="button"
                    onClick={(e) => commandPaletteRef.current?.open(e.currentTarget)}
                    aria-label="打开命令面板"
                    className="glass-pill group inline-flex size-9 items-center justify-center gap-2 rounded-full text-xs font-medium text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:w-auto sm:px-3"
                  >
                    <ToolbarSpotlight theme={theme.mode} color={activePreset.spotlight} />
                    <PaletteIcon className="size-4 transition-transform duration-150 group-active:scale-90 sm:size-3.5" />
                    <span className="hidden sm:inline">命令面板</span>
                    <kbd className="toolbar-secondary-label hidden rounded-sm bg-foreground/8 px-1.5 py-0.5 text-[10px] text-foreground/85 sm:inline">
                      {shortcutModifier} K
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
                    <ToolbarSpotlight theme={theme.mode} color={activePreset.spotlight} />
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
                          className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center overflow-hidden rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground tabular-nums shadow-xs"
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
                    onRestorePrevious={previousImport ? (anchor) => handleImport(previousImport, anchor) : undefined}
                    error={settingsError}
                    onClearError={() => setSettingsError(null)}
                    onRequestReset={(anchor) => {
                      setSettingsError(null)
                      setConfirmError(null)
                      setPendingImport(null)
                      setConfirmAnchor(anchor ?? null)
                      setConfirmOpen(true)
                    }}
                  />

                  <SimpleTooltip content="在 GitHub 查看源码" side="bottom">
                    <a
                      data-intro="nav"
                      href="https://github.com/kannafay/onll.cn"
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={0}
                      aria-label="ONLL 的 GitHub 仓库"
                      className="glass-pill group pointer-events-auto inline-flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <ToolbarSpotlight theme={theme.mode} color={activePreset.spotlight} />
                      <EngineIcon
                        engineId="github"
                        className="motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-active:scale-90"
                      />
                    </a>
                  </SimpleTooltip>
                </div>
              </>
            }
          >

          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-7 px-5 pt-[clamp(76px,11vh,118px)] pb-8 sm:gap-11 sm:px-6 sm:pt-[clamp(96px,14vh,176px)] sm:pb-10">
            <div className="startpage-hero flex flex-col items-center gap-5 sm:gap-6">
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
            ref={bookmarkSectionRef}
            groups={groups}
            bookmarks={bookmarks}
            themeMode={theme.mode}
            spotlightColor={activePreset.spotlight}
            onIntroInterrupt={finishOpeningIntro}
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
            className="mx-auto mt-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-4 pt-2 pb-5 text-[11px] text-foreground/85 sm:px-6 sm:pb-6 sm:text-xs"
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
          </StartpageScrollLayout>

        <BookmarkDialog
          open={bookmarkDialogOpen}
          sessionKey={bookmarkDialogSession}
          anchorEl={bookmarkDialogAnchor}
          onOpenChange={setBookmarkDialogOpen}
          onClosed={handleBookmarkClosed}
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
            const saved = setEngineId(id)
            const target = SEARCH_ENGINES.find((e) => e.id === id)
            if (saved && target) toast.success(`已切换搜索引擎为 ${target.name}`)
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
            const saved = setTheme((prev) => ({ ...prev, backgroundType: nextBgType }))
            const styleMeta = BACKGROUND_STYLES.find((s) => s.id === nextBgType)
            if (saved && styleMeta) {
              toast.success(`已切换背景风格：${styleMeta.name}`)
            }
          }}
          onSelectColorPreset={(presetId) => {
            const saved = setTheme((prev) => patchBackgroundPreset(prev, presetId))
            const preset = BACKGROUND_COLOR_PRESETS.find(
              (p) => p.id === presetId
            )
            if (saved && preset) {
              toast.success(`已切换色彩方案：${preset.name}`)
            }
          }}
          onOpenNotesDrawer={(anchor) => {
            setNotesAnchor(anchor)
            setNotesOpen(true)
          }}
          onCreateBookmark={(anchor) => {
            const groupId = bookmarkSectionRef.current?.activeGroupId
            handleOpenCreateBookmark(groupId === "all" ? undefined : groupId, anchor)
          }}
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
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          onClosed={() => setPendingImport(null)}
          anchorEl={confirmAnchor}
          transparentAnchor
          placement="center"
          maxWidth={412}
          targetRadius={20}
          backdrop
          showCloseButton
          themeMode={theme.mode}
          ariaLabel={pendingImport ? "确认导入备份" : "确认恢复默认设置"}
          contentClassName="flex flex-col gap-3 py-5 text-sm"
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
          <div data-morph-stagger className="mx-5 flex shrink-0 items-center gap-3 pr-9">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/12 text-rose-500 shadow-[inset_0_1px_0_var(--glass-highlight)] dark:text-rose-400">
              <TriangleAlertIcon className="size-4.5" />
            </span>
            <h2 className="text-[15px] leading-snug font-semibold tracking-tight text-foreground">
              {pendingImport ? "导入备份？" : "恢复默认设置？"}
            </h2>
          </div>
          <MorphBody className="gap-4.5 px-5">
            <div data-morph-stagger className="flex flex-col gap-1">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {pendingImport
                  ? importSummary(pendingImport, !!customBgImage)
                  : "将重置书签、分组、便签、待办、搜索引擎、天气城市和背景主题。"}
              </p>
              {confirmError && <p role="alert" className="text-xs leading-relaxed text-destructive">{confirmError}</p>}
            </div>
            <div
              data-morph-stagger
              className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground/[0.07] pt-4"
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
              <div className="ml-auto flex items-center gap-2">
                <GlassActionButton
                  themeMode={theme.mode}
                  spotlightColor={activePreset.spotlight}
                  variant="secondary"
                  className="px-4"
                  onClick={() => setConfirmOpen(false)}
                >
                  取消
                </GlassActionButton>
                <GlassActionButton
                  themeMode={theme.mode}
                  spotlightColor={activePreset.spotlight}
                  variant="destructive"
                  className="px-4"
                  onClick={handleConfirm}
                >
                  <RotateCcwIcon className="size-3.5" />
                  <span>{pendingImport ? "确认导入" : "确认重置"}</span>
                </GlassActionButton>
              </div>
            </div>
          </MorphBody>
        </MorphSurface>

          <Toaster theme={theme.mode} position="bottom-center" />
        </div>
      </TooltipProvider>
    </MotionConfig>
  )
}

export default App
