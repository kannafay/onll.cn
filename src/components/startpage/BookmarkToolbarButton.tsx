import type { ComponentPropsWithRef } from "react"
import { cn } from "cn"
import { SimpleTooltip } from "@/components/ui/tooltip"
import type { ThemeMode } from "@/types/startpage"
import { ToolbarSpotlight } from "./ThemeControlSpotlight"

export function BookmarkToolbarButton({
  label,
  themeMode,
  spotlightColor,
  tooltipDisabled = false,
  className,
  children,
  ...props
}: ComponentPropsWithRef<"button"> & {
  label: string
  themeMode: ThemeMode
  spotlightColor: string
  tooltipDisabled?: boolean
}) {
  return (
    <SimpleTooltip content={label} disabled={tooltipDisabled}>
      <button
        {...props}
        type="button"
        aria-label={label}
        className={cn(
          "glass-pill inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-safe:active:scale-[0.96] [&>svg]:size-4",
          className
        )}
      >
        <ToolbarSpotlight theme={themeMode} color={spotlightColor} />
        {children}
      </button>
    </SimpleTooltip>
  )
}
