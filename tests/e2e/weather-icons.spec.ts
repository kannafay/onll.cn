import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, DEFAULT_WEATHER_CITY, STORAGE_KEYS } from "../../src/data/presets"

for (const [width, height, mode] of [
  [320, 568, "light"],
  [667, 375, "light"],
  [1366, 768, "dark"],
] as const) {
  test(`天气来源与许可可访问，城市和风速在 ${width}px 下完整显示`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.route("https://api.open-meteo.com/**", (route) => route.abort())
    await page.addInitScript(({ keys, theme, city }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
      localStorage.setItem(keys.weatherCache, JSON.stringify({
        city, temperature: 11, apparentTemperature: 9, humidity: 93,
        windSpeed: 118, weatherCode: 51, isDay: false, fetchedAt: Date.now(),
        daily: [[10, 13], [6, 10], [5, 5]].map(([tempMin, tempMax], index) => ({
          date: `2026-12-${12 + index}`, weatherCode: 51, tempMax, tempMin,
        })),
      }))
    }, {
      keys: STORAGE_KEYS,
      theme: { ...DEFAULT_THEME, mode, modePreference: mode, backgroundType: "dot-grid" },
      city: DEFAULT_WEATHER_CITY,
    })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    const trigger = page.getByRole("button", { name: "查看 上海 天气详情" })
    const source = page.getByRole("link", { name: /Open-Meteo/ })
    await expect(source).toHaveAttribute("href", "https://open-meteo.com/")
    await expect(source).toBeInViewport({ ratio: 1 })
    const city = trigger.getByText("上海", { exact: true })
    expect(await city.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBe(true)
    await trigger.click()
    const panel = page.getByRole("dialog", { name: "上海 天气详情" })
    await expect(panel.getByRole("button", { name: /^切换城市/ })).toHaveCount(1)
    await expect(panel).not.toContainText("上海市")
    await expect(panel).toContainText("体感 9°C")
    await expect(panel).toContainText(/\d{2}:\d{2} 更新/)
    await expect(panel.getByText("118 km/h")).toHaveCSS("white-space", "nowrap")
    const forecast = panel.getByRole("list", { name: "天气预报" })
    const rows = forecast.getByRole("listitem")
    await expect(rows).toHaveCount(3)
    await expect(rows.first().locator("svg")).toHaveCSS("height", "16px")
    const ranges = await rows.evaluateAll((items) => items.map((item) => {
      const bar = item.querySelector('span[aria-hidden="true"] > span')!.getBoundingClientRect()
      return { start: bar.left, end: bar.right, width: bar.width }
    }))
    expect(ranges[0].start).toBeGreaterThan(ranges[1].start)
    expect(ranges[0].end).toBeGreaterThan(ranges[1].end)
    expect(ranges[2].width).toBeGreaterThan(0)
    expect(ranges[2].width).toBeLessThan(ranges[1].width)
    const provider = panel.getByRole("link", { name: /Open-Meteo/ })
    const license = panel.getByRole("link", { name: /CC BY 4.0/ })
    await expect(provider).toHaveAttribute("href", "https://open-meteo.com/")
    await expect(license).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/")
    const bounds = (await panel.boundingBox())!
    const sourceBox = (await provider.boundingBox())!
    const listBox = (await forecast.boundingBox())!
    expect(sourceBox.height).toBeGreaterThanOrEqual(32)
    expect(sourceBox.y - (listBox.y + listBox.height)).toBeLessThanOrEqual(6)
    expect(bounds.y + bounds.height - sourceBox.y - sourceBox.height).toBeLessThanOrEqual(10)
    for (const link of [provider, license]) {
      await expect(link).toBeInViewport({ ratio: 1 })
      await expect(link).toHaveAttribute("target", "_blank")
      await expect(link).toHaveAttribute("rel", /noopener/)
    }
    await license.focus()
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(source).toBeVisible()
    await expect(trigger).toBeFocused()
  })
}

