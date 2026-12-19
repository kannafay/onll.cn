import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  BACKGROUND_STYLES,
  DEFAULT_THEME,
  STORAGE_KEYS,
} from "../../src/data/presets"
import { CUSTOM_BG_STORAGE_KEY } from "../../src/lib/customBackground"

const styles = BACKGROUND_STYLES.filter((style) => style.id !== "custom-image")
const pageSize = 4
const pageCount = Math.ceil(styles.length / pageSize)
const pageItems = (page: number) =>
  styles.slice((page - 1) * pageSize, page * pageSize)
const show = (page: Page) =>
  page.getByRole("button", { name: "背景主题与备份设置" }).click()
const toolbar = (page: Page) => page.getByRole("toolbar", { name: "背景风格" })
const pageDot = (page: Page, index: number) =>
  page.getByRole("button", { name: `第 ${index} 页`, exact: true })
const selectedId = (page: Page) =>
  toolbar(page)
    .locator('[data-background-option][aria-pressed="true"]')
    .getAttribute("data-background-option")

const spotlight = (target: Locator) =>
  target.locator("xpath=ancestor-or-self::*[@data-theme-control-spotlight][1]")
const layer = (root: Locator, part: "fill" | "edge") =>
  root.locator(`:scope > [data-spotlight-layer="${part}"]`)

async function litLayers(root: Locator) {
  return root.evaluate((node) =>
    ["fill", "edge"].map((kind) => {
      const layer = node.querySelector<HTMLElement>(
        `:scope > [data-spotlight-layer="${kind}"]`
      )!
      const css = getComputedStyle(layer)
      const origin = / at (-?[\d.]+)px (-?[\d.]+)px/.exec(css.backgroundImage)
      return {
        opacity: Number(css.opacity),
        // Keep the actual radius, color and complete sequence of falloff stops.
        gradient: css.backgroundImage.replace(
          / at -?[\d.]+px -?[\d.]+px/,
          " at origin"
        ),
        x: origin ? +origin[1] : null,
        y: origin ? +origin[2] : null,
        mask: css.maskImage || css.webkitMaskImage,
      }
    })
  )
}

async function pointerAt(page: Page, root: Locator, x: number, y: number) {
  const r = (await root.boundingBox())!
  await page.mouse.move(r.x + x, r.y + y)
  // Reduced motion applies the next input on its first scheduled paint.
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  )
}

// A live gradient can still be covered by the opaque thumbnail. Compare the
// painted image interior while changing only the fill layer, never the input.
async function visiblePreviewFill(root: Locator) {
  const normal = await root.screenshot({ scale: "css" })
  const muted = await root.screenshot({
    scale: "css",
    style:
      '.background-style-picker [data-spotlight-layer="fill"] { visibility: hidden !important; }',
  })
  return root.evaluate(
    async (_, sources) => {
      const images = await Promise.all(
        sources.map(async (source) => {
          const image = new Image()
          image.src = "data:image/png;base64," + source
          await image.decode()
          const canvas = document.createElement("canvas")
          canvas.width = image.width
          canvas.height = image.height
          const ctx = canvas.getContext("2d")!
          ctx.drawImage(image, 0, 0)
          return ctx.getImageData(
            6,
            6,
            Math.floor(image.width / 2),
            Math.floor(image.height / 3)
          ).data
        })
      )
      let changed = 0
      for (let i = 0; i < images[0].length; i += 4) {
        if (
          [0, 1, 2].some(
            (c) => Math.abs(images[0][i + c] - images[1][i + c]) > 2
          )
        )
          changed++
      }
      return changed / (images[0].length / 4)
    },
    [normal.toString("base64"), muted.toString("base64")]
  )
}

async function expectFlushEdges(page: Page) {
  const custom = page.getByRole("button", { name: "自定义图片", exact: true })
  const row = (await custom.boundingBox())!
  const edges = await toolbar(page)
    .getByRole("button")
    .evaluateAll((tiles) => {
      const rects = tiles.map((tile) => tile.getBoundingClientRect())
      return {
        count: rects.length,
        left: Math.min(...rects.map((r) => r.left)),
        right: Math.max(...rects.map((r) => r.right)),
      }
    })
  expect(Math.abs(edges.left - row.x)).toBeLessThan(0.55)
  if (edges.count >= 2) {
    expect(Math.abs(edges.right - row.x - row.width)).toBeLessThan(0.55)
  } else {
    expect(edges.right).toBeLessThan(row.x + row.width / 2)
  }
}

