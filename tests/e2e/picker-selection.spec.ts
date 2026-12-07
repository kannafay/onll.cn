import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

type Rect = { x: number; y: number; width: number; height: number }
const ring = (page: Page) => page.locator("[data-background-selection-ring]")
const tile = (page: Page, id: string) =>
  page.locator(`[data-background-option="${id}"]`)

// Allow software WebKit to start alongside Chromium on a busy worker.
test.describe.configure({ timeout: 75_000 })

async function settle(page: Page, outline: Locator, target: Locator) {
  await expect(target).toHaveAttribute("aria-pressed", "true")
  // Layout projection needs real animation frames. Verify it remains docked
  // across two samples, so a spring just crossing its endpoint cannot pass.
  let wasDocked = false
  for (let elapsed = 0; elapsed < 1024; elapsed += 64) {
    await page.clock.runFor(64)
    const docked = distance(await rect(outline), await rect(target)) < 0.5
    if (wasDocked && docked) return
    wasDocked = docked
  }
  throw new Error("Selection did not settle at its target within one second")
}

async function open(
  page: Page,
  reduced = false,
  colorPreset = DEFAULT_THEME.colorPresetId
) {
  await page.setViewportSize({ width: 1280, height: 1000 })
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  })
  await page.clock.install()
  await page.addInitScript(
    ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        colorPresetId: colorPreset,
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await expect(ring(page)).toBeVisible()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 10_000))
  await page.clock.runFor(720)
}

async function rect(target: Locator): Promise<Rect> {
  const r = await target.boundingBox()
  expect(r, "the selected outline must have a rendered box").not.toBeNull()
  return r!
}

function distance(a: Rect, b: Rect) {
  return Math.max(
    ...(["x", "y", "width", "height"] as const).map((k) =>
      Math.abs(a[k] - b[k])
    )
  )
}

async function press(target: Locator) {
  const r = await rect(target)
  await target.page().mouse.click(r.x + r.width / 2, r.y + r.height / 2)
}

// Motion's layout projection is driven by RAF. Step the browser frame clock,
// and inspect its actual transformed DOM rectangle rather than a spring model.
async function intermediate(
  outline: Locator,
  from: Rect,
  to: Rect,
  axes: (keyof Rect)[]
) {
  for (let i = 0; i < 24; i++) {
    await outline.page().clock.runFor(16)
    const r = await rect(outline)
    if (
      axes.every((k) => {
        const t = (r[k] - from[k]) / (to[k] - from[k])
        return t > 0.24 && t < 0.78
      })
    )
      return r
  }
  throw new Error(
    `No intermediate ${axes.join("/")} frame from ${JSON.stringify(from)} to ${JSON.stringify(to)}`
  )
}

async function expectDock(outline: Locator, target: Locator) {
  expect(distance(await rect(outline), await rect(target))).toBeLessThan(1)
}

async function expectRoundedDock(target: Locator) {
  const geometry = await target.evaluate((button) => {
    const surface = button.closest("[data-theme-control-spotlight]")!
    const outline = document.querySelector("[data-background-selection-ring]")!
    function shape(el: Element) {
      const r = el.getBoundingClientRect(),
        css = getComputedStyle(el)
      // Motion may serialize corrected corner radii as elliptical percentages.
      const radius = (value: string) => {
        const [rx, ry = rx] = value.split(/\s+/)
        return [
          parseFloat(rx) * (rx.endsWith("%") ? r.width / 100 : 1),
          parseFloat(ry) * (ry.endsWith("%") ? r.height / 100 : 1),
        ]
      }
      return [
        r.left,
        r.top,
        r.right,
        r.bottom,
        ...[
          css.borderTopLeftRadius,
          css.borderTopRightRadius,
          css.borderBottomRightRadius,
          css.borderBottomLeftRadius,
        ].flatMap(radius),
      ]
    }
    const artwork = button.querySelector(".background-style-art")
    return {
      surface: shape(surface),
      button: shape(button),
      ring: shape(outline),
      artwork: artwork ? shape(artwork).slice(0, 4) : [],
    }
  })
  expect(Math.min(...geometry.surface.slice(4))).toBeGreaterThan(3)
  for (let i = 0; i < geometry.surface.length; i++)
    expect(
      Math.max(
        Math.abs(geometry.surface[i] - geometry.ring[i]),
        Math.abs(geometry.surface[i] - geometry.button[i]),
        Math.abs(
          geometry.surface[i] - (geometry.artwork[i] ?? geometry.surface[i])
        )
      ),
      JSON.stringify(geometry)
    ).toBeLessThan(0.75)
}

