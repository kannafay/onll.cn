import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, PRESET_CATALOG_VERSION, STORAGE_KEYS } from "../../src/data/presets"

test.use({ viewport: { width: 1366, height: 900 } })

async function start(page: Page, animate = true) {
  await page.clock.install()
  await page.route("https://api.open-meteo.com/**", (route) => route.abort())
  await page.addInitScript(({ key, theme }) => {
    localStorage.setItem(key, JSON.stringify(theme))
  }, {
    key: STORAGE_KEYS.theme,
    theme: { ...DEFAULT_THEME, backgroundType: "dot-grid", auroraPaused: true },
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.locator('[data-intro-phase="done"]').waitFor()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  if (animate) await page.emulateMedia({ reducedMotion: "no-preference" })
}

async function openPanel(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).evaluate((el) => el.click())
  const panel = page.locator('[role="dialog"][data-state="open"]').last()
  await panel.waitFor({ state: "attached" })
  await page.clock.runFor(112)
  return panel
}

function sample(items: Locator) {
  return items.evaluateAll((nodes) => nodes.map((el) => {
    const style = getComputedStyle(el)
    return {
      opacity: Number(style.opacity),
      y: style.transform === "none" ? 0 : new DOMMatrix(style.transform).m42,
    }
  }))
}

async function expectSequence(page: Page, items: Locator) {
  const [first, second] = await sample(items)
  expect(first.opacity).toBeGreaterThan(0)
  expect(first.opacity).toBeLessThan(1)
  expect(second.opacity).toBeLessThan(first.opacity)
  expect(Math.abs(second.y)).toBeGreaterThan(Math.abs(first.y))
  await page.clock.runFor(750)
  expect((await sample(items)).every(({ y, opacity }) => y === 0 && opacity === 1)).toBe(true)
}

test("命令和待办列表分行入场，列表以外的操作不等待最后一行", async ({ page }) => {
  await start(page)
  const commands = await openPanel(page, "打开命令面板")
  const options = commands.getByRole("option")
  const moving = (await sample(options)).filter((row) => row.opacity < 1)
  expect(moving.length).toBeGreaterThan(3)
  expect(moving.length).toBeLessThan(20)
  await expectSequence(page, options)
  await page.keyboard.press("Escape")
  await page.clock.runFor(800)
  const notes = await openPanel(page, "打开便签待办")
  await page.clock.runFor(64)
  await expectSequence(page, notes.locator(".todo-card"))
})

test("分组管理首帧只为可见区域及邻近行创建动画", async ({ page }) => {
  await page.addInitScript(({ keys, version }) => {
    const groups = Array.from({ length: 140 }, (_, index) => ({
      id: `group-${index}`, name: `分组 ${index}`, icon: "compass",
    }))
    localStorage.setItem(keys.groups, JSON.stringify(groups))
    localStorage.setItem(keys.bookmarks, "[]")
    localStorage.setItem(keys.presetVersion, version)
  }, { keys: STORAGE_KEYS, version: PRESET_CATALOG_VERSION })
  await start(page)
  const panel = await openPanel(page, "分组管理")
  const rows = panel.locator("[data-group-row]")
  await expect(rows).toHaveCount(140)
  const moving = (await sample(rows)).filter(({ opacity }) => opacity < 1)
  expect(moving.length).toBeGreaterThan(3)
  expect(moving.length).toBeLessThan(12)
  await expectSequence(page, rows)
})

test("关闭按钮与标题同步，放弃修改确认框的标题和操作也有过渡", async ({ page }) => {
  await start(page)
  const form = await openPanel(page, "添加书签")
  const [title, close] = await sample(form.locator('[data-morph-stagger]:has(h2), [aria-label="关闭弹窗"]'))
  expect(title.opacity).toBeGreaterThan(0)
  expect(title.opacity).toBeLessThan(1)
  expect(close.opacity).toBeCloseTo(title.opacity, 2)
  expect(close.y).toBeCloseTo(title.y, 1)
  await page.clock.runFor(750)
  await form.getByLabel("网址").fill("example.org")
  await page.keyboard.press("Escape")
  const confirm = page.getByRole("dialog", { name: "放弃未保存的修改" })
  await confirm.waitFor({ state: "attached" })
  await page.clock.runFor(96)
  await expectSequence(page, confirm.locator("[data-morph-stagger]"))
  await expect(confirm.getByRole("button", { name: "继续编辑" })).toBeFocused()
})

test("手机分组列表逐项出现，按压和释放按钮的缩放均有过渡", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  const menu = await openPanel(page, "全部分组与书签操作")
  await expectSequence(page, menu.getByRole("group", { name: "书签分组" }).getByRole("button"))
  for (const name of ["收起书签操作", "添加书签"]) {
    await expect(menu.getByRole("button", { name })).toHaveCSS("transition-property", /scale/)
  }
})

test("减少动态时内容直接可用，没有留在过渡起点的行", async ({ page }) => {
  await start(page, false)
  const panel = await openPanel(page, "打开命令面板")
  const items = panel.locator("[data-morph-stagger], [cmdk-item]")
  expect(await items.count()).toBeGreaterThan(20)
  expect((await sample(items)).every(({ opacity, y }) => opacity === 1 && y === 0)).toBe(true)
  await expect(panel.getByRole("combobox")).toBeFocused()
})

test("入口没有可见尺寸时，命令面板仍分行入场且中途反开不会半透明", async ({ page }) => {
  await start(page)
  // Simulate a toolbar control hidden by a responsive layout change.
  await page.getByRole("button", { name: "打开命令面板" })
    .evaluate((button) => { button.style.display = "none" })
  const frame = page.locator('[data-slot="morph-surface-shell"][aria-label="全局命令面板"]')
  const shell = frame.locator('[data-slot="morph-surface-content"]').locator("..")
  await page.keyboard.press("Control+k")
  await page.clock.runFor(112)
  await expectSequence(page, frame.getByRole("option"))
  await page.keyboard.press("Escape")
  await page.clock.runFor(144)
  const [closing] = await sample(shell)
  expect(closing.opacity).toBeGreaterThan(0)
  expect(closing.opacity).toBeLessThan(1)
  await page.keyboard.press("Control+k")
  await page.clock.runFor(800)
  await expect(frame).toHaveAttribute("data-state", "open")
  await expect(shell).toHaveCSS("opacity", "1")
  await expect(frame.getByRole("combobox")).toBeFocused()
})

test("分组菜单退场时连续按两次 Escape 会逐层关闭", async ({ page }) => {
  await start(page)
  const form = await openPanel(page, "添加书签")
  await page.clock.runFor(750)
  const picker = form.getByRole("combobox")
  await picker.evaluate((button) => {
    button.focus()
    button.click()
  })
  await page.clock.runFor(400)
  await expect(picker).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("Escape")
  await page.clock.runFor(16)
  await expect(picker).toHaveAttribute("aria-expanded", "false")
  await expect(form).toHaveAttribute("data-state", "open")
  await page.keyboard.press("Escape")
  await page.clock.runFor(800)
  await expect(page.getByRole("dialog", { name: "添加书签" })).toHaveCount(0)
})