test("自定义图片整行悬停和移出都有过渡，减少动态时不移动", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await show(page)
  const row = page.getByRole("button", { name: "自定义图片" })
  const arrow = row.locator(".background-style-custom-arrow")
  const midpoints = await arrow.evaluateHandle((el) => {
    const values: number[] = []
    el.addEventListener("transitionrun", () => {
      const animation = el
        .getAnimations()
        .find((a) => a instanceof CSSTransition)
      if (!animation?.effect) return
      animation.currentTime = Number(animation.effect.getTiming().duration) / 2
      values.push(new DOMMatrixReadOnly(getComputedStyle(el).transform).m41)
    })
    return values
  })
  const light = layer(spotlight(row), "fill")
  await row.hover()
  await expect(arrow).toHaveCSS("transform", "matrix(1, 0, 0, 1, 3, 0)")
  await expect
    .poll(() => light.evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeGreaterThan(0)
  await expect(row).toHaveAttribute("aria-pressed", "false")
  await page.mouse.move(1, 1)
  await expect(arrow).toHaveCSS("transform", "none")
  await expect(light).toHaveCSS("opacity", "0")
  const samples = await midpoints.jsonValue()
  expect(samples).toHaveLength(2)
  for (const value of samples) {
    expect(value).toBeGreaterThan(0)
    expect(value).toBeLessThan(3)
  }
  await midpoints.dispose()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await row.hover()
  await expect(arrow).toHaveCSS("transform", "none")
  await expect
    .poll(() => light.evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeGreaterThan(0)
  // Change the preference on the open panel. Its glow must follow the very
  // next paint rather than continue interpolating as it did before the switch.
  await pointerAt(page, spotlight(row), 22, 12)
  for (const light of await litLayers(spotlight(row))) {
    expect(Math.abs(light.x! - 22)).toBeLessThan(1.25)
    expect(Math.abs(light.y! - 12)).toBeLessThan(1.25)
  }
  await row.click()
  await expect(row).toHaveAttribute("aria-pressed", "true")
})

for (const mode of ["dark", "light"] as const) {
  test(`${mode} 下背景预览、自定义、亮度和光标共享同一指针光斑及边缘衰减`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1000 })
    await page.addInitScript(
      ({ key, theme }) => localStorage.setItem(key, JSON.stringify(theme)),
      {
        key: STORAGE_KEYS.theme,
        theme: {
          ...DEFAULT_THEME,
          mode,
          modePreference: mode,
          auroraPaused: true,
          pointerStrength: 0,
        },
      }
    )
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await show(page)
    const picker = page.locator(".background-style-picker")
    const first = toolbar(page).getByRole("button").first()
    const custom = picker.getByRole("button", { name: "自定义图片" })
    const brightness = page.getByRole("tab", { name: "明亮", exact: true })
    const cursor = page.getByRole("tab", { name: "强烈", exact: true })
    const before = await selectedId(page)
    for (const part of ["fill", "edge"] as const)
      await expect(
        picker.locator(
          `[data-theme-control-spotlight] > [data-spotlight-layer="${part}"]`
        )
      ).toHaveCount(styles.length + 1)
    await expect(picker.locator("[title]")).toHaveCount(0)
    let reference: Awaited<ReturnType<typeof litLayers>> | undefined
    for (const target of [brightness, cursor, first, custom]) {
      const root = spotlight(target)
      await root.scrollIntoViewIfNeeded()
      await pointerAt(page, root, 18, 14)
      const inside = await litLayers(root)
      for (const value of inside) {
        expect(value.gradient).toContain("radial-gradient")
        expect(value.opacity).toBeGreaterThan(0)
        expect(Math.abs(value.x! - 18)).toBeLessThan(1.25)
        expect(Math.abs(value.y! - 14)).toBeLessThan(1.25)
      }
      expect(inside[1].mask).toContain("gradient")
      if (reference) {
        for (const [i, value] of inside.entries()) {
          expect(value.gradient).toBe(reference[i].gradient)
          expect(value.opacity).toBeCloseTo(reference[i].opacity, 3)
        }
      } else reference = inside

      await pointerAt(page, root, 34, 16)
      for (const value of await litLayers(root)) {
        expect(Math.abs(value.x! - 34)).toBeLessThan(1.25)
        expect(Math.abs(value.y! - 16)).toBeLessThan(1.25)
      }
      if (target === first || target === custom) {
        const hint = target === first ? styles[0].subtitle : "本地壁纸调节"
        await expect(
          page.getByRole("tooltip").filter({ hasText: hint })
        ).toBeVisible()
      }
      if (target === first)
        expect(await visiblePreviewFill(root)).toBeGreaterThan(0.12)
      // Halfway through the real 44px proximity region, the quadratic falloff
      // has a quarter of the inside opacity. Use the rendered fractional origin.
      await pointerAt(page, root, -22, 14)
      const near = await litLayers(root)
      for (const [i, value] of near.entries()) {
        expect(Math.abs(value.x! + 22)).toBeLessThan(1.25)
        expect(value.gradient).toBe(inside[i].gradient)
        expect(value.opacity / inside[i].opacity).toBeCloseTo(
          (1 + value.x! / 44) ** 2,
          2
        )
      }
      await pointerAt(page, root, -46, 14)
      for (const part of ["fill", "edge"] as const)
        await expect(layer(root, part)).toHaveCSS("opacity", "0")
      if (target === first || target === custom) {
        const hint = target === first ? styles[0].subtitle : "本地壁纸调节"
        await expect(
          page.getByRole("tooltip").filter({ hasText: hint })
        ).toHaveCount(0)
      }
    }
    if (mode === "dark") {
      const old = spotlight(
        picker.locator(`[data-background-option="${styles[0].id}"]`)
      )
      await old.scrollIntoViewIfNeeded()
      await pointerAt(page, old, 18, 14)
      await page.mouse.wheel(0, 120)
      await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
      // The pointer stays still. The newly visible tile must receive its glow
      // without another move, and the now-inert first page must lose it.
      const current = spotlight(
        picker.locator(`[data-background-option="${styles[4].id}"]`)
      )
      await expect
        .poll(async () => (await litLayers(current)).map((v) => v.opacity))
        .toEqual(reference!.map((v) => v.opacity))
      for (const part of ["fill", "edge"] as const) {
        await expect(layer(old, part)).toHaveCSS("opacity", "0")
      }
    }
    expect(await selectedId(page)).toBe(before)
  })
}

