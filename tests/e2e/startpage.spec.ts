import { expect, test } from "@playwright/test"

test("搜索框保留原生 Tab 顺序，切换引擎后可继续输入", async ({ page }) => {
  await page.goto("/")
  const form = page.getByRole("search", { name: "站外搜索" })
  const input = form.getByRole("textbox")
  const engine = form.getByRole("button", { name: /切换搜索引擎/ })
  await expect(input).toBeVisible()
  await page.keyboard.press("/")
  await expect(input).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(
    form.getByRole("button", { name: "打开搜索与命令面板" })
  ).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(input).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(engine).toBeFocused()
  await expect(engine).toHaveAccessibleName(/Google/)
  await page.keyboard.press("Enter")
  const menu = page.getByRole("dialog", { name: "切换搜索引擎" })
  await menu.getByRole("button", { name: "Bing" }).click()
  await expect(menu).toHaveCount(0)
  await expect(input).toBeFocused()
  await expect(engine).toHaveAccessibleName(/Bing/)
  await page.keyboard.type("example.com")
  await expect(form.getByRole("button", { name: "直接访问网址" })).toBeVisible()
})

test("首次保留入场，刷新和新标签页的搜索与书签立即可见", async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const root = document.querySelector<HTMLElement>("[data-intro-phase]")
      const search = document.querySelector(".glass-search")
      const card = document.querySelector("[data-bm-card-id]")
      if (!root || !search || !card) return
      observer.disconnect()
      document.documentElement.dataset.firstIntro = root.dataset.introPhase
      document.documentElement.dataset.firstSurfaces = [search, card]
        .map((el) => getComputedStyle(el).opacity)
        .join(",")
    })
    observer.observe(document, { childList: true, subtree: true })
  })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute(
    "data-first-intro",
    "pending"
  )
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("data-first-intro", "done")
  await expect(page.locator("html")).toHaveAttribute(
    "data-first-surfaces",
    "1,1"
  )
  const next = await context.newPage()
  await next.emulateMedia({ reducedMotion: "no-preference" })
  await next.goto("/")
  await expect(next.locator("html")).toHaveAttribute(
    "data-first-surfaces",
    "1,1"
  )
})

test("减少动态效果时首次也跳过入场；两种主题下搜索框都保留毛玻璃", async ({
  page,
}) => {
  await page.goto("/")
  const search = page.locator(".glass-search")
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
  for (const mode of ["dark", "light"]) {
    if (mode === "light") {
      await page.getByRole("button", { name: "切换外观模式" }).click()
      await page.getByRole("tab", { name: "浅色", exact: true }).click()
      await page.keyboard.press("Escape")
    }
    await expect(page.locator("html")).toHaveClass(new RegExp(mode))
    await expect(search).toHaveCSS("backdrop-filter", /blur\(/)
    const toolbarTint = await page
      .locator("[data-bm-card-id]")
      .first()
      .evaluate((node) => getComputedStyle(node).backgroundColor)
    await expect(search).not.toHaveCSS("background-color", toolbarTint)
  }
})

test("横屏可以滚到备份操作，页面允许捏合缩放", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto("/")
  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute(
    "content",
    /user-scalable=no|maximum-scale=1(?:[,.]|$)/
  )
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "导入备份" }).click()
  await chooser
})
