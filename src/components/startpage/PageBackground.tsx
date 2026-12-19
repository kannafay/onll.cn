import Aurora from "@/components/Aurora"
import ColorBends from "@/components/ColorBends"
import DotGrid from "@/components/DotGrid"
import GradientASCII from "@/components/GradientASCII"
import GalleryBackground from "@/components/backgrounds/GalleryBackground"
import { CustomWallpaperLayer } from "@/components/startpage/CustomWallpaperLayer"
import {
  BACKGROUND_COLOR_PRESETS,
  DEFAULT_THEME,
  getActiveBackgroundPreset,
  getActiveBackgroundType,
  isGalleryBackground,
} from "@/data/presets"
import { normalizeCustomBackground } from "@/lib/customBackground"
import type {
  AuroraIntensity,
  BackgroundType,
  ThemeSettings,
} from "@/types/startpage"
import { BackgroundSwitcher } from "./BackgroundSwitcher"

const BACKGROUND_INTENSITY_CONFIG: Record<
  AuroraIntensity,
  {
    colorBends: {
      darkIntensity: number
      lightIntensity: number
      opacity: number
    }
    aurora: {
      darkBrightness: number
      lightBrightness: number
      height: number
      opacity: number
      glow: number
    }
    dotGrid: {
      darkOpacity: number
      lightOpacity: number
      glow: number
      ambientWave: number
    }
    gradientAscii: {
      glyphOpacity: number
      gradientOpacity: number
      glow: number
      layerOpacity: number
    }
    ambientGlow: {
      darkOpacity: number
      lightOpacity: number
    }
  }
> = {
  subtle: {
    colorBends: { darkIntensity: 0.62, lightIntensity: 0.68, opacity: 0.54 },
    aurora: {
      darkBrightness: 0.42,
      lightBrightness: 0.48,
      height: 0.34,
      opacity: 0.62,
      glow: 0.36,
    },
    dotGrid: {
      darkOpacity: 0.42,
      lightOpacity: 0.36,
      glow: 0.28,
      ambientWave: 0.16,
    },
    gradientAscii: {
      glyphOpacity: 0.54,
      gradientOpacity: 0.14,
      glow: 0.22,
      layerOpacity: 0.68,
    },
    ambientGlow: { darkOpacity: 0.18, lightOpacity: 0.16 },
  },
  soft: {
    colorBends: { darkIntensity: 0.96, lightIntensity: 0.9, opacity: 0.76 },
    aurora: {
      darkBrightness: 0.66,
      lightBrightness: 0.68,
      height: 0.44,
      opacity: 0.78,
      glow: 0.5,
    },
    dotGrid: {
      darkOpacity: 0.68,
      lightOpacity: 0.56,
      glow: 0.48,
      ambientWave: 0.28,
    },
    gradientAscii: {
      glyphOpacity: 0.76,
      gradientOpacity: 0.24,
      glow: 0.42,
      layerOpacity: 0.86,
    },
    ambientGlow: { darkOpacity: 0.26, lightOpacity: 0.23 },
  },
  vivid: {
    colorBends: { darkIntensity: 1.36, lightIntensity: 1.14, opacity: 0.94 },
    aurora: {
      darkBrightness: 0.94,
      lightBrightness: 0.9,
      height: 0.56,
      opacity: 0.92,
      glow: 0.66,
    },
    dotGrid: {
      darkOpacity: 0.92,
      lightOpacity: 0.78,
      glow: 0.76,
      ambientWave: 0.42,
    },
    gradientAscii: {
      glyphOpacity: 0.96,
      gradientOpacity: 0.38,
      glow: 0.68,
      layerOpacity: 1,
    },
    ambientGlow: { darkOpacity: 0.36, lightOpacity: 0.3 },
  },
}

interface Props {
  theme: ThemeSettings
  customBgImage: string | null
  backgroundClocks: Record<BackgroundType, { current: number }>
}

