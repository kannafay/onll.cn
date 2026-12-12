import { expect, test, type Locator } from "@playwright/test"
import { DEFAULT_BOOKMARKS, DEFAULT_THEME, PRESET_CATALOG_VERSION, STORAGE_KEYS } from "../../src/data/presets"

async function rect(target: Locator) {
  const bounds = await target.boundingBox()
  if (!bounds) throw new Error("Missing command button or panel")
  return bounds
}

test.use({ viewport: { width: 1160, height: 800 } })

test("命令面板长列表能滚到中段、用方向键跨页并精确命中末项", async ({ page }) => {
  await page.addInitScript(({ keys, version, sample }) => {
    const bookmarks = Array.from({ length: 480 }, (_, i) => ({
      ...sample, id: "large-" + i, title: "书签 " + i, url: "https://example.org/" + i,
    }))
    localStorage.setItem(keys.presetVersion, version)
    localStorage.setItem(keys.bookmarks, JSON.stringify(bookmarks))
  }, { keys: STORAGE_KEYS, version: PRESET_CATALOG_VERSION, sample: DEFAULT_BOOKMARKS[0] })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开命令面板" }).click()
  const panel = page.getByRole("dialog", { name: "全局命令面板" })
  const input = panel.getByRole("combobox")
  const list = panel.getByRole("listbox")
  const selected = list.getByRole("option", { selected: true })
  await expect(input).toBeFocused()
  await expect(selected).toContainText("书签 0")
  expect(await list.getByRole("option").count()).toBeLessThan(200)
  await list.evaluate((el) => {
    const first = el.querySelector('[role="option"]')!
    el.scrollTop = first.getBoundingClientRect().height * 240
  })
  await expect(list.getByText("书签 243", { exact: true })).toBeInViewport()
  await input.press("Home")
  for (let i = 0; i < 43; i++) await input.press("ArrowDown")
  await expect(selected).toContainText("书签 43")
  await expect(selected).toBeInViewport()
  await input.fill("书")
  await expect(selected).toContainText("搜索")
  await input.fill("书签 479")
  await expect(selected).toContainText("书签 479")
  await expect(selected).toBeInViewport()
  await input.fill("")
  await expect(selected).toContainText("书签 0")
  await expect(selected).toBeInViewport()
})

test("输入导致结果变短时从当前高度收拢，不等到展开末帧才跳变", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 880 })
  await page.clock.install()
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("search").getByRole("textbox").focus()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await page.keyboard.press("Control+k")
    const panel = page.getByRole("dialog", { name: "全局命令面板" })
    const input = panel.getByRole("combobox")
    await expect(input).toBeFocused()
    await page.clock.runFor(160)
    const heights = [(await rect(panel)).height]
    await input.fill("上海天气")
    await expect(panel.getByRole("option")).toHaveCount(1)
    for (let i = 0; i < 34; i++) {
      await page.clock.runFor(16)
      heights.push((await rect(panel)).height)
    }
    const content = await panel.locator("[cmdk-root]").evaluate(el => el.offsetHeight)
    expect(Math.abs(heights.at(-1)! - content - 2)).toBeLessThan(2)
    expect(heights[0] - heights.at(-1)!).toBeGreaterThan(250)
    expect(heights.some(h => h > 250 && h < 450)).toBe(true)
    for (let i = 1; i < heights.length; i++) {
      expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThan(100)
    }
  } finally {
    await page.clock.resume()
  }
})

test("便签收回途中再次按 Ctrl+. 从当前帧反向打开", async ({ page }) => {
  await page.clock.install()
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开便签待办" }).click()
  const sheet = page.locator('[data-slot="morph-surface-shell"][aria-label="待办与便签"]')
  await expect(sheet).toHaveAttribute("data-state", "open")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    const original = await sheet.elementHandle()
    const full = await rect(sheet)
    await page.keyboard.press("Escape")
    await page.clock.runFor(112)
    const returning = await rect(sheet)
    expect(returning.width).toBeLessThan(full.width - 2)
    await page.keyboard.press("Control+.")
    await expect(sheet).toHaveAttribute("data-state", "open")
    expect(await sheet.evaluate((el, first) => el === first, original)).toBe(true)
    expect(Math.abs((await rect(sheet)).width - returning.width)).toBeLessThan(2)
    await page.clock.runFor(700)
    expect((await rect(sheet)).width).toBeCloseTo(full.width)
  } finally {
    await page.clock.resume()
  }
})

