import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_BOOKMARKS, DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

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
  await page.setViewportSize({ width: 1280, height: 720 })
  await start(page)
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  const edit = page.getByRole("button", { name: "编辑书签", exact: true })
  const toolbarHeight = await edit.evaluate((el) => getComputedStyle(el).height)
  await expect(toggle).toHaveAccessibleName(/展开全部.*28/)
  await expect(toggle).toHaveCSS("height", toolbarHeight)
  await expect(toggle).toHaveAttribute(
    "aria-controls",
    (await page.getByRole("tabpanel").getAttribute("id"))!
  )
  await checkContinuousGrid(page, 12)
  await toggle.focus()
  await page.keyboard.press("Enter")
  await expect(grid.getByRole("link")).toHaveCount(40)
  await expect(toggle).toHaveCSS("height", toolbarHeight)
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
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(grid.getByRole("link")).toHaveCount(40)
  await toggle.click()
  await page.locator("[data-tab-id]").nth(1).click()
  await page.locator('[data-tab-id="all"]').click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(grid.getByRole("link")).toHaveCount(12)
})

test("groups keep independent fold states when leaving during an animation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1080 })
  await page.addInitScript(
    ({ key, bookmarks }) => localStorage.setItem(key, JSON.stringify(bookmarks)),
    {
      key: STORAGE_KEYS.bookmarks,
      bookmarks: DEFAULT_BOOKMARKS.map((bookmark, index) => ({
        ...bookmark,
        groupId: index % 2 === 0 ? "grp-daily" : "grp-ai",
      })),
    }
  )
  await start(page)
  await page.locator('[data-intro-phase="done"]').waitFor()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const viewport = page.locator("[data-bookmark-fold-viewport]")
  const links = page.locator(gridSelector).getByRole("link")
  const all = page.locator('[data-tab-id="all"]')
  const daily = page.locator('[data-tab-id="grp-daily"]')
  const toggle = page.locator(toggleSelector)
  const pauseFold = (direction: "opening" | "closing") =>
    viewport.evaluate((outer, direction) => new Promise<void>((resolve) => {
      const clip = outer.querySelector("[data-bookmark-fold-clip]")!
      const disclosure = outer.parentElement!.querySelector("[data-bookmark-fold-disclosure]")!
      const observer = new MutationObserver(() => {
        if (outer.getAttribute("data-bookmark-fold-motion") !== direction) return
        observer.disconnect()
        for (const element of [clip, clip.firstElementChild!, disclosure]) {
          for (const animation of element.getAnimations()) {
            animation.pause()
            animation.currentTime = Number(animation.effect!.getTiming().duration) * 0.4
          }
        }
        resolve()
      })
      observer.observe(outer, { attributeFilter: ["data-bookmark-fold-motion"] })
      outer.closest(".startpage-scroll-viewport")!.scrollTop = 0
      disclosure.querySelector("button")!.click()
    }), direction)

  await pauseFold("opening")
  await daily.click()
  await expect(daily).toHaveAttribute("aria-selected", "true")
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(links).toHaveCount(12)
  await expect.poll(() => viewport.evaluate((el) => el.style.height)).toBe("")
  await pauseFold("opening")
  await all.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(links).toHaveCount(40)
  await expect.poll(() => viewport.evaluate((el) => el.style.height)).toBe("")
  await pauseFold("closing")
  await daily.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(links).toHaveCount(20)
  await all.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(links).toHaveCount(12)
  await expect(viewport).not.toHaveAttribute("data-bookmark-fold-motion", /.+/)
})

