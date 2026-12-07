import { useMemo, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { PILL_SPRING } from "./theme-control-motion"

export function ThemeSelectionRing({
  kind,
  layoutId,
  color,
  dark,
  reduced,
  radius = "lg",
}: {
  kind: "background" | "color"
  layoutId: string
  color: string
  dark: boolean
  reduced: boolean
  radius?: "md" | "lg"
}) {
  // Shared-layout projection corrects numeric pixels as the frame stretches.
  // A rem string would instead be interpolated as its raw numeric value.
  const corner = useMemo(() => {
    const root = getComputedStyle(document.documentElement)
    const token = root.getPropertyValue(`--radius-${radius}`).trim()
    const px =
      parseFloat(token) *
      (token.endsWith("rem") ? parseFloat(root.fontSize) : 1)
    return Number.isFinite(px) ? px : radius === "md" ? 8 : 10
  }, [radius])
  return (
    <motion.span
      aria-hidden="true"
      data-background-selection-ring={kind === "background" ? "" : undefined}
      data-color-selection-ring={kind === "color" ? "" : undefined}
      layoutId={reduced ? undefined : layoutId}
      transition={reduced ? { duration: 0 } : PILL_SPRING}
      className="pointer-events-none absolute inset-0 z-20 rounded-lg border motion-safe:transition-[border-color,box-shadow] motion-safe:duration-300"
      style={{
        borderRadius: corner,
        borderColor: `color-mix(in srgb, ${color} ${dark ? 56 : 48}%, transparent)`,
        boxShadow: dark
          ? `inset 0 1px 0 color-mix(in srgb, ${color} 38%, rgba(255, 255, 255, 0.16)), 0 0 14px -5px color-mix(in srgb, ${color} 50%, transparent)`
          : `inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 3px 12px -5px color-mix(in srgb, ${color} 34%, transparent)`,
      }}
    />
  )
}

export function ThemeSelectionCheck({
  selected,
  reduced,
  className,
  children,
}: {
  selected: boolean
  reduced: boolean
  className: string
  children: ReactNode
}) {
  if (reduced)
    return selected ? <span className={className}>{children}</span> : null
  return (
    <AnimatePresence initial={false}>
      {selected && (
        <motion.span
          key="check"
          initial={{ scale: 0.35, opacity: 0, rotate: -30 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0.35, opacity: 0, rotate: 30 }}
          transition={PILL_SPRING}
          className={className}
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  )
}
