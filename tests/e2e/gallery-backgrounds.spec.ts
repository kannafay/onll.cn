import { expect, test } from "@playwright/test"
import {
  BACKGROUND_STYLES,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"
import { GALLERY_BACKGROUND_IDS } from "../../src/types/startpage"

test.use({ viewport: { width: 720, height: 520 } })

for (const id of GALLERY_BACKGROUND_IDS) {
  test(`${id} produces a visible scene and keeps its paused selection on reload`, async ({
    page,
  }) => {
    const failures: string[] = []
    page.on("pageerror", (err) => failures.push(err.message))
    await page.addInitScript(
      ({ keys, theme, id }) => {
        if (!localStorage.getItem(keys.theme)) {
          localStorage.setItem(
            keys.theme,
            JSON.stringify({ ...theme, backgroundType: id })
          )
          localStorage.setItem(keys.introSeen, "1")
        }
      },
      { keys: STORAGE_KEYS, theme: DEFAULT_THEME, id }
    )
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const scene = page.locator(`[data-background="${id}"] canvas`)
    await expect(scene).toHaveCount(1)
    // Sample the actual canvas before compositing. A missing shader can leave
    // the app's ambient background visible while its canvas stays transparent.
    await expect
      .poll(
        () =>
          scene.evaluate(async (canvas: HTMLCanvasElement) => {
            await new Promise(requestAnimationFrame)
            const thumbnail = document.createElement("canvas")
            thumbnail.width = 96
            thumbnail.height = 64
            const ctx = thumbnail.getContext("2d")!
            ctx.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height)
            const { data } = ctx.getImageData(
              0,
              0,
              thumbnail.width,
              thumbnail.height
            )
            let min = Infinity,
              max = 0
            for (let i = 0; i < data.length; i += 4) {
              const level =
                (Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3]) /
                255
              min = Math.min(min, level)
              max = Math.max(max, level)
            }
            return max - min
          }),
        { timeout: 15_000 }
      )
      .toBeGreaterThan(5)

    await page.getByRole("button", { name: "背景主题与备份设置" }).click()
    const dialog = page.getByRole("dialog", { name: "背景与主题" })
    await dialog.getByRole("button", { name: /流动中/ }).click()
    const stored = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)!),
        STORAGE_KEYS.theme
      )
    await expect
      .poll(async () => (await stored()).pausedTime?.[id])
      .toBeGreaterThan(0)
    await page.reload({ waitUntil: "domcontentloaded" })
    await expect(scene).toHaveCount(1)
    await page.getByRole("button", { name: "背景主题与备份设置" }).click()
    const label = BACKGROUND_STYLES.find((s) => s.id === id)!.name
    await expect(
      dialog.getByRole("button", { name: label, exact: true })
    ).toHaveAttribute("aria-pressed", "true")
    await expect(dialog.getByRole("button", { name: /已暂停/ })).toBeVisible()
    expect(failures).toEqual([])
  })
}

test("从命令面板选择背景后，轮播打开在它所在的一页", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const palette = page.getByRole("dialog", { name: "全局命令面板" })
  await palette.getByRole("combobox").fill("Ghost Fibers")
  await palette.getByRole("option", { name: /^切换背景：Ghost Fibers/ }).click()
  await expect(
    page.locator('[data-background="ghost-fibers"] canvas')
  ).toBeVisible()
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const selected = page
    .getByRole("toolbar", { name: "背景风格" })
    .getByRole("button", { name: "Ghost Fibers", exact: true })
  await expect(selected).toHaveAttribute("aria-pressed", "true")
  await expect(selected).toBeInViewport()
})

test("every new background remains selectable when its renderer is unavailable", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.addInitScript((key) => {
    localStorage.setItem(key, "1")
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, canvas, args) {
        const stage = canvas.closest("[data-background]")
        if (stage && (args[0] === "webgl2" || args[0] === "2d")) {
          document.documentElement.dataset.unavailable =
            stage.dataset.background
          return null
        }
        return Reflect.apply(target, canvas, args)
      },
    })
  }, STORAGE_KEYS.introSeen)
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const picker = page.getByRole("toolbar", { name: "背景风格" })
  for (const id of GALLERY_BACKGROUND_IDS) {
    const index = BACKGROUND_STYLES.findIndex((style) => style.id === id)
    await page
      .getByRole("button", {
        name: `第 ${Math.floor(index / 4) + 1} 页`,
        exact: true,
      })
      .click()
    await picker.locator(`[data-background-option="${id}"]`).click()
    await expect(page.locator("html")).toHaveAttribute("data-unavailable", id)
    const stage = page.locator(`[data-background="${id}"]`)
    const fallback = stage.locator("img")
    await expect(fallback).toBeVisible()
    await expect(fallback).toHaveAttribute("src", new RegExp(`/${id}\\.webp$`))
    await expect
      .poll(() =>
        fallback.evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0)
  }
  expect(errors).toEqual([])
})
