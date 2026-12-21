# 主题指南

[English](../THEMING.md) | **简体中文**

SDK 提供一份自包含的样式表、一组 `--kst-*` 自定义属性，以及一套稳定的类名。本指南列出全部令牌及其默认值，说明如何为亮色与暗色外观覆盖颜色和形状，介绍尺寸与减少动态效果，并记录可以依赖的 CSS 钩子。英文版使用英文截图，本页使用中文截图。

<table>
  <tr>
    <td align="center" width="50%">
      <img src="../screenshots/zh-CN/widget-slider.png" width="420" alt="亮色外观下的 Kestrel 滑块拼图。" />
      <br />
      <sub><strong>滑块</strong> —— 主要操作色、轨道填充与 48×40px 手柄。</sub>
    </td>
    <td align="center" width="50%">
      <img src="../screenshots/zh-CN/widget-count.png" width="420" alt="带数字键盘的 Kestrel 图形计数题。" />
      <br />
      <sub><strong>计数</strong> —— 四列数字键盘、画布圆角与次级文字。</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="../screenshots/zh-CN/widget-success.png" width="420" alt="使用成功色令牌的 Kestrel 验证通过状态。" />
      <br />
      <sub><strong>验证通过</strong> —— 绿色成功色令牌组。</sub>
    </td>
    <td align="center" width="50%">
      <img src="../screenshots/zh-CN/widget-error.png" width="420" alt="使用危险色令牌的 Kestrel 错误状态。" />
      <br />
      <sub><strong>错误状态</strong> —— 红色危险色令牌组与重试按钮。</sub>
    </td>
  </tr>
</table>

## 品牌识别

验证卡片默认显示 Kestrel 品牌。设置 `:show-branding="false"` 可隐藏头部、页脚及待开始状态中的品牌标识。需要客户自己的 Logo 或品牌文字时，保持品牌显示开启并提供 `#brand` 插槽。插槽显示在卡片头部，各处的内置标识随之移除。

```vue
<KestrelCaptcha api-base="/kestrel" scene="login" @verified="onVerified">
  <template #brand>
    <img src="/brand/logo.svg" alt="客户名称" style="height: 24px; width: auto; max-width: 96px" />
  </template>
</KestrelCaptcha>
```

用 `title` 设置验证标题。倒计时、刷新按钮和操作提示始终按验证状态显示。插槽内容和图片地址由接入方管理。服务端 `theme` 单独控制拼图题面。切换品牌显示会保留当前题目和票据。

## 样式如何交付

引入一次样式表，可以放在自己的重置样式之前或之后，但覆盖样式要放在它之后：

```ts
import '@hzaeonai/kestrel-vue3/style.css';
```

