# 示例

[English](README.md) | **简体中文**

## vue-quickstart

一个最小的 Vite + Vue 3 单页应用，展示完整的客户端流程：渲染 `KestrelCaptcha`，等待 `verified`，把票据放进 `X-Kestrel-Ticket` 请求头发给你的登录接口，并在票据失效时重置组件。

它演示了：

- 导入 `KestrelCaptcha` 与 `@kestrel/vue3/style.css`；
- 把模板引用标注为 `KestrelCaptchaExpose`，并读取带类型的 `VerifiedEvent`；
- 票据只保留到发出受保护请求为止；
- 读取登录响应中的 `X-Kestrel-Ticket-Retry-Remaining`，只在最终 `401` 且响应头为正数时保留同一票据并聚焦密码框；
- 对响应头为 `0`/缺失的 `401`、任何 `403`（包括 `KESTREL_INVALID_TICKET` 与 `KESTREL_REQUIRED`）、其他失败与网络错误，清除票据并调用 `reset()`。票据默认只能使用一次；starter 显式配置的重试预算也是有限的；
- `zh-CN` / `en-US` 语言切换：同时更新组件的 `locale` 属性与 `document.documentElement.lang`。语言变化时 SDK 会重新加载题目，因此应用也会清空自己保存的票据；
- 示例页面自身的响应式样式与 `prefers-reduced-motion` 处理。

这是一个参考应用。仓库的 SDK 单元测试不会构建或运行它，也不包含服务端或任何账号。示例中的 `/api/login` 请求需要与你自己的后端配合。

### 你需要什么

- Node 20 或更高版本。
- 仓库根目录中已构建好的 SDK（示例通过 `"file:../.."` 依赖根包）。
- 可在 `/kestrel` 下访问的 Kestrel 服务端，以及你自己的 `/api/login` 后端接口，它负责消费票据。开发期间，`vite.config.ts` 会把 `/kestrel` 与 `/api` 都代理到 `http://localhost:8080`。请把 [vite.config.ts](vue-quickstart/vite.config.ts) 中的目标改成你的部署地址；如果浏览器应访问其他来源，也可以移除代理并调整 `api-base`。

登录接口是你自己的应用代码，不属于 SDK。它必须先通过 Kestrel 服务端的票据校验集成消费票据，**再**校验凭据，并在登录失败时返回非 2xx 状态。流程与伪代码见 [docs/zh-CN/INTEGRATION.md](../docs/zh-CN/INTEGRATION.md)。
如果它使用 Spring Boot starter 的有限票据重试，跨源浏览器需要通过 `Access-Control-Expose-Headers` 暴露 `X-Kestrel-Ticket-Retry-Remaining`。另见 [docs/zh-CN/LOGIN_PATTERNS.md](../docs/zh-CN/LOGIN_PATTERNS.md)。

### 运行

在仓库根目录执行：

```bash
npm ci
npm run build
```

然后：

```bash
cd examples/vue-quickstart
npm install
npm run dev
```

打开 Vite 输出的地址（默认是 `http://localhost:5173`）。根目录的构建步骤是必需的，因为示例通过 `file:../..` 安装根包，而包的运行时文件位于生成的 `dist/` 目录中。

其他脚本：

| 命令 | 用途 |
|---|---|
| `npm run dev` | 启动带 `/kestrel` 与 `/api` 代理的 Vite 开发服务器。 |
| `npm run typecheck` | 对示例运行 `vue-tsc --noEmit`。 |
| `npm run build` | 类型检查并生成 `dist/` 中的生产构建。 |
| `npm run preview` | 在本地预览生产构建。 |

示例安装产生的 `node_modules`、`dist` 与 lockfile 不会被提交。需要运行时请在本地安装依赖。

### 预期行为

- 组件加载期间显示骨架屏；服务端不可达时显示本地化错误与重试按钮。
- 验证成功后，登录按钮会把票据放进 `X-Kestrel-Ticket`，与 JSON 请求体 `{ username, password }` 一起发送。
- 最终 `401` 且 `X-Kestrel-Ticket-Retry-Remaining` 大于零时，应用保留同一票据，显示密码错误并聚焦密码输入框；用户无需重新做题即可重试。
- `401` 的响应头为零/缺失、任何 `403`、其他非 2xx 失败或网络错误时，应用清除票据并调用 `captcha.value?.reset()`，丢弃当前题目并在下一次尝试前加载新题目。
- 登录成功后，示例清空密码并重置组件，使同一页面可以再次使用。
- 切换语言会丢弃旧票据，并以选中语言重新加载组件；页面自身的文字也会切换。

### 文件

```text
vue-quickstart/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.vue      登录表单、语言切换与票据处理
    ├── env.d.ts     Vite 客户端类型
    ├── main.ts      应用入口与样式引入
    └── style.css    示例页面样式
```

完整 API 见 [docs/zh-CN/API.md](../docs/zh-CN/API.md)，主题见 [docs/zh-CN/THEMING.md](../docs/zh-CN/THEMING.md)。英文说明位于 [README.md](README.md)。