export function PageBackground({
  theme,
  customBgImage,
  backgroundClocks,
}: Props) {
  const activePreset = getActiveBackgroundPreset(theme)
  const bgIntensity =
    BACKGROUND_INTENSITY_CONFIG[theme.auroraIntensity] ??
    BACKGROUND_INTENSITY_CONFIG[DEFAULT_THEME.auroraIntensity]
  const pointerStrength = Math.min(
    100,
    Math.max(
      0,
      Math.round(theme.pointerStrength ?? DEFAULT_THEME.pointerStrength)
    )
  )
  const pointerFactor = pointerStrength / 55
  const pointerEnabled = pointerStrength > 0
  const customBgSettings = normalizeCustomBackground(theme.customBackground)
  const activeStops =
    theme.mode === "dark" ? activePreset.darkStops : activePreset.lightStops

  return (
    <>
      <div data-intro="bg-glow" className="absolute inset-0">
        {BACKGROUND_COLOR_PRESETS.map((preset) => {
          const stops =
            theme.mode === "dark" ? preset.darkStops : preset.lightStops
          const isActive = preset.id === activePreset.id
          const cLeft = stops[0]
          const cRight = stops[2] ?? stops[1] ?? stops[0]
          return (
            <div
              key={preset.id}
              data-theme-fade
              className="absolute inset-0 transition-opacity duration-1000 ease-out"
              style={{
                opacity: isActive
                  ? theme.mode === "dark"
                    ? bgIntensity.ambientGlow.darkOpacity
                    : bgIntensity.ambientGlow.lightOpacity
                  : 0,
                background: `radial-gradient(ellipse 95% 52% at 24% -8%, ${cLeft} 0%, transparent 62%), radial-gradient(ellipse 85% 48% at 78% -6%, ${cRight} 0%, transparent 60%)`,
              }}
            />
          )
        })}
      </div>
      <BackgroundSwitcher
        type={getActiveBackgroundType(theme)}
        image={customBgImage}
      >
        {({ type: backgroundType, image }, onReady) => {
          if (backgroundType === "color-bends")
            return (
              <ColorBends
                onReady={onReady}
                colors={activeStops}
                rotation={38}
                autoRotate={1.4}
                speed={0.18}
                initialTime={theme.pausedTime?.["color-bends"] ?? 6}
                clockRef={backgroundClocks["color-bends"]}
                scale={1.08}
                frequency={1.05}
                warpStrength={1}
                mouseInfluence={0.32 * pointerFactor}
                parallax={0.2 * pointerFactor}
                noise={0.04}
                iterations={2}
                bandWidth={5.5}
                intensity={
                  theme.mode === "dark"
                    ? bgIntensity.colorBends.darkIntensity
                    : bgIntensity.colorBends.lightIntensity
                }
                opacity={bgIntensity.colorBends.opacity}
                lightMode={theme.mode === "light"}
                paused={theme.auroraPaused}
                transparent
                dpr={1}
              />
            )
          if (backgroundType === "aurora")
            return (
              <Aurora
                onReady={onReady}
                colorStops={activeStops}
                amplitude={0.82}
                blend={0.65}
                speed={0.45}
                initialTime={theme.pausedTime?.aurora ?? 0}
                clockRef={backgroundClocks.aurora}
                height={bgIntensity.aurora.height}
                layers={2}
                glow={bgIntensity.aurora.glow}
                opacity={bgIntensity.aurora.opacity}
                brightness={
                  theme.mode === "dark"
                    ? bgIntensity.aurora.darkBrightness
                    : bgIntensity.aurora.lightBrightness
                }
                lightMode={theme.mode === "light"}
                paused={theme.auroraPaused}
                intro={false}
                dpr={1}
                mouseInteraction={pointerEnabled}
                mouseStrength={0.72 * pointerFactor}
              />
            )
          if (backgroundType === "dot-grid")
            return (
              <DotGrid
                onReady={onReady}
                lightMode={theme.mode === "light"}
                dotSize={4.2}
                gap={24}
                baseColor={
                  theme.mode === "dark"
                    ? activePreset.dotDarkBase
                    : activePreset.dotLightBase
                }
                activeColor={activePreset.spotlight}
                proximity={85 + 50 * pointerFactor}
                strength={0.58 * pointerFactor}
                bounce={0.52}
                tension={0.38}
                returnDuration={0.95}
                swell={0.62 * Math.min(1.8, 0.25 + 0.75 * pointerFactor)}
                stretch={0.38 * Math.min(1.8, 0.25 + 0.75 * pointerFactor)}
                glow={bgIntensity.dotGrid.glow}
                fade={0.35}
                opacity={
                  theme.mode === "dark"
                    ? bgIntensity.dotGrid.darkOpacity
                    : bgIntensity.dotGrid.lightOpacity
                }
                ambientWave={bgIntensity.dotGrid.ambientWave}
                initialTime={theme.pausedTime?.["dot-grid"] ?? 0}
                clockRef={backgroundClocks["dot-grid"]}
                intro={false}
                mouseInteraction={pointerEnabled}
                clickShock={pointerEnabled}
                shockStrength={3 * pointerFactor}
                paused={theme.auroraPaused}
                dpr={1}
              />
            )
          if (backgroundType === "gradient-ascii")
            return (
              <GradientASCII
                onReady={onReady}
                className="transition-opacity duration-[400ms] motion-reduce:transition-none"
                style={{ opacity: bgIntensity.gradientAscii.layerOpacity }}
                colors={activeStops}
                shape="horizon"
                cellSize={18}
                density={0.78}
                glyphOpacity={
                  theme.mode === "light"
                    ? bgIntensity.gradientAscii.glyphOpacity * 0.62
                    : bgIntensity.gradientAscii.glyphOpacity
                }
                glow={bgIntensity.gradientAscii.glow}
                gradientOpacity={bgIntensity.gradientAscii.gradientOpacity}
                depthOfField={0.35}
                flicker={0.12}
                softness={0.55}
                scale={1.08}
                flow={0.85}
                speed={0.42}
                grain={0.05}
                mouseInteraction={pointerEnabled}
                scrambleRadius={0.055 + 0.08 * pointerFactor}
                clickEffect={pointerEnabled ? "wave" : "none"}
                intro={false}
                lightMode={theme.mode === "light"}
                paused={theme.auroraPaused}
                initialTime={theme.pausedTime?.["gradient-ascii"] ?? 0}
                clockRef={backgroundClocks["gradient-ascii"]}
                dpr={1}
              />
            )
          if (isGalleryBackground(backgroundType))
            return (
              <GalleryBackground
                onReady={onReady}
                type={backgroundType}
                colors={activeStops}
                accentColor={activePreset.spotlight}
                lightMode={theme.mode === "light"}
                paused={theme.auroraPaused}
                pointerStrength={pointerStrength}
                intensity={
                  theme.auroraIntensity ?? DEFAULT_THEME.auroraIntensity
                }
                initialTime={theme.pausedTime?.[backgroundType] ?? 0}
                clockRef={backgroundClocks[backgroundType]}
              />
            )
          if (backgroundType === "custom-image" && image)
            return (
              <>
                <CustomWallpaperLayer
                  onReady={onReady}
                  imageDataUrl={image}
                  settings={customBgSettings}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 transition-colors duration-300"
                  style={{
                    backgroundColor:
                      theme.mode === "dark"
                        ? `rgba(6, 8, 15, ${customBgSettings.overlay / 100})`
                        : `rgba(238, 242, 248, ${customBgSettings.overlay / 100})`,
                    backdropFilter:
                      customBgSettings.blur > 0
                        ? `blur(${customBgSettings.blur}px)`
                        : undefined,
                    WebkitBackdropFilter:
                      customBgSettings.blur > 0
                        ? `blur(${customBgSettings.blur}px)`
                        : undefined,
                  }}
                />
              </>
            )
          return null
        }}
      </BackgroundSwitcher>
    </>
  )
}
