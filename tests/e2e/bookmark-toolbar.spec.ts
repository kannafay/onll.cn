import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, PRESET_CATALOG_VERSION, STORAGE_KEYS } from "../../src/data/presets"

test("切换分组后立即添加书签，表单使用刚选中的分组", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const form = page.getByRole("dialog", { name: "添加书签" })
  for (const name of ["常用", "设计灵感", "全部"]) {
    // Send both clicks before React gets a chance to update the cards.
    await page.getByRole("tab", { name: new RegExp(name) }).evaluate((tab) => {
      tab.click()
      document.querySelector<HTMLButtonElement>('[data-morph-anchor="add-bookmark"]')!.click()
    })
    await expect(form.getByRole("combobox")).toHaveText(name === "全部" ? "选择分组" : name)
    await page.keyboard.press("Escape")
    await expect(form).toBeHidden()
  }
})

test("分组栏边缘放行页面滚动，拖动后的第一次点击可以直接切换", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const rail = page.getByRole("tablist", { name: "书签分组" })
  await expect(rail).toHaveAttribute("data-bookmark-tabs-overflow", "true")
  const passThrough = await rail.evaluate((el) => {
    const wheel = (deltaY: number, ctrlKey = false) =>
      el.dispatchEvent(new WheelEvent("wheel", { deltaY, ctrlKey, bubbles: true, cancelable: true }))
    el.scrollLeft = 0
    const left = wheel(-60)
    const zoom = wheel(60, true)
    const middle = wheel(60)
    el.scrollLeft = el.scrollWidth
    const right = wheel(60)
    el.scrollLeft = 0
    return { left, zoom, middle, right }
  })
  expect(passThrough).toEqual({ left: true, zoom: true, middle: false, right: true })
  const tab = rail.getByRole("tab", { name: /常用/ })
  const allowed = await tab.evaluate((el) => {
    const pointer = (type: string, clientX: number) => el.dispatchEvent(new PointerEvent(type, {
      pointerType: "mouse", pointerId: 1, isPrimary: true, bubbles: true, clientX,
    }))
    const click = () => el.dispatchEvent(new MouseEvent("click", {
      bubbles: true, cancelable: true, detail: 1,
    }))
    pointer("pointerdown", 120)
    pointer("pointermove", 100)
    pointer("pointerup", 100)
    const drag = click()
    pointer("pointerdown", 100)
    pointer("pointerup", 100)
    return { drag, next: click() }
  })
  expect(allowed).toEqual({ drag: false, next: true })
  await expect(tab).toHaveAttribute("aria-selected", "true")
})