test("keeps backdrop dimming steady when switching from notes to commands", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const dimmer = page.locator("#startpage-toolbar-backdrop")
  await page.getByRole("button", { name: "打开便签待办" }).click()
  await expect(dimmer).toHaveCSS("opacity", "1")

  await page.getByRole("button", { name: "打开命令面板" }).click()
  const command = page.getByRole("dialog", { name: "全局命令面板" })
  await expect(command).toBeVisible()
  const opacities = await dimmer.evaluate((element) => new Promise<number[]>((resolve) => {
    const start = performance.now()
    const values: number[] = []
    function sample() {
      values.push(Number(getComputedStyle(element).opacity))
      if (performance.now() - start < 340) requestAnimationFrame(sample)
      else resolve(values)
    }
    requestAnimationFrame(sample)
  }))
  expect(opacities.length).toBeGreaterThan(1)
  expect(opacities.every((opacity) => opacity === 1)).toBe(true)
  const hitAreas = page.locator('[data-slot="morph-surface-backdrop"]')
  const colors = await hitAreas.evaluateAll((nodes) =>
    nodes.map((node) => getComputedStyle(node).backgroundColor)
  )
  expect(colors.length).toBeGreaterThan(0)
  expect(colors.every((color) => color === "rgba(0, 0, 0, 0)")).toBe(true)

  await page.mouse.click(24, 340)
  await expect(command).toHaveCount(0)
  await expect(dimmer).toHaveCSS("opacity", "0")
})

test("keeps the desktop notes return target fixed when the floating badge disappears", async ({ page }) => {
  await page.clock.install()
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const trigger = page.getByRole("button", { name: "打开便签待办" })
  const badge = trigger.locator("[data-morph-floating-badge]")
  const dock = await rect(trigger)
  const badgeBounds = await rect(badge)
  expect(badgeBounds.y).toBeLessThan(dock.y)
  expect(badgeBounds.x + badgeBounds.width).toBeGreaterThan(dock.x + dock.width)

  await trigger.click()
  const shell = page.locator('[data-slot="morph-surface-shell"][aria-label="待办与便签"]')
  const pending = shell.getByRole("checkbox", { name: /^标记 /, checked: false })
  await expect(pending).toHaveCount(2)
  await pending.first().click()
  await pending.first().click()
  await expect(badge).toHaveCount(0)
  expect(await rect(trigger)).toEqual(dock)

  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await page.keyboard.press("Escape")
    await page.clock.runFor(440)
    await expect(shell).toHaveAttribute("data-state", "closed")
    const returning = await rect(shell)
    for (const edge of ["x", "y", "width", "height"] as const) {
      expect(Math.abs(returning[edge] - dock[edge])).toBeLessThan(2)
    }
    await page.clock.runFor(230)
    await expect(shell).toHaveCount(0)
    expect(await rect(trigger)).toEqual(dock)
  } finally {
    await page.clock.resume()
  }
})

