import { GlassActionButton, GlassCloseButton } from "@/components/ui/glass-action-button"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import {
  CheckIcon,
  CircleOffIcon,
  DownloadIcon,
  MousePointerClickIcon,
  PaletteIcon,
  RotateCcwIcon,
  SparkleIcon,
  SparklesIcon,
  SunDimIcon,
  SunIcon,
  SunMediumIcon,
  UploadIcon,
  ZapIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { CustomBackgroundControls } from "@/components/startpage/CustomBackgroundControls"
import { BackgroundStylePicker } from "@/components/startpage/BackgroundStylePicker"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  BACKGROUND_COLOR_PRESETS,
  DEFAULT_THEME,
  getActiveBackgroundPreset,
  getActiveBackgroundType,
  patchBackgroundPreset,
} from "@/data/presets"
import { normalizeCustomBackground } from "@/lib/customBackground"
import type {
  AuroraIntensity,
  CustomBackgroundSettings,
  ThemeSettings,
} from "@/types/startpage"

const EXPANDED_MAX_WIDTH = 348
const EXPANDED_OFFSET_Y = 44
const FLOW_LABELS = ["流动中", "已暂停"] as const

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

const motionPreference = "(prefers-reduced-motion: reduce)"
const prefersReducedMotion = () => window.matchMedia(motionPreference).matches
function subscribeMotionPreference(update: () => void) {
  const media = window.matchMedia(motionPreference)
  media.addEventListener("change", update)
  return () => media.removeEventListener("change", update)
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

function resolvePointerStrengthTab(raw?: number): number {
  const safe = Math.min(
    100,
    Math.max(0, Math.round(raw ?? DEFAULT_THEME.pointerStrength))
  )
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
  const reduceMotion = useSyncExternalStore(
    subscribeMotionPreference,
    prefersReducedMotion
  )
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const backgroundType = getActiveBackgroundType(theme)
  const activePreset = getActiveBackgroundPreset(theme)
  const currentIntensity = theme.auroraIntensity ?? DEFAULT_THEME.auroraIntensity
  const currentPointerTab = resolvePointerStrengthTab(theme.pointerStrength)
  const customBgSettings = normalizeCustomBackground(theme.customBackground)
  const isCustomImage = backgroundType === "custom-image"
  const flowLabel = theme.auroraPaused ? "已暂停" : "流动中"
  const isDark = theme.mode === "dark"

  const handleOpenPanel = (el: HTMLElement) => {
    setAnchorEl(el)
    setOpen(true)
  }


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
                  <motion.div
                    key="flow-toggle"
                    tabIndex={-1}
                    className="[&_[data-glass-action-frame]:active]:scale-100"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.94 }}
                    transition={reduceMotion ? { duration: 0 } : PILL_SPRING}
                  >
                    <SimpleTooltip
                      content={
                        theme.auroraPaused ? "恢复背景流动" : "暂停背景流动"
                      }
                      side="top"
                    >
                      <GlassActionButton
                        themeMode={theme.mode}
                        spotlightColor={spotlightColor}
                        density="compact"
                        aria-label={
                          theme.auroraPaused
                            ? "已暂停，恢复背景流动"
                            : "流动中，暂停背景流动"
                        }
                        onClick={() =>
                          onChangeTheme((prev) => ({
                            ...prev,
                            auroraPaused: !prev.auroraPaused,
                          }))
                        }
                      >
                        <span
                          aria-hidden="true"
                          className="relative flex size-1.5 shrink-0 items-center justify-center"
                        >
                          {!theme.auroraPaused && !reduceMotion && (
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
                              "relative size-full rounded-full transition-[background-color,box-shadow] duration-300 motion-reduce:transition-none",
                              theme.auroraPaused
                                ? "bg-muted-foreground"
                                : "bg-emerald-500 shadow-[0_0_8px_rgba(52,211,153,0.75)] dark:bg-emerald-400"
                            )}
                          />
                        </span>
                        <span
                          aria-hidden="true"
                          className="inline-grid overflow-hidden text-center whitespace-nowrap"
                        >
                          {reduceMotion ? (
                            flowLabel
                          ) : (
                            FLOW_LABELS.map((label, index) => {
                              const selected = label === flowLabel
                              const offset = index === 0 ? "-100%" : "100%"
                              return (
                                <motion.span
                                  key={label}
                                  className="[grid-area:1/1]"
                                  initial={false}
                                  animate={{
                                    y: selected ? "0%" : offset,
                                    opacity: selected ? 1 : 0,
                                  }}
                                  transition={PILL_SPRING}
                                >
                                  {label}
                                </motion.span>
                              )
                            })
                          )}
                        </span>
                      </GlassActionButton>
                    </SimpleTooltip>
                  </motion.div>
                )}
              </AnimatePresence>

              <SimpleTooltip content="收起" side="top">
                <GlassCloseButton
                  onClick={() => setOpen(false)}
                  aria-label="收起主题面板"
                />
              </SimpleTooltip>
            </div>
          </div>

          <BackgroundStylePicker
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
                                <CheckIcon className="size-2.5 stroke-[2.8] text-white" />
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
                <GlassActionButton
                  themeMode={theme.mode}
                  spotlightColor={spotlightColor}
                  density="compact"
                  onClick={onExport}
                >
                  <DownloadIcon className="size-3.5" />
                  <span>导出备份</span>
                </GlassActionButton>
              </SimpleTooltip>
              <SimpleTooltip content="从本地 JSON 备份恢复" side="top">
                <GlassActionButton
                  themeMode={theme.mode}
                  spotlightColor={spotlightColor}
                  density="compact"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon className="size-3.5" />
                  <span>导入备份</span>
                </GlassActionButton>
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
                onClick={(e) => onRequestReset(e.currentTarget)}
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