test("the fold edge and button move together and reverse from the current position", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1080 })
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const viewport = page.locator("[data-bookmark-fold-viewport]")
  const frames = await viewport.evaluate(async (outer) => {
    const button = document.querySelector<HTMLButtonElement>("[data-bookmark-expand-toggle]")!
    const rail = button.closest<HTMLElement>("[data-bookmark-fold-disclosure]")!
    const clip = outer.querySelector<HTMLElement>("[data-bookmark-fold-clip]")!
    const first = outer.querySelector<HTMLElement>("[data-bm-card-id]")!
    const getTracks = () => [clip, clip.firstElementChild!, rail]
      .flatMap((el) => el.getAnimations())
    const sample = () => ({
      height: (outer as HTMLElement).offsetHeight,
      inlineHeight: (outer as HTMLElement).style.height,
      edge: clip.getBoundingClientRect().bottom,
      button: button.getBoundingClientRect().top,
      first: first.getBoundingClientRect().top,
    })
    const click = (direction: string) => new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        if (outer.getAttribute("data-bookmark-fold-motion") !== direction) return
        observer.disconnect()
        resolve()
      })
      observer.observe(outer, { attributeFilter: ["data-bookmark-fold-motion"] })
      button.click()
    })
    const seek = (fraction: number) => {
      for (const track of getTracks()) {
        track.pause()
        track.currentTime = Number(track.effect!.getTiming().duration) * fraction
      }
    }

    const closed = sample()
    await click("opening")
    seek(0)
    const start = sample()
    seek(0.35)
    const mid = sample()

    await click("closing")
    seek(0)
    const reversed = sample()
    seek(0.4)
    const closing = sample()

    await click("opening")
    seek(0)
    const reopened = sample()
    for (const track of getTracks()) track.finish()
    return { closed, start, mid, reversed, closing, reopened }
  })
  expect(frames.start.height).toBeGreaterThan(frames.closed.height + 100)
  expect(frames.mid.edge - frames.start.edge).toBeGreaterThan(10)
  expect(frames.reversed.edge).toBeCloseTo(frames.mid.edge, 0)
  expect(frames.reopened.edge).toBeCloseTo(frames.closing.edge, 0)
  expect(frames.reversed.button).toBeCloseTo(frames.mid.button, 0)
  expect(frames.reopened.button).toBeCloseTo(frames.closing.button, 0)
  for (const frame of Object.values(frames).slice(1)) {
    expect(frame.height).toBe(frames.start.height)
    expect(frame.inlineHeight).toBe("")
    expect(frame.first).toBeCloseTo(frames.closed.first, 0)
    expect(frame.button - frame.edge).toBeCloseTo(
      frames.closed.button - frames.closed.edge,
      0
    )
  }
  await expect(viewport).not.toHaveAttribute("data-bookmark-fold-motion", /.+/)
  await expect(page.locator(gridSelector).getByRole("link")).toHaveCount(40)
  await checkContinuousGrid(page, 40)
})

test("the disclosure only activates when a pointer press completes on the button", async ({
  page,
}) => {
  await start(page)
  const toggle = page.locator(toggleSelector)
  await toggle.scrollIntoViewIfNeeded()
  const box = (await toggle.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + box.width, y)
  await page.mouse.up()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")

  await page.mouse.move(x, y)
  await page.mouse.down()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await page.mouse.up()
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(disclosure(page)).toHaveCount(1)
})

