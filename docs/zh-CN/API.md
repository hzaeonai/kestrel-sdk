# API 参考

[English](../API.md) | **简体中文**

本参考覆盖 `@hzaeonai/kestrel-vue3` v2.0.0 的全部公开接口：组件、属性、事件、暴露的方法、状态、协议类型、纯函数与无障碍行为。线上的 HTTP 端点、JSON 结构与错误状态见 [PROTOCOL.md](PROTOCOL.md)。接入示例见 [INTEGRATION.md](INTEGRATION.md) 与 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)。

## 导入与导出

包根同时以默认导出与命名导出提供组件。组件样式在运行时不会自动注入，因此样式表是单独的导出项。

```ts
import KestrelCaptcha, {
  KestrelCaptcha as NamedKestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
  type ChallengeType,
} from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';
```

包信息：`name: "@hzaeonai/kestrel-vue3"`、`version: "2.0.0"`、许可证 `Apache-2.0`、`"type": "module"`。`exports` 映射包含 `.`、`./style.css` 与 `./package.json`。`peerDependencies` 只有 `vue: "^3.2.0"`；没有运行时依赖。为不读取 `exports` 的工具，包还提供了 `main`（`./dist/kestrel-vue3.umd.cjs`）、`module`（`./dist/kestrel-vue3.js`）与 `types`（`./dist/index.d.ts`）。

### 导出的常量

| 常量 | 值 / 内容 |
|---|---|
| `SDK_VERSION` | `"2.0.0"` |
| `API_VERSION` | `"1.0"` |
| `DEFAULT_LOCALE` | `"zh-CN"` |
| `REQUEST_TIMEOUT_MS` | `15000` |
| `DEFAULT_REQUEST_TIMEOUT_MS` | `30000` |
| `MIN_REQUEST_TIMEOUT_MS` | `1000` |
| `MAX_REQUEST_TIMEOUT_MS` | `120000` |
| `TELEMETRY_LEVELS` | `['full', 'minimal', 'off']` |
| `OFF_TELEMETRY_TIMEZONE` | `"UTC"` |
| `MAX_TRACK_POINTS` | `256` |
| `MAX_TRACK_CLICKS` | `32` |
| `MAX_IMAGE_DATA_URL_LENGTH` | 每张图片 data URL 最多 `2000000` 个字符 |
| `CHALLENGE_TYPES` | `['SLIDER', 'ICON_PICK', 'SOLID_PICK', 'ROTATE', 'ICON_PAIR', 'SHAPE_COUNT']` |
| `INTERACTION_KINDS` | `['slide', 'click', 'sequence-click', 'rotate', 'pair-click', 'number']` |
| `ANSWER_KINDS` | `['slide', 'click', 'sequence-click', 'rotate', 'number']` |
| `MIN_ROTATE_DIAMETER` / `MAX_ROTATE_DIAMETER` | `80` / `280` |
| `MIN_MAX_VALUE` / `DEFAULT_MAX_VALUE` / `MAX_MAX_VALUE` | `1` / `8` / `10` |
| `BLOCKED_ERROR_CODES` | 包含 `KESTREL_RISK_BLOCKED`、`KESTREL_RATE_LIMITED`、`KESTREL_LICENSE_INVALID` 的集合 |
| `AUTO_REFRESH_ERROR_CODES` | 包含 `KESTREL_MISMATCH`、`KESTREL_EXPIRED` 的集合 |
| `TRANSPORT_ERROR_CODES` | 包含 `KESTREL_NETWORK_ERROR`、`KESTREL_TIMEOUT`、`KESTREL_BAD_RESPONSE`、`KESTREL_ABORTED` 的集合 |
| `CAPTCHA_COPY` | 只读的 `{ 'zh-CN': CaptchaCopy, 'en-US': CaptchaCopy }` 词典 |

## 属性

`KestrelCaptchaProps` 是属性接口，默认值通过 `withDefaults` 应用：

```ts
interface KestrelCaptchaProps {
  apiBase?: string;
  scene?: string;
  siteKey?: string;
  theme?: string;
  locale?: string;
  title?: string;
  showBranding?: boolean;
  mode?: CaptchaMode;
  appearance?: CaptchaAppearance;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  telemetryLevel?: TelemetryLevel;
  requestTimeoutMs?: number;
  autoLoad?: boolean;
  headers?: Record<string, string>;
}
```