for (const width of [320, 390]) {
  test.describe(`compact bookmark toolbar at ${width}px`, () => {
    test.use({
      viewport: { width, height: 850 },
      hasTouch: true,
      isMobile: true,
    })
    test("the group picker reaches every tab and keeps actions in reach", async ({
      page,
    }) => {
      await page.addInitScript(
        ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
        {
          key: STORAGE_KEYS.theme,
          theme: { ...DEFAULT_THEME, auroraPaused: true },
        }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const toolbar = page.locator("[data-bookmark-toolbar]")
      const groups = toolbar.getByRole("tablist")
      const picker = toolbar.getByRole("button", { name: "全部分组与书签操作" })
      await expect(toolbar.getByRole("button")).toHaveCount(1)
      await expect(picker).toHaveCSS("width", "36px")
      await expect(picker).toHaveCSS("height", "36px")
      await expect(picker).toHaveClass(/glass-pill/)
      const railBox = (await groups.boundingBox())!
      const pickerBox = (await picker.boundingBox())!
      expect(pickerBox.x - railBox.x - railBox.width).toBeCloseTo(6)
      await expect(picker.locator(".lucide-ellipsis")).toHaveCount(1)
      await picker.tap()
      const menu = page.getByRole("dialog", { name: "全部分组与书签操作" })
      const choices = menu.getByRole("group", { name: "书签分组" })
      await expect(choices.getByRole("button")).toHaveCount(7)
      await expect(choices.getByRole("button", { name: /全部/ })).toHaveAttribute("aria-pressed", "true")
      await choices.getByRole("button", { name: /影音云端/ }).tap()
      await expect(menu).toHaveCount(0)
      await expect(groups.getByRole("tab", { name: /影音云端/ })).toHaveAttribute("aria-selected", "true")
      await expect(page.getByRole("tabpanel", { name: /影音云端/ }).getByRole("link")).toHaveCount(4)
      expect(await groups.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)

      await picker.tap()
      const manage = menu.getByRole("button", { name: "分组管理", exact: true })
      await manage.tap()
      const manager = page.getByRole("dialog", { name: "分组排序与管理" })
      await expect(manager).toBeVisible()
      const parent = page.locator('[data-slot="morph-surface-shell"][aria-label="全部分组与书签操作"]')
      await expect(parent).toHaveAttribute("data-state", "open")
      await expect(parent.locator("..")).toHaveJSProperty("inert", true)
      await page.keyboard.press("Escape")
      await expect(manager).toHaveCount(0)
      await expect(manage).toBeFocused()

      await menu.getByRole("button", { name: "编辑书签", exact: true }).tap()
      const done = toolbar.getByRole("button", { name: "完成卡片编辑" })
      await expect(done).toHaveCSS("height", "36px")
      await expect(toolbar).toHaveCSS("height", "36px")
      await done.tap()
    })
  })
}

test("the group manager opens above its entry and closing releases focus before hiding", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 392, height: 330 })
  const consoleWarnings: string[] = []
  const cdp = browserName === "chromium" ? await page.context().newCDPSession(page) : null
  if (cdp) {
    cdp.on("Log.entryAdded", ({ entry }) => {
      if (entry.text.includes("Blocked aria-hidden")) consoleWarnings.push(entry.text)
    })
    await cdp.send("Log.enable")
    await cdp.send("Accessibility.enable")
  }

  try {
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const trigger = page.getByRole("button", { name: "全部分组与书签操作" })
    await trigger.click()
    const more = page.getByRole("dialog", { name: "全部分组与书签操作", includeHidden: true })
    const openManager = more.getByRole("button", { name: "分组管理", exact: true, includeHidden: true })
    const dock = (await openManager.boundingBox())!
    await openManager.click()
    const manager = page.getByRole("dialog", { name: "分组排序与管理" })
    const closeManager = manager.getByRole("button", { name: "收起分组管理" })
    await expect(closeManager).toBeInViewport()
    const bounds = (await manager.boundingBox())!
    expect(bounds.y).toBeGreaterThanOrEqual(16)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(dock.y - 7)

    await page.setViewportSize({ width: 392, height: 510 })
    await expect.poll(async () => {
      const nextDock = (await openManager.boundingBox())!
      const nextPanel = (await manager.boundingBox())!
      const gap = nextDock.y - nextPanel.y - nextPanel.height
      return nextDock.y > dock.y && gap >= 7 && gap <= 10
    }).toBe(true)

    await closeManager.focus()
    await cdp?.send("Accessibility.getFullAXTree")
    await closeManager.click()
    await expect(openManager).toBeFocused()
    const closeMore = more.getByRole("button", { name: "收起书签操作" })
    await closeMore.focus()
    await cdp?.send("Accessibility.getFullAXTree")
    await closeMore.click()
    await expect(trigger).toBeFocused()
    await cdp?.send("Accessibility.getFullAXTree")
    expect(consoleWarnings).toEqual([])
  } finally {
    await cdp?.detach()
  }
})

test("more expands from its own button and can reopen during return", async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 900 })
  await page.clock.install()
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, backgroundType: "dot-grid", auroraPaused: true },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const trigger = page.getByRole("button", { name: "全部分组与书签操作" })
  await trigger.scrollIntoViewIfNeeded()
  const dock = (await trigger.boundingBox())!
  const clickDock = () => page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
  const shell = page.locator('[data-slot="morph-surface-shell"][aria-label="全部分组与书签操作"]')
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await clickDock()
    await expect(shell).toHaveAttribute("data-state", "open")
    const first = (await shell.boundingBox())!
    expect(first.x).toBeCloseTo(dock.x, 0)
    expect(first.y).toBeCloseTo(dock.y, 0)
    expect(first.width).toBeCloseTo(dock.width, 0)
    await page.clock.runFor(96)
    const opening = (await shell.boundingBox())!
    await page.clock.runFor(640)
    const open = (await shell.boundingBox())!
    expect(opening.width).toBeGreaterThan(dock.width)
    expect(opening.width).toBeLessThan(open.width)

    await page.keyboard.press("Escape")
    await page.clock.runFor(112)
    await expect(shell).toHaveAttribute("data-state", "closed")
    const returning = (await shell.boundingBox())!
    expect(returning.width).toBeGreaterThan(dock.width)
    expect(returning.width).toBeLessThan(open.width)

    const original = await shell.elementHandle()
    await clickDock()
    await expect(shell).toHaveAttribute("data-state", "open")
    expect(await shell.evaluate((element, node) => element === node, original)).toBe(true)
    expect((await shell.boundingBox())!.width).toBeCloseTo(returning.width, 0)
    await page.clock.runFor(720)
    await page.keyboard.press("Escape")
    await page.clock.runFor(720)
    await expect(shell).toHaveCount(0)
    await expect(trigger).toBeFocused()
  } finally {
    await page.clock.resume()
  }
})

