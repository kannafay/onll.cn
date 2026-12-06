import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Carousel, type CarouselInstance, type CarouselOptions } from "@fancyapps/ui"
import "@fancyapps/ui/dist/carousel/carousel.css"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleOffIcon,
  DownloadIcon,
  ImageIcon,
  MousePointerClickIcon,
  PaletteIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SparkleIcon,
  SparklesIcon,
  SunDimIcon,
  SunIcon,
  SunMediumIcon,
  UploadIcon,
  XIcon,
  ZapIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { CustomBackgroundControls } from "@/components/startpage/CustomBackgroundControls"
import { CustomWallpaperLayer } from "@/components/startpage/CustomWallpaperLayer"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  BACKGROUND_COLOR_PRESETS,
  BACKGROUND_STYLES,
  getActiveBackgroundPreset,
  getActiveBackgroundType,
  patchBackgroundPreset,
} from "@/data/presets"
import { normalizeCustomBackground } from "@/lib/customBackground"
import type {
  AuroraIntensity,
  BackgroundColorPreset,
  BackgroundType,
  CustomBackgroundSettings,
  ThemeMode,
  ThemeSettings,
} from "@/types/startpage"

const EXPANDED_MAX_WIDTH = 348
const EXPANDED_OFFSET_Y = 44

const INTENSITY_OPTIONS: {
  value: AuroraIntensity
  label: string
  Icon: typeof SunIcon
}[] = [
  { value: "subtle", label: "微光", Icon: SunDimIcon },
  { value: "soft", label: "柔和", Icon: SunMediumIcon },
  { value: "vivid", label: "明亮", Icon: SunIcon },
]

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
  mass: 0.78,
}

const SECTION_HEIGHT_TRANSITION = "height 280ms cubic-bezier(0.16, 1, 0.3, 1)"

function AnimatedSectionHeight({
  sectionKey,
  children,
}: {
  sectionKey: string
  children: React.ReactNode
}) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const lastHeightRef = useRef<number | null>(null)
  const lastWidthRef = useRef<number | null>(null)
  const isAnimatingRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  const syncHeight = (allowAnimate: boolean) => {
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner) return

    const nextWidth = Math.round(inner.offsetWidth)
    const nextHeight = Math.ceil(inner.offsetHeight)
    if (nextWidth <= 0 || nextHeight <= 0) return

    // Never lock or animate height on initial mount or when container width changes
    // (e.g. while MorphSurface constrains the shell to maxWidth during open measurement)
    if (
      lastHeightRef.current === null ||
      lastWidthRef.current === null ||
      Math.abs(lastWidthRef.current - nextWidth) > 1
    ) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      isAnimatingRef.current = false
      outer.style.transition = "none"
      outer.style.height = ""
      lastWidthRef.current = nextWidth
      lastHeightRef.current = nextHeight
      return
    }

    if (nextHeight === lastHeightRef.current) return

    const reduceMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

    const fromHeight = isAnimatingRef.current
      ? outer.offsetHeight
      : lastHeightRef.current

    lastHeightRef.current = nextHeight

    if (!allowAnimate || reduceMotion || Math.abs(fromHeight - nextHeight) <= 1) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      isAnimatingRef.current = false
      outer.style.transition = "none"
      outer.style.height = ""
      return
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }

    isAnimatingRef.current = true
    outer.style.transition = "none"
    outer.style.height = `${fromHeight}px`
    void outer.offsetHeight
    outer.style.transition = SECTION_HEIGHT_TRANSITION
    outer.style.height = `${nextHeight}px`

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      isAnimatingRef.current = false
      if (outerRef.current) {
        outerRef.current.style.transition = "none"
        outerRef.current.style.height = ""
      }
    }, 310)
  }

  useLayoutEffect(() => {
    syncHeight(true)
  }, [sectionKey])

  useEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    const observer = new ResizeObserver(() => {
      syncHeight(true)
    })
    observer.observe(inner)
    return () => {
      observer.disconnect()
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  return (
    <div ref={outerRef} className="relative overflow-hidden">
      <div ref={innerRef} className="relative">
        {children}
      </div>
    </div>
  )
}

const POINTER_STRENGTH_TABS: {
  value: number
  label: string
  Icon: typeof SparklesIcon
}[] = [
  { value: 0, label: "关闭", Icon: CircleOffIcon },
  { value: 25, label: "轻微", Icon: SparkleIcon },
  { value: 55, label: "适中", Icon: SparklesIcon },
  { value: 100, label: "强烈", Icon: ZapIcon },
]

const DOT_GRID_PREVIEW_DOTS = Array.from({ length: 45 }, (_, idx) => {
  const col = idx % 9
  const row = Math.floor(idx / 9)
  const cx = 14 + col * 16.5
  const cy = 12 + row * 15
  const dist = Math.hypot((col - 2.6) / 3.4, (row - 1.6) / 2.3)
  const glow = Math.max(0, 1 - dist * 0.72)
  return { cx, cy, glow }
})

