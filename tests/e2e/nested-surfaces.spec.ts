import { expect, test, type Locator } from "@playwright/test"

async function sampleDock(dialog: Locator, trigger: Locator) {
  const source = await trigger.evaluateHandle(
    (el) => el.closest("[data-glass-action-frame]") ?? el
  )
  return dialog.evaluateHandle((el, source) => {
    const frames: {
      x: number
      y: number
      width: number
      source: number
      material: number
      chrome: number
    }[] = []
    const material = el.querySelector('[data-slot="morph-surface-material"]')!
    const layers = [
      material,
      ...el.querySelectorAll(
        ':scope > .glass-rim-overlay, [data-slot="morph-surface-material"] > .glass-rim-overlay, [data-slot="morph-surface-shadow"]'
      ),
    ]
    function opacity(node: Element, stop: Element | null) {
      let value = 1
      for (let n: Element | null = node; n && n !== stop; n = n.parentElement)
        value *= Number(getComputedStyle(n).opacity)
      return value
    }
    function sample() {
      if (!el.isConnected) return
      if (el.dataset.state === "closed") {
        const r = el.getBoundingClientRect()
        frames.push({
          x: r.x,
          y: r.y,
          width: r.width,
          source: opacity(
            source,
            source.closest('[data-slot="morph-surface-shell"]')
          ),
          material: Number(getComputedStyle(material).opacity),
          chrome: Math.max(...layers.map((n) => opacity(n, el.parentElement))),
        })
      }
      requestAnimationFrame(sample)
    }
    sample()
    return frames
  }, source)
}

function assertDockHandoff(
  frames: { material: number; chrome: number; source: number }[]
) {
  expect(frames.some((f) => f.material > 0.03 && f.material < 0.97)).toBe(true)
  expect(frames.some((f) => f.source > 0.03 && f.source < 0.97)).toBe(true)
  // Before the travelling shell is removed, the actual button is fully visible
  // and every panel edge is gone, including the independent shadow.
  const last = frames.at(-1)!
  expect(last.material).toBeLessThan(0.02)
  expect(last.chrome).toBeLessThan(0.02)
  expect(last.source).toBeGreaterThan(0.98)
}

test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
})

test("重置确认收回原按钮，上一级保留在原位", async ({ page }) => {
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const settings = page.locator('[role="dialog"][aria-label="背景与主题"]')
  const reset = settings.getByRole("button", { name: "恢复默认书签与设置" })
  await expect(reset).toBeVisible()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  // On shorter screens, opening the reset prompt starts with scrolling its button into view.
  await reset.scrollIntoViewIfNeeded()
  const openerBox = (await reset.boundingBox())!
  await reset.click()
  const confirm = page.getByRole("dialog", { name: "确认恢复默认设置" })
  await expect(confirm).toBeFocused()
  await expect(settings).toHaveAttribute("data-state", "open")
  // Sample the closing frames. A fade at the centre would never reach the opener.
  await expect(
    confirm.locator('[data-slot="morph-surface-material"]')
  ).toHaveCSS("opacity", "1")
  const path = await sampleDock(confirm, reset)
  await confirm.getByRole("button", { name: "取消", exact: true }).click()
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await expect(settings).toHaveAttribute("data-state", "open")
  const restoredBox = (await reset.boundingBox())!
  expect(Math.abs(restoredBox.y - openerBox.y)).toBeLessThan(2)
  const frames = await path.jsonValue()
  assertDockHandoff(frames)
  expect(
    frames.some(
      (box) =>
        Math.abs(box.x - openerBox.x) < 30 &&
        Math.abs(box.y - openerBox.y) < 30 &&
        Math.abs(box.width - openerBox.width) < 32
    )
  ).toBe(true)
  await reset.click()
  await expect(confirm).toBeVisible()
  await page.mouse.click(4, 4)
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await reset.click()
  await confirm.getByRole("button", { name: "确认重置" }).click()
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(settings).toHaveCount(0)
})

