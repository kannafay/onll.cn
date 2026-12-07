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

const disclosure = (page: Page) =>
  page.getByRole("button", { name: /展开全部|收起书签/ })

async function checkContinuousGrid(page: Page, count: number) {
  const geometry = await page
    .locator(gridSelector)
    .evaluate((grid, toggleSelector) => {
      const cells = [...grid.children] as HTMLElement[]
      const rows = new Map<number, number>()
      for (const cell of cells) rows.set(cell.offsetTop, cell.offsetHeight)
      const ordered = [...rows].sort(([a], [b]) => a - b)
      const rowGap = parseFloat(getComputedStyle(grid).rowGap)
      const gapErrors = ordered
        .slice(1)
        .map(([top], i) =>
          Math.abs(top - ordered[i][0] - ordered[i][1] - rowGap)
        )
      const button = document.querySelector(toggleSelector)!
      return {
        cells: cells.length,
        allCards: cells.every((cell) =>
          cell.querySelector("[data-bm-card-id]")
        ),
        gapError: Math.max(0, ...gapErrors),
        gridContainsButton: grid.contains(button),
        footerGap:
          button.getBoundingClientRect().top -
          grid.getBoundingClientRect().bottom,
      }
    }, toggleSelector)
  expect(geometry.cells).toBe(count)
  expect(geometry.allCards).toBe(true)
  expect(geometry.gapError).toBeLessThan(2)
  expect(geometry.gridContainsButton).toBe(false)
  expect(geometry.footerGap).toBeGreaterThanOrEqual(8)
  expect(geometry.footerGap).toBeLessThan(28)
  await expect(disclosure(page)).toHaveCount(1)
}

test("one disclosure follows an uninterrupted grid and supports keyboard use and group changes", async ({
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
  await checkContinuousGrid(page, 12)
  await toggle.focus()
  await page.keyboard.press("Enter")
  await expect(grid.getByRole("link")).toHaveCount(40)
  await expect(toggle).toBeFocused()
  await checkContinuousGrid(page, 40)
  await page.keyboard.press("Shift+Tab")
  await expect(grid.getByRole("link").last()).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(toggle).toBeFocused()
  await page.keyboard.press("Space")
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(grid.locator("[data-bm-card-id]")).toHaveCount(12)
  await expect(toggle).toBeFocused()
  await checkContinuousGrid(page, 12)

  await toggle.click()
  await page.locator("[data-tab-id]").nth(1).click()
  await expect(toggle).toHaveCount(0)
  await page.locator('[data-tab-id="all"]').click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(grid.getByRole("link")).toHaveCount(12)
})

test("the moving footer stays below the reveal edge and can reverse without a height jump", async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 1280, height: 1080 })
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const toggle = page.locator(toggleSelector)
  await toggle.scrollIntoViewIfNeeded()
  const clickVisibleFooter = async () => {
    await expect(disclosure(page)).toHaveCount(1)
    const hit = await toggle.evaluate((button) => {
      const box = button.getBoundingClientRect()
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2
      const clip = document
        .querySelector("[data-bookmark-fold-viewport]")!
        .getBoundingClientRect()
      return {
        x,
        y,
        gap: box.top - clip.bottom,
        hit: button.contains(document.elementFromPoint(x, y)),
      }
    })
    expect(hit.hit).toBe(true)
    expect(hit.gap).toBeGreaterThanOrEqual(8)
    expect(hit.gap).toBeLessThan(28)
    await page.mouse.click(hit.x, hit.y)
  }
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  const clipped = page.locator("[data-bookmark-fold-viewport]")
  const initial = (await clipped.boundingBox())!.height
  const initialFooter = (await toggle.boundingBox())!.y
  const h = () => clipped.evaluate((el) => el.getBoundingClientRect().height)
  await clickVisibleFooter()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  const full = await clipped.evaluate(
    (el) => el.firstElementChild!.getBoundingClientRect().height
  )
  await page.clock.runFor(128)
  const current = await h()
  expect(current).toBeGreaterThan(initial + 10)
  expect(current).toBeLessThan(full - 10)
  expect((await toggle.boundingBox())!.y).toBeGreaterThan(initialFooter + 6)
  await clickVisibleFooter()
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
  await clickVisibleFooter()
  expect(Math.abs((await h()) - returning)).toBeLessThan(2)
  await page.clock.runFor(96)
  expect(await h()).toBeGreaterThan(returning + 5)
  await clickVisibleFooter()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  // Changing the motion preference while closing must settle the grid immediately.
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(h).toBeLessThanOrEqual(initial + 1)
  await page.clock.runFor(48) // Flush React Motion presence after the zero-duration exit.
  await expect(page.locator(gridSelector + " [data-bm-card-id]")).toHaveCount(
    12
  )
})

