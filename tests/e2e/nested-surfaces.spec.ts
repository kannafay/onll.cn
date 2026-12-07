import { expect, test, type Locator, type Page } from "@playwright/test"

import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

type DockFrame = {
  ms: number
  x: number
  y: number
  width: number
  source: number
  shell: number
  material: number
  chrome: number
  glyph: number
  glyphX: number
  glyphY: number
  label: number
  secondLabel: number
  edge: number | null
}

async function sampleDock(
  dialog: Locator,
  trigger: Locator,
  faceSlot = "morph-surface-trigger-face"
) {
  const source = await trigger.evaluateHandle(
    (el) => el.closest("[data-glass-action-frame]") ?? el
  )
  const recording = await dialog.evaluateHandle(
    (el, { source, faceSlot }) => {
      const frames: DockFrame[] = []
      const material = el.querySelector('[data-slot="morph-surface-material"]')!
      const layers = [
        material,
        ...el.querySelectorAll(
          ':scope > .glass-rim-overlay, [data-slot="morph-surface-material"] > .glass-rim-overlay, [data-slot="morph-surface-shadow"]'
        ),
      ]
      function opacity(node: Element) {
        let value = 1
        for (let n: Element | null = node; n; n = n.parentElement) {
          const style = getComputedStyle(n)
          if (style.display === "none" || style.visibility === "hidden")
            return 0
          value *= Number(style.opacity)
        }
        return value
      }
      function borderWidth(root: Element) {
        // SpotlightCard paints the resting edge in an overlaid span. A plain
        // button paints its border directly on the button element.
        return Math.max(
          ...[
            root,
            ...root.querySelectorAll(
              ':scope > span[aria-hidden="true"].absolute.inset-0'
            ),
          ].map(
            (part) => parseFloat(getComputedStyle(part).borderTopWidth) || 0
          )
        )
      }
      const text = source.textContent?.trim()
      function labelOpacity(face: Element | null) {
        const label =
          face &&
          [...face.querySelectorAll("span")].find(
            (span) =>
              !span.childElementCount && span.textContent?.trim() === text
          )
        return label ? opacity(label) : 0
      }
      let start: number | undefined
      const observer = new MutationObserver(() => {
        if (el.dataset.state === "closed") start ??= performance.now()
      })
      observer.observe(el, {
        attributes: true,
        attributeFilter: ["data-state"],
      })
      function sample() {
        if (!el.isConnected) {
          observer.disconnect()
          return
        }
        if (start !== undefined && el.dataset.state === "closed") {
          const r = el.getBoundingClientRect()
          // A frame with the right coordinates can still be empty or invisible.
          // Follow the actual moving icon, including its shell and all opacity layers.
          const face = el.querySelector(`[data-slot="${faceSlot}"]`)
          const otherSlot =
            faceSlot === "morph-surface-collapsed"
              ? "morph-surface-trigger-face"
              : "morph-surface-collapsed"
          const other = el.querySelector(`[data-slot="${otherSlot}"]`)
          const painted =
            faceSlot === "morph-surface-collapsed"
              ? face?.querySelector("button")
              : face?.firstElementChild
          const glyph = face?.querySelector("svg,img")
          const g = glyph?.getBoundingClientRect()
          const glyphX = g ? g.x + g.width / 2 : 0
          const glyphY = g ? g.y + g.height / 2 : 0
          const inside =
            g &&
            g.width > 1 &&
            g.height > 1 &&
            glyphX >= r.left &&
            glyphX <= r.right &&
            glyphY >= r.top &&
            glyphY <= r.bottom
          frames.push({
            ms: performance.now() - start,
            x: r.x,
            y: r.y,
            width: r.width,
            source: opacity(source),
            shell: opacity(el),
            material: Number(getComputedStyle(material).opacity),
            chrome: Math.max(...layers.map((n) => opacity(n))),
            glyph: glyph && inside ? opacity(glyph) : 0,
            glyphX,
            glyphY,
            label: labelOpacity(face),
            secondLabel: labelOpacity(other),
            edge: painted ? borderWidth(painted) : null,
          })
        }
        requestAnimationFrame(sample)
      }
      sample()
      return frames
    },
    { source, faceSlot }
  )
  await source.dispose()
  return recording
}

