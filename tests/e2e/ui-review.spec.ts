import { expect, test, type Page } from "@playwright/test"
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_GROUPS,
  DEFAULT_THEME,
  PRESET_CATALOG_VERSION,
  STORAGE_KEYS,
} from "../../src/data/presets"

test.describe.configure({ timeout: 60000 })

test.beforeEach(async ({ context }) => {
  await context.route("https://api.open-meteo.com/**", (r) =>
    r.fulfill({ status: 503, body: "offline" })
  )
  await context.route("https://www.google.com/**", (r) => r.abort())
  await context.addInitScript(
    ({ key, theme }) => {
      localStorage.setItem(key, JSON.stringify(theme))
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

test("同时编辑同一书签时合并不同字段，同一字段冲突保留草稿", async ({
  page,
  context,
}) => {
  const other = await context.newPage()
  const edit = async (p: Page) => {
    await p.goto("/")
    await button(p, "编辑书签").click()
    await button(p, "编辑 GitHub").click()
  }
  await Promise.all([edit(page), edit(other)])
  const name = page.getByLabel("名称", { exact: true })
  const url = other.getByLabel("网址", { exact: true })
  await name.fill("常用代码")
  await url.fill("https://github.com/issues")
  await button(other, "保存修改").click()
  const link = page.locator('[data-bm-card-id="bm-github"]')
  const saved = () =>
    page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key)!).find(
          (b: { id: string }) => b.id === "bm-github"
        ),
      STORAGE_KEYS.bookmarks
    )
  await expect(link).toContainText("GitHub")
  await button(page, "保存修改").click()
  await expect
    .poll(saved)
    .toMatchObject({ title: "常用代码", url: "https://github.com/issues" })
  for (const p of [page, other]) await button(p, "编辑 常用代码").click()
  await name.fill("保留我的名称")
  await other.getByLabel("名称", { exact: true }).fill("外部新名称")
  await button(other, "保存修改").click()
  await expect(link).toContainText("外部新名称")
  await button(page, "保存修改").click()
  await expect(page.getByRole("alert")).toContainText("其他标签页修改")
  await expect(name).toHaveValue("保留我的名称")
  await expect.poll(saved).toMatchObject({ title: "外部新名称" })
  await button(page, "另存为新书签").click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("跨页分组变更尚未通知界面时也保留最新图标并防止覆盖名称", async ({
  page,
}) => {
  await page.goto("/")
  await button(page, "分组管理").click()
  const edit = async (name: string, nextName: string) => {
    await button(page, "编辑分组 " + name).click()
    await page
      .getByRole("dialog", { name: "编辑书签分组" })
      .getByRole("textbox")
      .fill(nextName)
  }
  // A same-document write simulates the gap before a storage event arrives.
  const write = (name: string) =>
    page.evaluate(
      ({ key, groups }) => localStorage.setItem(key, JSON.stringify(groups)),
      {
        key: STORAGE_KEYS.groups,
        groups: DEFAULT_GROUPS.map((g, i) =>
          i ? g : { ...g, name, icon: "code" }
        ),
      }
    )
  await edit("常用", "本地编辑")
  await write("常用")
  await button(page, "保存分组").click()
  const saved = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!)[0],
      STORAGE_KEYS.groups
    )
  await expect.poll(saved).toMatchObject({ name: "本地编辑", icon: "code" })
  await edit("本地编辑", "我的新名称")
  await write("另一页的名称")
  await button(page, "保存分组").click()
  await expect(page.getByRole("alert")).toContainText("其他标签页修改")
  await expect.poll(saved).toMatchObject({ name: "另一页的名称" })
  await button(page, "另存为新分组").click()
  await expect(button(page, "编辑分组 我的新名称")).toBeVisible()
})

test("遮罩和 Esc 关闭前保护未提交的书签与分组", async ({ page }) => {
  await page.goto("/")
  await button(page, "添加书签").click()
  const url = page.getByLabel("网址", { exact: true })
  await expect(url).toHaveAttribute("inputmode", "url")
  await url.fill("example.org")
  await page.mouse.click(3, 350)
  await button(page, "继续编辑").click()
  await expect(url).toBeFocused()
  await expect(url).toHaveValue("example.org")
  await page.keyboard.press("Escape")
  await button(page, "放弃修改").click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await button(page, "分组管理").click()
  await button(page, "新建").click()
  const title = page
    .getByRole("dialog", { name: "新建书签分组" })
    .getByRole("textbox")
  await title.fill("学习")
  await page.keyboard.press("Escape")
  await button(page, "继续编辑").click()
  await expect(title).toHaveValue("学习")
  await button(page, "创建分组").click()
  await expect(
    page.getByRole("dialog", { name: "分组排序与管理" })
  ).toContainText("学习")
})

test("本地命令、书签、网址和普通搜索按输入选中，回车执行首项", async ({
  page,
}) => {
  await page.goto("/")
  await expect(page.locator('[data-intro-phase="done"]')).toBeVisible()
  await page.keyboard.press("Control+k")
  const field = page.getByRole("combobox")
  const selected = page.getByRole("option", { selected: true })
  await field.pressSequentially("github")
  await expect(selected).toContainText("github.com")
  for (const [q, text] of [
    ["todo", "打开待办与便签"],
    ["example.org", "直接访问"],
    ["要查的内容", "使用 Google 搜索"],
    ["添加书签", "添加书签"],
  ]) {
    await field.fill(q)
    await expect(selected).toContainText(text)
    await expect(page.getByRole("option").first()).toHaveAttribute(
      "aria-selected",
      "true"
    )
  }
  await expect(selected).toHaveText("添加书签")
  await field.press("Enter")
  await expect(page.getByRole("dialog", { name: "添加书签" })).toBeVisible()
})

test("待办编辑可续写，支持键盘切换标签与逐次撤销删除和清理", async ({
  page,
}) => {
  await page.goto("/")
  const open = button(page, "打开便签待办")
  await open.click()
  const cards = page.locator(".todo-card")
  await cards.first().hover()
  await button(page, "编辑待办").first().click()
  const editor = page.getByLabel("待办内容")
  await editor.fill("继续处理")
  await page.keyboard.press("Escape")
  await open.click()
  await expect(editor).toHaveValue("继续处理")
  await editor.press("Enter")
  const tab = page.getByRole("tab", { name: /待办清单/ })
  await tab.press("ArrowRight")
  const notes = page.getByRole("tab", { name: /随手便签/ })
  await expect(notes).toBeFocused()
  await expect(notes).toHaveAttribute("aria-selected", "true")
  await button(page, "新建便签").click()
  const noteTabs = page
    .getByRole("tablist", { name: "便签列表" })
    .getByRole("tab")
  await noteTabs.first().press("ArrowRight")
  await expect(noteTabs.last()).toBeFocused()
  await expect(noteTabs.last()).toHaveAttribute("aria-selected", "true")
  await notes.press("Home")
  await expect(tab).toBeFocused()
  const filters = page
    .getByRole("tablist", { name: "待办筛选" })
    .getByRole("tab")
  await filters.first().press("ArrowRight")
  await expect(filters.nth(1)).toHaveAttribute("aria-selected", "true")
  await filters.nth(1).press("Home")
  await cards.first().hover()
  await button(page, "删除待办").first().click()
  await expect(cards).toHaveCount(1)
  await page.getByRole("checkbox").click()
  await button(page, "清理已完成待办").click()
  await expect(cards).toHaveCount(0)
  const undo = button(page, "撤销删除待办")
  await undo.click()
  await expect(cards).toHaveCount(1)
  await undo.click()
  await expect(cards).toHaveCount(2)
  await expect(cards.first()).toContainText("继续处理")
  await expect(page.getByRole("checkbox").last()).toBeChecked()
  await expect(undo).toHaveCount(0)
})

test("三天天气缓存立即升级，五天预报仅在到期后自动更新", async ({ page }) => {
  let temperature = 20
  let days = 3
  await page.clock.install()
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      json: {
        current: {
          temperature_2m: temperature,
          apparent_temperature: 20,
          relative_humidity_2m: 50,
          wind_speed_10m: 3,
          weather_code: 2,
          is_day: 1,
        },
        daily: {
          time: Array.from({ length: days }, (_, index) => `2026-12-${12 + index}`),
          weather_code: Array(days).fill(2),
          temperature_2m_max: Array(days).fill(24),
          temperature_2m_min: Array(days).fill(15),
        },
      },
    })
  )
  await page.goto("/")
  const pill = page.getByRole("button", { name: /^查看 .* 天气详情$/ })
  await expect(pill).toContainText("20°C")
  days = 5
  temperature = 21
  await page.reload()
  await expect(pill).toContainText("21°C")
  temperature = 22
  await page.clock.fastForward("19:00")
  await expect(pill).toContainText("21°C")
  await page.clock.fastForward("02:00")
  await expect(pill).toContainText("22°C")
})

