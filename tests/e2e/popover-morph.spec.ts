import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.use({ viewport: { width: 1280, height: 680 } })

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({ status: 503, body: "offline" })
  )
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "dot-grid",
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
  await page.evaluate(() => document.fonts.ready)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.runFor(160)
})

function surface(page: Page, name: string) {
  return page.locator(`[data-slot="morph-surface-shell"][aria-label="${name}"]`)
}

async function rect(el: Locator) {
  const box = await el.boundingBox()
  if (!box) throw new Error(`Missing ${el}`)
  return box
}

// Use native hit testing without waiting for the moving controls to settle.
async function press(button: Locator, hover = false) {
  const page = button.page()
  const box = await rect(button)
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  if (hover) {
    await page.mouse.move(x, y)
    await page.clock.runFor(624)
  }
  await page.mouse.click(x, y)
  return box
}

async function scroll(page: Page, top: number) {
  await page.locator(".startpage-scroll-viewport").evaluate((el, y) => {
    const start = el.scrollTop
    el.scrollTop = y
    if (el.scrollTop !== start) {
      return new Promise<void>((resolve) =>
        el.addEventListener("scroll", () => resolve(), { once: true })
      )
    }
  }, top)
  await page.clock.runFor(64)
}

test("主题面板从按下的按钮起步，首帧不突然铺开一大片空白", async ({ page }) => {
  const button = page.getByRole("button", { name: "背景主题与备份设置" })
  const neighbor = await rect(
    page.getByRole("button", { name: "切换外观模式" })
  )
  const panel = surface(page, "背景与主题")
  const dock = await press(button, true)
  expect(await rect(panel)).toEqual(dock)
  const glow = (el: Locator) =>
    el
      .locator(':scope > [data-spotlight-layer="fill"]')
      .evaluate((layer) => Number(getComputedStyle(layer).opacity))
  const highlight = await glow(button)
  expect(highlight).toBeGreaterThan(0)
  expect(
    await glow(panel.locator('[data-slot="morph-surface-material"]'))
  ).toBeCloseTo(highlight)
  const launch = []
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(16)
    const box = await rect(panel)
    launch.push(box)
    // The top-left corner and the adjacent round button share the same radius.
    const dx = Math.max(0, box.x - neighbor.x)
    expect(Math.hypot(dx, box.y - neighbor.y)).toBeGreaterThanOrEqual(
      neighbor.width - 1
    )
  }
  await page.clock.runFor(32)
  const moving = await rect(panel)
  await page.clock.runFor(640)
  const final = await rect(panel)
  for (const key of ["width", "height"] as const) {
    const distance = final[key] - dock[key]
    expect(launch[1][key] - dock[key]).toBeLessThan(distance * 0.15)
    expect(moving[key] - dock[key]).toBeGreaterThan(distance * 0.3)
    expect(moving[key]).toBeLessThan(final[key])
  }
})

test("外观面板还没落定就切换定时，外框跟着滑块连续展开", async ({ page }) => {
  await press(page.getByRole("button", { name: "切换外观模式" }))
  const panel = surface(page, "外观模式")
  await page.clock.runFor(224)
  await press(panel.getByRole("switch"))
  const heights = [(await rect(panel)).height]
  for (let i = 0; i < 36; i++) {
    await page.clock.runFor(16)
    heights.push((await rect(panel)).height)
  }
  expect(heights.at(-1)! - heights[0]).toBeGreaterThan(100)
  expect(heights[10] - heights[0]).toBeGreaterThan(50)
  for (let i = 1; i < heights.length; i++) {
    expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThan(36)
  }
})