test("the more panel scrolls a single list and keeps its labeled actions in view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 670 })
  await page.addInitScript(({ keys, version }) => {
    localStorage.setItem(keys.presetVersion, version)
    localStorage.setItem(keys.groups, JSON.stringify(
      Array.from({ length: 18 }, (_, index) => ({ id: `group-${index}`, name: `分组 ${index + 1}` }))
    ))
  }, { keys: STORAGE_KEYS, version: PRESET_CATALOG_VERSION })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const trigger = page.getByRole("button", { name: "全部分组与书签操作" })
  await trigger.click()
  const panel = page.getByRole("dialog", { name: "全部分组与书签操作" })
  const list = panel.locator("[data-bookmark-picker-scroll]")
  const viewport = list.locator("[data-overlayscrollbars-viewport]")
  const footer = panel.getByRole("group", { name: "书签操作" })
  await expect(panel.getByRole("heading", { name: "书签分组" })).toBeVisible()
  const choices = list.getByRole("button")
  await expect(choices).toHaveCount(19)
  const first = (await choices.first().boundingBox())!
  const second = (await choices.nth(1).boundingBox())!
  expect(second.x).toBeCloseTo(first.x)
  expect(second.y).toBeGreaterThan(first.y + first.height - 1)
  await expect(list.locator(".os-scrollbar-vertical.os-scrollbar-visible")).toHaveCSS("opacity", "1")
  expect(await viewport.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(264)
  const initialFooter = await footer.boundingBox()
  await choices.last().scrollIntoViewIfNeeded()
  expect(await viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  expect(await footer.boundingBox()).toEqual(initialFooter)

  expect(await footer.getByRole("button").allTextContents()).toEqual(["分组管理", "编辑书签", "添加书签"])
  await choices.last().click()
  await expect(panel).toHaveCount(0)
  await trigger.click()
  await expect(choices.last()).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await panel.getByRole("button", { name: "收起书签操作" }).click()
  await expect(panel).toHaveCount(0)
  await page.setViewportSize({ width: 844, height: 390 })
  await trigger.click()
  await expect.poll(async () => {
    const footerBox = await footer.boundingBox()
    return !!footerBox && footerBox.y >= 0 && footerBox.y + footerBox.height <= 390
  }).toBe(true)
  await page.setViewportSize({ width: 1366, height: 850 })
  await expect(trigger).toBeHidden()
  await expect(panel).toHaveCount(0)
})

for (const hasTouch of [false, true]) {
  test.describe(hasTouch ? "touch input" : "mouse input", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch })
    test("the toolbar matches the header across widths and keeps tab icons visible", async ({ page }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const toolbar = page.locator("[data-bookmark-toolbar]")
      const headerControl = page.getByRole("button", { name: "背景主题与备份设置" })
      const headerHeight = await headerControl.evaluate((button) => getComputedStyle(button).height)
      const tablist = toolbar.getByRole("tablist")
      for (const width of [390, 639, 640, 940, 1023, 1024, 1366]) {
        await page.setViewportSize({ width, height: 850 })
        await expect(toolbar).toHaveCSS("height", headerHeight)
        await expect(tablist).toHaveCSS("height", headerHeight)
        await expect(tablist.locator('[role="tab"] > svg:visible')).toHaveCount(7)
      }
      for (const button of await toolbar.getByRole("button").all()) {
        await expect(button).toHaveCSS("width", headerHeight)
        await expect(button).toHaveCSS("height", headerHeight)
      }
      const last = tablist.getByRole("tab").last()
      await last.click()
      await expect(last).toHaveAttribute("aria-selected", "true")
      await page.setViewportSize({ width: 390, height: 844 })
      await expect(toolbar).toHaveCSS("height", headerHeight)
      await expect.poll(async () => {
        const rail = (await tablist.boundingBox())!
        const tab = (await last.boundingBox())!
        return tab.x >= rail.x && tab.x + tab.width <= rail.x + rail.width
      }).toBe(true)
    })
  })
}

