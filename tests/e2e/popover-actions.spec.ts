import { expect, test, type Locator, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

async function openPage(page: Page, mode: "dark" | "light") {
  await page.addInitScript(
    ({ keys, theme }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
    },
    {
      keys: STORAGE_KEYS,
      theme: {
        ...DEFAULT_THEME,
        mode,
        modePreference: mode,
        backgroundType: "dot-grid",
        auroraPaused: true,
      },
    }
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
}

function material(action: Locator) {
  return action.evaluate((el) => {
    const card = getComputedStyle(el.closest("[data-glass-action-frame]")!)
    return [
      card.backgroundColor,
      card.backgroundImage,
      card.borderRadius,
      card.boxShadow,
      card.getPropertyValue("--spotlight-card-border").trim(),
    ]
  })
}

function iconStyle(icon: Locator) {
  return icon.evaluate((el) => {
    const css = getComputedStyle(el)
    return [
      css.backgroundColor,
      css.color,
      css.width,
      css.height,
      css.borderRadius,
    ]
  })
}

for (const mode of ["dark", "light"] as const) {
  test(`popover backup and reset actions retain their distinct roles in ${mode} mode`, async ({
    page,
  }) => {
    await openPage(page, mode)
    await page.getByRole("button", { name: "背景主题与备份设置" }).click()
    const settings = page.getByRole("dialog", { name: "背景与主题" })
    const output = settings.getByRole("button", {
      name: "导出备份",
      exact: true,
    })
    const input = settings.getByRole("button", {
      name: "导入备份",
      exact: true,
    })
    const reset = settings.getByRole("button", { name: "恢复默认书签与设置" })
    const close = settings.getByRole("button", { name: "收起主题面板" })
    await expect(output).toBeVisible()
    await expect(output).toHaveCSS("height", "32px")
    expect(await material(output)).toEqual(await material(input))
    const secondary = await material(output)
    await page.mouse.move(1, 1)
    // The entry point opens a confirmation dialog. Its resting surface stays
    // clear, including any outer frame that could otherwise paint a rim.
    await expect(reset).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(reset).toHaveCSS("background-image", "none")
    await expect(reset).toHaveCSS("border-width", "0px")
    await expect(reset).toHaveCSS("box-shadow", "none")
    expect(
      await reset.evaluate(
        (el) => el.closest("[data-glass-action-frame]") === null
      )
    ).toBe(true)
    const resting = await iconStyle(close)
    const defaultColor = await reset.evaluate(
      (el) => getComputedStyle(el).color
    )
    await reset.hover()
    await expect
      .poll(() => reset.evaluate((el) => getComputedStyle(el).color))
      .not.toBe(defaultColor)
    await page.mouse.move(1, 1)
    await input.focus()
    await page.keyboard.press("Tab")
    await expect(reset).toBeFocused()
    // The original text button keeps the browser's native keyboard focus ring.
    await expect(reset).not.toHaveCSS("outline-style", /^(none|hidden)$/)
    await expect(reset).not.toHaveCSS("outline-width", "0px")
    await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog", { name: "确认恢复默认设置" })
    const confirm = dialog.getByRole("button", { name: "确认重置" })
    const cancel = dialog.getByRole("button", { name: "取消" })
    await expect(confirm).toBeVisible()
    await expect(confirm).toHaveCSS("height", "36px")
    await expect(confirm.locator("..")).toHaveAttribute(
      "data-glass-action-frame",
      "destructive"
    )
    const danger = await material(confirm)
    expect(danger[0]).not.toEqual(secondary[0])
    expect(danger[3]).not.toBe("none")
    expect(danger[4]).not.toEqual(secondary[4])
    expect(await material(cancel)).toEqual(secondary)
    const dialogClose = dialog.getByRole("button", { name: "关闭弹窗" })
    expect(await iconStyle(dialogClose)).toEqual(resting)
    await dialogClose.hover()
    await expect.poll(() => iconStyle(dialogClose)).not.toEqual(resting)
    await cancel.click()
    await expect(dialog).toHaveCount(0)
    await expect(settings).toBeVisible()
    await close.click()
    await expect(settings).toHaveCount(0)
  })
}

test("group, appearance and weather popovers use the shared action roles", async ({
  page,
}) => {
  await openPage(page, "dark")
  await page.getByRole("button", { name: "分组管理", exact: true }).click()
  const groups = page.getByRole("dialog", { name: "分组排序与管理" })
  const create = groups.getByRole("button", { name: "新建", exact: true })
  await expect(create.locator("..")).toHaveAttribute(
    "data-glass-action-frame",
    "secondary"
  )
  const edit = groups.getByRole("button", { name: /编辑分组/ }).first()
  const remove = groups.getByRole("button", { name: /删除分组/ }).first()
  await expect(remove).toHaveCSS(
    "color",
    await edit.evaluate((el) => getComputedStyle(el).color)
  )
  await expect(remove).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  // Row actions share card controls, not the round glass toolbar buttons.
  // Verify the destructive state the user sees, including the return to rest.
  const dangerColor = await remove.evaluate((el) => {
    const probe = document.createElement("span")
    probe.style.color = "var(--destructive)"
    el.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  await expect(remove).not.toHaveCSS("color", dangerColor)
  await remove.hover()
  await expect(remove).toHaveCSS("color", dangerColor)
  await create.hover()
  await expect(remove).toHaveCSS(
    "color",
    await edit.evaluate((el) => getComputedStyle(el).color)
  )
  await create.click()
  const form = page.getByRole("dialog", { name: "新建书签分组" })
  await expect(form).toBeVisible()
  await form.getByRole("button", { name: "取消", exact: true }).click()
  await expect(form).toHaveCount(0)
  await expect(groups).toBeVisible()
  const close = groups.getByRole("button", { name: "收起分组管理" })
  const base = await iconStyle(close)
  await close.click()
  await page.getByRole("button", { name: "切换外观模式" }).click()
  const modeClose = page.getByRole("button", { name: "收起外观模式面板" })
  await expect(modeClose).toBeVisible()
  expect(await iconStyle(modeClose)).toEqual(base)
  await modeClose.click()
  await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
  const weatherClose = page.getByRole("button", { name: "收起天气卡片" })
  await expect(weatherClose).toBeVisible()
  expect(await iconStyle(weatherClose)).toEqual(base)
  await expect(
    page.getByRole("button", { name: "定位当前位置" })
  ).toHaveAttribute("data-glass-icon", "secondary")
  await weatherClose.click()
})
