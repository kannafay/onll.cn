import { memo, useCallback, useState } from "react"
import { BackgroundPreview } from "./BackgroundPreview"
import Particles from "./Particles"
import ShapeGrid from "./ShapeGrid"
import SideRays from "./SideRays"
import GridScan from "./GridScan"
import type { BackgroundRendererProps } from "./types"

function GeometryBackground({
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
  const level = { subtle: 0.46, soft: 0.7, vivid: 0.96 }[intensity]
  const pointer = pointerStrength / 100
  const [first = "#8a5cff", second = "#38bdf8", third = first] = colors
  const [failed, setFailed] = useState(false)
  const onUnavailable = useCallback(() => setFailed(true), [])
  const clock = { initialTime, clockRef, onReady, paused, intro: false, onUnavailable }
  if (failed) return <BackgroundPreview type={type} lightMode={lightMode} onReady={onReady} />

  switch (type) {
    case "particles":
      return (
        <Particles
          {...clock}
          particleColors={colors}
          lightMode={lightMode}
          particleCount={240}
          alphaParticles
          glow={0.55}
          twinkle={0.4}
          connections
          connectionDistance={100}
          particleBaseSize={104}
          opacity={level}
          moveParticlesOnHover={pointer > 0}
          particleHoverFactor={pointer * 1.4}
          clickBurst={pointer > 0}
          clickStrength={pointer}
          pixelRatio={1}
        />
      )
    case "shape-grid":
      return (
        <ShapeGrid
          {...clock}
          shape="square"
          direction="diagonal"
          speed={0.23}
          cellSize={46}
          tiltX={22}
          tiltY={-12}
          lineColor={second}
          lineWidth={0.75}
          hoverColor={third}
          hoverFillColor={first}
          rainbow
          trail={0.8}
          fillOpacity={0.29}
          radius={pointer * 2.5}
          glow={pointer * 0.8}
          clickCascade={pointer > 0}
          clickStrength={pointer}
          interactive={pointer > 0}
          opacity={level * (lightMode ? 0.55 : 0.64)}
          fade={0.64}
          dpr={1}
        />
      )
    case "side-rays":
      return (
        <SideRays
          {...clock}
          rayColor1={first}
          rayColor2={third}
          lightMode={lightMode}
          origin="top-right"
          spread={3}
          density={6}
          dust={0.18}
          followMouse={pointer > 0}
          mouseInfluence={pointer * 0.75}
          intensity={level * 2.3}
          maxDevicePixelRatio={1}
        />
      )
    case "grid-scan":
      return (
        <GridScan
          {...clock}
          linesColor={second}
          scanColor={third}
          lightMode={lightMode}
          parallax={pointer * 1.15}
          interactive={pointer > 0}
          clickEffect={pointer > 0 ? "ping" : "none"}
          clickStrength={pointer}
          glow={level * 0.7}
          shading={0.74}
          style={{ opacity: level * 0.84 }}
          dpr={1}
        />
      )
    default:
      return null
  }
}

export default memo(GeometryBackground)