test("many tabs highlight immediately without measuring the entire strip or losing the card stagger", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await page.addInitScript(({ keys, version, theme }) => {
    const groups = Array.from({ length: 120 }, (_, i) => ({ id: "g-" + i, name: "分组 " + i }))
    const bookmarks = groups.flatMap((group) =>
      Array.from({ length: 8 }, (_, i) => ({
        id: group.id + "-" + i,
        groupId: group.id,
        title: group.name + " 书签 " + i,
        url: `https://github.com/${group.id}/${i}`,
      }))
    )
    localStorage.setItem(keys.presetVersion, version)
    localStorage.setItem(keys.groups, JSON.stringify(groups))
    localStorage.setItem(keys.bookmarks, JSON.stringify(bookmarks))
    localStorage.setItem(keys.theme, JSON.stringify(theme))
  }, {
    keys: STORAGE_KEYS, version: PRESET_CATALOG_VERSION,
    theme: { ...DEFAULT_THEME, backgroundType: "dot-grid", auroraPaused: true },
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const rail = page.getByRole("tablist", { name: "书签分组" })
  const frames = await rail.evaluate(async (strip) => {
    const tabs = Array.from(strip.querySelectorAll<HTMLButtonElement>("[role=tab]"))
    const measured = new Set<Element>()
    const rect = Element.prototype.getBoundingClientRect
    const frames = []
    try {
      Element.prototype.getBoundingClientRect = function () {
        if (strip.contains(this)) measured.add(this)
        return rect.call(this)
      }
      for (const i of [1, 2, 3, 1]) {
        tabs[i].click()
        await new Promise(requestAnimationFrame)
        frames.push(tabs[i].ariaSelected)
      }
    } finally {
      Element.prototype.getBoundingClientRect = rect
    }
    return { samples: frames, measured: measured.size }
  })
  expect(frames.measured).toBeLessThan(24)
  expect(frames.samples).toEqual(["true", "true", "true", "true"])
  const grid = page.locator("[data-bookmark-grid]")
  const links = grid.locator("a")
  await expect(links).toHaveCount(8)
  await expect(links.last()).toHaveAttribute("href", /\/g-0\/7$/)

  // Observe the actual entry tracks at commit, independent of machine speed.
  const delays = await grid.evaluate((el) => new Promise<number[]>((resolve) => {
    const observer = new MutationObserver(() => {
      const cards = [...el.querySelectorAll<HTMLElement>('[data-bm-card-id^="g-3-"]')]
      if (cards.length !== 8) return
      observer.disconnect()
      resolve(cards.map((card) => card.getAnimations()
        .find((anim) => anim.effect?.getTiming().duration === 180)
        ?.effect?.getTiming().delay ?? -1))
    })
    observer.observe(el, { childList: true, subtree: true })
    document.querySelector<HTMLButtonElement>('[data-tab-id="g-3"]')!.click()
  }))
  expect(delays).toEqual([145, 160, 175, 190, 205, 220, 235, 250])

  await rail.locator('[aria-selected="true"]').focus()
  await page.keyboard.press("End")
  const last = rail.getByRole("tab").last()
  await expect(last).toBeFocused()
  await expect(last).toBeInViewport({ ratio: 0.99 })
  await expect(page.getByRole("tabpanel").getByRole("link").last()).toHaveText(/分组 119 书签 7/)
  await page.keyboard.press("Home")
  await expect(rail.getByRole("tab").first()).toBeInViewport({ ratio: 0.99 })
  await expect(links).toHaveCount(12)

  // Restore an expanded tab, then interrupt the next restoration. Its
  // deferred links must neither shift the footer nor leak into the new group.
  await page.locator("[data-bookmark-expand-toggle]").evaluate((button) => button.click())
  await expect(links).toHaveCount(960)
  const fullHeight = await grid.evaluate((el) => el.offsetHeight)
  const firstGroup = rail.locator('[data-tab-id="g-0"]')
  await firstGroup.click()
  await expect(links).toHaveCount(8)
  const restoredHeight = await grid.evaluate((el) => new Promise<number>((resolve) => {
    const observer = new MutationObserver(() => {
      if (!el.querySelector("[data-bookmark-batch]")) return
      observer.disconnect()
      resolve(el.offsetHeight)
    })
    observer.observe(el, { childList: true })
    document.querySelector<HTMLButtonElement>('[data-tab-id="all"]')!.click()
  }))
  expect(restoredHeight).toBe(fullHeight)
  await expect(links).toHaveCount(960)
  expect(await grid.evaluate((el) => el.offsetHeight)).toBe(fullHeight)
  await firstGroup.click()
  await rail.evaluate(async (strip) => {
    strip.querySelector<HTMLButtonElement>('[data-tab-id="all"]')!.click()
    await new Promise(requestAnimationFrame)
    strip.querySelector<HTMLButtonElement>('[data-tab-id="g-1"]')!.click()
  })
  await expect(links).toHaveCount(8)
  await expect(links.last()).toHaveAttribute("href", /\/g-1\/7$/)

  // Exercise the scrolled part of the strip, where the rail also animates.
  const middle = rail.locator('[data-tab-id="g-60"]')
  await middle.evaluate((tab) => tab.click())
  const centerOffset = (id: string) => rail.evaluate((strip, id) => {
    const tab = strip.querySelector(`[data-tab-id="${id}"]`)!.getBoundingClientRect()
    const bounds = strip.getBoundingClientRect()
    return Math.abs((tab.left + tab.right - bounds.left - bounds.right) / 2)
  }, id)
  await expect.poll(() => centerOffset("g-60")).toBeLessThan(2)
  await rail.locator('[data-tab-id="g-63"]').click()
  await expect.poll(() => centerOffset("g-63")).toBeLessThan(2)
  await expect(links.last()).toHaveAttribute("href", /\/g-63\/7$/)
})

test("leaving edit mode restores focus deep in a reopened group", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: /展开全部书签/ }).click()
  const rail = page.getByRole("tablist", { name: "书签分组" })
  await rail.getByRole("tab", { name: /常用/ }).click()
  await rail.getByRole("tab", { name: /全部/ }).click()
  const links = page.getByRole("tabpanel").getByRole("link")
  await expect(links).toHaveCount(40)
  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
  await page.locator(".bookmark-card-handle").last().focus()
  await page.keyboard.press("Escape")
  await expect(links.last()).toBeFocused()
  await expect(links).toHaveCount(40)
})

