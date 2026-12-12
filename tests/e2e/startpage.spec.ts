import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { DEFAULT_THEME, STORAGE_KEYS } from "../../src/data/presets"

// The previous release used this key to skip return visits.
const oldIntroKey = "onll:intro-seen:v1"

interface OpeningSample {
  phases: string[]
  firstOpacity: number[]
  faded: boolean[]
  finalOpacity: number[]
  reducedFrame: string | null
  clockAnimations: number
  keysAt: string[]
  clicksAt: string[]
  legacy: string | null
}

declare global {
  interface Window {
    openingSample: OpeningSample
    themeLaunch: {
      restY: number
      initialY: number | null
      animationsAtClick: number
    }
  }
}

async function observeOpening(context: BrowserContext) {
  await context.addInitScript(
    ({ keys, theme, oldIntroKey }) => {
      // Isolate the UI entrance from the wallpaper's GPU workload.
      if (!localStorage.getItem(keys.theme)) {
        localStorage.setItem(
          keys.theme,
          JSON.stringify({ ...theme, auroraPaused: true })
        )
      }
      const data: OpeningSample = (window.openingSample = {
        phases: [],
        firstOpacity: [],
        faded: [false, false, false],
        finalOpacity: [],
        reducedFrame: null,
        clockAnimations: 0,
        keysAt: [],
        clicksAt: [],
        legacy: localStorage.getItem(oldIntroKey),
      })
      // Count clock entrances so a replay without a new pending attribute is also detected.
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        if (this.matches('[data-intro="clock-digits"]')) data.clockAnimations++
        return animate.apply(this, args)
      }
      const installed = new MutationObserver(() => {
        const root = document.querySelector<HTMLElement>("[data-intro-phase]")
        if (!root) return
        installed.disconnect()
        const phase = () => root.dataset.introPhase!
        const trackPhase = () => {
          if (data.phases.at(-1) !== phase()) data.phases.push(phase())
        }
        trackPhase()
        new MutationObserver(trackPhase).observe(root, {
          attributes: true,
          attributeFilter: ["data-intro-phase"],
        })
        const preference = matchMedia("(prefers-reduced-motion: reduce)")
        preference.addEventListener("change", (event) => {
          if (event.matches)
            requestAnimationFrame(() => {
              data.reducedFrame = phase()
            })
        })
        window.addEventListener(
          "keydown",
          (e) => {
            if (e.isTrusted) data.keysAt.push(phase())
          },
          true
        )
        window.addEventListener(
          "pointerdown",
          (e) => {
            if (e.isTrusted) data.clicksAt.push(phase())
          },
          true
        )
        function sample() {
          const nodes = ["clock-digits", "search-bar", "bm-card"].map((id) =>
            root!.querySelector(`[data-intro="${id}"]`)
          )
          if (
            nodes.every(
              (node) => node && node.getBoundingClientRect().width > 0
            )
          ) {
            const values = nodes.map((node) =>
              Number(getComputedStyle(node!).opacity)
            )
            if (!data.firstOpacity.length) data.firstOpacity = values
            values.forEach((value, i) => {
              if (value > 0.001 && value < 0.999) data.faded[i] = true
            })
            if (phase() === "done") {
              data.finalOpacity = values
              return
            }
          }
          requestAnimationFrame(sample)
        }
        sample()
      })
      installed.observe(document, { childList: true, subtree: true })
    },
    { keys: STORAGE_KEYS, theme: DEFAULT_THEME, oldIntroKey }
  )
}

const intro = (page: Page) => page.locator("[data-intro-phase]")

async function expectFullEntrance(page: Page) {
  await expect
    .poll(() => page.evaluate(() => window.openingSample.finalOpacity))
    .toEqual([1, 1, 1])
  const sample = await page.evaluate(() => window.openingSample)
  expect(sample.phases).toEqual(["pending", "done"])
  expect(sample.faded).toEqual([true, true, true])
  expect(sample.clockAnimations).toBeGreaterThan(0)
  return sample
}

test("搜索框保留原生 Tab 顺序，切换引擎后可继续输入", async ({ page }) => {
  await page.goto("/")
  const form = page.getByRole("search", { name: "站外搜索" })
  const input = form.getByRole("textbox")
  const engine = form.getByRole("button", { name: /切换搜索引擎/ })
  await expect(input).toBeVisible()
  await page.keyboard.press("/")
  await expect(input).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(
    form.getByRole("button", { name: "打开 Google 首页" })
  ).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(input).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(engine).toBeFocused()
  await expect(engine).toHaveAccessibleName(/Google/)
  await page.keyboard.press("Enter")
  const menu = page.getByRole("dialog", { name: "切换搜索引擎" })
  await menu.getByRole("button", { name: "Bing" }).click()
  await expect(menu).toHaveCount(0)
  await expect(input).toBeFocused()
  await expect(engine).toHaveAccessibleName(/Bing/)
  await page.keyboard.type("example.com")
  await expect(form.getByRole("button", { name: "直接访问网址" })).toBeVisible()
})

