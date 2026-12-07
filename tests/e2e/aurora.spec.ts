import { expect, test, type Locator } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

function sampleAurora(canvas: Locator) {
  return canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext("webgl2")
    const program = gl?.getParameter(gl.CURRENT_PROGRAM)
    if (!gl || !program) return null
    return {
      time: gl.getUniform(
        program,
        gl.getUniformLocation(program, "uTime")
      ) as number,
      reach: (
        gl.getUniform(
          program,
          gl.getUniformLocation(program, "uPointer")
        ) as Float32Array
      )[2],
    }
  })
}

test("Aurora follows the pointer and stops drawing on a live reduced-motion change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 650 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(
    ({ theme, keys }) => {
      localStorage.setItem(
        keys.theme,
        JSON.stringify({ ...theme, backgroundType: "aurora" })
      )
    },
    { theme: DEFAULT_THEME, keys: STORAGE_KEYS }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  const canvas = page.locator("canvas")
  await expect
    .poll(async () => (await sampleAurora(canvas))?.time ?? 0)
    .toBeGreaterThan(0)
  await page.mouse.move(140, 100)
  await expect
    .poll(async () => (await sampleAurora(canvas))?.reach ?? 0)
    .toBeGreaterThan(0.1)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(async () => (await sampleAurora(canvas))?.reach).toBe(0)
  const frozen = (await sampleAurora(canvas))!.time
  const draws = await canvas.evaluate(async (el: HTMLCanvasElement) => {
    const gl = el.getContext("webgl2")!
    const draw = gl.drawArrays
    let count = 0
    gl.drawArrays = (...args) => {
      count++
      draw.apply(gl, args)
    }
    try {
      for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
      return count
    } finally {
      gl.drawArrays = draw
    }
  })
  expect(draws).toBeLessThan(3)
  expect((await sampleAurora(canvas))!.time).toBe(frozen)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await expect
    .poll(async () => (await sampleAurora(canvas))?.time ?? 0)
    .toBeGreaterThan(frozen)
})
