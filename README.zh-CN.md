<div align="center">
  <p><a href="README.md">English</a> | <strong>简体中文</strong></p>
  <h1>Kestrel Vue 3 SDK</h1>
  <p><strong>面向 Vue 3 的风险自适应人机验证</strong> —— 一个类型完备的组件，负责渲染服务端下发的题目、采集有界的交互遥测，并把短期票据交给你的后端；票据默认只能使用一次，也可以由服务端显式配置有界的重试预算。</p>
  <h3>版本与兼容性</h3>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-2563EB.svg" alt="许可证：Apache-2.0"></a>&nbsp;
    <a href="#安装"><img src="https://img.shields.io/badge/Vue-3.2%2B-42B883.svg" alt="Vue 3.2+"></a>&nbsp;
    <a href="#typescript-用法"><img src="https://img.shields.io/badge/TypeScript-typed-3178C6.svg" alt="TypeScript 类型支持"></a>&nbsp;
    <a href="#特性"><img src="https://img.shields.io/badge/runtime%20deps-0-111827.svg" alt="运行时依赖：0"></a>&nbsp;
    <a href="#开发与测试"><img src="https://img.shields.io/badge/tests-175%20passing-079455.svg" alt="测试：175 项通过"></a>
  </p>
  <p>
    <a href="docs/screenshots/zh-CN/sdk-banner.png"><img src="docs/screenshots/zh-CN/sdk-banner.png" alt="Kestrel Vue 3 SDK — 一个组件支持六类题型、严格中英文与无障碍交互"></a>
  </p>
</div>

> **本仓库只包含开源的浏览器端 SDK。** 题目生成、答案校验、风险判定、票据消费与授权都在 Kestrel 服务端完成。服务端是单独授权的私有化商业产品，不包含在本仓库中。SDK 本身采用 Apache-2.0 许可证。

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-slider.png" width="420" alt="Kestrel 滑块拼图：照片上叠放拼图块，下方是蓝色拖动手柄。" />
      <br />
      <sub><strong>滑块拼图</strong> —— 拖动拼图块，让它嵌入缺口。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-rotate.png" width="420" alt="Kestrel 旋转对齐：画面中央是圆形的内圈照片。" />
      <br />
      <sub><strong>旋转对齐</strong> —— 转动内圈，使其与背景图案对齐。</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-pair.png" width="420" alt="Kestrel 图形配对：两个完全相同的图形上出现选择标记。" />
      <br />
      <sub><strong>图形配对</strong> —— 选出两个完全相同的图形。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-count.png" width="420" alt="Kestrel 图形计数：图片下方是 4 列 2 行的数字键盘。" />
      <br />
      <sub><strong>图形计数</strong> —— 数出目标图形的数量，选择对应的数字。</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-success.png" width="420" alt="Kestrel 验证通过状态：绿色对勾与通过提示。" />
      <br />
      <sub><strong>验证通过</strong> —— 短期票据已生成，等待后端消费。</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/zh-CN/widget-error.png" width="420" alt="Kestrel 错误状态：本地化提示文字与重试按钮。" />
      <br />
      <sub><strong>错误状态</strong> —— 清晰的中文提示与明确的重新尝试入口。</sub>
    </td>
  </tr>
</table>

## 特性

- **六类题型，一个组件。** `SLIDER`、`ICON_PICK`、`SOLID_PICK`、`ROTATE`、`ICON_PAIR`、`SHAPE_COUNT` 覆盖滑动拼图、单点选择、顺序点选、旋转对齐、图形配对与数字键盘六种交互。
- **服务端驱动，风险自适应。** 由服务端决定直接下发题目还是静默放行、使用哪种题型与配方，以及返回什么图片和提示。SDK 只渲染收到的内容。
- **严格图片白名单。** 题目图片必须是内嵌的 PNG、JPEG 或 WebP Base64 data URL。SDK 校验 MIME 类型、规范 Base64、空白/控制字符与每图 2,000,000 字符上限，把 `image/jpg` 规范化为 `image/jpeg`，并以传输层 `KESTREL_BAD_RESPONSE` 拒绝远程或协议相对 URL、`javascript:`、SVG/HTML、`data:text`、畸形与超长值。每个 `<img :src>` 只绑定已校验的 `images` 条目；未使用 `v-html`。
- **默认支持无障碍。** 支持指针、触摸与键盘操作，具备清晰的焦点样式、ARIA 角色与数值文本、礼貌播报的实时区域、弹窗焦点循环，并响应 `prefers-reduced-motion`。
- **一致的交互证据。** `full`/`minimal` 用指针与点击采样填充 `track.v1`；每次 `SHAPE_COUNT` 按键激活都会记录一次点击（键盘激活取按键中心），因此数字键盘作答带有一次点击与正数 `durationMs`。`off` 两者都不发送。
- **可控的隐私与有界遥测。** `full` 和 `minimal` 采集有界的指针/点击采样与环境信号。`off` 不读取任何 `navigator`、`screen`、`window` 或 `Intl` 值，不记录指针、点击或时长数据，校验遥测发送空信号并带 `privacyMode: 'off'`。`privacyMode` 可伪造，只减少行为证据；答案、风险、限流与许可校验照常执行。SDK 从不读取表单值、页面文本、存储内容或第三方状态。
- **端到端本地化。** `zh-CN` 与 `en-US` 词典覆盖全部可见文案与无障碍标签；规范化后的语言标识也会随出题请求发送，保证服务端题面与卡片语言一致。
- **Aperture K 品牌识别。** 卡片头部使用官方 Aperture K 内联 SVG，后接小写 `kestrel` 字标（中文为 `kestrel 锐识`），再以分隔线隔开本地化次级标题 `安全验证` / `Security check`；页脚的小号标识重复 Aperture K 与字标。页面标题不属于 Logo，设置 `title` 只替换标题。
- **可定制主题且自包含。** 内置亮色与暗色两套令牌，可覆盖的 `--kst-*` CSS 变量与稳定的类名钩子。不加载远程字体、图片、CDN，也没有运行时依赖，唯一对等依赖是 Vue。
- **可预期的生命周期与可配超时。** `requestTimeoutMs` 对每次出题与校验请求默认 30,000 毫秒；合法范围 1000–120000 毫秒，非法值回退 30,000 毫秒。直接调用 `postJson` 与请求辅助函数时，`timeoutMs` 由导出的 `normalizePostJsonTimeoutMs` 校验：同一合法范围，省略或非法值回退 15,000 毫秒。组件还具备属性变化时中止旧请求、答案不匹配或过期后自动换题，并对风险、限流、授权与传输异常显示明确的错误与重试入口。
- **类型完备，易于测试。** 严格 TypeScript、ESM 与 UMD 两种产物、所有导出类型声明、组件/jsdom 测试，以及 15 个文件中共 175 项测试。