test("空白搜索提交打开当前引擎首页，关键词和网址分别提交", async ({ page }) => {
  await page.addInitScript(() => {
    window.open = (url, target, features) => {
      const calls = JSON.parse(sessionStorage.getItem("test-search-opens") ?? "[]")
      calls.push([String(url), target, features])
      sessionStorage.setItem("test-search-opens", JSON.stringify(calls))
      return null
    }
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const form = page.getByRole("search", { name: "站外搜索" })
  const input = form.getByRole("textbox")
  await form.getByRole("button", { name: /切换搜索引擎/ }).click()
  const menu = page.getByRole("dialog", { name: "切换搜索引擎" })
  await menu.getByRole("button", { name: "Bilibili" }).click()
  const homepage = form.getByRole("button", { name: "打开 Bilibili 首页" })
  await expect(homepage).toBeVisible()
  await input.press("Enter")
  await input.fill("   ")
  await homepage.click()
  await input.fill("视频 测试")
  await input.press("Enter")
  await input.fill("example.com")
  await form.getByRole("button", { name: "直接访问网址" }).click()

  const calls = await page.evaluate(() => JSON.parse(sessionStorage.getItem("test-search-opens")!))
  expect(calls).toEqual([
    "https://www.bilibili.com/",
    "https://www.bilibili.com/",
    `https://search.bilibili.com/all?keyword=${encodeURIComponent("视频 测试")}`,
    "https://example.com",
  ].map((url) => [url, "_blank", "noopener,noreferrer"]))
  await expect(page.getByRole("dialog", { name: "全局命令面板" })).toHaveCount(0)
})

test("首页与命令面板区分域名、端口和数值关键词，回车遵循选中项", async ({ page }) => {
  await page.addInitScript(() => {
    window.open = url => {
      sessionStorage.setItem("opened-url", String(url))
      return null
    }
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const input = page.getByRole("search").getByRole("textbox")
  const opened = () => page.evaluate(() => sessionStorage.getItem("opened-url"))
  for (const [query, expected] of [
    ["example.com?q=1", "https://example.com?q=1"],
    ["example.com:8080#intro", "https://example.com:8080#intro"],
    ["localhost:5173", "http://localhost:5173"],
    ["127.0.0.1:5173", "http://127.0.0.1:5173"],
    ["http://example.org:3000/", "http://example.org:3000/"],
    ["3.14", "https://www.google.com/search?q=3.14"],
    ["v1.2", "https://www.google.com/search?q=v1.2"],
  ]) {
    await input.fill(query)
    await input.press("Enter")
    expect(await opened()).toBe(expected)
  }
  await input.press("Control+k")
  const command = page.getByRole("dialog", { name: "全局命令面板" })
  const search = command.getByRole("combobox")
  await search.fill("3.14")
  await expect(command.getByText(/直接访问 3/)).toHaveCount(0)
  await search.fill("example.com?q=1")
  await expect(command.getByRole("option", { selected: true })).toContainText("直接访问")
  await expect(command.getByRole("option", { name: /使用 Google/ })).not.toContainText("Enter")
  await search.press("Enter")
  expect(await opened()).toBe("https://example.com?q=1")
})

test("可点击控件使用手形光标", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const search = page.getByRole("search", { name: "站外搜索" })
  const input = search.getByRole("textbox")
  const command = page.getByRole("button", { name: "打开命令面板" })
  for (const target of [
    search.getByRole("button", { name: /切换搜索引擎/ }),
    search.getByRole("button", { name: "打开 Google 首页" }),
    page.getByRole("tab", { name: /^常用/ }),
    page.getByRole("link", { name: /^GitHub/ }),
    command,
  ]) {
    await expect(target).toHaveCSS("cursor", "pointer")
  }
  await expect(input).toHaveCSS("cursor", /^(auto|text)$/)
  await input.fill("测试")
  await expect(search.getByRole("button", { name: "清空搜索词" })).toHaveCSS(
    "cursor",
    "pointer"
  )

  await command.click()
  const palette = page.getByRole("dialog", { name: "全局命令面板" })
  await expect(palette.getByRole("option", { name: /^GitHub/ })).toHaveCSS(
    "cursor",
    "pointer"
  )
  await page.keyboard.press("Escape")
  await expect(palette).toHaveCount(0)

  await page.getByRole("button", { name: "打开便签待办" }).click()
  const notes = page.getByRole("dialog", { name: "待办与便签" })
  const add = notes.getByRole("button", { name: "添加待办", exact: true })
  await expect(add).toBeDisabled()
  await expect(add).not.toHaveCSS("cursor", "pointer")
  await notes.getByRole("textbox", { name: "添加待办事项" }).fill("测试待办")
  await expect(add).toHaveCSS("cursor", "pointer")
  await page.keyboard.press("Escape")
  await expect(notes).toHaveCount(0)

  await page.getByRole("button", { name: "编辑书签", exact: true }).click()
  await expect(page.getByRole("button", { name: "调整 GitHub 的顺序" })).toHaveCSS(
    "cursor",
    "grab"
  )
})

test("首次、带旧标记的刷新和同一浏览器的新标签都完整播放一次入场", async ({
  context,
  page,
}) => {
  await observeOpening(context)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  expect((await expectFullEntrance(page)).legacy).toBeNull()

  // Simulate an existing user of the older one-time-only intro.
  await page.evaluate((key) => localStorage.setItem(key, "1"), oldIntroKey)
  await page.reload({ waitUntil: "domcontentloaded" })
  const reloaded = await expectFullEntrance(page)
  expect(reloaded.legacy).toBe("1")

  const next = await context.newPage()
  await next.emulateMedia({ reducedMotion: "no-preference" })
  await next.bringToFront()
  await next.goto("/", { waitUntil: "domcontentloaded" })
  expect((await expectFullEntrance(next)).legacy).toBe("1")

  await page.bringToFront()
  // Headless engines don't all emit visibilitychange on tab activation.
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  )
  const group = page.getByRole("tab", { name: /常用/ })
  await group.click()
  await expect(group).toHaveAttribute("aria-selected", "true")
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done()))
      )
  )
  const resumed = await page.evaluate(() => window.openingSample)
  expect(resumed.phases).toEqual(["pending", "done"])
  expect(resumed.clockAnimations).toBe(reloaded.clockAnimations)
})

