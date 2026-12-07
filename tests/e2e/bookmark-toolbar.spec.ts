import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

for (const width of [320, 390, 1366]) {
  test.describe(`bookmark toolbar at ${width}px`, () => {
    test.use({
      viewport: { width, height: 850 },
      hasTouch: width < 600,
      isMobile: width < 600,
    })
    test("scrolling groups preserves the fixed manager, actionable controls and keyboard return", async ({
      page,
    }) => {
      await page.addInitScript(
        ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
        {
          key: STORAGE_KEYS.theme,
          theme: { ...DEFAULT_THEME, auroraPaused: true },
        }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const toolbar = page.locator("[data-bookmark-toolbar]")
      const groups = toolbar.getByRole("tablist")
      const manage = toolbar.getByRole("button", {
        name: "分组管理",
        exact: true,
      })
      const edit = toolbar.getByRole("button", {
        name: "编辑卡片布局",
        exact: true,
      })
      const add = toolbar.getByRole("button", { name: "添加书签", exact: true })
      await expect(toolbar.getByRole("button")).toHaveCount(3)
      const bar = manage.locator(
        'xpath=ancestor::*[@data-intro="bm-toolbar"][1]'
      )
      await expect(bar.getByRole("tablist")).toHaveCount(1)
      expect(
        await edit.evaluate((el) => el.closest(".glass-material") === null)
      ).toBe(true)
      expect(
        await add.evaluate((el) => Boolean(el.closest(".glass-material")))
      ).toBe(true)
      if (width >= 640) await expect(manage.locator("span")).toBeVisible()
      else await expect(manage.locator("span")).toBeHidden()
      const controls = await Promise.all(
        [groups, manage, edit, add].map((el) => el.boundingBox())
      )
      for (const [i, box] of controls.entries()) {
        expect(box!.width).toBeGreaterThan(22)
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(width)
        if (i)
          expect(box!.x).toBeGreaterThanOrEqual(
            controls[i - 1]!.x + controls[i - 1]!.width - 1
          )
      }
      const scrolled = await groups.evaluate((el) => {
        el.scrollLeft = el.scrollWidth
        return el.scrollLeft
      })
      if (width < 600) expect(scrolled).toBeGreaterThan(50)
      expect(
        Math.abs((await manage.boundingBox())!.x - controls[1]!.x)
      ).toBeLessThan(1)
      await groups.getByRole("tab").last().focus()
      await page.keyboard.press("Tab")
      await expect(manage).toBeFocused()
      await page.keyboard.press("Enter")
      const panel = page.getByRole("dialog", { name: "分组排序与管理" })
      await expect(panel).toBeVisible()
      await expect(manage).toHaveCSS("opacity", "0")
      await expect(groups).toHaveCSS("opacity", "1")
      await expect(bar).toHaveCSS("opacity", "1")
      await page.keyboard.press("Escape")
      await expect(panel).toHaveCount(0)
      await expect(manage).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(edit).toBeFocused()
      await page.keyboard.press("Tab")
      await expect(add).toBeFocused()
      await manage.click()
      await page.keyboard.press("Escape")
      await expect(panel).toHaveCount(0)
      await expect(manage).toBeFocused()
    })
  })
}

test("the command palette can still create a group and retain its parent", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const commands = page.getByRole("dialog", { name: "全局命令面板" })
  await commands.getByRole("combobox").fill("add group")
  const command = commands.getByRole("option", { name: "新建书签分组" })
  await command.click()
  const child = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(child).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(child).toHaveCount(0)
  await expect(commands.getByRole("combobox")).toBeFocused()
  await expect(commands.getByRole("combobox")).toHaveValue("add group")
})

test("opening group management during the entrance only hides its own button", async ({
  page,
}) => {
  // Freeze time on the empty page before loading the entrance animation.
  // Leave ample headroom for WebKit's clock installation on slow workers.
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") })
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"))
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, auroraPaused: true },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const manage = page.locator('[data-morph-anchor="manage-groups"]')
  await expect(manage).toBeAttached()
  await page.clock.runFor(360)
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "pending"
  )
  const box = (await manage.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(
    page.getByRole("dialog", { name: "分组排序与管理" })
  ).toBeVisible()
  await expect(manage).toHaveCSS("pointer-events", "none")
  // The borderless trigger crossfades its own glyphs during the opening morph.
  await page.clock.runFor(160)
  await expect(manage).toHaveCSS("opacity", "0")
  const tablist = page.getByRole("tablist", { name: "书签分组" })
  await expect(
    tablist.locator('xpath=ancestor::*[@data-intro="bm-toolbar"][1]')
  ).toHaveCSS("opacity", "1")
})