const ASCII_PREVIEW_ROWS = [
  " . : * + # @ S % # + * : . ",
  ": + # % S @ X 8 S % # * : .",
  " . * # S 8 X 0 X 8 S # + : ",
  "  . : + * # % S % # * + :  ",
]

function resolvePointerStrengthTab(raw?: number): number {
  const safe = Math.min(100, Math.max(0, Math.round(raw ?? 55)))
  if (safe === 0) return 0
  if (safe < 40) return 25
  if (safe < 78) return 55
  return 100
}

interface ThemeSettingsPopoverProps {
  theme: ThemeSettings
  spotlightColor: string
  customBgImage: string | null
  customBgUploading?: boolean
  onChangeTheme: (
    updater: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)
  ) => void
  onUploadCustomBg: (file: File) => void
  onRemoveCustomBg: () => void
  onExport: () => void
  onImport: (file: File) => void
  onRequestReset: (anchorEl?: HTMLElement | null) => void
}

function StaticBackgroundPreview({
  type,
  preset,
  mode,
  customBgImage,
  customBgSettings,
}: {
  type: BackgroundType
  preset: BackgroundColorPreset
  mode: ThemeMode
  customBgImage: string | null
  customBgSettings: CustomBackgroundSettings
}) {
  const isDark = mode === "dark"
  const stops = isDark ? preset.darkStops : preset.lightStops
  const c0 = stops[0] ?? preset.spotlight
  const c1 = stops[1] ?? preset.spotlight
  const c2 = stops[2] ?? c0
  const c3 = stops[3] ?? c1
  const baseBg = isDark ? "#070a13" : "#edf2fa"

  if (type === "custom-image") {
    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={{ backgroundColor: baseBg }}
      >
        {customBgImage ? (
          <>
            <CustomWallpaperLayer
              imageDataUrl={customBgImage}
              settings={customBgSettings}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: isDark
                  ? `rgba(6, 8, 15, ${customBgSettings.overlay / 100})`
                  : `rgba(238, 242, 248, ${customBgSettings.overlay / 100})`,
                backdropFilter:
                  customBgSettings.blur > 0
                    ? `blur(${(customBgSettings.blur * 0.28).toFixed(1)}px)`
                    : undefined,
                WebkitBackdropFilter:
                  customBgSettings.blur > 0
                    ? `blur(${(customBgSettings.blur * 0.28).toFixed(1)}px)`
                    : undefined,
              }}
            />
          </>
        ) : (
          <div
            className="flex h-full w-full items-start justify-center pt-3.5"
            style={{
              background: isDark
                ? `radial-gradient(ellipse 85% 75% at 50% 25%, color-mix(in srgb, ${preset.spotlight} 26%, rgba(15, 23, 42, 0.8)) 0%, #070a13 100%)`
                : `radial-gradient(ellipse 85% 75% at 50% 25%, color-mix(in srgb, ${preset.spotlight} 20%, rgba(255, 255, 255, 0.92)) 0%, #e7eef8 100%)`,
            }}
          >
            <span className="flex size-7 items-center justify-center rounded-full border border-foreground/12 bg-foreground/[0.06] text-muted-foreground/85 backdrop-blur-xs">
              <ImageIcon className="size-3.5" />
            </span>
          </div>
        )}
      </div>
    )
  }

  if (type === "color-bends") {
    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={{ backgroundColor: baseBg }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: isDark
              ? `radial-gradient(ellipse 80% 55% at 22% 28%, color-mix(in srgb, ${c0} 62%, transparent) 0%, transparent 68%), radial-gradient(ellipse 75% 60% at 78% 68%, color-mix(in srgb, ${c2} 54%, transparent) 0%, transparent 70%), radial-gradient(ellipse 60% 45% at 55% 42%, color-mix(in srgb, ${c1} 48%, transparent) 0%, transparent 72%)`
              : `radial-gradient(ellipse 82% 58% at 22% 28%, color-mix(in srgb, ${c0} 44%, transparent) 0%, transparent 68%), radial-gradient(ellipse 78% 62% at 78% 68%, color-mix(in srgb, ${c2} 42%, transparent) 0%, transparent 70%), radial-gradient(ellipse 64% 48% at 55% 42%, color-mix(in srgb, ${c1} 36%, transparent) 0%, transparent 72%)`,
          }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-x-6 top-[16%] h-6 -rotate-[18deg] blur-[5px]"
          style={{
            background: `linear-gradient(90deg, transparent 4%, ${c0} 28%, #ffffff 52%, ${c2} 76%, transparent 96%)`,
            opacity: isDark ? 0.88 : 0.72,
          }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-x-6 top-[22%] h-[2.5px] -rotate-[18deg]"
          style={{
            background: `linear-gradient(90deg, transparent 8%, ${c1} 32%, rgba(255,255,255,0.95) 54%, ${c3} 78%, transparent 94%)`,
            opacity: isDark ? 0.92 : 0.78,
          }}
        />
        <span
          aria-hidden="true"
          className="absolute -inset-x-6 top-[46%] h-5 rotate-[11deg] blur-[7px]"
          style={{
            background: `linear-gradient(90deg, transparent 6%, ${c1} 36%, ${c3} 68%, transparent 94%)`,
            opacity: isDark ? 0.56 : 0.44,
          }}
        />
      </div>
    )
  }

  if (type === "aurora") {
    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={{ backgroundColor: baseBg }}
      >
        <span
          aria-hidden="true"
          className="absolute -inset-x-3 -top-3 h-[74%] blur-[10px]"
          style={{
            background: `linear-gradient(108deg, ${c0} 0%, ${c1} 42%, ${c2} 74%, ${c3} 100%)`,
            opacity: isDark ? 0.78 : 0.58,
            borderRadius: "0 0 55% 45% / 0 0 38% 52%",
          }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[56%] blur-[6px]"
          style={{
            background: `radial-gradient(ellipse 65% 85% at 28% 12%, ${c2} 0%, transparent 72%), radial-gradient(ellipse 60% 80% at 76% 18%, ${c1} 0%, transparent 70%)`,
            opacity: isDark ? 0.75 : 0.55,
          }}
        />
      </div>
    )
  }

  if (type === "dot-grid") {
    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={{ backgroundColor: baseBg }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle 58px at 30% 34%, color-mix(in srgb, ${preset.spotlight} ${isDark ? 30 : 22}%, transparent) 0%, transparent 72%)`,
          }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 160 88"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
        >
          {DOT_GRID_PREVIEW_DOTS.map((dot, idx) => (
            <circle
              key={idx}
              cx={dot.cx}
              cy={dot.cy}
              r={1.7 + dot.glow * 1.45}
              fill={dot.glow > 0.28 ? preset.spotlight : isDark ? preset.dotDarkBase : preset.dotLightBase}
              fillOpacity={0.42 + dot.glow * 0.58}
            />
          ))}
        </svg>
      </div>
    )
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ backgroundColor: baseBg }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: isDark
            ? `radial-gradient(ellipse 95% 65% at 50% 30%, color-mix(in srgb, ${c1} 34%, transparent) 0%, transparent 72%), radial-gradient(ellipse 75% 55% at 75% 40%, color-mix(in srgb, ${c2} 26%, transparent) 0%, transparent 74%)`
            : `radial-gradient(ellipse 95% 65% at 50% 30%, color-mix(in srgb, ${c1} 26%, transparent) 0%, transparent 72%), radial-gradient(ellipse 75% 55% at 75% 40%, color-mix(in srgb, ${c2} 22%, transparent) 0%, transparent 74%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1.5 flex flex-col items-center font-mono text-[8.5px] leading-[11.5px] font-semibold tracking-[0.06em] whitespace-pre select-none"
        style={{
          backgroundImage: `linear-gradient(95deg, ${c0} 0%, ${c1} 36%, ${c2} 70%, ${c3} 100%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
          opacity: isDark ? 0.92 : 0.78,
        }}
      >
        {ASCII_PREVIEW_ROWS.map((row, idx) => (
          <span key={idx}>{row}</span>
        ))}
      </div>
    </div>
  )
}

function BackgroundStyleCarousel({
  backgroundType,
  activePreset,
  themeMode,
  customBgImage,
  customBgSettings,
  onSelectStyle,
}: {
  backgroundType: BackgroundType
  activePreset: BackgroundColorPreset
  themeMode: ThemeMode
  customBgImage: string | null
  customBgSettings: CustomBackgroundSettings
  onSelectStyle: (type: BackgroundType) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const instanceRef = useRef<CarouselInstance | null>(null)
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null)
  const wheelLockRef = useRef(0)
  const totalPages = Math.max(1, Math.ceil(BACKGROUND_STYLES.length / 2))
  const initialSlideIndex = Math.max(
    0,
    BACKGROUND_STYLES.findIndex((s) => s.id === backgroundType)
  )
  const initialPageIndex = Math.min(
    totalPages - 1,
    Math.floor(initialSlideIndex / 2)
  )
  const initialPageIndexRef = useRef(initialPageIndex)

  const [pageIndex, setPageIndex] = useState(initialPageIndex)
  const [pageCount, setPageCount] = useState(totalPages)
  const [canPrev, setCanPrev] = useState(initialPageIndex > 0)
  const [canNext, setCanNext] = useState(initialPageIndex < totalPages - 1)

  const isDark = themeMode === "dark"

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const syncFromApi = (api: CarouselInstance) => {
      const pages = api.getPages()
      setPageCount(Math.max(1, pages.length))
      setPageIndex(Math.max(0, api.getPageIndex()))
      setCanPrev(api.canGoPrev())
      setCanNext(api.canGoNext())
    }

    const baseOptions: Partial<CarouselOptions> = {
      infinite: false,
      center: false,
      fill: true,
      dragFree: false,
      slidesPerPage: 2,
      style: {
        "--f-carousel-gap": "0px",
        "--f-carousel-slide-width": "50%",
        "--f-carousel-slide-padding": "0 4px",
      },
      transition: "tween",
      tween: {
        tension: 240,
        friction: 28,
        mass: 0.85,
        clamp: true,
        restDelta: 0.5,
        restSpeed: 0.5,
      },
      initialPage: initialPageIndexRef.current,
      on: {
        ready: syncFromApi,
        refresh: syncFromApi,
        change: syncFromApi,
        settle: syncFromApi,
      },
    }

    const api = Carousel(container, baseOptions).init()
    instanceRef.current = api
    syncFromApi(api)

    // Re-sync once MorphSurface finishes scaling so drag distance matches 1:1 pixels
    const remeasureTimer = window.setTimeout(() => {
      const vp = api.getViewport()
      if (!vp) return
      const liveW = vp.getBoundingClientRect().width
      if (liveW > 20 && Math.abs(liveW - api.getViewportDim()) > 1) {
        const curPage = Math.max(0, api.getPageIndex())
        api.reInit({
          ...baseOptions,
          initialPage: curPage,
        })
        syncFromApi(api)
      }
    }, 360)

    return () => {
      window.clearTimeout(remeasureTimer)
      api.destroy()
      if (instanceRef.current === api) {
        instanceRef.current = null
      }
    }
  }, [])

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    const primaryDelta =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY
    if (Math.abs(primaryDelta) < 12) return
    const now = performance.now()
    if (now - wheelLockRef.current < 240) return
    const api = instanceRef.current
    if (!api) return
    if (primaryDelta > 0 && api.canGoNext()) {
      wheelLockRef.current = now
      api.next()
    } else if (primaryDelta < 0 && api.canGoPrev()) {
      wheelLockRef.current = now
      api.prev()
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        data-morph-stagger
        className="flex items-center justify-between gap-2"
      >
        <span className="text-xs font-medium text-muted-foreground">
          背景风格
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => instanceRef.current?.prev()}
            disabled={!canPrev}
            aria-label="上一组背景风格"
            className="flex size-5.5 items-center justify-center rounded-full border border-foreground/[0.08] bg-foreground/[0.035] text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
          >
            <ChevronLeftIcon className="size-3" />
          </button>

          <div
            className="flex items-center gap-1 px-0.5"
            role="tablist"
            aria-label="背景风格轮播页码"
          >
            {Array.from({ length: pageCount }, (_, idx) => {
              const isCurrent = idx === pageIndex
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={`第 ${idx + 1} 页背景风格`}
                  onClick={() => instanceRef.current?.goTo(idx)}
                  className="flex h-3 items-center justify-center py-1"
                >
                  <motion.span
                    animate={{
                      width: isCurrent ? 14 : 5,
                      opacity: isCurrent ? 1 : 0.35,
                    }}
                    transition={PILL_SPRING}
                    className="block h-1 rounded-full"
                    style={{
                      backgroundColor: isCurrent
                        ? activePreset.spotlight
                        : "currentColor",
                    }}
                  />
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => instanceRef.current?.next()}
            disabled={!canNext}
            aria-label="下一组背景风格"
            className="flex size-5.5 items-center justify-center rounded-full border border-foreground/[0.08] bg-foreground/[0.035] text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
          >
            <ChevronRightIcon className="size-3" />
          </button>
        </div>
      </div>

      <div data-morph-stagger onWheel={handleWheel} className="overflow-hidden">
        <div ref={containerRef} className="f-carousel onll-bg-carousel">
          <div className="f-carousel__viewport">
            {BACKGROUND_STYLES.map((styleOption) => {
              const selected = backgroundType === styleOption.id
              const hasPhotoBackdrop =
                styleOption.id === "custom-image" && Boolean(customBgImage)
              const useDarkOverlayText = isDark || hasPhotoBackdrop
              return (
                <div key={styleOption.id} className="f-carousel__slide">
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      pointerDownPosRef.current = {
                        x: e.clientX,
                        y: e.clientY,
                      }
                    }}
                    onClick={(e) => {
                      const start = pointerDownPosRef.current
                      pointerDownPosRef.current = null
                      if (
                        start &&
                        Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6
                      ) {
                        return
                      }
                      onSelectStyle(styleOption.id)
                    }}
                    aria-pressed={selected}
                    className="group/bg relative block h-[88px] w-full overflow-hidden rounded-xl text-left transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.98]"
                  >
                    <div className="absolute inset-0 transition-transform duration-300 ease-out group-hover/bg:scale-[1.04]">
                      <StaticBackgroundPreview
                        type={styleOption.id}
                        preset={activePreset}
                        mode={themeMode}
                        customBgImage={customBgImage}
                        customBgSettings={customBgSettings}
                      />
                    </div>

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[68%]"
                      style={{
                        background: useDarkOverlayText
                          ? "linear-gradient(180deg, rgba(6, 8, 15, 0) 0%, rgba(6, 8, 15, 0.56) 46%, rgba(6, 8, 15, 0.9) 100%)"
                          : "linear-gradient(180deg, rgba(244, 247, 252, 0) 0%, rgba(244, 247, 252, 0.66) 42%, rgba(244, 247, 252, 0.95) 100%)",
                      }}
                    />

                    <div className="relative z-10 flex h-full w-full items-end justify-between gap-1.5 px-2.5 pb-2">
                      <div className="flex min-w-0 flex-col">
                        <span
                          className={cn(
                            "truncate text-xs leading-[15px] font-semibold tracking-tight",
                            useDarkOverlayText
                              ? "text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                              : "text-slate-900"
                          )}
                        >
                          {styleOption.name}
                        </span>
                        <span
                          className={cn(
                            "truncate text-[10px] leading-[14px]",
                            useDarkOverlayText
                              ? "text-white/72 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
                              : "text-slate-600"
                          )}
                        >
                          {styleOption.subtitle}
                        </span>
                      </div>

                      <AnimatePresence initial={false}>
                        {selected && (
                          <motion.span
                            key="bg-selected-badge"
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.4, opacity: 0 }}
                            transition={PILL_SPRING}
                            className="mb-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                            style={{
                              background: activePreset.swatch,
                            }}
                          >
                            <CheckIcon className="size-2.5 stroke-[3]" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>

                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-20 rounded-xl border transition-[border-color,box-shadow] duration-250"
                      style={{
                        borderColor: selected
                          ? isDark
                            ? `color-mix(in srgb, ${activePreset.spotlight} 76%, rgba(255, 255, 255, 0.25))`
                            : `color-mix(in srgb, ${activePreset.spotlight} 70%, rgba(15, 23, 42, 0.12))`
                          : isDark
                            ? "rgba(255, 255, 255, 0.1)"
                            : "rgba(15, 23, 42, 0.1)",
                        boxShadow: selected
                          ? isDark
                            ? `inset 0 0 0 1px color-mix(in srgb, ${activePreset.spotlight} 42%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.24)`
                            : `inset 0 0 0 1px color-mix(in srgb, ${activePreset.spotlight} 34%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.9)`
                          : "none",
                      }}
                    />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ThemeSettingsPopover({
  theme,
  spotlightColor,
  customBgImage,
  customBgUploading = false,
  onChangeTheme,
  onUploadCustomBg,
  onRemoveCustomBg,
  onExport,
  onImport,
  onRequestReset,
}: ThemeSettingsPopoverProps) {
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const backgroundType = getActiveBackgroundType(theme)
  const activePreset = getActiveBackgroundPreset(theme)
  const currentIntensity = theme.auroraIntensity ?? "soft"
  const currentPointerTab = resolvePointerStrengthTab(theme.pointerStrength)
  const customBgSettings = normalizeCustomBackground(theme.customBackground)
  const isCustomImage = backgroundType === "custom-image"
  const isDark = theme.mode === "dark"

  const handleOpenPanel = (el: HTMLElement) => {
    setAnchorEl(el)
    setOpen(true)
  }

  const closePanel = () => setOpen(false)

  const handleUpdateCustomSettings = (
    patch: Partial<CustomBackgroundSettings>
  ) => {
    onChangeTheme((prev) => ({
      ...prev,
      customBackground: normalizeCustomBackground({
        ...prev.customBackground,
        ...patch,
      }),
    }))
  }

  return (
    <>
      <SimpleTooltip content="背景主题与备份" side="bottom" disabled={open}>
        <button
          type="button"
          data-intro="nav"
          data-morph-trigger
          onClick={(e) => handleOpenPanel(e.currentTarget)}
          aria-expanded={open}
          aria-label="背景主题与备份设置"
          className="glass-pill group inline-flex size-9 shrink-0 items-center justify-center rounded-full text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <PaletteIcon className="size-4 transition-transform duration-150 group-active:scale-90" />
        </button>
      </SimpleTooltip>

      <MorphSurface
        open={open}
        onOpenChange={setOpen}
        anchorEl={anchorEl}
        placement="anchor-end"
        offsetY={EXPANDED_OFFSET_Y}
        maxWidth={EXPANDED_MAX_WIDTH}
        targetRadius={18}
        backdrop={false}
        showCloseButton={false}
        themeMode={theme.mode}
        collapsedContent={<PaletteIcon className="size-4 text-foreground/85" />}
        collapsedClassName="justify-center"
        ariaLabel="背景与主题"
        contentClassName="flex flex-col gap-3.5 p-4"
      >
        <span
          aria-hidden="true"
          data-morph-fade
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 opacity-24 transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 84% 100% at 72% 0%, ${spotlightColor}28 0%, transparent 74%)`,
          }}
        />

        <LayoutGroup id="theme-settings">
          <div
            data-morph-stagger
            className="flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <PaletteIcon className="size-3.5 text-muted-foreground" />
              <span>背景与主题</span>
            </div>

            <div className="flex items-center gap-1.5">
              <AnimatePresence initial={false}>
                {!isCustomImage && (
                  <SimpleTooltip
                    key="flow-toggle-tooltip"
                    content={theme.auroraPaused ? "恢复背景流动" : "暂停背景流动"}
                    side="top"
                  >
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      whileTap={{ scale: 0.94 }}
                      transition={PILL_SPRING}
                      onClick={() =>
                        onChangeTheme((prev) => ({
                          ...prev,
                          auroraPaused: !prev.auroraPaused,
                        }))
                      }
                      className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/65 bg-foreground/[0.04] px-2.5 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-foreground/[0.09] hover:text-foreground"
                    >
                      <span className="relative flex size-1.5 items-center justify-center">
                        {!theme.auroraPaused && (
                          <motion.span
                            animate={{ scale: [1, 2.3], opacity: [0.55, 0] }}
                            transition={{
                              duration: 1.8,
                              repeat: Infinity,
                              ease: "easeOut",
                            }}
                            className="absolute inset-0 rounded-full bg-emerald-400"
                          />
                        )}
                        <span
                          className={cn(
                            "relative size-1.5 rounded-full transition-colors duration-300",
                            theme.auroraPaused
                              ? "bg-muted-foreground/45"
                              : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                          )}
                        />
                      </span>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={theme.auroraPaused ? "paused" : "running"}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={PILL_SPRING}
                          className="inline-flex items-center gap-1"
                        >
                          {theme.auroraPaused ? (
                            <>
                              <PlayIcon className="size-2.5" />
                              <span>已暂停</span>
                            </>
                          ) : (
                            <>
                              <PauseIcon className="size-2.5" />
                              <span>流动中</span>
                            </>
                          )}
                        </motion.span>
                      </AnimatePresence>
                    </motion.button>
                  </SimpleTooltip>
                )}
              </AnimatePresence>

              <SimpleTooltip content="收起" side="top">
                <button
                  type="button"
                  onClick={closePanel}
                  aria-label="收起主题面板"
                  className="flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              </SimpleTooltip>
            </div>
          </div>

          <BackgroundStyleCarousel
            backgroundType={backgroundType}
            activePreset={activePreset}
            themeMode={theme.mode}
            customBgImage={customBgImage}
            customBgSettings={customBgSettings}
            onSelectStyle={(nextStyle) =>
              onChangeTheme((prev) => ({
                ...prev,
                backgroundType: nextStyle,
              }))
            }
          />

          <div className="flex flex-col gap-2">
            <div data-morph-stagger className="flex items-center">
              <span className="text-xs font-medium text-muted-foreground">
                色彩方案
              </span>
            </div>

            <div data-morph-stagger className="grid grid-cols-3 gap-1.5">
              {BACKGROUND_COLOR_PRESETS.map((preset) => {
                const selected = preset.id === activePreset.id
                return (
                  <div key={preset.id} className="relative min-w-0">
                    {selected && (
                      <motion.span
                        layoutId="settings-color-preset-ring"
                        transition={PILL_SPRING}
                        className="pointer-events-none absolute inset-0 z-20 rounded-lg border transition-[border-color,box-shadow] duration-300"
                        style={{
                          borderColor: isDark
                            ? `color-mix(in srgb, ${preset.spotlight} 56%, transparent)`
                            : `color-mix(in srgb, ${preset.spotlight} 48%, transparent)`,
                          boxShadow: isDark
                            ? `inset 0 1px 0 color-mix(in srgb, ${preset.spotlight} 38%, rgba(255, 255, 255, 0.16)), 0 0 14px -5px color-mix(in srgb, ${preset.spotlight} 50%, transparent)`
                            : `inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 3px 12px -5px color-mix(in srgb, ${preset.spotlight} 34%, transparent)`,
                        }}
                      />
                    )}
                    <SpotlightCard
                      theme={theme.mode}
                      spotlightColor={preset.spotlight}
                      intensity={isDark ? 0.12 : 0.3}
                      borderGlow={isDark ? 0.42 : 0.52}
                      spotlightSize={150}
                      softness={0.85}
                      proximity={40}
                      className="rounded-lg p-0 transition-colors duration-250"
                      style={
                        {
                          "--spotlight-card-surface": selected
                            ? isDark
                              ? `color-mix(in srgb, ${preset.spotlight} 15%, rgba(255, 255, 255, 0.04))`
                              : `color-mix(in srgb, ${preset.spotlight} 11%, rgba(255, 255, 255, 0.9))`
                            : isDark
                              ? "rgba(255, 255, 255, 0.035)"
                              : "rgba(255, 255, 255, 0.55)",
                          "--spotlight-card-border": selected
                            ? "transparent"
                            : "var(--glass-card-border)",
                          "--spotlight-card-shadow": "none",
                        } as React.CSSProperties
                      }
                    >
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={PILL_SPRING}
                        onClick={() =>
                          onChangeTheme((prev) =>
                            patchBackgroundPreset(prev, preset.id)
                          )
                        }
                        className={cn(
                          "relative z-10 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11.5px] transition-colors duration-200",
                          selected
                            ? "font-medium text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <motion.span
                          animate={{ scale: selected ? 1.06 : 1 }}
                          transition={PILL_SPRING}
                          className="flex size-4 shrink-0 items-center justify-center rounded-full shadow-xs"
                          style={{ background: preset.swatch }}
                        >
                          <AnimatePresence initial={false}>
                            {selected && (
                              <motion.span
                                key="check"
                                initial={{
                                  scale: 0.35,
                                  opacity: 0,
                                  rotate: -30,
                                }}
                                animate={{
                                  scale: 1,
                                  opacity: 1,
                                  rotate: 0,
                                }}
                                exit={{
                                  scale: 0.35,
                                  opacity: 0,
                                  rotate: 30,
                                }}
                                transition={PILL_SPRING}
                                className="flex items-center justify-center"
                              >
                                <CheckIcon className="size-2.5 text-white stroke-[2.8]" />
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </motion.span>
                        <span className="truncate">{preset.name}</span>
                      </motion.button>
                    </SpotlightCard>
                  </div>
                )
              })}
            </div>
          </div>

          <div data-morph-stagger>
            <AnimatedSectionHeight
              sectionKey={
                isCustomImage
                  ? customBgImage
                    ? "custom-filled"
                    : "custom-empty"
                  : "shader"
              }
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {isCustomImage ? (
                  <motion.div
                    key="section-custom-image"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
                    }}
                    exit={{
                      opacity: 0,
                      y: -4,
                      pointerEvents: "none",
                      transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
                    }}
                    className="flex w-full flex-col gap-2"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      自定义壁纸
                    </span>
                    <CustomBackgroundControls
                      imageDataUrl={customBgImage}
                      settings={customBgSettings}
                      themeMode={theme.mode}
                      accentColor={activePreset.spotlight}
                      accentSwatch={activePreset.swatch}
                      uploading={customBgUploading}
                      onUploadFile={onUploadCustomBg}
                      onRemoveImage={onRemoveCustomBg}
                      onChangeSettings={handleUpdateCustomSettings}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key="section-shader-effects"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
                    }}
                    exit={{
                      opacity: 0,
                      y: -4,
                      pointerEvents: "none",
                      transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
                    }}
                    className="flex w-full flex-col gap-2"
                  >
                    <span className="text-xs font-medium text-muted-foreground">
                      光效与交互
                    </span>
                    <div
                      className={cn(
                        "flex flex-col gap-2.5 rounded-xl border p-2.5",
                        isDark
                          ? "border-white/[0.08] bg-white/[0.025]"
                          : "border-slate-900/[0.08] bg-white/[0.48]"
                      )}
                    >
                      <div className="flex flex-col gap-1.5">
                        <span className="inline-flex items-center gap-1 px-1 text-[11px] font-medium text-muted-foreground/85">
                          <SunMediumIcon className="size-3 opacity-70" />
                          <span>背景亮度</span>
                        </span>
                        <SpotlightCard
                          theme={theme.mode}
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
                              "--spotlight-card-border":
                                "var(--glass-border-outer)",
                              "--spotlight-card-rim":
                                "var(--glass-rim-diagonal)",
                              "--spotlight-card-sheen":
                                "var(--glass-surface-sheen)",
                              "--spotlight-card-shadow": "none",
                            } as React.CSSProperties
                          }
                        >
                          {INTENSITY_OPTIONS.map(({ value, label, Icon }) => {
                            const selected = currentIntensity === value
                            return (
                              <motion.button
                                key={value}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                whileTap={{ scale: 0.96 }}
                                onClick={() =>
                                  onChangeTheme((prev) => ({
                                    ...prev,
                                    auroraIntensity: value,
                                  }))
                                }
                                className={cn(
                                  "relative z-10 flex h-7 items-center justify-center gap-1 rounded-full px-2 text-xs font-medium transition-colors duration-200",
                                  selected
                                    ? "text-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {selected && (
                                  <motion.span
                                    layoutId="settings-intensity-pill"
                                    transition={PILL_SPRING}
                                    className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                                  />
                                )}
                                <Icon
                                  className={cn(
                                    "size-3.5 shrink-0 transition-opacity",
                                    selected ? "opacity-95" : "opacity-65"
                                  )}
                                />
                                <span>{label}</span>
                              </motion.button>
                            )
                          })}
                        </SpotlightCard>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="inline-flex items-center gap-1 px-1 text-[11px] font-medium text-muted-foreground/85">
                          <MousePointerClickIcon className="size-3 opacity-70" />
                          <span>光标动效</span>
                        </span>
                        <SpotlightCard
                          theme={theme.mode}
                          spotlightColor={spotlightColor}
                          intensity={isDark ? 0.13 : 0.36}
                          borderGlow={isDark ? 0.52 : 0.65}
                          spotlightSize={200}
                          softness={0.85}
                          proximity={44}
                          className="grid grid-cols-4 gap-0.5 rounded-full p-1"
                          style={
                            {
                              "--spotlight-card-surface": "var(--glass-bg)",
                              "--spotlight-card-border":
                                "var(--glass-border-outer)",
                              "--spotlight-card-rim":
                                "var(--glass-rim-diagonal)",
                              "--spotlight-card-sheen":
                                "var(--glass-surface-sheen)",
                              "--spotlight-card-shadow": "none",
                            } as React.CSSProperties
                          }
                        >
                          {POINTER_STRENGTH_TABS.map(
                            ({ value, label, Icon }) => {
                              const selected = currentPointerTab === value
                              return (
                                <motion.button
                                  key={value}
                                  type="button"
                                  role="tab"
                                  aria-selected={selected}
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() =>
                                    onChangeTheme((prev) => ({
                                      ...prev,
                                      pointerStrength: value,
                                    }))
                                  }
                                  className={cn(
                                    "relative z-10 flex h-7 items-center justify-center gap-1 rounded-full px-1.5 text-[11.5px] font-medium transition-colors duration-200",
                                    selected
                                      ? "text-foreground"
                                      : "text-muted-foreground hover:text-foreground"
                                  )}
                                >
                                  {selected && (
                                    <motion.span
                                      layoutId="settings-pointer-pill"
                                      transition={PILL_SPRING}
                                      className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                                    />
                                  )}
                                  <Icon
                                    className={cn(
                                      "size-3 shrink-0 transition-opacity",
                                      selected ? "opacity-95" : "opacity-65"
                                    )}
                                  />
                                  <span>{label}</span>
                                </motion.button>
                              )
                            }
                          )}
                        </SpotlightCard>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </AnimatedSectionHeight>
          </div>

          <div
            data-morph-stagger
            className="flex items-center justify-between gap-1.5 border-t border-border/45 pt-2.5"
          >
            <div className="flex items-center gap-1.5">
              <SimpleTooltip content="导出书签与设置 JSON 备份" side="top">
                <SpotlightCard
                  theme={theme.mode}
                  spotlightColor={spotlightColor}
                  intensity={isDark ? 0.24 : 0.42}
                  borderGlow={isDark ? 0.78 : 0.82}
                  spotlightSize={120}
                  softness={0.82}
                  proximity={48}
                  className="rounded-full p-0 transition-transform duration-150 active:scale-[0.96]"
                  style={
                    {
                      "--spotlight-card-surface": "var(--glass-card-surface)",
                      "--spotlight-card-border": "var(--glass-card-border)",
                      "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                      "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                      "--spotlight-card-shadow": "none",
                    } as React.CSSProperties
                  }
                >
                  <button
                    type="button"
                    onClick={onExport}
                    className="relative z-10 inline-flex h-7.5 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-foreground/82 transition-colors hover:text-foreground"
                  >
                    <DownloadIcon className="size-3" />
                    <span>导出备份</span>
                  </button>
                </SpotlightCard>
              </SimpleTooltip>
              <SimpleTooltip content="从本地 JSON 备份恢复" side="top">
                <SpotlightCard
                  theme={theme.mode}
                  spotlightColor={spotlightColor}
                  intensity={isDark ? 0.24 : 0.42}
                  borderGlow={isDark ? 0.78 : 0.82}
                  spotlightSize={120}
                  softness={0.82}
                  proximity={48}
                  className="rounded-full p-0 transition-transform duration-150 active:scale-[0.96]"
                  style={
                    {
                      "--spotlight-card-surface": "var(--glass-card-surface)",
                      "--spotlight-card-border": "var(--glass-card-border)",
                      "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                      "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                      "--spotlight-card-shadow": "none",
                    } as React.CSSProperties
                  }
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="relative z-10 inline-flex h-7.5 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium text-foreground/82 transition-colors hover:text-foreground"
                  >
                    <UploadIcon className="size-3" />
                    <span>导入备份</span>
                  </button>
                </SpotlightCard>
              </SimpleTooltip>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) onImport(file)
                  e.target.value = ""
                }}
              />
            </div>

            <SimpleTooltip content="恢复默认书签与界面设置" side="top">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={PILL_SPRING}
                onClick={(e) => {
                  const btn = e.currentTarget
                  closePanel()
                  onRequestReset(btn)
                }}
                aria-label="恢复默认书签与设置"
                className="inline-flex h-7.5 items-center gap-1 rounded-full px-2.5 text-[11.5px] text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <RotateCcwIcon className="size-3" />
                <span>重置</span>
              </motion.button>
            </SimpleTooltip>
          </div>
        </LayoutGroup>
      </MorphSurface>
    </>
  )
}
