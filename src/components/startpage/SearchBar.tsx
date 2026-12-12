import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CornerDownLeftIcon,
  GlobeIcon,
  XIcon,
} from "lucide-react"
import { cn } from "cn"
import SpotlightCard from "@/components/SpotlightCard"
import { SearchHints } from "./SearchHints"
import { EngineIcon } from "@/components/startpage/EngineIcon"
import { MorphBody, MorphSurface } from "@/components/ui/morph-surface"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { SEARCH_ENGINES } from "@/data/presets"
import { isPageShortcutBlocked } from "@/lib/pageShortcuts"
import { looksLikeUrl, normalizeUrl } from "@/lib/url"
import type { SearchEngine, ThemeMode } from "@/types/startpage"
import "./search-focus.css"

interface SearchBarProps {
  engineId: string
  themeMode: ThemeMode
  spotlightColor: string
  onSelectEngine: (engineId: string) => void
  onOpenCommand: (anchorEl?: HTMLElement | null) => void
}

const ENGINE_SPRING = {
  type: "spring" as const,
  stiffness: 480,
  damping: 34,
  mass: 0.65,
}

const MENU_WIDTH_TRANSITION = {
  duration: 0.36,
  ease: [0.22, 1, 0.36, 1] as const,
}

const ENGINE_SLOT_VARIANTS = {
  enter: (dir: 1 | -1) => ({
    opacity: 0,
    y: dir * 12,
    scale: 0.94,
    filter: "blur(2px)",
  }),
  center: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
  },
  exit: (dir: 1 | -1) => ({
    opacity: 0,
    y: dir * -12,
    scale: 0.94,
    filter: "blur(2px)",
  }),
}

const PLACEHOLDER_VARIANTS = {
  enter: (dir: 1 | -1) => ({
    opacity: 0,
    y: dir * 7,
    filter: "blur(2px)",
  }),
  center: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
  },
  exit: (dir: 1 | -1) => ({
    opacity: 0,
    y: dir * -7,
    filter: "blur(2px)",
  }),
}

