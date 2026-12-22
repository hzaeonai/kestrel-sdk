# 常见问题

[English](../FAQ.md) | **简体中文**

这里是 `@hzaeonai/kestrel-vue3` v2.0.1 的故障排查与接入问答。SDK 只是浏览器端组件；Kestrel 服务端是单独授权的产品。完整的接入步骤见 [INTEGRATION.md](INTEGRATION.md)，线上契约见 [PROTOCOL.md](PROTOCOL.md)，登录策略见 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)。

## 安装与加载

### 组件渲染出来了，但没有样式

在应用入口引入一次样式表：

```ts
import '@hzaeonai/kestrel-vue3/style.css';
```

CSS 与组件分开导出，不会在运行时自动注入。如果使用了 CSS 框架或加载较晚的重置样式，请确认打包器输出了包的样式表，并确保重置样式没有覆盖组件样式。所有规则都限定在 `.kestrel-captcha` 下。

### `npm install @hzaeonai/kestrel-vue3` 找不到包

运行 `npm install ./hzaeonai-kestrel-vue3-2.0.1.tgz`。如果 npm 返回 `404`，检查默认 registry 和 `@hzaeonai` 作用域的 registry 是否能访问 [该 npm 包](https://www.npmjs.com/package/@hzaeonai/kestrel-vue3)。无法访问公共源时，可安装对应版本的交付 tgz。

[examples/vue-quickstart](../../examples/vue-quickstart) 中的 `file:../../frontend/sdk` 依赖指向 `frontend/sdk`，示例使用该版本源码定义的 SDK 包名。请先在 `frontend/sdk` 构建 SDK（`npm run build`），再安装示例自己的依赖。示例只是参考应用，不包含服务端。

### 题目一直加载不出来，或者直接报错

查看网络面板和组件状态：

```ts
const state = captcha.value?.getState();
console.log(state?.status, state?.error);
// 或者读取 DOM：document.querySelector('.kestrel-captcha')?.getAttribute('data-state')
```

常见原因：

- **`apiBase` 写错。** 默认值为 `''`，会请求同源 `/v1/challenge` 与 `/v1/verify`。如果 Kestrel 服务端挂载在 `/kestrel`，请传 `api-base="/kestrel"` 或完整地址。404 通常表示路径不对。开发服务器用 200 状态返回了一个 HTML 页面时，SDK 会报 `KESTREL_BAD_RESPONSE`（它期望 JSON）。
- **服务端不可达或未启动。** 事件为 `error`，错误码是 `KESTREL_NETWORK_ERROR`；经过配置的请求超时后是 `KESTREL_TIMEOUT`（组件默认 30 秒）。
- **CORS 或混合内容。** 见 [CORS 与网络](#cors-与网络)。
- **服务端配置。** `KESTREL_INTERNAL` 或 `KESTREL_LICENSE_INVALID` 来自 Kestrel 服务端，不是浏览器的问题。请与运维确认服务端状态和许可证；服务端不在本仓库内。

### SDK 支持 Vue 2、React 或其他框架吗？

Vue 3.2 及以上版本使用原生 Vue SDK。2.0.1 Web SDK 候选包含自定义元素及 React、Next.js、Angular、Svelte 适配。通过候选包 Web TGZ 安装或从源码构建。Vue 2 不在支持矩阵内。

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

组件会按 `requestTimeoutMs` 中止出题或校验请求，并报告 `KESTREL_TIMEOUT`（`error` 事件，显示重试按钮）。该属性默认 `30000` 毫秒；合法范围为闭区间 `1000..120000` 毫秒，非法值回退到 `30000` 毫秒。代理或网络较慢时可以调大，但应低于你自己的代理与服务端超时，也不要做密集重试。直接调用 `postJson`、`requestChallenge` 与 `requestVerify` 时可用 `timeoutMs`，由 `normalizePostJsonTimeoutMs` 校验：同样保留 `1000..120000`，省略或非法值回退 `15000` 毫秒。

### 题目图片可以来自我的 CDN 或 HTTP(S) URL 吗？

不可以。SDK 的图片解析器只接受内嵌的 PNG、JPEG 或 WebP Base64 data URL。它会拒绝 `http(s)://` 与协议相对 URL、`javascript:`、SVG/HTML 与 `data:text`、含空白或非规范 Base64 的远程/data URL，以及每张图超过 2,000,000 字符的值。`image/jpg` 可以通过并规范化为 `image/jpeg`。非法图片会变成传输层 `KESTREL_BAD_RESPONSE`（`error` 事件），且不回显原字符串。这样组件不会加载第三方或可执行脚本的 URL；请使用 Kestrel 服务端生成的内嵌图片。严格的 CSP 仍需允许 `data:` 图片（例如在 `img-src` 中）。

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

- 票据已经被消费，或有限的重试预算已经耗尽。单次票据会在校验凭据前被消费。使用 Spring Boot starter 时，只有最终 HTTP 401、票据未过期且仍有预算才会恢复同一票据。不确定时请重新获取题目与票据。
- 票据在后端消费前已过期。请尽快发送，并检查 `expiresIn` 与时钟差异。
- 后端校验的场景（动作）与请求题目时 `scene` 属性使用的值不同。
- 请求头缺失、拼写错误，或值为空。Kestrel Spring Boot starter 默认读取 `X-Kestrel-Ticket`；如果你的接口使用其他请求头，请保持一致的传递方式。
- 票据属于另一个用户/会话流程。它不是会话令牌，也没有客户端可读的声明。

在 Kestrel starter 集成中，缺少票据返回 `403 KESTREL_REQUIRED`；无效、过期、已使用或场景不匹配的票据返回 `403 KESTREL_INVALID_TICKET`。见 [PROTOCOL.md](PROTOCOL.md#3-在业务后端消费票据)。

### 登录失败（密码错误）后，下一次尝试立刻失败

默认是严格单次，但 Spring Boot starter 可以让同一张票据继续用于下一次密码尝试：读取**你自己后端**登录响应中的 `X-Kestrel-Ticket-Retry-Remaining`。若最终状态是 `401` 且响应头 `> 0`，保留票据与密码状态并聚焦密码框，不要调用 `reset()` 或重新请求题目。若响应头为 `0` 或缺失，或失败不是 401（包括 `403`、网络错误或结果不确定），就清除票据并调用 `reset()`。非 starter 后端没有重试预算，因此缺失响应头就应重置。跨源应用需要后端发送 `Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`。starter 默认 `retryableAttempts=1`（严格单次）；示例登录配置为 `3`，仍然需要账号/IP 限流与锁定。详见 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md#票据重试边界与失败处理)。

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

可以。SDK 提供普通的局部 CSS。引入 `@hzaeonai/kestrel-vue3/style.css` 后，可以添加自己的外层类名或覆盖令牌；不需要也不提供 Tailwind 配置。加载 SDK 样式后，不要用宽泛的重置样式覆盖 `.kestrel-captcha` 内的输入框或按钮，除非你已经检查过焦点与对比度状态。

## 隐私与遥测

### SDK 会发送哪些遥测？

出题请求携带 `client.signals`；校验请求携带一个 `track.v1` 对象。`full` 模式下，浏览器提供时这些环境信号可以包含 `webdriver`、`languages`、`language`、`platform`、`timezone`、`hardwareConcurrency`、`deviceMemory`、`touchPoints`、`screen`、`viewport`、`devicePixelRatio` 与 `cookieEnabled`。仅 `full` 模式还可能在 `automationHints` 中附带固定类别列表（`playwright`、`webdriver-globals`、`chromedriver-globals`、`phantom-nightmare`），来自对一组有界浏览器全局辅助对象名称的存在性检查，不读取原始值；它可选且可伪造，不能证明是机器人。行为字段包括 `durationMs`、最多 256 个相对指针采样、最近 32 个点击采样，以及本次作答规范化后的 `locale`。所有数据只发送到 `apiBase`。SDK 不读取表单值、页面文本、存储内容或 Cookie，也不会发起第三方或分析请求。`telemetryLevel="minimal"` 会把信号限制为 `webdriver`、`language` 与 `timezone`；`telemetryLevel="off"` 不发送环境信号，也不记录指针、点击或时长采样（见下一个问题）。完整字段与限制见 [PROTOCOL.md](PROTOCOL.md#遥测trackv1) 与 [README.zh-CN.md](../../README.zh-CN.md#遥测与隐私)。

### 可以关闭遥测吗？

可以。设置 `telemetryLevel="off"`。`off` 不读取 `navigator`、`screen`、`window` 或 `Intl`，不记录指针或点击采样，也不启动交互计时。出题请求带 `client.signals: {}`，不带 `automationHints`，并使用固定占位 `client.timezone: "UTC"`。校验遥测保留 `track.v1` 信封，并在顶层带 `privacyMode: 'off'`、`durationMs: 0`、`pointer: []`、`clicks: []`、`signals: {}` 与 `locale`。`full` 与 `minimal` 从不包含 `privacyMode`，出题请求也从不包含它。

这是隐私权衡，不是认证绕过。服务端可以把显式退出视为行为证据缺失的原因，但仍会检查答案、场景、限流、许可及其他风险信号。`off` 也无法上报 `webdriver` 或自动化提示，而且该标记由客户端提供、可被伪造。它减少的是行为证据，风险策略因此可能对这类尝试不那么有利。SDK 自身不加入分析，只发起这两次 `/v1` 请求。

### 数字键盘会提交指针/点击遥测吗？

会，适用于 `full` 与 `minimal`。在 `SHAPE_COUNT` 中，每次按键激活都会在提交前发出一次点击采样：指针点击使用指针位置，Enter/Space 或屏幕阅读器激活使用被激活按键的中心（布局缺失或尺寸为零时回退到根节点中心）。真实指针移动与按下还会记录相对题目根节点的指针采样。因此单次按键也有一条点击和正的 `durationMs`，不会为其他按键伪造采样。`off` 不记录点击或时长。

## 类型、SSR 与支持

### Nuxt 或 SSR 报 `window is not defined`，或者出现水合警告

组件实际上只能在浏览器中工作：它使用 `Teleport`、指针坐标计算、焦点管理与实例随机 id。在 Nuxt 中请用 `<ClientOnly>` 包裹，或从 `.client.ts` 插件注册。其他 SSR 框架请在挂载后才渲染（在 `onMounted` 中把 `mounted` 设为 `true` 后 `v-if`）。见 [INTEGRATION.md](INTEGRATION.md#nuxt-与-ssr)。不要在服务端渲染的树中无条件渲染它。

### `preferredType` / `preferredRecipe` 没有生效

这两个属性是实验室/测试提示。只有服务端策略允许该精确场景使用偏好（例如实验室的 `demo` 场景）、所请求的配方/题型合规（启用、场景匹配、未被服务端策略停用且风险允许）时才会被考虑，且绝不凌驾于服务端策略之上。它们不是在生产环境强制题型的手段。生产登录/业务动作流程请省略；SDK 不会猜测或强制有效配方。

### 怎么拿到票据？

监听 `verified` 并读取 `event.ticket`，或在状态变为 `success` 后调用 `captcha.value?.getTicket()`。正常 `PASS` 与静默放行 `ALLOW` 都会触发 `verified`。只有成功后才存在票据；加载、重置或重新挂载都会清除它。只把它保存在内存中，保存到调用后端所需的时间，并且不要写日志。

### 测试与浏览器支持情况如何？

发布质量门禁执行 `npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome`（精确配置的脚本见 [CONTRIBUTING.md](../../CONTRIBUTING.md)）。Vitest 套件在 15 个文件中共有 175 项测试通过，包含 Node 协议/遥测测试与 jsdom 组件测试。`npm run test:browser` 另以本机已安装的 Chrome 运行 Playwright 的 11 个场景、375 条断言，以及三次 axe-core WCAG 2 A/AA 审计（本次发布 0 违规；仅覆盖浅色 inline-ready、load-error、modal-open 三态）。CI 目标为 Node 20.x、22.x、24.x。这些自动化检查不能替代辅助技术测试，也未覆盖 Firefox/Safari 与深色状态；请另行测试目标浏览器组合。浏览器要求见 [README.zh-CN.md](../../README.zh-CN.md#浏览器支持与-ssr)。

### 发现安全问题该去哪里报告？

请按 [SECURITY.md](../../SECURITY.md) 私下报告。不要在公开 issue 中写漏洞细节或生产票据。浏览器端的票据、答案或目标数据泄露属于报告范围；服务端的风险策略与票据强制不属于本 SDK 仓库，但影响接入的报告仍欢迎通过同一私下渠道提交。
