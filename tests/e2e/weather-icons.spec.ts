import { expect, test } from "@playwright/test"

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
})
