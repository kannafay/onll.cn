import { expect, test, type Page } from "@playwright/test"
import { BACKGROUND_STYLES } from "../../src/data/presets"

const styles = BACKGROUND_STYLES.filter((style) => style.id !== "custom-image")
const show = (page: Page) =>
  page.getByRole("button", { name: "背景主题与备份设置" }).click()
const toolbar = (page: Page) => page.getByRole("toolbar", { name: "背景风格" })
const pageDot = (page: Page, index: number) =>
  page.getByRole("button", { name: `第 ${index} 页`, exact: true })
const selectedId = (page: Page) =>
  toolbar(page)
    .locator('[data-background-option][aria-pressed="true"]')
    .getAttribute("data-background-option")

test("自定义图片整行悬停和移出都有过渡，减少动态时不移动", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const row = page.getByRole("button", { name: "自定义图片" })
  const arrow = row.locator(".background-style-custom-arrow")
  const midpoints = await arrow.evaluateHandle((el) => {
    const values: number[] = []
    el.addEventListener("transitionrun", () => {
      const animation = el.getAnimations().find((a) => a instanceof CSSTransition)
      if (!animation?.effect) return
      animation.currentTime = Number(animation.effect.getTiming().duration) / 2
      values.push(new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)
    })
    return values
  })
  const restColor = await row.evaluate((el) => getComputedStyle(el).backgroundColor)
  await row.hover()
  await expect(arrow).toHaveCSS("transform", "matrix(1, 0, 0, 1, 3, 0)")
  await expect(row).not.toHaveCSS("background-color", restColor)
  await expect(row).toHaveAttribute("aria-pressed", "false")
  await page.mouse.move(1, 1)
  await expect(arrow).toHaveCSS("transform", "none")
  await expect(row).toHaveCSS("background-color", restColor)
  const samples = await midpoints.jsonValue()
  expect(samples).toHaveLength(2)
  for (const value of samples) {
    expect(value).toBeGreaterThan(0)
    expect(value).toBeLessThan(3)
  }
  await midpoints.dispose()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await row.hover()
  await expect(arrow).toHaveCSS("transform", "none")
  await expect(row).not.toHaveCSS("background-color", restColor)
  await row.click()
  await expect(row).toHaveAttribute("aria-pressed", "true")
})

for (const [width, height] of [
  [1366, 935],
  [390, 844],
  [320, 720],
]) {
  test(`${width}px 下背景按每页 2×2 排列，自定义图片保留独立一行`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await show(page)
    const gallery = toolbar(page)
    const custom = page.getByRole("button", { name: "自定义图片" })
    const before = await custom.boundingBox()
    await expect(page.getByRole("button", { name: "上一页" })).toBeDisabled()
    await expect(gallery.locator("canvas")).toHaveCount(0)
    const ids: string[] = []
    for (let n = 1; n <= 3; n++) {
      await pageDot(page, n).click()
      await expect(pageDot(page, n)).toHaveAttribute("aria-current", "page")
      const visible = gallery.getByRole("button")
      await expect(visible).toHaveCount(4)
      const options = await visible.evaluateAll((xs) =>
        xs.map((x) => ({
          id: x.getAttribute("data-background-option")!,
          x: x.getBoundingClientRect().x,
          y: x.getBoundingClientRect().y,
        }))
      )
      ids.push(...options.map((x) => x.id))
      expect(new Set(options.map((x) => Math.round(x.x))).size).toBe(2)
      expect(new Set(options.map((x) => Math.round(x.y))).size).toBe(2)
      await expect
        .poll(() =>
          visible
            .locator("img")
            .evaluateAll((xs) =>
              xs.every((x) => x.complete && x.naturalWidth > 0)
            )
        )
        .toBe(true)
      expect((await custom.boundingBox())?.y).toBeCloseTo(before!.y, 0)
    }
    expect(ids).toEqual(styles.map((style) => style.id))
    await expect(page.getByRole("button", { name: "下一页" })).toBeDisabled()
    const last = gallery.getByRole("button", { name: styles.at(-1)!.name })
    await last.click()
    await expect(last).toHaveAttribute("aria-pressed", "true")
    await pageDot(page, 1).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "背景与主题" })).toHaveCount(
      0
    )
    await show(page)
    await expect(pageDot(page, 3)).toHaveAttribute("aria-current", "page")
    await expect(last).toHaveAttribute("aria-pressed", "true")
    for (const name of ["导入备份", "导出备份", "恢复默认书签与设置"]) {
      const button = page.getByRole("button", { name, exact: true })
      await button.focus()
      await expect(button).toBeInViewport()
    }
  })
}

test("键盘可跨页浏览和选择，减少动态时立即换页", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const gallery = toolbar(page)
  await expect
    .poll(() =>
      gallery
        .locator(".background-style-track")
        .evaluate((x) => getComputedStyle(x).transitionDuration)
    )
    .toBe("0s")
  await gallery.getByRole("button").first().focus()
  await page.keyboard.press("PageDown")
  await expect(
    gallery.getByRole("button", { name: styles[4].name })
  ).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(
    gallery.getByRole("button", { name: styles[6].name })
  ).toBeFocused()
  await page.keyboard.press("End")
  const last = gallery.getByRole("button", { name: styles.at(-1)!.name })
  await expect(last).toBeFocused()
  await expect(last).toHaveAttribute("aria-pressed", "false")
  await page.keyboard.press("Enter")
  await expect(last).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Home")
  await expect(
    gallery.getByRole("button", { name: styles[0].name })
  ).toBeFocused()
  expect(await selectedId(page)).toBe(styles.at(-1)!.id)
})

test("拖动翻页不误选，纵向操作保留当前页", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const box = (await toolbar(page).boundingBox())!
  const x = box.x + box.width * 0.74,
    y = box.y + 30
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 135, y + 4, { steps: 8 })
  await page.mouse.up()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  expect(await selectedId(page)).toBe(styles[0].id)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 2, y + 95, { steps: 8 })
  await page.mouse.up()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "上一页" }).click()
  await expect(pageDot(page, 1)).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "下一页" }).click()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
})

test("移动端触控换页，并保留短屏面板纵向滚动", async ({
  browser,
  browserName,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 480 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    baseURL: test.info().project.use.baseURL,
  })
  try {
    const page = await context.newPage()
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await show(page)
    const gallery = toolbar(page)
    const box = (await gallery.boundingBox())!
    const x = box.x + box.width * 0.74,
      y = box.y + box.height * 0.7
    if (browserName === "chromium") {
      const session = await context.newCDPSession(page)
      const swipe = async (dx: number, dy: number) => {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        })
        for (let i = 1; i <= 8; i++) {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }],
          })
        }
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        })
      }
      await swipe(-130, 3)
      await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
      await swipe(1, -95)
    } else {
      // Mobile WebKit exposes native taps, but no swipe or wheel input.
      // Check its allowed touch axis and ability to reach the footer.
      await pageDot(page, 2).tap()
      expect(
        await gallery.evaluate(
          (element) => getComputedStyle(element).touchAction
        )
      ).toContain("pan-y")
      await page.getByRole("button", { name: "恢复默认书签与设置" }).focus()
    }
    await expect
      .poll(async () => (await gallery.boundingBox())!.y)
      .toBeLessThan(box.y - 10)
    await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
    expect(await selectedId(page)).toBe(styles[0].id)
  } finally {
    await context.close()
  }
})
