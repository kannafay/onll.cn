import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.describe.configure({ timeout: 60_000 })

async function open(page: Page, mode: "dark" | "light") {
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.addInitScript(
    ({ key, theme, mode }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          ...theme,
          mode,
          modePreference: mode,
          pointerStrength: 0,
          auroraPaused: true,
        })
      ),
    { key: STORAGE_KEYS.theme, theme: DEFAULT_THEME, mode }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
}

for (const mode of ["dark", "light"] as const) {
  test(`${mode} 顶栏按钮和 GitHub 链接共享跟随光斑与颜色过渡`, async ({ page }) => {
    await open(page, mode)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const nav = page.getByRole("navigation", { name: "顶部工具栏" })
    const repo = nav.getByRole("link", { name: "ONLL 的 GitHub 仓库" })
    const controls = nav.getByRole("button").or(repo)
    await expect(controls).toHaveCount(6)
    for (const button of await controls.all()) {
      await page.mouse.move(500, 220)
      const colors = await button.evaluateHandle((el) => {
        // Pause the actual CSS color transition and measure its real interpolated
        // values. A hover that switches immediately can't produce this sample.
        const stat = { initial: "", middle: "", end: "" }
        const watch = (event: TransitionEvent) => {
          if (
            event.target !== el ||
            event.propertyName !== "color" ||
            !el.matches(":hover")
          )
            return
          const animation = el
            .getAnimations()
            .find((a) => (a as CSSTransition).transitionProperty === "color")
          if (!animation?.effect) return
          el.removeEventListener("transitionrun", watch)
          const duration = Number(animation.effect.getTiming().duration)
          animation.pause()
          animation.currentTime = 0
          stat.initial = getComputedStyle(el).color
          animation.currentTime = duration / 2
          stat.middle = getComputedStyle(el).color
          animation.finish()
          stat.end = getComputedStyle(el).color
        }
        el.addEventListener("transitionrun", watch)
        return stat
      })
      const box = (await button.boundingBox())!
      const fill = button.locator(':scope > [data-spotlight-layer="fill"]')
      const edge = button.locator(':scope > [data-spotlight-layer="edge"]')
      for (const x of [9, Math.floor(box.width - 10)]) {
        await page.mouse.move(box.x + x, box.y + 14)
        await expect
          .poll(() =>
            fill.evaluate((node) => {
              const g = (node as HTMLElement).style.backgroundImage
              return Number(/at ([-\d.]+)px/.exec(g)?.[1] ?? NaN)
            })
          )
          .toBeCloseTo(x, 0)
      }
      await expect
        .poll(() => edge.evaluate((el) => Number(getComputedStyle(el).opacity)))
        .toBeGreaterThan(0.25)
      await expect.poll(() => colors.evaluate((c) => c.end)).not.toBe("")
      const { initial, middle, end } = await colors.jsonValue()
      expect(new Set([initial, middle, end]).size).toBe(3)
      await colors.dispose()
    }

    // Check the material actually paints the light above its glass with text
    // and hover tint left in place. Inline DOM styles alone cannot prove this.
    const command = nav.getByRole("button", { name: "打开命令面板" })
    await command.hover()
    const lit = await command.screenshot()
    const hide = await page.addStyleTag({
      content:
        ".glass-pill > [data-spotlight-layer] { visibility: hidden !important }",
    })
    const unlit = await command.screenshot()
    await hide.evaluate((el) => el.remove())
    const delta = await page.evaluate(
      async ([a, b]) => {
        async function pixels(src: string) {
          const image = new Image()
          image.src = "data:image/png;base64," + src
          await image.decode()
          const canvas = document.createElement("canvas")
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const ctx = canvas.getContext("2d")!
          ctx.drawImage(image, 0, 0)
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data
        }
        const [first, second] = await Promise.all([a, b].map(pixels))
        return (
          first.reduce((sum, v, i) => sum + Math.abs(v - second[i]), 0) /
          first.length
        )
      },
      [lit, unlit].map((p) => p.toString("base64"))
    )
    expect(delta).toBeGreaterThan(1)
  })
}

test("顶栏 GitHub 链接可通过键盘在新标签页打开项目仓库", async ({ page, context }) => {
  const url = "https://github.com/kannafay/onll.cn"
  await context.route(url, (route) => route.fulfill({ contentType: "text/html", body: "ONLL" }))
  await open(page, "dark")
  const nav = page.getByRole("navigation", { name: "顶部工具栏" })
  const repo = nav.getByRole("link", { name: "ONLL 的 GitHub 仓库" })
  await nav.getByRole("button", { name: "背景主题与备份设置" }).focus()
  await page.keyboard.press("Tab")
  await expect(repo).toBeFocused()
  await expect(page.getByRole("tooltip", { name: "在 GitHub 查看源码" })).toBeVisible()
  const popup = page.waitForEvent("popup")
  await page.keyboard.press("Enter")
  const tab = await popup
  await expect(tab).toHaveURL(url)
  expect(await tab.evaluate(() => window.opener === null)).toBe(true)
  await tab.close()
})

test("键盘聚焦时光斑居中，打开和收回沿用同一个按钮", async ({ page }) => {
  await open(page, "dark")
  const nav = page.getByRole("navigation", { name: "顶部工具栏" })
  const command = nav.getByRole("button", { name: "打开命令面板" })
  await nav.getByRole("button", { name: "打开便签待办" }).focus()
  await page.keyboard.press("Shift+Tab")
  await expect(command).toBeFocused()
  const origin = await command.elementHandle()
  const bounds = (await command.boundingBox())!
  const fill = command.locator(':scope > [data-spotlight-layer="fill"]')
  await expect
    .poll(() =>
      fill
        .evaluate(
          (el) =>
            /at ([-\d.]+)px/.exec(
              (el as HTMLElement).style.backgroundImage
            )?.[1]
        )
        .then(Number)
    )
    .toBeCloseTo(bounds.width / 2, 0)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog", { name: "全局命令面板" })).toBeVisible()
  await expect(command).toHaveCSS("opacity", "0")
  await page.keyboard.press("Escape")
  await expect(command).toBeFocused()
  await expect(command).toHaveCSS("opacity", "1")
  expect(await origin!.evaluate((el) => el.isConnected)).toBe(true)
})