- 所有规则都限定在 `.kestrel-captcha` 下；样式不会影响组件子树之外的元素。`@keyframes` 名称以 `kst-` 为前缀。
- 不会下载字体、图片、图标或其他资源。Aperture K 标志是组件内的内联 SVG；题目图片是服务端返回的 data URL。
- 样式表单独导出，不会在运行时自动注入。包导出项见 [API.md](API.md)。
- [类名钩子](#类名钩子)中列出的类名与状态属性是公开的样式与测试接口。其余都是内部标记，可能在不通知的情况下变化。

## 尺寸与结构

没有 `size` 属性。内嵌模式会填满容器，直到最大宽度；卡片本身最宽 420px。需要其他尺寸时，请使用外层包装或覆盖内嵌根节点的 `max-width`。

| 部分 | 尺寸 / 行为 |
|---|---|
| 内嵌根 `.kestrel-captcha--inline` | `width: 100%`、`max-width: 420px`，块级元素。 |
| 卡片 `.k-card` | `width: 100%`、`max-width: 420px`，内边距 `16px 18px 12px`，1px 边框，`--kst-card-radius`（14px）与 `--kst-shadow`。 |
| 头部 `.k-head` | 最小高度 36px，底部 12px 外边距与一条细线。品牌 lockup 使用 28px Aperture K；次级标题 15px / 600。 |
| 图标按钮 `.k-icon-btn` | 36×36px；刷新按钮与弹窗关闭按钮。 |
| 题面 `.k-prompt` | 15.5px / 600，位于画布上方。 |
| 画布 `.k-canvas` | 宽度 100%，宽高比由服务端的 `canvas.width / canvas.height` 决定（内置配方为 360×240 逻辑单位），1px 边框，`--kst-canvas-radius`（10px）。 |
| 滑块轨道 `.k-slider-track` | 轨道高 48px，手柄 48×40px。手柄移动距离为 `trackWidth − 48px`。 |
| 数字键盘 `.k-number-pad` | 四列网格，间距 8px；按键至少 46px 高（视口宽度 ≤380px 时 44px）。 |
| 弹窗根 `.kestrel-captcha--modal` | 固定定位铺满视口并居中，`padding: 24px 16px`，遮罩 `rgba(16, 24, 40, 0.58)`，`z-index: 2147483000`，打开时锁定页面滚动。卡片使用更深的阴影。 |
| 页脚 `.k-foot` | 顶部细线，12px 上外边距/内边距，11.5px 弱化提示文字。宽度低于 380px 时隐藏品牌标记。 |
| 响应式断点 | ≤380px 收紧卡片内边距与字号、隐藏 `.k-foot__brand`、缩小键盘间距；`max-height: 600px` 时弹窗顶部对齐。 |

需要调整未令牌化的值（例如内嵌宽度或弹窗层级）时，请在 SDK 样式之后用自己的 CSS 覆盖公开类名：

```css
.captcha-zone .kestrel-captcha--inline {
  max-width: 460px;
}

.kestrel-captcha--modal {
  z-index: 3000;
}
```

调高弹窗层级后，请确认它仍按预期位于你自己的对话框之上。不要把手柄的可点击区域缩小到 40px 以下。

## 设计令牌

令牌声明在 `.kestrel-captcha` 上；`.kestrel-captcha[data-appearance='dark']` 规则会在 `appearance="dark"` 时覆盖它们。请在根元素上覆盖令牌（例如 `.captcha-zone .kestrel-captcha { ... }`），不要放在很远的祖先元素上：祖先上的自定义属性会被继承，但根元素自身的声明优先于继承值。

### 表面与文字

| 令牌 | 亮色默认值 | 暗色值 | 用途 |
|---|---|---|---|
| `--kst-paper` | `#f6f7f9` | `#0c111d` | 页面式品牌别名（兼容） |
| `--kst-card-bg` | `#ffffff` | `#101828` | 卡片与弹窗表面 |
| `--kst-surface` | `#f9fafb` | `#182230` | 浅色胶囊与标签背景 |
| `--kst-surface-2` | `#f2f4f7` | `#243041` | 次级表面与骨架屏底色 |
| `--kst-rail` | `#f2f4f7` | `#1d2939` | 滑块轨道 |
| `--kst-icon-hover` | `#f2f4f7` | `rgba(255, 255, 255, 0.08)` | 图标按钮悬停 |
| `--kst-border` | `#e4e7ec` | `#1d2939` | 细线与卡片边框 |
| `--kst-border-strong` | `#d0d5dd` | `#344054` | 较强边框 |
| `--kst-text` | `#101828` | `#f2f4f7` | 主文字 |
| `--kst-text-2` | `#475467` | `#cbd5e1` | 次级文字 |
| `--kst-text-3` | `#667085` | `#98a2b3` | 弱化提示与页脚 |
| `--kst-text-placeholder` | `#98a2b3` | `#667085` | 占位/禁用文字 |

### 品牌、操作与焦点

| 令牌 | 亮色默认值 | 暗色值 | 用途 |
|---|---|---|---|
| `--kst-primary-bg` | `#2563eb` | `#2e90fa` | 主要按钮与激活的数字按键 |
| `--kst-primary-hover-bg` | `#1d4ed8` | `#1570ef` | 主要操作悬停 |
| `--kst-primary-active-bg` | `#1e40af` | `#175cd3` | 主要操作按下 |
| `--kst-primary-fg` | `#ffffff` | `#ffffff` | 主要操作上的文字/图标 |
| `--kst-primary-soft` | `#eff4ff` | `rgba(46, 144, 250, 0.14)` | 浅色操作背景与按键悬停 |
| `--kst-primary-border` | `#bfd0ff` | `#175cd3` | 浅色操作边框 |
| `--kst-focus` | `#2563eb` | `#84adff` | 焦点轮廓 |
| `--kst-focus-ring` | `0 0 0 4px rgba(37, 99, 235, 0.16)` | `0 0 0 4px rgba(46, 144, 250, 0.24)` | 焦点光晕 |
| `--kst-ink` | `#101828` | `#f2f4f7` | 兼容别名 |
| `--kst-cobalt` | `#2563eb` | `#60a5fa` | 滑块填充及其他兼容强调色 |
| `--kst-cobalt-strong` | `#1d4ed8` | `#93c5fd` | 兼容的强强调色 |
| `--kst-signal` | `#dc6803` | `#fec84b` | 兼容的警告强调色 |
| `--kst-ion` | `#93c5fd` | `#93c5fd` | 兼容的浅蓝强调色 |

### 状态

| 令牌 | 亮色默认值 | 暗色值 | 用途 |
|---|---|---|---|
| `--kst-success` | `#079455` | `#75e0a7` | 成功图标/文字 |
| `--kst-success-bg` | `#ecfdf3` | `#053321` | 成功表面 |
| `--kst-success-border` | `#abefc6` | `#085d3a` | 成功边框 |
| `--kst-warning` | `#dc6803` | `#fec84b` | 倒计时警告 |
| `--kst-warning-bg` | `#fffaeb` | `#2e2008` | 倒计时警告背景 |
| `--kst-warning-border` | `#fedf89` | `#93370d` | 倒计时警告边框 |
| `--kst-danger` | `#d92d20` | `#fda29b` | 错误与紧急倒计时 |
| `--kst-danger-bg` | `#fef3f2` | `#2c1516` | 错误面板表面 |
| `--kst-danger-border` | `#fecdca` | `#912018` | 错误边框与警报轮廓 |

### 画布、遮罩与交互控件

| 令牌 | 亮色默认值 | 暗色值 | 用途 |
|---|---|---|---|
| `--kst-canvas-bg` | `#f2f4f7` | `#0c111d` | 画布占位背景 |
| `--kst-canvas-border` | `#e4e7ec` | `#1d2939` | 画布边框 |
| `--kst-overlay-bg` | `rgba(255, 255, 255, 0.97)` | `rgba(16, 24, 40, 0.96)` | 忙碌/错误遮罩背景 |
| `--kst-handle-bg` | `#ffffff` | `#ffffff` | 滑块手柄填充 |
| `--kst-handle-fg` | `#2563eb` | `#1d4ed8` | 滑块手柄箭头 |
| `--kst-handle-border` | `#2563eb` | `#84adff` | 滑块手柄边框 |
| `--kst-handle-hover-bg` | `#eff4ff` | `#eff4ff` | 滑块手柄悬停填充 |
| `--kst-handle-active-bg` | `#2563eb` | `#2e90fa` | 拖动中的滑块手柄 |
| `--kst-handle-active-fg` | `#ffffff` | `#ffffff` | 拖动中的手柄箭头 |
| `--kst-marker-bg` | `#2563eb` | `#2e90fa` | 点选/顺序/配对标记与键盘目标 |
| `--kst-marker-fg` | `#ffffff` | `#ffffff` | 标记中的序号 |

### 形状、阴影与字体

| 令牌 | 亮色默认值 | 暗色值 | 用途 |
|---|---|---|---|
| `--kst-shadow` | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)` | `0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.35)` | 卡片阴影 |
| `--kst-card-radius` | `14px` | `14px` | 卡片圆角 |
| `--kst-canvas-radius` | `10px` | `10px` | 画布与遮罩圆角 |
| `--kst-control-radius` | `10px` | `10px` | 按钮、轨道与键盘控件圆角 |
| `--kst-font` | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | 相同 | 组件字体栈 |
| `--kst-font-mono` | `'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` | 相同 | 等宽字体栈 |

