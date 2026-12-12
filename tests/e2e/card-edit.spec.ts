import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

const root = "[data-bm-card-id]"
const github = (page: Page) => page.locator('[data-bm-card-id="bm-github"]')
const toggle = (page: Page, editing: boolean) =>
  page.getByRole("button", {
    name: editing ? "完成卡片编辑" : "编辑书签",
    exact: true,
  })

async function start(page: Page) {
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        backgroundType: "dot-grid",
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(github(page)).toBeVisible()
}

async function center(target: Locator) {
  const b = (await target.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

test("borderless card actions show hover fill and turn delete red on hover", async ({ page }) => {
  await start(page)
  await toggle(page, false).click()
  const card = github(page)
  const tray = card.locator(".bookmark-card-actions")
  const edit = tray.getByRole("button", { name: "编辑 GitHub" })
  const remove = tray.getByRole("button", { name: "删除 GitHub" })
  await page.mouse.move(1, 1)
  const fill = (button: Locator) =>
    button.evaluate((el) => getComputedStyle(el, "::before").backgroundColor)
  const radius = (button: Locator) =>
    button.evaluate((el) => getComputedStyle(el, "::before").borderRadius)
  const transparent = "rgba(0, 0, 0, 0)"
  await expect(tray).toHaveCSS("background-color", transparent)
  await expect(tray).toHaveCSS("border-top-width", "0px")
  await expect(card).toHaveCSS("--spotlight-card-border", "transparent")
  await expect(remove.locator("svg.lucide-trash-2")).toHaveCount(1)
  expect(await radius(remove)).toBe(await radius(edit))
  const colors = await remove.evaluate((el) => {
    const probe = document.createElement("span")
    probe.style.color = "var(--destructive)"
    el.append(probe)
    const expected = getComputedStyle(probe).color
    probe.remove()
    return [getComputedStyle(el).color, expected]
  })
  const [restingColor, dangerColor] = colors
  expect(restingColor).not.toBe(dangerColor)
  await expect(edit).toHaveCSS("color", restingColor)
  const geometry = await tray.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const card = el.closest("[data-bm-card-id]")!.getBoundingClientRect()
    const [first, second] = Array.from(el.querySelectorAll("button"), (b) => {
      const hit = b.getBoundingClientRect(), fill = getComputedStyle(b, "::before")
      return { x: hit.x + parseFloat(fill.left), y: hit.y + parseFloat(fill.top),
        w: parseFloat(fill.width), h: parseFloat(fill.height) }
    })
    return { size: [rect.width, rect.height], face: [first.w, first.h], deleteInsets: [
      second.y - card.top, card.right - second.x - second.w,
    ], gaps: [
      first.x - rect.left, first.y - rect.top,
      second.x - first.x - first.w, rect.right - second.x - second.w,
      rect.bottom - first.y - first.h,
    ] }
  })
  expect(geometry.size).toEqual([52, 28])
  expect(geometry.face).toEqual([22, 22])
  expect(geometry.gaps).toEqual([3, 3, 2, 3, 3])
  expect(geometry.deleteInsets[0]).toBeCloseTo(geometry.deleteInsets[1], 2)
  expect(await fill(edit)).toBe(transparent)
  expect(await fill(remove)).toBe(transparent)
  await remove.hover()
  await expect.poll(() => fill(remove)).not.toBe(transparent)
  await expect(remove).toHaveCSS("color", dangerColor)
  expect(await fill(edit)).toBe(transparent)
  await page.mouse.move(1, 1)
  await expect.poll(() => fill(remove)).toBe(transparent)
  await expect(remove).toHaveCSS("color", restingColor)
  await remove.focus()
  await page.keyboard.press("Shift+Tab")
  await expect(edit).toBeFocused()
  await expect.poll(() => fill(edit)).not.toBe(transparent)
  expect(await fill(remove)).toBe(transparent)
})

