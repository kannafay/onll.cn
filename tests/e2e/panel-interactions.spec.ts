import { expect, test, type Page } from "@playwright/test"
import { PRESET_CATALOG_VERSION, STORAGE_KEYS } from "../../src/data/presets"

async function openBookmarkForm(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "添加书签", exact: true }).click()
  return page.getByRole("dialog", { name: "添加书签", exact: true })
}

test("添加书签从全部打开需要选分组，从单个分组打开时预选该分组", async ({ page }) => {
  const dialog = await openBookmarkForm(page)
  const group = dialog.getByRole("combobox")
  const submit = dialog.getByRole("button", { name: "添加书签", exact: true })
  await expect(group).toHaveText("选择分组")
  await dialog.getByLabel("网址").fill("https://example.org")
  await dialog.getByLabel("名称").fill("测试书签")
  await submit.click()
  await expect(dialog.getByRole("alert")).toHaveText("请选择所属分组")
  await expect(group).toBeFocused()
  await group.click()
  await expect(dialog.getByRole("option", { selected: true })).toHaveCount(0)
  await dialog.getByRole("option", { name: "开发工具", exact: true }).click()
  await expect(group).toHaveText("开发工具")
  await submit.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText("已添加书签「测试书签」", { exact: true })).toBeVisible()
  await page.getByRole("tab", { name: /AI 与效率/ }).click()
  const add = page.getByRole("button", { name: "添加书签", exact: true })
  await add.click()
  await expect(group).toHaveText("AI 与效率")
  await page.keyboard.press("Escape")
  await page.getByRole("tab", { name: /全部/ }).click()
  await add.click()
  await expect(group).toHaveText("选择分组")
})

test("调整窗口高度时书签正文保留滚动位置，内容放得下时隐藏滑块", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 460 })
  const dialog = await openBookmarkForm(page)
  const body = dialog.locator('[data-slot="morph-surface-body"]')
  const viewport = body.locator(":scope > [data-overlayscrollbars-viewport]")
  const rail = body.locator(":scope > .os-scrollbar-vertical")
  await expect(rail).toHaveCSS("opacity", "1")
  const width = await dialog.locator("form").evaluate((form) => form.offsetWidth)
  const height = await viewport.evaluate((el) => {
    el.scrollTop = 70
    return el.clientHeight
  })
  await page.setViewportSize({ width: 1280, height: 462 })
  await expect(viewport).toHaveJSProperty("clientHeight", height + 2)
  await expect(viewport).toHaveJSProperty("scrollTop", 70)
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(rail).toHaveCSS("opacity", "0")
  await expect(dialog.locator("form")).toHaveJSProperty("offsetWidth", width)
  await expect(dialog.getByRole("button", { name: "取消" })).toBeInViewport()
})

test("待办编辑框出现滚动条时保持宽度和输入焦点", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开便签待办" }).click()
  const card = page.locator(".todo-card").first()
  await card.hover()
  await card.getByRole("button", { name: "编辑待办" }).click()
  const field = card.getByRole("textbox", { name: "待办内容" })
  const rail = card.locator(".os-scrollbar-vertical")
  await field.fill("短文本")
  await expect(rail).toHaveCSS("opacity", "0")
  const width = await field.evaluate(el => el.clientWidth)
  await field.fill("长文本\n".repeat(20))
  await expect(rail).toHaveCSS("opacity", "1")
  await expect(field).toHaveJSProperty("clientWidth", width)
  await expect(field).toBeFocused()
  await field.fill("短文本")
  await expect(rail).toHaveCSS("opacity", "0")
  await expect(field).toHaveJSProperty("clientWidth", width)
})

test("长便签首次加载正文时就显示滚动条", async ({ page }) => {
  await page.addInitScript((keys) => {
    localStorage.setItem(keys.theme, JSON.stringify({ backgroundType: "dot-grid" }))
    localStorage.setItem(keys.notes, JSON.stringify([{
      id: "long", title: "长便签", content: "<p>便签正文</p>".repeat(42), updatedAt: Date.now(),
    }]))
  }, STORAGE_KEYS)
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开便签待办" }).click()
  const visible = await page.getByRole("tab", { name: /随手便签/ }).evaluate(async (tab) => {
    tab.click()
    while (!document.querySelector(".notes-document .onll-tiptap p")) {
      await new Promise(requestAnimationFrame)
    }
    const rail = document.querySelector(".notes-pane .os-scrollbar-vertical")
    return rail && getComputedStyle(rail).opacity === "1"
  })
  expect(visible).toBe(true)
})

test("命令面板打开即可输入，能找到靠后的书签并重新打开", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const opener = page.getByRole("button", { name: "打开命令面板", exact: true })
  await opener.click()
  const dialog = page.getByRole("dialog", { name: "全局命令面板" })
  const input = dialog.getByRole("combobox")
  await expect(input).toBeFocused()
  await page.keyboard.type("Spotify")
  await expect(input).toHaveValue("Spotify")
  await expect(
    dialog.getByRole("option", { name: /Spotify.*spotify\.com/i })
  ).toBeVisible()
  await expect
    .poll(() => dialog.evaluate((el) => getComputedStyle(el).opacity))
    .toBe("1")
  await page.keyboard.press("Escape")
  await expect(opener).toBeFocused()
  await page.keyboard.press("Control+k")
  await expect(input).toBeFocused()
  await expect(input).toHaveValue("")
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  const searchOpener = page.getByRole("button", { name: "Ctrl K 命令面板", exact: true })
  await searchOpener.click()
  await expect(input).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(searchOpener).toBeFocused()
})

