import { useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import {
  CheckIcon,
  DownloadIcon,
  PaletteIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
  SunDimIcon,
  SunIcon,
  SunMediumIcon,
  UploadIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import Aurora from "@/components/Aurora"
import ColorBends from "@/components/ColorBends"
import DotGrid from "@/components/DotGrid"
import GradientASCII from "@/components/GradientASCII"
import SpotlightCard from "@/components/SpotlightCard"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  BACKGROUND_PRESETS_MAP,
  BACKGROUND_STYLES,
  getActiveBackgroundPreset,
  getActiveBackgroundType,
  getBackgroundPresetForType,
  patchBackgroundPreset,
} from "@/data/presets"
import type {
  AuroraIntensity,
  BackgroundType,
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

const PRESET_CARD_EASE = [0.22, 1, 0.36, 1] as const

const POINTER_STRENGTH_TABS: {
  value: number
  label: string
}[] = [
  { value: 0, label: "关闭" },
  { value: 25, label: "轻微" },
  { value: 55, label: "适中" },
  { value: 100, label: "强烈" },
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
  onChangeTheme: (
    updater: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)
  ) => void
  onExport: () => void
  onImport: (file: File) => void
  onRequestReset: (anchorEl?: HTMLElement | null) => void
}

function BackgroundPreviewArt({
  type,
  stops,
  mode,
  paused,
}: {
  type: BackgroundType
  stops: string[]
  mode: ThemeMode
  paused: boolean
}) {
  const isDark = mode === "dark"

  if (type === "color-bends") {
    return (
      <div
        className="relative h-[52px] w-full overflow-hidden rounded-[8px]"
        style={{
          backgroundColor: isDark ? "#06080f" : "#eef2f8",
        }}
      >
        <ColorBends
          colors={stops}
          rotation={52}
          autoRotate={1.2}
          speed={0.22}
          initialTime={8}
          scale={0.92}
          frequency={1.08}
          warpStrength={1}
          mouseInfluence={0}
          parallax={0}
          noise={0.02}
          iterations={2}
          bandWidth={5.2}
          intensity={isDark ? 1.28 : 1.08}
          opacity={0.96}
          lightMode={!isDark}
          paused={paused}
          transparent
          dpr={1}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(ellipse 95% 90% at 50% 45%, transparent 32%, rgba(6, 8, 15, 0.42) 100%)"
              : "radial-gradient(ellipse 95% 90% at 50% 45%, transparent 36%, rgba(238, 242, 248, 0.36) 100%)",
          }}
        />
      </div>
    )
  }

  if (type === "dot-grid") {
    return (
      <div
        className="relative h-[52px] w-full overflow-hidden rounded-[8px]"
        style={{
          backgroundColor: isDark ? "#06080f" : "#eef2f8",
        }}
      >
        <DotGrid
          dotSize={2.8}
          gap={9}
          baseColor={stops[0] ?? (isDark ? "#1E293B" : "#CBD5E1")}
          activeColor={stops[1] ?? "#38BDF8"}
          glow={0.65}
          fade={0.18}
          opacity={isDark ? 0.92 : 0.85}
          ambientWave={0.72}
          initialTime={2.4}
          intro={false}
          mouseInteraction={false}
          clickShock={false}
          paused={paused}
          dpr={1}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 38%, rgba(6, 8, 15, 0.46) 100%)"
              : "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 40%, rgba(238, 242, 248, 0.42) 100%)",
          }}
        />
      </div>
    )
  }

  if (type === "gradient-ascii") {
    return (
      <div
        className="relative h-[52px] w-full overflow-hidden rounded-[8px]"
        style={{
          backgroundColor: isDark ? "#06080f" : "#eef2f8",
        }}
      >
        <GradientASCII
          colors={stops}
          shape="horizon"
          cellSize={9}
          density={0.85}
          glyphOpacity={0.92}
          glow={0.48}
          gradientOpacity={0.3}
          depthOfField={0.22}
          flicker={0.08}
          softness={0.55}
          scale={1.1}
          flow={0.8}
          speed={0.4}
          grain={0.02}
          mouseInteraction={false}
          clickEffect="none"
          intro={false}
          lightMode={!isDark}
          paused={paused}
          initialTime={1.5}
          dpr={1}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 35%, rgba(6, 8, 15, 0.44) 100%)"
              : "radial-gradient(ellipse 95% 90% at 50% 50%, transparent 38%, rgba(238, 242, 248, 0.36) 100%)",
          }}
        />
      </div>
    )
  }

  return (
    <div
      className="relative h-[52px] w-full overflow-hidden rounded-[8px]"
      style={{
        backgroundColor: isDark ? "#06080f" : "#eef2f8",
      }}
    >
      <Aurora
        colorStops={stops}
        amplitude={0.95}
        blend={0.62}
        speed={0.45}
        height={0.56}
        layers={2}
        glow={0.55}
        opacity={0.94}
        brightness={isDark ? 0.92 : 0.85}
        lightMode={!isDark}
        paused={paused}
        intro={false}
        mouseInteraction={false}
        dpr={1}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDark
            ? "linear-gradient(180deg, rgba(6, 8, 15, 0.08) 0%, rgba(6, 8, 15, 0.32) 58%, rgba(6, 8, 15, 0.82) 100%)"
            : "linear-gradient(180deg, rgba(238, 242, 248, 0.06) 0%, rgba(238, 242, 248, 0.3) 62%, rgba(238, 242, 248, 0.78) 100%)",
        }}
      />
    </div>
  )
}

