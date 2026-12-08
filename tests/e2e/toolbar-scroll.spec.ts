import { expect, test, type Page } from "@playwright/test"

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

for (const width of [360, 1160]) {
  test(`顶栏在 ${width}px 保持原位，渐变跟随滚轮和右侧滚动条`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const toolbar = page.getByRole("navigation", { name: "顶部工具栏" })
    const buttons = toolbar.getByRole("button")
    await expect(buttons).toHaveCount(5)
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
      buttons.evaluateAll((els) =>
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
