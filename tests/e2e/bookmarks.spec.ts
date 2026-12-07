import { expect, test, type Page } from "@playwright/test"

async function editBookmarks(page: Page) {
  await page.getByRole("button", { name: "分组与书签管理" }).click()
  const editSwitch = page.getByRole("switch", { name: "编辑卡片布局" })
  await editSwitch.click()
  await expect(editSwitch).toBeChecked()
  await page.getByRole("button", { name: "收起分组管理" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

test("Enter follows the focused bookmark without starting a drag", async ({
  context,
  page,
}) => {
  await context.route("https://github.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<title>GitHub fixture</title>",
    })
  )
  await page.goto("/")
  const link = page.locator('[data-bm-card-id="bm-github"] a')
  await expect(link).toHaveAttribute("href", /^https:\/\/github\.com\/?$/)
  await link.focus()
  const newPage = context.waitForEvent("page")
  await page.keyboard.press("Enter")
  const opened = await newPage
  await expect(opened).toHaveURL(/^https:\/\/github\.com\/?$/)
  await expect(page.getByRole("button", { name: "完成书签编辑" })).toHaveCount(
    0
  )
  await opened.close()
})

test("desktop editing keeps four columns and saves horizontal reordering", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 935 })
  await page.goto("/")
  const grid = page.locator("[data-bookmark-grid]")
  const cards = grid.locator("[data-bm-card-id]")
  const columns = () =>
    grid.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length
    )
  const order = () =>
    cards.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-bm-card-id"))
    )
  const positions = () =>
    grid.evaluate((el) => {
      const origin = el.getBoundingClientRect()
      return Array.from(el.children, (card) => {
        const box = card.getBoundingClientRect()
        return [Math.round(box.x - origin.x), Math.round(box.y - origin.y)]
      })
    })
  await expect(cards).toHaveCount(12)
  await expect.poll(columns).toBe(4)
  const original = await order()
  const originalPositions = await positions()

  await editBookmarks(page)
  await expect.poll(columns).toBe(4)
  await expect.poll(order).toEqual(original)
  await expect.poll(positions).toEqual(originalPositions)
  const github = grid.locator('[data-bm-card-id="bm-github"]')
  const handle = github.getByRole("button", { name: "调整 GitHub 的顺序" })
  for (const name of ["编辑 GitHub", "删除 GitHub"]) {
    await github
      .getByRole("button", { name, exact: true })
      .click({ trial: true })
  }
  const overflowing = await cards.evaluateAll((els) =>
    els
      .filter((el) => {
        const card = el.getBoundingClientRect()
        return Array.from(el.querySelectorAll("button")).some((button) => {
          const box = button.getBoundingClientRect()
          return (
            box.left < card.left - 1 ||
            box.right > card.right + 1 ||
            box.top < card.top - 1 ||
            box.bottom > card.bottom + 1
          )
        })
      })
      .map((el) => el.getAttribute("data-bm-card-id"))
  )
  expect(overflowing).toEqual([])

  // Exercise the enlarged drag preview with motion enabled.
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await handle.focus()
  await page.keyboard.press("Space")
  await expect(handle).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("ArrowRight")
  await expect(
    page
      .locator('[aria-live="assertive"]')
      .filter({ hasText: "over droppable area bm-vercel" })
  ).toHaveCount(1)
  await page.keyboard.press("Space")
  const reordered = [original[1], original[0], ...original.slice(2)]
  await expect.poll(order).toEqual(reordered)
  await page.reload()
  await expect.poll(order).toEqual(reordered)
})

test.describe("phone bookmarks", () => {
  test.use({
    viewport: { width: 320, height: 720 },
    hasTouch: true,
    isMobile: true,
  })

  test("narrow layout fits names and edit rows have separate keyboard-operable controls", async ({
    page,
  }) => {
    await page.goto("/")
    const grid = page.locator("[data-bookmark-grid]")
    const cards = grid.locator("[data-bm-card-id]")
    await expect(cards).toHaveCount(12)
    await expect
      .poll(() =>
        grid.evaluate(
          (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length
        )
      )
      .toBe(3)
    const name = grid.getByText("DeepSeek", { exact: true })
    expect(await name.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBe(
      true
    )
    await editBookmarks(page)
    const handle = grid.getByRole("button", {
      name: "调整 GitHub 的顺序",
      exact: true,
    })
    await expect(grid.getByRole("link")).toHaveCount(0)
    const edit = await grid
      .getByRole("button", { name: "编辑 GitHub", exact: true })
      .boundingBox()
    const remove = await grid
      .getByRole("button", { name: "删除 GitHub", exact: true })
      .boundingBox()
    expect(edit?.width).toBeGreaterThanOrEqual(44)
    expect(remove?.height).toBeGreaterThanOrEqual(44)
    expect(remove!.x - edit!.x - edit!.width).toBeGreaterThanOrEqual(4)

    await handle.focus()
    await page.keyboard.press("Space")
    await expect(handle).toHaveAttribute("aria-pressed", "true")
    await page.keyboard.press("ArrowDown")
    await expect(
      page
        .locator('[aria-live="assertive"]')
        .filter({ hasText: "over droppable area bm-vercel" })
    ).toHaveCount(1)
    await page.keyboard.press("Space")
    await expect(cards.nth(1)).toHaveAttribute("data-bm-card-id", "bm-github")
    await handle.focus()
    await page.keyboard.press("Escape")
    await expect(grid.locator('[data-bm-card-id="bm-github"] a')).toBeFocused()
    await page.reload()
    await expect(cards.nth(1)).toHaveAttribute("data-bm-card-id", "bm-github")
  })

  test("touch can enter edit mode by holding a card and scroll its body afterwards", async ({
    browserName,
    context,
    page,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Dispatch real touch movement using Chromium's DevTools protocol"
    )
    await page.goto("/")
    await page.getByRole("button", { name: /展开全部/ }).click()
    const cards = page.locator("[data-bm-card-id]")
    await expect(cards).toHaveCount(40)
    const cdp = await context.newCDPSession(page)
    const send = (
      type: "touchStart" | "touchMove" | "touchEnd",
      x = 0,
      y = 0
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      })
    const card = cards.nth(7)
    await card.scrollIntoViewIfNeeded()
    const firstBox = (await card.boundingBox())!
    await send(
      "touchStart",
      firstBox.x + firstBox.width / 2,
      firstBox.y + firstBox.height / 2
    )
    await expect(card).toHaveAttribute("data-editing", "true")
    await send("touchEnd")
    const scrollable = page.locator("[data-overlayscrollbars-viewport]").first()
    const position = () => scrollable.evaluate((el) => el.scrollTop)
    const body = card.locator("span.truncate")
    await body.scrollIntoViewIfNeeded()
    const box = (await body.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const start = await position()
    await send("touchStart", x, y)
    for (let i = 1; i <= 8; i++) {
      await send("touchMove", x, y - 12 * i)
      await page.evaluate(
        () => new Promise<void>((done) => requestAnimationFrame(() => done()))
      )
    }
    await send("touchEnd")
    await expect.poll(position).toBeGreaterThan(start + 30)
  })
})
