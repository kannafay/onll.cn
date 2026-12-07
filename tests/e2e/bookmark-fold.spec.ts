import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

const gridSelector = "[data-bookmark-grid]"
const toggleSelector = "[data-bookmark-expand-toggle]"

async function start(page: Page) {
  await page.addInitScript(
    ({ key, theme }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(theme))
    },
    {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, auroraPaused: true, pointerStrength: 0 },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.locator(gridSelector).getByRole("link")).toHaveCount(12)
}

test("the disclosure stays put, supports keyboard navigation and resets for each group", async ({
  page,
}) => {
  await start(page)
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  await expect(toggle).toHaveAccessibleName(/展开全部.*28/)
  await expect(toggle).toHaveAttribute(
    "aria-controls",
    (await grid.getAttribute("id")) as string
  )
  await toggle.focus()
  const before = (await toggle.boundingBox())!
  await page.keyboard.press("Enter")
  await expect(grid.getByRole("link")).toHaveCount(40)
  await expect(toggle).toBeFocused()
  expect(Math.abs((await toggle.boundingBox())!.y - before.y)).toBeLessThan(3)
  await page.keyboard.press("Tab")
  await expect(grid.getByRole("link").nth(12)).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await page.keyboard.press("Space")
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(grid.locator("[data-bm-card-id]")).toHaveCount(12)
  await expect(toggle).toBeFocused()

  await toggle.click()
  await page.locator("[data-tab-id]").nth(1).click()
  await expect(toggle).toHaveCount(0)
  await page.locator('[data-tab-id="all"]').click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(grid.getByRole("link")).toHaveCount(12)
})

test("the same pointer can reverse the reveal midway without a height jump", async ({
  page,
}) => {
  await page.clock.install()
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const toggle = page.locator(toggleSelector)
  await toggle.scrollIntoViewIfNeeded()
  const box = (await toggle.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  const clipped = page.locator("[data-bookmark-fold-viewport]")
  const initial = (await clipped.boundingBox())!.height
  const h = () => clipped.evaluate((el) => el.getBoundingClientRect().height)
  await page.mouse.click(x, y)
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  const full = await clipped.evaluate(
    (el) => el.firstElementChild!.getBoundingClientRect().height
  )
  await page.clock.runFor(128)
  const current = await h()
  expect(current).toBeGreaterThan(initial + 10)
  expect(current).toBeLessThan(full - 10)
  await page.mouse.click(x, y)
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  expect(Math.abs((await h()) - current)).toBeLessThan(2)
  const firstExtra = page.locator(gridSelector + " a").nth(12)
  expect(
    await firstExtra.evaluate((link) => {
      link.focus({ preventScroll: true })
      return document.activeElement === link
    })
  ).toBe(false)
  await page.clock.runFor(80)
  const returning = await h()
  expect(returning).toBeLessThan(current - 2)
  await page.mouse.click(x, y)
  expect(Math.abs((await h()) - returning)).toBeLessThan(2)
  await page.clock.runFor(96)
  expect(await h()).toBeGreaterThan(returning + 5)
  await page.mouse.click(x, y)
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  // Changing the motion preference while closing must settle the grid immediately.
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(h).toBeLessThanOrEqual(initial + 1)
  await page.clock.runFor(48) // Flush React Motion presence after the zero-duration exit.
  await expect(page.locator(gridSelector + " [data-bm-card-id]")).toHaveCount(
    12
  )
})

test("both disclosure labels travel and fade together", async ({ page }) => {
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const midway = await page.evaluate(async (selector) => {
    document.querySelector<HTMLButtonElement>(selector)!.click()
    await Promise.resolve()
    const labels = document.querySelectorAll<HTMLElement>(
      "[data-bookmark-fold-labels] > span"
    )
    return Array.from(labels, (label) => {
      // Flush CSS and read a deterministic intermediate frame in either engine.
      getComputedStyle(label).getPropertyValue("translate")
      for (const animation of label.getAnimations()) {
        animation.pause()
        animation.currentTime = 100
      }
      const css = getComputedStyle(label)
      return { alpha: Number(css.opacity), translate: css.translate }
    })
  }, toggleSelector)
  expect(midway).toHaveLength(2)
  for (const [index, { alpha, translate }] of midway.entries()) {
    expect(alpha).toBeGreaterThan(0)
    expect(alpha).toBeLessThan(1)
    const y = parseFloat(translate.split(" ")[1])
    expect(Math.abs(y)).toBeGreaterThan(0)
    expect(Math.abs(y)).toBeLessThan(100)
    expect(Math.sign(y)).toBe(index === 0 ? -1 : 1)
  }
})

test("each revealed row accepts input while rows below the reveal edge stay inert", async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 1280, height: 1200 })
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
  await page
    .locator(toggleSelector)
    .evaluate((button: HTMLButtonElement) => button.click())
  let sawRowBlend = false
  let usable = false
  for (const step of [140, 16, 16, 16, 16]) {
    await page.clock.runFor(step)
    const sample = await page.evaluate(() => {
      const faces = document.querySelectorAll<HTMLElement>(
        "[data-bookmark-fold-face]"
      )
      const first = faces[0],
        last = faces[faces.length - 1]
      const blending = Array.from(faces).some((face) => {
        const opacity = parseFloat(face.style.opacity)
        return opacity > 0.3 && opacity < 1 && face.style.translate !== ""
      })
      if (!first || !last || first.inert || !last.inert)
        return { blending, usable: false }
      const link = first.querySelector("a")!
      link.focus({ preventScroll: true })
      const r = link.getBoundingClientRect()
      const hit = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2
      )
      return {
        blending,
        usable: document.activeElement === link && link.contains(hit),
      }
    })
    sawRowBlend ||= sample.blending
    usable ||= sample.usable
    if (sawRowBlend && usable) break
  }
  expect({ sawRowBlend, usable }).toEqual({ sawRowBlend: true, usable: true })
})

