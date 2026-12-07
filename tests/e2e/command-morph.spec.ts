import { expect, test, type Locator } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

async function rect(target: Locator) {
  const bounds = await target.boundingBox()
  if (!bounds) throw new Error("Missing command button or panel")
  return bounds
}

test.use({ viewport: { width: 1160, height: 800 } })

for (const via of ["toolbar", "search", "shortcut"] as const) {
  test(`command palette morphs from its ${via} trigger and keeps the return interactive`, async ({
    page,
  }) => {
    await page.clock.install()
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
    const trigger = page.getByRole("button", {
      name: via === "search" ? "打开搜索与命令面板" : "打开命令面板",
      exact: true,
    })
    const search = page.getByRole("search").getByRole("textbox")
    const shell = page.locator(
      '[data-slot="morph-surface-shell"][aria-label="全局命令面板"]'
    )
    const input = shell.getByRole("combobox")
    const dock = await rect(trigger)
    // Capture the actual opening frame. Normal locator.click() waits for
    // stability, which can hide jumps when reopening a closing surface.
    const clickDock = () =>
      page.mouse.click(dock.x + dock.width / 2, dock.y + dock.height / 2)
    if (via === "shortcut") await search.focus()
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    try {
      if (via === "shortcut") await page.keyboard.press("Control+k")
      else await clickDock()
      await expect(input).toBeFocused()
      const first = await rect(shell)
      expect(Math.abs(first.x - dock.x)).toBeLessThan(2)
      expect(Math.abs(first.y - dock.y)).toBeLessThan(2)
      expect(Math.abs(first.width - dock.width)).toBeLessThan(2)
      expect(await trigger.evaluate((el) => getComputedStyle(el).opacity)).toBe(
        "0"
      )
      await page.clock.runFor(64)
      const incoming = await rect(shell)
      await page.clock.runFor(620)
      const full = await rect(shell)
      expect(incoming.width).toBeGreaterThan(dock.width)
      expect(incoming.width).toBeLessThan(full.width)

      await page.keyboard.type("Spotify")
      await page.keyboard.press("Escape")
      await expect(shell).toHaveAttribute("data-state", "closed")
      await page.clock.runFor(112)
      const outgoing = await rect(shell)
      expect(outgoing.width).toBeLessThan(full.width - 3)
      expect(outgoing.width).toBeGreaterThan(dock.width + 3)
      const original = await shell.elementHandle()
      if (via === "shortcut") await page.keyboard.press("Control+k")
      else await clickDock()
      await expect(shell).toHaveAttribute("data-state", "open")
      expect(await shell.evaluate((el, node) => el === node, original)).toBe(
        true
      )
      expect(Math.abs((await rect(shell)).width - outgoing.width)).toBeLessThan(
        2
      )
      await expect(input).toBeFocused()
      await expect(input).toHaveValue("Spotify")
      await page.clock.runFor(650)
      await page.keyboard.press("Escape")
      await page.clock.runFor(440)
      // The shell stays visible through the spring tail before the real
      // trigger takes over. With reduced motion the shared component skips it.
      await expect(shell).toHaveAttribute("data-state", "closed")
      expect(Math.abs((await rect(shell)).width - dock.width)).toBeLessThan(2)
      expect(await trigger.evaluate((el) => getComputedStyle(el).opacity)).toBe(
        "0"
      )
      await page.clock.runFor(230)
      await expect(shell).toHaveCount(0)
      await expect(via === "shortcut" ? search : trigger).toBeFocused()
    } finally {
      await page.clock.resume()
    }
  })
}
