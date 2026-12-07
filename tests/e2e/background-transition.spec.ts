import { expect, test, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"
import { CUSTOM_BG_STORAGE_KEY } from "../../src/lib/customBackground"

const layer = "[data-background-layer]"
const stage = (page: Page, id: string) =>
  page.locator(`[data-background-layer="${id}"]`)
const tile = (page: Page, id: string) =>
  page.locator(`[data-background-option="${id}"]`)

interface PaintRecord {
  layers: { id: string; opacity: number; scale: number }[]
  grid?: { drawn: boolean; size: string; preview: boolean }
}

declare global {
  interface Window {
    bgFrames: PaintRecord[]
    bgObserve: boolean
    allowWallpaperDecode?: () => void
  }
}

test.use({ viewport: { width: 960, height: 700 } })
test.describe.configure({ timeout: 75_000 })

async function open(page: Page, initial: string, blockDecode = false) {
  await page.addInitScript(
    ({ initial, key, imageKey, theme, blockDecode }) => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="700"><defs><pattern id="p" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#123"/><rect width="6" height="12" fill="#def"/></pattern></defs><rect width="960" height="700" fill="url(#p)"/></svg>'
      const source = "data:image/svg+xml;base64," + btoa(svg)
      localStorage.setItem(imageKey, source)
      localStorage.setItem(
        key,
        JSON.stringify({
          ...theme,
          backgroundType: initial,
          auroraPaused: true,
          pointerStrength: 0,
          customBackground: {
            ...theme.customBackground,
            overlay: 0,
            blur: 0,
            naturalWidth: 960,
            naturalHeight: 700,
          },
        })
      )
      if (blockDecode) {
        const decode = HTMLImageElement.prototype.decode
        const gate = new Promise<void>((resolve) => {
          window.allowWallpaperDecode = resolve
        })
        HTMLImageElement.prototype.decode = function () {
          const native = decode.call(this)
          if (this.src !== source) return native
          document.documentElement.dataset.wallpaperDecoding = "true"
          return Promise.all([gate, native]).then(() => undefined)
        }
      }

      // Observe native painting, not the component's own "ready" signal. A
      // canvas can have its final dimensions and still hold a blank buffer.
      const drawn = new WeakSet<HTMLCanvasElement>()
      const stroke = CanvasRenderingContext2D.prototype.stroke
      CanvasRenderingContext2D.prototype.stroke = new Proxy(stroke, {
        apply(fn, ctx, args) {
          const result = Reflect.apply(fn, ctx, args)
          drawn.add(ctx.canvas)
          return result
        },
      })
      window.bgFrames = []
      const frame = () => {
        if (window.bgObserve) {
          const nodes = Array.from(
            document.querySelectorAll<HTMLElement>("[data-background-layer]")
          )
          const layers = nodes.map((el) => {
            const style = getComputedStyle(el)
            return {
              id: el.dataset.backgroundLayer!,
              opacity: Number(style.opacity),
              scale:
                style.transform === "none"
                  ? 1
                  : new DOMMatrix(style.transform).a,
            }
          })
          const grid = nodes.find(
            (el) => el.dataset.backgroundLayer === "shape-grid"
          )
          const canvas = grid?.querySelector("canvas")
          window.bgFrames.push({
            layers,
            grid: grid && {
              drawn: !!canvas && drawn.has(canvas),
              size: canvas ? `${canvas.width}x${canvas.height}` : "",
              preview: !!grid.querySelector("img"),
            },
          })
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    },
    {
      initial,
      key: STORAGE_KEYS.theme,
      imageKey: CUSTOM_BG_STORAGE_KEY,
      theme: DEFAULT_THEME,
      blockDecode,
    }
  )
  // Finish the homepage entrance before testing the independent picker motion.
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(stage(page, initial)).toHaveCSS("opacity", "1")
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  await expect(page.getByRole("toolbar", { name: "背景风格" })).toBeVisible()
}

async function record(page: Page) {
  await page.evaluate(() => {
    window.bgFrames = []
    window.bgObserve = true
  })
}

async function recorded(page: Page) {
  return page.evaluate(() => {
    window.bgObserve = false
    return window.bgFrames
  })
}

async function alone(page: Page, id: string) {
  await expect(stage(page, id)).toHaveCSS("opacity", "1")
  await expect(page.locator(layer)).toHaveCount(1)
  await expect(stage(page, id)).toHaveCount(1)
}

function visibleGrids(frames: PaintRecord[]) {
  return frames.filter((f) =>
    f.layers.some((l) => l.id === "shape-grid" && l.opacity > 0.01)
  )
}

test("新背景懒加载期间保留原壁纸的像素，真实首帧按最终尺寸淡入", async ({
  page,
}) => {
  let loading = false
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  // Match the dev module and its production chunk. Picker thumbnail requests
  // still complete normally, so showing one instead of the canvas is observable.
  await page.route(
    /\/GeometryBackground(?:-[^/?]+\.js|\.tsx)(?:\?.*)?$/,
    async (route) => {
      loading = true
      await gate
      await route.continue()
    }
  )
  try {
    await open(page, "custom-image")
    await page.getByRole("button", { name: "第 2 页", exact: true }).click()
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await record(page)
    const clip = { x: 3, y: 15, width: 48, height: 12 }
    const before = await page.screenshot({ clip })
    await tile(page, "shape-grid").click()
    await expect.poll(() => loading).toBe(true)
    await expect(tile(page, "shape-grid")).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    // Sample several display refreshes while the network is still blocked.
    await page.waitForFunction(
      () => window.bgFrames.filter((f) => f.grid).length >= 12
    )
    await expect(stage(page, "custom-image")).toHaveCSS("opacity", "1")
    const delayed = await page.screenshot({ clip })
    const { range, delta } = await page.evaluate(
      async (sources) => {
        const values = await Promise.all(
          sources.map(async (src) => {
            const image = new Image()
            image.src = "data:image/png;base64," + src
            await image.decode()
            const canvas = document.createElement("canvas")
            canvas.width = image.width
            canvas.height = image.height
            const ctx = canvas.getContext("2d")!
            ctx.drawImage(image, 0, 0)
            return ctx
              .getImageData(0, 0, image.width, image.height)
              .data.filter((_, i) => i % 4 === 0)
          })
        )
        return {
          range: Math.max(...values[0]) - Math.min(...values[0]),
          delta:
            values[0].reduce(
              (sum, v, i) => sum + Math.abs(v - values[1][i]),
              0
            ) / values[0].length,
        }
      },
      [before, delayed].map((buffer) => buffer.toString("base64"))
    )
    expect(
      range,
      "the reference crop contains the wallpaper's sharp stripes"
    ).toBeGreaterThan(80)
    expect(
      delta,
      "the existing wallpaper stays undimmed and at the same scale"
    ).toBeLessThan(2)
    release()
    await alone(page, "shape-grid")
    const frames = await recorded(page)
    const visible = visibleGrids(frames)
    expect(
      visible.some((f) =>
        f.layers.some((l) => l.id === "shape-grid" && l.opacity < 0.98)
      )
    ).toBe(true)
    expect(visible.every((f) => f.grid?.drawn && !f.grid.preview)).toBe(true)
    expect(new Set(visible.map((f) => f.grid?.size)).size).toBe(1)
    expect(
      frames
        .flatMap((f) => f.layers)
        .every((l) => Math.abs(l.scale - 1) < 0.0001)
    ).toBe(true)
  } finally {
    release()
  }
})

test("过渡中反向沿用原画布，快速改选后只保留最后一项", async ({ page }) => {
  await open(page, "shape-grid")
  await page.getByRole("button", { name: "第 2 页", exact: true }).click()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const original = await stage(page, "shape-grid")
    .locator("canvas")
    .elementHandle()
  await record(page)
  // Dispatch the next real control's click from a display frame while the
  // other layer is on screen. A second locator.click() can wait until it docks.
  const pickDuringBlend = (partlyVisible: string, next: string) =>
    page.evaluate(
      ([from, to]) =>
        new Promise<void>((resolve) => {
          const sample = () => {
            const el = document.querySelector(
              `[data-background-layer="${from}"]`
            )
            const opacity = el && Number(getComputedStyle(el).opacity)
            if (opacity && opacity > 0.08 && opacity < 0.92) {
              document
                .querySelector<HTMLButtonElement>(
                  `[data-background-option="${to}"]`
                )!
                .click()
              resolve()
            } else requestAnimationFrame(sample)
          }
          sample()
        }),
      [partlyVisible, next] as const
    )
  const reversing = pickDuringBlend("custom-image", "shape-grid")
  await tile(page, "custom-image").click()
  await reversing
  await alone(page, "shape-grid")
  expect(
    await stage(page, "shape-grid")
      .locator("canvas")
      .evaluate((el, prior) => el === prior, original)
  ).toBe(true)
  await original?.dispose()
  const changing = pickDuringBlend("custom-image", "particles")
  await tile(page, "custom-image").click()
  await changing
  await alone(page, "particles")
  await expect(tile(page, "particles")).toHaveAttribute("aria-pressed", "true")
  const frames = await recorded(page)
  expect(frames.length).toBeGreaterThan(2)
  expect(
    frames.every(
      (f) => f.layers.length <= 2 && f.layers.some((l) => l.opacity >= 0.4)
    )
  ).toBe(true)
})

test("减少动态时仍等待壁纸解码，准备好后一次切换", async ({ page }) => {
  await open(page, "dot-grid", true)
  await record(page)
  await tile(page, "custom-image").click()
  await expect(page.locator("html")).toHaveAttribute(
    "data-wallpaper-decoding",
    "true"
  )
  await page.waitForFunction(
    () =>
      window.bgFrames.filter((f) =>
        f.layers.some((l) => l.id === "custom-image")
      ).length >= 4
  )
  await expect(stage(page, "dot-grid")).toHaveCSS("opacity", "1")
  await expect(stage(page, "custom-image")).toHaveCSS("opacity", "0")
  await page.evaluate(() => window.allowWallpaperDecode!())
  await alone(page, "custom-image")
  await expect(stage(page, "custom-image").locator("img")).toHaveJSProperty(
    "naturalWidth",
    960
  )
  const frames = await recorded(page)
  expect(frames.every((f) => f.layers.some((l) => l.opacity === 1))).toBe(true)
  expect(
    frames
      .flatMap((f) => f.layers)
      .every((l) => l.opacity === 0 || l.opacity === 1)
  ).toBe(true)
})
