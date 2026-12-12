import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

const viewport = (page: Page) => page.locator(".startpage-scroll-viewport")
const glass = (page: Page) => page.locator(".startpage-toolbar-glass")

async function scrollTo(page: Page, top: number) {
  await viewport(page).evaluate((el, y) => {
    el.scrollTop = y
  }, top)
  await expect
    .poll(() =>
      glass(page).evaluate((el) =>
        Number(getComputedStyle(el).getPropertyValue("--toolbar-scroll"))
      )
    )
    .toBe(Math.min(top / 96, 1))
}

test("首页和待办滚动条在停止滚动后仍显示，只在内容溢出时出现", async ({ page }) => {
  await page.setViewportSize({ width: 1160, height: 640 })
  await page.clock.install()
  await page.addInitScript(
    ({ keys, theme }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
      const todos = Array.from({ length: 20 }, (_, i) => ({
        id: `todo-${i}`,
        text: `待办 ${i + 1}`,
        done: false,
        createdAt: Date.now(),
      }))
      localStorage.setItem(keys.todos, JSON.stringify(todos))
    },
    {
      keys: STORAGE_KEYS,
      theme: { ...DEFAULT_THEME, backgroundType: "dot-grid", auroraPaused: true },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })

  const railSelector = ".os-scrollbar-vertical.os-theme-onll"
  const expectVisibleAfterScrolling = async (area: Locator, rail: Locator) => {
    await expect(rail).toHaveCSS("opacity", "1")
    await area.evaluate((el) => { el.scrollTop = 80 })
    await expect(area).toHaveJSProperty("scrollTop", 80)
    await page.clock.runFor(2000)
    await expect(rail).toHaveCSS("visibility", "visible")
    await expect(rail).toHaveCSS("opacity", "1")
    const handle = rail.locator(".os-scrollbar-handle")
    const track = (await handle.boundingBox())!
    const bounds = (await area.boundingBox())!
    expect(bounds.x + bounds.width - track.x - track.width).toBeCloseTo(4, 0)
    // An ancestor that clips the rail can leave a full-size, invisible hit box.
    expect(await handle.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    })).toBe(true)
  }

  const homeRail = page.locator(railSelector)
  await expectVisibleAfterScrolling(viewport(page), homeRail)
  await page.setViewportSize({ width: 1160, height: 1560 })
  await expect(homeRail).toHaveCSS("visibility", "hidden")

  await page.setViewportSize({ width: 1160, height: 640 })
  await page.getByRole("button", { name: "打开便签待办" }).click()
  const notes = page.getByRole("dialog", { name: "待办与便签" })
  await expectVisibleAfterScrolling(
    notes.locator("[data-overlayscrollbars-viewport]"),
    notes.locator(railSelector)
  )
})

for (const width of [360, 1160]) {
  test(`顶栏在 ${width}px 保持原位，渐变跟随滚轮和右侧滚动条`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const toolbar = page.getByRole("navigation", { name: "顶部工具栏" })
    const repo = toolbar.getByRole("link", { name: "ONLL 的 GitHub 仓库" })
    const controls = toolbar.getByRole("button").or(repo)
    await expect(controls).toHaveCount(6)
    const [header, nav, spacer] = await Promise.all([
      page.getByRole("banner").boundingBox(),
      toolbar.boundingBox(),
      page.locator(".startpage-toolbar-spacer").boundingBox(),
    ])
    expect(header!.height).toBe(spacer!.height)
    expect(header!.y + header!.height - nav!.y - nav!.height).toBeCloseTo(
      nav!.y - header!.y,
      1
    )
    const positions = () =>
      controls.evaluateAll((els) =>
        els.map((el) => [
          el.getBoundingClientRect().left,
          el.getBoundingClientRect().top,
        ])
      )
    const before = await positions()
    await expect(glass(page)).toBeHidden()
    await page.mouse.move(width / 2, 295)
    await page.mouse.wheel(0, 32)
    const progress = () =>
      glass(page).evaluate((el) =>
        Number(getComputedStyle(el).getPropertyValue("--toolbar-scroll"))
      )
    await expect.poll(progress).toBeGreaterThan(0)
    expect(await progress()).toBeLessThan(1)
    expect((await glass(page).boundingBox())!.height).toBe(header!.height)
    expect(await positions()).toEqual(before)
    const thumb = page
      .locator(".os-scrollbar-vertical .os-scrollbar-handle")
      .first()
    await thumb.hover({ force: true })
    const rect = (await thumb.boundingBox())!
    const x = rect.x + rect.width / 2,
      y = rect.y + 5
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 190, { steps: 8 })
    await expect.poll(progress).toBe(1)
    expect(await positions()).toEqual(before)
    await page.mouse.move(x, 1, { steps: 8 })
    await page.mouse.up()
    await expect.poll(progress).toBe(0)
    await expect(glass(page)).toBeHidden()

    // A popup opened after scrolling must still return to the pinned trigger.
    await scrollTo(page, 110)
    const trigger = toolbar.getByRole("button", { name: "背景主题与备份设置" })
    await trigger.click()
    const settings = page.getByRole("dialog", { name: "背景与主题" })
    await expect(settings).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(settings).toHaveCount(0)
    expect(await viewport(page).evaluate((el) => el.scrollTop)).toBe(110)
    // Safari mouse clicks do not necessarily focus buttons. For a keyboard
    // activation the tab stop must survive the handoff in both engines.
    await trigger.focus()
    await page.keyboard.press("Enter")
    await expect(settings).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(settings).toHaveCount(0)
    await expect(trigger).toBeFocused()
    expect(await positions()).toEqual(before)
    expect(await viewport(page).evaluate((el) => el.scrollTop)).toBe(110)
  })
}