test("a press held on the moving footer completes on release, and dragging away cancels it", async ({
  page,
}) => {
  await page.clock.install()
  await page.setViewportSize({ width: 1280, height: 1250 })
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500))
  const toggle = page.locator(toggleSelector)
  const center = async () => {
    const r = (await toggle.boundingBox())!
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }
  const initial = await center()
  await page.mouse.click(initial.x, initial.y)
  await page.clock.runFor(96)
  const opening = await center()
  await page.mouse.move(opening.x, opening.y)
  await page.mouse.down()
  await page.clock.runFor(72)
  expect(Math.abs((await center()).y - opening.y)).toBeGreaterThan(24)
  await page.mouse.up()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await page.clock.runFor(64)
  const closing = await center()
  await page.mouse.move(closing.x, closing.y)
  await page.mouse.down()
  await page.mouse.move(closing.x + 120, closing.y)
  await page.clock.runFor(64)
  await page.mouse.up()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(disclosure(page)).toHaveCount(1)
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

test("folding keeps the first twelve cards painted and never flashes the hidden rows or scrollbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await start(page)
  const toggle = page.locator(toggleSelector)
  const viewport = page.locator("[data-bookmark-fold-viewport]")
  await toggle.scrollIntoViewIfNeeded()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const recorder = await viewport.evaluateHandle((outer) => {
    const grid = outer.querySelector<HTMLElement>("[data-bookmark-grid]")!
    const button = document.querySelector<HTMLElement>(
      "[data-bookmark-expand-toggle]"
    )!
    const scroller = outer.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )!
    const labelBox = button.querySelector<HTMLElement>(
      "[data-bookmark-fold-labels]"
    )!
    const collapsed = outer.getBoundingClientRect().height
    const retained = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-bm-card-id]"),
      (card) => {
        const title = card.querySelector<HTMLElement>(".bookmark-card-title")!
        const rect = title.getBoundingClientRect()
        return {
          card,
          title,
          text: title.textContent,
          x: rect.x,
          y: rect.y - outer.getBoundingClientRect().top,
        }
      }
    )
    const alpha = (el: Element) => {
      let opacity = 1
      for (let n: Element | null = el; n && n !== outer; n = n.parentElement) {
        const s = getComputedStyle(n)
        if (s.visibility === "hidden" || s.display === "none") return 0
        opacity *= Number(s.opacity)
      }
      return opacity
    }
    const sample = () => {
      const clip = outer.getBoundingClientRect()
      const cards = grid.querySelectorAll<HTMLElement>("[data-bm-card-id]")
      const label = labelBox.getBoundingClientRect()
      let readable = 0,
        drift = 0,
        listChanged = false,
        faintest = 1,
        leaked = 0
      for (const span of labelBox.children) {
        const r = span.getBoundingClientRect()
        const visible = Math.max(
          0,
          Math.min(label.bottom, r.bottom) - Math.max(label.top, r.top)
        )
        if (span.textContent?.trim() && r.height)
          readable +=
            (visible / r.height) * Number(getComputedStyle(span).opacity)
      }
      retained.forEach(({ card, title, text, x, y }, index) => {
        listChanged ||=
          cards[index] !== card ||
          !card.contains(title) ||
          title.textContent !== text
        const r = title.getBoundingClientRect()
        drift = Math.max(drift, Math.abs(r.x - x), Math.abs(r.y - clip.top - y))
        faintest = Math.min(faintest, alpha(title))
      })
      // Removed Motion children can remain absolutely positioned for a paint.
      // Inspect their actual clipped painted area even when inert disables hit testing.
      if (clip.height <= collapsed + 1 && cards.length > 12) {
        for (const card of Array.from(cards).slice(12)) {
          const r = card.getBoundingClientRect()
          let top = Math.max(r.top, clip.bottom + 1, 0)
          let bottom = Math.min(r.bottom, window.innerHeight)
          for (
            let p = card.parentElement;
            bottom > top && p;
            p = p.parentElement
          ) {
            if (getComputedStyle(p).overflowY === "visible") continue
            const b = p.getBoundingClientRect()
            top = Math.max(top, b.top)
            bottom = Math.min(bottom, b.bottom)
          }
          if (bottom > top + 1 && alpha(card) > 0.02) leaked++
        }
      }
      return {
        height: clip.height,
        scrollHeight: scroller.scrollHeight,
        readable,
        drift,
        faintest,
        listChanged,
        leaked,
      }
    }
    const frames = [sample()]
    let raf = 0
    const frame = () => {
      frames.push(sample())
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return { frames, stop: () => cancelAnimationFrame(raf) }
  })
  try {
    for (const expand of [true, false]) {
      await toggle.scrollIntoViewIfNeeded()
      const index = await recorder.evaluate((r) => r.frames.length - 1)
      await toggle.click()
      await expect(toggle).toHaveAttribute("aria-expanded", String(expand))
      await expect
        .poll(() =>
          viewport.evaluate((el) => ({
            height: el.style.height,
            count: el.querySelectorAll("[data-bm-card-id]").length,
          }))
        )
        .toEqual({ height: "", count: expand ? 40 : 12 })
      await viewport.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done()))
          )
      )
      const samples = await recorder.evaluate(
        (r, start) => r.frames.slice(start),
        index
      )
      const direction = expand ? 1 : -1
      expect(
        (samples.at(-1)!.height - samples[0].height) * direction
      ).toBeGreaterThan(100)
      const worstRebound = (key: "height" | "scrollHeight") =>
        Math.max(
          0,
          ...samples
            .slice(1)
            .map((s, i) => (samples[i][key] - s[key]) * direction)
        )
      expect
        .soft(worstRebound("height"), "the visible grid reverses height")
        .toBeLessThanOrEqual(2)
      expect
        .soft(worstRebound("scrollHeight"), "the document scrollbar rebounds")
        .toBeLessThanOrEqual(2)
      expect
        .soft(
          Math.max(...samples.map((s) => s.leaked)),
          "cards painted below the final clip"
        )
        .toBe(0)
      expect(samples.some((s) => s.listChanged)).toBe(false)
      expect(Math.max(...samples.map((s) => s.drift))).toBeLessThan(2.1)
      expect(Math.min(...samples.map((s) => s.faintest))).toBeGreaterThan(0.97)
      expect(Math.min(...samples.map((s) => s.readable))).toBeGreaterThan(0.3)
    }
  } finally {
    await recorder.evaluate((r) => r.stop())
    await recorder.dispose()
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
      const glassAncestors = new Set<Element>()
      for (const face of faces) {
        const glass = face.querySelector(".glass-material")
        if (!glass)
          throw new Error("A revealed bookmark lost its glass surface")
        for (
          let el: Element | null = glass;
          el && !glassAncestors.has(el);
          el = el.parentElement
        ) {
          glassAncestors.add(el)
        }
      }
      const fadingGlass = Array.from(glassAncestors)
        .filter((el) => {
          const opacity = Number(getComputedStyle(el).opacity)
          return opacity > 0 && opacity < 1
        })
        .map((el) => el.className)
      const blending = Array.from(faces).some((face) => {
        const content = face.querySelector(".bookmark-card-face")!
        const opacity = Number(getComputedStyle(content).opacity)
        return opacity > 0.3 && opacity < 1 && face.style.translate !== ""
      })
      if (!first || !last || first.inert || !last.inert)
        return { fadingGlass, blending, usable: false }
      const link = first.querySelector("a")!
      link.focus({ preventScroll: true })
      const r = link.getBoundingClientRect()
      const hit = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2
      )
      return {
        fadingGlass,
        blending,
        usable: document.activeElement === link && link.contains(hit),
      }
    })
    expect(
      sample.fadingGlass,
      "only content inside the glass may fade"
    ).toEqual([])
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
  await expect(disclosure(page)).toHaveCount(1)
  await toggle.scrollIntoViewIfNeeded()
  await toggle.focus()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const samples = await page.evaluate(async (selector) => {
    const button = document.querySelector<HTMLButtonElement>(selector)!
    const viewport = button.closest<HTMLElement>(
      "[data-overlayscrollbars-viewport]"
    )!
    const measured = [viewport.scrollTop]
    button.click()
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
  await checkContinuousGrid(page, 12)
})

test("expanded keyboard sorting crosses the twelfth bookmark and survives reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await start(page)
  await page.locator(toggleSelector).click()
  await page.getByRole("button", { name: "编辑卡片布局", exact: true }).click()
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
