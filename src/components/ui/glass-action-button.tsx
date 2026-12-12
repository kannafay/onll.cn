import type { CSSProperties, ComponentPropsWithRef } from "react"
import { XIcon } from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import type { ThemeMode } from "@/types/startpage"

const GLASS_CARD_STYLE = {
  "--spotlight-card-surface": "var(--glass-card-surface)",
  "--spotlight-card-border": "var(--glass-card-border)",
  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
  "--spotlight-card-shadow": "none",
} as CSSProperties

export function GlassActionButton({
  themeMode,
  spotlightColor,
  variant = "secondary",
  type = "button",
  className,
  density = "regular",
  onAnchorClick,
  onClick,
  disabled,
  children,
  ...props
}: ComponentPropsWithRef<"button"> & {
  density?: "regular" | "compact"
  onAnchorClick?: (frame: HTMLElement) => void
  themeMode: ThemeMode
  spotlightColor: string
  variant?: "secondary" | "primary" | "destructive"
}) {
  const isDark = themeMode === "dark"
  const isPrimary = variant === "primary"
  const isDestructive = variant === "destructive"
  const accentColor = isDestructive ? "#F43F5E" : spotlightColor
  const isTinted = isPrimary || isDestructive

  return (
    <SpotlightCard
      theme={themeMode}
      spotlightColor={accentColor}
      intensity={isTinted ? (isDark ? 0.24 : 0.36) : isDark ? 0.14 : 0.32}
      borderGlow={isTinted ? (isDark ? 0.68 : 0.72) : isDark ? 0.46 : 0.56}
      spotlightSize={150}
      softness={0.85}
      proximity={44}
      data-glass-action-frame={variant}
      data-glass-density={density}
      className={cn(
        "rounded-full p-0 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring motion-safe:transition-[opacity,scale] motion-safe:duration-150",
        disabled ? "opacity-50" : "motion-safe:active:scale-[0.96]"
      )}
      style={
        (isTinted
          ? {
              "--spotlight-card-surface": isDark
                ? `color-mix(in srgb, ${accentColor} ${isDestructive ? 22 : 20}%, rgba(255, 255, 255, 0.07))`
                : `color-mix(in srgb, ${accentColor} ${isDestructive ? 16 : 18}%, rgba(255, 255, 255, 0.86))`,
              "--spotlight-card-border": isDark
                ? `color-mix(in srgb, ${accentColor} 52%, rgba(255, 255, 255, 0.18))`
                : `color-mix(in srgb, ${accentColor} 46%, rgba(15, 23, 42, 0.14))`,
              "--spotlight-card-rim": "var(--glass-rim-diagonal)",
              "--spotlight-card-sheen": "var(--glass-surface-sheen)",
              "--spotlight-card-shadow": isDark
                ? `0 8px 22px -10px color-mix(in srgb, ${accentColor} 48%, transparent)`
                : `0 8px 20px -10px color-mix(in srgb, ${accentColor} 36%, rgba(15, 23, 42, 0.1))`,
            }
          : GLASS_CARD_STYLE) as CSSProperties
      }
    >
      <button
        {...props}
        type={type}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) {
            onAnchorClick?.(
              event.currentTarget.closest<HTMLElement>(
                "[data-glass-action-frame]"
              ) ?? event.currentTarget
            )
          }
        }}
        className={cn(
          "relative z-10 inline-flex w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none disabled:cursor-not-allowed",
          density === "compact"
            ? "h-8 px-3 [&>svg:not([class*='size-'])]:size-3.5"
            : "h-9 px-4.5 [&>svg:not([class*='size-'])]:size-4",
          isDestructive
            ? isDark
              ? "text-rose-200 hover:text-rose-100"
              : "text-rose-700 hover:text-rose-800"
            : isPrimary
              ? "text-foreground"
              : "text-foreground/78 hover:text-foreground",
          className
        )}
      >
        {children}
      </button>
    </SpotlightCard>
  )
}

export function GlassIconButton({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ComponentPropsWithRef<"button"> & {
  variant?: "secondary" | "destructive"
}) {
  return (
    <button
      {...props}
      type={type}
      data-glass-icon={variant}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full motion-safe:transition-[color,background-color,scale] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 motion-safe:active:scale-[0.96] [&>svg]:size-4",
        variant === "destructive"
          ? "bg-rose-500/10 text-rose-700 enabled:hover:bg-rose-500/18 enabled:hover:text-rose-800 dark:text-rose-300 dark:enabled:hover:text-rose-200"
          : "bg-foreground/[0.05] text-muted-foreground enabled:hover:bg-foreground/12 enabled:hover:text-foreground",
        className
      )}
    />
  )
}

export function GlassCloseButton(props: ComponentPropsWithRef<"button">) {
  return (
    <GlassIconButton {...props}>
      <XIcon aria-hidden="true" />
    </GlassIconButton>
  )
}