test("desktop tabs support arrow keys and direct actions restore focus", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 930 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const toolbar = page.locator("[data-bookmark-toolbar]")
  const groups = toolbar.getByRole("tablist")
  await expect(toolbar.getByRole("button")).toHaveCount(3)
  await expect
    .poll(() =>
      groups.evaluate((rail) => {
        const railWidth = rail.getBoundingClientRect().width
        const contentWidth = rail.firstElementChild!.getBoundingClientRect().width
        return Math.abs(railWidth - contentWidth)
      })
    )
    .toBeLessThan(1)
  await expect
    .poll(() =>
      toolbar.evaluate((row) => {
        const rail = row.querySelector('[role="tablist"]')!.getBoundingClientRect()
        const manager = row.querySelector('[data-morph-anchor="manage-groups"]')!.getBoundingClientRect()
        return Math.round(manager.left - rail.right)
      })
    )
    .toBe(12)
  await groups.getByRole("tab", { name: /全部/ }).focus()
  await page.keyboard.press("ArrowRight")
  const daily = groups.getByRole("tab", { name: /常用/ })
  await expect(daily).toBeFocused()
  await expect(daily).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("End")
  await expect(groups.getByRole("tab").last()).toBeFocused()

  const manager = toolbar.getByRole("button", { name: "分组管理", exact: true })
  await page.keyboard.press("Tab")
  await expect(manager).toBeFocused()
  await page.keyboard.press("Enter")
  const panel = page.getByRole("dialog", { name: "分组排序与管理" })
  await expect(panel).toBeVisible()
  await expect(groups).toHaveCSS("opacity", "1")
  await page.keyboard.press("Escape")
  await expect(panel).toHaveCount(0)
  await expect(manager).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(toolbar.getByRole("button", { name: "编辑书签" })).toBeFocused()
  await page.keyboard.press("Tab")
  const add = toolbar.getByRole("button", { name: "添加书签", exact: true })
  await expect(add).toBeFocused()
  const buttons = toolbar.getByRole("button")
  expect(await buttons.allTextContents()).toEqual(["", "", ""])
  for (const button of await buttons.all()) await expect(button).toHaveClass(/glass-pill/)
  await add.hover()
  await expect(page.getByRole("tooltip", { name: "添加书签", exact: true })).toBeVisible()
})

