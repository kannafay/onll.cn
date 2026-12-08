import { expect, test, type Page } from "@playwright/test"
import { PRESET_CATALOG_VERSION, STORAGE_KEYS } from "../../src/data/presets"

async function openBookmarkForm(page: Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "新增标签", exact: true }).click()
  return page.getByRole("dialog", { name: "添加书签", exact: true })
}

test("新增标签从全部打开需要选分组，从单个分组打开时预选该分组", async ({ page }) => {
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
  const add = page.getByRole("button", { name: "新增标签", exact: true })
  await add.click()
  await expect(group).toHaveText("AI 与效率")
  await page.keyboard.press("Escape")
  await page.getByRole("tab", { name: /全部/ }).click()
  await add.click()
  await expect(group).toHaveText("选择分组")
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
  test(`分组下拉在 ${count} 个选项时分别预留滚动空间`, async ({ page }) => {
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
    if (count > 2) {
      await expect
        .poll(() =>
          menu.evaluate((el) => {
            const track = el.querySelector(".os-scrollbar-vertical")
            const row = el.querySelector('[role="option"]')
            if (!row || !track) return 0
            return (
              track.getBoundingClientRect().left -
              row.getBoundingClientRect().right
            )
          })
        )
        .toBeGreaterThanOrEqual(3)
    } else {
      await expect
        .poll(() =>
          menu.evaluate((el) => {
            const box = el.getBoundingClientRect()
            const row = el
              .querySelector('[role="option"]')!
              .getBoundingClientRect()
            return Math.abs(row.left - box.left - (box.right - row.right))
          })
        )
        .toBeLessThanOrEqual(2)
    }
    await page.keyboard.press("End")
    await page.keyboard.press("Enter")
    await expect(menu).toHaveCount(0)
    await expect(combo).toHaveText(groups.at(-1)!.name)
    await expect(combo).toBeFocused()
  })
}
