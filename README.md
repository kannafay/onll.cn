# ONLL · 极光起始页

用 React、TypeScript 和 Vite 构建的个人起始页。运行 `pnpm dev` 启动本地开发。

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
