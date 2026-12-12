import { expect, test, type Locator, type Page } from "@playwright/test"
import { STORAGE_KEYS } from "../../src/data/presets"

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  return page.getByRole("dialog", { name: "背景与主题" })
}

type Label = "流动中" | "已暂停"
type LabelFrame = Partial<
  Record<Label, { opacity: number; x: number; y: number }>
> & {
  icons: number
}

async function recordToggle(button: Locator, doubleClick = false) {
  const recording = await button.evaluateHandle((el) => {
    // Measure the painted text relative to its own button. This excludes the
    // popover's entrance and the button's press transform from the check.
    function sample(): LabelFrame {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const frame: LabelFrame = { icons: el.querySelectorAll("svg").length }
      const bounds = el.getBoundingClientRect()
      while (walker.nextNode()) {
        const node = walker.currentNode
        const label = node.textContent?.trim()
        if (label !== "流动中" && label !== "已暂停") continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const box = range.getBoundingClientRect()
        if (!box.width || !box.height) continue
        let opacity = 1
        for (
          let parent = node.parentElement;
          parent && parent !== el;
          parent = parent.parentElement
        ) {
          const style = getComputedStyle(parent)
          opacity *= style.visibility === "hidden" ? 0 : Number(style.opacity)
        }
        frame[label] = {
          opacity,
          x: (box.x + box.width / 2 - bounds.x) / bounds.width,
          y: (box.y + box.height / 2 - bounds.y) / bounds.height,
        }
      }
      return frame
    }
    const before = sample()
    const frames = new Promise<LabelFrame[]>((resolve) => {
      el.addEventListener(
        "click",
        () => {
          const start = performance.now()
          const results: LabelFrame[] = []
          const tick = () => {
            results.push(sample())
            if (performance.now() - start >= 700) resolve(results)
            else requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        },
        { once: true }
      )
    })
    return { before, frames }
  })
  try {
    if (doubleClick) await button.dblclick()
    else await button.click()
    return await recording.evaluate(async ({ before, frames }) => ({
      before,
      frames: await frames,
    }))
  } finally {
    await recording.dispose()
  }
}

async function expectSingleDot(button: Locator) {
  await expect(button.locator("svg")).toHaveCount(0)
  expect(
    await button.evaluate(
      (el) =>
        Array.from(el.querySelectorAll("span")).filter((span) => {
          const { width, height } = span.getBoundingClientRect()
          const style = getComputedStyle(span)
          return (
            style.position !== "absolute" &&
            width >= 3 &&
            width <= 9 &&
            Math.abs(width - height) < 1 &&
            parseFloat(style.borderRadius) >= width / 2 &&
            style.backgroundColor !== "rgba(0, 0, 0, 0)"
          )
        }).length
    )
  ).toBe(1)
}

test("背景播放按钮只显示一个状态标记，键盘可以暂停和继续", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const settings = await openSettings(page)
  const running = settings.getByRole("button", { name: "流动中，暂停背景流动" })
  const paused = settings.getByRole("button", { name: "已暂停，恢复背景流动" })
  await expectSingleDot(running)
  await running.focus()
  await page.keyboard.press("Space")
  await expect(paused).toBeFocused()
  await expectSingleDot(paused)
  await page.keyboard.press("Enter")
  await expect(running).toBeFocused()
})

