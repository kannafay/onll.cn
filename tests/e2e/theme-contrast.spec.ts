import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

// Sample the rendered glass and wallpaper with the ink hidden, then composite
// the actual text color over each pixel. The CSS background alone is translucent.
async function expectReadable(page: Page, selectors: string[]) {
  const shot = await page.screenshot({
    scale: "css",
    style: `
      body *, body *::placeholder {
        -webkit-text-fill-color: transparent !important;
        text-shadow: none !important;
      }
      body svg { visibility: hidden !important; }
    `,
  })
  const ratios = await page.evaluate(
    async ({ png, selectors }) => {
      const image = new Image()
      image.src = "data:image/png;base64," + png
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!
      ctx.drawImage(image, 0, 0)
      function luminance(x: number, y: number) {
        const rgb = ctx.getImageData(x, y, 1, 1).data
        return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
          const c = rgb[index] / 255
          return (
            sum +
            weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          )
        }, 0)
      }
      return selectors.map((selector) => {
        const [target, pseudo] = selector.split("::")
        const el = document.querySelector(target)!
        const box = el.getBoundingClientRect()
        const y = Math.floor(box.top + box.height / 2)
        if (!box.width || !box.height || y < 0 || y >= canvas.height) {
          throw new Error("Missing visible text for " + selector)
        }
        ctx.fillStyle = getComputedStyle(
          el,
          pseudo ? "::" + pseudo : null
        ).color
        const samples = [0.15, 0.5, 0.85].map((fraction) => {
          const x = Math.floor(box.left + box.width * fraction)
          const bg = luminance(x, y)
          ctx.fillRect(x, y, 1, 1)
          const ink = luminance(x, y)
          return (Math.max(bg, ink) + 0.05) / (Math.min(bg, ink) + 0.05)
        })
        return Math.min(...samples)
      })
    },
    { png: shot.toString("base64"), selectors }
  )
  ratios.forEach((ratio, i) =>
    expect(ratio, selectors[i]).toBeGreaterThanOrEqual(4.5)
  )
}

test.use({ viewport: { width: 1232, height: 778 } })

for (const mode of ["light", "dark"] as const) {
  test(`${mode} 反差壁纸下的首页和表单文字保持可读`, async ({ page }) => {
    await page.addInitScript(
      ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
      {
        key: STORAGE_KEYS.theme,
        theme: {
          ...DEFAULT_THEME,
          mode,
          modePreference: mode,
          auroraPaused: true,
        },
      }
    )
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await page.locator('[data-intro-phase="done"]').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.locator("[data-intro-stage]").evaluate((stage, mode) => {
      const wall = document.createElement("div")
      wall.style.cssText =
        "position:absolute;inset:0;background:" +
        (mode === "light" ? "black" : "white")
      stage.append(wall)
    }, mode)
    const date = '[data-intro="clock-meta"] span:first-child'
    await expectReadable(page, [
      date,
      ".bookmark-card-copy > :last-child",
      "kbd.toolbar-secondary-label",
    ])
    await page.getByRole("button", { name: "添加书签", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "添加书签" })
    await expect(dialog).toHaveAttribute("data-state", "open")
    await expectReadable(page, [
      "#bm-url::placeholder",
      "#bm-desc::placeholder",
      "#bm-group-value",
    ])
    await dialog.getByRole("button", { name: "添加书签", exact: true }).click()
    await expect(page.locator("#bm-url-error")).toBeVisible()
    await expectReadable(page, ["#bm-url-error"])
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await page.locator("footer").scrollIntoViewIfNeeded()
    await expectReadable(page, ["footer a"])
    await page
      .locator(".startpage-scroll-viewport")
      .evaluate((el) => (el.scrollTop = 0))
    await page.setViewportSize({ width: 844, height: 390 })
    await expectReadable(page, [date])
  })
}

test("跟随系统时，已打开的外观面板同步更新选中图标和原生控件配色", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto("/")
  await page.getByRole("button", { name: "切换外观模式" }).click()
  const system = page.getByRole("tab", { name: "系统", exact: true })
  await system.click()
  const icon = system.locator("svg")
  await expect(system).toHaveCSS("color-scheme", "light")
  const light = await icon.evaluate((el) => getComputedStyle(el).color)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(system).toHaveCSS("color-scheme", "dark")
  await expect(icon).not.toHaveCSS("color", light)
  await page.emulateMedia({ colorScheme: "light" })
  await expect(icon).toHaveCSS("color", light)
})