| 属性 | 类型 | 默认值 | 详情 |
|---|---|---|---|
| `apiBase` | `string` | `''` | Kestrel 接口的路径前缀。末尾斜杠会被去掉；`''` 或 `'/'` 表示同源。`buildApiUrl` 会把它与 `/v1/challenge` 或 `/v1/verify` 拼接。 |
| `scene` | `string` | `'login'` | 业务场景，随每次出题请求发送。服务端把票据的动作绑定到这个值。请保持非空，并在后端使用同一个字符串。 |
| `siteKey` | `string` | `undefined` | 可选的站点标识。仅在值为真时加入请求。 |
| `theme` | `string` | `undefined` | 可选的服务端视觉主题 id，仅在值为真时加入请求。不是 CSS 主题。内置主题共 16 套：10 套 photo 用于 `SLIDER`/`ROTATE`（默认 `ridge-dawn`），6 套 studio 用于点选/配对/计数（默认 `paper-studio`）；缺失、未知或跨家族 id 会被服务端忽略并回退到家族默认值。请始终以响应里的 `challenge.theme` 为准。 |
| `locale` | `string` | `'zh-CN'` | 界面与题面语言。`en`、`en-*` 标签（不区分大小写，接受 `_`）变为 `en-US`；中文及其他任何标签变为 `zh-CN`。规范化结果既用于组件文案，也作为 `locale` 与 `client.language` 发送。改变它会触发重新加载并丢弃当前票据。 |
| `title` | `string` | 本地化默认值（`安全验证` / `Security check`） | 会先去除首尾空白；非空值替换本地化的次级卡片标题，不做翻译。空值或纯空白回退到该语言的默认标题。Aperture K 头部与字标不受影响。 |
| `showBranding` | `boolean` | `true` | 隐藏或显示内置标识与自定义 `brand` 插槽。只影响显示，保留当前题目和票据。 |
| `mode` | `'inline' \| 'modal'` | `'inline'` | 内嵌模式原地渲染卡片。弹窗模式在打开时把对话框传送到 `body`；请用暴露的 `open()` / `close()` 操作。从弹窗切回内嵌会关闭已打开的对话框。 |
| `appearance` | `'light' \| 'dark'` | `'light'` | 通过 `data-appearance` 选择令牌集。纯视觉变化，不会重新加载题目。 |
| `preferredType` | `ChallengeType` | `undefined` | 实验室/测试提示，仅在提供时发送。只有运营方策略允许该场景使用偏好（例如实验室的精确 `demo` 场景）且存在合规配方时，服务端才会考虑；否则忽略。生产登录/业务动作流程不要传。 |
| `preferredRecipe` | `string` | `undefined` | 实验室/测试用配方提示，仅在提供时发送。场景与资格规则同 `preferredType`；首选配方必须已启用、场景匹配、运行时启用且风险允许。 |
| `telemetryLevel` | `'full' \| 'minimal' \| 'off'` | `'full'` | `minimal` 会在出题请求与校验遥测中把环境信号限制为 `webdriver`、`language` 与 `timezone`，指针与点击采样仍会发送。`off` 不读取环境信号，也不记录指针、点击或时长数据；校验遥测带 `privacyMode: 'off'`、空数组与 `signals: {}`，出题请求使用 `client.signals: {}` 与 `client.timezone: 'UTC'`。 |
| `requestTimeoutMs` | `number` | `30000` | 每次出题与校验请求的超时。有限数值在闭区间 `1000..120000` 内原样使用；缺失、非数值、非有限或超出范围时回退到 `30000`。直接调用 `postJson` / 请求辅助函数时独立使用 `normalizePostJsonTimeoutMs`：同一合法范围，省略或非法 `timeoutMs` 回退 `15000`。 |
| `autoLoad` | `boolean` | `true` | 为 `true` 时，组件在挂载与影响请求的属性变化后自动加载题目。为 `false` 时显示开始按钮；弹窗模式在调用 `open()` 时加载。 |
| `headers` | `Record<string, string>` | `undefined` | 合并到 SDK 默认请求头（`Accept`、`Content-Type`）之上的自定义请求头，适用于 CSRF 令牌等场景。不要在浏览器端放置密钥。 |

### 品牌插槽