// Probe every edge of the moving frame. Enabling hit testing for this one
// read reveals clipping/occlusion by thumbnails, the carousel, or the next
// row without changing the actual stacking, geometry, or painted border.
async function expectUnclipped(outline: Locator) {
  const result = await outline.evaluate((el: HTMLElement) => {
    const css = getComputedStyle(el),
      box = el.getBoundingClientRect()
    const { x, y, width: w, height: h } = box
    const stroke = parseFloat(css.borderTopWidth)
    const opacity = Number(css.opacity)
    const events = el.style.pointerEvents
    el.style.pointerEvents = "auto"
    try {
      const edges = [
        [x + 1, y + h / 2],
        [x + w - 1, y + h / 2],
        [x + w / 2, y + 1],
        [x + w / 2, y + h - 1],
      ]
      return {
        stroke,
        opacity,
        edges: edges.map(([px, py]) =>
          el.contains(document.elementFromPoint(px, py))
        ),
      }
    } finally {
      el.style.pointerEvents = events
    }
  })
  expect(result.stroke).toBeGreaterThan(0)
  expect(result.opacity).toBeGreaterThan(0.9)
  expect(result.edges).toEqual([true, true, true, true])
}

// A pointer-transparent image could still paint over a hit-testable edge.
// Compare the four edge midpoints in screenshots of this same paused frame,
// toggling only the shared outline, including its actual stroke and shadow.
async function expectPaintedEdges(outline: Locator, frame: Rect) {
  const page = outline.page()
  const x = Math.floor(frame.x) - 2,
    y = Math.floor(frame.y) - 2
  const clip = {
    x,
    y,
    width: Math.ceil(frame.width) + 5,
    height: Math.ceil(frame.height) + 5,
  }
  const shown = await page.screenshot({ clip, scale: "css" })
  const hidden = await page.screenshot({
    clip,
    scale: "css",
    style: "[data-background-selection-ring] { visibility: hidden !important }",
  })
  const changed = await page.evaluate(
    async ({ images, w, h }) => {
      const bitmap = async (encoded: string) => {
        const image = new Image()
        image.src = "data:image/png;base64," + encoded
        await image.decode()
        const canvas = document.createElement("canvas")
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const ctx = canvas.getContext("2d")!
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, canvas.width, canvas.height)
      }
      const [a, b] = await Promise.all(images.map(bitmap))
      return [
        [2, h / 2],
        [2 + w, h / 2],
        [w / 2, 2],
        [w / 2, 2 + h],
      ].map(([x, y]) => {
        let delta = 0
        for (let iy = Math.round(y) - 2; iy <= Math.round(y) + 2; iy++) {
          for (let ix = Math.round(x) - 2; ix <= Math.round(x) + 2; ix++) {
            for (let channel = 0; channel < 3; channel++) {
              const index = 4 * (a.width * iy + ix) + channel
              delta = Math.max(delta, Math.abs(a.data[index] - b.data[index]))
            }
          }
        }
        return delta
      })
    },
    {
      images: [shown.toString("base64"), hidden.toString("base64")],
      w: frame.width,
      h: frame.height,
    }
  )
  expect(
    Math.min(...changed),
    `Visible difference on left/right/top/bottom: ${changed}`
  ).toBeGreaterThan(5)
}

test("同页斜向移动的选框途中可反向，四边完整且不跳回起点", async ({ page }) => {
  await open(page)
  const outline = ring(page),
    first = tile(page, "color-bends"),
    last = tile(page, "gradient-ascii")
  const start = await rect(first),
    end = await rect(last)
  await expectDock(outline, first)
  await press(last)
  await expect(last).toHaveAttribute("aria-pressed", "true")
  const mid = await intermediate(outline, start, end, ["x", "y"])
  await expectUnclipped(outline)
  // The release itself can span a frame. Capture the actual position at that
  // event and compare the next rendered frame, after layout projection runs.
  const handoff = await first.evaluateHandle((button) => {
    const frames: Rect[] = []
    const capture = () => {
      const r = document
        .querySelector("[data-background-selection-ring]")!
        .getBoundingClientRect()
      frames.push({ x: r.x, y: r.y, width: r.width, height: r.height })
    }
    button.addEventListener("click", capture, { capture: true, once: true })
    return frames
  })
  await press(first)
  await expect(first).toHaveAttribute("aria-pressed", "true")
  const [before] = await handoff.jsonValue()
  await handoff.dispose()
  await page.clock.runFor(16)
  const after = await rect(outline)
  // Preserve ordinary frame travel from the spring's existing velocity.
  // A jump to either endpoint and a fresh spring would exceed this bound.
  expect(
    distance(before, after),
    JSON.stringify({ before, after })
  ).toBeLessThan(Math.min(distance(before, start), distance(before, end)) * 0.5)
  await intermediate(outline, mid, start, ["x", "y"])
  await settle(page, outline, first)
  await expectDock(outline, first)
  await expectUnclipped(outline)
})

