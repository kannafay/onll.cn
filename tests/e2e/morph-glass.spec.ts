import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

const shell = (page: Page, name: string) =>
  page.locator(`[data-slot="morph-surface-shell"][aria-label="${name}"]`)
const frame = "[data-test-glass-frame]"

async function press(button: Locator) {
  const r = (await button.boundingBox())!
  await button.page().mouse.click(r.x + r.width / 2, r.y + r.height / 2)
}

// Put a known texture immediately behind this surface, above the modal scrim.
// That separates this panel's filtering from any blur in the parent or scrim.
async function prepareTexture(panel: Locator) {
  await panel.evaluate((el) => {
    el.setAttribute("data-test-glass-frame", "")
    const probe = document.createElement("div")
    Object.assign(probe.style, {
      position: "fixed",
      inset: "0",
      zIndex: "5",
      pointerEvents: "none",
      background:
        "repeating-linear-gradient(90deg,#101010 0 8px,#f0f0f0 8px 16px)",
    })
    el.before(probe)
  })
}

async function contrast(panel: Locator) {
  const page = panel.page()
  const r = (await panel.boundingBox())!
  // Choose interior stripes, far from the edge and its shadow, at their fixed
  // viewport phase. Keep actual panel tints, parent opacity and transforms.
  const x = Math.ceil((r.x + Math.min(r.width * 0.2, 35)) / 16) * 16
  const width = Math.max(
    16,
    Math.min(64, Math.floor((r.x + r.width - 4 - x) / 16) * 16)
  )
  const clip = { x, y: Math.floor(r.y + r.height / 2 - 3), width, height: 6 }
  const ink = `${frame} [data-slot="morph-surface-content"],
    ${frame} [data-slot="morph-surface-trigger-face"] svg,
    ${frame} [data-slot="morph-surface-collapsed"] svg { visibility:hidden !important }`
  const optics = `${frame}, ${frame} [data-slot="morph-surface-material"], ${frame} [data-slot="morph-surface-glass"]`
  const withBlur = await page.screenshot({ clip, scale: "css", style: ink })
  const withoutBlur = await page.screenshot({
    clip,
    scale: "css",
    style: `${ink}
    ${optics} { -webkit-backdrop-filter:none !important; backdrop-filter:none !important }`,
  })
  const [normal, off] = await panel.evaluate(
    async (_, images) =>
      Promise.all(
        images.map(async (data) => {
          const img = new Image()
          img.src = "data:image/png;base64," + data
          await img.decode()
          const canvas = document.createElement("canvas")
          canvas.width = img.naturalWidth
          canvas.height = img.naturalHeight
          const ctx = canvas.getContext("2d")!
          ctx.drawImage(img, 0, 0)
          const {
            data: rgb,
            width,
            height,
          } = ctx.getImageData(0, 0, canvas.width, canvas.height)
          let contrast = 0,
            pairs = 0
          for (let y = 0; y < height; y++)
            for (let x = 2; x + 8 < width; x += 16) {
              for (let c = 0; c < 3; c++)
                contrast +=
                  rgb[(y * width + x + 8) * 4 + c] -
                  rgb[(y * width + x) * 4 + c]
              pairs += 3
            }
          return Math.abs(contrast / pairs)
        })
      ),
    [withBlur.toString("base64"), withoutBlur.toString("base64")]
  )
  return { normal, off, ratio: normal / Math.max(1, off) }
}

// Parent panels and the modal scrim are intentional. Only count glass and
// rims belonging to the active surface or the one trigger it replaces.
async function contours(panel: Locator, source: Locator) {
  const trigger = await source.elementHandle()
  const result = await panel.evaluate((shell, trigger) => {
    const boxes: { name: string; edges: number[] }[] = []
    const chrome = [
      shell,
      ...shell.querySelectorAll(
        '[data-slot="morph-surface-glass"], [data-slot="morph-surface-material"], [data-slot="morph-surface-trigger-face"] *, [data-slot="morph-surface-collapsed"] *'
      ),
      trigger!,
    ]
    for (const el of chrome) {
      const css = getComputedStyle(el),
        r = el.getBoundingClientRect()
      if (r.width < 18 || r.height < 18 || css.visibility !== "visible")
        continue
      const lens =
        css.backdropFilter || css.getPropertyValue("-webkit-backdrop-filter")
      if (
        !/blur\(/.test(lens) &&
        !(
          parseFloat(css.borderTopWidth) > 0 &&
          !/transparent|rgba\([^)]*, 0\)/.test(css.borderTopColor)
        )
      )
        continue
      let opacity = 1
      for (let p: Element | null = el; p; p = p.parentElement)
        opacity *= Number(getComputedStyle(p).opacity)
      if (opacity < 0.14) continue
      const edges = [r.left, r.top, r.right, r.bottom]
      if (
        !boxes.some((b) => b.edges.every((x, i) => Math.abs(x - edges[i]) < 2))
      )
        boxes.push({
          name:
            el.getAttribute("data-slot") ||
            el.getAttribute("aria-label") ||
            el.tagName,
          edges,
        })
    }
    return boxes
  }, trigger)
  await trigger?.dispose()
  return result
}

