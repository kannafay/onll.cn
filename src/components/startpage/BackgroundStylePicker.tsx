import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react"
import { flushSync } from "react-dom"
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ImagePlusIcon,
} from "lucide-react"
import { BACKGROUND_STYLES } from "@/data/presets"
import { SimpleTooltip } from "@/components/ui/tooltip"
import type {
  BackgroundColorPreset,
  BackgroundType,
  CustomBackgroundSettings,
  ThemeMode,
} from "@/types/startpage"
import { ThemeControlSpotlight } from "./ThemeControlSpotlight"
import { ThemeSelectionCheck, ThemeSelectionRing } from "./ThemeSelectionRing"
import "./background-style-picker.css"

const styles = BACKGROUND_STYLES.filter((style) => style.id !== "custom-image")
const customImage = BACKGROUND_STYLES.find(
  (style) => style.id === "custom-image"
)!
const pageSize = 4
const pages = Array.from(
  { length: Math.ceil(styles.length / pageSize) },
  (_, i) => styles.slice(i * pageSize, (i + 1) * pageSize)
)
const clampPage = (page: number) =>
  Math.max(0, Math.min(pages.length - 1, page))

interface Props {
  reduced: boolean
  backgroundType: BackgroundType
  activePreset: BackgroundColorPreset
  themeMode: ThemeMode
  customBgImage: string | null
  customBgSettings: CustomBackgroundSettings
  onSelectStyle: (type: BackgroundType) => void
}