test("键盘浏览背景时显示当前卡片的统一提示，翻页和离开不会残留", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  await page.mouse.move(1, 1)
  const right = page.getByRole("button", { name: "下一页" })
  await right.focus()
  await page.keyboard.press("Tab")
  for (const i of [0, 1, 5]) {
    if (i === 1) await page.keyboard.press("ArrowRight")
    if (i === 5) await page.keyboard.press("PageDown")
    const tile = toolbar(page).getByRole("button", { name: styles[i].name })
    await expect(tile).toBeFocused()
    const hint = page
      .getByRole("tooltip")
      .filter({ hasText: styles[i].subtitle })
    await expect(hint).toBeVisible()
    const descriptionId = await hint.getAttribute("id")
    expect(descriptionId).toBeTruthy()
    expect(
      (await tile.getAttribute("aria-describedby"))?.split(/\s+/)
    ).toContain(descriptionId)
    const root = spotlight(tile)
    const box = (await root.boundingBox())!
    await expect
      .poll(async () =>
        (await litLayers(root)).every(
          (light) =>
            light.opacity > 0 &&
            light.x !== null &&
            light.y !== null &&
            Math.abs(light.x - box.width / 2) < 1.25 &&
            Math.abs(light.y - box.height / 2) < 1.25
        )
      )
      .toBe(true)
  }
  await page.keyboard.press("Tab")
  await expect(page.getByRole("button", { name: "自定义图片" })).toBeFocused()
  await expect(
    page.getByRole("tooltip").filter({ hasText: "本地壁纸调节" })
  ).toBeVisible()
  await page.keyboard.press("Tab")
  await expect(
    page.getByRole("tooltip").filter({ hasText: "本地壁纸调节" })
  ).toHaveCount(0)
  expect(await selectedId(page)).toBe(styles[0].id)
})

