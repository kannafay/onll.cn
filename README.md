# ONLL · 极光起始页

用 React、TypeScript 和 Vite 构建的个人起始页。运行 `pnpm dev` 启动本地开发。

## 管理书签

点书签工具栏的「编辑卡片」，也可以长按卡片进入编辑。左侧手柄用于排序，右上角的铅笔用于编辑，红色 × 用于删除。键盘聚焦手柄后，按空格拿起卡片，用方向键移动，再按空格放下。点「完成编辑」或按 Esc 返回浏览。

分组标签栏右端固定的「分组管理」可以新建、改名、删除或排序分组。命令面板也可以新建分组。

## 背景

「背景与主题」里有 12 种动态背景，每页按两行两列展示。翻页浏览或直接跳到目标页，自定义图片的入口始终在轮播下方。缩略图使用默认配色，随深浅主题切换。选中的动态背景跟随实际配色、亮度、光标动效和暂停设置。

调整背景效果后，可在开发服务运行时执行 `node scripts/capture-background-previews.mjs` 重新截取深浅主题缩略图。也可以在命令末尾加背景 ID，只更新指定款式。

动态背景基于 [React Bits](https://reactbits.dev/)。项目中随附了[上游许可证](public/licenses/react-bits.txt)。

## 交互回归测试

首次运行前用 `pnpm exec playwright install chromium webkit` 安装测试浏览器，然后运行 `pnpm test:e2e`。测试会构建项目、启动本地生产预览，并在隔离的浏览器会话中检查搜索、书签、便签和弹层。若要测试已运行的本地实例，可设置 `PLAYWRIGHT_BASE_URL`。

WebKit 自动化覆盖键盘、焦点和布局等交互。需要确认 iPhone 软键盘或 Safari 的实际合成效果时，还应在 Apple 设备上查看。

要用已安装的 Google Chrome 运行 Chromium 组，可将 `PLAYWRIGHT_CHROMIUM_CHANNEL` 设为 `chrome`。

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `src/components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button"
```