export function BackgroundStylePicker({
  reduced,
  backgroundType,
  activePreset,
  themeMode,
  customBgImage,
  customBgSettings,
  onSelectStyle,
}: Props) {
  const selected = styles.findIndex((style) => style.id === backgroundType)
  const [page, setPage] = useState(() =>
    clampPage(Math.floor(selected / pageSize))
  )
  const [focusIndex, setFocusIndex] = useState(selected)
  const [settledPage, setSettledPage] = useState(page)
  const picker = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<number | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const wheelGesture = useRef({
    last: -Infinity,
    distance: 0,
    peak: 0,
    turnedAt: -Infinity,
  })
  const drag = useRef<{
    id: number
    x: number
    y: number
    dx: number
    horizontal: boolean
  } | null>(null)
  const suppressClick = useRef(false)
  const start = page * pageSize
  const selectedSlot =
    selected >= start && selected < start + pageSize ? selected - start : -1
  const ring = (
    <ThemeSelectionRing
      kind="background"
      layoutId={`settings-background-ring-${page}`}
      color={activePreset.spotlight}
      dark={themeMode === "dark"}
      reduced={reduced}
      radius={backgroundType === customImage.id ? "lg" : "md"}
    />
  )

  const syncRingPage = useCallback(() => {
    const shown = track.current?.children[page]
    const clip = viewport.current
    if (!shown || !clip || clip.hasAttribute("data-dragging")) return
    // A slide can reverse toward the last settled page. Verify the actual
    // position before displaying a stationary ring in its gallery slot.
    const offset =
      shown.getBoundingClientRect().left - clip.getBoundingClientRect().left
    setSettledPage(reduced || Math.abs(offset) < 0.125 ? page : -1)
  }, [page, reduced])
  useLayoutEffect(syncRingPage, [syncRingPage])
  const tabIndex =
    focusIndex >= start && focusIndex < start + pageSize ? focusIndex : start

  function focusTile(index: number) {
    viewport.current
      ?.querySelector<HTMLButtonElement>(
        `[data-background-option="${styles[index].id}"]`
      )
      ?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (pendingFocus.current === null) return
    // Let the newly active page's tooltip triggers finish enabling before
    // focusing the destination. Its first keyboard focus should show its hint.
    const frame = requestAnimationFrame(() => {
      if (pendingFocus.current !== null) focusTile(pendingFocus.current)
      pendingFocus.current = null
    })
    return () => cancelAnimationFrame(frame)
  }, [page])

  useEffect(() => {
    const el = viewport.current
    if (!el) return

    const onWheel = (event: WheelEvent) => {
      // Let the browser handle pinch-to-zoom and other modified gestures.
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const primary =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY
      if (!primary) return
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1
      const delta = primary * unit
      const gesture = wheelGesture.current
      const now = performance.now()
      const interval = now - gesture.last
      if (interval > 190 || Math.sign(delta) !== Math.sign(gesture.distance)) {
        gesture.distance = 0
        gesture.peak = 0
        gesture.turnedAt = -Infinity
      }
      // Mechanical notches arrive as spaced, non-decaying steps. A trackpad
      // can keep sending a tail of smaller deltas long after the fingers lift.
      const magnitude = Math.abs(delta)
      const notch =
        event.deltaMode !== 0 ||
        (interval >= 50 && magnitude >= 40 && magnitude >= gesture.peak * 0.98)
      gesture.last = now
      gesture.peak = Math.max(gesture.peak, magnitude)
      const next = clampPage(page + Math.sign(delta))
      if (Number.isFinite(gesture.turnedAt)) {
        if (notch && next === page) return
        if (!notch || now - gesture.turnedAt < 210) {
          event.preventDefault()
          return
        }
        gesture.distance = 0
        gesture.turnedAt = -Infinity
      }
      gesture.distance += delta
      if (next === page) return
      event.preventDefault()
      if (Math.abs(gesture.distance) < 32) return
      gesture.turnedAt = now
      const focused = el.contains(document.activeElement)
        ? document.activeElement?.getAttribute("data-background-option")
        : null
      const index = styles.findIndex((style) => style.id === focused)
      if (index >= 0) {
        pendingFocus.current = Math.min(
          styles.length - 1,
          next * pageSize + (index % pageSize)
        )
      }
      setPage(next)
    }

    // A passive wheel listener cannot keep the surrounding panel stationary.
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [page])

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const id = (event.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-background-option]"
    )?.dataset.backgroundOption
    const index = styles.findIndex((style) => style.id === id)
    if (index < 0) return
    let next: number
    switch (event.key) {
      case "ArrowLeft":
        next = index - 1
        break
      case "ArrowRight":
        next = index + 1
        break
      case "ArrowUp":
        next = index - 2
        break
      case "ArrowDown":
        next = index + 2
        break
      case "PageUp":
        next = index - pageSize
        break
      case "PageDown":
        next = Math.min(styles.length - 1, index + pageSize)
        break
      case "Home":
        next = 0
        break
      case "End":
        next = styles.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    if (next < 0 || next >= styles.length || next === index) return
    const targetPage = Math.floor(next / pageSize)
    if (targetPage === page) focusTile(next)
    else {
      pendingFocus.current = next
      setPage(targetPage)
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    suppressClick.current = false
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      horizontal: false,
    }
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    if (!gesture.horizontal) {
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
        drag.current = null
        return
      }
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.25) return
      gesture.horizontal = true
      // The track follows this pointer event directly in CSS. Retire its
      // portaled hint (even one mid-fade) before moving the first pixel.
      flushSync(() => setSettledPage(-1))
      suppressClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.dataset.dragging = "true"
    }
    gesture.dx = dx
    // Light resistance at the two outer edges.
    const travel =
      (page === 0 && dx > 0) || (page === pages.length - 1 && dx < 0)
        ? dx * 0.12
        : dx
    event.currentTarget.style.setProperty("--drag-x", `${travel}px`)
  }
  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    drag.current = null
    if (!gesture.horizontal) return
    const target = event.currentTarget
    delete target.dataset.dragging
    target.style.removeProperty("--drag-x")
    if (
      event.type !== "pointercancel" &&
      Math.abs(gesture.dx) >= Math.min(42, target.clientWidth * 0.15)
    ) {
      setPage(clampPage(page - Math.sign(gesture.dx)))
    }
    if (target.hasPointerCapture(event.pointerId))
      target.releasePointerCapture(event.pointerId)
    // A tiny or canceled drag can return to rest without a transitionend.
    syncRingPage()
  }

  return (
    <section
      ref={picker}
      data-morph-stagger
      className="background-style-picker flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          id="background-picker-label"
          className="text-xs font-medium text-muted-foreground"
        >
          背景风格
        </span>
        <nav aria-label="背景分页" className="background-style-pager">
          <button
            type="button"
            aria-label="上一页"
            className="background-style-prev"
            disabled={page === 0}
            onClick={() => setPage(clampPage(page - 1))}
          >
            <ChevronLeftIcon size={14} />
          </button>
          <div
            className="background-style-dots"
            style={{ "--active-page": page } as CSSProperties}
          >
            {pages.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`第 ${i + 1} 页`}
                aria-current={page === i ? "page" : undefined}
                className="background-style-dot"
                onClick={() => setPage(i)}
              >
                <span />
              </button>
            ))}
            <span
              aria-hidden="true"
              className="background-style-page-indicator"
            />
          </div>
          <button
            type="button"
            aria-label="下一页"
            className="background-style-next"
            disabled={page === pages.length - 1}
            onClick={() => setPage(clampPage(page + 1))}
          >
            <ChevronRightIcon size={14} />
          </button>
        </nav>
      </div>
      <span className="sr-only" role="status">
        第 {page + 1} 页，共 {pages.length} 页
      </span>
      <div className="background-style-options">
        <div
          role="toolbar"
          aria-labelledby="background-picker-label"
          className="background-style-viewport"
          ref={viewport}
          onKeyDown={moveFocus}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClickCapture={(event) => {
            if (suppressClick.current && event.detail > 0) {
              event.stopPropagation()
              suppressClick.current = false
            }
          }}
        >
          <div
            ref={track}
            className="background-style-track"
            onTransitionEnd={(event) => {
              if (
                event.target === event.currentTarget &&
                event.propertyName === "transform"
              )
                syncRingPage()
            }}
            style={{ "--page-offset": `${-100 * page}%` } as CSSProperties}
          >
            {pages.map((items, p) => (
              <div
                key={p}
                className="background-style-grid"
                inert={p !== page}
                aria-hidden={p !== page}
                data-background-page={p + 1}
              >
                {items.map((style, i) => (
                  <ThemeControlSpotlight
                    key={style.id}
                    theme={themeMode}
                    color={activePreset.spotlight}
                    enabled={p === page}
                    selected={backgroundType === style.id}
                    pressable={!reduced && p === page}
                    motionContainer={picker}
                    className="background-style-option-surface min-w-0 rounded-(--radius-md) p-0"
                  >
                    <SimpleTooltip
                      content={style.subtitle}
                      disabled={p !== page}
                      suspended={settledPage !== p}
                    >
                      <button
                        type="button"
                        aria-label={style.name}
                        aria-pressed={backgroundType === style.id}
                        data-background-option={style.id}
                        tabIndex={
                          p === page && tabIndex === p * pageSize + i ? 0 : -1
                        }
                        onFocus={() => setFocusIndex(p * pageSize + i)}
                        onClick={() => {
                          if (backgroundType !== style.id)
                            onSelectStyle(style.id)
                        }}
                        className="background-style-tile"
                      >
                        <span className="background-style-art">
                          <img
                            src={`${import.meta.env.BASE_URL}background-previews/${themeMode}/${style.id}.webp`}
                            alt=""
                            width="224"
                            height="112"
                            draggable={false}
                          />
                          <ThemeSelectionCheck
                            selected={backgroundType === style.id}
                            reduced={reduced}
                            className="background-style-check"
                          >
                            <CheckIcon size={10} strokeWidth={3} />
                          </ThemeSelectionCheck>
                        </span>
                        <span className="background-style-name">
                          {style.name}
                        </span>
                      </button>
                    </SimpleTooltip>
                  </ThemeControlSpotlight>
                ))}
              </div>
            ))}
          </div>
        </div>
        <ThemeControlSpotlight
          theme={themeMode}
          color={activePreset.spotlight}
          selected={backgroundType === customImage.id}
          pressable={!reduced}
          motionContainer={picker}
          className="background-style-option-surface rounded-(--radius-lg) p-0"
        >
          <SimpleTooltip
            content={
              customBgImage && customBgSettings.fileName
                ? customBgSettings.fileName
                : customImage.subtitle
            }
          >
            <button
              type="button"
              aria-label={customImage.name}
              aria-pressed={backgroundType === customImage.id}
              data-background-option={customImage.id}
              onClick={() => {
                if (backgroundType !== customImage.id)
                  onSelectStyle(customImage.id)
              }}
              className="background-style-custom flex min-h-9 items-center gap-2 border border-foreground/10 px-2 py-1 text-start"
            >
              <span className="background-style-custom-preview flex h-6 w-9 shrink-0 items-center justify-center overflow-hidden rounded bg-foreground/6 text-muted-foreground">
                {customBgImage ? (
                  <img
                    src={customBgImage}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <ImagePlusIcon className="size-4" />
                )}
              </span>
              <span className="shrink-0 text-[11.5px] font-medium">
                {customImage.name}
              </span>
              <span className="min-w-0 flex-1 truncate text-[10.5px] text-muted-foreground">
                {customBgImage
                  ? customBgSettings.fileName || "调整构图与遮罩"
                  : "使用本地壁纸"}
              </span>
              <span
                aria-hidden="true"
                className="grid size-3.5 shrink-0 place-items-center [&>*]:[grid-area:1/1]"
              >
                <ThemeSelectionCheck
                  selected={backgroundType === customImage.id}
                  reduced={reduced}
                  className="inline-flex shrink-0"
                >
                  <CheckIcon className="size-3.5" />
                </ThemeSelectionCheck>
                {backgroundType !== customImage.id && (
                  <ChevronRightIcon className="background-style-custom-arrow size-3.5 shrink-0 text-muted-foreground" />
                )}
              </span>
            </button>
          </SimpleTooltip>
        </ThemeControlSpotlight>
        {/* These targets occupy the actual option tracks, outside both clipping
          surfaces. The same ring can travel from a thumbnail to the full row. */}
        <div aria-hidden="true" className="background-style-ring-grid">
          {Array.from({ length: pageSize }, (_, slot) => (
            <div key={slot} className="relative">
              {(reduced || settledPage === page) &&
                selectedSlot === slot &&
                ring}
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="background-style-ring-wallpaper">
          {backgroundType === customImage.id && ring}
        </div>
      </div>
    </section>
  )
}