test.describe("窄屏与横屏", () => {
  test.use({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
  })
  test("长分组名不挤掉书签标题，待办筛选和清理保持单行", async ({ page }) => {
    await page.addInitScript(
      ({ keys, groups, bookmarks, version }) => {
        localStorage.setItem(keys.groups, JSON.stringify(groups))
        localStorage.setItem(keys.bookmarks, JSON.stringify(bookmarks))
        localStorage.setItem(keys.presetVersion, version)
      },
      {
        keys: STORAGE_KEYS,
        version: PRESET_CATALOG_VERSION,
        bookmarks: [{ ...DEFAULT_BOOKMARKS[0], title: "公司项目文档" }],
        groups: DEFAULT_GROUPS.map((g, i) =>
          i ? g : { ...g, name: "项目设计参考与灵感收藏的长分组名称" }
        ),
      }
    )
    await page.goto("/")
    await button(page, "打开命令面板").tap()
    const first = page.getByRole("option").first()
    const title = first.getByText("公司项目文档", { exact: true })
    await expect(title).toBeVisible()
    expect(await title.evaluate((e) => e.clientWidth >= e.scrollWidth)).toBe(
      true
    )
    expect((await first.boundingBox())!.height).toBeLessThan(45)
    await page.keyboard.press("Escape")
    await button(page, "打开便签待办").tap()
    await page.getByRole("checkbox").first().tap()
    const clear = button(page, "清理已完成待办")
    await expect(clear).toBeInViewport({ ratio: 1 })
    const filters = page.getByRole("tablist", { name: "待办筛选" })
    expect(
      await filters.evaluate((e) => e.scrollWidth - e.clientWidth)
    ).toBeLessThanOrEqual(1)
    for (const el of [...(await filters.getByRole("tab").all()), clear]) {
      expect(await el.evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(
        true
      )
    }
    for (const name of ["编辑待办", "删除待办"]) {
      const box = await button(page, name).first().boundingBox()
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
    }
  })
  test("短横屏首行书签、便签正文和状态均无需额外滚动", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 320 })
    await page.goto("/")
    await expect(page.locator("[data-bm-card-id]").first()).toBeInViewport({
      ratio: 0.99,
    })
    await button(page, "打开便签待办").tap()
    await page.getByRole("tab", { name: /随手便签/ }).tap()
    await page.getByLabel("便签正文").fill("测试正文")
    await expect(page.locator(".notes-status")).toBeInViewport({ ratio: 0.99 })
    await expect(page.locator(".notes-status")).toContainText("已自动保存")
  })
})
