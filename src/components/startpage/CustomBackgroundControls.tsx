import { useEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import {
  DropletsIcon,
  ImagePlusIcon,
  MoveIcon,
  RotateCcwIcon,
  SunDimIcon,
  Trash2Icon,
  UploadCloudIcon,
  ZoomInIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { CustomWallpaperLayer } from "@/components/startpage/CustomWallpaperLayer"
import { SimpleTooltip } from "@/components/ui/tooltip"
import {
  DEFAULT_CUSTOM_BACKGROUND,
  MAX_CUSTOM_BG_DATA_URL_BYTES,
  formatBytes,
  triggerCustomBackgroundTransition,
} from "@/lib/customBackground"
import type {
  CustomBackgroundFit,
  CustomBackgroundSettings,
  ThemeMode,
} from "@/types/startpage"

const FIT_OPTIONS: {
  value: CustomBackgroundFit
  label: string
}[] = [
  { value: "cover", label: "填充" },
  { value: "contain", label: "适应" },
  { value: "fit-width", label: "全宽" },
  { value: "fit-height", label: "全高" },
  { value: "fill", label: "拉伸" },
]

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
  mass: 0.78,
}

interface CustomBackgroundControlsProps {
  imageDataUrl: string | null
  settings: CustomBackgroundSettings
  themeMode: ThemeMode
  accentColor: string
  accentSwatch: string
  uploading?: boolean
  onUploadFile: (file: File) => void
  onRemoveImage: () => void
  onChangeSettings: (patch: Partial<CustomBackgroundSettings>) => void
}

function MiniSlider({
  label,
  Icon,
  value,
  min,
  max,
  step = 1,
  unit,
  isDark,
  accentColor,
  accentSwatch,
  onChange,
}: {
  label: string
  Icon: typeof ZoomInIcon
  value: number
  min: number
  max: number
  step?: number
  unit: string
  isDark: boolean
  accentColor: string
  accentSwatch: string
  onChange: (next: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const latestRef = useRef(value)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    latestRef.current = value
  }, [value])

  useEffect(() => {
    return () => {
      cleanupRef.current?.()
      cleanupRef.current = null
    }
  }, [])

  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))

  const snap = (raw: number) => {
    const stepped = Math.round((raw - min) / step) * step + min
    return Math.min(max, Math.max(min, stepped))
  }

  const clientXToVal = (clientX: number) => {
    const track = trackRef.current
    if (!track) return latestRef.current
    const rect = track.getBoundingClientRect()
    const ratio = Math.min(
      1,
      Math.max(0, (clientX - rect.left) / Math.max(1, rect.width))
    )
    return snap(min + ratio * (max - min))
  }

  const startDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    cleanupRef.current?.()

    const target = event.currentTarget
    const pointerId = event.pointerId
    try {
      target.setPointerCapture?.(pointerId)
    } catch {
      // Ignore synthetic events
    }

    setDragging(true)
    const initial = clientXToVal(event.clientX)
    if (initial !== latestRef.current) {
      latestRef.current = initial
      onChange(initial)
    }

    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      cleanup()
      setDragging(false)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        finish()
        return
      }
      const next = clientXToVal(e.clientX)
      if (next !== latestRef.current) {
        latestRef.current = next
        onChange(next)
      }
    }

    const onVisibility = () => {
      if (document.visibilityState !== "visible") finish()
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", finish)
      window.removeEventListener("pointercancel", finish)
      window.removeEventListener("blur", finish)
      document.removeEventListener("visibilitychange", onVisibility)
      target.removeEventListener("lostpointercapture", finish)
      try {
        if (target.hasPointerCapture?.(pointerId)) {
          target.releasePointerCapture(pointerId)
        }
      } catch {
        // Ignore if already released
      }
      if (cleanupRef.current === cleanup) cleanupRef.current = null
    }

    cleanupRef.current = finish
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", finish)
    window.addEventListener("pointercancel", finish)
    window.addEventListener("blur", finish)
    document.addEventListener("visibilitychange", onVisibility)
    target.addEventListener("lostpointercapture", finish)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const mult = event.shiftKey ? 5 : 1
    const delta =
      event.key === "ArrowRight" || event.key === "ArrowUp"
        ? step * mult
        : event.key === "ArrowLeft" || event.key === "ArrowDown"
          ? -step * mult
          : 0
    if (delta === 0) return
    event.preventDefault()
    onChange(snap(value + delta))
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-1 text-[10.5px]">
        <span className="inline-flex items-center gap-1 font-medium text-muted-foreground/85">
          <Icon className="size-3 shrink-0 opacity-70" />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-medium text-foreground/80 tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <div className="px-1.5">
        <div
          ref={trackRef}
          onPointerDown={startDrag}
          className="relative flex h-4.5 cursor-pointer touch-none items-center select-none"
        >
          <div
            className={cn(
              "relative h-1.5 w-full overflow-hidden rounded-full border",
              isDark
                ? "border-white/[0.08] bg-slate-900/80"
                : "border-slate-900/[0.08] bg-slate-900/[0.09]"
            )}
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${pct}%`,
                background: accentSwatch,
                opacity: isDark ? 0.9 : 0.85,
              }}
            />
          </div>
          <button
            type="button"
            role="slider"
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={`${value}${unit}`}
            onPointerDown={startDrag}
            onKeyDown={handleKeyDown}
            className={cn(
              "absolute top-1/2 z-10 flex size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing",
              dragging ? "scale-120" : "hover:scale-115"
            )}
            style={{
              left: `${pct}%`,
              backgroundColor: isDark
                ? "rgba(24, 28, 42, 0.96)"
                : "rgba(255, 255, 255, 0.98)",
              borderColor: dragging
                ? `color-mix(in srgb, ${accentColor} 92%, white)`
                : `color-mix(in srgb, ${accentColor} 68%, transparent)`,
              boxShadow: dragging
                ? `0 0 0 2.5px color-mix(in srgb, ${accentColor} 26%, transparent)`
                : "0 1px 4px rgba(0,0,0,0.3)",
            }}
          />
        </div>
      </div>
    </div>
  )
}

export function CustomBackgroundControls({
  imageDataUrl,
  settings,
  themeMode,
  accentColor,
  accentSwatch,
  uploading = false,
  onUploadFile,
  onRemoveImage,
  onChangeSettings,
}: CustomBackgroundControlsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const padRef = useRef<HTMLDivElement>(null)
  const padCleanupRef = useRef<(() => void) | null>(null)
  const latestPosRef = useRef<[number, number]>([settings.posX, settings.posY])
  const [dragOver, setDragOver] = useState(false)
  const [panning, setPanning] = useState(false)
  const isDark = themeMode === "dark"

  useEffect(() => {
    latestPosRef.current = [settings.posX, settings.posY]
  }, [settings.posX, settings.posY])

  useEffect(() => {
    return () => {
      padCleanupRef.current?.()
      padCleanupRef.current = null
    }
  }, [])

  const handleFileList = (files: FileList | null) => {
    const file = files?.[0]
    if (file) onUploadFile(file)
  }

  const updateFocalFromPoint = (clientX: number, clientY: number) => {
    const pad = padRef.current
    if (!pad) return
    const rect = pad.getBoundingClientRect()
    const nextX = Math.round(
      Math.min(
        100,
        Math.max(0, ((clientX - rect.left) / Math.max(1, rect.width)) * 100)
      )
    )
    const nextY = Math.round(
      Math.min(
        100,
        Math.max(0, ((clientY - rect.top) / Math.max(1, rect.height)) * 100)
      )
    )
    const [prevX, prevY] = latestPosRef.current
    if (nextX !== prevX || nextY !== prevY) {
      latestPosRef.current = [nextX, nextY]
      onChangeSettings({ posX: nextX, posY: nextY })
    }
  }

  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    padCleanupRef.current?.()

    const target = event.currentTarget
    const pointerId = event.pointerId
    try {
      target.setPointerCapture?.(pointerId)
    } catch {
      // Ignore synthetic events
    }

    setPanning(true)
    updateFocalFromPoint(event.clientX, event.clientY)

    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      cleanup()
      setPanning(false)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        finish()
        return
      }
      updateFocalFromPoint(e.clientX, e.clientY)
    }

    const onVisibility = () => {
      if (document.visibilityState !== "visible") finish()
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", finish)
      window.removeEventListener("pointercancel", finish)
      window.removeEventListener("blur", finish)
      document.removeEventListener("visibilitychange", onVisibility)
      target.removeEventListener("lostpointercapture", finish)
      try {
        if (target.hasPointerCapture?.(pointerId)) {
          target.releasePointerCapture(pointerId)
        }
      } catch {
        // Ignore if already released
      }
      if (padCleanupRef.current === cleanup) padCleanupRef.current = null
    }

    padCleanupRef.current = finish
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", finish)
    window.addEventListener("pointercancel", finish)
    window.addEventListener("blur", finish)
    document.addEventListener("visibilitychange", onVisibility)
    target.addEventListener("lostpointercapture", finish)
  }

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      aria-label="选择自定义背景图片"
      className="hidden"
      onChange={(e) => {
        handleFileList(e.target.files)
        e.target.value = ""
      }}
    />
  )

  if (!imageDataUrl) {
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          handleFileList(e.dataTransfer.files)
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-5 text-center transition-colors duration-200",
          dragOver
            ? "border-[var(--ring)] bg-[color-mix(in_srgb,var(--ring)_10%,transparent)]"
            : isDark
              ? "border-white/[0.14] bg-white/[0.025] hover:border-white/[0.24]"
              : "border-slate-900/[0.14] bg-white/[0.52] hover:border-slate-900/[0.26]"
        )}
      >
        {fileInput}
        <span
          className="flex size-9 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.05] text-foreground/80"
          style={isDark ? { color: accentColor } : undefined}
        >
          <UploadCloudIcon className="size-4.5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-foreground">
            {uploading ? "正在处理图片…" : "点击或拖拽上传本地壁纸"}
          </span>
          <span className="text-[10.5px] text-muted-foreground/80">
            支持 JPG / PNG / WebP / GIF · 本地存储上限{" "}
            {formatBytes(MAX_CUSTOM_BG_DATA_URL_BYTES)}
          </span>
        </div>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-0.5 inline-flex h-7 items-center gap-1.5 rounded-full border border-foreground/14 bg-foreground/[0.06] px-3 text-[11.5px] font-medium text-foreground transition-colors hover:bg-foreground/[0.12] disabled:opacity-50"
        >
          <ImagePlusIcon className="size-3.5" />
          <span>选择图片</span>
        </button>
      </div>
    )
  }

  const storedSize = settings.sizeBytes ?? imageDataUrl.length
  const isStretch = settings.fit === "fill"

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragOver(false)
        handleFileList(e.dataTransfer.files)
      }}
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border p-2.5 transition-colors",
        dragOver
          ? "border-[var(--ring)] bg-[color-mix(in_srgb,var(--ring)_8%,transparent)]"
          : isDark
            ? "border-white/[0.08] bg-white/[0.025]"
            : "border-slate-900/[0.08] bg-white/[0.48]"
      )}
    >
      {fileInput}

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[11px] font-medium text-foreground/85">
            {settings.fileName || "已上传本地壁纸"}
          </span>
          <span className="shrink-0 rounded-full border border-foreground/10 bg-foreground/[0.04] px-1.5 py-0.5 text-[9.5px] text-muted-foreground tabular-nums">
            {formatBytes(storedSize)} / {formatBytes(MAX_CUSTOM_BG_DATA_URL_BYTES)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <SimpleTooltip content="重置位置与调节参数" side="top">
            <button
              type="button"
              onClick={() => {
                triggerCustomBackgroundTransition()
                onChangeSettings({
                  fit: DEFAULT_CUSTOM_BACKGROUND.fit,
                  posX: DEFAULT_CUSTOM_BACKGROUND.posX,
                  posY: DEFAULT_CUSTOM_BACKGROUND.posY,
                  scale: DEFAULT_CUSTOM_BACKGROUND.scale,
                  blur: DEFAULT_CUSTOM_BACKGROUND.blur,
                  overlay: DEFAULT_CUSTOM_BACKGROUND.overlay,
                })
              }}
              aria-label="重置自定义壁纸参数"
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
            >
              <RotateCcwIcon className="size-3" />
            </button>
          </SimpleTooltip>
          <SimpleTooltip content="更换本地图片" side="top">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              aria-label="更换自定义壁纸"
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
            >
              <ImagePlusIcon className="size-3.5" />
            </button>
          </SimpleTooltip>
          <SimpleTooltip content="移除当前图片" side="top">
            <button
              type="button"
              onClick={onRemoveImage}
              aria-label="移除自定义壁纸"
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-rose-500/15 hover:text-rose-500 dark:hover:text-rose-400"
            >
              <Trash2Icon className="size-3.5" />
            </button>
          </SimpleTooltip>
        </div>
      </div>

      <div
        ref={padRef}
        onPointerDown={isStretch ? undefined : startPan}
        onDoubleClick={() => {
          triggerCustomBackgroundTransition()
          onChangeSettings({ posX: 50, posY: 50 })
        }}
        role="group"
        aria-label="拖拽调整壁纸焦点位置"
        className={cn(
          "relative aspect-video w-full touch-none overflow-hidden rounded-lg border border-foreground/10 select-none",
          isStretch ? "cursor-default" : "cursor-crosshair"
        )}
        style={{ backgroundColor: isDark ? "#06080f" : "#eef2f8" }}
      >
        <CustomWallpaperLayer imageDataUrl={imageDataUrl} settings={settings} />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundColor: isDark
              ? `rgba(6, 8, 15, ${settings.overlay / 100})`
              : `rgba(238, 242, 248, ${settings.overlay / 100})`,
            backdropFilter:
              settings.blur > 0
                ? `blur(${(settings.blur * 0.35).toFixed(1)}px)`
                : undefined,
            WebkitBackdropFilter:
              settings.blur > 0
                ? `blur(${(settings.blur * 0.35).toFixed(1)}px)`
                : undefined,
          }}
        />
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 transition-opacity duration-200",
            isStretch ? "opacity-0" : "opacity-100"
          )}
        >
          <span
            className={cn(
              "pointer-events-none absolute inset-0 transition-opacity duration-150",
              panning ? "opacity-55" : "opacity-0"
            )}
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.28) 1px, transparent 1px)",
              backgroundSize: "33.333% 33.333%",
            }}
          />
          <span
            className="pointer-events-none absolute flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/90 bg-black/45 shadow-md"
            style={{
              left: `${settings.posX}%`,
              top: `${settings.posY}%`,
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ background: accentSwatch }}
            />
          </span>
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-[9.5px] font-medium text-white/90 backdrop-blur-xs">
            <MoveIcon className="size-2.5" />
            <span>拖拽定位</span>
          </span>
          <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[9.5px] font-medium text-white/90 tabular-nums backdrop-blur-xs">
            {settings.posX}%, {settings.posY}%
          </span>
        </div>
      </div>

      <SpotlightCard
        theme={themeMode}
        spotlightColor={accentColor}
        intensity={isDark ? 0.13 : 0.34}
        borderGlow={isDark ? 0.5 : 0.62}
        spotlightSize={200}
        softness={0.85}
        proximity={40}
        className="grid grid-cols-5 gap-0.5 rounded-full p-0.5"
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
        {FIT_OPTIONS.map(({ value, label }) => {
          const selected = settings.fit === value
          return (
            <motion.button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                triggerCustomBackgroundTransition()
                onChangeSettings({ fit: value })
              }}
              className={cn(
                "relative z-10 flex h-6.5 items-center justify-center rounded-full px-1 text-[11px] font-medium transition-colors duration-200",
                selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {selected && (
                <motion.span
                  layoutId="custom-bg-fit-pill"
                  transition={PILL_SPRING}
                  className="glass-active-pill absolute inset-0 -z-10 rounded-full"
                />
              )}
              <span>{label}</span>
            </motion.button>
          )
        })}
      </SpotlightCard>

      <div className="grid grid-cols-3 gap-x-2.5">
        <MiniSlider
          label="缩放"
          Icon={ZoomInIcon}
          value={settings.scale}
          min={100}
          max={220}
          step={2}
          unit="%"
          isDark={isDark}
          accentColor={accentColor}
          accentSwatch={accentSwatch}
          onChange={(scale) => onChangeSettings({ scale })}
        />
        <MiniSlider
          label="遮罩"
          Icon={SunDimIcon}
          value={settings.overlay}
          min={0}
          max={80}
          step={2}
          unit="%"
          isDark={isDark}
          accentColor={accentColor}
          accentSwatch={accentSwatch}
          onChange={(overlay) => onChangeSettings({ overlay })}
        />
        <MiniSlider
          label="模糊"
          Icon={DropletsIcon}
          value={settings.blur}
          min={0}
          max={24}
          step={1}
          unit="px"
          isDark={isDark}
          accentColor={accentColor}
          accentSwatch={accentSwatch}
          onChange={(blur) => onChangeSettings({ blur })}
        />
      </div>
    </div>
  )
}
