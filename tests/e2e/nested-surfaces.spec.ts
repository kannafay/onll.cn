import { expect, test } from "@playwright/test"

test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
})

test("重置确认收回原按钮，上一级保留在原位", async ({ page }) => {
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const settings = page.locator('[role="dialog"][aria-label="背景与主题"]')
  const reset = settings.getByRole("button", { name: "恢复默认书签与设置" })
  await expect(reset).toBeVisible()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const openerBox = (await reset.boundingBox())!
  await reset.click()
  const confirm = page.getByRole("dialog", { name: "确认恢复默认设置" })
  await expect(confirm).toBeFocused()
  await expect(settings).toHaveAttribute("data-state", "open")
  // Sample the closing frames. A fade at the centre would never reach the opener.
  const path = await confirm.evaluateHandle((el) => {
    const boxes: { x: number; y: number; width: number }[] = []
    function sample() {
      if (!el.isConnected) return
      if (el.dataset.state === "closed") {
        const r = el.getBoundingClientRect()
        boxes.push({ x: r.x, y: r.y, width: r.width })
      }
      requestAnimationFrame(sample)
    }
    sample()
    return boxes
  })
  await confirm.getByRole("button", { name: "取消", exact: true }).click()
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await expect(settings).toHaveAttribute("data-state", "open")
  const frames = await path.jsonValue()
  expect(
    frames.some(
      (box) =>
        Math.abs(box.x - openerBox.x) < 30 &&
        Math.abs(box.y - openerBox.y) < 30 &&
        Math.abs(box.width - openerBox.width) < 32
    )
  ).toBe(true)
  await reset.click()
  await expect(confirm).toBeVisible()
  await page.mouse.click(4, 4)
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await reset.click()
  await confirm.getByRole("button", { name: "确认重置" }).click()
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(settings).toHaveCount(0)
})

test("命令面板、书签表单和分组下拉按层级关闭", async ({ page }) => {
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const palette = page.getByRole("dialog", { name: "全局命令面板" })
  const search = palette.getByRole("combobox")
  await search.fill("add bookmark")
  await palette.getByRole("option", { name: "新增书签卡片" }).click()
  const form = page.getByRole("dialog", { name: "添加书签", exact: true })
  const group = form.getByRole("combobox")
  await group.click()
  await expect(form.getByRole("listbox")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(form.getByRole("listbox")).toHaveCount(0)
  await expect(group).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(search).toBeFocused()
  await expect(search).toHaveValue("add bookmark")
  await page.keyboard.press("Escape")
  await expect(palette).toHaveCount(0)
})

test("分组管理保留在新建与编辑弹窗下方，平级工具仍然互相切换", async ({
  page,
}) => {
  await page.getByRole("button", { name: "分组与书签管理" }).click()
  const manage = page.locator('[role="dialog"][aria-label="分组排序与管理"]')
  const create = manage.getByRole("button", { name: "新建", exact: true })
  await create.click()
  const form = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(form).toBeVisible()
  await expect(manage).toHaveAttribute("data-state", "open")
  await form.getByRole("textbox").fill("测试分组")
  await form.getByRole("button", { name: "创建分组" }).click()
  await expect(create).toBeFocused()
  const edit = manage.getByRole("button", {
    name: "编辑分组 测试分组",
    exact: true,
  })
  await edit.click()
  await expect(page.getByRole("dialog", { name: "编辑书签分组" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(edit).toBeFocused()
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await expect(page.getByRole("dialog", { name: "背景与主题" })).toBeVisible()
  await expect(manage).toHaveCount(0)
})
