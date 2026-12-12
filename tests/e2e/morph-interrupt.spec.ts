import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

type Box = { x: number; y: number; width: number; height: number }
type Input = "mouse" | "touch"

function offset(a: Box, b: Box) {
  return Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.width - b.width),
    Math.abs(a.height - b.height)
  )
}

async function box(target: Locator) {
  const bounds = await target.boundingBox()
  if (!bounds) throw new Error("Expected a measurable button or surface")
  return bounds
}

function contentState(surface: Locator) {
  return surface.evaluate((el) => {
    const first = el.querySelector<HTMLElement>("[data-morph-stagger]")!
    const content = el.querySelector<HTMLElement>(
      '[data-slot="morph-surface-content"]'
    )!
    const style = getComputedStyle(content)
    const matrix =
      style.transform === "none"
        ? new DOMMatrix()
        : new DOMMatrix(style.transform)
    return {
      opacity: Number(style.opacity) * Number(getComputedStyle(first).opacity),
      scale: matrix.a,
    }
  })
}

async function press(page: Page, bounds: Box, input: Input) {
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  // Locator.click() would wait for the closing transition to finish. Native
  // coordinates preserve the user's timing and the browser's real hit test.
  if (input === "touch") await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}

test.use({ viewport: { width: 1280, height: 960 }, hasTouch: true })

