import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_GROUPS,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"
import { CUSTOM_BG_STORAGE_KEY } from "../../src/lib/customBackground"

test.describe.configure({ timeout: 60_000 })

test.beforeEach(async ({ context }) => {
  // A cross-origin abort can itself raise a pageerror in WebKit on reload.
  // An HTTP error keeps the cache untouched without masking application errors.
  await context.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      status: 503,
      headers: { "access-control-allow-origin": "*" },
      body: "offline",
    })
  )
  await context.route("https://www.google.com/**", (route) => route.abort())
  await context.addInitScript(
    ({ key, theme }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(theme))
      const write = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (
          this === localStorage &&
          sessionStorage.getItem("test:blocked-key") === name
        ) {
          throw new DOMException("Storage full", "QuotaExceededError")
        }
        return write.call(this, name, value)
      }
    },
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "dot-grid",
        auroraPaused: true,
      },
    }
  )
})

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const stored = (page: Page, key: string) =>
  page.evaluate((k) => localStorage.getItem(k), key)
const block = (page: Page, key: string) =>
  page.evaluate((k) => sessionStorage.setItem("test:blocked-key", k), key)
const importData = (page: Page, data: unknown) =>
  page.locator('input[accept="application/json"]').setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  })

test("拒绝无效记录、重复 ID、孤立书签及错误设置，已有坏数据不再导致白屏", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const errors: Error[] = []
  page.on("pageerror", (error) => errors.push(error))
  await page.goto("/")
  await page.evaluate((keys) => {
    localStorage.removeItem(keys.presetVersion)
    localStorage.setItem(keys.bookmarks, "[null]")
  }, STORAGE_KEYS)
  await page.reload()
  await expect(page.locator('[data-bm-card-id="bm-github"]')).toBeVisible()
  await button(page, "背景主题与备份设置").click()
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  const item = DEFAULT_BOOKMARKS[0]
  for (const data of [
    {},
    { bookmarks: [] },
    { version: 1, bookmarks: [null] },
    { version: 1, bookmarks: [item, item] },
    { version: 1, bookmarks: [{ ...item, groupId: "missing" }] },
    { version: 1, bookmarks: [{ ...item, url: "javascript:void(0)" }] },
    { version: 1, groups: [{ id: "all", name: "伪分组" }] },
    { version: 1, notes: [null], bookmarks: [] },
    {
      version: 1,
      todos: [{ id: "1", text: "日期越界", done: false, createdAt: 1e20 }],
    },
    { version: 1, theme: { mode: "wrong" }, todos: [] },
    { version: 1, weatherCity: { name: "上海", latitude: 460, longitude: 0 } },
    {
      version: 1,
      theme: DEFAULT_THEME,
      customBackgroundImage: "data:image/png;base64,YWJj",
    },
  ]) {
    await importData(page, data)
    const error = page
      .getByRole("dialog", { name: "背景与主题" })
      .getByRole("alert")
    await expect(error).toContainText("导入失败")
    await expect(error).toBeInViewport({ ratio: 0.95 })
    await expect(
      page.getByRole("dialog", { name: "确认导入备份" })
    ).toHaveCount(0)
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before)
    await error.getByRole("button", { name: "关闭错误提示" }).click()
    await expect(error).toHaveCount(0)
  }
  await importData(page, { version: 1, bookmarks: [] })
  await button(page, "确认导入").click()
  await page.reload()
  await expect(page.getByText("当前分组还没有书签")).toBeVisible()
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBe("[]")
  expect(errors).toEqual([])
})

test("确认前不覆盖；一项写入失败恢复其他项，成功后跨刷新可撤回", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto("/")
  await button(page, "背景主题与备份设置").click()
  const data = { version: 1, bookmarks: [], groups: DEFAULT_GROUPS.slice(0, 2) }
  const confirm = page.getByRole("dialog", { name: "确认导入备份" })
  await importData(page, data)
  await expect(confirm).toContainText("0 个书签")
  await confirm.getByRole("button", { name: "取消" }).click()
  await expect(confirm).toHaveCount(0)
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBeNull()

  await block(page, STORAGE_KEYS.groups)
  await importData(page, data)
  await button(page, "确认导入").click()
  await expect(confirm.getByRole("alert")).toContainText("保存失败，请释放")
  await expect(confirm.getByRole("alert")).toBeInViewport({ ratio: 0.95 })
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBeNull()
  expect(await stored(page, STORAGE_KEYS.groups)).toBeNull()
  await block(page, "")
  await button(page, "确认导入").click()
  await expect(confirm).toHaveCount(0)
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBe("[]")
  await page.reload()
  await button(page, "背景主题与备份设置").click()
  await button(page, "恢复导入前的备份").scrollIntoViewIfNeeded()
  await expect(button(page, "恢复默认书签与设置")).toBeInViewport({
    ratio: 0.99,
  })
  await button(page, "恢复导入前的备份").click()
  await button(page, "确认导入").click()
  await expect(confirm).toHaveCount(0)
  expect(JSON.parse((await stored(page, STORAGE_KEYS.bookmarks))!)).toEqual(
    DEFAULT_BOOKMARKS
  )
  expect(JSON.parse((await stored(page, STORAGE_KEYS.groups))!)).toEqual(
    DEFAULT_GROUPS
  )
})