`#brand` 在卡片头部渲染接入方的 Logo 或文字，并移除各处默认品牌标识。示例见[品牌识别](THEMING.md#品牌识别)。

### 响应式行为

组件深度监听以下元组：

```ts
[
  apiBase, scene, siteKey, theme, locale, preferredType,
  preferredRecipe, telemetryLevel, requestTimeoutMs, autoLoad, headers,
]
```

其中任意一项变化时，进行中的加载/校验请求会被中止，计时器与票据被清除，错误与题目状态被重置；如果 `autoLoad` 为 `true` 或弹窗处于打开状态，则加载新题目。在 `autoLoad: false` 的内嵌模式下会回到 `idle`。`mode`、`appearance` 与 `title` 不会触发重新加载。把 `mode` 从弹窗切换为内嵌会关闭对话框。

### 请求构造

请求由 `buildChallengeRequest` 与 `postJson` 构造：

- `POST`，带 `Accept: application/json`、`Content-Type: application/json`；
- `credentials: 'same-origin'`；`cache: 'no-store'`；
- 将规范化后的 `requestTimeoutMs`（默认 30,000 毫秒）用于两个端点，并与组件用于取代旧请求的取消控制器组合；
- 自定义 `headers` 最后合并。

`apiBase` 经过去除首尾空白、移除末尾斜杠的规范化。若 `fetch` 在收到响应前失败，SDK 报告 `KESTREL_NETWORK_ERROR`；超时是 `KESTREL_TIMEOUT`；被中止的请求是 `KESTREL_ABORTED`，组件会忽略它。
组件属性不会改变协议，也不会改变服务端自己的超时。直接调用 `postJson`、`requestChallenge` 与 `requestVerify` 时使用 `normalizePostJsonTimeoutMs`：`timeoutMs` 在 `1000..120000` 内原样使用，省略或非法值回退 `REQUEST_TIMEOUT_MS`（`15000`）。

## 事件

组件声明五个事件：

```ts
interface VerifiedEvent {
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

interface FailedEvent {
  code: string;
  message: string;
}

interface CaptchaErrorEvent {
  code: string;
  message: string;
}

interface LoadedEvent {
  challengeId: string;
  type: ChallengeType;
  interaction: InteractionKind;
  prompt: ChallengePrompt;
}
```

| 事件 | 载荷 | 触发时机 |
|---|---|---|
| `verified` | `VerifiedEvent` | 校验响应返回 `result: "PASS"`（载荷含 `challengeId`、`type`），或题目响应返回 `decision: "ALLOW"`（没有 `challengeId` 与 `type`）。 |
| `failed` | `FailedEvent` | 结构化拒绝或本地过期。`code` 是服务端错误码，或客户端失败时的本地 `KESTREL_*` 错误码。`message` 已本地化。 |
| `error` | `CaptchaErrorEvent` | 传输层失败：网络错误、超时、响应格式错误，或意外的客户端异常。`message` 已本地化。 |
| `loaded` | `LoadedEvent` | 题目响应通过校验。`prompt` 是服务端题面对象，包含已本地化的 `text`。 |
| `closed` | 无 | 弹窗通过关闭按钮、遮罩点击、Escape 或 `close()` 关闭。内嵌模式不触发。 |

同一次失败中，`failed` 与 `error` 互斥。组件会捕获失败并触发本地化的 `message`，不显示原始服务端诊断。`verified` 与 `closed` 每次操作只触发一次。组件不会在控制台输出票据或答案。

`ALLOW` 不会触发 `loaded`：该路径从 `loading` 直接进入 `success`，并触发 `verified`。

## 暴露的 API

```ts
interface KestrelCaptchaExpose {
  refresh: () => Promise<void>;
  reset: () => Promise<void>;
  open: () => void;
  close: () => void;
  getState: () => KestrelCaptchaState;
  getTicket: () => string | null;
}
```

| 成员 | 行为 |
|---|---|
| `refresh()` | 调用与刷新按钮相同的内部加载路径。清除票据、答案、错误与计时器，中止进行中的请求，然后请求新题目。加载尝试结束后 Promise 才完成。 |
| `reset()` | 当前与 `refresh()` 是同一操作。用于登录失败路径：丢弃票据与旧答案，再加载新题目。 |
| `open()` | 仅弹窗模式。显示对话框、锁定页面滚动、把焦点移到卡片；如果状态为 `idle`、`error` 或 `blocked`，则加载题目。已经打开时调用无效果。 |
| `close()` | 仅弹窗模式。对话框打开且正在校验时会被忽略。解除页面滚动锁定，取消自动重试，中止进行中的加载（回到 `idle`）并触发 `closed`。把焦点还给打开前聚焦的元素。 |
| `getState()` | 返回状态快照，见下文。 |
| `getTicket()` | 返回当前票据，没有则返回 `null`。票据只在 `success`（或 `ALLOW`）后存在；重新加载或重置会清除它。 |

### 状态快照

```ts
type CaptchaStatus = 'idle' | 'loading' | 'ready' | 'verifying'
  | 'success' | 'error' | 'blocked';

interface CaptchaErrorState {
  code: string;
  message: string;
}

interface KestrelCaptchaState {
  status: CaptchaStatus;
  challengeId: string | null;
  type: ChallengeType | null;
  interaction: InteractionKind | null;
  prompt: ChallengePrompt | null;
  ticket: string | null;
  expiresIn: number | null;
  secondsRemaining: number | null;
  error: CaptchaErrorState | null;
  answer: CaptchaAnswer | null;
}
```

`error` 快照是副本；修改它不会改变组件状态。没有倒计时时 `secondsRemaining` 为 `null`；`ready` 时每秒递减一次，剩余 10 秒或更少时倒计时胶囊使用警告样式，5 秒或更少时使用危险样式。数值每 250 毫秒更新一次，可见文本每秒变化一次。

### 生命周期

```text
idle ──▶ loading ──▶ ready ──▶ verifying ──▶ success
  ▲         │           │           │
  │         ▼           ▼           ├──▶ error ──▶ (auto) loading for MISMATCH / EXPIRED
  └──── error / blocked ◀───────────┘
```

- `loading` 显示骨架屏；`ready` 允许交互；`verifying` 显示忙碌遮罩并锁定输入。
- `success` 保持到调用 `reset()` / `refresh()` 或重新挂载。
- 在 `ready` 状态倒计时归零时，触发 `failed`（`KESTREL_EXPIRED`）、进入 `error`，并安排自动加载新题目。
- 来自 `/v1/verify` 的 `KESTREL_MISMATCH` 与 `KESTREL_EXPIRED`（或本地过期）会在随机 **900–1400 毫秒**后自动换题；旧卡片保持可见但被锁定，并显示本地化的“正在换一题”提示。
- `KESTREL_RISK_BLOCKED`、`KESTREL_RATE_LIMITED` 与 `KESTREL_LICENSE_INVALID` 进入 `blocked`，绝不自动循环。网络、超时、响应格式错误及其他结构化错误进入 `error`，同样不会自动循环。
- `ALLOW` 从 `loading` 进入 `success` 并触发 `verified`，不触发 `loaded`。
- 卸载时会中止请求、清除计时器、恢复页面滚动，不再派发任何状态更新。

### DOM 状态契约

根节点 `.kestrel-captcha` 带有：

| 属性 / 类名 | 取值 |
|---|---|
| `data-state` | `idle`、`loading`、`ready`、`verifying`、`success`、`error`、`blocked` |
| `data-kestrel-ready` | 仅在题目已加载且可交互时为 `"true"`，否则为 `"false"` |
| `data-locale` | 规范化后的 `zh-CN` 或 `en-US` |
| `data-mode` | `inline` 或 `modal` |
| `data-appearance` | `light` 或 `dark` |
| `data-interaction` | 存在题目时为六种交互之一 |
| `data-challenge-type` | 存在题目时为六种题型 id 之一 |
| 类名 | `kestrel-captcha`、`kestrel-captcha--inline` 或 `--modal`、`kestrel-captcha--<status>` |

`.k-card` 同样带有 `data-state`、`data-kestrel-ready` 与 `data-locale`；`.k-canvas--rotate` 还会带有 `is-locked` 与 `is-dragging`；`.k-slider-handle` 带有 `is-dragging`；倒计时使用 `is-warning` / `is-danger`。全部稳定选择器见 [THEMING.md](THEMING.md#类名钩子)。

## 协议类型

以下为包导出的线上协议 TypeScript 结构。

```ts
type ChallengeType = 'SLIDER' | 'ICON_PICK' | 'SOLID_PICK' | 'ROTATE'
  | 'ICON_PAIR' | 'SHAPE_COUNT';

type InteractionKind = 'slide' | 'click' | 'sequence-click' | 'rotate'
  | 'pair-click' | 'number';

type CaptchaMode = 'inline' | 'modal';
type CaptchaAppearance = 'light' | 'dark';
type TelemetryLevel = 'full' | 'minimal' | 'off';
```

### 出题请求与响应

```ts
interface ChallengePrompt {
  key: string;
  params?: Record<string, unknown>;
  text: string;
}

interface ChallengeCanvas { width: number; height: number }

interface ChallengeImages {
  background: string;
  piece?: string;
  inner?: string;
}
// 每个存在的值都是通过校验的内嵌 PNG/JPEG/WebP Base64 data URL。

interface SliderChallengeParams {
  pieceTop: number;
  pieceWidth: number;
  pieceHeight: number;
  maxSlide: number;
}

interface ChallengeParams extends Partial<SliderChallengeParams> {
  maxClicks?: number;
  diameter?: number;   // 80..280
  maxValue?: number;   // 1..10，默认 8
}

interface ChallengeData {
  apiVersion: '1.0';
  decision: 'CHALLENGE';
  protocolVersion?: string;
  challengeId: string;
  type: ChallengeType;
  theme?: string;
  prompt: ChallengePrompt;
  interaction: InteractionKind;
  canvas: ChallengeCanvas;
  images: ChallengeImages;
  params?: ChallengeParams;
  expiresIn: number;
}

interface AllowData {
  apiVersion: '1.0';
  decision: 'ALLOW';
  ticket: string;
  expiresIn: number;
  challengeId?: string;
  type?: ChallengeType;
}

type ChallengeResponse = ChallengeData | AllowData;

interface VerifySuccessResponse {
  apiVersion: '1.0';
  result: 'PASS';
  ticket: string;
  expiresIn: number;
}
```

`ChallengeData` 对应通过校验后的线上响应。`parseChallengeResponse` 会丢弃 `params` 中不认识的字段。`maxClicks` 是正整数；`pair-click` 规范化为 2，`number` 的 `maxValue` 默认 8。解析后的 `expiresIn` 总是正数（题目回退 60，`ALLOW` / `PASS` 回退 120）。

### 客户端描述与遥测

```ts
interface ClientSignals {
  webdriver?: boolean;
  languages?: string[];
  language?: string;
  platform?: string;
  timezone?: string;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  touchPoints?: number;
  screen?: { w: number; h: number };
  viewport?: { w: number; h: number };
  devicePixelRatio?: number;
  cookieEnabled?: boolean;
  /** 仅 full 遥测可选的固定自动化辅助对象类别；从不包含原始值。 */
  automationHints?: string[];
}

interface ClientDescriptor {
  sdkVersion: string;
  timezone: string;
  language: string;
  signals: ClientSignals;
}

interface ChallengeRequest {
  apiVersion: '1.0';
  scene: string;
  siteKey?: string;
  preferredType?: ChallengeType;
  preferredRecipe?: string;
  locale: string;
  theme?: string;
  client: ClientDescriptor;
}

interface TrackPoint { x: number; y: number; t: number }
interface TrackClick { x: number; y: number; t: number; n: number }

interface Telemetry {
  schema: 'track.v1';
  /** 仅在 telemetryLevel === 'off' 时出现。 */
  readonly privacyMode?: 'off';
  durationMs: number;
  pointer: TrackPoint[];
  clicks: TrackClick[];
  signals: ClientSignals;
  locale: string;
}

interface VerifyRequest {
  apiVersion: '1.0';
  challengeId: string;
  answer: CaptchaAnswer;
  telemetry: Telemetry;
}

interface ApiErrorPayload {
  apiVersion?: string;
  code?: string;
  message?: string;
  requestId?: string;
}
```

`ClientSignals` 的所有字段都是可选的，因为 `collectSignals('off')` 不读取环境 API，直接返回 `{}`。`full` 与 `minimal` 会填充 [PROTOCOL.md](PROTOCOL.md#客户端信号)中列出的字段；只有 `full` 可能包含可选的 `automationHints` 类别列表。`privacyMode: 'off'` 只出现在 `off` 的校验遥测中，从不出现在 `full`/`minimal` 遥测或出题请求中。它由客户端提供，可被伪造，表示显式退出而非身份认证。

### 答案

```ts
interface SlideAnswer {
  kind: 'slide';
  x: number;                         // 0..10000
}

interface ClickAnswer {
  kind: 'click';
  points: NormalizedPoint[];         // SDK 校验为 1 或 2 个点
}

interface SequenceClickAnswer {
  kind: 'sequence-click';
  points: NormalizedPoint[];         // 1..8 个点
}

interface RotateAnswer {
  kind: 'rotate';
  angle: number;                     // 0..359 的整数，顺时针
}

interface NumberAnswer {
  kind: 'number';
  value: number;                     // SDK 校验为 1..10 的整数
}

interface NormalizedPoint { x: number; y: number }

type CaptchaAnswer =
  | SlideAnswer
  | ClickAnswer
  | SequenceClickAnswer
  | RotateAnswer
  | NumberAnswer;

type AnswerKind = CaptchaAnswer['kind'];
```

`isCaptchaAnswer` 强制要求整数（适用时）、`0..10000` 的归一化坐标、`click` 为 1–2 个点、`sequence-click` 为 1–8 个点、旋转角为 `0..359`、数字值为 `1..10`。`serializeAnswer` 返回分离的普通对象，并对非法输入抛出错误码为 `KESTREL_BAD_REQUEST` 的 `KestrelRequestError`。

全部导出类型名称：`ChallengeType`、`InteractionKind`、`CaptchaStatus`、`CaptchaMode`、`CaptchaAppearance`、`TelemetryLevel`、`NormalizedPoint`、`RelativePoint`、`TrackPoint`、`TrackClick`、`SlideAnswer`、`ClickAnswer`、`SequenceClickAnswer`、`RotateAnswer`、`NumberAnswer`、`CaptchaAnswer`、`AnswerKind`、`ClientSignals`、`ClientDescriptor`、`ChallengePrompt`、`ChallengeCanvas`、`ChallengeImages`、`SliderChallengeParams`、`ChallengeParams`、`ChallengeData`、`AllowData`、`ChallengeResponse`、`VerifySuccessResponse`、`ChallengeRequest`、`Telemetry`、`VerifyRequest`、`ApiErrorPayload`、`VerifiedEvent`、`FailedEvent`、`CaptchaErrorEvent`、`LoadedEvent`、`CaptchaErrorState`、`KestrelCaptchaState`、`KestrelCaptchaProps`、`KestrelCaptchaExpose`、`PointerSample`、`ClickSample`、`SupportedLocale`、`CaptchaCopy`、`ChallengeRequestOptions`、`PostJsonOptions`、`TelemetryInput`、`VerifyTelemetryInput`、`RectLike`、`ClickSampleEventLike` 与 `KestrelRequestErrorOptions`。

## 函数与辅助工具

下列函数都从包根导出；适用时可以使用仅类型导入。

### 请求辅助函数（client）

```ts
function normalizeApiBase(apiBase?: string | null): string;
function buildApiUrl(apiBase: string | null | undefined, path: string): string;
function normalizeRequestTimeoutMs(value: unknown): number;
function normalizePostJsonTimeoutMs(value: unknown): number;
function buildChallengeRequest(options: ChallengeRequestOptions): ChallengeRequest;
function postJson<T = unknown>(url: string, body: unknown, options?: PostJsonOptions): Promise<T>;
function requestChallenge(apiBase: string, request: ChallengeRequest, options?: PostJsonOptions): Promise<unknown>;
function requestVerify(apiBase: string, request: VerifyRequest, options?: PostJsonOptions): Promise<unknown>;
```

`ChallengeRequestOptions` 包含必填的 `scene`，以及可选的 `locale`、`siteKey`、`theme`、`preferredType`、`preferredRecipe` 与 `telemetryLevel`。`PostJsonOptions` 为 `{ headers?: Record<string, string>; signal?: AbortSignal; timeoutMs?: number }`。`postJson`、`requestChallenge` 与 `requestVerify` 用 `normalizePostJsonTimeoutMs(value)` 校验 `timeoutMs`：闭区间 `1000..120000` 内的有限数值原样使用，省略或非法值（例如 0、负数、NaN、Infinity、字符串或越界值）回退到 `REQUEST_TIMEOUT_MS`（`15000`）。`normalizeRequestTimeoutMs(value)` 是组件的属性规范化函数：同样保留该区间，其他输入返回 `DEFAULT_REQUEST_TIMEOUT_MS`（`30000`）。两个规范化函数彼此独立，组件与直接辅助函数各有自己的回退值。

`buildChallengeRequest` 会规范化语言，并把结果同时用于 `request.locale` 与 `request.client.language`。它用 `collectSignals(options.telemetryLevel ?? 'full')` 采集信号，总是添加 `sdkVersion: "2.0.0"`，且仅在传入值为真时加入可选字段。`telemetryLevel: 'off'` 时，`client.signals` 为 `{}`，不访问任何环境 API，`client.timezone` 是固定占位 `"UTC"`，且不带 `automationHints` 或 `privacyMode`。例如：

```ts
const body = buildChallengeRequest({ scene: 'login', locale: 'en-GB', siteKey: 'portal' });
// {
//   apiVersion: '1.0',
//   scene: 'login',
//   locale: 'en-US',
//   siteKey: 'portal',
//   client: {
//     sdkVersion: '2.0.0',
//     timezone: 'Asia/Shanghai',
//     language: 'en-US',
//     signals: { /* 完整信号集，以及规范化后的请求语言 */ }
//   }
// }
```

`requestChallenge` / `requestVerify` 只是把 `apiBase` 与 `/v1/challenge` / `/v1/verify` 拼接后调用 `postJson` 的薄封装，返回原始 JSON；请用 `parseChallengeResponse` / `parseVerifyResponse` 校验。

### 协议辅助函数（protocol）

```ts
function isRecord(value: unknown): value is Record<string, unknown>;
function isChallengeType(value: unknown): value is ChallengeType;
function isInteractionKind(value: unknown): value is InteractionKind;
function isAnswerKind(value: unknown): value is AnswerKind;
function parseImageDataUrl(value: unknown): string | undefined;
function parseChallengeResponse(payload: unknown): ChallengeResponse;
function parseVerifyResponse(payload: unknown): VerifySuccessResponse;
function isCancelledError(error: unknown): boolean;
function isCaptchaAnswer(value: unknown): value is CaptchaAnswer;
function serializeAnswer(answer: CaptchaAnswer): CaptchaAnswer;
```

- `parseImageDataUrl` 只接受小写的 `data:image/png;base64,`、`data:image/jpeg;base64,`、`data:image/jpg;base64,`（规范化为 `image/jpeg`）与 `data:image/webp;base64,`。Base64 载荷必须非空、使用带填充的标准 Base64、长度为 4 的倍数、未使用尾部位为规范零值，且不含空白或控制字符。每个完整 data URL 最多 `MAX_IMAGE_DATA_URL_LENGTH`（2,000,000）个字符。远程与协议相对 URL、`javascript:`、SVG/HTML data URL、`data:text`、畸形 Base64 与超长值都返回 `undefined`。返回值是根据规范前缀与已校验载荷重新构造的字符串，从不原样回显输入。
- `parseChallengeResponse` 对非法载荷抛出错误码为 `KESTREL_BAD_RESPONSE`、`transport: true` 的 `KestrelRequestError`。完整校验规则见 [PROTOCOL.md](PROTOCOL.md#sdk-侧的响应校验)。
  `background` 必须通过 `parseImageDataUrl`；可选的 `piece` 与 `inner` 只要存在且不是 `null` 也必须通过。失败时抛出通用的 `KESTREL_BAD_RESPONSE`，不回显不受信任的图片字符串。组件的每个 `<img :src>` 都只绑定已校验的 `images` 条目，且未使用 `v-html`。
- `parseVerifyResponse` 要求 `result === "PASS"` 与非空 `ticket`；缺少 `expiresIn` 时回退为 120。
- `isCancelledError` 仅对错误码为 `KESTREL_ABORTED` 的 `KestrelRequestError` 返回真。
- `serializeAnswer` 返回只含规范化字段的新普通对象，并对非法答案抛出非传输层的 `KESTREL_BAD_REQUEST`。

### 遥测辅助函数（telemetry）

```ts
function monotonicNow(): number;
function isTelemetryLevel(value: unknown): value is TelemetryLevel;
function normalizeTelemetryLevel(value: unknown): TelemetryLevel;
function collectSignals(level?: TelemetryLevel): ClientSignals;
function buildTelemetry(input: TelemetryInput): Telemetry;
function buildVerifyTelemetry(input: VerifyTelemetryInput): Telemetry;

interface TelemetryInput {
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  signals: ClientSignals;
  locale: string;
  endTime?: number;
  level?: TelemetryLevel;
}

interface VerifyTelemetryInput {
  level: TelemetryLevel;
  startTime: number | null;
  pointer: readonly TrackPoint[];
  clicks: readonly TrackClick[];
  locale: string;
  endTime?: number;
}
```

`monotonicNow` 在可用时使用 `performance.now()`，否则使用 `Date.now()`。`TELEMETRY_LEVELS` 为 `['full', 'minimal', 'off']`；`isTelemetryLevel` 是它的运行时判断函数。`normalizeTelemetryLevel` 保留精确的 `'off'` 与 `'minimal'` 值，其他输入一律回退到 `'full'`，因此显式的 `off` 绝不会被升级。`collectSignals('off')` 在访问 `navigator`、`screen`、`window` 或 `Intl` 之前就返回 `{}`；`full` 与 `minimal` 返回 [PROTOCOL.md](PROTOCOL.md#客户端信号)中描述的对象。

`buildTelemetry` 计算取整且非负的 `durationMs`（只要单调时钟下的交互已开始且未倒退，至少为 1 毫秒），把 `pointer` 抽稀到 256 个点（保留首尾），并保留最近 32 条 `clicks`。它不会修改输入。`level: 'off'` 不读取时钟，也不管传入的缓冲区，直接返回 `{ schema: 'track.v1', privacyMode: 'off', durationMs: 0, pointer: [], clicks: [], signals: {}, locale }`。`full` 与 `minimal` 结果不含 `privacyMode`。`buildVerifyTelemetry` 在 `full`/`minimal` 提交时采集信号，在 `off` 时返回同样的空退出载荷，且不调用 `collectSignals`。`endTime` 是可注入的时钟，用于确定性测试。

### 工具函数（utils）

```ts
function clamp(value: number, min: number, max: number): number;
function clamp01(value: number): number;
function roundNormalized(progress: number): number;
function toNormalizedPoint(clientX: number, clientY: number, rect: RectLike): NormalizedPoint;
function toRelativePoint(clientX: number, clientY: number, rect: RectLike): RelativePoint;
function resolveClickSamplePoint(
  event: ClickSampleEventLike,
  rootRect: RectLike | null | undefined,
  targetRect?: RectLike | null,
): RelativePoint;
function slideProgressToNormalized(progress: number): number;
function sampleTrack<T>(points: readonly T[], maxPoints?: number): T[];
function normalizeAngle(angle: number): number;
function shortestAngleDelta(from: number, to: number): number;
function pointerAngle(centerX: number, centerY: number, clientX: number, clientY: number): number;
function rotateAnswerAngle(angle: number): number;
```

`RectLike` 为 `{ left: number; top: number; width: number; height: number }`。这些是各交互使用的纯坐标、采样与角度计算。`clamp01` 把非有限值映射为 0 或 1；`toRelativePoint` 限制在矩形内；`toNormalizedPoint` 取整到 `0..10000`；`pointerAngle` 在屏幕空间中顺时针；`rotateAnswerAngle` 取整到 `0..359`。
`resolveClickSamplePoint` 对真实点击使用指针坐标；对键盘/屏幕阅读器激活（`detail === 0`），在两个矩形都可测量时取被激活按键的中心，否则回退到根节点中心。`ClickSampleEventLike` 为 `{ detail?: number; clientX?: number; clientY?: number }`。

### 本地化辅助函数

```ts
type SupportedLocale = 'zh-CN' | 'en-US';

function normalizeLocale(locale?: string): SupportedLocale;
function isZhLocale(locale?: string): boolean;
function getCopy(locale?: string): CaptchaCopy;
function getErrorMessage(code: string, locale?: string, serverMessage?: string): string;
function formatCopy(template: string, values: Record<string, string | number>): string;
```

- `normalizeLocale`：`en`、`en-*` → `en-US`；其他任何值（包括 `zh-*`、空值、缺失与未知标签）→ `zh-CN`。
- `isZhLocale`：规范化结果为 `zh-CN` 时返回真。
- `getCopy`：返回该语言完整的 `CaptchaCopy` 词典。
- `getErrorMessage`：把已知协议错误码或 HTTP 回退映射为本地化文案，否则返回本地化的通用消息。第三个参数仅为向后兼容保留，会被刻意忽略 —— 未知的服务端诊断永远不会被渲染。
- `formatCopy`：用传入值替换 `{name}` 占位符。

`CaptchaCopy` 包含 `title`、`start`、`startHint`、`loading`、`verifying`、`refresh`、`close`、`retry`、`clear`、`successTitle`、`successHint`、`allowSuccessHint`、`slideLabel`、`slideHint`、`clickHint`、`sequenceHint`、`sequenceProgress`、`rotateLabel`、`rotateHint`、`rotateAngle`、`pairLabel`、`pairHint`、`pairProgress`、`numberLabel`、`numberHint`、`numberKeyLabel`、`seconds`、`timerLabel`、`autoRetrying`、`protectedBy`、`brand`、`keyboardHint`、`imageLabelFallback`、`errorTitle`、`errorRetryHint`、`idleHint` 与 `progressLabel`。`CAPTCHA_COPY` 以只读形式暴露两份完整词典。

### 错误（errors）

```ts
class KestrelRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly transport: boolean;
  constructor(code: string, message: string, options?: KestrelRequestErrorOptions);
}

interface KestrelRequestErrorOptions {
  status?: number;
  requestId?: string;
  transport?: boolean;
  cause?: unknown;
}
```

`code` 是协议错误码或 SDK 本地的 `KESTREL_*` 错误码。`transport` 对网络、超时、主动中止与响应格式错误为真。组件对传输层失败触发 `error`，对结构化拒绝触发 `failed`。原始异常在存在时挂在 `cause` 上。

## 无障碍

无障碍行为内建于组件模板与样式：

- **语义。** 内嵌卡片是 `<section role="region">`，以标题作为标签。弹窗卡片是 `role="dialog"`，带 `aria-modal="true"` 与相同标题标签。加载或校验期间设置 `aria-busy`。题面使用 `aria-live="polite"` 播报。
- **滑块。** 手柄是可聚焦的 `role="slider"`，带 `aria-orientation="horizontal"`、`aria-valuemin="0"`、`aria-valuemax="10000"`、取整后的 `aria-valuenow` 与百分比 `aria-valuetext`。方向键左右每次改变进度 1%（按 Shift 为 2%），Home/End 跳到 0%/100%，Enter/Space 提交。指针与触摸都可拖动；释放时低于 2% 会回弹且不提交。
- **旋转。** 画布是可聚焦的 `role="slider"`，带 `aria-valuemin="0"`、`aria-valuemax="359"` 与本地化 `aria-valuetext`。方向键每次旋转 2°（按 Shift 为 10°），Home 归零，Enter/Space 提交。指针拖动至少转过 2° 才会在释放时提交。
- **点选、顺序与配对。** 画布是 `role="img"`，以题面为标签，并由键盘提示描述。方向键每次移动可见目标光标画布的 2%（按 Shift 为 5%），Enter/Space 确认。命中区域就是整个画布；键盘光标是为无法使用指针瞄准的用户提供的无障碍替代方式。
- **数字键盘。** 带标签的 `role="group"`，由原生按钮组成，`aria-label` 为 `"Number N"` / `"数字 N"`；选中按键立即提交并记录一条点击采样（键盘激活取按键中心）。
- **焦点。** `:focus-visible` 使用 `--kst-focus` 颜色的 2px 轮廓，并在已定义处叠加 `--kst-focus-ring` 光晕。禁用的控件被移出 Tab 顺序。弹窗模式把焦点移到卡片，在对话框内循环 Tab/Shift+Tab，在校验中不响应 Escape，点击遮罩可关闭，锁定页面滚动，并在关闭后把焦点还给打开前聚焦的元素。
- **实时区域与警报。** 错误使用 `role="alert"`；成功使用 `role="status"` 与 `aria-live="polite"`；进度行是礼貌播报的实时区域；倒计时使用 `role="timer"`、`aria-live="off"` 与本地化 `aria-label`。
- **动效与尺寸。** `prefers-reduced-motion: reduce` 会折叠动画与过渡。滑块手柄为 48×40px，轨道高 48px；图标按钮 36px；数字按键至少 46px（380px 视口宽度下为 44px）。卡片最宽 420px。
- **测试。** 自动化测试包含模板检查、本地化文案检查与 jsdom 组件测试。请把上述内容视为模板实现层面的保证，并在自己的辅助技术组合中测试；当前质量门禁见 [FAQ.md](FAQ.md#测试与浏览器支持情况如何)。

## 相关文档

- [PROTOCOL.md](PROTOCOL.md) —— HTTP 请求、响应、遥测限制、错误码、票据与版本兼容。
- [INTEGRATION.md](INTEGRATION.md) —— 安装、登录流程、后端示例、弹窗模式、SSR。
- [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) —— 内联与延迟弹窗登录，以及 Passkey/MFA/SSO/敏感操作的接入策略。
- [THEMING.md](THEMING.md) —— 令牌、类名钩子、暗色外观与尺寸。
- [FAQ.md](FAQ.md) —— 故障排查。
