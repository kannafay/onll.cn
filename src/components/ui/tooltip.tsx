"use client"

import {
  cloneElement,
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "cn"

const ScopeVisible = createContext(true)

export function TooltipScope({
  visible,
  children,
}: {
  visible: boolean
  children: ReactNode
}) {
  const parent = useContext(ScopeVisible)
  return (
    <ScopeVisible.Provider value={visible && parent}>
      {children}
    </ScopeVisible.Provider>
  )
}

function TooltipProvider({
  delay = 280,
  closeDelay = 0,
  ...props
}: TooltipPrimitive.Provider.Props) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delay={delay}
      closeDelay={closeDelay}
      {...props}
    />
  )
}

function Tooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  anchor,
  side = "top",
  sideOffset = 7,
  align = "center",
  alignOffset = 0,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<
    TooltipPrimitive.Positioner.Props,
    "anchor" | "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        anchor={anchor}
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="pointer-events-none isolate z-[70] data-[anchor-hidden]:invisible"
      >
        <TooltipPrimitive.Popup
          role="tooltip"
          data-slot="tooltip-content"
          className={cn(
            "glass-material-panel pointer-events-none inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1.5 rounded-lg border border-[var(--glass-border-outer)] px-2.5 py-1 text-[11.5px] leading-snug font-medium text-foreground shadow-[0_12px_30px_-10px_rgba(0,0,0,0.45),inset_0_1px_0_var(--glass-highlight)] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-none data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            className
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

function SimpleTooltip({
  content,
  side = "top",
  sideOffset = 7,
  disabled = false,
  suspended = false,
  children,
}: {
  content?: ReactNode
  side?: TooltipPrimitive.Positioner.Props["side"]
  sideOffset?: number
  disabled?: boolean
  /** Preserve keyboard focus while the owning page slides, without a floating label. */
  suspended?: boolean
  children: ReactElement<{ "aria-describedby"?: string }>
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [clipped, setClipped] = useState(false)
  const anchor = useRef<HTMLElement>(null)
  const attachAnchor = useCallback((node: HTMLElement | null) => {
    anchor.current = node
  }, [])
  const enabled = useContext(ScopeVisible) && !disabled
  useLayoutEffect(() => {
    const el = anchor.current
    if (!open || !enabled || suspended || !el) return
    // A portaled hint isn't clipped along with its trigger by a scroller.
    // Observe only open hints and unlink the accessible description too.
    const observer = new IntersectionObserver(([entry]) =>
      setClipped(!entry.isIntersecting)
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [enabled, open, suspended])
  if (!content) return children
  const visible = enabled && !suspended && !clipped
  const trigger =
    open && visible
      ? cloneElement(children, {
          "aria-describedby": [children.props["aria-describedby"], id]
            .filter(Boolean)
            .join(" "),
        })
      : children
  return (
    <Tooltip
      disabled={!enabled}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setClipped(false)
      }}
    >
      <TooltipPrimitive.Trigger
        ref={attachAnchor}
        data-slot="tooltip-trigger"
        render={trigger}
      />
      {visible && (
        <TooltipContent id={id} side={side} sideOffset={sideOffset}>
          {content}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

export {
  SimpleTooltip,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
}