test.describe("手机更多菜单", () => {
  test.use({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  })

  test("展开和收回都只压缩分组列表，底部操作不跳动", async ({ page }) => {
    const name = "全部分组与书签操作"
    const button = page.getByRole("button", { name })
    const dock = await rect(button)
    await page.touchscreen.tap(
      dock.x + dock.width / 2,
      dock.y + dock.height / 2
    )
    const panel = surface(page, name)
    const actions = panel.locator('[role="group"][aria-label="书签操作"]')
    const bottomInset = async () => {
      const frame = await rect(panel)
      const row = await rect(actions)
      return frame.y + frame.height - row.y - row.height
    }
    await page.clock.runFor(384)
    const opening = await bottomInset()
    await page.clock.runFor(336)
    const settled = await bottomInset()
    await page.keyboard.press("Escape")
    const closing = await bottomInset()
    expect(settled).toBeGreaterThan(0)
    expect(Math.abs(opening - settled)).toBeLessThan(3)
    expect(Math.abs(closing - settled)).toBeLessThan(3)
  })

  test("连点更多和分组管理，子面板跟随还在展开的入口", async ({ page }) => {
    const name = "全部分组与书签操作"
    const dock = await rect(page.getByRole("button", { name }))
    await page.touchscreen.tap(
      dock.x + dock.width / 2,
      dock.y + dock.height / 2
    )
    await page.clock.runFor(128)
    const entry = surface(page, name).getByRole("button", {
      name: "分组管理",
      includeHidden: true,
    })
    const moving = await rect(entry)
    await page.touchscreen.tap(
      moving.x + moving.width / 2,
      moving.y + moving.height / 2
    )
    const manager = surface(page, "分组排序与管理")
    await expect(
      manager.locator('[data-slot="morph-surface-collapsed"]')
    ).toHaveText("分组管理")
    await page.clock.runFor(800)
    const child = await rect(manager)
    const final = await rect(entry)
    expect(Math.abs(final.y - moving.y)).toBeGreaterThan(10)
    expect(Math.abs(final.y - child.y - child.height - 8)).toBeLessThan(1)
  })
})

test("分组管理和新建分组弹窗以相同节奏放大、回弹和落定", async ({ page }) => {
  const manager = surface(page, "分组排序与管理")
  const dialog = surface(page, "新建书签分组")
  async function sampleSpring(panel: Locator) {
    const scales = []
    for (const ms of [224, 160, 256]) {
      await page.clock.runFor(ms)
      scales.push(
        await panel.evaluate(
          (el) => new DOMMatrix(getComputedStyle(el).transform).a
        )
      )
    }
    return scales
  }

  await press(page.getByRole("button", { name: "分组管理", exact: true }))
  const popover = await sampleSpring(manager)
  await press(manager.getByRole("button", { name: "新建", exact: true }))
  const modal = await sampleSpring(dialog)
  expect(modal[0]).toBeCloseTo(1.018, 2)
  expect(modal[1]).toBeLessThan(1)
  expect(modal[2]).toBe(1)
  for (const [index, scale] of modal.entries()) {
    expect(popover[index]).toBeCloseTo(scale, 3)
  }
})

