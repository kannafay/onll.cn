import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

async function open(page: Page) {
  await page.addInitScript(
    ({ theme, key }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          ...theme,
          backgroundType: "dot-grid",
          auroraPaused: true,
          pointerStrength: 0,
        })
      ),
    { theme: DEFAULT_THEME, key: STORAGE_KEYS.theme }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  return page.getByRole("search").getByRole("textbox")
}

async function focusFrames(page: Page, change: "focus" | "blur" | "reverse") {
  return page.getByRole("search").evaluate(async (form, change) => {
    const input = form.querySelector("input")!
    const rail = form.querySelector<HTMLElement>('[data-intro="search-hints"]')!
    const [idle, editing] = Array.from(rail.children) as HTMLElement[]
    const read = (node: HTMLElement) => {
      const css = getComputedStyle(node)
      return {
        opacity: css.visibility === "hidden" ? 0 : Number(css.opacity),
        y: node.getBoundingClientRect().y - rail.getBoundingClientRect().y,
      }
    }
    const origin = rail.getBoundingClientRect().height
    const samples: {
      idle: ReturnType<typeof read>
      editing: ReturnType<typeof read>
      height: number
    }[] = []
    let reversal = -1
    const capture = () =>
      samples.push({
        idle: read(idle),
        editing: read(editing),
        height: rail.getBoundingClientRect().height,
      })
    async function toggle(focus: boolean) {
      // Flush the starting layout before changing focus. Sample the browser's
      // own CSS transition at repeatable times, including on slow GPU runners.
      read(editing)
      if (focus) input.focus()
      else input.blur()
      await Promise.resolve()
      read(editing)
      return [idle, editing].flatMap((node) => node.getAnimations())
    }
    const animations = await toggle(change !== "blur")
    const scrub = (frame: number) => {
      for (const animation of animations) {
        animation.pause()
        animation.currentTime =
          Number(animation.effect!.getComputedTiming().duration) * frame
      }
      capture()
    }
    scrub(0.05)
    scrub(0.16)
    if (change === "reverse") {
      reversal = samples.length - 1
      for (const animation of animations) animation.play()
      const returning = await toggle(false)
      // A reversal picks up where the original was sampled, without a repaint
      // of either resting endpoint. Check this frame before finishing it.
      capture()
      for (const animation of returning) animation.finish()
    } else {
      for (const animation of animations) animation.finish()
    }
    await new Promise(requestAnimationFrame)
    capture()
    return {
      samples,
      reversal,
      origin,
      retained:
        idle === rail.firstElementChild && editing === rail.lastElementChild,
    }
  }, change)
}

