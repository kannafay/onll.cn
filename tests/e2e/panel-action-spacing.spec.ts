import { expect, test, type Locator } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

// Compare the visible surfaces. Labelled actions paint their outer glass frame,
// whereas an icon button paints its own circular background.
async function surface(button: Locator) {
  return button.evaluate((element) => {
    const rect = (
      element.closest("[data-glass-action-frame]") ?? element
    ).getBoundingClientRect()
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
    }
  })
}

async function checkRow(actions: Locator[], gap: number) {
  await expect
    .poll(async () => {
      const boxes = await Promise.all(actions.map(surface))
      return boxes.slice(1).every((box, i) => {
        const prev = boxes[i]
        return (
          Math.abs(box.left - prev.right - gap) < 0.5 &&
          Math.abs((box.top + box.bottom - prev.top - prev.bottom) / 2) < 0.5
        )
      })
    })
    .toBe(true)
}

for (const width of [320, 1366]) {
  test(`天气和其他面板的相邻操作保持等距 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(
      ({ key, theme }) => {
        localStorage.setItem(
          key,
          JSON.stringify({
            ...theme,
            mode: "light",
            modePreference: "light",
            auroraPaused: true,
          })
        )
      },
      { key: STORAGE_KEYS.theme, theme: DEFAULT_THEME }
    )
    await page.route("https://api.open-meteo.com/**", (route) => route.abort())
    await page.goto("/", { waitUntil: "domcontentloaded" })

    await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: true })
    const closeWeather = button("收起天气卡片")
    const weather = [button("定位当前位置"), button("刷新天气"), closeWeather]
    await checkRow(weather, 6)
    for (const icon of weather) {
      await expect(icon).toHaveCSS("width", "32px")
      await expect(icon).toHaveCSS("height", "32px")
    }
    await page.getByRole("button", { name: /^切换城市/ }).click()
    await expect(button("返回天气")).toBeVisible()
    await expect(closeWeather).toHaveCount(1)
    await checkRow([button("定位当前"), closeWeather], 6)
    await closeWeather.click()

    await button("背景主题与备份设置").click()
    await checkRow([button(/已暂停，恢复背景流动/), button("收起主题面板")], 6)
    await checkRow([button("导出备份"), button("导入备份")], 6)
    await button("恢复默认书签与设置").click()
    const confirm = page.getByRole("dialog", { name: "确认恢复默认设置" })
    await checkRow(
      [
        confirm.getByRole("button", { name: "取消" }),
        confirm.getByRole("button", { name: "确认重置" }),
      ],
      8
    )
    await confirm.getByRole("button", { name: "取消" }).click()
    await button("收起主题面板").click()

    if (width === 320) await button("全部分组与书签操作").click()
    await button("分组管理").click()
    const group = page.getByRole("dialog", { name: "分组排序与管理" })
    await checkRow(
      [
        group.getByRole("button", { name: "新建", exact: true }),
        group.getByRole("button", { name: "收起分组管理" }),
      ],
      6
    )
    await group.getByRole("button", { name: "收起分组管理" }).click()

    await button("打开便签待办").click()
    await page.getByRole("tab", { name: /随手便签/ }).click()
    await checkRow([button("复制便签内容"), button("删除便签")], 6)
  })
}