// A virtual RAF cadence keeps the last few subpixel frames observable on slow
// WebKit CI machines. GSAP and the sample both use the browser's installed clock.
async function recordReturn(
  dialog: Locator,
  trigger: Locator,
  dismiss: () => Promise<void>,
  faceSlot?: string
) {
  const clock = dialog.page().clock
  await clock.pauseAt(await dialog.page().evaluate(() => Date.now() + 1000))
  await clock.runFor(350) // finish any remaining entry motion
  try {
    const path = await sampleDock(dialog, trigger, faceSlot)
    await dismiss()
    await clock.runFor(650)
    const frames = await path.jsonValue()
    await path.dispose()
    return frames
  } finally {
    await clock.resume()
  }
}

async function assertDockHandoff(
  frames: DockFrame[],
  trigger: Locator,
  edge?: number
) {
  expect(frames.some((f) => f.material > 0.03 && f.material < 0.97)).toBe(true)
  // Translation starts at 20 ms and lasts 520 ms. The final oscillation used
  // to play with the shell faded out from 440 ms onwards.
  expect(Math.min(...frames.map((f) => f.shell))).toBeGreaterThan(0.98)
  const rebound = frames.filter((f) => f.ms >= 350 && f.ms <= 520)
  const tail = rebound.filter((f) => f.ms >= 445)
  expect(tail.length).toBeGreaterThanOrEqual(3)
  expect(Math.min(...tail.map((f) => f.glyph))).toBeGreaterThan(0.98)
  expect(
    Math.max(...frames.filter((f) => f.ms < 520).map((f) => f.source))
  ).toBeLessThan(0.02)
  const travel = Math.max(
    ...rebound.map((f) =>
      Math.hypot(f.glyphX - rebound[0].glyphX, f.glyphY - rebound[0].glyphY)
    )
  )
  expect(travel).toBeGreaterThan(0.45)
  expect(
    Math.max(
      ...tail.map((f) =>
        Math.hypot(f.glyphX - tail[0].glyphX, f.glyphY - tail[0].glyphY)
      )
    )
  ).toBeGreaterThan(0.05)
  expect(Math.max(...tail.map((f) => f.chrome))).toBeLessThan(0.02)
  if (edge !== undefined)
    expect(tail.map((f) => f.edge)).toEqual(tail.map(() => edge))
  const last = frames.at(-1)!
  expect(last.ms).toBeGreaterThan(510)
  const target = await trigger.evaluate((el) => {
    const anchor = el.closest("[data-glass-action-frame]") ?? el
    const r = anchor.getBoundingClientRect()
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      opacity: Number(getComputedStyle(anchor).opacity),
    }
  })
  expect(Math.hypot(last.x - target.x, last.y - target.y)).toBeLessThan(2)
  expect(Math.abs(last.width - target.width)).toBeLessThan(2)
  expect(target.opacity).toBeGreaterThan(0.98)
}

