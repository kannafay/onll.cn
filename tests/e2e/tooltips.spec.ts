import { expect, test } from "@playwright/test"

test("bookmark actions use the shared tooltip for pointer and keyboard input", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "编辑卡片布局", exact: true }).click()
  const card = page.locator('[data-bm-card-id="bm-github"]')
  const edit = card.getByRole("button", { name: "编辑 GitHub", exact: true })
  const remove = card.getByRole("button", { name: "删除 GitHub", exact: true })
  await edit.hover()
  await expect(page.getByRole("tooltip", { name: "编辑书签" })).toBeVisible()
  await expect(edit).toHaveAccessibleDescription("编辑书签")
  await page.mouse.move(1, 1)
  await edit.focus()
  await page.keyboard.press("Tab")
  await expect(remove).toBeFocused()
  await expect(page.getByRole("tooltip", { name: "删除书签" })).toBeVisible()
  await expect(remove).toHaveAccessibleDescription("删除书签")
  await expect(page.locator("body [title]")).toHaveCount(0)

  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await expect(page.getByRole("dialog", { name: "背景与主题" })).toBeVisible()
  await expect(page.locator("body [title]")).toHaveCount(0)
})