for (const [trigger, name, height, overflows] of [
  ["分组管理", "分组排序与管理", 520, true],
  ["分组管理", "分组排序与管理", 900, false],
  ["打开便签待办", "待办与便签", 400, true],
  ["打开便签待办", "待办与便签", 680, false],
] as const) {
  test(`${name}入场时${overflows ? "立即显示滚动条并留出空间" : "内容放得下，不闪现滚动条"}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height })
    await page.clock.runFor(320)
    // The browser may have no idle time during the entire opening spring.
    await page.evaluate(() => {
      window.requestIdleCallback = () => 0
    })
    await press(page.getByRole("button", { name: trigger, exact: true }))
    const panel = surface(page, name)
    const widths = new Set<number>()
    for (const ms of [64, 64, 96, 448]) {
      await page.clock.runFor(ms)
      const { width, ...state } = await panel.evaluate((el) => {
        const viewport = el.querySelector("[data-overlayscrollbars-viewport]")
        const rail = el.querySelector(".os-scrollbar-vertical")
        const row = el.querySelector<HTMLElement>("[data-group-chip], li")
        if (!viewport || !rail || !row) throw new Error("列表或滚动条未及时初始化")
        const style = getComputedStyle(rail)
        return {
          overflow: viewport.scrollHeight > viewport.clientHeight,
          visible: rail.matches(".os-scrollbar-visible:not(.os-scrollbar-unusable)") &&
            style.visibility === "visible" && style.opacity === "1",
          width: row.offsetWidth,
        }
      })
      expect(state).toEqual({ overflow: overflows, visible: overflows })
      widths.add(width)
    }
    expect(widths.size).toBe(1)
  })
}

for (const [trigger, name, close] of [
  ["背景主题与备份设置", "背景与主题", "收起主题面板"],
  ["添加书签", "添加书签", "关闭弹窗"],
] as const) {
  test(`${name}只滚动正文，收起到按钮时保留当前位置`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 526 })
    await page.clock.runFor(320)
    const opener = page.getByRole("button", { name: trigger, exact: true })
    const dock = await press(opener)
    const dialog = surface(page, name)
    const body = dialog.locator('[data-slot="morph-surface-body"]')
    const viewport = body.locator(":scope > [data-overlayscrollbars-viewport]")
    const rail = body.locator(":scope > .os-scrollbar-vertical")
    const dismiss = dialog.getByRole("button", { name: close })
    const title = dialog.getByText(name, { exact: true }).first()
    await page.clock.runFor(64)
    await expect(rail).toHaveCSS("opacity", "1")
    const height = await viewport.evaluate((el) => el.clientHeight)
    await page.clock.runFor(720)
    const heading = await rect(title)
    const button = await rect(dismiss)
    const area = await rect(viewport)
    expect(area.y).toBeGreaterThanOrEqual(button.y + button.height)
    const thumb = await rect(rail.locator(".os-scrollbar-handle"))
    const frame = await rect(dialog)
    expect(frame.x + frame.width - thumb.x - thumb.width).toBeCloseTo(5, 0)

    const top = await viewport.evaluate((el) => {
      el.scrollTop = el.scrollHeight
      return el.scrollTop
    })
    expect(top).toBeGreaterThan(0)
    await page.clock.runFor(96)
    expect(await rect(title)).toEqual(heading)
    expect(await rect(dismiss)).toEqual(button)
    await press(dismiss)
    await expect(dialog).toHaveAttribute("data-state", "closed")
    for (const ms of [0, 16, 48, 64, 48]) {
      await page.clock.runFor(ms)
      expect(await viewport.evaluate((el) => [el.scrollTop, el.clientHeight])).toEqual([top, height])
    }
    expect((await rect(dialog)).width).toBeLessThan(frame.width)
    await page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
    await page.clock.runFor(720)
    await expect(dialog).toHaveAttribute("data-state", "open")
    await expect(viewport).toHaveJSProperty("scrollTop", top)
    await page.keyboard.press("Escape")
    await page.clock.runFor(560)
    await expect(dialog).toHaveCount(0)
    await press(opener)
    await page.clock.runFor(720)
    await expect(viewport).toHaveJSProperty("scrollTop", 0)
  })
}

test("分组管理贴着入口向上展开，不越过屏幕也不误触途经的提示", async ({
  page,
}) => {
  await scroll(page, 123)
  const dock = await press(
    page.getByRole("button", { name: "分组管理", exact: true }),
    true
  )
  const panel = surface(page, "分组排序与管理")
  const hints = new Set<string>()
  const tops: number[] = []
  for (let i = 0; i < 42; i++) {
    await page.clock.runFor(16)
    const frame = await panel.evaluate((el) => ({
      top: el.getBoundingClientRect().top,
      tips: Array.from(
        document.querySelectorAll('[role="tooltip"]'),
        (tip) => tip.textContent || ""
      ),
    }))
    tops.push(frame.top)
    for (const text of frame.tips) hints.add(text)
  }
  const end = await rect(panel)
  expect(Math.abs(dock.y - end.y - end.height - 8)).toBeLessThan(1)
  expect.soft(Math.min(...tops)).toBeGreaterThanOrEqual(0)
  expect.soft(end.y - Math.min(...tops)).toBeLessThan(9)
  expect([...hints]).not.toContain("编辑图标与标题")
  await page.mouse.move(0, 0)
  const close = await rect(panel.getByRole("button", { name: "收起分组管理" }))
  await page.mouse.move(close.x + 10, close.y + 10)
  await page.clock.runFor(640)
  await expect(page.getByRole("tooltip", { name: "收起" })).toBeVisible()
})

test("滚动时搜索菜单跟随入口，入口离屏收起，顶栏弹层不随正文移动", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await scroll(page, 172)
  await press(page.getByRole("button", { name: /展开全部/ }))
  await page.clock.runFor(900)
  await scroll(page, 0)
  const trigger = page.getByRole("button", { name: /^切换搜索引擎，/ })
  const panel = surface(page, "切换搜索引擎")
  const gap = async () => (await rect(panel)).y - (await rect(trigger)).y
  await press(trigger)
  await page.clock.runFor(128)
  await scroll(page, 64)
  expect(Math.abs((await gap()) - 52)).toBeLessThan(10)
  await page.clock.runFor(528)
  const offset = await gap()
  await scroll(page, 147)
  await expect.poll(gap).toBeCloseTo(offset, 0)
  await scroll(page, 500)
  await expect(panel).toHaveAttribute("data-state", "closed")
  await page.clock.runFor(640)
  await press(page.getByRole("button", { name: "切换外观模式" }))
  await page.clock.runFor(720)
  const mode = surface(page, "外观模式")
  const before = await rect(mode)
  await scroll(page, 0)
  expect(await rect(mode)).toEqual(before)
})