test("搜索栏内的无框按钮也在面板卸载前接回真实表面", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const engine = page.getByRole("button", { name: /切换搜索引擎，当前为/ })
  await engine.click()
  const dialog = page.locator('[role="dialog"][aria-label="切换搜索引擎"]')
  await expect(dialog).toBeVisible()
  await expect(
    dialog.locator('[data-slot="morph-surface-material"]')
  ).toHaveCSS("opacity", "1")
  const path = await sampleDock(dialog, engine)
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  assertDockHandoff(await path.jsonValue())
})

test("命令面板、书签表单和分组下拉按层级关闭", async ({ page }) => {
  await page.getByRole("button", { name: "打开命令面板", exact: true }).click()
  const palette = page.getByRole("dialog", { name: "全局命令面板" })
  const search = palette.getByRole("combobox")
  await search.fill("add bookmark")
  await palette.getByRole("option", { name: "新增书签卡片" }).click()
  const form = page.getByRole("dialog", { name: "添加书签", exact: true })
  const group = form.getByRole("combobox")
  await group.click()
  await expect(form.getByRole("listbox")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(form.getByRole("listbox")).toHaveCount(0)
  await expect(group).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(search).toBeFocused()
  await expect(search).toHaveValue("add bookmark")
  await page.keyboard.press("Escape")
  await expect(palette).toHaveCount(0)
})

test("分组管理保留在新建与编辑弹窗下方，平级工具仍然互相切换", async ({
  page,
}) => {
  await page.getByRole("button", { name: "分组与书签管理" }).click()
  const manage = page.locator('[role="dialog"][aria-label="分组排序与管理"]')
  const create = manage.getByRole("button", { name: "新建", exact: true })
  await create.click()
  const form = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(form).toBeVisible()
  await expect(manage).toHaveAttribute("data-state", "open")
  await form.getByRole("textbox").fill("测试分组")
  await form.getByRole("button", { name: "创建分组" }).click()
  await expect(create).toBeFocused()
  const edit = manage.getByRole("button", {
    name: "编辑分组 测试分组",
    exact: true,
  })
  await edit.click()
  await expect(page.getByRole("dialog", { name: "编辑书签分组" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(edit).toBeFocused()
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await expect(page.getByRole("dialog", { name: "背景与主题" })).toBeVisible()
  await expect(manage).toHaveCount(0)
})

test("空分组新增书签后收回分组标签，面板边缘提前退场", async ({ page }) => {
  await page.locator('[data-morph-anchor="add-group"] button').click()
  const create = page.getByRole("dialog", { name: "新建书签分组" })
  await create.getByRole("textbox").fill("落位测试")
  await create.getByRole("button", { name: "创建分组" }).click()
  const empty = page.locator('[data-morph-anchor="empty-add-bookmark"] button')
  await expect(empty).toBeVisible()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await empty.click()
  const form = page.locator('[role="dialog"][aria-label="添加书签"]')
  const target = page.getByRole("tab", {
    name: /落位测试/,
    includeHidden: true,
  })
  await form.getByLabel("网址").fill("https://example.org")
  await form.getByLabel("名称").fill("示例")
  await expect(form.locator('[data-slot="morph-surface-material"]')).toHaveCSS(
    "opacity",
    "1"
  )
  const path = await sampleDock(form, target)
  await form.getByRole("button", { name: "添加书签", exact: true }).click()
  await expect(form).toHaveCount(0)
  const frames = await path.jsonValue()
  expect(frames.some((f) => f.material > 0.03 && f.material < 0.97)).toBe(true)
  expect(frames.at(-1)!.material).toBeLessThan(0.02)
  expect(frames.at(-1)!.chrome).toBeLessThan(0.02)
  // The newly chosen destination was already visible when the morph started.
  expect(Math.min(...frames.map((f) => f.source))).toBeGreaterThan(0.98)
  const rect = (await target.boundingBox())!
  expect(
    frames.some(
      (f) => Math.abs(f.x - rect.x) < 12 && Math.abs(f.y - rect.y) < 12
    )
  ).toBe(true)
})