test("closing a long list from its end follows its height and restores disclosure focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await start(page)
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  await toggle.click()
  const bottom = page.getByRole("button", { name: "从列表末尾收起书签" })
  await bottom.scrollIntoViewIfNeeded()
  await bottom.focus()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const samples = await page.evaluate(async (selector) => {
    const button = document.querySelector<HTMLButtonElement>(selector)!
    const viewport = button.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )!
    const measured = [viewport.scrollTop]
    document
      .querySelector<HTMLButtonElement>('[aria-label="从列表末尾收起书签"]')!
      .click()
    measured.push(viewport.scrollTop)
    for (let i = 0; i < 100; i++) {
      await new Promise(requestAnimationFrame)
      measured.push(viewport.scrollTop)
      if (
        !document
          .querySelector("[data-bookmark-fold-viewport]")
          ?.getAttribute("style")
          ?.includes("height:")
      )
        break
    }
    return measured
  }, toggleSelector)
  expect(samples[0] - samples.at(-1)!).toBeGreaterThan(150)
  expect(Math.abs(samples[1] - samples[0])).toBeLessThan(4)
  expect(
    samples.some((v) => v < samples[0] - 7 && v > samples.at(-1)! + 7)
  ).toBe(true)
  await expect(grid.getByRole("link")).toHaveCount(12)
  await expect(toggle).toBeFocused()
  await expect(toggle).toBeInViewport()
  await expect(bottom).toHaveCount(0)
})

test("expanded keyboard sorting crosses the disclosure row and survives reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await start(page)
  await page.locator(toggleSelector).click()
  await page.getByRole("button", { name: "分组与书签管理" }).click()
  await page.getByRole("switch", { name: "编辑卡片布局" }).click()
  await page.getByRole("button", { name: "收起分组管理" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  const cards = page.locator(gridSelector + " [data-bm-card-id]")
  const prior = await cards.evaluateAll((nodes) =>
    nodes.map((el) => el.getAttribute("data-bm-card-id"))
  )
  const source = cards.nth(8).getByRole("button", { name: /调整.*的顺序/ })
  await source.scrollIntoViewIfNeeded()
  await source.focus()
  await page.keyboard.press("Space")
  await expect(source).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("ArrowDown")
  await expect(page.locator('[aria-live="assertive"]')).toContainText(
    prior[12]!
  )
  await page.keyboard.press("Space")
  await expect(cards.nth(12)).toHaveAttribute("data-bm-card-id", prior[8]!)
  await page.reload()
  await page.locator(toggleSelector).click()
  await expect(cards.nth(12)).toHaveAttribute("data-bm-card-id", prior[8]!)
})