for (const reduced of [false, true]) {
  test(
    reduced
      ? "减少动态时直接切换播放状态文字"
      : "暂停时文字向上滚动、继续时向下滚动，连点保持单点和横向位置",
    async ({ page }) => {
      await page.addInitScript(
        (key) =>
          localStorage.setItem(
            key,
            JSON.stringify({
              mode: "dark",
              backgroundType: "dot-grid",
              pointerStrength: 0,
            })
          ),
        STORAGE_KEYS.theme
      )
      await page.goto("/", { waitUntil: "domcontentloaded" })
      const settings = await openSettings(page)
      if (!reduced) await page.emulateMedia({ reducedMotion: "no-preference" })
      const toggle = settings.getByRole("button", {
        name: /^(流动中，暂停背景流动|已暂停，恢复背景流动)$/,
      })
      for (const [from, to] of [
        ["流动中", "已暂停"],
        ["已暂停", "流动中"],
      ] as const) {
        const { before, frames } = await recordToggle(toggle)
        const end = frames.at(-1)![to]!
        expect(frames.every((f) => f.icons === 0)).toBe(true)
        expect(end.opacity).toBeCloseTo(1)
        expect(frames.at(-1)![from]?.opacity ?? 0).toBeCloseTo(0)
        await expectSingleDot(toggle)
        if (reduced) {
          expect(
            frames.every(
              (f) =>
                (f[from]?.opacity ?? 0) < 0.01 &&
                (f[to]?.opacity ?? 0) > 0.99 &&
                Math.abs(f[to]!.y - end.y) < 0.02
            )
          ).toBe(true)
        } else {
          const direction = from === "流动中" ? -1 : 1
          const fades = (op: number | undefined) =>
            op !== undefined && op > 0.01 && op < 0.99
          for (const label of [from, to]) {
            expect(
              frames.some((frame) => fades(frame[label]?.opacity)),
              `${label} should fade`
            ).toBe(true)
          }
          expect(
            frames.some(
              (f) =>
                fades(f[from]?.opacity) &&
                (f[from]!.y - before[from]!.y) * direction > 0.08
            ),
            "outgoing label should move in the chosen direction while visible"
          ).toBe(true)
          expect(
            frames.some(
              (f) =>
                fades(f[to]?.opacity) && (end.y - f[to]!.y) * direction > 0.08
            ),
            "the other label should enter in the same direction"
          ).toBe(true)
          expect(
            frames.every((f) =>
              [from, to].every(
                (label) => f[label] && Math.abs(f[label]!.x - end.x) < 0.012
              )
            )
          ).toBe(true)
        }
      }
      if (!reduced) {
        const { frames } = await recordToggle(toggle, true)
        await expect(toggle).toHaveAccessibleName("流动中，暂停背景流动")
        expect(frames.at(-1)!["流动中"]?.opacity).toBeCloseTo(1)
        expect(frames.at(-1)!["已暂停"]?.opacity ?? 0).toBeCloseTo(0)
        await expectSingleDot(toggle)
      }
    }
  )
}

test("默认光效为明亮和强烈，用户选择可保留，确认重置后恢复默认", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const settings = await openSettings(page)
  const tab = (name: string) => settings.getByRole("tab", { name, exact: true })
  await expect(tab("明亮")).toHaveAttribute("aria-selected", "true")
  await expect(tab("强烈")).toHaveAttribute("aria-selected", "true")

  await tab("柔和").click()
  await tab("适中").click()
  await page.reload({ waitUntil: "domcontentloaded" })
  await openSettings(page)
  await expect(tab("柔和")).toHaveAttribute("aria-selected", "true")
  await expect(tab("适中")).toHaveAttribute("aria-selected", "true")
  await settings.getByRole("button", { name: "恢复默认书签与设置" }).click()
  await page
    .getByRole("dialog", { name: "确认恢复默认设置" })
    .getByRole("button", { name: "确认重置" })
    .click()
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) || "{}"),
        STORAGE_KEYS.theme
      )
    )
    .toMatchObject({ auroraIntensity: "vivid", pointerStrength: 100 })
})

for (const modePreference of ["schedule", "system"]) {
  test(`${modePreference} 启动直接使用实时模式，不经过缓存的深色再切回`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" })
    await page.addInitScript(({ key, modePreference }) => {
      localStorage.setItem(key, JSON.stringify({
        mode: "dark", modePreference, auroraPaused: true,
        schedule: { lightStart: "00:00", darkStart: "24:00" },
      }))
      let sawLight = false
      new MutationObserver(() => {
        const root = document.documentElement
        if (!root) return
        if (root.classList.contains("light")) sawLight = true
        if (sawLight && (root.classList.contains("theme-switching") || root.classList.contains("dark"))) {
          sessionStorage.setItem("theme-flash", "true")
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ["class"] })
    }, { key: STORAGE_KEYS.theme, modePreference })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await expect(page.locator("[data-intro-phase]")).toHaveAttribute("data-intro-phase", "done")
    await expect(page.locator("html")).toHaveClass(/light/)
    expect(await page.evaluate(() => sessionStorage.getItem("theme-flash"))).toBeNull()
    if (modePreference === "system") {
      await page.emulateMedia({ colorScheme: "dark" })
      await expect(page.locator("html")).toHaveClass(/dark/)
    }
  })
}

test("旧设置与备份只对缺失的光效字段使用新默认值", async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({ mode: "dark", pointerStrength: 0 })
    )
  }, STORAGE_KEYS.theme)
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const settings = await openSettings(page)
  const tab = (name: string) => settings.getByRole("tab", { name, exact: true })
  await expect(tab("明亮")).toHaveAttribute("aria-selected", "true")
  await expect(tab("关闭")).toHaveAttribute("aria-selected", "true")

  await settings
    .locator('input[type=file][accept="application/json"]')
    .setInputFiles({
      name: "legacy-theme.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ version: 1, theme: { auroraIntensity: "subtle" } })
      ),
    })
  await page.getByRole("button", { name: "确认导入", exact: true }).click()
  await expect(tab("微光")).toHaveAttribute("aria-selected", "true")
  await expect(tab("强烈")).toHaveAttribute("aria-selected", "true")
})