for (const [width, height] of [
  [1366, 935],
  [390, 844],
  [320, 720],
]) {
  test(`${width}px 下背景按每页 2×2 排列，自定义图片保留独立一行`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await show(page)
    const gallery = toolbar(page)
    const custom = page.getByRole("button", { name: "自定义图片" })
    const before = await custom.boundingBox()
    await expect(page.getByRole("button", { name: "上一页" })).toBeDisabled()
    await expect(gallery.locator("canvas")).toHaveCount(0)
    const ids: string[] = []
    for (let n = 1; n <= pageCount; n++) {
      await pageDot(page, n).click()
      await expect(pageDot(page, n)).toHaveAttribute("aria-current", "page")
      const visible = gallery.getByRole("button")
      const expected = pageItems(n).length
      await expect(visible).toHaveCount(expected)
      await expectFlushEdges(page)
      const options = await visible.evaluateAll((xs) =>
        xs.map((x) => ({
          id: x.getAttribute("data-background-option")!,
          x: x.getBoundingClientRect().x,
          y: x.getBoundingClientRect().y,
          h: x.getBoundingClientRect().height,
        }))
      )
      ids.push(...options.map((x) => x.id))
      expect(new Set(options.map((x) => Math.round(x.x))).size).toBe(
        expected > 1 ? 2 : 1
      )
      expect(new Set(options.map((x) => Math.round(x.y))).size).toBe(
        expected > 2 ? 2 : 1
      )
      expect(options.every((x) => Math.abs(x.h - 72) <= 1)).toBe(true)
      await expect
        .poll(() =>
          visible
            .locator("img")
            .evaluateAll((xs) =>
              xs.every((x) => x.complete && x.naturalWidth > 0)
            )
        )
        .toBe(true)
      expect((await custom.boundingBox())?.y).toBeCloseTo(before!.y, 0)
    }
    expect(ids).toEqual(styles.map((style) => style.id))
    await expect(page.getByRole("button", { name: "下一页" })).toBeDisabled()
    const last = gallery.getByRole("button", { name: styles.at(-1)!.name })
    await last.click()
    await expect(last).toHaveAttribute("aria-pressed", "true")
    await expectFlushEdges(page)
    await pageDot(page, 1).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog", { name: "背景与主题" })).toHaveCount(
      0
    )
    await show(page)
    await expect(pageDot(page, pageCount)).toHaveAttribute(
      "aria-current",
      "page"
    )
    await expect(last).toHaveAttribute("aria-pressed", "true")
    for (const name of ["导入备份", "导出备份", "恢复默认书签与设置"]) {
      const button = page.getByRole("button", { name, exact: true })
      await button.focus()
      await expect(button).toBeInViewport()
    }
  })
}

test("键盘可跨页浏览和选择，减少动态时立即换页", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const gallery = toolbar(page)
  await expect
    .poll(() =>
      gallery
        .locator(".background-style-track")
        .evaluate((x) => getComputedStyle(x).transitionDuration)
    )
    .toBe("0s")
  await gallery.getByRole("button").first().focus()
  await page.keyboard.press("PageDown")
  await expect(
    gallery.getByRole("button", { name: styles[4].name })
  ).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(
    gallery.getByRole("button", { name: styles[6].name })
  ).toBeFocused()
  await page.keyboard.press("End")
  const last = gallery.getByRole("button", { name: styles.at(-1)!.name })
  await expect(last).toBeFocused()
  await expect(last).toHaveAttribute("aria-pressed", "false")
  await page.keyboard.press("Enter")
  await expect(last).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Home")
  await expect(
    gallery.getByRole("button", { name: styles[0].name })
  ).toBeFocused()
  expect(await selectedId(page)).toBe(styles.at(-1)!.id)
})

test("拖动翻页不误选，纵向操作保留当前页", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const box = (await toolbar(page).boundingBox())!
  const x = box.x + box.width * 0.74,
    y = box.y + 30
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 135, y + 4, { steps: 8 })
  await page.mouse.up()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  expect(await selectedId(page)).toBe(styles[0].id)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 2, y + 95, { steps: 8 })
  await page.mouse.up()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "上一页" }).click()
  await expect(pageDot(page, 1)).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "下一页" }).click()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
})

