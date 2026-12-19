import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  BACKGROUND_STYLES,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"

const styles = BACKGROUND_STYLES.filter((style) => style.id !== "custom-image")
const pageSize = 4
const pageCount = Math.ceil(styles.length / pageSize)

async function openPicker(page: Page, mode: "light" | "dark") {
  await page.addInitScript(
    ({ key, theme }) => {
      localStorage.setItem(key, JSON.stringify(theme))
    },
    {
      key: STORAGE_KEYS.theme,
      theme: {
        ...DEFAULT_THEME,
        mode,
        modePreference: mode,
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const picker = page.getByRole("toolbar", { name: "背景风格" })
  await picker
    .locator("img")
    .evaluateAll((images) =>
      Promise.all(images.map((image) => (image as HTMLImageElement).decode()))
    )
  return picker
}

// Comparing white and black ink finds actual glyph pixels even when the
// artwork underneath is white. Sample their background with the text hidden.
async function captionContrast(gallery: Locator) {
  const before = (await gallery.screenshot({ scale: "css" })).toString("base64")
  const black = (
    await gallery.screenshot({
      scale: "css",
      style: ".background-style-name { color: black !important }",
    })
  ).toString("base64")
  const behind = (
    await gallery.screenshot({
      scale: "css",
      style: ".background-style-name { visibility:hidden !important }",
    })
  ).toString("base64")
  return gallery.evaluate(
    async (_, sources) => {
      const pixels = async (source: string) => {
        const image = new Image()
        image.src = "data:image/png;base64," + source
        await image.decode()
        const c = document.createElement("canvas")
        c.width = image.naturalWidth
        c.height = image.naturalHeight
        const ctx = c.getContext("2d")!
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, c.width, c.height).data
      }
      const [text, ink, base] = await Promise.all(sources.map(pixels))
      const linear = (value: number) => {
        const srgb = value / 255
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
      }
      let minimum = Infinity,
        count = 0
      for (let i = 0; i < base.length; i += 4) {
        const coverage =
          (text[i] -
            ink[i] +
            text[i + 1] -
            ink[i + 1] +
            text[i + 2] -
            ink[i + 2]) /
          (3 * 255)
        if (coverage < 0.65) continue
        const l =
          0.2126 * linear(base[i]) +
          0.7152 * linear(base[i + 1]) +
          0.0722 * linear(base[i + 2])
        minimum = Math.min(minimum, 1.05 / (l + 0.05))
        count++
      }
      return { minimum, count }
    },
    [before, black, behind]
  )
}

for (const mode of ["dark", "light"] as const) {
  test(`${mode} gallery photos fill the caption area and white titles contrast with the underlying image`, async ({
    page,
  }) => {
    test.slow() // Twelve screenshots are needed for the four contrast measurements.
    await page.setViewportSize({ width: 1280, height: 900 })
    const gallery = await openPicker(page, mode)
    let lowest = Infinity
    for (let n = 1; n <= pageCount; n++) {
      await page
        .getByRole("button", { name: `第 ${n} 页`, exact: true })
        .click()
      const tiles = gallery.getByRole("button")
      await expect(tiles).toHaveCount(
        Math.min(pageSize, styles.length - (n - 1) * pageSize)
      )
      const rows = await tiles.evaluateAll((buttons) =>
        buttons.map((tile) => {
          const name = tile.querySelector<HTMLElement>(
            ".background-style-name"
          )!
          const photo = tile.querySelector("img")!
          const image = photo.getBoundingClientRect(),
            label = name.getBoundingClientRect()
          const mask = getComputedStyle(tile, "::before")
          return {
            covered:
              image.top <= label.top + 0.5 &&
              image.bottom >= label.bottom - 0.5 &&
              image.left <= label.left + 0.5 &&
              image.right >= label.right - 0.5,
            white: getComputedStyle(name).color,
            gradient: mask.backgroundImage,
            events: mask.pointerEvents,
            src: photo.currentSrc,
          }
        })
      )
      for (const row of rows) {
        expect(row.covered).toBe(true)
        expect(row.white).toBe("rgb(255, 255, 255)")
        expect(row.gradient).toContain("linear-gradient")
        expect(row.events).toBe("none")
        expect(row.src).toContain(`/background-previews/${mode}/`)
      }
      const contrast = await captionContrast(gallery)
      expect(contrast.count).toBeGreaterThan(50)
      expect(contrast.minimum).toBeGreaterThanOrEqual(4.5)
      lowest = Math.min(lowest, contrast.minimum)
    }
    await page.getByRole("button", { name: "第 1 页", exact: true }).click()
    const selected = gallery.getByRole("button", { name: "Color Bends" })
    await expect(selected).toHaveAttribute("aria-pressed", "true")
    const ring = page.locator("[data-background-selection-ring]")
    const border = () =>
      ring.evaluate((el) => {
        const css = getComputedStyle(el)
        return [css.borderColor, css.borderWidth, css.boxShadow]
      })
    const resting = await border()
    await expect(ring).toBeVisible()
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const box = (await selected.boundingBox())!
    await selected.hover({ position: { x: 22, y: box.height - 10 } })
    await expect(
      page.getByRole("tooltip", { name: "丝绸折射光带" })
    ).toBeVisible()
    expect(await border()).toEqual(resting)
    const hovered = await captionContrast(gallery)
    expect(hovered.count).toBeGreaterThan(50)
    expect(hovered.minimum).toBeGreaterThanOrEqual(4.5)
    test.info().annotations.push({
      type: "caption contrast",
      description: `all pages ≥ ${lowest.toFixed(2)}:1, first hovered page ≥ ${hovered.minimum.toFixed(2)}:1`,
    })
  })
}

for (const width of [320, 390]) {
  test.describe(`touch ${width}px`, () => {
    test.use({
      viewport: { width, height: 740 },
      hasTouch: true,
      isMobile: true,
    })
    test("caption overlays preserve two columns, card height, and tap selection", async ({
      page,
    }) => {
      const gallery = await openPicker(page, "light")
      const cards = gallery.getByRole("button")
      const positions = await cards.evaluateAll((tiles) =>
        tiles.map((tile) => {
          const r = tile.getBoundingClientRect()
          return { x: r.x, y: r.y, h: r.height }
        })
      )
      expect(positions).toHaveLength(4)
      expect(new Set(positions.map((r) => r.x)).size).toBe(2)
      expect(new Set(positions.map((r) => r.y)).size).toBe(2)
      expect(positions.every((r) => Math.abs(r.h - 72) <= 1)).toBe(true)
      const custom = (await page
        .getByRole("button", { name: "自定义图片" })
        .boundingBox())!
      const box = (await gallery.boundingBox())!
      expect(Math.abs(custom.x - box.x)).toBeLessThan(1)
      expect(Math.abs(custom.width - box.width)).toBeLessThan(1)
      expect(custom.y).toBeGreaterThanOrEqual(box.y + box.height)
      const target = cards.last()
      const bounds = (await target.boundingBox())!
      await target.tap({ position: { x: 15, y: bounds.height - 9 } })
      await expect(target).toHaveAttribute("aria-pressed", "true")
    })
  })
}
