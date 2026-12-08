import { expect, test } from "@playwright/test"

test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
})

test("notes keeps Tab in the drawer and returns to its button on Escape", async ({
  page,
}) => {
  const notes = page.getByRole("button", { name: "打开便签待办" })
  await notes.focus()
  await page.keyboard.press("Enter")
  const drawer = page.getByRole("dialog", { name: "待办与便签" })
  await expect(drawer).toBeFocused()
  await expect(page.locator("#root")).toHaveJSProperty("inert", true)
  await page.keyboard.press("Shift+Tab")
  await expect(
    drawer.getByRole("button", { name: "删除待办" }).last()
  ).toBeFocused()
  await page.keyboard.press("Tab")
  const close = drawer.getByRole("button", { name: "关闭弹窗" })
  await expect(close).toBeFocused()
  await page.keyboard.press("/")
  await expect(close).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(notes).toBeFocused()
  await expect(page.locator("#root")).toHaveJSProperty("inert", false)
})

test("a nested command returns to the palette, then to the original field", async ({
  page,
}) => {
  const search = page.getByRole("search").getByRole("textbox")
  await search.focus()
  await page.keyboard.press("Control+k")
  const command = page.getByRole("dialog", { name: "全局命令面板" })
  await expect(command.locator("[data-slot=command-input]")).toBeFocused()
  await command.locator("[data-slot=command-input]").dispatchEvent("keydown", {
    key: "Escape",
    isComposing: true,
  })
  await expect(command).toHaveAttribute("data-state", "open")
  await command.getByRole("combobox").fill("todo")
  await command.getByText("打开待办与便签", { exact: true }).click()
  const drawer = page.getByRole("dialog", { name: "待办与便签" })
  await expect(drawer).toBeFocused()
  await page.keyboard.press("Control+k")
  await expect(drawer).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(command.getByRole("combobox")).toBeFocused()
  await expect(command.getByRole("combobox")).toHaveValue("todo")
  await page.keyboard.press("Escape")
  await expect(search).toBeFocused()
})

test("selecting a search engine can explicitly focus the homepage input", async ({
  page,
}) => {
  const trigger = page.getByRole("button", { name: /切换搜索引擎，当前为/ })
  await trigger.focus()
  await page.keyboard.press("Enter")
  const menu = page.getByRole("dialog", { name: "切换搜索引擎" })
  await expect(menu).toBeFocused()
  await expect(page.locator("#root")).toHaveJSProperty("inert", false)
  await menu.getByRole("button", { name: "Bing" }).click()
  await expect(page.getByRole("search").getByRole("textbox")).toBeFocused()
})

test.describe("touch screen", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })

  test("opening a modal avoids immediately focusing a text field", async ({
    page,
  }) => {
    const picker = page.getByRole("button", { name: "全部分组与书签操作" })
    await picker.tap()
    const menu = page.getByRole("dialog", { name: "全部分组与书签操作" })
    await menu.getByRole("button", { name: "新增标签", exact: true }).tap()
    const dialog = page.getByRole("dialog", { name: "添加书签", exact: true })
    await expect(dialog).toBeFocused()
    await expect(dialog.getByRole("combobox")).toHaveText("选择分组")
    await page.keyboard.press("Escape")
    await expect(menu.getByRole("button", { name: "新增标签", exact: true })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(picker).toBeFocused()
  })
})