export function SearchBar({
  engineId,
  themeMode,
  spotlightColor,
  onSelectEngine,
  onOpenCommand,
}: SearchBarProps) {
  const [query, setQuery] = useState("")
  const [focused, setFocused] = useState(false)
  const [engineMenuOpen, setEngineMenuOpen] = useState(false)
  const [menuAnimating, setMenuAnimating] = useState(false)
  const [engineAnchorEl, setEngineAnchorEl] = useState<HTMLElement | null>(null)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [nameWidth, setNameWidth] = useState<number | "auto">("auto")
  const [nameAnimReady, setNameAnimReady] = useState(false)
  const hintId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const measureRef = useRef<HTMLSpanElement>(null)
  const nameWrapRef = useRef<HTMLDivElement>(null)

  const activeEngine: SearchEngine =
    SEARCH_ENGINES.find((item) => item.id === engineId) ?? SEARCH_ENGINES[0]

  useLayoutEffect(() => {
    const el = measureRef.current
    if (!el) return
    const updateWidth = () => {
      const computed = parseFloat(window.getComputedStyle(el).width)
      const measured =
        Number.isFinite(computed) && computed > 0
          ? computed
          : el.getBoundingClientRect().width
      if (measured > 0) setNameWidth(measured)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (!cancelled) updateWidth()
    })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [activeEngine.name])

  useEffect(() => {
    if (nameWidth === "auto" || nameAnimReady) return
    const timer = window.setTimeout(() => setNameAnimReady(true), 220)
    return () => window.clearTimeout(timer)
  }, [nameWidth, nameAnimReady])

  const trimmedQuery = query.trim()
  const hasQuery = Boolean(trimmedQuery)
  const isDirectUrl = looksLikeUrl(trimmedQuery)

  useEffect(() => {
    const viewport = window.visualViewport
    const input = inputRef.current
    const scroller = input?.closest<HTMLElement>(".startpage-scroll-viewport")
    const content = input?.closest<HTMLElement>(".startpage-content")
    if (!focused || !viewport || !input || !scroller || !content) return
    let frame = 0
    const reveal = () => {
      frame = 0
      if (viewport.scale !== 1 || document.activeElement !== input) return
      const bottom = viewport.offsetTop + viewport.height
      if (bottom >= window.innerHeight - 1) {
        content.style.removeProperty("padding-bottom")
        return
      }
      const delta = Math.ceil(input.getBoundingClientRect().bottom + 16 - bottom)
      if (delta <= 0) return
      // Short bookmark lists may not have enough scroll range above the keyboard.
      content.style.paddingBottom = `${Math.ceil(window.innerHeight - bottom)}px`
      scroller.scrollTop += delta
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(reveal)
    }
    schedule()
    viewport.addEventListener("resize", schedule)
    return () => {
      viewport.removeEventListener("resize", schedule)
      cancelAnimationFrame(frame)
      content.style.removeProperty("padding-bottom")
    }
  }, [focused])

  useEffect(() => {
    const onGlobalKey = (event: KeyboardEvent) => {
      if (
        event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey ||
        isPageShortcutBlocked(event)
      ) return
      const target = event.target as HTMLElement | null
      const inEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable

      if (!inEditable) {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onGlobalKey)
    return () => window.removeEventListener("keydown", onGlobalKey)
  }, [])

  const selectEngineSmooth = (nextId: string) => {
    if (nextId === activeEngine.id) return
    if (!nameAnimReady) setNameAnimReady(true)
    const curIdx = SEARCH_ENGINES.findIndex((e) => e.id === activeEngine.id)
    const nextIdx = SEARCH_ENGINES.findIndex((e) => e.id === nextId)
    setDirection(nextIdx >= curIdx ? 1 : -1)
    onSelectEngine(nextId)
  }

  const handleChange = (value: string) => {
    setQuery(value)
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    let targetUrl = activeEngine.homepageUrl
    if (hasQuery) {
      targetUrl = isDirectUrl
        ? normalizeUrl(trimmedQuery)
        : activeEngine.urlTemplate.replace("{q}", encodeURIComponent(trimmedQuery))
    }
    window.open(targetUrl, "_blank", "noopener,noreferrer")
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-[38rem]"
      role="search"
      aria-label="站外搜索"
    >
      <SpotlightCard
        material="glass"
        data-intro="search-bar"
        data-input-focused={focused || undefined}
        theme={themeMode}
        spotlightColor={spotlightColor}
        intensity={themeMode === "dark" ? 0.11 : 0.34}
        borderGlow={themeMode === "dark" ? 0.5 : 0.62}
        spotlightSize={260}
        softness={0.85}
        proximity={56}
        className="glass-search flex h-[50px] items-center gap-1.5 rounded-2xl border-0 p-1.5 sm:h-[54px] sm:gap-2"
        style={{ "--search-focus-color": spotlightColor } as React.CSSProperties}
      >
        <span className="search-focus-light" aria-hidden="true" />
        <AnimatePresence>
          {focused && (
            <motion.span
              key="focus-traces"
              aria-hidden="true"
              className="search-focus-traces"
              initial={false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <span className="search-focus-trace search-focus-trace-top" />
              <span className="search-focus-trace search-focus-trace-bottom" />
            </motion.span>
          )}
        </AnimatePresence>
        <div
          data-intro-sheen
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-20 w-[34%] -translate-x-full skew-x-[-22deg] opacity-0"
          style={{
            background:
              themeMode === "dark"
                ? `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${spotlightColor} 20%, rgba(255,255,255,0.14)) 44%, rgba(255,255,255,0.26) 54%, transparent 100%)`
                : `linear-gradient(90deg, transparent 0%, color-mix(in srgb, ${spotlightColor} 15%, rgba(255,255,255,0.68)) 44%, rgba(255,255,255,0.9) 54%, transparent 100%)`,
          }}
        />
        <SimpleTooltip
          content="切换搜索引擎"
          side="top"
          disabled={engineMenuOpen}
        >
          <button
            type="button"
            data-morph-trigger
            aria-expanded={engineMenuOpen}
            aria-label={`切换搜索引擎，当前为 ${activeEngine.name}`}
            aria-haspopup="dialog"
            onClick={(e) => {
              setEngineAnchorEl(e.currentTarget)
              setMenuAnimating(true)
              setEngineMenuOpen(true)
            }}
            className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-ring sm:h-10 sm:gap-1.5 sm:px-2.5"
          >
          <span
            ref={measureRef}
            aria-hidden="true"
            className="pointer-events-none invisible fixed -top-96 left-0 inline-block text-[13px] font-medium whitespace-nowrap"
          >
            {activeEngine.name}
          </span>

          <div className="flex h-6 items-center gap-2">
            <div className="relative flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-foreground/[0.06] ring-1 ring-foreground/10">
              {menuAnimating ? (
                <span className="flex items-center justify-center">
                  <EngineIcon engineId={activeEngine.id} className="size-4" />
                </span>
              ) : (
                <AnimatePresence
                  mode="popLayout"
                  initial={false}
                  custom={direction}
                >
                  <motion.span
                    key={activeEngine.id}
                    custom={direction}
                    variants={ENGINE_SLOT_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={ENGINE_SPRING}
                    className="flex items-center justify-center"
                  >
                    <EngineIcon engineId={activeEngine.id} className="size-4" />
                  </motion.span>
                </AnimatePresence>
              )}
            </div>

            <motion.div
              ref={nameWrapRef}
              initial={false}
              animate={{ width: nameWidth }}
              transition={
                nameAnimReady && nameWidth !== "auto"
                  ? menuAnimating
                    ? MENU_WIDTH_TRANSITION
                    : ENGINE_SPRING
                  : { duration: 0 }
              }
              className="relative hidden h-5 overflow-hidden sm:flex sm:items-center"
            >
              {menuAnimating ? (
                <span className="inline-block text-[13px] whitespace-nowrap text-foreground/90">
                  {activeEngine.name}
                </span>
              ) : (
                <AnimatePresence
                  mode="popLayout"
                  initial={false}
                  custom={direction}
                >
                  <motion.span
                    key={activeEngine.id}
                    custom={direction}
                    variants={ENGINE_SLOT_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={ENGINE_SPRING}
                    className="inline-block text-[13px] whitespace-nowrap text-foreground/90"
                  >
                    {activeEngine.name}
                  </motion.span>
                </AnimatePresence>
              )}
            </motion.div>
          </div>
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </SimpleTooltip>

        <MorphSurface
          open={engineMenuOpen}
          onOpenChange={setEngineMenuOpen}
          onClosed={() => setMenuAnimating(false)}
          anchorEl={engineAnchorEl}
          resolveCollapsedRect={(anchor) => {
            const rect = anchor.getBoundingClientRect()
            const wrap = nameWrapRef.current
            const measure = measureRef.current
            if (!wrap || !measure) return rect
            const currentWrapWidth = wrap.getBoundingClientRect().width
            if (currentWrapWidth <= 0) return rect
            const computed = parseFloat(window.getComputedStyle(measure).width)
            const targetWrapWidth =
              Number.isFinite(computed) && computed > 0
                ? computed
                : measure.getBoundingClientRect().width
            if (targetWrapWidth <= 0) return rect
            return {
              left: rect.left,
              top: rect.top,
              width: rect.width - currentWrapWidth + targetWrapWidth,
              height: rect.height,
            }
          }}
          placement="anchor-start"
          offsetY={52}
          maxWidth={244}
          targetRadius={16}
          backdrop={false}
          showCloseButton={false}
          transparentAnchor
          themeMode={themeMode}
          collapsedContent={
            <span className="flex h-full items-center gap-1 px-2 text-sm font-medium text-foreground whitespace-nowrap sm:gap-1.5 sm:px-2.5">
              <span className="flex h-6 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground/[0.06] ring-1 ring-foreground/10">
                  <EngineIcon engineId={activeEngine.id} className="size-4" />
                </span>
                <span className="hidden text-[13px] whitespace-nowrap text-foreground/90 sm:inline">
                  {activeEngine.name}
                </span>
              </span>
              <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </span>
          }
          ariaLabel="切换搜索引擎"
          contentClassName="flex flex-col gap-0.5 py-1.5"
        >
          <span
            aria-hidden="true"
            data-morph-fade
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-16 opacity-40"
            style={{
              background: `radial-gradient(ellipse 80% 100% at 24% 0%, ${spotlightColor}22 0%, transparent 72%)`,
            }}
          />
          <div
            data-morph-stagger
            className="flex shrink-0 items-center justify-between px-3.5 py-1.5 text-[11px] font-medium text-muted-foreground"
          >
            <span>切换搜索引擎</span>
          </div>
          <MorphBody className="gap-0.5 px-2.5">
            {SEARCH_ENGINES.map((engine) => {
              const selected = engine.id === activeEngine.id
              return (
                <div key={engine.id} data-morph-stagger>
                  <SpotlightCard
                    theme={themeMode}
                    spotlightColor={spotlightColor}
                    intensity={themeMode === "dark" ? 0.14 : 0.38}
                    borderGlow={themeMode === "dark" ? 0.56 : 0.65}
                    spotlightSize={180}
                    softness={0.85}
                    proximity={36}
                    className="rounded-lg p-0 transition-transform duration-150 active:scale-[0.98]"
                    style={
                      {
                        "--spotlight-card-surface": selected
                          ? "var(--accent)"
                          : "transparent",
                        "--spotlight-card-border": selected
                          ? "var(--glass-border-outer)"
                          : "transparent",
                        "--spotlight-card-shadow": "none",
                      } as React.CSSProperties
                    }
                  >
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        selectEngineSmooth(engine.id)
                        setEngineMenuOpen(false)
                        inputRef.current?.focus()
                      }}
                      className={cn(
                        "relative z-10 flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left text-xs transition-colors",
                        selected
                          ? "font-medium text-foreground"
                          : "text-foreground/85 hover:text-foreground"
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="flex size-6 items-center justify-center rounded-md bg-foreground/[0.06] ring-1 ring-foreground/10">
                          <EngineIcon engineId={engine.id} className="size-4" />
                        </span>
                        <span>{engine.name}</span>
                      </span>
                      {selected && (
                        <CheckIcon className="size-3.5 shrink-0 text-foreground/85" />
                      )}
                    </button>
                  </SpotlightCard>
                </div>
              )
            })}
          </MorphBody>
        </MorphSurface>

        <div className="h-5 w-px shrink-0 bg-border" aria-hidden="true" />

        <div className="relative flex h-full min-w-0 flex-1 items-center overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={direction}>
            {!query && (
              <motion.span
                key={`ph-${activeEngine.id}`}
                custom={direction}
                variants={PLACEHOLDER_VARIANTS}
                initial="enter"
                animate="center"
                exit="exit"
                transition={ENGINE_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-1.5 truncate text-sm text-muted-foreground select-none sm:text-[15px]"
              >
                <span className="sm:hidden">搜索或输入网址</span>
                <span className="hidden sm:inline">{activeEngine.placeholder}</span>
              </motion.span>
            )}
          </AnimatePresence>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => handleChange(e.target.value)}
            aria-label={activeEngine.placeholder}
            aria-describedby={focused ? hintId : undefined}
            autoComplete="off"
            spellCheck={false}
            className="relative z-10 h-full w-full min-w-0 bg-transparent px-1.5 text-sm text-foreground focus:outline-none sm:text-[15px]"
          />
        </div>

        <AnimatePresence initial={false}>
          {query && (
            <motion.button
              key="clear-btn"
              type="button"
              initial={{ opacity: 0, scale: 0.55, rotate: -90 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.55, rotate: 90 }}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.86 }}
              transition={{
                type: "spring",
                stiffness: 520,
                damping: 30,
                mass: 0.65,
              }}
              onClick={() => {
                setQuery("")
                inputRef.current?.focus()
              }}
              aria-label="清空搜索词"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
            >
              <XIcon className="size-4" />
            </motion.button>
          )}
        </AnimatePresence>

        <motion.button
          type="submit"
          data-search-empty={!hasQuery || undefined}
          layout
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.94 }}
          transition={ENGINE_SPRING}
          aria-label={
            !hasQuery ? `打开 ${activeEngine.name} 首页` : isDirectUrl ? "直接访问网址" : "搜索"
          }
          className={cn(
            "relative flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-lg px-2.5 text-xs font-medium motion-safe:transition-[background-color,color,box-shadow] duration-200 sm:h-10 sm:px-3",
            hasQuery
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-foreground/8 hover:text-foreground"
          )}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {isDirectUrl ? (
              <motion.span
                key="visit"
                initial={{ opacity: 0, scale: 0.82, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.82, y: -6 }}
                transition={ENGINE_SPRING}
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <GlobeIcon className="size-3.5" />
                <span>访问</span>
              </motion.span>
            ) : hasQuery ? (
              <motion.span
                key="submit"
                initial={{ opacity: 0, scale: 0.72, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.72, x: 6 }}
                transition={ENGINE_SPRING}
                className="inline-flex items-center justify-center"
              >
                <ArrowRightIcon className="size-4" />
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={{ opacity: 0, scale: 0.72, x: 6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.72, x: -6 }}
                transition={ENGINE_SPRING}
                className="inline-flex items-center justify-center"
              >
                <CornerDownLeftIcon className="size-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </SpotlightCard>

      <div data-search-hints-scroll className="flow-root">
        <SearchHints
          focused={focused}
          hasQuery={hasQuery}
          directUrl={isDirectUrl}
          descriptionId={hintId}
          onOpenCommand={onOpenCommand}
        />
      </div>
    </form>
  )
}
