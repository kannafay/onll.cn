import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.use({
  viewport: { width: 800, height: 650 },
  hasTouch: true,
  reducedMotion: "no-preference",
})

test("ASCII 字符对移动、点击和轻触产生扰动，并响应系统的动态效果设置", async ({
  page,
}) => {
  await page.addInitScript(
    ({ theme, keys }) => {
      localStorage.setItem(
        keys.theme,
        JSON.stringify({
          ...theme,
          backgroundType: "gradient-ascii",
          auroraIntensity: "subtle",
        })
      )

      // Capture the field program, so assertions read the input actually used by
      // the shader independently of the constantly moving gradient underneath.
      const proto = WebGL2RenderingContext.prototype
      const locate = proto.getUniformLocation
      proto.getUniformLocation = function (program, name) {
        const result = locate.call(this, program, name)
        if (name === "uClicks" && result) {
          const clickMode = locate.call(this, program, "uClickEffect")!
          const trail = locate.call(this, program, "uTrail")!
          const clock = locate.call(this, program, "uTime")!
          Object.assign(window, {
            asciiInput: () => ({
              wave: this.getUniform(program, result)[3] as number,
              mode: this.getUniform(program, clickMode) as number,
              trail: this.getUniform(program, trail)[2] as number,
              time: this.getUniform(program, clock) as number,
            }),
          })
        }
        return result
      }
    },
    { theme: DEFAULT_THEME, keys: STORAGE_KEYS }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  const probe = () =>
    page.evaluate(() =>
      (
        window as Window & {
          asciiInput?: () => {
            wave: number
            mode: number
            trail: number
            time: number
          }
        }
      ).asciiInput?.()
    )
  await expect.poll(async () => (await probe())?.mode).toBe(1)
  await expect(page.locator("canvas").locator("..")).toHaveCSS(
    "opacity",
    "0.68"
  )
  await page.mouse.move(50, 160)
  await expect.poll(async () => (await probe())?.trail).toBeGreaterThan(0)
  await page.mouse.click(50, 160)
  await expect.poll(async () => (await probe())?.wave).toBeGreaterThan(0)
  await expect.poll(async () => (await probe())?.wave).toBe(0)
  await page.touchscreen.tap(50, 160)
  await expect.poll(async () => (await probe())?.wave).toBeGreaterThan(0)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(async () => (await probe())?.wave).toBe(0)
  await page.touchscreen.tap(50, 160)
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done()))
      )
  )
  expect((await probe())?.wave).toBe(0)
  const frozenTime = (await probe())!.time
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await expect
    .poll(async () => (await probe())?.time)
    .toBeGreaterThan(frozenTime)
  await page.mouse.click(50, 160)
  await expect.poll(async () => (await probe())?.wave).toBeGreaterThan(0)

  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const settings = page.getByRole("dialog", { name: "背景与主题" })
  await settings.getByRole("button", { name: "流动中" }).click()
  await expect.poll(async () => (await probe())?.wave).toBe(0)
  await page.mouse.click(50, 160)
  await expect(settings).toHaveCount(0)
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await settings.getByRole("button", { name: "已暂停" }).click()
  await expect(settings.getByRole("button", { name: "流动中" })).toBeVisible()
  expect((await probe())?.wave).toBe(0)
  await settings.getByRole("tab", { name: "关闭", exact: true }).click()
  await expect.poll(async () => (await probe())?.mode).toBe(0)
})