for (const via of ["toolbar", "search", "shortcut"] as const) {
  test(`command palette morphs from its ${via} trigger and keeps the return interactive`, async ({
    page,
  }) => {
    await page.clock.install()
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
    const trigger = page.getByRole("button", {
      name: via === "search" ? "Ctrl K 命令面板" : "打开命令面板",
      exact: true,
    })
    const search = page.getByRole("search").getByRole("textbox")
    const shell = page.locator(
      '[data-slot="morph-surface-shell"][aria-label="全局命令面板"]'
    )
    const input = shell.getByRole("combobox")
    const dock = await rect(trigger)
    // Capture the actual opening frame. Normal locator.click() waits for
    // stability, which can hide jumps when reopening a closing surface.
    const clickDock = () =>
      page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
    if (via === "shortcut") await search.focus()
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    try {
      if (via === "shortcut") await page.keyboard.press("Control+k")
      else await clickDock()
      await expect(input).toBeFocused()
      const first = await rect(shell)
      expect(Math.abs(first.x - dock.x)).toBeLessThan(2)
      expect(Math.abs(first.y - dock.y)).toBeLessThan(2)
      expect(Math.abs(first.width - dock.width)).toBeLessThan(2)
      expect(await trigger.evaluate((el) => getComputedStyle(el).opacity)).toBe(
        "0"
      )
      await page.clock.runFor(64)
      const incoming = await rect(shell)
      await page.clock.runFor(620)
      const full = await rect(shell)
      expect(incoming.width).toBeGreaterThan(dock.width)
      expect(incoming.width).toBeLessThan(full.width)

      await page.keyboard.type("Spotify")
      await page.keyboard.press("Escape")
      await expect(shell).toHaveAttribute("data-state", "closed")
      await page.clock.runFor(112)
      const outgoing = await rect(shell)
      expect(outgoing.width).toBeLessThan(full.width - 3)
      expect(outgoing.width).toBeGreaterThan(dock.width + 3)
      const original = await shell.elementHandle()
      if (via === "shortcut") await page.keyboard.press("Control+k")
      else await clickDock()
      await expect(shell).toHaveAttribute("data-state", "open")
      expect(await shell.evaluate((el, node) => el === node, original)).toBe(
        true
      )
      expect(Math.abs((await rect(shell)).width - outgoing.width)).toBeLessThan(
        2
      )
      await expect(input).toBeFocused()
      await expect(input).toHaveValue("Spotify")
      await page.clock.runFor(650)
      await page.keyboard.press("Escape")
      await page.clock.runFor(440)
      // The shell stays visible through the spring tail before the real
      // trigger takes over. With reduced motion the shared component skips it.
      await expect(shell).toHaveAttribute("data-state", "closed")
      expect(Math.abs((await rect(shell)).width - dock.width)).toBeLessThan(2)
      expect(await trigger.evaluate((el) => getComputedStyle(el).opacity)).toBe(
        "0"
      )
      await page.clock.runFor(230)
      await expect(shell).toHaveCount(0)
      await expect(via === "shortcut" ? search : trigger).toBeFocused()
      if (via === "toolbar") {
        await page.clock.runFor(200)
        await expect(shell).toHaveCount(0)
        await clickDock()
        await expect(input).toBeFocused()
        await expect(input).toHaveValue("")
      }
    } finally {
      await page.clock.resume()
    }
  })
}

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? "touch toolbar" : "mouse toolbar", () => {
    test.use({
      hasTouch,
      viewport: hasTouch ? { width: 390, height: 844 } : { width: 1160, height: 800 },
    })

    test("switches panels while each surface runs its own return", async ({ page }) => {
      await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") })
      await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"))
      await page.addInitScript(
        ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
        {
          key: STORAGE_KEYS.theme,
          theme: { ...DEFAULT_THEME, backgroundType: "dot-grid", auroraPaused: true },
        }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const toolbar = page.getByRole("navigation", { name: "顶部工具栏" })
      const [command, settings, notes, mode] = await Promise.all([
        ["打开命令面板", "全局命令面板"],
        ["背景主题与备份设置", "背景与主题"],
        ["打开便签待办", "待办与便签"],
        ["切换外观模式", "外观模式"],
      ].map(async ([trigger, name]) => ({
        name,
        bounds: await rect(toolbar.getByRole("button", { name: trigger, exact: true })),
      })))
      const shellSelector = '[data-slot="morph-surface-shell"]'
      const panels = page.locator(shellSelector)
      const active = page.locator(`${shellSelector}[data-state="open"]`)
      const commandPanel = page.locator(`${shellSelector}[aria-label="${command.name}"]`)
      const settingsPanel = page.locator(`${shellSelector}[aria-label="${settings.name}"]`)
      const notesPanel = page.locator(`${shellSelector}[aria-label="${notes.name}"]`)
      const openPanel = async ({ name, bounds }: typeof command) => {
        const point = [bounds.x + bounds.width / 2, bounds.y + bounds.height / 2] as const
        if (hasTouch) await page.touchscreen.tap(...point)
        else await page.mouse.click(...point)
        await expect(active).toHaveCount(1)
        await expect(active).toHaveAttribute("aria-label", name)
      }
      await page.emulateMedia({ reducedMotion: "no-preference" })
      try {
        await openPanel(command)
        await page.clock.runFor(96)
        const input = commandPanel.getByRole("combobox")
        await input.fill("Spotify")
        const original = await commandPanel.elementHandle()

        await openPanel(settings)
        await expect(commandPanel).toHaveAttribute("data-state", "closed")
        await expect(commandPanel).toBeVisible()
        const start = await rect(commandPanel)
        await page.clock.runFor(80)
        const returning = await rect(commandPanel)
        expect(returning.width).toBeLessThan(start.width - 2)
        expect(returning.width).toBeGreaterThan(command.bounds.width + 2)

        await openPanel(command)
        expect(await commandPanel.evaluate((el, node) => el === node, original)).toBe(true)
        expect(Math.abs((await rect(commandPanel)).width - returning.width)).toBeLessThan(2)
        await expect(input).toHaveValue("Spotify")
        await expect(settingsPanel).toHaveAttribute("data-state", "closed")
        await page.clock.runFor(64)

        await openPanel(notes)
        await page.clock.runFor(64)
        await page.keyboard.press("Escape")
        await expect(notesPanel).toHaveAttribute("data-state", "closed")
        await page.clock.runFor(64)
        await openPanel(mode)
        await expect(notesPanel).toBeVisible()
        await page.clock.runFor(64)
        await openPanel(settings)
        await page.clock.runFor(720)
        await expect(panels).toHaveCount(1)
        await expect(active).toHaveAttribute("aria-label", settings.name)
      } finally {
        await page.clock.resume()
      }
    })
  })
}