test("入场期间按斜杠就能搜索，首个点击也会操作对应分组", async ({
  context,
  page,
}) => {
  await observeOpening(context)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/", { waitUntil: "commit" })
  const input = page.getByRole("search").getByRole("textbox")
  await input.waitFor({ state: "attached" })
  await page.keyboard.press("/")
  await page.keyboard.type("hello")
  await expect(input).toBeFocused()
  await expect(input).toHaveValue("hello")
  expect(await page.evaluate(() => window.openingSample.keysAt[0])).toBe(
    "pending"
  )
  await page.reload({ waitUntil: "commit" })
  const group = page.getByRole("tab", { name: /常用/ })
  // Click the on-screen control while its entry transform is still moving.
  const box = (await group.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(group).toHaveAttribute("aria-selected", "true")
  expect(await page.evaluate(() => window.openingSample.clicksAt[0])).toBe(
    "pending"
  )
  await expect(intro(page)).toHaveAttribute("data-intro-phase", "done")
})

for (const early of [true, false]) {
  test(`主题按钮在${early ? "入场动画创建前" : "入场进行中"}打开时单独交给弹窗`, async ({
    context,
    page,
  }) => {
    await observeOpening(context)
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.addInitScript((early) => {
      const buttonSelector = 'button[aria-label="背景主题与备份设置"]'
      const shellSelector =
        '[data-slot="morph-surface-shell"][aria-label="背景与主题"]'
      const launch = (window.themeLaunch = {
        restY: 0,
        initialY: null as number | null,
        animationsAtClick: -1,
      })
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args)
        if (this.matches(buttonSelector) && animation.id !== "independent") {
          // Hold a reproducible, visibly translated entrance frame while
          // Playwright sends a real pointer click. Natural timing is tested above.
          const timing = animation.effect!.getTiming()
          animation.pause()
          animation.currentTime =
            Number(timing.delay) + Number(timing.duration) * 0.12
        }
        if (this.matches('[data-intro="clock-digits"]'))
          animation.playbackRate = 0.1
        return animation
      }
      document.addEventListener(
        "click",
        (event) => {
          const button =
            event.target instanceof Element &&
            event.target.closest(buttonSelector)
          if (!button) return
          launch.animationsAtClick = button.getAnimations().length
          const transform = getComputedStyle(button).transform
          launch.restY =
            button.getBoundingClientRect().y -
            (transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42)
          // An unrelated WAAPI effect on exactly the same button must survive.
          button
            .animate([{ outlineOffset: "0px" }, { outlineOffset: "1px" }], {
              id: "independent",
              duration: 10000,
            })
            .pause()
        },
        true
      )
      const observer = new MutationObserver(() => {
        const button = document.querySelector<HTMLButtonElement>(buttonSelector)
        if (early && button && launch.animationsAtClick === -1) button.click()
        const shell = document.querySelector(shellSelector)
        if (shell) {
          launch.initialY = shell.getBoundingClientRect().y
          observer.disconnect()
        }
      })
      observer.observe(document, { childList: true, subtree: true })
    }, early)

    await page.goto("/", { waitUntil: "domcontentloaded" })
    const button = page.getByRole("button", { name: "背景主题与备份设置" })
    if (!early) {
      await page.waitForFunction(() =>
        document
          .querySelector('button[aria-label="背景主题与备份设置"]')
          ?.getAnimations()
          .some((a) => a.playState === "paused")
      )
      await button.click({ force: true })
    }
    const panel = page.locator(
      '[data-slot="morph-surface-shell"][aria-label="背景与主题"]'
    )
    await expect(panel).toBeVisible()
    await expect(button).toHaveCSS("opacity", "0")
    const launch = await page.evaluate(() => window.themeLaunch)
    if (early) expect(launch.animationsAtClick).toBe(0)
    else expect(launch.animationsAtClick).toBeGreaterThan(0)
    expect(Math.abs(launch.initialY! - launch.restY)).toBeLessThan(1.2)
    const remaining = await button.evaluate((el) =>
      el.getAnimations().map((a) => a.id)
    )
    expect(remaining).toContain("independent")
    expect(remaining).not.toContain("startpage-entrance")

    const clock = page.locator('[data-intro="clock-digits"]')
    await expect
      .poll(() =>
        clock.evaluate((el) =>
          el
            .getAnimations()
            .some((a) => a.playState === "running" && Number(a.currentTime) > 0)
        )
      )
      .toBe(true)
    await expect(intro(page)).toHaveAttribute("data-intro-phase", "pending")
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(button).toHaveCSS("opacity", "1")
    await clock.evaluate((el) =>
      el.getAnimations().forEach((a) => {
        a.playbackRate = 1
      })
    )
    await expect(intro(page)).toHaveAttribute("data-intro-phase", "done")
    await expect(page.locator("[data-intro-released]")).toHaveCount(0)
  })
}