for (const width of [320, 360, 390, 1366]) {
  test.describe(`viewport ${width}`, () => {
    test.use({
      viewport: { width, height: width < 500 ? 750 : 935 },
      isMobile: width < 500,
      hasTouch: width < 500,
    })
    test(`${width}px retains the bookmark body with accessible controls at the edge`, async ({
      page,
    }) => {
      await start(page)
      const card = github(page)
      const logo = card.locator(".bookmark-card-logo")
      const copy = card.locator(".bookmark-card-copy")
      const link = card.getByRole("link")
      const editor = page.getByRole("dialog", { name: "编辑书签" })
      const description = copy.getByText("代码托管与开源协作", { exact: true })
      const title = copy.getByText("GitHub", { exact: true })
      const logoNode = await logo.elementHandle()
      const titleNode = await title.elementHandle()
      const logoGraphic = await logo.locator("img,svg").first().elementHandle()
      await expect(link).toHaveAttribute("href", /^https:\/\/github\.com\/?$/)
      const rows = () =>
        page.locator("[data-bookmark-grid]").evaluate((el) => {
          const grid = el.getBoundingClientRect()
          return {
            columns: getComputedStyle(el).gridTemplateColumns.split(" ").length,
            tiles: Array.from(el.querySelectorAll("[data-bm-card-id]"), (c) => {
              const r = c.getBoundingClientRect()
              return [r.x - grid.x, r.y - grid.y, r.width, r.height].map(
                Math.round
              )
            }),
          }
        })
      const before = await rows()
      expect(before.columns).toBe(width < 640 ? 2 : 4)
      const activate = (target: Locator) =>
        width < 500 ? target.tap() : target.click()
      const picker = page.getByRole("button", { name: "全部分组与书签操作" })
      if (await picker.isVisible()) await activate(picker)
      await activate(toggle(page, false))
      await expect(toggle(page, true)).toBeVisible()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(card).toHaveAttribute("data-editing", "true")
      await expect(card.getByRole("link")).toHaveCount(0)
      await expect.poll(rows).toEqual(before)
      expect(await logo.evaluate((el, old) => el === old, logoNode)).toBe(true)
      expect(
        await logo
          .locator("img,svg")
          .first()
          .evaluate((el, old) => el === old, logoGraphic)
      ).toBe(true)
      expect(await title.evaluate((el, old) => el === old, titleNode)).toBe(
        true
      )
      await expect(description).toBeVisible()
      await card.scrollIntoViewIfNeeded()
      const edit = card.getByRole("button", { name: "编辑 GitHub" })
      const remove = card.getByRole("button", { name: "删除 GitHub" })
      const drag = card.getByRole("button", { name: "调整 GitHub 的顺序" })
      const bounds = (await card.boundingBox())!,
        actionRects = []
      for (const action of [drag, edit, remove]) {
        const r = (await action.boundingBox())!
        expect(r.width).toBeGreaterThanOrEqual(24)
        expect(r.height).toBeGreaterThanOrEqual(24)
        expect(r.x).toBeGreaterThanOrEqual(bounds.x - 0.5)
        expect(r.x + r.width).toBeLessThanOrEqual(bounds.x + bounds.width + 0.5)
        expect(r.y).toBeGreaterThanOrEqual(bounds.y - 0.5)
        expect(r.y + r.height).toBeLessThanOrEqual(
          bounds.y + bounds.height + 0.5
        )
        expect(
          await action.evaluate((el) => {
            const b = el.getBoundingClientRect()
            return el.contains(
              document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
            )
          })
        ).toBe(true)
        actionRects.push(r)
      }
      const [grip, e, d] = actionRects
      const verticalActions = width < 640
      if (verticalActions) {
        expect(d.y - e.y - e.height).toBeGreaterThanOrEqual(-0.01)
        expect(Math.abs(d.x - e.x)).toBeLessThan(1)
      } else {
        expect(d.x - e.x - e.width).toBeGreaterThanOrEqual(-0.01)
        expect(Math.abs(d.y - e.y)).toBeLessThan(1)
      }
      expect(d.x + d.width).toBeGreaterThan(bounds.x + bounds.width - 16)
      expect(e.y - bounds.y).toBeLessThan(16)
      const frame = (await card.locator(".bookmark-card-actions").boundingBox())!
      for (const inset of [
        e.x - frame.x,
        e.y - frame.y,
        frame.x + frame.width - d.x - d.width,
        frame.y + frame.height - d.y - d.height,
      ]) {
        expect(inset).toBeGreaterThanOrEqual(1.5)
        expect(inset).toBeLessThanOrEqual(5)
      }
      const icon = (await logo.boundingBox())!,
        text = (await title.boundingBox())!,
        detail = (await description.boundingBox())!
      expect(icon.x + icon.width).toBeLessThanOrEqual(text.x)
      expect(detail.y).toBeGreaterThanOrEqual(text.y + text.height - 0.5)
      for (const target of [icon, text, detail, grip])
        for (const action of [e, d]) {
          const overlapX =
            Math.min(target.x + target.width, action.x + action.width) -
            Math.max(target.x, action.x)
          const overlapY =
            Math.min(target.y + target.height, action.y + action.height) -
            Math.max(target.y, action.y)
          expect(overlapX <= 1 || overlapY <= 1).toBe(true)
        }

      const art = await center(logo)
      if (width < 500) await page.touchscreen.tap(art.x, art.y)
      else await page.mouse.click(art.x, art.y)
      expect(page.context().pages()).toHaveLength(1)
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(card).toHaveAttribute("data-editing", "true")
      await activate(edit)
      await expect(editor).toBeVisible()
      await activate(editor.getByRole("button", { name: "取消", exact: true }))
      await expect(editor).toHaveCount(0)
      if (width === 390) {
        await activate(remove)
        await expect(card).toHaveCount(0)
        await expect(
          page.getByText("已删除书签「GitHub」", { exact: true })
        ).toBeVisible()
      }
      await activate(toggle(page, true))
      await expect(width < 500 ? picker : toggle(page, false)).toBeVisible()
      if (width !== 390) {
        await expect(card.getByRole("link")).toHaveAttribute(
          "href",
          /^https:\/\/github\.com\/?$/
        )
        await expect(card.getByRole("button")).toHaveCount(0)
        await expect.poll(rows).toEqual(before)
      }
      await logoNode?.dispose()
      await titleNode?.dispose()
      await logoGraphic?.dispose()
    })
  })
}

