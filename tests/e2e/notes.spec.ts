import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"

const key = "onll:notes:v1"
const initial = [
  {
    id: "first",
    title: "第一篇",
    content: "<p>原始正文</p>",
    updatedAt: 1700000000000,
  },
  {
    id: "second",
    title: "第二篇",
    content: "<p>第二段</p>",
    updatedAt: 1700000000001,
  },
]

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, initial }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(initial))
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        const failure = sessionStorage.getItem("test:storage-failure")
        if (
          (failure && name === key) ||
          (failure === "both" && name === key + ":tab-draft")
        ) {
          throw new DOMException("Test quota reached", "QuotaExceededError")
        }
        return write.call(this, name, value)
      }
    },
    { key, initial }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
})

async function openNotes(page: Page) {
  await page.getByRole("button", { name: "打开便签待办" }).click()
  await page.getByRole("tab", { name: /随手便签/ }).click()
  await expect(page.getByRole("textbox", { name: "便签标题" })).toBeVisible()
}

test("连续切换便签时标题即时跟随，输入与撤销只影响当前便签", async ({ page }) => {
  await openNotes(page)
  const body = page.getByLabel("便签正文")
  await expect(body).toContainText("原始正文")
  const titles = await page.getByRole("tablist", { name: "便签列表" }).evaluate(async (list) => {
    const titles = []
    for (const id of ["second", "first", "second"]) {
      list.querySelector<HTMLButtonElement>(`[data-note-tab-id="${id}"]`)!.click()
      await new Promise(requestAnimationFrame)
      titles.push(document.querySelector<HTMLInputElement>('[aria-label="便签标题"]')?.value)
    }
    return titles
  })
  expect(titles).toEqual(["第二篇", "第一篇", "第二篇"])
  await expect(body).toContainText("第二段")
  await body.click()
  await page.keyboard.type("test")
  await expect(body).toContainText("test")
  await page.keyboard.press("Control+z")
  await expect(body).toHaveText("第二段")
  await body.fill("仅更新第二篇")
  await page.getByRole("tab", { name: "第一篇" }).click()
  await expect(body).toHaveText("原始正文")
  await expect.poll(() => page.evaluate((key) =>
    JSON.parse(localStorage.getItem(key)!).map((note: { content: string }) => note.content), key
  )).toEqual(["<p>原始正文</p>", "<p>仅更新第二篇</p>"])
})

test("保留未保存草稿，刷新后可重试并保留其他标签页的编辑", async ({
  page,
  context,
}) => {
  test.slow()
  await openNotes(page)
  await page.evaluate(() =>
    sessionStorage.setItem("test:storage-failure", "local")
  )
  const title = page.getByRole("textbox", { name: "便签标题" })
  await title.fill("未保存的标题")
  await expect(page.getByText("便签未保存到本机")).toBeVisible()
  await expect(page.getByText("尚未保存", { exact: true })).toBeVisible()
  await expect(page.getByText(/已自动保存/)).toHaveCount(0)
  expect(
    await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k)!)[0].title,
      key
    )
  ).toBe("第一篇")

  page.on("dialog", (dialog) => dialog.accept())
  await page.reload({ waitUntil: "domcontentloaded" })
  await openNotes(page)
  await expect(title).toHaveValue("未保存的标题")
  await expect(page.getByText(/草稿已暂存在此标签页/)).toBeVisible()

  const other = await context.newPage()
  // Only a same-origin document is needed to produce a real storage event.
  await other.route("**/test-storage-peer", route => route.fulfill({
    contentType: "text/html", body: "<!doctype html><title>Storage peer</title>",
  }))
  await other.goto("/test-storage-peer", { waitUntil: "domcontentloaded" })
  await other.evaluate((k) => {
    const values = JSON.parse(localStorage.getItem(k)!)
    values[0].content = "<p>另一标签页更新了正文</p>"
    values[1].title = "另一标签页更新了第二篇"
    localStorage.setItem(k, JSON.stringify(values))
  }, key)
  await expect(title).toHaveValue("未保存的标题")
  await page.evaluate(() => sessionStorage.removeItem("test:storage-failure"))
  await page.getByRole("button", { name: "重试保存" }).click()
  await expect(page.getByText(/已自动保存/)).toBeVisible()
  await expect(page.getByText("便签未保存到本机")).toHaveCount(0)
  const values = await other.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    key
  )
  expect(values[0]).toMatchObject({
    title: "未保存的标题",
    content: "<p>另一标签页更新了正文</p>",
  })
  expect(values[1].title).toBe("另一标签页更新了第二篇")
  expect(
    await page.evaluate((k) => sessionStorage.getItem(k + ":tab-draft"), key)
  ).toBeNull()
})

test("全部存储禁写时可导出内存中的最新正文", async ({ page }) => {
  await openNotes(page)
  await page.evaluate(() =>
    sessionStorage.setItem("test:storage-failure", "both")
  )
  await page.getByLabel("便签正文").fill("仅存在内存的正文")
  await expect(page.getByText(/草稿仅在内存中/)).toBeVisible()
  await expect(page.getByText(/已自动保存/)).toHaveCount(0)
  const downloadEvent = page.waitForEvent("download")
  await page.getByRole("button", { name: "导出备份", exact: true }).click()
  const download = await downloadEvent
  const backup = JSON.parse(await readFile((await download.path())!, "utf8"))
  expect(backup.notes[0].content).toContain("仅存在内存的正文")
})