test("自定义壁纸和文件信息一起恢复，保存失败不会换错图", async ({ page }) => {
  await page.goto("/")
  await button(page, "背景主题与备份设置").click()
  await page.locator('[data-background-option="custom-image"]').click()
  const upload = async (color: string) => {
    const buffer = await page.evaluate((fill) => {
      const canvas = document.createElement("canvas")
      canvas.width = 32
      canvas.height = 20
      const ctx = canvas.getContext("2d")!
      ctx.fillStyle = fill
      ctx.fillRect(0, 0, 32, 20)
      return canvas.toDataURL().split(",")[1]
    }, color)
    await page.locator('input[accept="image/*"]').setInputFiles({
      name: color + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(buffer, "base64"),
    })
    await expect(
      page.locator('[data-background-option="custom-image"]')
    ).toContainText(color + ".png")
    return stored(page, CUSTOM_BG_STORAGE_KEY)
  }
  const first = await upload("red")
  const download = page.waitForEvent("download")
  await button(page, "导出备份").click()
  const path = await (await download).path()
  const bundle = JSON.parse(await readFile(path!, "utf8"))
  expect(bundle.customBackgroundImage).toBe(first)
  const second = await upload("blue")
  expect(second).not.toBe(first)
  await importData(page, { version: 1, theme: { showSeconds: true } })
  await button(page, "确认导入").click()
  expect(await stored(page, CUSTOM_BG_STORAGE_KEY)).toBe(second)
  expect(await stored(page, STORAGE_KEYS.theme)).toContain("blue.png")
  await block(page, CUSTOM_BG_STORAGE_KEY)
  await importData(page, bundle)
  await button(page, "确认导入").click()
  await expect(page.getByText(/保存失败，请释放/)).toBeVisible()
  expect(await stored(page, CUSTOM_BG_STORAGE_KEY)).toBe(second)
  expect(await stored(page, STORAGE_KEYS.theme)).toContain("blue.png")
  await block(page, "")
  await button(page, "确认导入").click()
  await expect(
    page.locator('[data-background-option="custom-image"]')
  ).toContainText("red.png")
  await expect(
    page.locator('[data-background-layer="custom-image"] img').last()
  ).toHaveAttribute("src", first!)
  expect(await stored(page, CUSTOM_BG_STORAGE_KEY)).toBe(first)

  delete bundle.customBackgroundImage
  await importData(page, bundle)
  await button(page, "确认导入").click()
  expect(await stored(page, CUSTOM_BG_STORAGE_KEY)).toBeNull()
  expect(await stored(page, STORAGE_KEYS.theme)).not.toContain("red.png")
})

test("书签写满时不误报，刷新重试保留新增位置", async ({ page }) => {
  await page.goto("/")
  await block(page, STORAGE_KEYS.bookmarks)
  await page.getByRole("tab", { name: /常用/ }).click()
  await button(page, "添加书签").click()
  const form = page.getByRole("dialog", { name: "添加书签" })
  await form.getByLabel("网址").fill("example.org/test")
  await form.getByLabel("名称").fill("本地草稿")
  await form.getByRole("button", { name: "添加书签" }).click()
  await expect(button(page, "重试保存")).toBeVisible()
  await expect(page.getByText(/已添加书签/)).toHaveCount(0)
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBeNull()
  page.on("dialog", (dialog) => dialog.accept())
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.getByRole("tab", { name: /常用/ }).click()
  await expect(page.getByRole("link", { name: /本地草稿/ })).toBeVisible()
  await block(page, "")
  await button(page, "重试保存").click()
  await expect(button(page, "重试保存")).toHaveCount(0)
  const saved = JSON.parse((await stored(page, STORAGE_KEYS.bookmarks))!)
  expect(saved.at(-1)).toMatchObject({
    title: "本地草稿",
    groupId: "grp-daily",
  })
  expect(saved.slice(0, -1)).toEqual(DEFAULT_BOOKMARKS)
})