test("pointer sorting moves the card without opening its bookmark or editor", async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await start(page)
  await toggle(page, false).click()
  const grid = page.locator("[data-bookmark-grid]")
  const first = github(page),
    second = grid.locator('[data-bm-card-id="bm-vercel"]')
  const grip = first.getByRole("button", { name: "调整 GitHub 的顺序" })
  await grip.scrollIntoViewIfNeeded()
  const a = await center(grip),
    b = await center(second)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 12, a.y, { steps: 3 })
  await expect(grip).toHaveAttribute("aria-pressed", "true")
  const preview = page.locator(".bookmark-card-face[inert]")
  await expect(preview.getByText("GitHub", { exact: true })).toBeVisible()
  await expect(
    preview.getByText("代码托管与开源协作", { exact: true })
  ).toBeVisible()
  await expect(
    preview
      .locator(".bookmark-card-logo-art img, .bookmark-card-logo-art svg")
      .first()
  ).toBeVisible()
  await page.mouse.move(b.x, b.y, { steps: 12 })
  await expect(
    page
      .locator('[aria-live="assertive"]')
      .filter({ hasText: "over droppable area bm-vercel" })
  ).toHaveCount(1)
  await page.mouse.up()
  await expect(grid.locator(root).nth(1)).toHaveAttribute(
    "data-bm-card-id",
    "bm-github"
  )
  expect(context.pages()).toHaveLength(1)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