test("the city picker keeps the location icon aligned through geolocation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(
          success: PositionCallback,
          failure: PositionErrorCallback
        ) {
          window.addEventListener(
            "finish-test-location",
            ((event: CustomEvent<boolean>) => {
              if (event.detail)
                success({
                  coords: { latitude: 31.23, longitude: 121.47 },
                } as GeolocationPosition)
              else
                failure({
                  code: 1,
                  message: "Denied",
                } as GeolocationPositionError)
            }) as EventListener,
            { once: true }
          )
        },
      },
    })
  })
  await page.route("https://api.open-meteo.com/**", (route) => route.abort())
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
  const chooseCity = page.getByRole("button", { name: /^切换城市/ })
  const locate = page.getByRole("button", { name: "定位当前", exact: true })
  const back = page.getByRole("button", { name: "返回天气" })
  const icon = locate.locator("svg")

  await chooseCity.click()
  await expect(back.locator("svg")).toHaveCSS("width", "14px")
  const measure = () =>
    locate.evaluate((button) => {
      const box = button.getBoundingClientRect()
      const css = getComputedStyle(button.querySelector("svg")!)
      return [css.width, css.height, box.width, box.height]
    })
  const idle = await measure()
  expect(idle.slice(0, 2)).toEqual(["14px", "14px"])
  await locate.click()
  await expect(locate).toBeDisabled()
  await expect(icon).toHaveClass(/animate-spin/)
  expect(await measure()).toEqual(idle)
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("finish-test-location", { detail: false })
    )
  )
  await expect(locate).toBeEnabled()
  await expect(icon).not.toHaveClass(/animate-spin/)
  await expect(page.getByRole("alert")).toContainText("定位权限")
  await page.getByRole("textbox", { name: "搜索城市或省份" }).fill("北京")
  await expect(page.getByRole("alert")).toHaveCount(0)
  expect(await measure()).toEqual(idle)
  await locate.click()
  await expect(locate).toBeDisabled()
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("finish-test-location", { detail: true })
    )
  )
  await expect(chooseCity).toContainText("上海")
  await chooseCity.click()
  await expect(locate).toBeEnabled()
  expect(await measure()).toEqual(idle)
  await locate.click()
  await page.getByRole("button", { name: "北京", exact: true }).click()
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("finish-test-location", { detail: true }))
  )
  await expect(chooseCity).toContainText("北京")
})

test("窄屏可直接浏览所有热门城市和地区，切换后显示所属省份", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.route("https://api.open-meteo.com/**", (route) => route.abort())
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
  await page.getByRole("button", { name: /^切换城市/ }).click()
  const dialog = page.getByRole("dialog", { name: /天气详情/ })
  const popular = dialog.getByRole("group", { name: "热门城市" })
  await expect(popular.getByRole("button")).toHaveCount(12)
  await expect(popular).toBeInViewport({ ratio: 1 })
  await expect(popular.getByRole("button", { name: "上海" })).toHaveAttribute("aria-pressed", "true")
  await dialog.getByRole("button", { name: "展开全部地区" }).click()
  const regions = dialog.getByRole("group", { name: "选择地区" })
  await expect(regions.getByRole("button")).toHaveCount(21)
  await expect(regions).toBeInViewport({ ratio: 1 })
  await expect(regions.getByRole("button", { name: "华北与西北" })).toBeInViewport({ ratio: 1 })
  await regions.getByRole("button", { name: "西南", exact: true }).click()
  const southwest = dialog.getByRole("group", { name: "西南" })
  await expect(southwest.getByRole("button")).toHaveCount(5)
  await expect(southwest.getByRole("button", { name: /大理/ })).toContainText("云南省")
  await southwest.getByRole("button", { name: /拉萨/ }).click()
  await expect(page.getByRole("button", { name: /^切换城市/ })).toContainText("拉萨")
})

test("城市搜索支持键盘选取、输入法和逐层返回", async ({ page }) => {
  await page.route("https://api.open-meteo.com/**", (route) => route.abort())
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
  const change = page.getByRole("button", { name: /^切换城市/ })
  const search = page.getByRole("textbox", { name: "搜索城市或省份" })
  await change.click()
  await search.fill("云南")
  await expect(page.getByRole("status").filter({ hasText: "3 个结果" })).toBeVisible()
  await search.dispatchEvent("keydown", { key: "Enter", isComposing: true })
  await expect(search).toHaveValue("云南")
  const regions = page.getByRole("button", { name: "展开全部地区" })
  await regions.click()
  await page.keyboard.press("Escape")
  await expect(regions).toBeFocused()
  await expect(search).toHaveValue("云南")
  await page.keyboard.press("Escape")
  await expect(search).toHaveValue("")
  await expect(search).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(change).toBeFocused()
  await change.click()
  await search.fill("云南")
  await search.press("ArrowDown")
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("button", { name: /大理/ })).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(change).toContainText("大理")
  await change.click()
  await search.fill("不存在的城市")
  await expect(page.getByText("未找到匹配城市")).toBeVisible()
  await page.getByRole("button", { name: "清空筛选" }).click()
  await expect(search).toBeFocused()
  await search.fill("北京")
  await search.press("Enter")
  await expect(change).toContainText("北京")
})