test("both disclosure labels travel and fade together", async ({ page }) => {
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const midway = await page.evaluate(async (selector) => {
    const button = document.querySelector<HTMLButtonElement>(selector)!
    const labels = button.querySelectorAll<HTMLElement>(
      "[data-bookmark-fold-labels] > span"
    )
    // Establish the closed styles before yielding to React's expansion.
    for (const label of labels) getComputedStyle(label).getPropertyValue("opacity")
    await new Promise<void>((resolve) => {
      const observer = new MutationObserver(() => {
        if (button.getAttribute("aria-expanded") !== "true") return
        observer.disconnect()
        resolve()
      })
      observer.observe(button, { attributeFilter: ["aria-expanded"] })
      button.click()
    })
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

test("Tab keeps the focus ring aligned with both original and expanded cards", async ({ page }) => {
  await start(page)
  const links = page.locator(gridSelector).getByRole("link")
  const boundary = await links.count()
  await disclosure(page).click()

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await links.nth(boundary - 2).focus()
    for (const index of [boundary - 1, boundary]) {
      await page.keyboard.press("Tab")
      const link = links.nth(index)
      await expect(link).toBeFocused()
      const { radius, cardRadius, border } = await link.evaluate((el) => {
        const card = el.closest(".glass-material") ?? el.querySelector(".glass-material")!
        const ring = getComputedStyle(el, "::after")
        return {
          radius: ring.borderRadius,
          cardRadius: getComputedStyle(card).borderRadius,
          border: ring.borderTop,
        }
      })
      expect(cardRadius).not.toBe("0px")
      expect(radius).toBe(cardRadius)
      expect(border).toMatch(/^2px solid /)
    }
  }
})

test("new bookmark rows can receive keyboard focus as soon as they appear", async ({
  page,
}) => {
  await start(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const toggle = page.locator(toggleSelector)
  await toggle.click()
  const links = page.locator(gridSelector).getByRole("link")
  await expect(links).toHaveCount(40)
  await links.nth(12).focus()
  await expect(links.nth(12)).toBeFocused()
  await links.last().focus()
  await expect(links.last()).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(toggle).toBeFocused()
})

test("closing at the end of a long list keeps the disclosure in view and focused", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await start(page)
  await page.locator('[data-intro-phase="done"]').waitFor()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  await expect(page.getByRole("tablist", { name: "书签分组" })).toHaveCSS("height", "36px")
  await expect(toggle).toHaveCSS("height", "36px")
  await toggle.press("Enter")
  await expect(grid.getByRole("link")).toHaveCount(40)
  await expect(toggle).toHaveCSS("height", "36px")
  await expect(page.locator("[data-bookmark-fold-viewport]")).not.toHaveAttribute(
    "data-bookmark-fold-motion",
    /.+/
  )
  await toggle.scrollIntoViewIfNeeded()
  const scrollState = () => toggle.evaluate((el) => {
    const viewport = el.closest<HTMLElement>("[data-overlayscrollbars-viewport]")!
    return {
      top: viewport.scrollTop,
      max: viewport.scrollHeight - viewport.clientHeight,
    }
  })
  await toggle.evaluate((el) => {
    const scroller = el.closest<HTMLElement>(".startpage-scroll-viewport")!
    scroller.scrollTop = scroller.scrollHeight
  })
  const before = await scrollState()
  const tabs = await page.locator("[data-bookmark-toolbar]").evaluateHandle((toolbar) => {
    const scroller = toolbar.closest<HTMLElement>(".startpage-scroll-viewport")!
    const button = scroller.querySelector("[data-bookmark-expand-toggle]")!
    const positions: { scroll: number; buttonY: number }[] = []
    const measure = () => {
      const top = toolbar.getBoundingClientRect().top
      return Array.from(toolbar.querySelectorAll("[role=tab]"), (tab) =>
        tab.getBoundingClientRect().top - top
      )
    }
    const initial = measure()
    let displacement = 0
    let frame = 0
    const sample = () => {
      positions.push({ scroll: scroller.scrollTop, buttonY: button.getBoundingClientRect().top })
      measure().forEach((top, index) => {
        displacement = Math.max(displacement, Math.abs(top - initial[index]))
      })
      frame = requestAnimationFrame(sample)
    }
    sample()
    return {
      stop: () => {
        cancelAnimationFrame(frame)
        return { displacement, positions }
      },
    }
  })
  await toggle.click()
  await expect(grid.getByRole("link")).toHaveCount(12)
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  }))
  const { displacement, positions } = await tabs.evaluate((recorder) => recorder.stop())
  await tabs.dispose()
  expect(displacement).toBeLessThan(2)
  const after = await scrollState()
  expect(before.top - after.top).toBeGreaterThan(150)
  expect(Math.abs(after.top - after.max)).toBeLessThanOrEqual(2)
  expect(new Set(positions.map((position) => position.scroll)).size).toBeGreaterThan(2)
  const first = positions[0]
  const last = positions.at(-1)!
  for (const position of positions) {
    const progress = (first.scroll - position.scroll) / (first.scroll - last.scroll)
    expect(Math.abs(position.buttonY - first.buttonY - (last.buttonY - first.buttonY) * progress))
      .toBeLessThan(4)
  }
  await expect(toggle).toBeFocused()
  await expect(toggle).toBeInViewport()
  await expect(toggle).toHaveCSS("height", "36px")
  await checkContinuousGrid(page, 12)
})

