import { memo, useCallback, useState, useSyncExternalStore } from "react"
import { BackgroundPreview } from "./BackgroundPreview"
import Grainient from "./Grainient"
import GradientWaves from "./GradientWaves"
import Iridescence from "./Iridescence"
import GhostFibers from "./GhostFibers"
import type { BackgroundRendererProps } from "./types"
import "./organic-background.css"

const motionQuery = "(prefers-reduced-motion: reduce)"
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(motionQuery)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}
const reduced = () => window.matchMedia(motionQuery).matches

export default memo(function OrganicBackground({
  type,
  colors,
  lightMode,
  paused,
  pointerStrength,
  intensity,
  initialTime,
  clockRef,
  onReady,
}: BackgroundRendererProps) {
  const reduceMotion = useSyncExternalStore(subscribe, reduced)
  const [unavailable, setUnavailable] = useState(false)
  const onUnavailable = useCallback(() => setUnavailable(true), [])
  if (unavailable)
    return <BackgroundPreview type={type} lightMode={lightMode} onReady={onReady} />
  const clock = {
    paused: paused || reduceMotion,
    initialTime,
    clockRef,
    onUnavailable,
    onReady,
  }
  const p = pointerStrength / 100
  const strength = { subtle: 0.51, soft: 0.72, vivid: 0.94 }[intensity]
  const [first = "#8254ed", second = "#d591cf", third = "#36c6c1"] = colors
  let scene
  switch (type) {
    case "grainient":
      scene = (
        <Grainient
          {...clock}
          colors={["#0c0f20", first, second, third]}
          lightMode={lightMode}
          bands={1.65}
          angle={48}
          silk={0.55}
          speed={0.62}
          grainAmount={0.09}
          interactive={p > 0}
          stir={p * 1.4}
          clickSwirl={p > 0}
          intro={false}
          dpr={1}
        />
      )
      break
    case "gradient-waves":
      scene = (
        <GradientWaves
          {...clock}
          lightMode={lightMode}
          horizonColor={first}
          waveColor={second}
          crestColor={third}
          sheen={0.3}
          speed={0.4}
          quality="medium"
          mouseInteraction={p > 0}
          parallaxStrength={p * 0.8}
          mouseStrength={p}
          swellOnClick={p > 0}
          intro={false}
          dpr={1}
        />
      )
      break
    case "iridescence":
      scene = (
        <Iridescence
          {...clock}
          color={first}
          speed={0.65}
          brightness={1.45}
          amplitude={p * 0.14}
          stir={p * 0.85}
          sheen={0.5}
          mouseReact={p > 0}
          clickSwirl={p > 0}
          resolution={0.75}
        />
      )
      break
    case "ghost-fibers":
      scene = (
        <GhostFibers
          {...clock}
          lightMode={lightMode}
          glowColor={first}
          secondaryColor={third}
          lineColor={second}
          threads={60}
          layers={2}
          particles={0.35}
          brightness={1.15}
          mouseInteraction={p > 0}
          mouseStrength={p}
          pulseOnClick={p > 0}
          intro={false}
          dpr={1}
        />
      )
      break
    default:
      return null
  }
  return (
    <div
      className="organic-background"
      style={{ opacity: strength * (lightMode ? 0.68 : 0.83) }}
    >
      {scene}
    </div>
  )
})