const stripes =
  "repeating-linear-gradient(90deg,#101010 0 8px,#f0f0f0 8px 16px)"

async function buttonSample(target: Locator, area: "fill" | "glyph") {
  const { x, y, width, height } = (await target.boundingBox())!
  const cx = Math.floor(x + width / 2)
  const cy = Math.floor(y + height / 2)
  const sample = await target.page().screenshot({
    // Stay inside the rim. The fill patch sits just above the icon.
    clip: area === "glyph"
      ? { x: cx - 9, y: cy - 9, width: 18, height: 18 }
      : { x: cx - 4, y: Math.floor(y + 5), width: 8, height: 3 },
    scale: "css",
    // Sample the glass separately from the focused button's spotlight and hint.
    style: "[data-spotlight-layer], [data-slot='tooltip-content'] { visibility: hidden !important }",
  })
  return target.page().evaluate(async (png) => {
    const image = new Image()
    image.src = "data:image/png;base64," + png
    await image.decode()
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")!
    ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, image.width, image.height)
    const green: number[] = []
    for (let i = 1; i < data.length; i += 4) green.push(data[i])
    return {
      mean: green.reduce((sum, value) => sum + value, 0) / green.length,
      range: Math.max(...green) - Math.min(...green),
    }
  }, sample.toString("base64"))
}

test("直接从外观模式切到便签，收回中的图标不被新遮罩模糊", async ({ page }) => {
  await page.clock.install()
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const mode = page.getByRole("button", { name: "切换外观模式" })
  const notes = page.getByRole("button", { name: "打开便签待办" })
  const returning = shell(page, "外观模式")
  await mode.waitFor()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await press(mode)
    await page.clock.runFor(800)
    await press(notes)
    await page.clock.runFor(400)
    await expect(shell(page, "待办与便签")).toHaveAttribute("data-state", "open")
    await expect(returning).toHaveAttribute("data-state", "closed")
    const dimmer = page.locator("#startpage-toolbar-backdrop")
    await expect(dimmer).toHaveCSS("opacity", "1")
    await expect(dimmer).toHaveCSS("backdrop-filter", "none")
    const moving = await buttonSample(returning, "glyph")
    await page.clock.runFor(320)
    await expect(returning).toHaveCount(0)
    const settled = await buttonSample(mode, "glyph")
    expect(settled.range).toBeGreaterThan(60)
    expect(moving.range).toBeGreaterThan(settled.range * 0.6)
  } finally {
    await page.clock.resume()
  }
})

for (const mode of ["dark", "light"] as const) {
  test(`${mode} · 弹窗与命令面板使用同色遮罩，磨砂只保留在面板内`, async ({ page }) => {
    await page.addInitScript(({ key, theme }) => {
      localStorage.setItem(key, JSON.stringify(theme))
    }, {
      key: STORAGE_KEYS.theme,
      theme: { ...DEFAULT_THEME, mode, modePreference: mode, backgroundType: "dot-grid" },
    })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const dimmer = page.locator("#startpage-toolbar-backdrop")
    const tint = await dimmer.evaluate((el) => getComputedStyle(el).backgroundColor)
    const cover = page.locator('[data-slot="morph-surface-backdrop"]')
    const glass = page.locator('[data-slot="morph-surface-glass"]')
    for (const name of ["打开命令面板", "打开便签待办", "添加书签"]) {
      await page.getByRole("button", { name, exact: true }).click()
      const toolbar = name !== "添加书签"
      await expect(dimmer).toHaveCSS("opacity", toolbar ? "1" : "0")
      await expect(cover).toHaveCSS("background-color", toolbar ? "rgba(0, 0, 0, 0)" : tint)
      // Include full-screen layers rendered outside the click target's portal.
      const filters = await page.locator(
        'body > div:not(#startpage), #startpage-toolbar-backdrop, [data-slot="morph-surface-backdrop"]'
      ).evaluateAll((nodes) => nodes.map((node) => {
        const css = getComputedStyle(node)
        return css.backdropFilter || css.getPropertyValue("-webkit-backdrop-filter")
      }))
      expect(filters.every((filter) => filter === "none")).toBe(true)
      await expect(glass).toHaveCSS("backdrop-filter", /blur\(24px\)/)
      await page.keyboard.press("Escape")
      await expect(cover).toHaveCount(0)
    }
  })
}