test("移动端触控换页，并保留短屏面板纵向滚动", async ({
  browser,
  browserName,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 480 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    baseURL: test.info().project.use.baseURL,
  })
  try {
    const page = await context.newPage()
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await show(page)
    const gallery = toolbar(page)
    await gallery.getByRole("button").first().tap()
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
    )
    const lights = gallery.locator("[data-spotlight-layer]")
    await expect(lights).toHaveCount(styles.length * 2)
    await expect
      .poll(() =>
        lights.evaluateAll((nodes) =>
          nodes.every((el) => Number(getComputedStyle(el).opacity) === 0)
        )
      )
      .toBe(true)
    await expect(page.getByRole("tooltip")).toHaveCount(0)
    const box = (await gallery.boundingBox())!
    const x = box.x + box.width * 0.74,
      y = box.y + box.height * 0.7
    if (browserName === "chromium") {
      const session = await context.newCDPSession(page)
      const swipe = async (dx: number, dy: number) => {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        })
        for (let i = 1; i <= 8; i++) {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }],
          })
        }
        await session.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        })
      }
      await swipe(-130, 3)
      await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
      await swipe(1, -95)
    } else {
      // Mobile WebKit exposes native taps, but no swipe or wheel input.
      // Check its allowed touch axis and ability to reach the footer.
      await pageDot(page, 2).tap()
      expect(
        await gallery.evaluate(
          (element) => getComputedStyle(element).touchAction
        )
      ).toContain("pan-y")
      await page.getByRole("button", { name: "恢复默认书签与设置" }).focus()
    }
    await expect
      .poll(async () => (await gallery.boundingBox())!.y)
      .toBeLessThan(box.y - 10)
    await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
    expect(await selectedId(page)).toBe(styles[0].id)
  } finally {
    await context.close()
  }
})

test("窄屏已选自定义壁纸时，各页左右边缘仍与长文件名一行平齐", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const fileName =
    "2026_高清壁纸_湖泊倒影_蓝色黄昏_原始设计导出_最终交付版本_3840x2160.png"
  await page.addInitScript(
    ({ key, imageKey, theme, name }) => {
      localStorage.setItem(
        imageKey,
        "data:image/svg+xml," +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#215970"/></svg>'
          )
      )
      localStorage.setItem(
        key,
        JSON.stringify({
          ...theme,
          backgroundType: "custom-image",
          customBackground: { ...theme.customBackground, fileName: name },
        })
      )
    },
    {
      key: STORAGE_KEYS.theme,
      imageKey: CUSTOM_BG_STORAGE_KEY,
      theme: DEFAULT_THEME,
      name: fileName,
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const row = page.getByRole("button", { name: "自定义图片", exact: true })
  const filename = row.getByText(fileName, { exact: true })
  await expect(row).toHaveAttribute("aria-pressed", "true")
  await expect(filename).toHaveCSS("text-overflow", "ellipsis")
  expect(
    await filename.evaluate(
      (el) => el.scrollWidth > el.clientWidth && el.clientWidth > 0
    )
  ).toBe(true)
  for (let n = 1; n <= pageCount; n++) {
    await pageDot(page, n).click()
    await expect(pageDot(page, n)).toHaveAttribute("aria-current", "page")
    await expectFlushEdges(page)
    await expect(row).toHaveAttribute("aria-pressed", "true")
    expect(
      await row.evaluate((el) => el.getBoundingClientRect().right < innerWidth)
    ).toBe(true)
  }
  await row.hover()
  await expect(
    page.getByRole("tooltip").filter({ hasText: fileName })
  ).toBeVisible()
})