test("desktop bookmark actions press their icons like the header", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 930 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const header = page.getByRole("button", { name: "背景主题与备份设置", exact: true })
  const actions = page.locator("[data-bookmark-toolbar]").getByRole("button")
  await expect(actions).toHaveCount(3)
  for (const button of [header, ...await actions.all()]) {
    const icon = button.locator("svg").first()
    const restingWidth = (await icon.boundingBox())!.width
    const { x, y, width, height } = (await button.boundingBox())!
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    try {
      await expect.poll(async () => (await icon.boundingBox())!.width / restingWidth).toBeCloseTo(0.9, 2)
      expect((await button.boundingBox())!.width).toBeCloseTo(width, 2)
    } finally {
      await page.mouse.move(1, 1)
      await page.mouse.up()
    }
  }
})

test("group scroll masks fade in and out on both edges", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, auroraPaused: true },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const tabs = page.getByRole("tablist", { name: "书签分组" })
  await expect(tabs).toHaveAttribute("data-bookmark-tabs-fade-right", "true")
  await expect(tabs).toHaveCSS("mask-image", /linear-gradient/)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const alpha = ["--bookmark-tabs-left-alpha", "--bookmark-tabs-right-alpha"]

  const scrollAndMeasure = (toEnd: boolean) =>
    tabs.evaluate(
      (el, { toEnd, alpha }) =>
        new Promise<number[]>((resolve) => {
          const observer = new MutationObserver(() => {
            observer.disconnect()
            const transitions = el.getAnimations().filter(
              (animation): animation is CSSTransition =>
                animation instanceof CSSTransition &&
                alpha.includes(animation.transitionProperty)
            )
            for (const transition of transitions) {
              transition.pause()
              transition.currentTime =
                Number(transition.effect!.getTiming().duration) / 2
            }
            const style = getComputedStyle(el)
            const middle = alpha.map((property) =>
              Number(style.getPropertyValue(property))
            )
            transitions.forEach((transition) => transition.finish())
            resolve(middle)
          })
          observer.observe(el, {
            attributeFilter: [
              "data-bookmark-tabs-fade-left",
              "data-bookmark-tabs-fade-right",
            ],
          })
          el.scrollLeft = toEnd ? el.scrollWidth : 0
        }),
      { toEnd, alpha }
    )

  for (const toEnd of [true, false]) {
    for (const value of await scrollAndMeasure(toEnd)) {
      expect(value).toBeGreaterThan(0)
      expect(value).toBeLessThan(1)
    }
    await expect(tabs).toHaveCSS(alpha[0], toEnd ? "0" : "1")
    await expect(tabs).toHaveCSS(alpha[1], toEnd ? "1" : "0")
  }
})

test("the command palette can still create a group and retain its parent", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const commands = page.getByRole("dialog", { name: "全局命令面板" })
  await commands.getByRole("combobox").fill("add group")
  const command = commands.getByRole("option", { name: "新建书签分组" })
  await command.click()
  const child = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(child).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(child).toHaveCount(0)
  await expect(commands.getByRole("combobox")).toBeFocused()
  await expect(commands.getByRole("combobox")).toHaveValue("add group")
})

test("opening group management during the entrance only hides its own button", async ({
  page,
}) => {
  // Freeze time on the empty page before loading the entrance animation.
  // Leave ample headroom for WebKit's clock installation on slow workers.
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") })
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"))
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, auroraPaused: true },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const manage = page.locator('[data-morph-anchor="manage-groups"]')
  await expect(manage).toBeAttached()
  await page.clock.runFor(360)
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "pending"
  )
  const box = (await manage.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(
    page.getByRole("dialog", { name: "分组排序与管理" })
  ).toBeVisible()
  await expect(manage).toHaveCSS("pointer-events", "none")
  // The borderless trigger crossfades its own glyphs during the opening morph.
  await page.clock.runFor(160)
  await expect(manage).toHaveCSS("opacity", "0")
  const tablist = page.getByRole("tablist", { name: "书签分组" })
  await expect(
    tablist.locator('xpath=ancestor::*[@data-intro="bm-toolbar"][1]')
  ).toHaveCSS("opacity", "1")
})
