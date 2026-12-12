import { expect, test, type Page } from "@playwright/test"
import {
  BACKGROUND_STYLES,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"

test("长分组名第一次悬停就显示完整内容，短名称不重复提示", async ({ page }) => {
  const name = "常用分组页签长标题测试常用推荐示例网络收藏夹"
  await page.addInitScript(({ key, name }) => {
    localStorage.setItem(key, JSON.stringify([{ id: "long-name", name }]))
  }, { key: STORAGE_KEYS.groups, name })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const tabs = page.getByRole("tablist", { name: "书签分组" })
  const longLabel = tabs.getByText(name, { exact: true })
  await longLabel.hover()
  await expect(page.getByRole("tooltip", { name })).toBeVisible()
  await tabs.getByText("全部", { exact: true }).hover()
  await expect(page.getByRole("tooltip")).toHaveCount(0)
})

test("bookmark actions use the shared tooltip for pointer and keyboard input", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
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

async function openGallery(page: Page) {
  await page.setViewportSize({ width: 1100, height: 880 })
  await page.addInitScript(
    ({ key, theme }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...theme,
          backgroundType: "shape-grid",
          auroraPaused: true,
        })
      )
    },
    { key: STORAGE_KEYS.theme, theme: DEFAULT_THEME }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const dialog = page.getByRole("dialog", { name: "背景与主题" })
  const shape = dialog.locator('[data-background-option="shape-grid"]')
  await expect(shape).toBeInViewport()
  const observation = await page.evaluateHandle((styles) => {
    // Sample the painted slide position as well as aria links. Even a hint
    // that disappears at transitionend must never ride a moving slide.
    const result = { sliding: 0, closing: 0, leaks: [] as string[] }
    const seen = new Map(styles.map((s) => [s.subtitle, s.id]))
    function sample() {
      const clip = document.querySelector(
        '[aria-labelledby="background-picker-label"]'
      )
      const shell = clip?.closest('[data-slot="morph-surface-shell"]')
      if (!clip || !shell) return
      const moving =
        Math.abs(
          (clip
            .querySelector('[data-background-page][aria-hidden="false"]')
            ?.getBoundingClientRect().left ?? 0) -
            clip.getBoundingClientRect().left
        ) > 1
      const closing = shell.getAttribute("data-state") === "closed"
      if (moving) result.sliding++
      if (closing) result.closing++
      for (const hint of document.querySelectorAll<HTMLElement>(
        '[role="tooltip"]'
      )) {
        const id = seen.get(hint.textContent || "")
        const tile =
          id && clip.querySelector(`[data-background-option="${id}"]`)
        if (!tile || !id) continue
        const inactive = tile.closest("[inert]") !== null
        if (
          (inactive || moving || closing) &&
          hint.checkVisibility() &&
          getComputedStyle(hint).visibility !== "hidden"
        )
          result.leaks.push(
            `visible: ${id}; inactive=${inactive}; moving=${moving}; dragging=${clip.getAttribute("data-dragging")}; page=${clip.querySelector('[aria-hidden="false"][data-background-page]')?.getAttribute("data-background-page")}; closed=${hint.hasAttribute("data-closed")}`
          )
      }
      if (
        (moving || closing) &&
        clip.querySelector("[data-background-option][aria-describedby]")
      )
        result.leaks.push("aria-describedby")
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return result
  }, BACKGROUND_STYLES)
  return { dialog, shape, observation }
}

test("滚轮翻页和按住拖动时，提示不跟着卡片移出面板", async ({ page }) => {
  const { dialog, shape, observation } = await openGallery(page)
  await shape.hover()
  await expect(shape).toHaveAccessibleDescription("几何光格")
  await page.mouse.wheel(0, 120)
  await expect(dialog.getByRole("button", { name: "第 3 页" })).toHaveAttribute(
    "aria-current",
    "page"
  )
  await expect(shape).not.toHaveAttribute("aria-describedby", /.+/)
  await dialog.getByRole("button", { name: "第 2 页" }).click()
  await shape.hover()
  await expect(shape).toHaveAccessibleDescription("几何光格")
  const box = (await shape.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 76, y, { steps: 5 })
  await expect(
    dialog.getByRole("toolbar", { name: "背景风格" })
  ).toHaveAttribute("data-dragging", "true")
  await expect(page.getByRole("tooltip", { name: "几何光格" })).toHaveCount(0)
  await expect(shape).not.toHaveAttribute("aria-describedby", /.+/)
  await page.mouse.up()
  await expect(dialog.getByRole("button", { name: "第 3 页" })).toHaveAttribute(
    "aria-current",
    "page"
  )
  const frames = await observation.jsonValue()
  expect(frames.sliding).toBeGreaterThan(0)
  expect(frames.leaks).toEqual([])
})

test("键盘换页只描述已就位的卡片，面板开始收回就撤下提示", async ({ page }) => {
  const { dialog, shape, observation } = await openGallery(page)
  await page.mouse.move(1, 1)
  await dialog.getByRole("button", { name: "下一页" }).focus()
  await page.keyboard.press("Tab")
  await expect(shape).toHaveAccessibleDescription("几何光格")
  await page.keyboard.press("PageDown")
  const ghost = dialog.locator('[data-background-option="ghost-fibers"]')
  await expect(ghost).toBeFocused()
  await expect(ghost).toHaveAccessibleDescription("幽光纤维")
  await expect(shape).not.toHaveAttribute("aria-describedby", /.+/)
  // Keep both pointer and keyboard on their original targets; closing the
  // parent itself must retire its portal, even without a mouseleave or blur.
  await dialog
    .getByRole("button", { name: "收起主题面板" })
    .evaluate((el) => (el as HTMLElement).click())
  await expect(page.getByRole("tooltip", { name: "幽光纤维" })).toHaveCount(0)
  await expect(page.locator('[data-slot="morph-surface-shell"]')).toHaveCount(0)
  const frames = await observation.jsonValue()
  expect(frames.sliding).toBeGreaterThan(0)
  expect(frames.closing).toBeGreaterThan(0)
  expect(frames.leaks).toEqual([])
})

test("卡片滚出面板时解除提示和朗读关联，滚回后保留键盘焦点", async ({
  page,
}) => {
  const { dialog, shape } = await openGallery(page)
  await page.setViewportSize({ width: 1100, height: 420 })
  await page.mouse.move(1, 1)
  await dialog.getByRole("button", { name: "下一页" }).focus()
  await page.keyboard.press("Tab")
  await expect(shape).toHaveAccessibleDescription("几何光格")
  const scroll = dialog.locator('[data-slot="morph-surface-body"] > [data-overlayscrollbars-viewport]')
  await scroll.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect
    .poll(() =>
      shape.evaluate((el) => {
        const scroller = el.closest("[data-overlayscrollbars-viewport]")!
        return (
          el.getBoundingClientRect().bottom <=
          scroller.getBoundingClientRect().top
        )
      })
    )
    .toBe(true)
  await expect(page.getByRole("tooltip", { name: "几何光格" })).toHaveCount(0)
  await expect(shape).not.toHaveAttribute("aria-describedby", /.+/)
  await expect(shape).toBeFocused()
  await scroll.evaluate((el) => {
    el.scrollTop = 0
  })
  await expect(shape).toHaveAccessibleDescription("几何光格")
})
