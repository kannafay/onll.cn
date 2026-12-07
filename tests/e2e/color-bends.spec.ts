import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.use({
  viewport: { width: 640, height: 480 },
  reducedMotion: "no-preference",
})

test("Color Bends follows the pointer, releases touch, and responds to live motion preferences", async ({
  page,
}) => {
  await page.addInitScript(
    ({ theme, keys }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
    },
    {
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "color-bends",
        pointerStrength: 100,
        auroraPaused: false,
      },
      keys: STORAGE_KEYS,
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  const canvas = page.locator("canvas")
  await expect
    .poll(() =>
      canvas.evaluate((el) =>
        Boolean(
          (el as HTMLCanvasElement)
            .getContext("webgl2")
            ?.getParameter(WebGL2RenderingContext.CURRENT_PROGRAM)
        )
      )
    )
    .toBe(true)
  const read = () =>
    canvas.evaluate((el) => {
      const gl = (el as HTMLCanvasElement).getContext("webgl2")!
      const program = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram
      const uniform = (name: string) =>
        gl.getUniform(program, gl.getUniformLocation(program, name)!)
      return {
        x: (uniform("uPointer") as Float32Array)[0],
        time: uniform("uTime") as number,
        bend: uniform("uMouseInfluence") as number,
        parallax: uniform("uParallax") as number,
      }
    })

  expect((await read()).bend).toBeGreaterThan(0)
  expect((await read()).parallax).toBeGreaterThan(0)
  await page.mouse.move(560, 100)
  await expect.poll(async () => (await read()).x).toBeGreaterThan(0.4)

  const finger = {
    pointerId: 7,
    pointerType: "touch",
    isPrimary: true,
    clientX: 60,
    clientY: 120,
  }
  for (const end of ["pointerup", "pointercancel"]) {
    await page.locator("main").dispatchEvent("pointermove", finger)
    await expect.poll(async () => (await read()).x).toBeLessThan(-0.4)
    await page.locator("main").dispatchEvent(end, finger)
    await expect.poll(async () => Math.abs((await read()).x)).toBeLessThan(0.02)
  }
  await page.mouse.move(530, 100)
  await expect.poll(async () => (await read()).x).toBeGreaterThan(0.4)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(async () => (await read()).x).toBe(0)
  const frozenTime = (await read()).time
  await page.mouse.move(60, 120)
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done()))
      )
  )
  expect((await read()).x).toBe(0)
  expect((await read()).time).toBe(frozenTime)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await expect.poll(async () => (await read()).time).toBeGreaterThan(frozenTime)
})
