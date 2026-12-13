import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.beforeEach(async ({ context }) => {
  await context.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({ status: 503, body: "offline" })
  )
})

async function start(page: Page) {
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "dot-grid",
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
]) {
  const touch = width < 1024
  test.describe(`编辑栏 ${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test("滚动到底后点完成按钮中心不会误开顶栏面板", async ({ page }) => {
      await start(page)
      await page.getByRole("button", { name: /展开全部书签/ }).click()
      if (touch)
        await page.getByRole("button", { name: "全部分组与书签操作" }).tap()
      await page.getByRole("button", { name: "编辑书签", exact: true }).click()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await page
        .locator(".startpage-scroll-viewport")
        .evaluate((el) => (el.scrollTop = el.scrollHeight))
      const done = page
        .locator("[data-bookmark-toolbar]")
        .getByRole("button", { name: "完成卡片编辑" })
      const point = await done.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const x = rect.x + rect.width / 2,
          y = rect.y + rect.height / 2
        return {
          x,
          y,
          hit: el.contains(document.elementFromPoint(x, y)),
          clearance:
            rect.top -
            document
              .querySelector("#startpage-toolbar")!
              .getBoundingClientRect().bottom,
        }
      })
      expect(point.hit).toBe(true)
      expect(point.clearance).toBeGreaterThanOrEqual(0)
      if (touch) await page.touchscreen.tap(point.x, point.y)
      else await page.mouse.click(point.x, point.y)
      await expect(done).toHaveCount(0)
      await expect(page.getByRole("dialog")).toHaveCount(0)
    })
  })
}

test.describe("短屏与触控", () => {
  test.use({ isMobile: true, hasTouch: true })

  test("触屏使用系统滚动条，首页和弹层可独立滚动", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 568 })
    await start(page)

    async function checkScroller(viewport: Locator) {
      await expect(viewport).toHaveCSS("scrollbar-width", "auto")
      await expect(viewport).toHaveCSS("overflow-y", /scroll|auto/)
      await expect(viewport.locator("..").locator(":scope > .os-scrollbar-vertical")).toBeHidden()
      await viewport.evaluate((el) => { el.scrollTop = 96 })
      await expect(viewport).toHaveJSProperty("scrollTop", 96)
    }

    const home = page.locator(".startpage-scroll-viewport")
    const repo = page.getByRole("link", { name: "ONLL 的 GitHub 仓库" })
    await expect(repo).toHaveCSS("width", "36px")
    await expect(repo.locator("svg")).toBeVisible()
    await expect(repo.getByText("GitHub", { exact: true })).toBeHidden()
    await checkScroller(home)
    await expect(page.locator(".startpage-toolbar-glass")).toBeVisible()
    await expect(page.getByRole("tablist", { name: "书签分组" })).toHaveCSS("scrollbar-width", "auto")

    await page.getByRole("button", { name: "背景主题与备份设置" }).tap()
    const settings = page.getByRole("dialog", { name: "背景与主题" })
    await checkScroller(settings.locator('[data-slot="morph-surface-body"] > [data-overlayscrollbars-viewport]'))
    await settings.getByRole("button", { name: "收起主题面板" }).tap()
    await expect(settings).toHaveCount(0)
    await expect(home).toHaveJSProperty("scrollTop", 96)

    await page.setViewportSize({ width: 844, height: 390 })
    await expect(repo).toHaveCSS("width", "36px")
    await page.getByRole("button", { name: "打开命令面板" }).tap()
    await checkScroller(page.locator('[data-slot="command-list"]'))
  })

  async function showKeyboard(page: Page, height: number) {
    await page.evaluate((height) => {
      const viewport = window.visualViewport!
      Object.defineProperty(viewport, "height", { configurable: true, value: height })
      viewport.dispatchEvent(new Event("resize"))
    }, height)
  }

  test("切换图标与旋转后表单留在屏内，软键盘弹起后仍能看见简介", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page)
    await page.getByRole("button", { name: "全部分组与书签操作" }).tap()
    await page.getByRole("button", { name: "添加书签", exact: true }).tap()
    const dialog = page.getByRole("dialog", { name: "添加书签" })
    await dialog.getByRole("tab", { name: "预设图标" }).tap()
    for (const [width, height] of [[390, 844], [844, 390], [320, 560]]) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => dialog.evaluate((el) => {
        const { top, bottom, left, right } = el.getBoundingClientRect()
        return Math.min(top, innerHeight - bottom, left, innerWidth - right)
      })).toBeGreaterThanOrEqual(10)
    }
    const description = dialog.locator("#bm-desc")
    await description.tap()
    await showKeyboard(page, 260)
    await expect.poll(() => description.evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect()
      return top > 0 && bottom <= window.visualViewport!.height
    })).toBe(true)
    await expect(description).toBeFocused()
    await expect(page.locator(".startpage-scroll-viewport")).toHaveJSProperty("scrollTop", 0)
  })

  test("软键盘升起后搜索框跟随可视区域", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page)
    const input = page.getByRole("search").getByRole("textbox")
    await input.tap()
    await showKeyboard(page, 300)
    await expect.poll(() => input.evaluate((el) => el.getBoundingClientRect().bottom))
      .toBeLessThanOrEqual(300)
    await expect(input).toBeFocused()
  })

  test("从更多菜单添加成功后，查看不会被菜单挡住", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await start(page)
    await page.getByRole("tab", { name: /常用/ }).tap()
    await page.getByRole("button", { name: "全部分组与书签操作" }).tap()
    await page.getByRole("button", { name: "添加书签", exact: true }).tap()
    const form = page.getByRole("dialog", { name: "添加书签" })
    await form.getByLabel("网址").fill("example.org/new")
    await form.getByLabel("名称").fill("从手机添加")
    await form.getByRole("button", { name: "添加书签" }).tap()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.getByRole("button", { name: "查看", exact: true }).tap()
    const card = page.getByRole("link", { name: /从手机添加/ })
    await expect(card).toBeFocused()
    await expect(card).toBeInViewport({ ratio: 0.95 })
  })

  test("靠近顶栏长按时，被编辑的卡片会完整露出", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page)
    await page.getByRole("button", { name: /展开全部书签/ }).click()
    const card = page.locator("[data-bm-card-id]").nth(11)
    await card.evaluate((el) => {
      el.closest(".startpage-scroll-viewport")!.scrollTop +=
        el.getBoundingClientRect().top - 80
    })
    const rect = (await card.boundingBox())!
    await page.mouse.move(rect.x + 40, rect.y + 20)
    await page.mouse.down()
    await expect(card).toHaveAttribute("data-editing", "true")
    await page.mouse.up()
    const toolbar = (await page
      .locator("[data-bookmark-toolbar]")
      .boundingBox())!
    await expect
      .poll(async () => (await card.boundingBox())!.y)
      .toBeGreaterThan(toolbar.y + toolbar.height)
    await expect(card).toBeInViewport({ ratio: 0.95 })
  })

  for (const [width, height] of [
    [844, 390],
    [915, 412],
    [320, 568],
  ]) {
    test(`便签正文可见、可编辑，不与保存状态重叠 ${width} × ${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await page.getByRole("button", { name: "打开便签待办" }).tap()
      await page.getByRole("tab", { name: /随手便签/ }).tap()
      const editor = page.getByLabel("便签正文")
      await expect
        .poll(() =>
          editor.evaluate(
            (el) =>
              new Promise<number>((resolve) => {
                const observer = new IntersectionObserver(([entry]) => {
                  observer.disconnect()
                  const footer = document
                    .querySelector(".notes-status")!
                    .getBoundingClientRect()
                  const visible = entry.intersectionRect
                  resolve(
                    visible.bottom <= footer.top + 1 &&
                      footer.bottom <= innerHeight
                      ? visible.height
                      : 0
                  )
                })
                observer.observe(el)
              })
          )
        )
        .toBeGreaterThan(48)
      await editor.fill("横屏也能输入正文")
      await expect(page.getByText(/已自动保存/)).toBeVisible()
      await expect(editor).toHaveText("横屏也能输入正文")
    })
  }

  test("横屏书签表单在提交后聚焦并显示首个错误", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await start(page)
    await page.getByRole("button", { name: "全部分组与书签操作" }).tap()
    await page.getByRole("button", { name: "添加书签", exact: true }).tap()
    const dialog = page.getByRole("dialog", { name: "添加书签" })
    const submit = dialog.getByRole("button", { name: "添加书签" })
    await dialog.getByRole("tab", { name: "预设图标" }).tap()
    await submit.tap()
    const url = dialog.getByLabel("网址")
    await expect(url).toBeFocused()
    await expect(url).toHaveAccessibleDescription(/请输入有效的网站地址/)
    await expect(dialog.getByRole("alert")).toBeInViewport({ ratio: 0.95 })
    await url.fill("example.org")
    await submit.tap()
    await expect(dialog.getByRole("combobox")).toBeFocused()
    await expect(dialog.getByRole("alert")).toBeInViewport({ ratio: 0.95 })
  })

  test("长城市名不挤掉设置；跨城失败清除旧温度，重试只取当前城市", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    let fail = true
    await page.route("https://api.open-meteo.com/**", (route) => {
      const latitude = Number(
        new URL(route.request().url()).searchParams.get("latitude")
      )
      const beijing = latitude > 39 && latitude < 41
      if (beijing && fail)
        return route.fulfill({ status: 503, body: "offline" })
      const temp = beijing ? 9 : latitude > 41 ? 21 : 26
      return route.fulfill({
        json: {
          current: {
            temperature_2m: temp,
            apparent_temperature: temp + 1,
            relative_humidity_2m: 60,
            wind_speed_10m: 4,
            weather_code: 2,
            is_day: 1,
          },
          daily: {
            time: ["2026-01-01"],
            weather_code: [2],
            temperature_2m_max: [temp + 1],
            temperature_2m_min: [temp - 3],
          },
        },
      })
    })
    await start(page)
    const pill = page.getByRole("button", { name: /^查看 .* 天气详情$/ })
    const close = page.getByRole("button", { name: "收起天气卡片" })
    const pick = page.getByRole("button", { name: /^切换城市/ })
    const search = page.getByRole("textbox", { name: "搜索城市或省份" })
    await expect(pill).toContainText("26°C")
    await pill.tap()
    await pick.tap()
    await search.fill("乌鲁木齐")
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /乌鲁木齐/ })
      .tap()
    await expect(pill).toContainText("21°C")
    await expect(close).toHaveCount(1)
    await close.tap()
    await expect(
      page.getByRole("button", { name: "背景主题与备份设置" })
    ).toBeInViewport({ ratio: 1 })
    await pill.tap()
    await pick.tap()
    await expect(search).toBeVisible()
    const field = (await search.boundingBox())!
    const regions = page.getByRole("button", { name: "展开全部地区" })
    expect((await regions.boundingBox())!.y).toBeGreaterThanOrEqual(field.y + field.height)
    await search.fill("北京")
    const query = (await search.boundingBox())!
    const clear = page.getByRole("button", { name: "清空搜索" })
    expect(query.x + query.width).toBeLessThanOrEqual((await clear.boundingBox())!.x)
    await page.getByRole("dialog").getByRole("button", { name: /^北京/ }).tap()
    await expect(page.getByRole("alert")).toContainText("天气获取失败")
    await expect(page.getByRole("dialog")).not.toContainText("21°C")
    await expect(close).toHaveCount(1)
    await close.tap()
    await expect(pill).toContainText("北京")
    await expect(pill).not.toContainText("°C")
    await expect(pill.locator(".animate-spin")).toHaveCount(0)
    fail = false
    await pill.tap()
    await page.getByRole("button", { name: "刷新天气" }).tap()
    await expect(pill).toContainText("9°C")
    await expect(page.getByRole("alert")).toHaveCount(0)
  })
})
