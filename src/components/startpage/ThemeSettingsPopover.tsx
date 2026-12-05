import { useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion } from "motion/react"
import {
  CheckIcon,
  DownloadIcon,
  MoonIcon,
  PaletteIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SunDimIcon,
  SunIcon,
  SunMediumIcon,
  UploadIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { AURORA_PRESETS } from "@/data/presets"
import type {
  AuroraIntensity,
  ThemeMode,
  ThemeSettings,
} from "@/types/startpage"

const EXPANDED_MAX_WIDTH = 312
const EXPANDED_OFFSET_Y = 44

const MODE_OPTIONS: {
  value: ThemeMode
  label: string
  Icon: typeof MoonIcon
}[] = [
  { value: "dark", label: "深色极光", Icon: MoonIcon },
  { value: "light", label: "浅色玻璃", Icon: SunIcon },
]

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

interface ThemeSettingsPopoverProps {
  theme: ThemeSettings
  spotlightColor: string
  onChangeTheme: (
    updater: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)
  ) => void
  onExport: () => void
  onImport: (file: File) => void
  onResetDefaults: () => void
}

export function ThemeSettingsPopover({
  theme,
  spotlightColor,
  onChangeTheme,
  onExport,
  onImport,
  onResetDefaults,
}: ThemeSettingsPopoverProps) {
  const [open, setOpen] = useState(false)
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const currentIntensity = theme.auroraIntensity ?? "soft"
  const closePanel = () => setOpen(false)

  return (
    <>
      <SimpleTooltip
        content="极光配色与备份"
        side="bottom"
        disabled={open}
      >
        <button
          type="button"
          onClick={(e) => {
            setAnchorEl(e.currentTarget)
            setOpen(true)
          }}
          aria-expanded={open}
          aria-label="外观与备份设置"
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
        ariaLabel="外观与主题"
        contentClassName="flex flex-col gap-3.5 p-4"
      >
        <span
          aria-hidden="true"
          data-morph-fade
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-20 opacity-20 transition-opacity duration-500"
          style={{
            background: `radial-gradient(ellipse 80% 100% at 76% 0%, ${spotlightColor}24 0%, transparent 72%)`,
          }}
        />

        <LayoutGroup id="theme-settings">
          <div
            data-morph-stagger
            className="flex items-center justify-between gap-2"
          >
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <PaletteIcon className="size-3.5 text-muted-foreground" />
                  <span>外观与主题</span>
                </div>
                <SimpleTooltip content="收起" side="top">
                  <button
                    type="button"
                    onClick={closePanel}
                    aria-label="收起外观面板"
                    className="flex size-7 items-center justify-center rounded-full bg-foreground/[0.05] text-muted-foreground transition-colors hover:bg-foreground/12 hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </SimpleTooltip>
              </div>

              <div data-morph-stagger>
                <SpotlightCard
                  theme={theme.mode}
                  spotlightColor={spotlightColor}
                  intensity={theme.mode === "dark" ? 0.13 : 0.36}
                  borderGlow={theme.mode === "dark" ? 0.52 : 0.65}
                  spotlightSize={200}
                  softness={0.85}
                  proximity={44}
                  className="grid grid-cols-2 gap-1 rounded-full p-1"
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
                  {MODE_OPTIONS.map(({ value, label, Icon }) => {
                    const selected = theme.mode === value
                    return (
                      <motion.button
                        key={value}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() =>
                          onChangeTheme((prev) => ({
                            ...prev,
                            mode: value,
                            modePreference: value,
                          }))
                        }
                        className={cn(
                          "relative z-10 flex h-7.5 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-200",
                          selected
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {selected && (
                          <motion.span
                            layoutId="settings-theme-mode-pill"
                            transition={PILL_SPRING}
                            className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                          />
                        )}
                        <Icon className="size-3.5" />
                        <span>{label}</span>
                      </motion.button>
                    )
                  })}
                </SpotlightCard>
              </div>

              <div className="flex flex-col gap-2.5">
                <div
                  data-morph-stagger
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-muted-foreground">
                    Aurora 极光
                  </span>
                  <SimpleTooltip
                    content={theme.auroraPaused ? "恢复极光流动" : "暂停极光流动"}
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
                      className="inline-flex h-6.5 items-center gap-1.5 rounded-full border border-border/65 bg-foreground/[0.04] px-2.5 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-foreground/[0.09] hover:text-foreground"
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
                </div>

                <div data-morph-stagger className="grid grid-cols-2 gap-2">
                  {AURORA_PRESETS.map((preset) => {
                    const selected = preset.id === theme.auroraPresetId
                    const isDark = theme.mode === "dark"
                    return (
                      <div key={preset.id} className="relative">
                        {selected && (
                          <motion.span
                            layoutId="settings-aurora-preset-ring"
                            transition={PILL_SPRING}
                            className="pointer-events-none absolute inset-0 z-20 rounded-lg border border-foreground/25 shadow-[inset_0_1px_0_var(--glass-highlight)]"
                          />
                        )}
                        <SpotlightCard
                          theme={theme.mode}
                          spotlightColor={preset.spotlight}
                          intensity={isDark ? 0.1 : 0.28}
                          borderGlow={isDark ? 0.36 : 0.48}
                          spotlightSize={180}
                          softness={0.85}
                          proximity={44}
                          className="rounded-lg p-0 transition-colors duration-200"
                          style={
                            {
                              "--spotlight-card-surface": selected
                                ? isDark
                                  ? "rgba(255, 255, 255, 0.085)"
                                  : "rgba(255, 255, 255, 0.9)"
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
                              onChangeTheme((prev) => ({
                                ...prev,
                                auroraPresetId: preset.id,
                              }))
                            }
                            className={cn(
                              "relative z-10 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-200",
                              selected
                                ? "font-medium text-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                          >
                            <motion.span
                              animate={{ scale: selected ? 1.06 : 1 }}
                              transition={PILL_SPRING}
                              className="flex size-5 shrink-0 items-center justify-center rounded-full shadow-xs"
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
                                    <CheckIcon className="size-3 text-white" />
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

                <div data-morph-stagger>
                <SpotlightCard
                  theme={theme.mode}
                  spotlightColor={spotlightColor}
                  intensity={theme.mode === "dark" ? 0.13 : 0.36}
                  borderGlow={theme.mode === "dark" ? 0.52 : 0.65}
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
                        whileTap={{ scale: 0.96 }}
                        onClick={() =>
                          onChangeTheme((prev) => ({
                            ...prev,
                            auroraIntensity: value,
                          }))
                        }
                        className={cn(
                          "relative z-10 flex h-7.5 items-center justify-center gap-1 rounded-full px-2 text-xs font-medium transition-colors duration-200",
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
              </div>

              <div
                data-morph-stagger
                className="flex flex-col gap-2 border-t border-border/45 pt-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <SpotlightCard
                    theme={theme.mode}
                    spotlightColor={spotlightColor}
                    intensity={theme.mode === "dark" ? 0.1 : 0.28}
                    borderGlow={theme.mode === "dark" ? 0.36 : 0.48}
                    spotlightSize={160}
                    softness={0.85}
                    proximity={40}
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
                      className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground/85 transition-colors hover:text-foreground"
                    >
                      <DownloadIcon className="size-3.5" />
                      <span>导出备份</span>
                    </button>
                  </SpotlightCard>
                  <SpotlightCard
                    theme={theme.mode}
                    spotlightColor={spotlightColor}
                    intensity={theme.mode === "dark" ? 0.1 : 0.28}
                    borderGlow={theme.mode === "dark" ? 0.36 : 0.48}
                    spotlightSize={160}
                    softness={0.85}
                    proximity={40}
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
                      className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground/85 transition-colors hover:text-foreground"
                    >
                      <UploadIcon className="size-3.5" />
                      <span>导入备份</span>
                    </button>
                  </SpotlightCard>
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
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={PILL_SPRING}
                  onClick={onResetDefaults}
                  className="group inline-flex h-8 items-center justify-center gap-1.5 rounded-full text-[11.5px] text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <RotateCcwIcon className="size-3 transition-transform duration-300 group-hover:-rotate-90" />
                  <span>恢复默认书签与设置</span>
                </motion.button>
              </div>
        </LayoutGroup>
      </MorphSurface>
    </>
  )
}
