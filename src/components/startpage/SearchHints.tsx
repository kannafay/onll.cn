import { spring } from "motion/react"
import { shortcutModifier } from "@/lib/pageShortcuts"
import type { CSSProperties, ReactNode } from "react"
import { cn } from "cn"
import "./search-hints.css"
import { PILL_SPRING } from "./theme-control-motion"

const actions = ["打开引擎首页", "搜索", "访问网址"] as const
const hintSpring = spring({ ...PILL_SPRING, keyframes: [0, 1] }).toString()

function HintLine({
  index,
  selected,
  children,
  className,
  id,
}: {
  index: number
  selected: number
  children: ReactNode
  className?: string
  id?: string
}) {
  const visible = index === selected
  return (
    <span
      id={id}
      inert={!visible}
      aria-hidden={!visible}
      data-hint-line={visible ? "center" : index < selected ? "above" : "below"}
      className={cn("[grid-area:1/1]", className)}
    >
      {children}
    </span>
  )
}

export function SearchHints({
  focused,
  hasQuery,
  directUrl,
  descriptionId,
  onOpenCommand,
}: {
  focused: boolean
  hasQuery: boolean
  directUrl: boolean
  descriptionId: string
  onOpenCommand: (anchor: HTMLElement) => void
}) {
  const selected = focused ? 1 : 0
  const action = hasQuery ? (directUrl ? 2 : 1) : 0
  return (
    <div
      data-intro="search-hints"
      style={{ "--search-hint-spring": hintSpring } as CSSProperties}
      className="relative mt-2.5 hidden h-7 items-stretch justify-items-center overflow-hidden text-[11px] sm:grid"
    >
      <HintLine
        index={0}
        selected={selected}
        className="flex items-center justify-center gap-2 text-foreground/90"
      >
        <span>按</span>
        <kbd className="rounded-sm bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          /
        </kbd>
        <span>搜索</span>
        <span aria-hidden="true" className="opacity-35">
          ·
        </span>
        <button
          type="button"
          data-morph-transparent="true"
          onClick={(event) => onOpenCommand(event.currentTarget)}
          className="inline-flex items-center gap-1 rounded-md border border-transparent px-1.5 py-0.5 text-[11px] transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <kbd className="rounded-sm bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            {shortcutModifier} K
          </kbd>
          <span>命令面板</span>
        </button>
      </HintLine>
      <HintLine
        index={1}
        selected={selected}
        id={descriptionId}
        className="flex items-center justify-center gap-2 text-foreground/90"
      >
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded-sm bg-foreground/10 px-1.5 py-0.5 text-[10px] font-medium text-foreground/90">
            Shift + Tab
          </kbd>
          聚焦引擎按钮
        </span>
        <span aria-hidden="true" className="opacity-35">
          ·
        </span>
        <span className="inline-flex items-center gap-1">
          <kbd className="rounded-sm bg-foreground/10 px-1.5 py-0.5 text-[10px] font-medium text-foreground/90">
            Enter
          </kbd>
          <span className="inline-grid overflow-hidden">
            {actions.map((label, index) => (
              <HintLine key={label} index={index} selected={action}>
                {label}
              </HintLine>
            ))}
          </span>
        </span>
      </HintLine>
    </div>
  )
}