test("真实滚轮支持两轴，一组小滚量只翻一页并在边界放行", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 520 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const gallery = toolbar(page)
  const scrollTop = () =>
    gallery.evaluate((el) => {
      for (
        let ancestor = el.parentElement;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        if (
          ancestor.scrollHeight > ancestor.clientHeight &&
          /auto|scroll/.test(getComputedStyle(ancestor).overflowY)
        )
          return ancestor.scrollTop
      }
      throw new Error("Expected an overflowing settings panel")
    })
  const log = await page.evaluateHandle(() => {
    const entries: {
      dx: number
      dy: number
      handled: boolean
      trusted: boolean
    }[] = []
    window.addEventListener(
      "wheel",
      (event) => {
        setTimeout(
          () =>
            entries.push({
              dx: event.deltaX,
              dy: event.deltaY,
              handled: event.defaultPrevented,
              trusted: event.isTrusted,
            }),
          0
        )
      },
      { capture: true, passive: true }
    )
    return entries
  })
  const hoverGallery = async () => {
    const box = (await gallery.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }
  const start = await scrollTop()
  await hoverGallery()
  // A trackpad builds up several small deltas and continues sending its tail.
  // Pace native input independently of WebKit's protocol acknowledgement.
  // Engines may coalesce adjacent wheel events, as they do on a real device.
  await Promise.all(
    [6, 6, 6, 6, 6, 6, 22, 18, 15, 12, 9, 7, 6, 5, 4, 3].map(
      async (delta, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * 26))
        await page.mouse.wheel(0, delta)
      }
    )
  )
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  await expect
    .poll(() =>
      log.evaluate(
        (entries) =>
          entries.filter((w) => w.dy > 0 && w.handled && w.trusted).length
      )
    )
    .toBeGreaterThan(1)
  expect(await scrollTop()).toBe(start)
  expect(await selectedId(page)).toBe(styles[0].id)

  await page.mouse.wheel(-90, 0)
  await expect(pageDot(page, 1)).toHaveAttribute("aria-current", "page")
  await expect
    .poll(() =>
      log.evaluate((entries) =>
        entries.some((w) => w.dx < 0 && w.handled && w.trusted)
      )
    )
    .toBe(true)
  // Delimit a new physical gesture at the outer edge, after momentum ended.
  await page.waitForTimeout(300)
  await page.mouse.wheel(-90, 0)
  await expect
    .poll(() =>
      log.evaluate((entries) =>
        entries.some((w) => w.dx < 0 && !w.handled && w.trusted)
      )
    )
    .toBe(true)
  await expect(pageDot(page, 1)).toHaveAttribute("aria-current", "page")

  await pageDot(page, pageCount).click()
  await hoverGallery()
  await page.mouse.wheel(0, 72)
  await expect.poll(scrollTop).toBeGreaterThan(start + 15)
  await expect(pageDot(page, pageCount)).toHaveAttribute("aria-current", "page")
  expect(await selectedId(page)).toBe(styles[0].id)

  await pageDot(page, 2).click()
  await page.getByRole("button", { name: "自定义图片", exact: true }).hover()
  const outsideStart = await scrollTop()
  await page.mouse.wheel(0, 60)
  await expect.poll(scrollTop).toBeGreaterThan(outsideStart + 10)
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  expect(await selectedId(page)).toBe(styles[0].id)
  await log.dispose()
})