## 支持的题型

| 类型 id | 名称 | 交互 | 用户操作 | 提交的答案 |
|---|---|---|---|---|
| `SLIDER` | 滑块拼图 | `slide` | 拖动拼图块，使其嵌入缺口。 | `{ kind: 'slide', x }` |
| `ICON_PICK` | 图标点选 | `click` 或 `sequence-click` | 点击题目要求的二维图标；顺序题还要按要求的顺序逐个点击。 | `{ kind: 'click', points }` 或 `{ kind: 'sequence-click', points }` |
| `SOLID_PICK` | 立体图形点选 | `click` 或 `sequence-click` | 点击题目要求的三维立体图形；顺序题还要按要求的顺序逐个点击。 | `{ kind: 'click', points }` 或 `{ kind: 'sequence-click', points }` |
| `ROTATE` | 旋转对齐 | `rotate` | 顺时针转动内圈，直到它和背景图案对齐。 | `{ kind: 'rotate', angle }` |
| `ICON_PAIR` | 图形配对 | `pair-click` | 依次点击两个完全相同的图形，顺序不限。 | `{ kind: 'click', points: [p1, p2] }` |
| `SHAPE_COUNT` | 图形计数 | `number` | 数出目标图形的数量，在数字键盘上选择对应的数字。 | `{ kind: 'number', value }` |

服务端响应从不包含目标坐标、答案或容差。SDK 校验响应结构后完成渲染，只提交用户答案与 `track.v1` 遥测。完整的线上格式见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md)。

## 安装

**目前尚未发布到公共 npm 源。** 每个 Kestrel 版本会附带 `kestrel-vue3-1.0.0.tgz`，直接安装这个压缩包即可。包名为 `@kestrel/vue3`。

```bash
# 从发布产物安装
npm install ./kestrel-vue3-1.0.0.tgz
```

也可以在源码检出中自行构建：

```bash
npm ci
npm run build
npm pack          # 生成 kestrel-vue3-1.0.0.tgz
npm install ./kestrel-vue3-1.0.0.tgz   # 在你的应用中执行
```

环境要求：Vue `^3.2.0`（开发构建使用 Vue 3.5.48），构建与测试需要 Node 20 或更高版本，浏览器需支持 Pointer Events。安装包提供 ESM 入口、UMD 入口、TypeScript 声明和一份自包含的样式表：

```ts
import { KestrelCaptcha } from '@kestrel/vue3';
import '@kestrel/vue3/style.css';
```

用脚本标签接入的页面可以使用 `dist/kestrel-vue3.umd.cjs`（全局变量 `KestrelVue3`），配合全局 `Vue` 3.2+ 构建与 `dist/style.css`。可直接运行的 Vite + Vue 示例位于 [examples/vue-quickstart](examples/vue-quickstart)。

## 快速开始

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@kestrel/vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const locale = ref<'zh-CN' | 'en-US'>('zh-CN');
const ticket = ref('');

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
}