for (const nested of [false, true]) {
  const input: Input = nested ? "touch" : "mouse"
  test(`${input} can reverse the closing ${nested ? "reset confirmation" : "theme popover"} in place`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.clock.install()
    await page.addInitScript(
      ({ key, theme }) => {
        localStorage.setItem(key, JSON.stringify(theme))
      },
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
    const themeButton = page.getByRole("button", { name: "背景主题与备份设置" })
    const settings = page.locator('[role="dialog"][aria-label="背景与主题"]')
    const reset = settings.getByRole("button", { name: "恢复默认书签与设置" })
    if (nested) {
      await themeButton.tap()
      await reset.scrollIntoViewIfNeeded()
    }
    const trigger = nested ? reset : themeButton
    const surface = nested
      ? page.locator('[role="dialog"][aria-label="确认恢复默认设置"]')
      : settings
    const dismiss = surface.getByRole("button", {
      name: nested ? "取消" : "收起主题面板",
      exact: true,
    })
    const dock = await box(trigger)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await press(page, dock, input)
    await expect(surface).toHaveAttribute("data-state", "open")

    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    try {
      await page.clock.runFor(700)
      const opened = await box(surface)
      const original = await surface.elementHandle()
      const closeButton = await box(dismiss)
      await press(page, closeButton, input)
      await expect(surface).toHaveAttribute("data-state", "closed")

      // Stop partway through the actual trajectory, far enough from both
      // endpoints that a remount or a full restart would be measurable.
      let partial = opened
      for (let i = 0; i < 25; i++) {
        await page.clock.runFor(16)
        partial = await box(surface)
        if ((partial.width - dock.width) / (opened.width - dock.width) < 0.7)
          break
      }
      const remaining =
        (partial.width - dock.width) / (opened.width - dock.width)
      expect(remaining).toBeGreaterThan(0.2)
      expect(remaining).toBeLessThan(0.7)
      const contentBefore = await contentState(surface)
      await press(page, dock, input)
      await expect(surface).toHaveAttribute("data-state", "open", {
        timeout: 1200,
      })
      expect(
        await surface.evaluate((el, previous) => el === previous, original)
      ).toBe(true)
      expect(offset(await box(surface), partial)).toBeLessThan(3)
      const contentAfter = await contentState(surface)
      expect(
        Math.abs(contentAfter.opacity - contentBefore.opacity)
      ).toBeLessThan(0.04)
      expect(Math.abs(contentAfter.scale - contentBefore.scale)).toBeLessThan(
        0.015
      )
      await page.clock.runFor(64)
      expect((await box(surface)).width).toBeGreaterThan(partial.width)
      await page.clock.runFor(700)
      expect(offset(await box(surface), opened)).toBeLessThan(2)
      await expect(
        surface.locator('[data-slot="morph-surface-material"]')
      ).toHaveCSS("opacity", "1")

      if (nested) {
        // The returning label crosses other controls in the settings popover.
        // Aim at the visible label, away from its resting target, rather than
        // locating the implementation's invisible pointer hit area.
        const underlyingClicks = await settings.evaluateHandle((el) => {
          const targets: string[] = []
          el.addEventListener(
            "click",
            (e) => {
              if (e.isTrusted && e.target instanceof Element)
                targets.push(e.target.closest("button")?.textContent ?? "panel")
            },
            { capture: true }
          )
          return targets
        })
        await press(page, await box(dismiss), input)
        await expect(surface).toHaveAttribute("data-state", "closed")
        const face = surface.locator('[data-slot="morph-surface-collapsed"]')
        let overlap: { x: number; y: number; label: string } | null = null
        for (let i = 0; i < 30 && !overlap; i++) {
          await page.clock.runFor(16)
          overlap = await face.evaluate((el, dock) => {
            if (Number(getComputedStyle(el).opacity) < 0.15) return null
            const r = el.getBoundingClientRect()
            const panel = document.querySelector(
              '[role="dialog"][aria-label="背景与主题"]'
            )!
            for (const xFraction of [0.5, 0.25, 0.75]) {
              for (const yFraction of [0.5, 0.3, 0.7]) {
                const x = r.x + r.width * xFraction,
                  y = r.y + r.height * yFraction
                if (
                  x >= dock.x - 1 &&
                  x <= dock.x + dock.width + 1 &&
                  y >= dock.y - 1 &&
                  y <= dock.y + dock.height + 1
                )
                  continue
                const control = Array.from(
                  panel.querySelectorAll("button:not(:disabled)")
                ).find((button) => {
                  const b = button.getBoundingClientRect()
                  return (
                    x > b.left + 1 &&
                    x < b.right - 1 &&
                    y > b.top + 1 &&
                    y < b.bottom - 1
                  )
                })
                if (control)
                  return {
                    x,
                    y,
                    label:
                      control.getAttribute("aria-label") ||
                      control.textContent ||
                      "",
                  }
              }
            }
            return null
          }, dock)
        }
        expect(
          overlap,
          "the returning label crosses a different parent action"
        ).not.toBeNull()
        const moving = await box(surface)
        await page.touchscreen.tap(overlap!.x, overlap!.y)
        await expect(surface).toHaveAttribute("data-state", "open", {
          timeout: 1200,
        })
        expect(offset(await box(surface), moving)).toBeLessThan(3)
        expect(await underlyingClicks.jsonValue(), overlap!.label).toEqual([])
        await underlyingClicks.dispose()
        await page.clock.runFor(750)
        expect(offset(await box(surface), opened)).toBeLessThan(2)
      }

      // The last close must traverse the whole path and return control to
      // the original button without leaving an invisible click interceptor.
      const frames = await surface.evaluateHandle((el) => {
        const path: Box[] = []
        const sample = () => {
          if (!el.isConnected) return
          if (el.getAttribute("data-state") === "closed") {
            const { x, y, width, height } = el.getBoundingClientRect()
            path.push({ x, y, width, height })
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
        return path
      })
      await press(page, await box(dismiss), input)
      await expect(surface).toHaveAttribute("data-state", "closed")
      // Give React's commit and the animation ticker a turn between steps.
      // One large clock advance can finish before both have subscribed on
      // slower software-rendered WebKit workers.
      for (let i = 0; i < 48 && (await surface.count()); i++)
        await page.clock.runFor(48)
      await expect(surface).toHaveCount(0)
      const path = await frames.jsonValue()
      expect(path.length).toBeGreaterThan(2)
      // The return spring travels past the dock, then comes back to rest.
      const signedY = path.map(
        (frame) => (frame.y - dock.y) * Math.sign(dock.y - opened.y)
      )
      expect(
        Math.max(...signedY),
        JSON.stringify({
          dock,
          opened,
          frames: path.length,
          first: path[0],
          last: path.at(-1),
        })
      ).toBeGreaterThan(0.5)
      expect(offset(path.at(-1)!, dock)).toBeLessThan(2.5)
      await frames.dispose()
      await original?.dispose()
      await expect(trigger).toHaveCSS("opacity", "1")
      expect(
        await trigger.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return el.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          )
        })
      ).toBe(true)
      if (nested) await expect(settings).toHaveAttribute("data-state", "open")
    } finally {
      await page.clock.resume()
    }
  })
}