test("页码胶囊和翻页箭头在真实渲染帧中过渡，减少动态时即时到位", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.mouse.move(1, 1)
  const nav = page.getByRole("navigation", { name: "背景分页" })
  const next = nav.getByRole("button", { name: "下一页" })
  const indicator = nav.locator(".background-style-page-indicator")
  const motion = await nav.evaluateHandle((el) => {
    const pill = el.querySelector<HTMLElement>(
      ".background-style-page-indicator"
    )!
    const arrow = el.querySelector<SVGElement>(
      'button[aria-label="下一页"] svg'
    )!
    const dot = el.querySelector('button[aria-label="第 3 页"] span')!
    const values: {
      pill: number
      arrow: number
      scale: number
      dotScale: number
    }[] = []
    let raf = 0
    const sample = () => {
      const transform = getComputedStyle(arrow).transform
      const matrix =
        transform === "none" ? new DOMMatrix() : new DOMMatrix(transform)
      const dotTransform = getComputedStyle(dot).transform
      values.push({
        pill: pill.getBoundingClientRect().x + pill.offsetWidth / 2,
        arrow: matrix.m41,
        scale: matrix.a,
        dotScale: dotTransform === "none" ? 1 : new DOMMatrix(dotTransform).a,
      })
      raf = requestAnimationFrame(sample)
    }
    sample()
    return { values, stop: () => cancelAnimationFrame(raf) }
  })
  const dotCenter = async (n: number) => {
    const dot = (await pageDot(page, n).boundingBox())!
    return dot.x + dot.width / 2
  }
  const a = await dotCenter(1),
    b = await dotCenter(2)
  await next.hover()
  await expect
    .poll(() => motion.evaluate((m) => m.values.at(-1)!.arrow))
    .toBeGreaterThan(1.9)
  await page.mouse.down()
  await expect
    .poll(() => motion.evaluate((m) => m.values.at(-1)!.scale))
    .toBeLessThan(0.86)
  await page.mouse.up()
  await expect(pageDot(page, 2)).toHaveAttribute("aria-current", "page")
  await expect
    .poll(() => motion.evaluate((m) => m.values.at(-1)!.pill))
    .toBeCloseTo(b, 0)
  await pageDot(page, 3).hover()
  await expect
    .poll(() => motion.evaluate((m) => m.values.at(-1)!.dotScale))
    .toBeGreaterThan(1.35)
  await page.mouse.down()
  await expect
    .poll(() => motion.evaluate((m) => m.values.at(-1)!.dotScale))
    .toBeLessThan(0.85)
  await page.mouse.up()
  await expect(pageDot(page, 3)).toHaveAttribute("aria-current", "page")
  const samples = await motion.evaluate((m) => {
    m.stop()
    return m.values
  })
  expect(samples.some((s) => s.arrow > 0.05 && s.arrow < 1.95)).toBe(true)
  expect(samples.some((s) => s.scale > 0.84 && s.scale < 0.98)).toBe(true)
  expect(samples.some((s) => s.dotScale > 1.03 && s.dotScale < 1.37)).toBe(true)
  expect(samples.some((s) => s.pill > a + 0.5 && s.pill < b - 0.5)).toBe(true)
  await motion.dispose()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await pageDot(page, 1).click()
  await expect(pageDot(page, 1)).toHaveAttribute("aria-current", "page")
  for (const control of [
    indicator,
    next.locator("svg"),
    pageDot(page, 3).locator("span"),
    toolbar(page).locator(".background-style-track"),
  ]) {
    await expect(control).toHaveCSS("transition-duration", "0s")
  }
  const final = (await indicator.boundingBox())!
  expect(final.x + final.width / 2).toBeCloseTo(a, 0)
})

test("等幅机械滚轮可连续翻到末页，随后继续向下滚动面板", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 520 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await show(page)
  const gallery = toolbar(page)
  const r = (await gallery.boundingBox())!
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  // Follow a physical wheel at a steady cadence; its equal-sized notches must
  // not be mistaken for a slowly decaying trackpad gesture.
  const moves = await gallery.evaluateHandle((el) => {
    const records: {
      dy: number
      handled: boolean
      page: string | undefined
    }[] = []
    el.addEventListener(
      "wheel",
      (event) => {
        const wheel = event as WheelEvent
        if (wheel.isTrusted) {
          const page = el.querySelector<HTMLElement>(
            "[data-background-page]:not([inert])"
          )?.dataset.backgroundPage
          setTimeout(
            () =>
              records.push({
                dy: wheel.deltaY,
                handled: wheel.defaultPrevented,
                page,
              }),
            0
          )
        }
      },
      { capture: true, passive: true }
    )
    return records
  })
  for (let i = 0; i < pageCount * 3 + 1; i++) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(90)
  }
  await expect(pageDot(page, pageCount)).toHaveAttribute("aria-current", "page")
  await expect
    .poll(() =>
      moves.evaluate(
        (records, last) =>
          records.some((w) => w.page === last && w.dy > 0 && !w.handled),
        String(pageCount)
      )
    )
    .toBe(true)
  expect(
    await moves.evaluate((records) => [
      ...new Set(records.filter((w) => w.handled).map((w) => w.page)),
    ])
  ).toEqual(Array.from({ length: pageCount - 1 }, (_, i) => String(i + 1)))
  await expect
    .poll(async () => (await gallery.boundingBox())!.y)
    .toBeLessThan(r.y - 20)
  expect(await selectedId(page)).toBe(styles[0].id)
  await moves.dispose()
})