for (const mode of ["dark", "light"] as const)
  for (const [button, panel] of [
    ["切换外观模式", "外观模式"],
    ["添加书签", "添加书签"],
  ]) {
    test(`${mode} · ${panel} 收回按钮时底色连续`, async ({ page }) => {
      test.setTimeout(60_000)
      await page.clock.install()
      await page.addInitScript(
        ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
        {
          key: STORAGE_KEYS.theme,
          value: {
            ...DEFAULT_THEME,
            mode,
            modePreference: mode,
            backgroundType: "dot-grid",
            auroraPaused: true,
          },
        }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const trigger = page.getByRole("button", { name: button, exact: true })
      await trigger.waitFor()
      // High contrast behind both the moving panel and the original button
      // exposes a dip in tint even when both still blur the backdrop.
      const backdrop = mode === "dark" ? 255 : 0
      await page.locator("[data-intro-stage]").evaluate((stage, value) => {
        const wall = document.createElement("div")
        Object.assign(wall.style, {
          position: "absolute",
          inset: "0",
          background: `rgb(${value} ${value} ${value})`,
        })
        stage.parentElement!.append(wall)
      }, backdrop)
      const readButtonMaterial = () => trigger.evaluate((el) => {
        const { backgroundColor, backgroundImage, backdropFilter, borderColor, opacity } = getComputedStyle(el)
        return { backgroundColor, backgroundImage, backdropFilter, borderColor, opacity }
      })
      const restingMaterial = await readButtonMaterial()
      const resting = (await buttonSample(trigger, "fill")).mean
      expect(Math.abs(resting - backdrop)).toBeGreaterThan(80)
      await page.emulateMedia({ reducedMotion: "no-preference" })
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1200))
      await press(trigger)
      await page.mouse.move(0, 0)
      const surface = shell(page, panel)
      await expect(surface).toHaveAttribute("data-state", "open")
      await page.clock.runFor(800)
      await page.keyboard.press("Escape")
      await expect(surface).toHaveAttribute("data-state", "closed")
      let elapsed = 0
      for (const ms of [240, 272, 304, 336, 368, 432, 512]) {
        await page.clock.runFor(ms - elapsed)
        elapsed = ms
        const fill = (await buttonSample(surface, "fill")).mean
        expect(
          Math.abs(fill - backdrop),
          `tint at ${ms} ms`
        ).toBeGreaterThanOrEqual(Math.abs(resting - backdrop) - 5)
        if (ms === 512) expect(Math.abs(fill - resting)).toBeLessThan(5)
      }
      await page.clock.runFor(128)
      await expect(surface).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await expect.poll(readButtonMaterial).toEqual(restingMaterial)
    })
  }

async function requireCompositedPixels(page: Page) {
  // A plain standard lens and its unfiltered control isolate the screenshot
  // backend from the app. Some Windows WebKit builds report CSS blur support
  // but render both reference images identically.
  await page.setContent(`<style>body{background:${stripes}}[data-test-glass-frame]{
    position:fixed;left:80px;top:80px;width:240px;height:96px;background:rgba(24,24,24,.3);
    -webkit-backdrop-filter:blur(24px);backdrop-filter:blur(24px)}</style>
    <div data-test-glass-frame></div>`)
  const native = await contrast(page.locator(frame))
  expect(
    native.off,
    "the unfiltered reference must show its stripes"
  ).toBeGreaterThan(100)
  test.skip(
    native.ratio > 0.9,
    `Screenshot backend does not composite a standalone blur(24px) either (stripe contrast ${native.normal.toFixed(1)} vs ${native.off.toFixed(1)} without blur). Geometry, CSS filter, focus and both handoffs have separate unconditional tests.`
  )
  expect(
    native.ratio,
    "a working standalone filter must remove fine stripes"
  ).toBeLessThan(0.2)
}