test("删除后可在面板内撤销，标题、正文和顺序均能恢复", async ({ page }) => {
  await openNotes(page)
  await page.getByRole("button", { name: "删除便签", exact: true }).click()
  const undo = page.getByRole("button", { name: "撤销删除便签" })
  await expect(undo).toBeVisible()
  await expect(page.getByRole("textbox", { name: "便签标题" })).toHaveValue(
    "第二篇"
  )
  await undo.click()
  await expect(page.getByRole("textbox", { name: "便签标题" })).toHaveValue(
    "第一篇"
  )
  await expect(page.getByLabel("便签正文")).toContainText("原始正文")
  expect(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
  ).toEqual(initial)
})

test("待办卡片悬停或键盘聚焦时显示右上角操作", async ({ page }) => {
  await page.getByRole("button", { name: "打开便签待办" }).click()
  const drawer = page.getByRole("dialog", { name: "待办与便签" })
  const cards = drawer.locator(".todo-card")
  const card = cards.first()
  const actions = card.locator(".todo-card-actions")
  const edit = card.getByRole("button", { name: "编辑待办" })
  const remove = card.getByRole("button", { name: "删除待办" })
  await expect(actions).toHaveCSS("opacity", "0")
  const restingBox = await card.boundingBox()
  await card.hover()
  await expect(actions).toHaveCSS("opacity", "1")
  await expect(edit.locator("svg.lucide-pencil")).toHaveCount(1)
  await expect(remove.locator("svg.lucide-trash-2")).toHaveCount(1)
  expect(await card.boundingBox()).toEqual(restingBox)

  const corner = await remove.evaluate((button) => {
    const card = button.closest(".todo-card")!.getBoundingClientRect()
    const hit = button.getBoundingClientRect()
    const fill = getComputedStyle(button, "::before")
    return {
      radius: fill.borderRadius,
      size: [fill.width, fill.height],
      top: hit.top - card.top + parseFloat(fill.top),
      right: card.right - hit.right + parseFloat(fill.right),
    }
  })
  expect(corner.radius).toBe("4px")
  expect(corner.size).toEqual(["22px", "22px"])
  expect(corner.top).toBeCloseTo(8, 1)
  expect(corner.right).toBeCloseTo(8, 1)

  const otherCard = cards.nth(1)
  await otherCard.hover()
  await expect(actions).toHaveCSS("opacity", "0")
  const lastDelete = otherCard.getByRole("button", { name: "删除待办" })
  await page.mouse.move(1, 1)
  await page.keyboard.press("Shift+Tab")
  await expect(lastDelete).toBeFocused()
  await expect(otherCard.locator(".todo-card-actions")).toHaveCSS("opacity", "1")
})

test("待办可取消编辑、保存原卡片并删除指定事项", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "打开便签待办" })
  await trigger.click()
  const drawer = page.getByRole("dialog", { name: "待办与便签" })
  const card = drawer.locator(".todo-card").first()
  const checkbox = card.getByRole("checkbox")
  const edit = card.getByRole("button", { name: "编辑待办" })
  const editor = card.getByRole("textbox", { name: "待办内容" })
  const originalText = "整理常用书签分组，按自己的习惯增删卡片"
  await card.hover()
  await edit.click()
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue(originalText)
  await editor.fill("  ")
  await expect(card.getByRole("button", { name: "保存待办" })).toBeDisabled()
  await editor.press("Enter")
  await card.getByRole("button", { name: "取消编辑" }).click()
  await expect(card.getByText(originalText)).toBeVisible()
  await expect(checkbox).toBeFocused()

  await checkbox.click()
  await edit.click()
  await editor.fill("  更新后的待办  ")
  await editor.press("Enter")
  await expect(card.getByText("更新后的待办", { exact: true })).toBeVisible()
  await expect(checkbox).toBeChecked()

  await page.reload({ waitUntil: "domcontentloaded" })
  await trigger.click()
  await expect(checkbox).toHaveAccessibleName("标记 更新后的待办")
  await expect(checkbox).toBeChecked()
  await card.hover()
  await card.getByRole("button", { name: "删除待办" }).click()
  await expect(drawer.getByText("更新后的待办", { exact: true })).toHaveCount(0)
  await expect(drawer.getByText("按 Ctrl + K 体验全局命令面板", { exact: true })).toBeVisible()
})

test.describe("触屏上的待办", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test("可直接点按编辑和删除操作", async ({ page }) => {
    await page.getByRole("button", { name: "打开便签待办" }).tap()
    const drawer = page.getByRole("dialog", { name: "待办与便签" })
    const card = drawer.locator(".todo-card").first()
    await expect(card.locator(".todo-card-actions")).toHaveCSS("opacity", "1")
    await card.getByRole("button", { name: "编辑待办" }).tap()
    await card.getByRole("textbox", { name: "待办内容" }).fill("触屏编辑")
    await card.getByRole("button", { name: "保存待办" }).tap()
    await expect(card.getByText("触屏编辑", { exact: true })).toBeVisible()
    await card.getByRole("button", { name: "删除待办" }).tap()
    await expect(drawer.getByText("触屏编辑", { exact: true })).toHaveCount(0)
  })
})