function retryRemaining(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

async function onLoginFailed(response: Response) {
  // 只有最终 HTTP 401 且重试预算未用完时，服务端才能恢复同一张票据。
  // 此时保留票据，让用户重新输入密码。
  if (response.status === 401 && retryRemaining(response) > 0) return;
  ticket.value = '';
  await captcha.value?.reset();
}
</script>

<template>
  <KestrelCaptcha
    ref="captcha"
    api-base="/kestrel"
    scene="login"
    :locale="locale"
    @verified="onVerified"
  />
</template>
```

在应用入口引入一次样式表，例如在 `main.ts` 中写 `import '@kestrel/vue3/style.css'`。包含票据处理与语言切换的完整登录流程见 [examples/vue-quickstart/src/App.vue](examples/vue-quickstart/src/App.vue)。内联与提交后弹窗两种流程见 [docs/zh-CN/LOGIN_PATTERNS.md](docs/zh-CN/LOGIN_PATTERNS.md)。

## 后端契约

SDK 只负责**浏览器端**。它访问 `apiBase` 上的 Kestrel 服务端，以及你自己的后端；它本身不校验用户凭据。

![Kestrel Vue 3 SDK 后端契约时序图：三条泳道（浏览器 Vue/SDK、业务后端、Kestrel 服务端）与七条消息——挑战请求、CHALLENGE 或 ALLOW 加票据、校验、PASS 加 kt_ 票据、携带凭据与票据的业务请求、verifyTicket(ticket, scene) 原子消费/校验、业务结果或 Retry-Remaining；底部紧凑说明默认单次预算与 verifyTicket 始终严格单次](docs/diagrams/zh-CN/backend-contract.png)

1. 组件携带 `scene`、`locale` 与环境信号请求题目。服务端也可能直接返回 `ALLOW` 与票据（静默放行），此时组件同样触发 `verified`。
2. 用户完成题目后，SDK 把 `challengeId`、`answer` 与 `track.v1` 遥测发送到 `/v1/verify`，在 `PASS` 时拿到短期票据。
3. 你的后端**在校验密码或执行受保护操作之前**，把票据交给 Kestrel 服务端的票据校验集成完成消费。票据有有效期，并绑定同一个 `scene` 字符串。它默认只能使用一次：Spring Boot starter 的 `@KestrelProtected` 中 `retryableAttempts` 默认为 `1`，`KestrelVerifier.verifyTicket` 始终严格单次。服务端可以显式开启有限预算（示例登录配置为 `3`），允许同一票据最多完成这么多次受保护请求。starter 默认读取 `X-Kestrel-Ticket` 请求头。
4. 消费票据后，starter 会在响应中返回 `X-Kestrel-Ticket-Retry-Remaining`（`N=3` 时依次为 `2`、`1`、`0`；单次/默认路径为 `0`）。只有在票据未过期、预算未用完，且最终结果为 HTTP `401` 时，服务端才会恢复同一票据：此时保留它、把焦点移到密码框，直接重试而不必重新验证。若响应头为 `0` 或缺失，或失败不是 `401`（包括 `403 KESTREL_INVALID_TICKET` / `KESTREL_REQUIRED`、限流与服务端错误），票据即已失效或耗尽：清空它并调用 `reset()`。票据过期、场景不匹配、网络错误或结果不确定时也按同样方式处理。成功后同样清除票据。跨域时，后端必须通过 `Access-Control-Expose-Headers` 暴露这个请求头，浏览器才能读取。重试预算永远不能替代账号/IP 限流或锁定。

SDK 从不调用你的登录接口，不校验票据，也不会在控制台输出票据或答案。后端示例见 [docs/zh-CN/INTEGRATION.md](docs/zh-CN/INTEGRATION.md)，线上协议见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md)。[docs/zh-CN/LOGIN_PATTERNS.md](docs/zh-CN/LOGIN_PATTERNS.md) 比较了内联与延迟弹窗流程，并说明票据重试边界。服务端本身不属于这个 Apache-2.0 仓库。

## 属性

| 属性 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `apiBase` | `string` | `''` | Kestrel 接口前缀，例如 `/kestrel`。末尾斜杠会被去掉。为 `''` 时请求同源 `/v1/challenge` 与 `/v1/verify`。 |
| `scene` | `string` | `'login'` | 业务场景，随出题请求发送并绑定到票据。后端必须使用同一个值。 |
| `siteKey` | `string` | — | 可选的站点标识，仅在提供时发送。 |
| `theme` | `string` | — | 可选的服务端视觉主题 id，仅在提供时发送。它不是 SDK 的 CSS 主题；改样式请用 CSS 变量。 |
| `locale` | `string` | `'zh-CN'` | 界面与题面语言。`en` / `en-*` 规范化为 `en-US`；中文及其他标签规范化为 `zh-CN`。规范化结果同时作为 `locale` 与 `client.language` 发送。 |
| `title` | `string` | 本地化默认值 | 非空时覆盖本地化的次级卡片标题（默认 `安全验证` / `Security check`）。Aperture K 与字标头部保持不变；标题不会自动翻译。 |
| `mode` | `'inline' \| 'modal'` | `'inline'` | 内嵌卡片，或由 `open()` 打开、`close()` 关闭的居中弹窗。 |
| `appearance` | `'light' \| 'dark'` | `'light'` | 亮色或暗色 `--kst-*` 令牌集，同时在根节点设置 `data-appearance`。 |
| `preferredType` | `ChallengeType` | — | 实验室/测试提示，仅在提供时发送。只有运营方策略允许该场景使用偏好（例如实验室的精确 `demo` 场景）且存在合规配方时，服务端才会考虑；绝不会凌驾于风险或服务端策略之上。生产登录/业务动作流程请省略。 |
| `preferredRecipe` | `string` | — | 实验室/测试用配方提示，仅在提供时发送。场景与资格规则同 `preferredType`；生产登录/业务动作流程请省略。 |
| `telemetryLevel` | `'full' \| 'minimal' \| 'off'` | `'full'` | `minimal` 时信号对象只保留 `webdriver`、`language` 与 `timezone`，指针与点击采样照常发送。`off` 不读取环境信号或采样，校验遥测带 `privacyMode: 'off'`。 |
| `requestTimeoutMs` | `number` | `30000` | 每次出题与校验请求的超时毫秒数。合法范围为闭区间 `1000..120000`；其他值回退到 `30000`。直接调用 `postJson`/端点辅助函数时使用 `normalizePostJsonTimeoutMs`：同一合法范围，省略或非法 `timeoutMs` 回退 `15000`。 |
| `autoLoad` | `boolean` | `true` | 为 `false` 时先显示开始按钮。弹窗模式在调用 `open()` 时加载题目。 |
| `headers` | `Record<string, string>` | — | 合并到默认 `Accept` / `Content-Type` 之上的附加请求头。不要把密钥放进浏览器端代码。 |

请求默认值：`POST`、JSON、`Accept: application/json`、`Content-Type: application/json`、`credentials: 'same-origin'`、`cache: 'no-store'`，并把规范化后的 `requestTimeoutMs`（默认 30,000 毫秒）用于两个端点。直接调用 `postJson` / 请求辅助函数时用 `normalizePostJsonTimeoutMs` 校验 `timeoutMs`；省略或非法值回退 15,000 毫秒。会影响请求的属性（`apiBase`、`scene`、`siteKey`、`theme`、`locale`、`preferredType`、`preferredRecipe`、`telemetryLevel`、`requestTimeoutMs`、`autoLoad`、`headers`）变化时，会中止进行中的请求、重置状态，并在 `autoLoad` 开启时重新加载。

## 事件

| 事件 | 载荷 | 触发时机 |
|---|---|---|
| `verified` | `{ ticket: string; expiresIn: number; challengeId?: string; type?: ChallengeType }` | `/v1/verify` 返回 `PASS`，或 `/v1/challenge` 返回 `ALLOW`。`ALLOW` 没有 `challengeId` 与 `type`。 |
| `failed` | `{ code: string; message: string }` | 结构化拒绝：答案不匹配、过期、风险阻断、限流、授权异常、请求无效、服务端错误，或本地题目倒计时到期。`message` 已本地化。 |
| `error` | `{ code: string; message: string }` | 传输层问题：网络失败、超时或响应格式错误。`message` 已本地化。 |
| `loaded` | `{ challengeId: string; type: ChallengeType; interaction: InteractionKind; prompt: ChallengePrompt }` | 题目通过校验，已经可以交互。 |
| `closed` | — | 弹窗被关闭按钮、遮罩、Escape 或 `close()` 关闭。 |

`failed` 与 `error` 互斥。`verified` 携带原始票据；只在发起受保护请求所需的时间内保存它。SDK 不会在控制台输出票据或答案。

## 暴露的方法

| 成员 | 签名 | 说明 |
|---|---|---|
| `refresh` | `() => Promise<void>` | 清除票据、答案与错误，然后加载新题目。 |
| `reset` | `() => Promise<void>` | 与 `refresh` 相同。服务端重试预算耗尽或失败导致票据失效后调用；见后端契约。 |
| `open` | `() => void` | 仅弹窗模式：显示弹窗；在空闲、错误或阻断状态下加载题目。 |
| `close` | `() => void` | 仅弹窗模式：关闭弹窗。验证进行中会被忽略；关闭时触发 `closed` 并恢复焦点。 |
| `getState` | `() => KestrelCaptchaState` | 返回 `{ status, challengeId, type, interaction, prompt, ticket, expiresIn, secondsRemaining, error, answer }` 的快照。 |
| `getTicket` | `() => string \| null` | 成功状态下返回当前票据，否则返回 `null`。 |

```ts
const state = captcha.value?.getState();
// state?.status: 'idle' | 'loading' | 'ready' | 'verifying' | 'success' | 'error' | 'blocked'
```

根节点还会暴露 `data-state`、`data-kestrel-ready`、`data-locale`、`data-mode`、`data-appearance`、`data-interaction` 与 `data-challenge-type`。完整的类型说明见 [docs/zh-CN/API.md](docs/zh-CN/API.md)。

## 题型交互

- **滑块（`SLIDER` / `slide`）。** 将 48px 的手柄拖过轨道，拼图块按 `progress × maxSlide` 移动。释放时进度低于 2% 会回弹且不提交。答案为 `x = round(progress × 10000)`。键盘：`←` / `→` 每次移动 1%（按 Shift 为 2%），`Home` / `End` 跳到两端，`Enter` / `Space` 提交。
- **图标点选与立体图形点选（`ICON_PICK`、`SOLID_PICK` / `click`、`sequence-click`）。** 在画布上点击符合题意的位置。单点题约 180 毫秒后提交；顺序题收集 `params.maxClicks` 个点（默认 3 个）后按点击顺序提交。提交前可用“清除”移除已选点。键盘：方向键移动目标点（按 Shift 更快），`Enter` / `Space` 确认。
- **旋转（`ROTATE` / `rotate`）。** 拖动内圈。旋转角度根据指针围绕画布中心的移动顺时针累加；拖动至少转过 2° 才会在释放时提交 `0..359` 的整数角度。键盘：`←` / `→` 每次转 2°（按 Shift 为 10°），`Home` 归零，`Enter` / `Space` 提交。
- **配对（`ICON_PAIR` / `pair-click`）。** 依次选择两个完全相同的图形；第二次选择后约 160 毫秒按点击顺序提交。答案复用 `click` 结构，包含两个点。提交前可用“清除”移除两个标记。键盘：方向键移动目标点，`Enter` / `Space` 依次放置每次选择。
- **计数（`SHAPE_COUNT` / `number`）。** 数字键盘渲染 `1..params.maxValue`（默认 8，限制在 1–10）。选中任一按键立即提交 `{ kind: 'number', value }`；按键是原生按钮，支持标准键盘激活。每次按键还会记录一条点击采样（键盘激活取按键中心），因此 `full` 与 `minimal` 提交都带有一次点击和正数 `durationMs`；`off` 不记录任何一项。

题面使用 `aria-live="polite"` 播报。滑块与旋转使用带本地化数值文本的 `role="slider"`；点选、顺序与配对画布提供方向键目标光标；数字键盘是带标签的分组。内嵌卡片是带标签的 `region`；弹窗是 `dialog`，具有 `aria-modal="true"`、初始焦点、Tab 焦点循环、Escape 关闭、遮罩点击、页面滚动锁定与焦点恢复。错误使用 `role="alert"`。开启减少动态效果的用户仍可完成全部交互，只是动画被折叠。详见 [docs/zh-CN/API.md](docs/zh-CN/API.md#无障碍) 与 [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md)。

## 遥测与隐私

`/v1/verify` 会发送一个 `telemetry` 对象，其 `schema` 为 `track.v1`：

| 字段 | 内容 | 限制 |
|---|---|---|
| `privacyMode` | 仅在 `telemetryLevel="off"` 时出现，值为 `'off'`。 | `full` 与 `minimal` 载荷不包含。 |
| `durationMs` | 从第一次交互到提交的毫秒数。 | 取整且非负。只有在没有记录到交互或遥测为 `off` 时才为 `0`；立即用键盘提交也至少有 `1` 毫秒。 |
| `pointer` | 相对画布的 `{ x, y, t }` 采样，`x`/`y` 在 `0..1`；`t` 是距第一次交互的毫秒数。 | 均匀抽稀到最多 **256** 个点，保留首尾。 |
| `clicks` | 相对画布的 `{ x, y, t, n }` 采样；`n` 从 1 开始计数。 | 只保留最近 **32** 条。 |
| `signals` | 下文列出的环境信号。 | `minimal` 只保留三个字段；`off` 发送 `{}`。 |
| `locale` | 本次作答规范化后的 `zh-CN` 或 `en-US`。 | — |

`full` 模式下的 `signals` 会在浏览器提供时包含 `webdriver`、`languages`、`language`、`platform`、`timezone`、`hardwareConcurrency`、`deviceMemory`、`touchPoints`、`screen { w, h }`、`viewport { w, h }`、`devicePixelRatio` 与 `cookieEnabled`。只有 `full` 模式还可能在 `signals.automationHints` 中附带固定类别列表（`playwright`、`webdriver-globals`、`chromedriver-globals`、`phantom-nightmare`）：仅检查一组有界的浏览器全局辅助对象名称是否存在，不读取原始值或属性内容。该提示可选、可伪造，隐身脚本或操作系统级自动化可能完全没有这些特征；它只是补充风险信号，不能证明访客是机器人。`minimal` 与 `off` 不发送 `automationHints`。出题请求中的 `client.signals` 使用同样的结构。

`telemetryLevel="off"` 是显式的隐私退出选项。SDK 不读取 `navigator`、`screen`、`window` 或 `Intl`，不缓存指针或点击采样，也不启动交互计时。出题请求发送 `client.signals: {}`、不带 `automationHints`，并使用固定占位 `client.timezone: "UTC"`（规范化后的语言仍会发送）。校验遥测保留 `track.v1` 信封，并在顶层带 `privacyMode: 'off'`、`durationMs: 0`、`pointer: []`、`clicks: []`、`signals: {}` 与 `locale`；出题请求从不包含 `privacyMode`。服务端据此识别显式退出，因此仅缺失行为证据不会阻断校验，但答案校验、限流、许可检查与其他风险信号仍然适用。`privacyMode` 由客户端提供，可被伪造；`off` 也无法上报 `webdriver` 或自动化辅助提示。它只减少行为证据，不是认证。

在 `full` 与 `minimal` 模式下，SDK 只读取上面列出的值（来自 `navigator`、`screen`、`window` 的固定辅助对象存在性检查、`Intl` 与 `performance`）。它**不会**读取表单字段、输入值、页面文本、存储内容、Cookie 或任何第三方状态，也不会请求分析服务、字体、CDN 或其他来源。请求只会发往 `apiBase`。题目图片必须是通过严格白名单的内嵌 PNG/JPEG/WebP Base64 data URL，详见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md#sdk-侧的响应校验)。`headers` 用于接入授权或 CSRF 请求头等集成需求；不要把密钥放进浏览器端代码。

浏览器信号与遥测（包括 `privacyMode`）都可能被伪造，它们只是风险特征，不是身份凭据。限制由 SDK 执行，并由服务端再次校验；详见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md#遥测trackv1)。

## 主题

只需引入一次 `@kestrel/vue3/style.css`。所有样式都限定在 `.kestrel-captcha` 下，颜色、圆角与阴影来自根节点声明的 `--kst-*` 自定义属性。在 SDK 样式之后加载的包装选择器中覆盖它们：

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-card-radius: 16px;
}
```

部分规则还会读取 `--kst-cobalt` 与 `--kst-handle-*` 等兼容别名；[docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md#一套协调的品牌覆盖) 给出了亮色与暗色都可用的完整品牌覆盖示例。

| 令牌 | 亮色默认值 | 用途 |
|---|---|---|
| `--kst-card-bg` | `#ffffff` | 卡片表面 |
| `--kst-text` / `--kst-text-2` / `--kst-text-3` | `#101828` / `#475467` / `#667085` | 主文字、次文字与弱化文字 |
| `--kst-border` / `--kst-border-strong` | `#e4e7ec` / `#d0d5dd` | 细线与较强边框 |
| `--kst-primary-bg` / `--kst-primary-hover-bg` / `--kst-primary-active-bg` | `#2563eb` / `#1d4ed8` / `#1e40af` | 主要操作 |
| `--kst-primary-soft` / `--kst-primary-border` | `#eff4ff` / `#bfd0ff` | 浅色强调状态 |
| `--kst-cobalt` | `#2563eb` | 滑块填充及部分兼容别名 |
| `--kst-focus` / `--kst-focus-ring` | `#2563eb` / `0 0 0 4px rgba(37, 99, 235, 0.16)` | 焦点轮廓与光晕 |
| `--kst-success` / `--kst-danger` / `--kst-warning` | `#079455` / `#d92d20` / `#dc6803` | 状态色 |
| `--kst-shadow` | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)` | 卡片阴影 |
| `--kst-card-radius` / `--kst-canvas-radius` / `--kst-control-radius` | `14px` / `10px` / `10px` | 形状与圆角 |
| `--kst-font` | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | 字体栈 |

`appearance="dark"` 会把同一组令牌切换到深蓝灰配色（例如 `--kst-card-bg: #101828`、`--kst-text: #f2f4f7`、`--kst-primary-bg: #2e90fa`）。SDK 不会自动跟随 `prefers-color-scheme`；需要的话请根据自己的偏好绑定 `appearance`。它会响应 `prefers-reduced-motion: reduce`，折叠动画与过渡。

稳定的钩子包括 `.kestrel-captcha`、`.k-card`、`.k-canvas`、`.k-slider-handle`、`.k-number-key[data-value]`、`.k-clear-btn`、`.k-success` 与 `.k-error-panel`。请把这些类名与 `data-*` 属性当作公开的样式与测试接口，其余都是内部实现。亮色和暗色的完整令牌表、类名清单与尺寸说明见 [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md)。字体永远不会下载：只有你的页面已经提供 Geist 与 Kestrel Sans SC 时才会使用它们，否则回退到系统字体。

## 错误处理与自动换题

| 情况 | 状态 | 事件 | 是否自动加载新题目 |
|---|---|---|---|
| 答案不匹配（`KESTREL_MISMATCH`） | `error` | `failed` | 是，随机等待 900–1400 毫秒后 |
| 题目过期（`KESTREL_EXPIRED`），含本地倒计时到期 | `error` | `failed` | 是，随机等待 900–1400 毫秒后 |
| 风险阻断、触发限流或授权无效（`KESTREL_RISK_BLOCKED`、`KESTREL_RATE_LIMITED`、`KESTREL_LICENSE_INVALID`） | `blocked` | `failed` | 否，只能手动重试 |
| 其他结构化拒绝（如 `KESTREL_BAD_REQUEST`、`KESTREL_INTERNAL`、未知服务端错误码） | `error` | `failed` | 否 |
| 网络错误、超时或响应格式错误（`KESTREL_NETWORK_ERROR`、`KESTREL_TIMEOUT`、`KESTREL_BAD_RESPONSE`） | `error` | `error` | 否 |
| 被新的加载、属性变化、关闭或卸载取消的请求（`KESTREL_ABORTED`） | 由取消它的操作决定 | 无 —— 被取消的请求会被忽略 | 不适用 —— 过期响应会被丢弃 |
| `PASS` 或 `ALLOW` | `success` | `verified` | 不适用；保持到调用 `reset()` / `refresh()` 或重新挂载 |

等待自动换题时，旧题目保持可见但不可操作，并显示本地化的“正在换一题”提示。其他状态会显示手动重试按钮。`success` 不会自行推进。每次加载与校验都带递增的 epoch 与 `AbortController`，过期响应和被取消的请求会被丢弃。

`failed` / `error` 的文案按错误码本地化。SDK 刻意不回显未知的服务端诊断信息，因此中文卡片不会被英文服务端消息污染。排查问题见 [docs/zh-CN/FAQ.md](docs/zh-CN/FAQ.md#错误与刷新)。

## 本地化

组件只提供两种语言：

- `zh-CN` —— 默认值。
- `en-US` —— 由 `en`、`en-*`、`EN`、`en_US` 等标签选中（不区分大小写，接受下划线）。其他标签一律回退到 `zh-CN`。

`locale` 控制卡片标题、按钮、提示、进度文案、倒计时、角度读数、成功与错误文案，以及所有 `aria-label` / `title`。规范化后的值同时作为请求的 `locale` 与 `client.language` 发送，因此服务端题面使用同一语言。SDK 不会修改页面的 `document.documentElement.lang`，请自行设置。改变 `locale` 会丢弃当前题目、票据与计时器，并用新语言加载新题目。[示例应用](examples/vue-quickstart/src/App.vue)中的语言切换会同步更新组件与页面语言。

`title` 是显式覆盖项，SDK 不会翻译它。服务端 `prompt.text` 按收到的内容显示。已知协议错误码与常见 HTTP 状态的错误文案来自 SDK 词典，而不是服务端 `message`。完整词典与辅助函数（`normalizeLocale`、`getCopy`、`getErrorMessage`、`formatCopy`、`CAPTCHA_COPY`）见 [docs/zh-CN/API.md](docs/zh-CN/API.md#本地化辅助函数)。

## 浏览器支持与 SSR

本包面向支持原生 ES2020、Pointer Events、`AbortController` 与 `fetch` 的现代常青浏览器：桌面与移动端的当前版本 Chrome、Edge、Firefox 与 Safari。不支持 Internet Explorer 11。滑块与旋转依赖 Pointer Events，缺少该能力的旧版内嵌 WebView 不受支持。自动化测试套件包含 Node 单元测试、jsdom 组件测试、真实 Chrome 的 Playwright 浏览器套件（11 场景 / 375 断言：键盘采样、`off` 隐私、拦截非法图片地址、弹窗焦点/Escape/滚动、响应式布局与超时）以及 axe-core 对三种浅色状态的 WCAG 2 A/AA 审计（本次发布 0 违规）。配置的质量检查见 [CONTRIBUTING.md](CONTRIBUTING.md)；自动化检查不能替代你在目标浏览器与辅助技术上的验证，本套件未覆盖 Firefox/Safari 与深色主题 axe 状态。

**SSR：** 组件实际上只能在浏览器中运行。它使用 `Teleport`、指针坐标测量和每个实例的随机 id，因此不应直接水合服务端渲染出的标记。在 Nuxt 或其他 Vue SSR 项目中，请把它放在仅在客户端渲染的边界内（Nuxt 使用 `<ClientOnly>`），或从仅客户端插件中注册。两种模式见 [docs/zh-CN/INTEGRATION.md](docs/zh-CN/INTEGRATION.md#nuxt-与-ssr)。如果项目不用打包器、而是使用全局 `Vue` 3.2+ 构建，也可以使用 UMD 产物。

## TypeScript 用法

本包使用严格 TypeScript 编写，并为组件、属性、事件、状态与协议类型提供声明。模板引用请使用暴露出来的接口：

```ts
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
  type FailedEvent,
  type ChallengeType,
} from '@kestrel/vue3';

function onVerified(event: VerifiedEvent) {
  console.log(event.ticket, event.expiresIn, event.challengeId);
}

function onFailed(event: FailedEvent) {
  console.warn(event.code, event.message);
}
```

其他导出的类型包括 `KestrelCaptchaProps`、`KestrelCaptchaState`、`CaptchaErrorEvent`、`LoadedEvent`、`TelemetryLevel`、`TelemetryInput`、`VerifyTelemetryInput`、`ClickSampleEventLike`、`ChallengeData`、`AllowData`、`ChallengeResponse`、`ChallengeRequest`、`ChallengeParams`、`CaptchaAnswer`、`Telemetry`、`VerifyRequest`、`ApiErrorPayload` 与 `KestrelRequestError`。导出的常量包括 `SDK_VERSION`、`API_VERSION`、`DEFAULT_REQUEST_TIMEOUT_MS`、`MIN_REQUEST_TIMEOUT_MS`、`MAX_REQUEST_TIMEOUT_MS`、`TELEMETRY_LEVELS`、`OFF_TELEMETRY_TIMEZONE` 与 `MAX_IMAGE_DATA_URL_LENGTH`。`buildChallengeRequest`、`parseChallengeResponse`、`parseImageDataUrl`、`isCaptchaAnswer`、`serializeAnswer`、`normalizeRequestTimeoutMs`、`normalizePostJsonTimeoutMs`、`normalizeTelemetryLevel`、`buildVerifyTelemetry`、`resolveClickSamplePoint`、`normalizeLocale`、`collectSignals` 等纯函数也对外导出，便于测试与自定义集成；全部导出见 [docs/zh-CN/API.md](docs/zh-CN/API.md)。

## 开发与测试

```bash
npm ci
npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome
npm pack             # 触发 prepack -> build，然后生成 kestrel-vue3-1.0.0.tgz
```

`npm run lint && npm run format:check && npm test && npm run test:coverage && npm run typecheck && npm run build && npm run test:browser -- --require-chrome` 是本仓库的质量门禁；它展开后的精确脚本见 [CONTRIBUTING.md](CONTRIBUTING.md) 与 `package.json`。当前测试套件在 15 个文件中共有 175 项测试通过，包含 Node 协议/遥测测试与 jsdom 组件测试。浏览器命令启动 Vite harness 并驱动本机已安装的 Chrome/Chromium（`KESTREL_E2E_CHROME`/`CHROME_PATH` 覆盖自动发现；缺少浏览器时默认清晰跳过，`--require-chrome` 则硬失败），并运行 `axe-core` 的 `wcag2a,wcag2aa` 规则；覆盖率阈值为语句/函数/行 90%、分支 80%（实测语句 96.12%、分支 88.47%、函数 96.40%、行 96.12%）。CI 目标为 Node 20.x、22.x、24.x，并在 Ubuntu 预装 Chrome 上以 `--require-chrome` 运行浏览器步骤；本地 Windows Chrome 159 结果记录于 CHANGELOG，本会话未观察 GitHub 托管 CI 的实际运行。自动化检查不能替代你在自己支持的浏览器与辅助技术上的测试。

构建后的 `dist/` 包含 `kestrel-vue3.js`（ESM）、`kestrel-vue3.umd.cjs`（UMD）、`index.d.ts` 及相关声明，以及 `style.css`。使用示例中的本地 `file:../..` 依赖前，请先在仓库根目录运行 `npm run build`。
本次发布的记录大小为：ESM 产物 `88,255` 字节，UMD 产物 `66,510` 字节，样式表 `23,582` 字节，压缩包 `77,464` 字节。

## 仓库结构

```text
kestrel-sdk/                公开 SDK 仓库 · Apache-2.0
├─ .github/                 CI、issue 表单与拉取请求模板
├─ docs/                    英文开发者文档
│  ├─ zh-CN/                中文文档，与英文一一对应
│  ├─ screenshots/          组件截图（en、zh-CN）
│  └─ diagrams/             生成的后端契约图（en、zh-CN）
├─ examples/                快速上手示例与双语说明
│  ├─ vue-quickstart/       Vite + Vue 3 登录示例
│  ├─ README.md             示例运行说明
│  └─ README.zh-CN.md       中文示例说明
├─ scripts/                 构建产物检查
├─ src/                     Vue 组件、协议客户端、国际化、遥测与样式
├─ tests/                   Vitest 单元测试
├─ package.json             包信息、脚本与导出
├─ package-lock.json        锁定的开发依赖
├─ vite.config.ts           ESM + UMD 库构建与 Vitest 配置
├─ tsconfig.json            严格 TypeScript 配置
├─ tsconfig.build.json      仅构建用 TypeScript 配置
├─ CHANGELOG.md             版本记录
├─ CODE_OF_CONDUCT.md       社区行为准则
├─ CONTRIBUTING.md          贡献流程
├─ LICENSE                  Apache License 2.0
├─ NOTICE                   商标与内置素材说明
├─ README.md                英文 README
├─ README.zh-CN.md          本文件
├─ SECURITY.md              私下报告安全问题
└─ SUPPORT.md               支持渠道
```

SDK 仅用于浏览器端并采用 Apache-2.0；Kestrel 服务端、运营后台、风险引擎与商业文档属于独立产品，不在本仓库内。

## 文档

| 文档 | 内容 |
|---|---|
| [docs/zh-CN/API.md](docs/zh-CN/API.md) | 属性、事件、暴露方法、类型、导出项与无障碍说明 |
| [docs/zh-CN/INTEGRATION.md](docs/zh-CN/INTEGRATION.md) | 原生与 Vue 3 接入、登录流程、后端示例、弹窗模式、主题、语言与 Nuxt/SSR |
| [docs/zh-CN/LOGIN_PATTERNS.md](docs/zh-CN/LOGIN_PATTERNS.md) | 内联与提交后弹窗流程、Passkey/MFA/SSO 与敏感操作策略、票据重试边界 |
| [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md) | 全部 `--kst-*` 令牌（亮色与暗色）、类名钩子、尺寸、动效与截图说明 |
| [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md) | `/v1` 请求与响应格式、`track.v1` 遥测、错误码、票据、示例与版本兼容 |
| [docs/zh-CN/FAQ.md](docs/zh-CN/FAQ.md) | CORS、混合内容、加载失败、403/429、语言、Vue/SSR、关闭遥测、图片外链、超时与票据复用 |
| [docs/zh-CN/ROADMAP.md](docs/zh-CN/ROADMAP.md) | 未来版本的设想，不构成承诺 |
| [docs/zh-CN/README.md](docs/zh-CN/README.md) | 中文文档索引 |
| [examples/README.zh-CN.md](examples/README.zh-CN.md) | 运行 Vite + Vue 示例 |
| [CHANGELOG.md](CHANGELOG.md) | 版本历史 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 开发流程与评审清单 |
| [SECURITY.md](SECURITY.md) | 如何私下报告漏洞 |
| [SUPPORT.md](SUPPORT.md) | 支持渠道与报告时需附上的信息 |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | 社区行为准则 |
| [NOTICE](NOTICE) | 商标与内置资源说明 |
| [LICENSE](LICENSE) | Apache License 2.0 |

英文文档：[README.md](README.md) 与 [docs/README.md](docs/README.md)。

## 贡献、安全与许可证

欢迎提交 issue 与拉取请求。开始前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开发 issue。一般问题与支持渠道见 [SUPPORT.md](SUPPORT.md)。

本项目采用 [Apache-2.0](LICENSE) 许可证。“Kestrel”、“Kestrel 锐识”与 Aperture K 标志是 Kestrel 项目的商标，该许可证不授予商标使用权，详见 [NOTICE](NOTICE)。Kestrel 服务端是单独授权的另一款产品，不属于本仓库。
