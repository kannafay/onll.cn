import type { ComponentPropsWithRef } from "react"
import { cn } from "cn"
import { SimpleTooltip } from "@/components/ui/tooltip"
import type { ThemeMode } from "@/types/startpage"
import { ToolbarSpotlight } from "./ThemeControlSpotlight"

export function BookmarkToolbarButton({
  label,
  tooltip = label,
  themeMode,
  spotlightColor,
  tooltipDisabled = false,
  className,
  children,
  ...props
}: ComponentPropsWithRef<"button"> & {
  label: string
  tooltip?: string
  themeMode: ThemeMode
  spotlightColor: string
  tooltipDisabled?: boolean
}) {
  return (
    <SimpleTooltip content={tooltip} disabled={tooltipDisabled}>
      <button
        {...props}
        type="button"
        aria-label={label}
        className={cn(
          "glass-pill group/bookmark-action inline-flex size-10 shrink-0 items-center justify-center rounded-full text-foreground/85 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
          className
        )}
      >
        <ToolbarSpotlight theme={themeMode} color={spotlightColor} />
        <span className="inline-flex items-center justify-center transition-transform duration-150 group-active/bookmark-action:scale-90 [&>svg]:size-4">
          {children}
        </span>
      </button>
    </SimpleTooltip>
  )
}