字体不会被打包或下载。只有页面已经提供 Geist 与 Kestrel Sans SC 时，字体栈才会使用它们；否则会经由系统字体回退到 sans-serif。要使用自己的字体，请通过应用加载，再覆盖 `--kst-font`（以及可选的 `--kst-font-mono`）。

### 一套协调的品牌覆盖

只改 `--kst-primary-bg` 会留下其他蓝色强调（滑块填充、手柄、标记），因为部分规则仍读取兼容别名。请覆盖对应的一组令牌。下面的示例为两种外观都使用青绿色品牌，并在主要按钮上保持白色文字：

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-primary-soft: #f0fdfa;
  --kst-primary-border: #99f6e4;
  --kst-cobalt: #0f766e;
  --kst-cobalt-strong: #115e59;
  --kst-focus: #0f766e;
  --kst-focus-ring: 0 0 0 4px rgba(15, 118, 110, 0.16);
  --kst-handle-fg: #0f766e;
  --kst-handle-border: #0f766e;
  --kst-handle-active-bg: #0f766e;
  --kst-marker-bg: #0f766e;
  --kst-card-radius: 16px;
}

.captcha-zone .kestrel-captcha[data-appearance='dark'] {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-primary-soft: rgba(20, 184, 166, 0.16);
  --kst-primary-border: #0f766e;
  --kst-cobalt: #2dd4bf;
  --kst-cobalt-strong: #5eead4;
  --kst-focus: #5eead4;
  --kst-focus-ring: 0 0 0 4px rgba(45, 212, 191, 0.24);
  --kst-handle-fg: #0f766e;
  --kst-handle-border: #2dd4bf;
  --kst-handle-active-bg: #0f766e;
  --kst-marker-bg: #0f766e;
}
```

优先级说明：`.captcha-zone .kestrel-captcha` 与内置的 `.kestrel-captcha[data-appearance='dark']` 优先级相同。如果你的 CSS 在 SDK 样式表之后加载，亮色覆盖也会替换暗色值。请像上面那样单独写一条暗色规则，或把亮色覆盖限定在 `.kestrel-captcha[data-appearance='light']` 下。优先使用包装选择器，避免 `!important`。

## 暗色外观

设置 `appearance="dark"`（根节点会出现 `data-appearance="dark"`）。暗色令牌集会自动生效；结构、尺寸与行为不变。服务端的题目图片不会被重新着色，它们使用 `theme` 属性所选的服务端主题渲染。

SDK 不会自动检测操作系统偏好。如果需要，请自行绑定：

```ts
import { onBeforeUnmount, onMounted, ref } from 'vue';

