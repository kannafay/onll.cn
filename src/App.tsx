import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { OverlayScrollbarsComponent } from "overlayscrollbars-react"
import {
  CommandIcon,
  NotebookPenIcon,
  ShieldCheckIcon,
} from "lucide-react"
import { toast } from "sonner"
import Aurora from "@/components/Aurora"
import { gsap, useGSAP } from "@/lib/gsap"
import {
  BookmarkDialog,
  GroupDialog,
} from "@/components/startpage/BookmarkDialogs"
import { BookmarkSection } from "@/components/startpage/BookmarkSection"
import { ClockHero } from "@/components/startpage/ClockHero"
import { CommandPalette } from "@/components/startpage/CommandPalette"
import { NotesTodoSheet } from "@/components/startpage/NotesTodoSheet"
import { SearchBar } from "@/components/startpage/SearchBar"
import { ThemeModePopover } from "@/components/startpage/ThemeModePopover"
import { ThemeSettingsPopover } from "@/components/startpage/ThemeSettingsPopover"
import { WeatherPill } from "@/components/startpage/WeatherPill"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  AURORA_PRESETS,
  DEFAULT_BOOKMARKS,
  DEFAULT_GROUPS,
  DEFAULT_NOTES,
  DEFAULT_THEME,
  DEFAULT_TODOS,
  DEFAULT_WEATHER_CITY,
  SEARCH_ENGINES,
  STORAGE_KEYS,
} from "@/data/presets"
import { useLocalStorage } from "@/hooks/useLocalStorage"
import {
  getSystemPrefersDark,
  getThemePreference,
  getThemeSchedule,
  resolveThemeMode,
} from "@/lib/theme"
import { createId } from "@/lib/url"
import type {
  AuroraIntensity,
  BookmarkGroup,
  BookmarkItem,
  ExportBundle,
  NoteItem,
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

const AURORA_INTENSITY_CONFIG: Record<
  AuroraIntensity,
  {
    darkBrightness: number
    lightBrightness: number
    height: number
    opacity: number
    glow: number
  }
> = {
  subtle: {
    darkBrightness: 0.34,
    lightBrightness: 0.42,
    height: 0.27,
    opacity: 0.58,
    glow: 0.32,
  },
  soft: {
    darkBrightness: 0.5,
    lightBrightness: 0.56,
    height: 0.34,
    opacity: 0.72,
    glow: 0.44,
  },
  vivid: {
    darkBrightness: 0.74,
    lightBrightness: 0.76,
    height: 0.44,
    opacity: 0.86,
    glow: 0.56,
  },
}

export function App() {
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
  const [todos, setTodos] = useLocalStorage<TodoItem[]>(
    STORAGE_KEYS.todos,
    DEFAULT_TODOS
  )
  const [notes, setNotes] = useLocalStorage<NoteItem[]>(
    STORAGE_KEYS.notes,
    DEFAULT_NOTES
  )
  const [weatherCity, setWeatherCity] = useLocalStorage<WeatherCity>(
    STORAGE_KEYS.weatherCity,
    DEFAULT_WEATHER_CITY
  )
  const [weatherCache, setWeatherCache] =
    useLocalStorage<WeatherSnapshot | null>(STORAGE_KEYS.weatherCache, null)

  const [activeGroupId, setActiveGroupId] = useState<string>("all")
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandAnchor, setCommandAnchor] = useState<HTMLElement | null>(null)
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
  const commandBtnRef = useRef<HTMLButtonElement>(null)
  const notesBtnRef = useRef<HTMLButtonElement>(null)
  const [playOpeningIntro] = useState<boolean>(() => {
    if (typeof window === "undefined") return false
    return !(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
    )
  })
  const appRootRef = useRef<HTMLDivElement>(null)
  const themeRef = useRef<ThemeSettings>(theme)
  const themeSwitchTokenRef = useRef(0)
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  )

  const themePreference = getThemePreference(theme)
  const themeSchedule = getThemeSchedule(theme)
  const activePreset =
    AURORA_PRESETS.find((preset) => preset.id === theme.auroraPresetId) ??
    AURORA_PRESETS[0]
  const intensity =
    AURORA_INTENSITY_CONFIG[theme.auroraIntensity ?? "soft"] ??
    AURORA_INTENSITY_CONFIG.soft
  const auroraStops =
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
      const next =
        typeof updater === "function"
          ? (updater as (p: ThemeSettings) => ThemeSettings)(prev)
          : updater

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
        vt.finished.finally(cleanup)
      } else {
        applySync()
        window.requestAnimationFrame(cleanup)
      }
    },
    [setTheme]
  )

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

  useGSAP(
    () => {
      const root = appRootRef.current
      if (!root) return
      const reduceMotion =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
      if (!playOpeningIntro || reduceMotion) {
        root.setAttribute("data-intro-phase", "done")
        gsap.set("[data-intro]", { clearProps: "opacity,transform,clipPath" })
        return
      }

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          root.setAttribute("data-intro-phase", "done")
          gsap.set("[data-intro]", { clearProps: "opacity,transform,clipPath" })
        },
      })

      tl.fromTo(
        '[data-intro="bg-glow"]',
        { opacity: 0 },
        {
          opacity: 1,
          duration: 1.25,
          ease: "power2.out",
        },
        0.02
      )
        .fromTo(
          '[data-intro="nav"]',
        { opacity: 0, y: -14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.72,
          clearProps: "transform",
        },
        0.1
      )
        .fromTo(
          '[data-intro="clock-digits"]',
          {
            opacity: 0.01,
            y: 34,
            clipPath: "inset(0% 0% 100% 0%)",
          },
          {
            opacity: 1,
            y: 0,
            clipPath: "inset(-20% -15% -20% -15%)",
            duration: 0.88,
            clearProps: "clipPath,transform",
          },
          0.24
        )
        .fromTo(
          '[data-intro="clock-meta"]',
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            clearProps: "transform",
          },
          0.38
        )
        .fromTo(
          '[data-intro="search-bar"]',
          { opacity: 0, y: 22, scale: 0.968 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.82,
            clearProps: "transform",
          },
          0.46
        )
        .fromTo(
          '[data-intro="search-hints"]',
          { opacity: 0, y: 8 },
          {
            opacity: 1,
            y: 0,
            duration: 0.62,
            clearProps: "transform",
          },
          0.6
        )
        .fromTo(
          '[data-intro="bm-toolbar"]',
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.74,
            clearProps: "transform",
          },
          0.66
        )

      const sheenEl = root.querySelector("[data-intro-sheen]")
      if (sheenEl) {
        tl.fromTo(
          sheenEl,
          { xPercent: -120, opacity: 0 },
          { xPercent: 420, duration: 0.96, ease: "power2.inOut" },
          0.56
        ).to(
          sheenEl,
          {
            keyframes: [
              { opacity: 0.9, duration: 0.28, ease: "power1.out" },
              { opacity: 0.55, duration: 0.38, ease: "none" },
              { opacity: 0, duration: 0.3, ease: "power1.in" },
            ],
          },
          0.56
        )
      }

      const cards = Array.from(
        root.querySelectorAll<HTMLElement>('[data-intro="bm-card"]')
      )
      if (cards.length > 0) {
        const cols =
          window.innerWidth >= 1024 ? 4 : window.innerWidth >= 640 ? 3 : 2
        const rows = new Map<number, HTMLElement[]>()
        cards.forEach((card, index) => {
          const row = Math.floor(index / cols)
          const bucket = rows.get(row)
          if (bucket) bucket.push(card)
          else rows.set(row, [card])
        })
        rows.forEach((rowCards, rowIndex) => {
          tl.fromTo(
            rowCards,
            { opacity: 0, y: 22, scale: 0.98 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.74,
              clearProps: "transform",
            },
            0.78 + rowIndex * 0.11
          )
        })
      }

      tl.fromTo(
        '[data-intro="footer"]',
        { opacity: 0, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.64,
          clearProps: "transform",
        },
        1.22
      ).call(
        () => {
          root.setAttribute("data-intro-phase", "done")
        },
        undefined,
        1.55
      )
    },
    { scope: appRootRef }
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setCommandAnchor(commandBtnRef.current)
        setCommandOpen((prev) => !prev)
      } else if ((event.metaKey || event.ctrlKey) && event.key === ".") {
        event.preventDefault()
        setNotesAnchor(notesBtnRef.current)
        setNotesOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const pendingTodoCount = todos.filter((item) => !item.done).length

  const handleOpenCreateBookmark = useCallback(
    (groupId?: string, anchorEl?: HTMLElement | null) => {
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
    [groups]
  )

  const handleOpenEditBookmark = useCallback(
    (bm: BookmarkItem, anchorEl?: HTMLElement | null) => {
      setEditingBookmark(bm)
      setBookmarkDialogAnchor(anchorEl ?? null)
      setBookmarkDialogSession((n) => n + 1)
      setBookmarkDialogOpen(true)
    },
    []
  )

  const handleOpenCreateGroup = useCallback(
    (anchorEl?: HTMLElement | null) => {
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
    []
  )

  const handleOpenEditGroup = useCallback(
    (group: BookmarkGroup, anchorEl?: HTMLElement | null) => {
      setEditingGroup(group)
      setGroupDialogAnchor(anchorEl ?? null)
      setGroupDialogSession((n) => n + 1)
      setGroupDialogOpen(true)
    },
    []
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

  const handleResetDefaults = () => {
    setTheme(DEFAULT_THEME)
    setEngineId(SEARCH_ENGINES[0].id)
    setGroups(DEFAULT_GROUPS)
    setBookmarks(DEFAULT_BOOKMARKS)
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
            <div data-intro="bg-glow" className="absolute inset-0">
              {AURORA_PRESETS.map((preset) => {
                const stops =
                  theme.mode === "dark" ? preset.darkStops : preset.lightStops
                const isActive = preset.id === activePreset.id
                return (
                  <div
                    key={preset.id}
                    className="absolute inset-0 transition-opacity duration-500 ease-out"
                    style={{
                      opacity: isActive
                        ? theme.mode === "dark"
                          ? 0.42
                          : 0.32
                        : 0,
                      background: `radial-gradient(ellipse 95% 52% at 24% -8%, ${stops[0]} 0%, transparent 62%), radial-gradient(ellipse 85% 48% at 78% -6%, ${stops[2] ?? stops[1]} 0%, transparent 60%)`,
                    }}
                  />
                )
              })}
            </div>
            <Aurora
              colorStops={auroraStops}
              amplitude={0.82}
              blend={0.65}
              speed={0.45}
              height={intensity.height}
              layers={2}
              glow={intensity.glow}
              opacity={intensity.opacity}
              brightness={
                theme.mode === "dark"
                  ? intensity.darkBrightness
                  : intensity.lightBrightness
              }
              lightMode={theme.mode === "light"}
              paused={theme.auroraPaused}
              intro={playOpeningIntro}
              dpr={1}
              mouseInteraction
            />
            <div
              className="absolute inset-0"
              style={{
                opacity: theme.mode === "dark" ? 1 : 0,
                background:
                  "linear-gradient(180deg, rgba(6, 8, 15, 0.24) 0%, rgba(6, 8, 15, 0.48) 38%, rgba(6, 8, 15, 0.92) 76%, #06080f 100%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                opacity: theme.mode === "light" ? 1 : 0,
                background:
                  "linear-gradient(180deg, rgba(238, 242, 248, 0.14) 0%, rgba(238, 242, 248, 0.42) 42%, rgba(238, 242, 248, 0.92) 78%, #eef2f8 100%)",
              }}
            />
            <div
              className="noise-overlay absolute inset-0"
              style={{ opacity: theme.mode === "dark" ? 0.028 : 0.016 }}
            />
          </div>

          <OverlayScrollbarsComponent
            defer
            options={SCROLLBAR_OPTIONS}
            className="relative z-10 h-svh w-full"
          >
            <div className="flex min-h-svh flex-col overflow-x-clip">
              <nav
                data-intro="nav"
                aria-label="顶部工具栏"
                className="relative z-30 mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-5"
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
              type="button"
              onClick={(e) => {
                setCommandAnchor(e.currentTarget)
                setCommandOpen(true)
              }}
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
              onChangeTheme={handleChangeTheme}
              onExport={handleExport}
              onImport={handleImport}
              onResetDefaults={handleResetDefaults}
            />
          </div>
          </nav>

          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-5 pb-6 sm:gap-11 sm:px-6 sm:pt-[9vh] sm:pb-10">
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
              onOpenCommand={(anchorEl) => {
                setCommandAnchor(anchorEl ?? commandBtnRef.current)
                setCommandOpen(true)
              }}
            />
          </div>

          <BookmarkSection
            groups={groups}
            bookmarks={bookmarks}
            activeGroupId={activeGroupId}
            themeMode={theme.mode}
            spotlightColor={activePreset.spotlight}
            onSelectGroup={setActiveGroupId}
            onCreateGroup={handleOpenCreateGroup}
            onEditGroup={handleOpenEditGroup}
            onDeleteGroup={handleDeleteGroup}
            onReorderGroups={handleReorderGroups}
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
          open={commandOpen}
          anchorEl={commandAnchor}
          onOpenChange={setCommandOpen}
          bookmarks={bookmarks}
          groups={groups}
          activeEngineId={engineId}
          themeMode={theme.mode}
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
          onSelectAuroraPreset={(presetId) => {
            setTheme((prev) => ({ ...prev, auroraPresetId: presetId }))
            const preset = AURORA_PRESETS.find((p) => p.id === presetId)
            if (preset) toast.success(`已切换极光配色：${preset.name}`)
          }}
          onOpenNotesDrawer={() => {
            setNotesAnchor(notesBtnRef.current)
            setNotesOpen(true)
          }}
          onCreateBookmark={() =>
            handleOpenCreateBookmark(
              activeGroupId === "all" ? undefined : activeGroupId
            )
          }
          onCreateGroup={() => handleOpenCreateGroup()}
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
        />

          <Toaster theme={theme.mode} position="bottom-center" />
        </div>
      </TooltipProvider>
    </MotionConfig>
  )
}

export default App
