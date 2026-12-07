import { expect, test } from "@playwright/test"
import {
  DEFAULT_GROUPS,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"

const lastName = "项目设计参考与灵感收藏的长分组名称"
for (const touch of [false, true]) {
  test.describe(touch ? "narrow touch" : "desktop", () => {
    test.use({
      viewport: touch
        ? { width: 320, height: 670 }
        : { width: 1280, height: 900 },
      hasTouch: touch,
      isMobile: touch,
    })
    test("group rows leave room for both actions and the scrollbar", async ({
      page,
    }) => {
      await page.addInitScript(
        ({ keys, defaults, groups, lastName }) => {
          localStorage.setItem(
            keys.theme,
            JSON.stringify({
              ...defaults,
              backgroundType: "dot-grid",
              auroraPaused: true,
            })
          )
          localStorage.setItem(
            keys.groups,
            JSON.stringify([
              ...groups,
              ...Array.from({ length: 8 }, (_, i) => ({
                id: "extra-" + i,
                name: "测试分组 " + i,
              })),
              { id: "long-name", name: lastName, icon: "compass" },
            ])
          )
        },
        {
          keys: STORAGE_KEYS,
          defaults: DEFAULT_THEME,
          groups: DEFAULT_GROUPS,
          lastName,
        }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      await page.getByRole("button", { name: "分组与书签管理" }).click()
      const panel = page.getByRole("dialog", { name: "分组排序与管理" })
      const rail = panel.locator(
        ".os-scrollbar-vertical.os-scrollbar-visible:not(.os-scrollbar-unusable)"
      )
      await expect(rail).toHaveCount(1)
      const row = panel.locator('[data-group-chip="long-name"]')
      await row.scrollIntoViewIfNeeded()
      const edit = row.getByRole("button", { name: "编辑分组 " + lastName })
      const remove = row.getByRole("button", { name: "删除分组 " + lastName })
      const name = row.getByText(lastName, { exact: true })
      await expect
        .poll(async () => {
          const bounds = await row.boundingBox(),
            track = await rail.boundingBox()
          if (!bounds || !track) return -1
          return track.x - bounds.x - bounds.width
        })
        .toBeGreaterThanOrEqual(5)
      const viewport = panel.locator("[data-overlayscrollbars-viewport]")
      expect(await viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      expect(
        await viewport.evaluate((el) => el.scrollWidth - el.clientWidth)
      ).toBeLessThanOrEqual(1)
      expect(await name.evaluate((el) => el.clientWidth)).toBeGreaterThan(48)
      expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
        true
      )
      const hitSize = touch ? 44 : 32
      for (const action of [edit, remove]) {
        await expect(action).toHaveCSS("width", hitSize + "px")
        await expect(action).toHaveCSS("height", hitSize + "px")
        await expect(action).toHaveCSS("background-clip", "content-box")
        const compact = await action.evaluate(
          (el) =>
            el.clientWidth - 2 * parseFloat(getComputedStyle(el).paddingLeft)
        )
        expect(compact).toBeGreaterThanOrEqual(24)
        expect(compact).toBeLessThanOrEqual(28)
        expect(
          await action.evaluate((el) => {
            const r = el.getBoundingClientRect()
            return [0.15, 0.85].every((fraction) =>
              el.contains(
                document.elementFromPoint(
                  r.left + r.width * fraction,
                  r.top + r.height / 2
                )
              )
            )
          })
        ).toBe(true)
      }
      if (touch) await edit.tap()
      else await edit.click()
      const form = page.getByRole("dialog", { name: "编辑书签分组" })
      await expect(form).toBeVisible()
      await form.getByRole("button", { name: "取消", exact: true }).click()
      await expect(form).toHaveCount(0)
      if (touch) await remove.tap()
      else await remove.click()
      await expect(row).toHaveCount(0)
      await expect(panel).toBeVisible()
    })
  })
}