type Appearance = 'light' | 'dark';
const appearance = ref<Appearance>('light');
let media: MediaQueryList | undefined;

function sync() {
  appearance.value = media?.matches ? 'dark' : 'light';
}

onMounted(() => {
  media = window.matchMedia('(prefers-color-scheme: dark)');
  sync();
  media.addEventListener('change', sync);
});

onBeforeUnmount(() => {
  media?.removeEventListener('change', sync);
});
```

把 `:appearance="appearance"` 传给组件。使用 `onMounted` 可以保持 SSR 安全。如果同时支持两种外观并覆盖了令牌，请像上文那样补充暗色覆盖。

## 减少动态效果

样式表包含：

```css
@media (prefers-reduced-motion: reduce) {
  .kestrel-captcha,
  .kestrel-captcha *,
  .kestrel-captcha *::before,
  .kestrel-captcha *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
```

它会折叠骨架屏微光、旋转指示器、淡入/弹出动画、涟漪效果与控件过渡。没有 JavaScript 开关，也没有相关属性；浏览器偏好即可生效。不要在宿主 CSS 中为 `.kestrel-captcha` 的后代重新开启动画或过渡。

## 类名钩子

请把下列选择器当作公开的样式与测试接口。未列出的内容（例如 `.k-head__brand` 或 `.k-head__actions`）属于实现细节，除非另行列出。

```text
.kestrel-captcha, .k-card, .k-head, .k-title, .k-countdown(.is-warning/.is-danger),
.k-icon-btn, .k-close, .k-loading, .k-skeleton, .k-skeleton__canvas, .k-skeleton__line, .k-spinner,
.k-idle, .k-idle__mark, .k-idle__hint, .k-start,
.k-stage, .k-prompt, .k-canvas, .k-canvas__bg,
.k-slide, .k-canvas--slide, .k-slide__piece, .k-slider-track, .k-slider-railwrap, .k-slider-rail,
.k-slider-fill, .k-slider-handle(.is-dragging),
.k-canvas--click, .k-canvas--sequence, .k-canvas--pair, .k-key-target, .k-marker(.k-marker--click/--seq/--pair),
.k-marker__ring, .k-marker__dot, .k-marker__seq,
.k-rotate, .k-canvas--rotate, .k-rotate__ring, .k-rotate-bar, .k-rotate-readout,
.k-sequence, .k-pair, .k-seq-bar, .k-pair-bar, .k-seq-progress, .k-pair-progress, .k-clear-btn,
.k-number, .k-canvas--number, .k-number-pad, .k-number-key[data-value],
.k-overlay(.k-overlay--busy/.k-overlay--shake), .k-overlay__icon, .k-overlay__title, .k-overlay__message, .k-overlay__auto,
.k-error-panel, .k-state-icon--error, .k-error-title, .k-error-message, .k-retry,
.k-success, .k-success__badge, .k-success__title, .k-success__hint,
.k-btn, .k-btn--primary, .k-btn--ghost, .k-foot, .k-foot__hint, .k-foot__brand, .k-sr-only
```

根节点上的状态钩子：

| 钩子 | 取值 |
|---|---|
| `.kestrel-captcha--inline` / `.kestrel-captcha--modal` | 模式 |
| `.kestrel-captcha--idle` … `--blocked` | 与 `data-state` 一致 |
| `data-state` | `idle`、`loading`、`ready`、`verifying`、`success`、`error`、`blocked` |
| `data-kestrel-ready` | 仅在可交互时为 `"true"`，否则为 `"false"` |
| `data-locale` | `zh-CN` 或 `en-US` |
| `data-mode` | `inline` 或 `modal` |
| `data-appearance` | `light` 或 `dark` |
| `data-interaction` | `slide`、`click`、`sequence-click`、`rotate`、`pair-click`、`number` |
| `data-challenge-type` | `SLIDER`、`ICON_PICK`、`SOLID_PICK`、`ROTATE`、`ICON_PAIR`、`SHAPE_COUNT` |

`.k-card` 同样带有 `data-state`、`data-kestrel-ready` 与 `data-locale`；`.k-canvas--rotate` 还会带有 `is-locked` 与 `is-dragging`；`.k-slider-handle` 带有 `is-dragging`；倒计时胶囊在剩余 10 秒或更少时带有 `is-warning`，5 秒或更少时带有 `is-danger`。单点与顺序点选共用画布类名：请使用根节点的 `data-interaction` 或 `.k-canvas--sequence` 区分顺序变体。

一个按状态定制的钩子示例：

```css
.captcha-zone .kestrel-captcha[data-state='ready'] .k-card {
  box-shadow: 0 8px 24px rgba(37, 99, 235, 0.12);
}
```

不要依赖生成的 id（`kst-title-*`、提示 id 等）—— 不同实例不一样。要调整内嵌卡片宽度或弹窗层级，请直接覆盖 `.kestrel-captcha--inline` / `.kestrel-captcha--modal`，方法见[尺寸与结构](#尺寸与结构)。

## 相关文档

- [API.md](API.md) —— 属性、事件、暴露的方法与 DOM 状态契约。
- [INTEGRATION.md](INTEGRATION.md) —— 安装、弹窗模式、语言与 SSR。
- [FAQ.md](FAQ.md) —— 样式与加载问题排查。
- [PROTOCOL.md](PROTOCOL.md) —— 服务端主题（`theme` 属性）与图片载荷。