for (const reduced of [false, true]) {
  test(`card controls and logo ${reduced ? "switch immediately with reduced motion" : "transition in and out on painted frames"}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 935 })
    await start(page)
    const card = github(page)
    // Start motion sampling after the page has mounted. The page's own opening
    // sequence remains separate from the edit interaction being measured here.
    if (!reduced) await page.emulateMedia({ reducedMotion: "no-preference" })
    await expect(card.locator(".bookmark-card-logo")).toBeVisible()
    const recording = await card.evaluateHandle((el) => {
      const logo = el.querySelector<HTMLElement>(".bookmark-card-logo")!
      const parts = [
        logo,
        ...logo.querySelectorAll<HTMLElement>("span, img, svg"),
      ]
      const frames: {
        editing: boolean
        opacity: number
        x: number
        y: number
        angle: number
      }[] = []
      let raf = 0
      const sample = () => {
        const face = el.querySelector<HTMLElement>(".bookmark-card-actions")
        const r = logo.getBoundingClientRect(),
          container = el.getBoundingClientRect()
        const angle = parts.reduce((max, node) => {
          const style = getComputedStyle(node),
            m =
              style.transform === "none"
                ? new DOMMatrix()
                : new DOMMatrix(style.transform)
          const degrees =
            (Math.atan2(m.b, m.a) * 180) / Math.PI +
            (parseFloat(style.rotate) || 0)
          return Math.max(max, Math.abs(degrees))
        }, 0)
        frames.push({
          editing: el.getAttribute("data-editing") === "true",
          opacity: face ? Number(getComputedStyle(face).opacity) : 0,
          x: r.x + r.width / 2 - container.x,
          y: r.y + r.height / 2 - container.y,
          angle,
        })
        raf = requestAnimationFrame(sample)
      }
      sample()
      return { frames, stop: () => cancelAnimationFrame(raf) }
    })
    const baseline = await recording.evaluate((r) => r.frames[0])
    expect(baseline.opacity).toBe(0)
    await toggle(page, false).click()
    await expect
      .poll(() => recording.evaluate((r) => r.frames.at(-1)!.opacity))
      .toBeGreaterThan(0.99)
    // Let the logo settle even when its timing differs from the toolbar.
    await expect
      .poll(() =>
        card
          .locator(".bookmark-card-logo")
          .evaluate(
            (el) =>
              el.getAnimations().filter((a) => a.playState === "running").length
          )
      )
      .toBe(0)
    // Use the artwork's own matrix after its container settles, to distinguish
    // the continuous edit cue from a one-off shift into the editing position.
    const motion = await card.locator(".bookmark-card-logo-art").evaluate(
      (art) =>
        new Promise<{ rotation: number; translation: number }>((resolve) => {
          const start = performance.now()
          const samples: { x: number; y: number; angle: number }[] = []
          function frame() {
            const v = getComputedStyle(art).transform
            const m = v === "none" ? new DOMMatrix() : new DOMMatrix(v)
            samples.push({
              x: m.e,
              y: m.f,
              angle: (Math.atan2(m.b, m.a) * 180) / Math.PI,
            })
            if (performance.now() - start < 700)
              return void requestAnimationFrame(frame)
            const spread = (key: keyof (typeof samples)[number]) =>
              Math.max(...samples.map((s) => s[key])) -
              Math.min(...samples.map((s) => s[key]))
            resolve({
              rotation: spread("angle"),
              translation: Math.hypot(spread("x"), spread("y")),
            })
          }
          requestAnimationFrame(frame)
        })
    )
    if (reduced) {
      expect(motion.rotation).toBeLessThan(0.01)
      expect(motion.translation).toBeLessThan(0.01)
    } else {
      expect(motion.rotation).toBeGreaterThan(0.5)
      expect(motion.translation).toBeGreaterThan(0.25)
    }
    await toggle(page, true).click()
    await expect
      .poll(() => recording.evaluate((r) => r.frames.at(-1)!.opacity))
      .toBeLessThan(0.01)
    await expect
      .poll(() =>
        card
          .locator(".bookmark-card-logo")
          .evaluate(
            (el) =>
              el.getAnimations().filter((a) => a.playState === "running").length
          )
      )
      .toBe(0)
    const frames = await recording.evaluate((r) => {
      r.stop()
      return r.frames
    })
    await recording.dispose()
    const entered = frames.findIndex((f) => f.editing),
      left = frames.findIndex((f, i) => i > entered && !f.editing)
    expect(entered).toBeGreaterThanOrEqual(0)
    expect(left).toBeGreaterThan(entered)
    const entry = frames.slice(entered, left),
      exit = frames.slice(left),
      mid = (a: typeof frames) =>
        a.some((f) => f.opacity > 0.02 && f.opacity < 0.98)
    expect(mid(entry)).toBe(!reduced)
    expect(mid(exit)).toBe(!reduced)
    if (!reduced) {
      const offset = (f: typeof baseline) =>
        Math.hypot(f.x - baseline.x, f.y - baseline.y)
      const travel = Math.max(...entry.map(offset))
      expect(travel).toBeGreaterThan(2)
      expect(
        Math.max(...entry.map((f) => Math.abs(f.angle - baseline.angle)))
      ).toBeGreaterThan(0.5)
      for (const part of [entry, exit])
        expect(
          part.some((f) => offset(f) > 0.25 && offset(f) < travel - 0.25)
        ).toBe(true)
      expect(offset(exit.at(-1)!)).toBeLessThan(1)
    }
    await expect(card.getByRole("link")).toHaveAttribute(
      "href",
      /^https:\/\/github\.com\/?$/
    )
  })
}

test("bookmark logos move independently and keep their rhythm after reordering", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await start(page)
  const art = page.locator("[data-bm-card-id] .bookmark-card-logo-art")
  const running = () =>
    art.evaluateAll(
      (nodes) =>
        nodes.filter((node) =>
          node
            .getAnimations()
            .some((a) => a.effect?.getTiming().iterations === Infinity)
        ).length
    )
  await expect.poll(running).toBe(0)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await toggle(page, false).click()
  await expect.poll(running).toBe(12)

  const periods = await art.evaluateAll((nodes) =>
    nodes.map((node) =>
      Number(node.getAnimations()[0].effect!.getTiming().duration)
    )
  )
  expect(new Set(periods).size).toBeGreaterThanOrEqual(8)

  // Compare visible rotations and x/y positions on the same browser frames.
  // Two alternating or synchronized groups would produce at most two poses.
  const poses = await art.evaluateAll(
    (nodes) =>
      new Promise<number>((resolve) => {
        let least = Infinity
        let count = 0
        const sample = () => {
          const unique = new Set(
            nodes.map((node) => {
              const m = new DOMMatrix(getComputedStyle(node).transform)
              return [m.e, m.f, (Math.atan2(m.b, m.a) * 180) / Math.PI]
                .map((n) => Math.round(n * 4))
                .join("/")
            })
          )
          least = Math.min(least, unique.size)
          if (++count === 6) resolve(least)
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
  )
  expect(poses).toBeGreaterThanOrEqual(5)

  const card = github(page)
  const original = await card
    .locator(".bookmark-card-logo-art")
    .evaluateHandle((node) => ({ node, loop: node.getAnimations()[0] }))
  const handle = card.getByRole("button", { name: "调整 GitHub 的顺序" })
  await handle.focus()
  await page.keyboard.press("Space")
  const preview = page.locator(".bookmark-card-drag-preview")
  await expect(preview).toBeVisible()
  const borders = await preview.evaluate((el) => {
    const style = getComputedStyle(el, "::after")
    return [style.borderTop, style.borderRight, style.borderBottom, style.borderLeft]
  })
  expect(new Set(borders).size).toBe(1)
  expect(borders[0]).toMatch(/^2px solid /)
  await page.keyboard.press("ArrowRight")
  await expect(
    page.locator('[aria-live="assertive"]').filter({
      hasText: "over droppable area bm-vercel",
    })
  ).toHaveCount(1)
  await page.keyboard.press("Space")
  await expect(
    page.locator("[data-bookmark-grid] [data-bm-card-id]").nth(1)
  ).toHaveAttribute("data-bm-card-id", "bm-github")
  expect(
    await original.evaluate(
      ({ node, loop }) =>
        node.isConnected &&
        node.getAnimations()[0] === loop &&
        loop.playState === "running"
    )
  ).toBe(true)
  await original.dispose()

  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(running).toBe(0)
  await expect(art.first()).toHaveCSS("transform", "none")
  await toggle(page, true).click()
})