test("expanded keyboard sorting crosses the twelfth bookmark and survives reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await start(page)
  await page.locator(toggleSelector).click()
  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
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

async function startLongList(page: Page, count: number) {
  await page.setViewportSize({ width: 1366, height: 935 })
  await page.addInitScript(
    ({ key, items, count }) => {
      localStorage.setItem(key, JSON.stringify(Array.from({ length: count }, (_, i) => ({
        ...items[i % items.length], id: "large-" + i, title: "书签 " + i,
      }))))
    },
    { key: STORAGE_KEYS.bookmarks, items: DEFAULT_BOOKMARKS, count }
  )
  await start(page)
  await page.locator('[data-intro-phase="done"]').waitFor()
}

test("长列表编辑只加载附近的控件，可以跨批次排序和反向聚焦末项", async ({ page }) => {
  const count = 240
  await startLongList(page, count)
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  const cards = grid.locator("[data-bm-card-id]")
  await toggle.click()
  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
  await expect(cards).toHaveCount(count)
  expect(await grid.locator(".bookmark-card-tools").count()).toBeLessThan(count / 2)
  await cards.nth(118).scrollIntoViewIfNeeded()
  const grip = cards.nth(118).getByRole("button", { name: /调整.*的顺序/ })
  await expect(grip).toBeInViewport()
  await expect.poll(() => cards.evaluateAll((nodes) => {
    const top = document.querySelector("[data-bookmark-toolbar]")!.getBoundingClientRect().bottom
    return nodes.filter((el) => {
      const rect = el.getBoundingClientRect()
      return rect.top >= top && rect.bottom <= innerHeight && !el.querySelector("button")
    }).length
  })).toBe(0)
  await grip.focus()
  await page.keyboard.press("Space")
  await expect(grip).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("ArrowDown")
  await expect(page.locator('[aria-live="assertive"]')).toContainText("large-122")
  await page.keyboard.press("Space")
  await expect(cards.nth(122)).toHaveAttribute("data-bm-card-id", "large-118")
  await toggle.focus()
  await page.keyboard.press("Shift+Tab")
  await expect(cards.last().getByRole("button", { name: "删除 书签 239" })).toBeFocused()
})

test("长列表按需绘制，收起途中反向展开时保留屏幕上的书签", async ({ page }) => {
  const count = 240
  await startLongList(page, count)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const grid = page.locator(gridSelector)
  const toggle = page.locator(toggleSelector)
  const viewport = page.locator("[data-bookmark-fold-viewport]")
  await toggle.click()
  await expect(grid.getByRole("link")).toHaveCount(count)
  await expect(viewport).not.toHaveAttribute("data-bookmark-fold-motion", /.+/)
  // All links are reachable; heavy artwork and drag tools stay bounded.
  expect(await grid.locator(".bookmark-card-title").count()).toBeLessThan(count / 2)
  expect(await grid.locator(".bookmark-card-tools").count()).toBeLessThanOrEqual(12)
  const last = grid.getByRole("link").last()
  await last.focus()
  await expect(last).toBeFocused()
  await expect(last.locator(".bookmark-card-title")).toHaveText("书签 239")
  await page.keyboard.press("Tab")
  await expect(toggle).toBeFocused()
  await toggle.evaluate((button) => {
    const scroller = button.closest<HTMLElement>(".startpage-scroll-viewport")!
    scroller.scrollTop = scroller.scrollHeight
  })
  const reverse = await toggle.evaluate(async (button) => {
    const scroller = button.closest<HTMLElement>(".startpage-scroll-viewport")!
    const tail = scroller.querySelector('[data-bm-card-id="large-239"]')!
    const frame = () => new Promise(requestAnimationFrame)
    const top = () => tail.getBoundingClientRect().top
    const height = scroller.scrollHeight
    const initial = top()
    button.click()
    const compactHeight = scroller.scrollHeight
    const start = scroller.scrollTop
    for (let i = 0; i < 60 && scroller.scrollTop >= start - 12; i++) await frame()
    const during = top()
    button.click()
    return { height, compactHeight, initial, during, reversed: top() }
  })
  expect(reverse.compactHeight).toBeLessThan(reverse.height / 2)
  expect(Math.abs(reverse.during - reverse.reversed)).toBeLessThan(2)
  await expect(viewport).not.toHaveAttribute("data-bookmark-fold-motion", /.+/)
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
  await expect(grid.getByRole("link")).toHaveCount(count)
  await expect(last).toBeInViewport()
  await expect(last.locator(".bookmark-card-title")).toBeVisible()
  const after = await last.evaluate((el) => el.getBoundingClientRect().top)
  expect(Math.abs(after - reverse.initial)).toBeLessThan(2)
  await toggle.click()
  await expect(grid.getByRole("link")).toHaveCount(12)
  await expect(toggle).toBeFocused()
  await expect(toggle).toBeInViewport()
})
