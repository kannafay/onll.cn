import type { CSSProperties, ReactNode, RefObject } from "react"
import SpotlightCard from "@/components/SpotlightCard"
import type { ThemeMode } from "@/types/startpage"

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
  motionContainer,
  className,
  children,
}: {
  theme: ThemeMode
  color: string
  enabled?: boolean
  motionContainer?: RefObject<HTMLElement | null>
  className: string
  children: ReactNode
}) {
  return (
    <SpotlightCard
      data-theme-control-spotlight=""
      theme={theme}
      enabled={enabled}
      motionContainer={motionContainer}
      spotlightColor={color}
      intensity={theme === "dark" ? 0.13 : 0.36}
      borderGlow={theme === "dark" ? 0.52 : 0.65}
      spotlightSize={200}
      softness={0.85}
      proximity={44}
      className={className}
      style={surface}
    >
      {children}
    </SpotlightCard>
  )
}