for (const nested of [false, true])
  for (const verify of ["pixels", "structure"] as const) {
    const title = nested ? "嵌套重置确认窗" : "外观模式弹层"
    test(`${title} · ${verify === "pixels" ? "展开、收回与反向的真实模糊像素" : "光学层、边缘、几何连续性与焦点交接"}`, async ({
      page,
    }) => {
      test.setTimeout(90_000)
      await page.setViewportSize({ width: 1280, height: 960 })
      if (verify === "pixels") await requireCompositedPixels(page)
      await page.clock.install()
      await page.addInitScript(
        ({ key, theme }) =>
          localStorage.setItem(
            key,
            JSON.stringify({ ...theme, auroraPaused: true })
          ),
        { key: STORAGE_KEYS.theme, theme: DEFAULT_THEME }
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const themes = page.getByRole("button", { name: "背景主题与备份设置" })
      const settings = shell(page, "背景与主题")
      if (nested) await themes.click()
      const trigger = nested
        ? settings.getByRole("button", { name: "恢复默认书签与设置" })
        : page.getByRole("button", { name: "切换外观模式" })
      const surface = nested
        ? shell(page, "确认恢复默认设置")
        : shell(page, "外观模式")
      const glass = surface.locator(
        ':scope > [data-slot="morph-surface-glass"]'
      )
      const inspect = async (stage: string) => {
        if (verify === "pixels") {
          const s = await contrast(surface)
          const details = `${stage}: ${JSON.stringify(s)}`
          test
            .info()
            .annotations.push({ type: "stripe contrast", description: details })
          expect(s.off, details).toBeGreaterThan(12)
          expect(s.ratio, details).toBeLessThan(0.35)
        } else {
          await expect(glass).toHaveCount(1)
          const optics = await glass.evaluate((el) => {
            const css = getComputedStyle(el)
            let opacity = 1
            for (let p: Element | null = el; p; p = p.parentElement)
              opacity *= Number(getComputedStyle(p).opacity)
            return {
              filter:
                css.backdropFilter ||
                css.getPropertyValue("-webkit-backdrop-filter"),
              opacity,
            }
          })
          const radius = Number(/blur\(([\d.]+)px\)/.exec(optics.filter)?.[1])
          expect(radius, stage + " " + optics.filter).toBeGreaterThan(3)
          expect(
            optics.opacity,
            stage + " backdrop root opacity"
          ).toBeGreaterThan(0.999)
          const outlines = await contours(surface, trigger)
          expect(
            outlines,
            stage + " moving and stationary glass outlines"
          ).toHaveLength(1)
        }
      }

      await trigger.scrollIntoViewIfNeeded()
      const dock = (await trigger.boundingBox())!
      await page.emulateMedia({ reducedMotion: "no-preference" })
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2500))
      await press(trigger)
      await expect(surface).toHaveAttribute("data-state", "open")
      if (verify === "pixels") await prepareTexture(surface)
      await page.clock.runFor(64)
      await inspect("opening")
      await page.clock.runFor(600)
      await inspect("settled")
      const open = (await surface.boundingBox())!
      await page.keyboard.press("Escape")
      await expect(surface).toHaveAttribute("data-state", "closed")
      await page.clock.runFor(128)
      await inspect("closing")
      const mid = (await surface.boundingBox())!
      expect(mid.width).toBeLessThan(open.width - 2)
      expect(mid.width).toBeGreaterThan(dock.width + 8)
      await page.clock.runFor(80)
      await inspect("returning")
      const before = (await surface.boundingBox())!
      await page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
      await expect(surface).toHaveAttribute("data-state", "open")
      const after = (await surface.boundingBox())!
      expect(
        Math.max(
          ...(["x", "y", "width", "height"] as const).map((k) =>
            Math.abs(before[k] - after[k])
          )
        )
      ).toBeLessThan(3)
      await page.clock.runFor(64)
      await inspect("reopening")
      if (nested) await expect(settings).toHaveAttribute("data-state", "open")
      await page.clock.runFor(600)
      await page.keyboard.press("Escape")
      await expect(surface).toHaveAttribute("data-state", "closed")
      if (nested) {
        await page.clock.runFor(640)
      } else {
        await page.clock.runFor(480)
        await inspect("last spring frames before the glass button takes over")
        await page.clock.runFor(160)
      }
      await expect(surface).toHaveCount(0)
      await expect(trigger).toBeFocused()
      if (nested) await expect(settings).toHaveAttribute("data-state", "open")
    })
  }