async function openPage(page: Page, controlled = false) {
  if (controlled) {
    // Software WebKit can spend most of the default test timeout starting its
    // clock and loading the page when both browser projects run concurrently.
    if (test.info().project.name === "webkit") test.setTimeout(60_000)
    await page.clock.install()
  }
  await page.addInitScript(
    ({ theme, keys }) => {
      localStorage.setItem(
        keys.theme,
        JSON.stringify({
          ...theme,
          mode: "dark",
          modePreference: "dark",
          auroraPaused: true,
        })
      )
    },
    { theme: DEFAULT_THEME, keys: STORAGE_KEYS }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
}

test("重置确认收回原按钮，上一级保留在原位", async ({ page }) => {
  await openPage(page, true)
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const settings = page.locator('[role="dialog"][aria-label="背景与主题"]')
  const reset = settings.getByRole("button", { name: "恢复默认书签与设置" })
  await expect(reset).toBeVisible()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(reset).toHaveCSS("border-top-width", "0px")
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
  const frames = await recordReturn(
    confirm,
    reset,
    () =>
      confirm
        .getByRole("button", { name: "取消", exact: true })
        .click({ force: true }),
    "morph-surface-collapsed"
  )
  await expect(confirm).toHaveCount(0)
  await expect(reset).toBeFocused()
  await expect(settings).toHaveAttribute("data-state", "open")
  const restoredBox = (await reset.boundingBox())!
  expect(Math.abs(restoredBox.y - openerBox.y)).toBeLessThan(2)
  await assertDockHandoff(frames, reset, 0)
  // The reset button is a single borderless text-and-icon control. Two
  // partially opaque copies briefly dull the text even when they line up.
  const returningLabel = frames.filter((f) => f.ms >= 290 && f.ms <= 520)
  expect(Math.min(...returningLabel.map((f) => f.label))).toBeGreaterThan(0.98)
  expect(Math.max(...returningLabel.map((f) => f.secondLabel))).toBeLessThan(
    0.02
  )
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

test("无框搜索引擎按钮随面板完整回弹后才交回原位", async ({ page }) => {
  await openPage(page, true)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const engine = page.getByRole("button", { name: /切换搜索引擎，当前为/ })
  await engine.click()
  const dialog = page.locator('[role="dialog"][aria-label="切换搜索引擎"]')
  await expect(dialog).toBeVisible()
  await expect(
    dialog.locator('[data-slot="morph-surface-material"]')
  ).toHaveCSS("opacity", "1")
  const frames = await recordReturn(
    dialog,
    engine,
    () => page.keyboard.press("Escape"),
    "morph-surface-collapsed"
  )
  await expect(dialog).toHaveCount(0)
  await assertDockHandoff(frames, engine)
})

test("面板回弹途中再次用键盘打开时，清除替身并在下次关闭后归还焦点", async ({
  page,
}) => {
  await openPage(page, true)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const button = page.getByRole("button", { name: "背景主题与备份设置" })
  const panel = page.locator(
    '[data-slot="morph-surface-shell"][aria-label="背景与主题"]'
  )
  await button.focus()
  await page.keyboard.press("Enter")
  await expect(panel).toBeVisible()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await page.clock.runFor(600)
    await page.keyboard.press("Escape")
    await page.clock.runFor(390)
    await expect(panel).toHaveAttribute("data-state", "closed")
    // It is still the same mounted shell and the first return has a visible face.
    const face = panel.locator('[data-slot="morph-surface-trigger-face"]')
    expect(
      await face.evaluate((el) => Number(getComputedStyle(el).opacity))
    ).toBeGreaterThan(0.5)
    await button.focus()
    await page.keyboard.press("Enter")
    await page.clock.runFor(650)
    await expect(panel).toHaveCount(1)
    await expect(panel).toHaveAttribute("data-state", "open")
    await expect(
      panel.locator('[data-slot="morph-surface-material"]')
    ).toHaveCSS("opacity", "1")
    await expect(face).toBeEmpty()

    await expect(button).toHaveCSS("opacity", "0")
    await page.keyboard.press("Escape")
    await page.clock.runFor(620)
  } finally {
    await page.clock.resume()
  }
  await expect(panel).toHaveCount(0)
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS("opacity", "1")
  expect(await button.evaluate((el) => el.style.opacity)).toBe("")
})

test("命令面板、书签表单和分组下拉按层级关闭", async ({ page }) => {
  await openPage(page)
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
  await openPage(page, true)
  await page.getByRole("button", { name: "分组管理", exact: true }).click()
  const manage = page.locator('[role="dialog"][aria-label="分组排序与管理"]')
  await expect(manage.getByRole("switch")).toHaveCount(0)
  const create = manage.getByRole("button", { name: "新建", exact: true })
  await expect(create.locator("..")).toHaveAttribute(
    "data-glass-action-frame",
    "secondary"
  )
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await create.click()
  const form = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(form).toBeVisible()
  await expect(manage).toHaveAttribute("data-state", "open")
  await form.getByRole("textbox").fill("测试分组")
  const frames = await recordReturn(form, create, () =>
    form.getByRole("button", { name: "创建分组" }).click({ force: true })
  )
  await expect(create).toBeFocused()
  await expect(manage).toHaveAttribute("data-state", "open")
  await assertDockHandoff(frames, create, 1)
  await page.emulateMedia({ reducedMotion: "reduce" })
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
  await openPage(page)
  await page.getByRole("button", { name: "分组管理", exact: true }).click()
  const groups = page.getByRole("dialog", { name: "分组排序与管理" })
  await groups.getByRole("button", { name: "新建", exact: true }).click()
  const create = page.getByRole("dialog", { name: "新建书签分组" })
  await create.getByRole("textbox").fill("落位测试")
  await create.getByRole("button", { name: "创建分组" }).click()
  await expect(create).toHaveCount(0)
  await groups.getByRole("button", { name: "收起分组管理" }).click()
  await expect(groups).toHaveCount(0)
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