test("命令面板的滚动条不挤压结果，拖动后可以继续输入", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "全局命令面板" })
  const input = dialog.getByRole("combobox")
  const list = dialog.getByRole("listbox")
  const rail = dialog.locator(".os-scrollbar-vertical")
  await expect(rail).toHaveCSS("opacity", "1")
  const row = list.getByRole("option").first()
  const width = await row.evaluate(el => el.clientWidth)
  const thumb = (await rail.locator(".os-scrollbar-handle").boundingBox())!
  const x = thumb.x + thumb.width / 2
  await page.mouse.move(x, thumb.y + 5)
  await page.mouse.down()
  await page.mouse.move(x, thumb.y + 120, { steps: 6 })
  await page.mouse.up()
  await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await expect(input).toBeFocused()
  await page.keyboard.type("Spotify")
  await expect(rail).toHaveCSS("opacity", "0")
  await expect(row).toHaveJSProperty("clientWidth", width)
  await input.clear()
  await expect(rail).toHaveCSS("opacity", "1")
  await expect(row).toBeInViewport()
  await expect(row).toHaveJSProperty("clientWidth", width)
  await page.keyboard.press("End")
  await expect(list.getByRole("option").last()).toBeInViewport()
})

test("图标标签页可往返切换，保留已选配色和键盘焦点", async ({ page }) => {
  const dialog = await openBookmarkForm(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const auto = dialog.getByRole("tab", { name: "自动获取" })
  const preset = dialog.getByRole("tab", { name: "预设图标" })
  const panel = dialog.getByRole("tabpanel", { name: "预设图标" })
  const transitions = await dialog.evaluateHandle((el) => {
    const seen = new Set<string>()
    el.addEventListener("transitionrun", (event) => {
      if (
        event.target instanceof Element &&
        event.target.matches('[role="tabpanel"]')
      ) {
        seen.add((event as TransitionEvent).propertyName)
      }
    })
    return seen
  })
  await auto.focus()
  await page.keyboard.press("ArrowRight")
  await expect(preset).toBeFocused()
  await expect
    .poll(() => transitions.evaluate((seen) => [...seen]))
    .toEqual(expect.arrayContaining(["opacity", "transform"]))
  const swatch = panel.getByRole("button", { name: /^颜色 / }).nth(1)
  await swatch.click()
  await expect(swatch).toHaveAttribute("aria-pressed", "true")
  await preset.focus()
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowRight")
  await expect(dialog.getByRole("tabpanel")).toHaveCount(1)
  await expect(preset).toBeFocused()
  await expect(swatch).toHaveAttribute("aria-pressed", "true")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.keyboard.press("ArrowLeft")
  const activePanel = dialog.getByRole("tabpanel", { name: "自动获取" })
  await expect(activePanel).toBeVisible()
  await expect(activePanel).toHaveCSS("transition-duration", "0s")
  await expect(panel).toHaveCount(0)
})

for (const count of [2, 18]) {
  test(`分组下拉在 ${count} 个选项时保持两侧等距`, async ({ page }) => {
    const groups = Array.from({ length: count }, (_, index) => ({
      id: `fixture-${index}`,
      name: `书签分组 ${index + 1}`,
      icon: "compass",
    }))
    await page.addInitScript(
      ({ groups, keys, version }) => {
        localStorage.setItem(keys.groups, JSON.stringify(groups))
        localStorage.setItem(keys.presetVersion, version)
      },
      { groups, keys: STORAGE_KEYS, version: PRESET_CATALOG_VERSION }
    )
    const dialog = await openBookmarkForm(page)
    const combo = dialog.getByRole("combobox")
    await combo.click()
    const menu = dialog.getByRole("listbox")
    const options = menu.getByRole("option")
    await expect(options).toHaveCount(count)
    const rail = menu.locator(".os-scrollbar-vertical")
    await expect(rail).toHaveCSS("opacity", count > 2 ? "1" : "0")
    const box = (await menu.boundingBox())!
    const row = (await options.first().boundingBox())!
    expect(row.x - box.x).toBeCloseTo(box.x + box.width - row.x - row.width, 0)
    if (count > 2) {
      const thumb = (await rail.locator(".os-scrollbar-handle").boundingBox())!
      expect(box.x + box.width - thumb.x - thumb.width).toBeCloseTo(5, 0)
      expect(thumb.x).toBeGreaterThanOrEqual(row.x + row.width)
    }
    await page.keyboard.press("End")
    await page.keyboard.press("Enter")
    await expect(menu).toHaveCount(0)
    await expect(combo).toHaveText(groups.at(-1)!.name)
    await expect(combo).toBeFocused()
  })
}