export function ThemeSettingsPopover({
  theme,
  spotlightColor,
  onChangeTheme,
  onExport,
  onImport,
  onRequestReset,
}: ThemeSettingsPopoverProps) {
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const backgroundType = getActiveBackgroundType(theme)
  const activePreset = getActiveBackgroundPreset(theme)
  const activeColorPresets = BACKGROUND_PRESETS_MAP[backgroundType]
  const currentIntensity = theme.auroraIntensity ?? "soft"
  const currentPointerTab = resolvePointerStrengthTab(theme.pointerStrength)
  const isDark = theme.mode === "dark"

  const closePanel = () => setOpen(false)

  return (
    <>
      <SimpleTooltip content="背景主题与备份" side="bottom" disabled={open}>
        <button
          type="button"
          data-intro="nav"
          onClick={(e) => {
            setAnchorEl(e.currentTarget)
            setOpen(true)
          }}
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
              <SimpleTooltip
                content={theme.auroraPaused ? "恢复背景流动" : "暂停背景流动"}
                side="top"
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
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

          <div className="flex flex-col gap-2">
            <div
              data-morph-stagger
              className="flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-muted-foreground">
                背景风格
              </span>
              <span className="text-[11px] text-muted-foreground/70">
                React Bits
              </span>
            </div>

            <div data-morph-stagger className="grid grid-cols-2 gap-2">
              {BACKGROUND_STYLES.map((styleOption) => {
                const selected = backgroundType === styleOption.id
                const previewPreset = getBackgroundPresetForType(
                  theme,
                  styleOption.id
                )
                const previewStops = isDark
                  ? previewPreset.darkStops
                  : previewPreset.lightStops
                return (
                  <div key={styleOption.id} className="relative min-w-0">
                    {selected && (
                      <motion.span
                        layoutId="settings-bg-style-ring"
                        transition={PILL_SPRING}
                        className="pointer-events-none absolute inset-0 z-20 rounded-xl border transition-[border-color,box-shadow] duration-300"
                        style={{
                          borderColor: isDark
                            ? `color-mix(in srgb, ${previewPreset.spotlight} 58%, transparent)`
                            : `color-mix(in srgb, ${previewPreset.spotlight} 50%, transparent)`,
                          boxShadow: isDark
                            ? `inset 0 1px 0 color-mix(in srgb, ${previewPreset.spotlight} 42%, rgba(255, 255, 255, 0.22)), 0 0 18px -5px color-mix(in srgb, ${previewPreset.spotlight} 52%, transparent)`
                            : `inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 4px 16px -6px color-mix(in srgb, ${previewPreset.spotlight} 36%, transparent)`,
                        }}
                      />
                    )}
                    <SpotlightCard
                      theme={theme.mode}
                      spotlightColor={previewPreset.spotlight}
                      intensity={isDark ? 0.14 : 0.32}
                      borderGlow={isDark ? 0.48 : 0.56}
                      spotlightSize={180}
                      softness={0.85}
                      proximity={44}
                      className="rounded-xl p-0 transition-colors duration-300"
                      style={
                        {
                          "--spotlight-card-surface": selected
                            ? isDark
                              ? `color-mix(in srgb, ${previewPreset.spotlight} 13%, rgba(255, 255, 255, 0.04))`
                              : `color-mix(in srgb, ${previewPreset.spotlight} 10%, rgba(255, 255, 255, 0.9))`
                            : isDark
                              ? "rgba(255, 255, 255, 0.032)"
                              : "rgba(255, 255, 255, 0.54)",
                          "--spotlight-card-border": selected
                            ? "transparent"
                            : "var(--glass-card-border)",
                          "--spotlight-card-shadow": "none",
                        } as React.CSSProperties
                      }
                    >
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        transition={PILL_SPRING}
                        onClick={() =>
                          onChangeTheme((prev) => ({
                            ...prev,
                            backgroundType: styleOption.id,
                          }))
                        }
                        aria-pressed={selected}
                        className="relative z-10 flex w-full flex-col gap-1.5 rounded-xl p-1.5 text-left"
                      >
                        <div className="relative w-full">
                          <BackgroundPreviewArt
                            type={styleOption.id}
                            stops={previewStops}
                            mode={theme.mode}
                            paused={theme.auroraPaused}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-1.5 px-1 pb-0.5">
                          <div className="flex min-w-0 flex-col">
                            <span
                              className={cn(
                                "truncate text-xs leading-[16px] font-medium transition-colors",
                                selected
                                  ? "text-foreground"
                                  : "text-foreground/85"
                              )}
                            >
                              {styleOption.name}
                            </span>
                            <span className="truncate text-[10.5px] leading-[15px] text-muted-foreground/80">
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
                                className="flex size-4 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                                style={{
                                  background: previewPreset.swatch,
                                }}
                              >
                                <CheckIcon className="size-2.5 stroke-[3]" />
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.button>
                    </SpotlightCard>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <div
              data-morph-stagger
              className="flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-muted-foreground">
                色彩方案
              </span>
              <div className="relative flex h-4.5 items-center overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`${backgroundType}-${activePreset.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: PRESET_CARD_EASE }}
                    className="inline-block text-[11px] leading-[18px] font-medium text-foreground/80"
                    style={
                      isDark ? { color: activePreset.spotlight } : undefined
                    }
                  >
                    {activePreset.name}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>

            <div data-morph-stagger className="grid grid-cols-3 gap-1.5">
              <AnimatePresence mode="popLayout" initial={false}>
                {activeColorPresets.map((preset, index) => {
                  const selected = preset.id === activePreset.id
                  return (
                    <motion.div
                      key={`${backgroundType}-${preset.id}`}
                      layout="position"
                      initial={{ opacity: 0, scale: 0.94, y: 5 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94, y: -4 }}
                      transition={{
                        duration: 0.2,
                        delay: index * 0.018,
                        ease: PRESET_CARD_EASE,
                      }}
                      className="relative min-w-0"
                    >
                      {selected && (
                        <motion.span
                          layoutId={`settings-color-preset-ring-${backgroundType}`}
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
                              patchBackgroundPreset(
                                prev,
                                backgroundType,
                                preset.id
                              )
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
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div
              data-morph-stagger
              className="flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-muted-foreground">
                光效与交互
              </span>
              <span className="text-[11px] text-muted-foreground/70">
                亮度 · 光标动效
              </span>
            </div>

            <div
              data-morph-stagger
              className={cn(
                "flex flex-col gap-2.5 rounded-xl border p-2.5",
                isDark
                  ? "border-white/[0.08] bg-white/[0.025]"
                  : "border-slate-900/[0.08] bg-white/[0.48]"
              )}
            >
              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-[11px] font-medium text-muted-foreground/85">
                  背景亮度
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
                      "--spotlight-card-border": "var(--glass-border-outer)",
                      "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                      "--spotlight-card-sheen": "var(--glass-surface-sheen)",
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
                <div className="flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground/85">
                    <SparklesIcon className="size-3 opacity-70" />
                    <span>光标动效</span>
                  </span>
                  <span
                    className="text-[10.5px] font-medium text-muted-foreground/75"
                    style={
                      currentPointerTab > 0 && isDark
                        ? { color: activePreset.spotlight }
                        : undefined
                    }
                  >
                    {
                      POINTER_STRENGTH_TABS.find(
                        (t) => t.value === currentPointerTab
                      )?.label
                    }
                  </span>
                </div>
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
                      "--spotlight-card-border": "var(--glass-border-outer)",
                      "--spotlight-card-rim": "var(--glass-rim-diagonal)",
                      "--spotlight-card-sheen": "var(--glass-surface-sheen)",
                      "--spotlight-card-shadow": "none",
                    } as React.CSSProperties
                  }
                >
                  {POINTER_STRENGTH_TABS.map(({ value, label }) => {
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
                          "relative z-10 flex h-7 items-center justify-center rounded-full px-1.5 text-[11.5px] font-medium transition-colors duration-200",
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
                        <span>{label}</span>
                      </motion.button>
                    )
                  })}
                </SpotlightCard>
              </div>
            </div>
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