test("向暂存分组添加书签时，两者一起保存或一起保留草稿", async ({ page }) => {
  await page.goto("/")
  await block(page, STORAGE_KEYS.groups)
  await button(page, "分组管理").click()
  await button(page, "新建").click()
  const groupForm = page.getByRole("dialog", { name: "新建书签分组" })
  await groupForm.getByRole("textbox").fill("临时分组")
  await button(page, "创建分组").click()
  await button(page, "收起分组管理").click()
  await expect(page.getByRole("tab", { selected: true })).toContainText(
    "临时分组"
  )
  await page
    .locator('[data-morph-anchor="empty-add-bookmark"]')
    .getByRole("button")
    .click()
  const form = page.getByRole("dialog", { name: "添加书签" })
  await form.getByLabel("网址").fill("example.org/new")
  await form.getByRole("button", { name: "添加书签" }).click()
  await expect(form).toHaveCount(0)
  await expect(page.getByText(/已添加书签|已创建分组/)).toHaveCount(0)
  expect(await stored(page, STORAGE_KEYS.groups)).toBeNull()
  expect(await stored(page, STORAGE_KEYS.bookmarks)).toBeNull()
  await block(page, "")
  await button(page, "重试保存").click()
  const group = JSON.parse((await stored(page, STORAGE_KEYS.groups))!).at(-1)
  const item = JSON.parse((await stored(page, STORAGE_KEYS.bookmarks))!).at(-1)
  expect(group.name).toBe("临时分组")
  expect(item).toMatchObject({
    groupId: group.id,
    url: "https://example.org/new",
  })
})

test("跨页删除后保留编辑内容供另存；删除所选分组回到全部", async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  await Promise.all([page.goto("/"), other.goto("/")])
  await button(page, "编辑书签").click()
  await button(page, "编辑 GitHub").click()
  const title = page.getByRole("dialog").getByLabel("名称")
  await title.fill("保留草稿")
  await button(other, "编辑书签").click()
  await button(other, "删除 GitHub").click()
  await expect(page.locator('[data-bm-card-id="bm-github"]')).toHaveCount(0)
  await button(page, "保存修改").click()
  await expect(page.getByRole("alert")).toContainText("已在其他标签页删除")
  await expect(title).toHaveValue("保留草稿")
  await expect(page.getByText(/已更新书签/)).toHaveCount(0)
  await button(page, "另存为新书签").click()
  const item = JSON.parse((await stored(page, STORAGE_KEYS.bookmarks))!).at(-1)
  expect(item.id).not.toBe("bm-github")
  expect(item.title).toBe("保留草稿")
  await page.getByRole("tab", { name: /开发工具/ }).click()
  await button(other, "分组管理").click()
  await button(other, "删除分组 开发工具").click()
  await expect(page.getByRole("tab", { selected: true })).toContainText("全部")
  await expect(page.locator('[role=tab][tabindex="0"]')).toHaveCount(1)
  await expect(page.locator("[data-bm-card-id]")).toHaveCount(12)
})

test("从命令面板添加后，查看定位到折叠分组里的新卡片", async ({ page }) => {
  await page.addInitScript(
    ({ key, items }) => {
      localStorage.setItem(
        key,
        JSON.stringify(items.map((item) => ({ ...item, groupId: "grp-dev" })))
      )
    },
    { key: STORAGE_KEYS.bookmarks, items: DEFAULT_BOOKMARKS }
  )
  await page.goto("/")
  await page.getByRole("search").getByRole("textbox").focus()
  await page.keyboard.press("Control+k")
  await page.getByRole("combobox").fill("add bookmark")
  await page.getByRole("option", { name: "添加书签" }).click()
  const form = page.getByRole("dialog", { name: "添加书签" })
  await form.getByLabel("网址").fill("example.org/test")
  await form.getByLabel("名称").fill("在折叠区域")
  await form.getByRole("combobox").click()
  await form.getByRole("option", { name: "开发工具", exact: true }).click()
  await form.getByRole("button", { name: "添加书签" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByRole("tab", { selected: true })).toContainText("全部")
  await expect(page.locator("[data-bm-card-id]")).toHaveCount(12)
  await button(page, "查看").click()
  const link = page.getByRole("link", { name: /在折叠区域/ })
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport({ ratio: 0.95 })
  await expect(page.getByRole("tab", { selected: true })).toContainText(
    "开发工具"
  )
})
