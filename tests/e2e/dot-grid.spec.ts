import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.use({
  viewport: { width: 800, height: 650 },
  hasTouch: true,
  reducedMotion: "no-preference",
})

async function observeGrid(page: Page, pointerStrength = 100, paused = false) {
  await page.addInitScript(
    ({ theme, keys }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
    },
    {
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "dot-grid",
        pointerStrength,
        auroraPaused: paused,
      },
      keys: STORAGE_KEYS,
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  const canvas = page.locator("canvas")
  await expect
    .poll(() =>
      canvas.evaluate((c) => {
        const gl = (c as HTMLCanvasElement).getContext("webgl2")
        return Boolean(gl?.getParameter(gl.ARRAY_BUFFER_BINDING))
      })
    )
    .toBe(true)
  return canvas.evaluateHandle((c) => {
    // Inspect the positions actually sent to WebGL. Ambient tint and hover
    // glow can change pixels even when every dot is perfectly stationary.
    const gl = (c as HTMLCanvasElement).getContext("webgl2")!
    const bytes = gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE)
    const rest = new Float32Array(bytes / 4)
    const current = new Float32Array(rest.length)
    gl.getBufferSubData(gl.ARRAY_BUFFER, 0, rest)
    const sample = { peak: 0, current: 0, frames: 0 }
    const frame = () => {
      gl.getBufferSubData(gl.ARRAY_BUFFER, 0, current)
      let displacement = 0
      for (let i = 0; i < rest.length; i += 6) {
        displacement = Math.max(
          displacement,
          Math.hypot(current[i] - rest[i], current[i + 1] - rest[i + 1])
        )
      }
      sample.current = displacement
      sample.peak = Math.max(sample.peak, displacement)
      sample.frames++
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    return sample
  })
}

test("Dot Grid responds to a mouse click and touch tap, settles, and respects reduced motion", async ({
  page,
}) => {
  const grid = await observeGrid(page)
  for (const input of ["mouse", "touch"]) {
    await grid.evaluate((s) => {
      s.peak = 0
    })
    if (input === "mouse") await page.mouse.click(50, 160)
    else await page.touchscreen.tap(50, 160)
    await expect.poll(() => grid.evaluate((s) => s.peak)).toBeGreaterThan(6)
    await expect.poll(() => grid.evaluate((s) => s.current)).toBeLessThan(0.1)
  }
  await page.emulateMedia({ reducedMotion: "reduce" })
  await grid.evaluate((s) => {
    s.peak = 0
    s.frames = 0
  })
  await page.touchscreen.tap(50, 160)
  await expect.poll(() => grid.evaluate((s) => s.frames)).toBeGreaterThan(8)
  expect(await grid.evaluate((s) => s.peak)).toBeLessThan(0.2)
})

for (const [mode, strength, paused] of [
  ["disabled", 0, false],
  ["paused", 100, true],
] as const) {
  test(`Dot Grid stays still when ${mode}`, async ({ page }) => {
    const grid = await observeGrid(page, strength, paused)
    await page.mouse.click(50, 160)
    const start = await grid.evaluate((s) => s.frames)
    await expect
      .poll(() => grid.evaluate((s) => s.frames))
      .toBeGreaterThan(start + 8)
    expect(await grid.evaluate((s) => s.peak)).toBe(0)
  })
}
