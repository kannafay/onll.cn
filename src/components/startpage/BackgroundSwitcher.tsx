import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { BackgroundType } from "@/types/startpage"

type Source = { type: BackgroundType; image: string | null }
type Layer = { source: Source; key: number; ready: boolean }
type Paint = (source: Source, onReady: () => void) => ReactNode

const same = (a: Source, b: Source) => a.type === b.type && a.image === b.image

function BackgroundLayer({
  layer,
  pending,
  ready,
  paint,
}: {
  layer: Layer
  pending: boolean
  ready: (key: number) => void
  paint: Paint
}) {
  const onReady = useCallback(() => ready(layer.key), [layer.key, ready])
  return (
    <div
      data-background={layer.source.type}
      data-background-layer={layer.source.type}
      className="absolute inset-0 overflow-hidden"
      style={{ opacity: pending ? 0 : 1 }}
    >
      {paint(layer.source, onReady)}
    </div>
  )
}

/** Keep the old pixels until the next renderer has a frame at its final size. */
export function BackgroundSwitcher({
  type,
  image,
  children,
}: Source & { children: Paint }) {
  const wallpaper = type === "custom-image" ? image : null
  const request = useMemo(() => ({ type, image: wallpaper }), [type, wallpaper])
  const [stack, setStack] = useState(() => ({
    base: { source: request, key: 0, ready: true } as Layer,
    next: null as Layer | null,
    serial: 0,
  }))
  const host = useRef<HTMLDivElement>(null)
  const { base, next } = stack
  const back = same(base.source, request)

  // A third choice during a blend follows the current pair. While a
  // renderer is still loading, replace it before committing the next paint.
  if (!next?.ready) {
    if (back && next) setStack({ ...stack, next: null })
    if (!back && (!next || !same(next.source, request))) {
      const key = stack.serial + 1
      const empty = request.type === "custom-image" && !request.image
      setStack({
        ...stack,
        next: { source: request, key, ready: empty },
        serial: key,
      })
    }
  }
  const ready = useCallback((key: number) => {
    setStack((state) =>
      state.next?.key === key && !state.next.ready
        ? { ...state, next: { ...state.next, ready: true } }
        : state
    )
  }, [])

  useLayoutEffect(() => {
    const el = host.current
    if (!next?.ready || !el) return
    const [from, to] = Array.from(el.children) as HTMLElement[]
    const initial = Number(getComputedStyle(to).opacity)
    const end = back ? 0 : 1
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    let settled = false
    const finish = () => {
      settled = true
      setStack((state) =>
        state.next?.key === next.key
          ? { ...state, base: back ? state.base : next, next: null }
          : state
      )
    }
    if (media.matches || Math.abs(initial - end) < 0.001) {
      finish()
      return
    }
    const timing: KeyframeAnimationOptions = {
      duration: 420 * Math.abs(end - initial),
      easing: "cubic-bezier(0.32, 0, 0.24, 1)",
      fill: "both",
    }
    const leaving = from.animate(
      [{ opacity: 1 - initial }, { opacity: 1 - end }],
      timing
    )
    const entering = to.animate(
      [{ opacity: initial }, { opacity: end }],
      timing
    )
    entering.onfinish = finish
    const motionChanged = () => {
      if (media.matches) finish()
    }
    media.addEventListener("change", motionChanged)
    return () => {
      media.removeEventListener("change", motionChanged)
      entering.onfinish = null
      // A reversal starts at the live mixture. Never reset either canvas.
      const opacity = settled ? end : Number(getComputedStyle(to).opacity)
      to.style.opacity = String(opacity)
      from.style.opacity = String(1 - opacity)
      leaving.cancel()
      entering.cancel()
    }
  }, [back, next])

  return (
    <div
      ref={host}
      className="absolute inset-0 isolate"
      data-background-blending={next?.ready || undefined}
    >
      {[base, ...(next ? [next] : [])].map((layer) => (
        <BackgroundLayer
          key={layer.key}
          layer={layer}
          pending={layer !== base}
          ready={ready}
          paint={children}
        />
      ))}
    </div>
  )
}
