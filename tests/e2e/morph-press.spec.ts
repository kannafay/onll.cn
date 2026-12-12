import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

test.use({ viewport: { width: 1280, height: 960 } })

test.beforeEach(async ({ page }) => {
  test.setTimeout(60_000)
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
})

for (const dragOutside of [false, true]) {
  test(`a mouse press held across the last return frame ${dragOutside ? "cancels when released outside" : "reopens on release"}`, async ({
    page,
  }) => {
    const trigger = page.getByRole("button", { name: "背景主题与备份设置" })
    const panel = page.locator('[role="dialog"][aria-label="背景与主题"]')
    const dock = (await trigger.boundingBox())!
    const x = dock.x + dock.width / 2
    const y = dock.y + dock.height / 2
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await trigger.click()
    await expect(panel).toHaveAttribute("data-state", "open")
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
    try {
      await page.clock.runFor(700)
      const close = (await panel
        .getByRole("button", { name: "收起主题面板" })
        .boundingBox())!
      await page.mouse.click(
        close.x + close.width / 2,
        close.y + close.height / 2
      )
      await page.clock.runFor(496)
      await expect(panel).toHaveAttribute("data-state", "closed")
      const nearDock = (await panel.boundingBox())!
      expect(Math.abs(nearDock.width - dock.width)).toBeLessThan(1)
      expect(Math.abs(nearDock.y - dock.y)).toBeLessThan(2)

      await page.mouse.move(x, y)
      await page.mouse.down()
      // The 540 ms return finishes while the pointer is still held down.
      await page.clock.runFor(200)
      await expect(
        page.locator('[aria-label="背景与主题"][data-state="open"]')
      ).toHaveCount(0)
      if (dragOutside) await page.mouse.move(x, y + 110, { steps: 3 })
      await page.mouse.up()

      await page.clock.runFor(750)
      if (dragOutside) {
        await expect(panel).toHaveCount(0)
        await expect(trigger).toHaveCSS("opacity", "1")
        // A canceled press cannot leave a hidden capture over the real button.
        await page.mouse.click(x, y)
      }
      await expect(panel).toHaveAttribute("data-state", "open")
    } finally {
      await page.clock.resume()
    }
  })
}

test("保存后长按返回入口不会再次打开已提交的书签", async ({ page }) => {
  await page.locator('[data-tab-id="grp-daily"]').click()
  const opener = page.getByRole("button", { name: "添加书签", exact: true })
  const dock = (await opener.boundingBox())!
  await opener.click()
  const dialog = page.locator('[role="dialog"][aria-label="添加书签"]')
  await dialog.getByLabel("网址").fill("https://github.com/example")
  const submit = (await dialog.getByRole("button", { name: "添加书签" }).boundingBox())!
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    await page.mouse.click(submit.x + submit.width / 2, submit.y + submit.height / 2)
    await page.clock.runFor(192)
    await expect(dialog).toHaveAttribute("data-state", "closed")
    await page.mouse.move(dock.x + dock.width / 2, dock.y + dock.height / 2)
    await page.mouse.down()
    await page.clock.runFor(640)
    await expect(dialog).toHaveCount(1)
    await page.mouse.up()
    await page.clock.runFor(160)
    await expect(dialog).toHaveCount(0)
    await expect(opener).toHaveCSS("opacity", "1")
  } finally {
    await page.clock.resume()
  }
})

test("the destination group tab switches immediately while the saved bookmark editor returns to it", async ({
  page,
}) => {
  await page.locator('[data-tab-id="grp-daily"]').click()
  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.getByRole("button", { name: "编辑 GitHub", exact: true }).click()
  const editor = page.locator('[role="dialog"][aria-label="编辑书签"]')
  const destination = page.locator('[data-tab-id="grp-ai"]')
  await editor.getByRole("combobox", { name: /所属分组/ }).click()
  await editor.getByRole("option", { name: "AI 与效率" }).click()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  try {
    const save = (await editor
      .getByRole("button", { name: "保存修改" })
      .boundingBox())!
    await page.mouse.click(save.x + save.width / 2, save.y + save.height / 2)
    await page.clock.runFor(224)
    await expect(editor).toHaveAttribute("data-state", "closed")
    await expect(destination).toHaveAttribute("aria-selected", "false")
    const tab = (await destination.boundingBox())!
    await page.mouse.click(tab.x + tab.width / 2, tab.y + tab.height / 2)
    await expect(destination).toHaveAttribute("aria-selected", "true", {
      timeout: 1200,
    })
    await page.clock.runFor(750)
    await expect(editor).toHaveCount(0)
    await expect(destination).toHaveAttribute("aria-selected", "true")
  } finally {
    await page.clock.resume()
  }
})