test("入场中开启减少动态效果会结束动画，再关闭该偏好不会重播", async ({
  context,
  page,
}) => {
  await observeOpening(context)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/", { waitUntil: "commit" })
  await page.waitForFunction(
    () =>
      window.openingSample?.clockAnimations > 0 &&
      document.querySelector<HTMLElement>("[data-intro-phase]")?.dataset
        .introPhase === "pending"
  )
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect
    .poll(() => page.evaluate(() => window.openingSample.reducedFrame))
    .toBe("done")
  await expect(intro(page)).toHaveAttribute("data-intro-phase", "done")
  await expect
    .poll(() => page.evaluate(() => window.openingSample.finalOpacity))
    .toEqual([1, 1, 1])
  expect(
    await page
      .locator('[data-intro="clock-digits"]')
      .evaluate((el) => el.getAnimations().length)
  ).toBe(0)
  const count = await page.evaluate(() => window.openingSample.clockAnimations)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done()))
      )
  )
  const settled = await page.evaluate(() => window.openingSample)
  expect(settled.phases).toEqual(["pending", "done"])
  expect(settled.clockAnimations).toBe(count)
})

test("减少动态效果时首帧静止，两种主题下搜索框都保留毛玻璃", async ({
  context,
  page,
}) => {
  await observeOpening(context)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await expect
    .poll(() => page.evaluate(() => window.openingSample.finalOpacity))
    .toEqual([1, 1, 1])
  const sample = await page.evaluate(() => window.openingSample)
  // The HTML shell may be observed before the first rendered content.
  expect([["done"], ["pending", "done"]]).toContainEqual(sample.phases)
  expect(sample.firstOpacity).toEqual([1, 1, 1])
  expect(sample.faded).toEqual([false, false, false])
  expect(sample.clockAnimations).toBe(0)
  const search = page.locator(".glass-search")
  await expect(page.locator("[data-intro-phase]")).toHaveAttribute(
    "data-intro-phase",
    "done"
  )
  for (const mode of ["dark", "light"]) {
    if (mode === "light") {
      await page.getByRole("button", { name: "切换外观模式" }).click()
      await page.getByRole("tab", { name: "浅色", exact: true }).click()
      await page.keyboard.press("Escape")
    }
    await expect(page.locator("html")).toHaveClass(new RegExp(mode))
    await expect(search).toHaveCSS("backdrop-filter", /blur\(/)
    const toolbarTint = await page
      .locator("[data-bm-card-id]")
      .first()
      .evaluate((node) => getComputedStyle(node).backgroundColor)
    await expect(search).not.toHaveCSS("background-color", toolbarTint)
  }
})

test("横屏可以滚到备份操作，页面允许捏合缩放", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto("/")
  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute(
    "content",
    /user-scalable=no|maximum-scale=1(?:[,.]|$)/
  )
  await page.getByRole("button", { name: "背景主题与备份设置" }).click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "导入备份" }).click()
  await chooser
})
