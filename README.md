# 极光起始页

把搜索、常用书签和今天的待办放在同一页。无需注册，打开浏览器就能用。

[在线体验](https://www.onll.cn/) · [本地运行](#本地运行) · [反馈问题](https://github.com/kannafay/onll.cn/issues)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/onll-dark.jpg">
  <img src="./docs/images/onll-light.jpg" width="100%" alt="极光起始页，时钟和搜索框下方是按分组排列的书签，右上角可打开命令面板、便签和主题设置">
</picture>

## 常用操作

| 想做什么 | 怎么操作 |
| --- | --- |
| 搜索或打开网址 | 按 `/` 聚焦搜索框。点击左侧图标，可在 Google、必应、百度、GitHub、Bilibili 和 Perplexity 之间切换。 |
| 快速找到书签 | 按 `Ctrl` + `K` 打开命令面板，输入书签名。也可以在这里新建分组或切换搜索引擎。 |
| 整理书签 | 长按卡片或点击「编辑书签」，拖动手柄排序。点击分组栏右侧的「分组管理」可改名或调整分组顺序。 |
| 记录待办和便签 | 按 `Ctrl` + `.` 打开「待办与便签」，内容自动保存。 |
| 查看天气 | 点击左上角天气，查看实况和从今天起的 5 天预报。点击城市名可搜索城市或使用当前位置。 |
| 更换外观 | 在「背景与主题」中选择 13 种动态背景之一，或上传自己的壁纸。深浅色可跟随系统或定时切换。 |

macOS 上用 `⌘` 代替 `Ctrl`。用键盘排序时，聚焦卡片手柄，按空格拿起，用方向键移动，再按空格放下。`Esc` 可退出编辑。

## 备份与迁移

数据保存在当前浏览器中，不会自动跨设备同步。换浏览器、换域名或清除网站数据前，请先导出备份。

1. 点击右上角的调色板，打开「背景与主题」，选择「导出备份」。
2. 在新设备上打开同一面板，选择「导入备份」，核对将被覆盖的内容后确认。
3. 如需撤回，在关闭当前标签页前点击「恢复导入前的备份」。

JSON 文件包含书签、分组、待办、便签、搜索引擎、天气城市、主题和自定义壁纸。请妥善保存，避免把备份上传到公开的 Issue。

## 本地运行

项目使用 React、TypeScript、Vite 和 Tailwind CSS。推荐使用 Node.js 24 和 pnpm 12.8.1。

```bash
git clone https://github.com/kannafay/onll.cn.git
cd onll.cn
pnpm install --frozen-lockfile
pnpm dev
```

打开终端显示的本地地址，默认是 [http://localhost:5173](http://localhost:5173)。

运行 `pnpm build` 生成静态文件，用 `pnpm preview` 预览。自行部署时，先在 [src/App.tsx](./src/App.tsx) 中移除或替换原站的页脚备案信息，再构建并将 `dist/` 的内容发布到站点根目录。

## 开发与测试

```bash
pnpm lint
pnpm exec playwright install chromium webkit
pnpm test:e2e
```

Playwright 默认构建并启动本地生产预览。设置 `PLAYWRIGHT_BASE_URL` 可复用运行中的实例，设置 `PLAYWRIGHT_CHROMIUM_CHANNEL=chrome` 可使用已安装的 Chrome。iPhone 软键盘和 Safari 的渲染效果仍需在真机上确认。

调整动态背景后，保持开发服务运行，在另一个终端执行 `node scripts/capture-background-previews.mjs` 更新深浅色缩略图。只更新一款时，在命令末尾加上[背景 ID](./src/data/presets.ts)，例如 `color-bends`。

## 外部服务与许可

- 天气数据来自 [Open-Meteo](https://open-meteo.com/)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权，页面展示时对数值做了取整。自行部署前请查看 [API 使用条款](https://open-meteo.com/en/terms)。
- 网页搜索会将关键词发送到所选搜索引擎。在线获取书签图标时，浏览器会将站点域名发送到 Google 的图标服务。
- 动态背景基于 [React Bits](https://reactbits.dev/)，详见[上游许可证](./public/licenses/react-bits.txt)。