test("方形预览与自定义长行之间双向改变宽高，跨轮播下沿也能画完整", async ({
  page,
}) => {
  await open(page, false, "champagne-pearl")
  const outline = ring(page),
    custom = tile(page, "custom-image"),
    card = tile(page, "gradient-ascii")
  await press(card)
  await settle(page, outline, card)
  await expectRoundedDock(card)
  const gallery = await rect(page.getByRole("toolbar", { name: "背景风格" }))
  for (const [from, to] of [
    [card, custom],
    [custom, card],
  ]) {
    const start = await rect(from),
      end = await rect(to)
    await press(to)
    const mid = await intermediate(outline, start, end, [
      "x",
      "y",
      "width",
      "height",
    ])
    expect(mid.y).toBeLessThan(gallery.y + gallery.height - 2)
    expect(mid.y + mid.height).toBeGreaterThan(gallery.y + gallery.height + 2)
    await expectUnclipped(outline)
    await expectPaintedEdges(outline, mid)
    await settle(page, outline, to)
    await expectDock(outline, to)
    await expectRoundedDock(to)
    await expectUnclipped(outline)
  }
})

test("翻页不替换选择或留下选框，自定义选框在翻页时保持不动", async ({
  page,
}) => {
  await open(page, true)
  const outline = ring(page),
    first = tile(page, "color-bends"),
    next = tile(page, "particles")
  const navigate = async (n: number) => {
    await press(page.getByRole("button", { name: `第 ${n} 页`, exact: true }))
    await page.clock.runFor(16)
  }
  await navigate(2)
  await expect(first).toHaveAttribute("aria-pressed", "true")
  await expect(outline).toBeHidden()
  await press(next)
  await page.clock.runFor(16)
  await expectDock(outline, next)
  await navigate(1)
  await expect(next).toHaveAttribute("aria-pressed", "true")
  await expect(outline).toBeHidden()
  await navigate(2)
  await expectDock(outline, next)
  const custom = tile(page, "custom-image")
  await press(custom)
  await page.clock.runFor(16)
  await expectDock(outline, custom)
  await navigate(3)
  await expectDock(outline, custom)
  await expect(custom).toHaveAttribute("aria-pressed", "true")
  await expectUnclipped(outline)
})

test("色彩与背景各自移动自己的选框", async ({ page }) => {
  await open(page)
  const background = ring(page),
    first = tile(page, "color-bends"),
    last = tile(page, "gradient-ascii")
  const color = page.locator("[data-color-selection-ring]")
  const ocean = page.getByRole("button", { name: "蔚蓝丝绸", exact: true })
  const start = await rect(color),
    end = await rect(ocean)
  await press(ocean)
  await intermediate(color, start, end, ["x"])
  await expectDock(background, first)
  await settle(page, color, ocean)
  await expectDock(color, ocean)
  await press(last)
  await intermediate(background, await rect(first), await rect(last), [
    "x",
    "y",
  ])
  await expectDock(color, ocean)
})

test("轮播尚未滑完就翻回时，选框不会提前停在空的目标位置", async ({ page }) => {
  await open(page)
  await page.clock.resume()
  const track = page.locator(".background-style-track")
  const selected = tile(page, "color-bends"),
    outline = ring(page)
  const home = await rect(selected)
  for (const n of [2, 1]) {
    // Pause the actual compositor transition at a rendered intermediate
    // position. The second click interrupts the first page's slide.
    const cut = await track.evaluateHandle((el) => {
      const state = { paused: false }
      el.addEventListener(
        "transitionrun",
        () => {
          const slide = el
            .getAnimations()
            .find(
              (a) =>
                a instanceof CSSTransition &&
                a.transitionProperty === "transform"
            )
          if (!slide?.effect) return
          slide.pause()
          slide.currentTime = Number(slide.effect.getTiming().duration) * 0.45
          state.paused = true
        },
        { once: true }
      )
      return state
    })
    await page.getByRole("button", { name: `第 ${n} 页`, exact: true }).click()
    await expect
      .poll(() => cut.evaluate((s) => s.paused), {
        message: `page ${n} slide reached its midpoint`,
      })
      .toBe(true)
    await cut.dispose()
    const moving = await rect(selected)
    expect(Math.abs(moving.x - home.x)).toBeGreaterThan(4)
    await expect(selected).toHaveAttribute("aria-pressed", "true")
    if (await outline.isVisible()) await expectDock(outline, selected)
  }
  await track.evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
  await expect(outline).toBeVisible()
  await expectDock(outline, selected)
})
