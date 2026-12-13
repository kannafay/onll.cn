import { expect, test, type Locator } from "@playwright/test"
import {
  DEFAULT_GROUPS,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"

const lastName = "项目设计参考与灵感收藏的长分组名称"
const transparent = "rgba(0, 0, 0, 0)"

function actionFace(button: Locator) {
  return button.evaluate((element) => {
    const face = getComputedStyle(element, "::before")
    return {
      width: face.width,
      height: face.height,
      radius: face.borderRadius,
      fill: face.backgroundColor,
    }
  })
}

for (const touch of [false, true]) {
  test.describe(touch ? "narrow touch" : "desktop", () => {
    test.use({
      viewport: touch
        ? { width: 320, height: 670 }
        : { width: 1280, height: 900 },
      hasTouch: touch,
      isMobile: touch,
    })
    test("group rows stay centered with both actions and the device-appropriate scrollbar", async ({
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
            keys.bookmarks,
            JSON.stringify(
              Array.from({ length: 117 }, (_, i) => ({
                id: "bookmark-" + i,
                title: "书签 " + i,
                url: "https://example.com/" + i,
                groupId: i < 102 ? "extra-1" : "extra-2",
              }))
            )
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
      if (touch) await page.getByRole("button", { name: "全部分组与书签操作" }).tap()
      await page.getByRole("button", { name: "分组管理", exact: true }).click()
      const panel = page.getByRole("dialog", { name: "分组排序与管理" })
      const title = panel.getByRole("heading", { name: "分组管理" })
      await expect(title).toBeVisible()
      const headerCount = title.locator("..").locator("[data-group-count]")
      const counts = [
        [headerCount, "15", true],
        [
          panel.locator('[data-group-chip="extra-1"] [data-group-count]'),
          "102",
          false,
        ],
        [
          panel.locator('[data-group-chip="extra-2"] [data-group-count]'),
          "15",
          true,
        ],
        [
          panel.locator('[data-group-chip="extra-0"] [data-group-count]'),
          "0",
          true,
        ],
      ] as const
      for (const [badge, value, circular] of counts) {
        await expect(badge).toContainText(value)
        const box = await badge.boundingBox()
        expect(box).not.toBeNull()
        if (circular) expect(Math.abs(box!.width - box!.height)).toBeLessThan(1)
        else expect(box!.width - box!.height).toBeGreaterThan(3)
        expect(
          await badge.evaluate((el) =>
            parseFloat(getComputedStyle(el).borderRadius)
          )
        ).toBeGreaterThanOrEqual(box!.height / 2)
      }
      const rail = panel.locator(
        ".os-scrollbar-vertical.os-scrollbar-visible:not(.os-scrollbar-unusable)"
      )
      const viewport = panel.locator("[data-overlayscrollbars-viewport]")
      if (touch) {
        await expect(rail).toBeHidden()
        await expect(viewport).toHaveCSS("scrollbar-width", "auto")
      } else {
        await expect(rail).toBeVisible()
        await expect(rail).toHaveCSS("opacity", "1")
      }
      const row = panel.locator('[data-group-chip="long-name"]')
      await row.scrollIntoViewIfNeeded()
      const drag = row.getByRole("button", { name: /调整分组/ })
      const edit = row.getByRole("button", { name: "编辑分组 " + lastName })
      const remove = row.getByRole("button", { name: "删除分组 " + lastName })
      const name = row.getByText(lastName, { exact: true })
      const frame = (await panel.boundingBox())!
      const bounds = (await row.boundingBox())!
      const left = bounds.x - frame.x
      const right = frame.x + frame.width - bounds.x - bounds.width
      expect(right).toBeCloseTo(left, 0)
      if (!touch) {
        const thumb = (await rail.locator(".os-scrollbar-handle").boundingBox())!
        expect(thumb.x - bounds.x - bounds.width).toBeGreaterThanOrEqual(5)
        expect(frame.x + frame.width - thumb.x - thumb.width).toBeCloseTo(5, 0)
      }
      expect(await viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      expect(
        await viewport.evaluate((el) => el.scrollWidth - el.clientWidth)
      ).toBeLessThanOrEqual(1)
      expect(await name.evaluate((el) => el.clientWidth)).toBeGreaterThan(48)
      expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
        true
      )
      const hitSize = touch ? 44 : 32
      const editIcon = (await edit.locator("svg").boundingBox())!
      const removeIcon = (await remove.locator("svg").boundingBox())!
      const editCenter = editIcon.x + editIcon.width / 2
      const removeCenter = removeIcon.x + removeIcon.width / 2
      // The same two 22px faces and 2px gap as the bookmark card, even on touch.
      expect(removeCenter - editCenter).toBeCloseTo(24, 1)
      for (const action of [edit, remove]) {
        await expect(action).toHaveCSS("width", hitSize + "px")
        await expect(action).toHaveCSS("height", hitSize + "px")
        const { width, height, radius } = await actionFace(action)
        expect({ width, height, radius }).toEqual({
          width: "22px",
          height: "22px",
          radius: "4px",
        })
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
      else {
        await drag.hover()
        await expect(drag).toHaveCSS("background-color", transparent)
        await expect(drag).toHaveCSS("cursor", "grab")
        for (const action of [edit, remove]) {
          await action.hover()
          await expect
            .poll(async () => (await actionFace(action)).fill)
            .not.toBe(transparent)
        }
        await drag.focus()
        await page.keyboard.press("Tab")
        await expect(edit).toBeFocused()
        await page.keyboard.press("Enter")
      }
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
