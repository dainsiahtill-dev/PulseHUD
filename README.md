# PulseHUD

![PulseHUD](build/icon.png)

PulseHUD 是一个轻量级、常驻置顶的 Windows 桌面 HUD，用于实时显示 **CPU / 内存 / 网络速率**。基于 Electron + Vue 构建，窗口透明无边框，默认停靠在屏幕顶部中间，并提供托盘菜单进行管理。

## 功能特性

- **置顶 HUD**：透明、无边框、`alwaysOnTop`，不出现在任务栏；支持 Windows Acrylic 背景材质（可用时）。
- **三项指标**：CPU 当前负载、内存占用（Used/Total）、网络上下行速率（B/s ~ GB/s）。
- **平滑与动效**：500ms 刷新频率；网络速率按采样窗口做均值平滑；数值与条形动画过渡。
- **拖拽移动**：按住 HUD 拖动，位置会被限制在显示器工作区范围内。
- **托盘控制**：单击托盘图标显示/隐藏；菜单支持重置位置、退出。
- **“关闭即隐藏”**：关闭窗口默认隐藏到托盘；双击 HUD 触发隐藏（不退出）。

## 技术栈

- **Electron**：主进程窗口/托盘/IPC（`electron/main.ts`）、预加载桥接（`electron/preload.ts`）
- **Vue 3 + Vite**：渲染层 UI（`src/`）
- **TypeScript**
- **systeminformation**：系统指标采集
- **tsup**：打包主进程/预加载到 `dist-electron/`
- **electron-builder**：Windows 打包（`electron-builder.yml`）

## 快速开始

### 安装依赖

```bash
npm i
```

### 开发运行（推荐）

```bash
npm run dev
```

该命令会同时启动：

- Vite 开发服务器（渲染层）
- `tsup --watch`（主进程/预加载增量构建到 `dist-electron/`）
- `electronmon`（Electron 热重载运行）

### 仅预览渲染层（浏览器）

```bash
npm run dev:renderer
```

渲染层会尝试从开发端点 `GET /__hud/systemInfo` 获取数据；如果不可用，会自动回退到模拟数据，方便独立调 UI。

## 构建与打包

### 构建

```bash
npm run build
```

- 渲染层产物：`dist/`
- Electron 产物：`dist-electron/`

本地启动已构建版本：

```bash
npm run start
```

### 打包（electron-builder）

```bash
npm run pack   # 目录形式：release/win-unpacked
npm run dist   # 安装包：NSIS
```

## 常见问题：winCodeSign 解压符号链接权限错误

如果打包时报错类似：

> `Cannot create symbolic link ... winCodeSign ... darwin ... libcrypto.dylib`

这是 Windows 当前用户缺少“创建符号链接”的权限导致。解决方式任选其一：

- 开启 Windows **开发者模式**（允许非管理员创建符号链接）
- 或使用 **管理员权限**运行终端再执行打包
- 或在 **本地安全策略 → 用户权限分配 → 创建符号链接** 中给当前账号授权

清理缓存后重试：

```bash
npm run clean:winCodeSign-cache
npm run dist
```

## 常用脚本

- `npm run dev`：开发模式（Vite + tsup watch + Electron 热重载）
- `npm run build`：构建渲染层与 Electron
- `npm run pack`：打包目录产物（不生成安装包）
- `npm run dist`：打包安装包（NSIS）
- `npm run icons`：从 `build/icon.svg` 生成 `build/icon.png` 与 `build/icon.ico`（以及多尺寸 PNG）
- `npm run clean:winCodeSign-cache`：清理 electron-builder 的 `winCodeSign` 缓存

## 项目结构

- `electron/`：Electron 主进程与 preload
- `src/`：Vue 渲染层
  - `src/components/`：CPU/MEM/NET 模块 UI
  - `src/composables/`：拖拽与数值缓动
  - `src/styles/`：HUD 主题与样式
- `scripts/`：开发辅助脚本（图标生成、缓存清理）
- `electron-builder.yml`：electron-builder 打包配置
- `tsup.config.ts`：主进程/预加载构建配置
- `vite.config.ts`：Vite 配置（包含开发端点 `/__hud/systemInfo`）

## 自定义建议

- HUD 尺寸与默认位置：`electron/main.ts`
- 样式（高度、颜色、动效）：`src/styles/theme.css`、`src/styles/hud.css`
- 图标：替换 `build/icon.svg` 后运行 `npm run icons`

## License

UNLICENSED