test("滚动后面板在顶栏模糊层上方收回，期间可切换按钮", async ({ page }) => {
  await page.setViewportSize({ width: 1160, height: 640 })
  await page.clock.install()
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await scrollTo(page, 110)
  await expect(glass(page)).toBeVisible()

  const toolbar = page.getByRole("navigation", { name: "顶部工具栏" })
  const click = async (name: string) => {
    const dock = (await toolbar.getByRole("button", { name }).boundingBox())!
    await page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
  }
  const settings = page.locator('[data-slot="morph-surface-shell"][aria-label="背景与主题"]')
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await click("背景主题与备份设置")
    await expect(settings).toHaveAttribute("data-state", "open")
    await page.clock.runFor(720)
    await page.keyboard.press("Escape")
    await expect(settings).toHaveAttribute("data-state", "closed")
    await page.clock.runFor(176)

    const order = await settings.evaluate((frame) => {
      const mask = document.querySelector<HTMLElement>(".startpage-toolbar-glass")!
      const box = frame.getBoundingClientRect()
      const maskBox = mask.getBoundingClientRect()
      const top = Math.max(box.top, maskBox.top)
      const bottom = Math.min(box.bottom, maskBox.bottom)
      if (top >= bottom) return null
      // Include the decorative mask and the exiting frame in the paint-order probe.
      const frameEvents = frame.style.pointerEvents
      const maskEvents = mask.style.pointerEvents
      frame.style.pointerEvents = "auto"
      mask.style.pointerEvents = "auto"
      try {
        const hits = document.elementsFromPoint(box.x + box.width / 2, (top + bottom) / 2)
        return { frame: hits.indexOf(frame), mask: hits.indexOf(mask) }
      } finally {
        frame.style.pointerEvents = frameEvents
        mask.style.pointerEvents = maskEvents
      }
    })
    expect(order).not.toBeNull()
    expect(order!.frame).toBeGreaterThanOrEqual(0)
    expect(order!.mask).toBeGreaterThan(order!.frame)

    await click("切换外观模式")
    await expect(page.getByRole("dialog", { name: "外观模式" })).toBeVisible()
    await expect(settings).toHaveAttribute("data-state", "closed")
    await page.clock.runFor(720)
    await expect(settings).toHaveCount(0)
  } finally {
    await page.clock.resume()
  }
})

async function contrast(page: Page, style?: string) {
  const bytes = await page.screenshot({
    clip: { x: 350, y: 0, width: 90, height: 108 },
    scale: "css",
    style,
  })
  return page.evaluate(async (encoded) => {
    const img = new Image()
    img.src = "data:image/png;base64," + encoded
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext("2d")!
    ctx.drawImage(img, 0, 0)
    return [8, 37, 56, 68, 78].map((y) => {
      const data = ctx.getImageData(0, y, canvas.width, 1).data
      const pixels = data.filter((_, i) => i % 4 === 0)
      return Math.max(...pixels) - Math.min(...pixels)
    })
  }, bytes.toString("base64"))
}

test("顶栏的实际模糊在上沿最强，向下消退，并随滚动进度可逆", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1160, height: 640 })
  const stripes =
    "repeating-linear-gradient(to right, #181818 0 5px, #e7e7e7 5px 10px)"
  // Calibrate the screenshot backend independently of our masks or toolbar.
  await page.setContent(
    `<body style="background:${stripes}"><div style="position:fixed;inset:0;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)"></div></body>`
  )
  const standard = (await contrast(page))[2]
  const control = (
    await contrast(
      page,
      "div { -webkit-backdrop-filter:none!important;backdrop-filter:none!important }"
    )
  )[2]
  expect(control).toBeGreaterThan(150)
  test.skip(
    standard > 0.9 * control,
    "This screenshot backend does not composite even a standalone blur filter."
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await viewport(page).waitFor()
  await viewport(page).evaluate((el, bg) => {
    const probe = document.createElement("div")
    probe.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:22;background:${bg}`
    el.querySelector(".startpage-content")!.prepend(probe)
  }, stripes)
  const start = await contrast(page)
  await scrollTo(page, 48)
  const middle = await contrast(page)
  await scrollTo(page, 110)
  const full = await contrast(page)
  const unblurred = await contrast(
    page,
    ".startpage-toolbar-glass > i { -webkit-backdrop-filter:none!important;backdrop-filter:none!important }"
  )
  expect(full[0]).toBeLessThan(middle[0] * 0.8)
  expect(middle[0]).toBeLessThan(start[0] * 0.7)
  expect(full[0]).toBeLessThan(unblurred[0] * 0.4)
  expect(full[1]).toBeLessThan(full[2])
  expect(full[2]).toBeLessThan(full[3])
  expect(full[4]).toBeGreaterThan(start[4] * 0.97)
  await scrollTo(page, 0)
  expect(Math.abs((await contrast(page))[0] - start[0])).toBeLessThan(4)
})
