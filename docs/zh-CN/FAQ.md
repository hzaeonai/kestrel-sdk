# 常见问题

[English](../FAQ.md) | **简体中文**

这里是 `@kestrel/vue3` v1.0.0 的故障排查与接入问答。SDK 只是浏览器端组件；Kestrel 服务端是单独授权的产品。完整的接入步骤见 [INTEGRATION.md](INTEGRATION.md)，线上契约见 [PROTOCOL.md](PROTOCOL.md)。

## 安装与加载

### 组件渲染出来了，但没有样式

在应用入口引入一次样式表：

```ts
import '@kestrel/vue3/style.css';
```

CSS 与组件分开导出，不会在运行时自动注入。如果使用了 CSS 框架或加载较晚的重置样式，请确认打包器输出了包的样式表，并确保重置样式没有覆盖组件样式。所有规则都限定在 `.kestrel-captcha` 下。

### `npm install @kestrel/vue3` 找不到包

目前没有发布到公共 npm 源。请安装发布压缩包（`npm install ./kestrel-vue3-1.0.0.tgz`），或从源码自行构建（`npm ci && npm run build && npm pack`）。包名是 `@kestrel/vue3`。

[examples/vue-quickstart](../../examples/vue-quickstart) 中的 `"@kestrel/vue3": "file:../.."` 依赖指向仓库根目录。请先在根目录构建 SDK（`npm run build`），再安装示例自己的依赖。示例只是参考应用，不包含服务端。

### 题目一直加载不出来，或者直接报错

查看网络面板和组件状态：

```ts
const state = captcha.value?.getState();
console.log(state?.status, state?.error);
// 或者读取 DOM：document.querySelector('.kestrel-captcha')?.getAttribute('data-state')
```

常见原因：