test("聚焦和失焦时两行上下交错淡入淡出，途中可以反向", async ({ page }) => {
  const input = await open(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  for (const change of ["focus", "blur", "reverse"] as const) {
    const { samples, origin, retained, reversal } = await focusFrames(
      page,
      change
    )
    const moving = samples.filter(
      (s) =>
        s.idle.opacity > 0.01 &&
        s.idle.opacity < 0.99 &&
        s.editing.opacity > 0.01 &&
        s.editing.opacity < 0.99
    )
    expect(moving.length, change).toBeGreaterThan(0)
    expect(
      moving.some((s) => s.idle.y < -1 && s.editing.y > 1),
      change
    ).toBe(true)
    expect(samples.every((s) => s.height === origin)).toBe(true)
    expect(retained).toBe(true)
    const final = samples.at(-1)!
    const active = change === "focus" ? final.editing : final.idle
    expect(active.opacity).toBeCloseTo(1)
    expect(Math.abs(active.y)).toBeLessThan(0.25)
    if (change === "reverse") {
      expect(reversal).toBeGreaterThanOrEqual(0)
      expect(
        Math.abs(
          samples[reversal]!.editing.opacity -
            samples[reversal + 1]!.editing.opacity
        )
      ).toBeLessThan(0.15)
    }
  }
  await expect(input).not.toBeFocused()
  await page
    .getByRole("button", { name: "Ctrl K 命令面板", exact: true })
    .click()
  await expect(page.getByRole("dialog", { name: "全局命令面板" })).toBeVisible()
})

test("只有当前 Enter 操作参与朗读，输入时固定的快捷键不移位", async ({
  page,
}) => {
  const input = await open(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await input.focus()
  const rail = page.locator('[data-intro="search-hints"]')
  const keys = rail.locator("kbd").filter({ hasText: "Shift + Tab" })
  const left = (await keys.boundingBox())!.x
  const check = async (value: string, action: string) => {
    await input.fill(value)
    await expect(input).toHaveAccessibleDescription(
      new RegExp(`Shift \\+ Tab.*Enter ${action}$`)
    )
    expect(Math.abs((await keys.boundingBox())!.x - left)).toBeLessThan(1)
    await expect(rail.getByRole("button")).toHaveCount(0)
    await expect(rail.locator("[aria-live]")).toHaveCount(0)
  }
  await check("", "打开引擎首页")
  await check("example", "搜索")
  await check("example.com", "访问网址")
  await check(" ", "打开引擎首页")
  await page.keyboard.press("Shift+Tab")
  await expect(page.getByRole("button", { name: /切换搜索引擎/ })).toBeFocused()
})

test("快捷键提示随上下滚动淡入淡出，键盘聚焦时恢复可见", async ({ page }) => {
  await page.setViewportSize({ width: 1160, height: 640 })
  await open(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const viewport = page.locator(".startpage-scroll-viewport")
  const hints = page.locator("[data-search-hints-scroll]")
  const scrollTo = (top: number) =>
    viewport.evaluate((el, y) => { el.scrollTop = y }, top)
  await expect(hints).toHaveCSS("opacity", "1")
  await scrollTo(48)
  await expect(hints).toHaveCSS("opacity", "0.5")
  await scrollTo(96)
  await expect(hints).toHaveCSS("opacity", "0")
  await expect(hints).toHaveCSS("pointer-events", "none")
  const command = hints.getByRole("button", { name: "Ctrl K 命令面板" })
  await command.focus()
  await expect(hints).toHaveCSS("opacity", "1")
  await command.blur()
  await expect(hints).toHaveCSS("opacity", "0")
  await scrollTo(48)
  await expect(hints).toHaveCSS("opacity", "0.5")
  await scrollTo(0)
  await expect(hints).toHaveCSS("opacity", "1")
})

test("聚焦时两道边缘高光错开展开，快速再次聚焦可接续", async ({ page }) => {
  const input = await open(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const bar = page.locator(".glass-search")
  const light = bar.locator(".search-focus-light")
  const traces = bar.locator(".search-focus-traces")
  const bounds = await bar.boundingBox()

  await page.keyboard.press("/")
  await expect(input).toBeFocused()
  const { early, expanded } = await traces.evaluate((layer) => {
    const lines = Array.from(layer.children)
    const animations = lines.map((line) => line.getAnimations()[0]!)
    for (const animation of animations) animation.pause()
    const sample = (time: number) => {
      for (const animation of animations) animation.currentTime = time
      return lines.map((line) => ({
        opacity: Number(getComputedStyle(line).opacity),
        width: line.getBoundingClientRect().width,
      }))
    }
    return { early: sample(76), expanded: sample(290) }
  })
  expect(early[0].opacity).toBeGreaterThan(early[1].opacity)
  expect(expanded[0].width).toBeGreaterThan(early[0].width)
  expect(expanded[1].width).toBeGreaterThan(early[1].width)
  expect(await bar.boundingBox()).toEqual(bounds)

  const reused = await bar.evaluate(async (frame) => {
    const layer = frame.querySelector(".search-focus-traces")
    const field = frame.querySelector("input")!
    field.blur()
    await Promise.resolve()
    field.focus()
    await Promise.resolve()
    return layer === frame.querySelector(".search-focus-traces")
  })
  expect(reused).toBe(true)
  await expect(traces).toHaveCount(1)
  await traces.evaluate((layer) => {
    for (const animation of layer.getAnimations({ subtree: true })) animation.finish()
  })
  for (const line of await traces.locator(".search-focus-trace").all()) {
    await expect(line).toHaveCSS("opacity", "0")
  }
  await expect(light).toHaveCSS("opacity", "1")
  await input.blur()
  await expect(traces).toHaveCount(0)
  await expect(light).toHaveCSS("opacity", "0")
})

test("减少动态时第一帧即就位，窄屏继续隐藏桌面提示", async ({ page }) => {
  await open(page)
  const { samples } = await focusFrames(page, "focus")
  expect(
    samples.every(
      (s) =>
        s.editing.opacity === 1 &&
        Math.abs(s.editing.y) < 0.1 &&
        s.idle.opacity === 0
    )
  ).toBe(true)
  await expect(page.locator(".search-focus-light")).toHaveCSS("opacity", "1")
  await expect(page.locator(".search-focus-traces")).toBeHidden()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('[data-intro="search-hints"]')).toBeHidden()
})
