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