- **`apiBase` 写错。** 默认值为 `''`，会请求同源 `/v1/challenge` 与 `/v1/verify`。如果 Kestrel 服务端挂载在 `/kestrel`，请传 `api-base="/kestrel"` 或完整地址。404 通常表示路径不对。开发服务器用 200 状态返回了一个 HTML 页面时，SDK 会报 `KESTREL_BAD_RESPONSE`（它期望 JSON）。
- **服务端不可达或未启动。** 事件为 `error`，错误码是 `KESTREL_NETWORK_ERROR`；等待 15 秒后是 `KESTREL_TIMEOUT`。
- **CORS 或混合内容。** 见 [CORS 与网络](#cors-与网络)。
- **服务端配置。** `KESTREL_INTERNAL` 或 `KESTREL_LICENSE_INVALID` 来自 Kestrel 服务端，不是浏览器的问题。请与运维确认服务端状态和许可证；服务端不在本仓库内。

### SDK 支持 Vue 2、React 或其他框架吗？

不支持。组件面向 Vue 3（`vue: "^3.2.0"`），不提供 React、Vue 2、Svelte 或 Angular 封装。`/v1` HTTP 协议与框架无关，你可以按照 [PROTOCOL.md](PROTOCOL.md) 自行实现其他客户端，但本项目不提供。Vue 2.7 不受支持。

### 必须有自己的后端吗？

受保护操作必须有。浏览器组件从 Kestrel 服务端获得一次性票据；你的后端必须在校验凭据或执行敏感操作之前，通过 Kestrel 服务端的票据校验集成消费这张票据。本仓库不包含服务端代码，也没有托管服务。Kestrel 服务端需要单独授权。

### 包含离线求解器或测试答案接口吗？

不包含。SDK 负责渲染题目、采集用户交互并提交。它永远不知道目标坐标或答案，也不包含答题求解器。答案必须来自用户。自动化测试答案接口（如果有）属于服务端的测试工具，而不属于这个包。

## CORS 与网络

### 浏览器报 CORS 错误

SDK 会对 `apiBase` 发起 `fetch`。如果页面来源与接口来源不同，Kestrel 服务端必须通过适当的 CORS 响应头允许你的来源（包括 JSON POST 与自定义请求头所需的 `OPTIONS` 预检）。SDK 会发送 `Content-Type: application/json`、`Accept: application/json`，以及可选的 `headers` 属性中的请求头。

如果部署环境尚未允许该来源，请在服务端或反向代理上配置 CORS；通常更简单的做法是通过反向代理把 Kestrel 接口暴露在页面同源下。Vite 开发代理示例：

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/kestrel': 'http://localhost:8080',
      '/api': 'http://localhost:8080',
    },
  },
});
```

请把目标地址改成你的部署地址。代理必须在传给 `apiBase` 的前缀下保留 `/v1/challenge` 与 `/v1/verify` 这两个路径。

### 页面是 HTTPS，接口是 HTTP

浏览器会阻止混合活动内容：HTTPS 页面无法调用 HTTP 接口。请通过同源反向代理或符合 CORS 的 HTTPS 地址提供 Kestrel 接口。不要把 HTTPS 登录页面与明文 HTTP 验证码接口混用。

### 跨源时没有带上会话 Cookie

SDK 使用 `credentials: 'same-origin'`，不是 `'include'`。同源请求会携带 Cookie，跨源请求不会。请使用同源反向代理；如果你的架构需要持有者令牌，可以通过 `headers` 属性显式提供 `Authorization` 请求头。不要在浏览器端代码中放置长期有效的密钥。见 [PROTOCOL.md](PROTOCOL.md#端点与传输)。

### 请求超时

组件会在 15 秒后中止请求并报告 `KESTREL_TIMEOUT`（`error` 事件，显示重试按钮）。没有超时属性。请检查代理超时与服务端延迟。如果自行组织请求流程，导出的辅助函数（`postJson` 与请求函数）可以接受 `timeoutMs`；组件本身固定使用 15000。

## 错误与刷新

### 遇到 403 `KESTREL_RISK_BLOCKED`，怎么绕过？

不要绕过。卡片会进入 `blocked`，显示本地化提示与手动重试按钮；SDK 不会自动循环。风险判定由服务端完成。请尊重阻断，让用户稍后重试，或让运维检查部署环境。不要为了“绕开”阻断而移除受保护流程里的任何验证。

### 遇到 403 `KESTREL_LICENSE_INVALID`

这是服务端授权问题：Kestrel 服务端的许可证缺失、过期、不适用于当前主机/域名，或缺少所需功能位。卡片里的提示是特意本地化并保持通用的；需要运维检查服务端日志与许可证配置。这不是 Vue 组件导致的，在浏览器里重试也无法解决。

### 遇到 429 `KESTREL_RATE_LIMITED`

触发了服务端限流。SDK 会显示 `blocked` 状态与重试按钮，不会自动换题。请遵守服务端的 `Retry-After` 响应头，不要在组件外围写密集的重试循环。如果这种情况经常出现，请与运维一起检查流量与服务端限流配置。

### 卡片为什么自己换了一道题？

有两种结果会在随机 900–1400 毫秒后自动替换题目：`KESTREL_MISMATCH`（答案错误）与 `KESTREL_EXPIRED`（服务端过期或本地倒计时到期）。加载新题时旧题目会被锁定。风险阻断、限流、授权错误、网络失败及其他服务端拒绝**不会**自动循环，只显示明确的重试按钮。

### 卡片里为什么不显示服务端的错误消息？

这是有意设计。错误文案按错误 `code` 从 SDK 的两份本地化词典中选择。未知的服务端诊断永远不会被渲染，因此中文卡片不会被英文服务端消息污染。调试时请查看 `event.code`，以及网络响应中的 `code` 与 `requestId`。组件之外的错误请使用你自己的本地化界面文案。

### 怎么知道具体是哪种错误？

监听 `failed` 与 `error`，两者的载荷都是 `{ code, message }`。`failed` 表示结构化拒绝（答案不匹配、过期、阻断、授权、请求无效、内部错误或本地过期）；`error` 表示传输层问题（网络、超时、响应格式错误）。事后也可以通过 `getState().error?.code` 读取相同的错误码。事件载荷不包含服务端 `requestId`；需要时请查看浏览器网络面板或服务端日志。

### 后端拒绝了票据

常见原因：

- 票据已经被消费。它只能使用一次，包括密码校验失败的情况。请重新获取题目与票据。
- 票据在后端消费前已过期。请尽快发送，并检查 `expiresIn` 与时钟差异。
- 后端校验的场景（动作）与请求题目时 `scene` 属性使用的值不同。
- 请求头缺失、拼写错误，或值为空。Kestrel Spring Boot starter 默认读取 `X-Kestrel-Ticket`；如果你的接口使用其他请求头，请保持一致的传递方式。
- 票据属于另一个用户/会话流程。它不是会话令牌，也没有客户端可读的声明。

在 Kestrel starter 集成中，缺少票据返回 `403 KESTREL_REQUIRED`；无效、过期、已使用或场景不匹配的票据返回 `403 KESTREL_INVALID_TICKET`。见 [PROTOCOL.md](PROTOCOL.md#3-在业务后端消费票据)。

### 登录失败（密码错误）后，下一次尝试立刻失败

后端在校验密码之前就消费了票据，所以票据已经用掉。任何非 2xx 的登录响应之后，都要清除保存的票据并调用 `captcha.value?.reset()`。下一次提交必须等待新的 `verified` 事件。登录请求在网络层失败时也一样；即使旧票据没被消费，重置也是安全的。

## 语言与主题

### 怎么切换组件语言？

绑定 `locale` 属性（`:locale="locale"`），取值为 `'zh-CN'` 或 `'en-US'`。改变它会丢弃当前票据，并用新语言加载新题目；规范化后的语言也会发给服务端，让题面保持一致。SDK 不会修改 `document.documentElement.lang`，请在应用中自行设置。示例见[示例应用](../../examples/vue-quickstart/src/App.vue)。

### 为什么 `zh-TW` 或未知语言显示的是简体中文？

SDK 只提供两份词典。`en`、`en-*`（不区分大小写，接受 `_`）映射到 `en-US`；中文标签（包括 `zh-TW`）、空值与未知标签映射到 `zh-CN`，也就是简体中文文案。这个规范化同样适用于发送给服务端的请求语言。除 `en*` 之外，任何标签都不会选中英文。

### 自定义 `title` 没有跟随语言切换

`title` 是显式覆盖项，不会经过 SDK 词典。使用语言切换时，请自己计算标题（例如 `const title = computed(() => locale.value === 'zh-CN' ? '会员登录' : 'Member sign-in')`），或者不传 `title`，使用内置的本地化标题。头部里的 Aperture K 与小写品牌字标独立于该标题，设置 `title` 不会改变品牌标识。

### 怎么跟随系统暗色模式？

SDK 提供 `appearance="light" | "dark"`，但不会自己读取 `prefers-color-scheme`。请在 `onMounted` 中用 `window.matchMedia('(prefers-color-scheme: dark)')` 创建响应式值，监听 `change` 事件，并绑定 `:appearance`。示例见 [THEMING.md](THEMING.md#暗色外观)。如果覆盖了品牌令牌，还要提供暗色值。

### 怎么调整组件宽度？

没有尺寸属性。可以设置外层容器宽度，或覆盖公开的内嵌根节点（默认最大 420px）：

```css
.captcha-zone .kestrel-captcha--inline {
  max-width: 460px;
}
```

卡片与画布会随之缩放。不要把滑块手柄或数字按键缩小到无障碍要求的最小触控尺寸以下。

### `theme="ridge-dawn"` 为什么不改变页面颜色？

`theme` 属性是**服务端图片主题 id**，它改变服务端生成的题目画面，而不是 SDK 的 CSS。组件颜色请使用 [THEMING.md](THEMING.md) 中的 `--kst-*` 令牌。不传 `theme` 时由服务端选择默认主题。16 套内置主题按家族使用：10 套 photo 用于 `SLIDER`/`ROTATE`（默认 `ridge-dawn`），6 套 studio 用于点选/配对/计数（默认 `paper-studio`）。缺失、未知或跨家族 id 会回退为家族默认值；响应里的 `theme` 字段始终表示实际使用的主题。

### 可以配合 Tailwind 或其他 CSS 框架吗？

可以。SDK 提供普通的局部 CSS。引入 `@kestrel/vue3/style.css` 后，可以添加自己的外层类名或覆盖令牌；不需要也不提供 Tailwind 配置。加载 SDK 样式后，不要用宽泛的重置样式覆盖 `.kestrel-captcha` 内的输入框或按钮，除非你已经检查过焦点与对比度状态。

## 隐私与遥测

### SDK 会发送哪些遥测？

出题请求携带 `client.signals`；校验请求携带一个 `track.v1` 对象。`full` 模式下，浏览器提供时这些环境信号可以包含 `webdriver`、`languages`、`language`、`platform`、`timezone`、`hardwareConcurrency`、`deviceMemory`、`touchPoints`、`screen`、`viewport`、`devicePixelRatio` 与 `cookieEnabled`。仅 `full` 模式还可能在 `automationHints` 中附带固定类别列表（`playwright`、`webdriver-globals`、`chromedriver-globals`、`phantom-nightmare`），来自对一组有界浏览器全局辅助对象名称的存在性检查，不读取原始值；它可选且可伪造，不能证明是机器人。行为字段包括 `durationMs`、最多 256 个相对指针采样、最近 32 个点击采样，以及本次作答规范化后的 `locale`。所有数据只发送到 `apiBase`。SDK 不读取表单值、页面文本、存储内容或 Cookie，也不会发起第三方或分析请求。`telemetryLevel="minimal"` 会把信号限制为 `webdriver`、`language` 与 `timezone`。完整字段与限制见 [PROTOCOL.md](PROTOCOL.md#遥测trackv1) 与 [README.zh-CN.md](../../README.zh-CN.md#遥测与隐私)。

### 可以关闭遥测吗？

没有可以完全关闭遥测的属性。`telemetryLevel="minimal"` 会减少环境信号，但指针与点击行为采样仍会随答案一起采集并提交。信号与遥测都是可能被伪造的风险特征，不是身份凭据。如果你的策略无法接受行为采样，请在采用 SDK 前审阅源码；它采用 Apache-2.0，可以自行分支或修改，但最终要求由 Kestrel 服务端的策略决定，而不是 SDK。SDK 自身不加入任何分析，只发起这两次 `/v1` 请求。

## 类型、SSR 与支持

### Nuxt 或 SSR 报 `window is not defined`，或者出现水合警告

组件实际上只能在浏览器中工作：它使用 `Teleport`、指针坐标计算、焦点管理与实例随机 id。在 Nuxt 中请用 `<ClientOnly>` 包裹，或从 `.client.ts` 插件注册。其他 SSR 框架请在挂载后才渲染（在 `onMounted` 中把 `mounted` 设为 `true` 后 `v-if`）。见 [INTEGRATION.md](INTEGRATION.md#nuxt-与-ssr)。不要在服务端渲染的树中无条件渲染它。

### `preferredType` / `preferredRecipe` 没有生效

这两个属性是实验室/测试提示。只有服务端策略允许该精确场景使用偏好（例如实验室的 `demo` 场景）、所请求的配方/题型合规（启用、场景匹配、未被服务端策略停用且风险允许）时才会被考虑，且绝不凌驾于服务端策略之上。它们不是在生产环境强制题型的手段。生产登录/业务动作流程请省略；SDK 不会猜测或强制有效配方。

### 怎么拿到票据？

监听 `verified` 并读取 `event.ticket`，或在状态变为 `success` 后调用 `captcha.value?.getTicket()`。正常 `PASS` 与静默放行 `ALLOW` 都会触发 `verified`。只有成功后才存在票据；加载、重置或重新挂载都会清除它。只把它保存在内存中，保存到调用后端所需的时间，并且不要写日志。

### 测试与浏览器支持情况如何？

仓库包含 6 个文件共 76 项单元测试（Vitest，Node 环境）：协议与客户端、请求构造、遥测（11 项，含 `automationHints` 用例）、工具函数、国际化与模板审计。不包含浏览器端到端测试或自动化无障碍审计。CI 工作流运行在 Node 20.x、22.x、24.x 上；当前构建已在 Node 24.16.0 与 Linux Node 22 下本地验证。浏览器目标为支持 Pointer Events、AbortController 与 fetch 的现代常青浏览器，见 [README.zh-CN.md](../../README.zh-CN.md#浏览器支持与-ssr)。

### 发现安全问题该去哪里报告？

请按 [SECURITY.md](../../SECURITY.md) 私下报告。不要在公开 issue 中写漏洞细节或生产票据。浏览器端的票据、答案或目标数据泄露属于报告范围；服务端的风险策略与票据强制不属于本 SDK 仓库，但影响接入的报告仍欢迎通过同一私下渠道提交。
