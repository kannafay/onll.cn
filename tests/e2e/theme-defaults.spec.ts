import { expect, test, type Page } from "@playwright/test"
import { STORAGE_KEYS } from "../../src/data/presets"

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  return page.getByRole("dialog", { name: "背景与主题" })
}

test("背景播放按钮只显示一个状态标记，键盘可以暂停和继续", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const settings = await openSettings(page)
  const running = settings.getByRole("button", { name: "流动中，暂停背景流动" })
  const paused = settings.getByRole("button", { name: "已暂停，恢复背景流动" })
  await expect(running.locator('[aria-hidden="true"], svg')).toHaveCount(1)
  await running.focus()
  await page.keyboard.press("Space")
  await expect(paused).toBeFocused()
  await expect(paused.locator('[aria-hidden="true"], svg')).toHaveCount(1)
  await page.keyboard.press("Enter")
  await expect(running).toBeFocused()
})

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
  await expect(tab("微光")).toHaveAttribute("aria-selected", "true")
  await expect(tab("强烈")).toHaveAttribute("aria-selected", "true")
})
