import type { CSSProperties, ReactNode, RefObject } from "react"
import { motion } from "motion/react"
import SpotlightCard, { SpotlightHighlight } from "@/components/SpotlightCard"
import type { ThemeMode } from "@/types/startpage"
import { PILL_SPRING } from "./theme-control-motion"

const PressableSpotlight = motion.create(SpotlightCard)

const lightForTheme = (theme: ThemeMode) => ({
  intensity: theme === "dark" ? 0.13 : 0.36,
  borderGlow: theme === "dark" ? 0.52 : 0.65,
  spotlightSize: 200,
  softness: 0.85,
  proximity: 44,
})

export function ToolbarSpotlight({
  theme,
  color,
}: {
  theme: ThemeMode
  color: string
}) {
  return (
    <SpotlightHighlight
      theme={theme}
      spotlightColor={color}
      {...lightForTheme(theme)}
    />
  )
}

const surface = {
  "--spotlight-card-surface": "var(--glass-bg)",
  "--spotlight-card-border": "var(--glass-border-outer)",
  "--spotlight-card-rim": "var(--glass-rim-diagonal)",
  "--spotlight-card-sheen": "var(--glass-surface-sheen)",
  "--spotlight-card-shadow": "none",
} as CSSProperties

export function ThemeControlSpotlight({
  theme,
  color,
  enabled = true,
  selected = false,
  pressable = false,
  motionContainer,
  className,
  children,
}: {
  theme: ThemeMode
  color: string
  enabled?: boolean
  selected?: boolean
  pressable?: boolean
  motionContainer?: RefObject<HTMLElement | null>
  className: string
  children: ReactNode
}) {
  return (
    <PressableSpotlight
      {...(pressable && {
        tabIndex: -1,
        whileTap: { scale: 0.96 },
        transition: PILL_SPRING,
      })}
      data-theme-control-spotlight=""
      theme={theme}
      enabled={enabled}
      motionContainer={motionContainer}
      spotlightColor={color}
      {...lightForTheme(theme)}
      className={className}
      style={selected ? selectedSurface : surface}
    >
      {children}
    </PressableSpotlight>
  )
}

// The moving selection ring supplies the permanent rim of a selected option.
// The proximity highlight remains available on the shared fill and edge layers.
const selectedSurface = {
  ...surface,
  "--spotlight-card-border": "transparent",
  "--spotlight-card-rim": "none",
} as CSSProperties
