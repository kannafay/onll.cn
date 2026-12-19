// Run against the local app to refresh the inert preview images used in the picker.
// node scripts/capture-background-previews.mjs [background-id ...]
import { chromium } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const origin = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:5173"
const output = new URL("../public/background-previews/", import.meta.url)
// Help fine, low-contrast lines survive downsampling to small picker tiles.
const previewGain = {
  "side-rays": 2.15,
  "grid-scan": 1.75,
  "shape-grid": 1.55,
  particles: 1.4,
  "gradient-waves": 1.35,
}
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || "chrome",
})
const images = []
try {
  const index = await browser.newPage()
  await index.goto(origin, { waitUntil: "domcontentloaded" })
  await index.getByRole("button", { name: "背景主题与备份设置" }).click()
  const toolbar = index.getByRole("toolbar", { name: "背景风格" })
  await toolbar.waitFor()
  const allIds = []
  const pages = index
    .getByRole("navigation", { name: "背景分页" })
    .getByRole("button", { name: /^第 \d+ 页$/ })
  for (const pageButton of await pages.all()) {
    await pageButton.click()
    const ids = await toolbar
      .getByRole("button")
      .evaluateAll((items) =>
        items.map((item) => item.dataset.backgroundOption)
      )
    allIds.push(...ids)
  }
  await index.close()
  const ids = process.argv.length > 2 ? process.argv.slice(2) : allIds
  if (ids.some((id) => !allIds.includes(id)))
    throw new Error("Unknown background id")

  for (const mode of ["dark", "light"]) {
    const context = await browser.newContext({
      viewport: { width: 448, height: 224 },
      deviceScaleFactor: 1,
      colorScheme: mode,
      reducedMotion: "reduce",
    })
    await context.route("**/*", (route) =>
      route.request().url().startsWith(origin) ||
      route.request().url().startsWith("data:")
        ? route.continue()
        : route.abort()
    )
    for (const id of ids) {
      const page = await context.newPage()
      // The two grids reveal their pattern most clearly under the pointer.
      const interactive = id === "dot-grid" || id === "shape-grid"
      if (interactive)
        await page.emulateMedia({ reducedMotion: "no-preference" })
      await page.addInitScript(
        ({ id, mode, interactive }) => {
          localStorage.setItem(
            "onll:theme:v1",
            JSON.stringify({
              mode,
              modePreference: mode,
              backgroundType: id,
              colorPresetId: "prism-bloom",
              auroraIntensity: "vivid",
              pointerStrength: 100,
              auroraPaused: !interactive,
              pausedTime: { [id]: 6 },
            })
          )
        },
        { id, mode, interactive }
      )
      await page.goto(origin, { waitUntil: "domcontentloaded" })
      // Real pointer coordinates and screenshots need the animated stage at rest.
      if (interactive) await page.locator('[data-intro-phase="done"]').waitFor()
      const stage = page.locator("[data-intro-stage]").first()
      await stage.locator("canvas").first().waitFor({ state: "visible" })
      // Isolate the wallpaper from the homepage's foreground and legibility scrims.
      await page.addStyleTag({
        content: `
        #startpage-toolbar, #startpage-toolbar *, #root > * > :not([aria-hidden="true"]), #root > * > :not([aria-hidden="true"]) *, [data-intro-stage] ~ *, [data-intro="bg-glow"] { visibility: hidden !important }
      `,
      })
      if (interactive) {
        await page.mouse.move(40, 160)
        await page.mouse.move(180, 109, { steps: 6 })
        await page.mouse.click(180, 109)
        await page.mouse.move(238, 96, { steps: 8 })
      }
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))
          )
      )
      const png = await stage.screenshot()
      const webp = await page.evaluate(
        async ({ png64, gain, mode }) => {
          const image = new Image()
          image.src = "data:image/png;base64," + png64
          await image.decode()
          const canvas = document.createElement("canvas")
          canvas.width = 224
          canvas.height = 112
          const g = canvas.getContext("2d")
          g.imageSmoothingQuality = "high"
          if (gain !== 1) {
            g.filter =
              mode === "light"
                ? `invert(1) brightness(${gain}) invert(1)`
                : `brightness(${gain})`
          }
          g.drawImage(image, 0, 0, 224, 112)
          return canvas.toDataURL("image/webp", 0.91).split(",")[1]
        },
        { png64: png.toString("base64"), gain: previewGain[id] || 1, mode }
      )
      images.push([
        new URL(`${mode}/${id}.webp`, output),
        Buffer.from(webp, "base64"),
      ])
      await page.close()
    }
    await context.close()
  }
} finally {
  await browser.close()
}
for (const [file, data] of images) {
  await mkdir(fileURLToPath(new URL("./", file)), { recursive: true })
  await writeFile(file, data)
}
console.log(`Saved ${images.length} previews to ${fileURLToPath(output)}`)
