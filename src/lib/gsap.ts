import gsap from "gsap"
import { useGSAP } from "@gsap/react"
import { CustomEase } from "gsap/CustomEase"

gsap.registerPlugin(useGSAP, CustomEase)

/**
 * Silky expo-out with subtle frictionless deceleration for general UI slides.
 */
export const EASE_AURORA_EXPO = CustomEase.create(
  "auroraExpo",
  "M0,0 C0.08,0.68 0.22,0.98 0.52,1 0.76,1 0.88,1 1,1"
)

/**
 * Weighty physical inertia: brisk initial impulse with silky monotonic
 * deceleration and zero tail undershoot/wiggle.
 */
export const EASE_AURORA_INERTIA = CustomEase.create(
  "auroraInertia",
  "M0,0 C0.12,0.72 0.28,0.98 0.56,1 0.78,1 0.9,1 1,1"
)

/**
 * Liquid glass expand: energetic burst with delicate ~3% single bloom
 * that settles strictly monotonically from above (zero secondary dip/jitter).
 */
export const EASE_ISLAND_EXPAND = CustomEase.create(
  "islandExpand",
  "M0,0 C0.08,0.62 0.2,1.038 0.46,1.018 0.68,1.003 0.85,1 1,1"
)

/**
 * Underdamped Apple-spring open curve (C1-smooth): brisk launch, ~15% inertial
 * carry past rest (~6.5px on 44px travel), gentle ~2.5% rebound, velvet settle.
 */
export const EASE_FLUID_OPEN = CustomEase.create(
  "fluidOpen",
  "M0,0 C0.12,0.68 0.22,1.15 0.38,1.15 0.5,1.15 0.58,0.975 0.7,0.975 0.8,0.975 0.88,1.004 1,1"
)

// Ease into the same 400 ms expansion after clearing adjacent toolbar buttons.
export const EASE_POPOVER_GROW = CustomEase.create(
  "popoverGrow",
  "M0,0 C0.08,0 0.12,0.005 0.16,0.06 0.27,0.21 0.24,0.98 0.52,1 0.76,1 0.88,1 1,1"
)

/**
 * High-momentum suction into the pill dock: strong mid-flight acceleration
 * and smooth brake strictly <= 1.0 so height never crushes or clips text.
 */
export const EASE_ISLAND_SUCTION = CustomEase.create(
  "islandSuction",
  "M0,0 C0.32,0.02 0.18,0.95 0.56,1 0.78,1 0.9,1 1,1"
)

/**
 * Symmetric magnetic dock latch (C1-smooth): high-momentum upward pull-in,
 * ~15% inertial carry past dock (~6.5px), soft ~2.5% click back into rest.
 */
export const EASE_DOCK_LATCH = CustomEase.create(
  "dockLatch",
  "M0,0 C0.22,0.06 0.24,1.15 0.42,1.15 0.54,1.15 0.62,0.975 0.74,0.975 0.83,0.975 0.9,1.003 1,1"
)

export { gsap, useGSAP }
