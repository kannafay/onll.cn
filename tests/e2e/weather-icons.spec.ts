import { expect, test } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

for (const [width, height, mode] of [
  [320, 568, "light"],
  [667, 375, "light"],
  [1366, 768, "dark"],
] as const) {
  test(`五天天气预报、城市、风速和来源在 ${width}px 下完整显示`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const weather = Promise.withResolvers<void>()
    let requestedDays: string | null = null
    await page.route("https://api.open-meteo.com/**", async (route) => {
      requestedDays = new URL(route.request().url()).searchParams.get("forecast_days")
      await weather.promise
      await route.fulfill({ json: {
        current: {
          temperature_2m: 11, apparent_temperature: 9, relative_humidity_2m: 93,
          wind_speed_10m: 118, weather_code: 51, is_day: 0,
        },
        daily: {
          time: ["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"],
          weather_code: [51, 51, 51, 95, 0],
          temperature_2m_min: [10, 6, 5, 2, 7],
          temperature_2m_max: [13, 10, 5, 8, 16],
        },
      } })
    })
    await page.addInitScript(({ keys, theme }) => {
      localStorage.setItem(keys.theme, JSON.stringify(theme))
    }, {
      keys: STORAGE_KEYS,
      theme: { ...DEFAULT_THEME, mode, modePreference: mode, backgroundType: "dot-grid" },
    })
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await expect(page).toHaveTitle("极光起始页")
    const trigger = page.getByRole("button", { name: "查看 上海 天气详情" })
    const source = page.getByRole("link", { name: /Open-Meteo/ })
    await expect(source).toHaveAttribute("href", "https://open-meteo.com/")
    await expect(source).toBeInViewport({ ratio: 1 })
    const repo = page.getByRole("link", { name: "ONLL 的 GitHub 仓库" })
    await expect(repo).toBeInViewport({ ratio: 1 })
    await expect(repo).toHaveText("")
    await expect(repo).toHaveCSS("width", "36px")
    await expect(repo.locator("svg")).toBeVisible()
    const beforeWeather = await source.boundingBox()
    weather.resolve()
    await expect(trigger).toContainText("11°C")
    expect(requestedDays).toBe("5")
    expect(await source.boundingBox()).toEqual(beforeWeather)
    const settings = page.getByRole("button", { name: "背景主题与备份设置" })
    const settingsBox = (await settings.boundingBox())!
    const repoBox = (await repo.boundingBox())!
    const gap = repoBox.x - settingsBox.x - settingsBox.width
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThanOrEqual(8)
    expect(repoBox.y).toBeCloseTo(settingsBox.y, 0)
    await repo.click({ trial: true })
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
    await expect(rows).toHaveCount(5)
    await expect(rows.nth(3)).toContainText(/周二.*雷阵雨.*2°.*8°/)
    await expect(rows.nth(4)).toContainText(/周三.*晴朗.*7°.*16°/)
    await expect(forecast).toBeInViewport({ ratio: 1 })
    await expect(rows.first().locator("svg")).toHaveCSS("height", "16px")
    const ranges = await rows.evaluateAll((items) => items.map((item) => {
      const bar = item.querySelector('span[aria-hidden="true"] > span')!.getBoundingClientRect()
      return { start: bar.left, end: bar.right, width: bar.width }
    }))
    expect(ranges[0].start).toBeGreaterThan(ranges[1].start)
    expect(ranges[0].end).toBeGreaterThan(ranges[1].end)
    expect(ranges[2].width).toBeGreaterThan(0)
    expect(ranges[2].width).toBeLessThan(ranges[1].width)
    expect(ranges[3].start).toBeLessThan(ranges[2].start)
    expect(ranges[4].end).toBeGreaterThan(ranges[0].end)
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

test("热门城市按四列三行紧凑排列，高亮贴合名称，整格仍可点击", async ({ page }) => {
  await page.route("https://api.open-meteo.com/**", (route) => route.abort())
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: /^查看 .* 天气详情$/ }).click()
  const change = page.getByRole("button", { name: /^切换城市/ })
  const dialog = page.getByRole("dialog", { name: /天气详情/ })
  const height = () => dialog.evaluate((el) => el.offsetHeight)
  await expect(change).toBeVisible()
  const forecastHeight = await height()
  await change.click()
  const cities = page.getByRole("group", { name: "热门城市" })
  await expect(cities).toBeInViewport({ ratio: 1 })
  const grid = await cities.getByRole("button").evaluateAll((buttons) => ({
    columns: new Set(buttons.map((b) => b.getBoundingClientRect().left)).size,
    rows: new Set(buttons.map((b) => b.getBoundingClientRect().top)).size,
  }))
  expect(grid).toEqual({ columns: 4, rows: 3 })
  await expect.poll(height).toBeLessThan(forecastHeight - 40)
  const guangzhou = cities.getByRole("button", { name: "广州" })
  await guangzhou.hover()
  for (const name of ["上海", "广州"]) {
    const city = cities.getByRole("button", { name })
    await expect(city).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect
      .poll(() => city.evaluate((el) => {
        const { width, height, backgroundColor } = getComputedStyle(el, "::before")
        return { width, height, filled: backgroundColor !== "rgba(0, 0, 0, 0)" }
      }))
      .toEqual({ width: "64px", height: "32px", filled: true })
  }
  expect((await guangzhou.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await guangzhou.click({ position: { x: 3, y: 3 } })
  await expect(change).toContainText("广州")
  await expect.poll(height).toBe(forecastHeight)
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
  const shanghai = popular.getByRole("button", { name: "上海" })
  await expect(shanghai).toHaveAttribute("aria-pressed", "true")
  await shanghai.press("ArrowDown")
  const below = popular.getByRole("button", { name: "成都" })
  await expect(below).toBeFocused()
  expect(await below.evaluate((el) => getComputedStyle(el, "::before").outlineStyle)).toBe("solid")
  expect((await below.boundingBox())!.x).toBeCloseTo((await shanghai.boundingBox())!.x, 0)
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
  const dialog = page.getByRole("dialog", { name: /天气详情/ })
  await search.fill("广东")
  await expect(dialog.getByRole("button", { name: /汕头/ })).toBeInViewport({ ratio: 1 })
  const provinceHeight = await dialog.evaluate((el) => el.offsetHeight)
  await search.fill("北京")
  await expect(dialog.getByRole("status")).toHaveText("1 个结果")
  await expect.poll(() => dialog.evaluate((el) => el.offsetHeight)).toBeLessThan(provinceHeight)
  await search.press("Enter")
  await expect(change).toContainText("北京")
})
