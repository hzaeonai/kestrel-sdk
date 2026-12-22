# Kestrel `/v1` HTTP 协议

[English](../PROTOCOL.md) | **简体中文**

本文说明 `@hzaeonai/kestrel-vue3` v2.0.1 使用的 HTTP 协议。Kestrel 服务端是单独授权的产品；这份规范让 SDK 使用者、接入方与审计人员无需服务端源码也能理解线上契约。SDK 是采用 [Apache-2.0](../../LICENSE) 许可证的浏览器端客户端，不包含题目生成、答案求解或票据消费。

协议通过 HTTP 传输 JSON。请求与响应都是 UTF-8 JSON，字段采用小驼峰命名。图片是服务端生成的 data URL。所有 id、票据与答案都是不透明字符串或受限数值，客户端必须把它们当作数据处理。

## 端点与传输

所有路径都相对于配置的接口前缀（组件上的 `apiBase`）：

| 方法 | 路径 | 用途 |
|---|---|---|
| `POST` | `{apiBase}/v1/challenge` | 请求题目，或收到带票据的 `ALLOW`。 |
| `POST` | `{apiBase}/v1/verify` | 提交一次答案与遥测，收到带票据的 `PASS`。 |

SDK 的默认 `apiBase` 是 `''`，因此会请求同源的 `/v1/challenge` 与 `/v1/verify`。Kestrel 服务端默认上下文路径是 `/kestrel`；部署在那里时请传 `api-base="/kestrel"`。`apiBase` 末尾的斜杠会被去掉。也可以把 `https://captcha.example.com/kestrel` 这样的完整地址作为 `apiBase`，但需要满足 CORS 规则（见 [FAQ](FAQ.md#cors-与网络)）。

SDK 发送请求时使用：

- `POST`，并带有 `Accept: application/json` 与 `Content-Type: application/json`；
- `credentials: 'same-origin'` 与 `cache: 'no-store'`；
- 由组件的 `requestTimeoutMs` 决定的 `AbortController` 超时（默认 `30000` 毫秒；合法有限值为 `1000..120000`，非法值回退 `30000`）；
- 跨源请求不会携带 Cookie（仅同源凭据）；如需认证，请由后端通过 `headers` 提供显式 `Authorization` 请求头。

超时是客户端行为，不改变任何协议字段或服务端自己的限制。直接调用 `postJson`、`requestChallenge` 与 `requestVerify` 时使用 `normalizePostJsonTimeoutMs`：同样保留 `1000..120000` 的 `timeoutMs`，省略或非法值回退 `15000` 毫秒。

Kestrel 服务端会为出题、校验与错误响应标记 `Cache-Control: no-store`、`Pragma: no-cache` 与 `X-Content-Type-Options: nosniff`。成功响应使用 HTTP 200；错误使用[错误与状态码](#错误与状态码)中列出的 HTTP 状态。

## 1. 请求题目

`POST {apiBase}/v1/challenge`

### 请求体

```json
{
  "apiVersion": "1.0",
  "scene": "login",
  "siteKey": "portal",
  "theme": "ridge-dawn",
  "locale": "zh-CN",
  "client": {
    "sdkVersion": "2.0.1",
    "timezone": "Asia/Shanghai",
    "language": "zh-CN",
    "signals": {
      "webdriver": false,
      "languages": ["zh-CN", "en-US"],
      "language": "zh-CN",
      "platform": "Win32",
      "timezone": "Asia/Shanghai",
      "hardwareConcurrency": 8,
      "touchPoints": 0,
      "screen": { "w": 1920, "h": 1080 },
      "viewport": { "w": 1440, "h": 900 },
      "devicePixelRatio": 1,
      "cookieEnabled": true
    }
  }
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `apiVersion` | 是 | `"1.0"`。服务端也接受 `"1"`，其他非空版本返回 `400 KESTREL_BAD_REQUEST`。 |
| `scene` | 是 | 业务场景，1–40 个字符，取自 `[A-Za-z0-9_.:-]`。校验通过后签发的票据绑定到这个值。SDK 默认使用 `"login"`。 |
| `locale` | 是 | SDK 发送 `zh-CN` 或 `en-US`。直接调用服务端时，服务端识别 `en*` 与 `zh*`；缺失或未知标签会回退到服务端配置的默认语言。 |
| `client` | 是 | 客户端描述：`sdkVersion`、`timezone`、`language` 与 `signals`。在 SDK 中，`client.language` 就是规范化后的请求语言。 |
| `siteKey` | 否 | 可选的站点标识，原样传递。未提供时省略。 |
| `theme` | 否 | 可选的服务端主题 id，格式为 `[A-Za-z0-9_-]{1,32}`。16 套内置主题分为十套 **photo**（用于 `SLIDER`/`ROTATE`，默认 `ridge-dawn`）与六套 **studio**（用于 `ICON_PICK`/`SOLID_PICK`/`ICON_PAIR`/`SHAPE_COUNT`，默认 `paper-studio`）。只有 id 属于所选题型家族时服务端才采用；缺失、未知、格式错误或跨家族 id 回退为该家族默认值；响应中的 `theme` 始终是实际使用的主题。未提供时省略。 |
| `preferredType` | 否 | 六种题型 id 之一。实验室/测试提示，只有服务端策略允许该精确场景使用偏好（例如演示/实验室场景）、存在合规配方且风险策略允许时才会被考虑；绝不凌驾于风险、停用配方、场景/资格或服务端固定策略之上。生产登录/业务动作流程请省略。 |
| `preferredRecipe` | 否 | 服务端配方 id。场景/权限与资格规则同 `preferredType`；合规的首选配方先于合规的首选题型被考虑。SDK 不会猜测有效配方。 |
| `client.signals` | 是 | 下文描述的环境信号。 |

SDK 会省略可选字段，而不是发送 `null`。

内置 photo 家族为 `ridge-dawn`（默认）、`quiet-coast`、`city-rain`、
`forest-path`、`desert-dusk`、`alpine-lake`、`harbor-town`、`golden-field`、
`snow-road`、`island-cliff`；studio 家族为 `paper-studio`（默认）、
`blueprint`、`plaster-wall`、`linen`、`slate`、`terrazzo`。只有运营方为该场景
开启偏好时，服务端才会接受 `preferredRecipe`/`preferredType`（例如实验室的精确
`demo` 场景）；生产登录场景请勿发送并交由服务端策略决定。

### 客户端信号

`client.signals` 由 `collectSignals(telemetryLevel)` 生成。默认 `telemetryLevel="full"` 时，SDK 发送浏览器实际提供的字段：

| 信号 | 来源 / 类型 | `minimal` 时保留 |
|---|---|---|
| `webdriver` | `navigator.webdriver`，布尔值 | 是 |
| `language` | `navigator.language`，字符串 | 是 |
| `timezone` | `Intl.DateTimeFormat().resolvedOptions().timeZone` 返回的 IANA 时区，失败时回退到 `UTC` | 是 |
| `languages` | `navigator.languages`，字符串数组 | 否 |
| `platform` | `navigator.platform`，字符串 | 否 |
| `hardwareConcurrency` | `navigator.hardwareConcurrency`，为有限数值时发送 | 否 |
| `deviceMemory` | `navigator.deviceMemory`，为有限数值时发送 | 否 |
| `touchPoints` | `navigator.maxTouchPoints`，为有限数值时发送 | 否 |
| `screen` | `screen.width` / `screen.height` 组成的 `{ w, h }` | 否 |
| `viewport` | `window.innerWidth` / `window.innerHeight` 组成的 `{ w, h }` | 否 |
| `devicePixelRatio` | `window.devicePixelRatio`，为有限数值时发送 | 否 |
| `cookieEnabled` | `navigator.cookieEnabled`，布尔值 | 否 |
| `automationHints` | 可选的有界固定类别列表（`playwright`、`webdriver-globals`、`chromedriver-globals`、`phantom-nightmare`），仅根据已知浏览器全局辅助对象名称判断，从不读取原始值 | 否 |

`telemetryLevel="minimal"` 只保留 `webdriver`、`language` 与 `timezone`。`automationHints` 只出现在 `full` 模式且存在已知辅助对象时。该提示可选、可伪造，隐身脚本或操作系统级 computer-use 自动化可能完全没有这些特征；服务端可因此加 30 分 `AUTOMATION_HINT`，但不会只凭该提示阻断。SDK 不读取表单字段、页面文本、存储内容或 Cookie。信号是可能被伪造的风险特征，不是身份凭据。

`telemetryLevel="off"` 时，`collectSignals('off')` 不读取 `navigator`、`screen`、`window` 或 `Intl`，直接返回 `{}`。出题请求因此包含 `client.signals: {}`，不带 `automationHints`，并用固定占位 `client.timezone: "UTC"` 保持必填信封完整；`client.language` 仍是规范化语言。此模式无法上报 `webdriver` 或自动化辅助提示。出题请求从不包含 `privacyMode` 标记（它只出现在下文的校验遥测中）。

### 题目响应（`decision: "CHALLENGE"`）

成功响应为 HTTP 200。题目响应的结构如下：

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_9f2c1a7b8d3e4f50",
  "type": "SLIDER",
  "theme": "ridge-dawn",
  "prompt": { "key": "slider.align", "params": {}, "text": "拖动拼图块，使其与缺口对齐" },
  "interaction": "slide",
  "canvas": { "width": 360, "height": 240 },
  "images": {
    "background": "data:image/jpeg;base64,...",
    "piece": "data:image/png;base64,..."
  },
  "params": {
    "pieceTop": 74,
    "pieceWidth": 88,
    "pieceHeight": 64,
    "maxSlide": 272
  },
  "expiresIn": 60
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `apiVersion` | 字符串 | `"1.0"`。 |
| `protocolVersion` | 字符串，可选 | 服务端协议版本，当前为 `"1.0"`。SDK 接受该字段但不强制要求。 |
| `decision` | 字符串 | `"CHALLENGE"` 或 `"ALLOW"`。 |
| `challengeId` | 字符串 | 不透明题目标识，供 `/v1/verify` 使用。同一道题最多只能校验一次。 |
| `type` | 字符串 | `SLIDER`、`ICON_PICK`、`SOLID_PICK`、`ROTATE`、`ICON_PAIR`、`SHAPE_COUNT` 之一。 |
| `theme` | 字符串，可选 | 实际用于生成图片的主题 id。 |
| `prompt` | 对象 | `{ key, text }`，可带 `params`。`text` 已按请求语言本地化，是展示给用户的题目说明。 |
| `interaction` | 字符串 | `slide`、`click`、`sequence-click`、`rotate`、`pair-click`、`number` 之一，必须按下文规则与 `type` 匹配。 |
| `canvas` | 对象 | 题目的逻辑 `{ width, height }`。内置题型使用 360×240 逻辑单位；SDK 按宽高比缩放。不要写死尺寸。 |
| `images` | 对象 | 服务端生成的内嵌位图 data URL：始终有 `background`，滑块还有 `piece`，旋转还有 `inner`。每个存在的值都必须通过下文[SDK 侧的响应校验](#sdk-侧的响应校验)中的严格图片白名单。 |
| `params` | 对象 | 按题型变化的渲染提示，见下方六种结构。 |
| `expiresIn` | 数值 | 题目有效期（秒）。SDK 据此开始倒计时；字段缺失或非正数时按 60 秒处理。 |

响应从不包含目标坐标、图形列表、答案值、容差或命中半径。浏览器绘制题目所需的内容都在响应中；服务端判定答案所需的内容只留在服务端。

### 六种题目结构

下面的示例仅用于说明。Base64 图片内容已省略；每个示例后面给出的 `answer` 是 SDK 将要提交到 `/v1/verify` 的答案，**不属于**题目响应。

`ICON_PICK` 与 `SOLID_PICK` 都可以根据服务端配方使用 `click` 或 `sequence-click`。示例分别展示其中一种变体；允许的配对关系如下：

| `type` | 允许的 `interaction` | `images` | 必须提供 / 规范化后的 `params` |
|---|---|---|---|
| `SLIDER` | `slide` | `background`、`piece` | `pieceTop`、`pieceWidth`、`pieceHeight`、`maxSlide` |
| `ICON_PICK` | `click` 或 `sequence-click` | `background` | `maxClicks`（单点题为 1） |
| `SOLID_PICK` | `click` 或 `sequence-click` | `background` | `maxClicks`（单点题为 1） |
| `ROTATE` | `rotate` | `background`、`inner` | `diameter`（80–280，逻辑单位） |
| `ICON_PAIR` | `pair-click` | `background` | `maxClicks`（规范化为 2） |
| `SHAPE_COUNT` | `number` | `background` | `maxValue`（默认 8，限制在 1–10） |

#### `SLIDER` —— `slide`

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_9f2c1a7b8d3e4f50",
  "type": "SLIDER",
  "theme": "ridge-dawn",
  "prompt": { "key": "slider.align", "text": "拖动拼图块，使其与缺口对齐" },
  "interaction": "slide",
  "canvas": { "width": 360, "height": 240 },
  "images": {
    "background": "data:image/jpeg;base64,...",
    "piece": "data:image/png;base64,..."
  },
  "params": { "pieceTop": 74, "pieceWidth": 88, "pieceHeight": 64, "maxSlide": 272 },
  "expiresIn": 60
}
```

- `pieceTop`、`pieceWidth`、`pieceHeight` 使用逻辑画布单位。`pieceWidth` 必须小于 `canvas.width`，`pieceHeight` 不能大于 `canvas.height`，`pieceTop` 不能为负。`maxSlide` 是拼图块的水平移动范围（内置配方为 `canvas.width - pieceWidth`）。SDK 会把过大的 `maxSlide` 限制在画布实际可容纳的范围内。
- 答案为 `{ "kind": "slide", "x": 6840 }`。`x` 的范围是 `0..10000`，表示在逻辑滑动范围内的进度。拼图块在屏幕上的位置是 `progress × maxSlide`；答案不是像素坐标。

#### `ICON_PICK` —— `click`（单点示例）

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_2b7d4c1e9a0f6351",
  "type": "ICON_PICK",
  "theme": "paper-studio",
  "prompt": { "key": "icon.pick", "text": "点击最大的星形" },
  "interaction": "click",
  "canvas": { "width": 360, "height": 240 },
  "images": { "background": "data:image/jpeg;base64,..." },
  "params": { "maxClicks": 1 },
  "expiresIn": 60
}
```

- 答案：`{ "kind": "click", "points": [{ "x": 2137, "y": 4821 }] }`，只包含一个归一化点。坐标是相对逻辑画布宽高的整数，范围为 `0..10000`。
- 该题型的顺序配方使用 `"interaction": "sequence-click"`，并把 `params.maxClicks` 设为要求的顺序点选数量；见下一种结构。

#### `SOLID_PICK` —— `sequence-click`（顺序点选示例）

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_64a1e8f0c2b97d33",
  "type": "SOLID_PICK",
  "theme": "blueprint",
  "prompt": { "key": "solid.sequence", "text": "按从大到小的顺序点击立体图形" },
  "interaction": "sequence-click",
  "canvas": { "width": 360, "height": 240 },
  "images": { "background": "data:image/jpeg;base64,..." },
  "params": { "maxClicks": 3 },
  "expiresIn": 60
}
```

- 答案：`{ "kind": "sequence-click", "points": [{ "x": 1120, "y": 3900 }, { "x": 5200, "y": 6100 }, { "x": 8100, "y": 2400 }] }`。按顺序匹配，必须按用户点击的先后提交互不相同的点。`maxClicks` 是正整数；SDK 会收集恰好这么多个点后再提交。单点配方使用 `click` 与 `maxClicks: 1`。

#### `ROTATE` —— `rotate`

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_0d3f6a8b1c2e7f44",
  "type": "ROTATE",
  "theme": "quiet-coast",
  "prompt": { "key": "rotate.align", "text": "拖动内圈，使其与背景对齐" },
  "interaction": "rotate",
  "canvas": { "width": 360, "height": 240 },
  "images": {
    "background": "data:image/jpeg;base64,...",
    "inner": "data:image/png;base64,..."
  },
  "params": { "diameter": 160 },
  "expiresIn": 60
}
```

- `inner` 是正方形 PNG，圆盘之外透明。`diameter` 是内圈在逻辑画布单位下的直径，范围 80–280；超出范围的响应会被 SDK 视为格式错误。
- 答案为 `{ "kind": "rotate", "angle": 52 }`，即用户施加的顺时针整度数，范围 `0..359`，`0` 表示服务端下发的初始方向。角度差多少算通过由服务端决定。

#### `ICON_PAIR` —— `pair-click`

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_51e7c3a9d0b42f68",
  "type": "ICON_PAIR",
  "theme": "linen",
  "prompt": { "key": "pair.match", "text": "选出两个完全相同的图形" },
  "interaction": "pair-click",
  "canvas": { "width": 360, "height": 240 },
  "images": { "background": "data:image/jpeg;base64,..." },
  "params": { "maxClicks": 2 },
  "expiresIn": 60
}
```

- 答案：`{ "kind": "click", "points": [{ "x": 2200, "y": 3300 }, { "x": 7700, "y": 6200 }] }`。必须恰好两个点，按点击顺序记录；两点选择同一对完全相同的图形，顺序不限。SDK 对 `pair-click` 始终把 `params.maxClicks` 规范化为 2。

#### `SHAPE_COUNT` —— `number`

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "CHALLENGE",
  "challengeId": "ch_8a6f1e2d4c3b5a70",
  "type": "SHAPE_COUNT",
  "theme": "terrazzo",
  "prompt": { "key": "count.choose", "text": "数一数图中有几个三角形，选择对应的数字" },
  "interaction": "number",
  "canvas": { "width": 360, "height": 240 },
  "images": { "background": "data:image/jpeg;base64,..." },
  "params": { "maxValue": 8 },
  "expiresIn": 60
}
```

- 数字键盘渲染 `1..params.maxValue`。默认值为 8；SDK 会把它限制为 `1..10` 的整数。答案为 `{ "kind": "number", "value": 4 }`。

### 静默放行（`decision: "ALLOW"`）

服务端策略允许静默通过时，`/v1/challenge` 可以直接返回 HTTP 200 的票据，而不下发题目：

```json
{
  "apiVersion": "1.0",
  "protocolVersion": "1.0",
  "decision": "ALLOW",
  "ticket": "kt_...",
  "expiresIn": 120
}
```

`ALLOW` 没有 `challengeId`、`type`、`prompt`、`canvas` 或图片。SDK 会触发 `verified`，载荷为 `{ ticket, expiresIn }`（没有 `challengeId` 与 `type`），并进入 `success`。使用方必须像处理 `PASS` 一样消费后端票据。该票据同样只能使用一次、有有效期，并绑定请求中的 `scene`。

### SDK 侧的响应校验

`parseChallengeResponse` 会在渲染前校验载荷。校验失败会变成传输层错误 `KESTREL_BAD_RESPONSE`。具体包括：

- `decision` 必须是 `CHALLENGE` 或 `ALLOW`；`ALLOW` 必须包含非空 `ticket`。
- 必须提供 `challengeId`、`prompt.text`、`canvas.width`、`canvas.height`、`images.background`、`type`、`interaction`，且类型与交互的配对受支持。
- `slide` 必须有 `images.piece` 与四个滑块参数，其中 `pieceWidth`、`pieceHeight`、`maxSlide` 为正数，`pieceTop` 非负，`pieceWidth < canvas.width` 且 `pieceHeight <= canvas.height`。
- `rotate` 必须有 `images.background`、`images.inner`，且 `params.diameter` 为 `80..280` 的有限数值。
- `pair-click` 必须有 `images.background`；`maxClicks` 规范化为 2。
- `number` 必须有 `images.background`；`maxValue` 缺失时按 8 处理，并限制在 `1..10`。
- 遇到未知题型或交互时，SDK 会拒绝而不是猜测；未知的额外字段会被忽略。
- `expiresIn` 缺失或非正数时，题目回退为 60 秒，`ALLOW` / `PASS` 回退为 120 秒。

图片白名单（每张图片的 data URL 最多 `MAX_IMAGE_DATA_URL_LENGTH = 2_000_000` 个字符）：

- 只接受小写前缀 `data:image/png;base64,`、`data:image/jpeg;base64,`、`data:image/jpg;base64,` 与 `data:image/webp;base64,`。`image/jpg` 会规范化为 `image/jpeg`；SDK 根据规范前缀与已校验载荷重新构造返回值。
- Base64 载荷必须非空，使用标准字母表，仅允许位置正确的尾部填充，长度可被四整除，且未使用的尾部位为规范零值。空白、NUL 及其他控制字符都会被拒绝。
- `http(s)://` 与协议相对 URL、`javascript:`、SVG/HTML data URL、`data:text` 及其他 MIME 类型、畸形或空载荷，以及超过 2,000,000 字符的值都会被拒绝；计数包含前缀与载荷。
- `images.background` 始终必填。可选的 `piece` 与 `inner` 可以省略或为 `null`；其他任何存在的值都必须通过同一校验（空字符串不行）。非法图片抛出通用 `KESTREL_BAD_RESPONSE`（`transport: true`），不回显原字符串。SDK 的每个 `<img :src>` 都只绑定已校验的 `images` 条目，也从不通过 `v-html` 渲染响应字段。

## 2. 校验答案

`POST {apiBase}/v1/verify`

### 请求体

```json
{
  "apiVersion": "1.0",
  "challengeId": "ch_9f2c1a7b8d3e4f50",
  "answer": { "kind": "slide", "x": 6840 },
  "telemetry": {
    "schema": "track.v1",
    "durationMs": 1240,
    "pointer": [
      { "x": 0.12, "y": 0.63, "t": 0 },
      { "x": 0.36, "y": 0.64, "t": 420 },
      { "x": 0.703, "y": 0.65, "t": 1180 }
    ],
    "clicks": [],
    "signals": {
      "webdriver": false,
      "language": "zh-CN",
      "timezone": "Asia/Shanghai"
    },
    "locale": "zh-CN"
  }
}
```

| 字段 | 说明 |
|---|---|
| `apiVersion` | `"1.0"`。 |
| `challengeId` | 题目响应中的 id。第一次处理校验请求时，无论答案对错，服务端都会消费这道题。 |
| `answer` | 下文五种答案之一。 |
| `telemetry` | `track.v1` 对象。线上协议接受空对象或省略该字段，但 SDK 总是发送本次作答的完整结构。 |

服务端处理 `/v1/verify` 时会移除题目。用同一个 `challengeId` 再次校验会返回 `410 KESTREL_EXPIRED`。格式错误的答案返回 `400 KESTREL_BAD_REQUEST`；格式正确但答案错误的返回 `400 KESTREL_MISMATCH`。

### 答案

| 交互 | 答案对象 | SDK / 协议强制约束 |
|---|---|---|
| `slide` | `{ "kind": "slide", "x": 0..10000 }` | 滑动范围内的归一化进度，取整。 |
| `click`（单点） | `{ "kind": "click", "points": [{ "x": 0..10000, "y": 0..10000 }] }` | 一个归一化点。 |
| `click`（配对） | `{ "kind": "click", "points": [p1, p2] }` | 恰好两个归一化点；保留顺序，但配对判定与顺序无关。 |
| `sequence-click` | `{ "kind": "sequence-click", "points": [p1, p2, ...] }` | 1–8 个有序归一化点。SDK 恰好提交 `params.maxClicks` 个点，默认 3 个。 |
| `rotate` | `{ "kind": "rotate", "angle": 0..359 }` | 顺时针整度数；`0` 是下发时的方向。 |
| `number` | `{ "kind": "number", "value": 1..maxValue }` | 在渲染出的数字键盘上选择的整数；`maxValue` 为 1–10，默认 8。 |

`click` 的点是相对逻辑画布的 `0..10000` 整数。SDK 会在发送前校验（`serializeAnswer`）：非法答案会在本地抛出非传输层的 `KESTREL_BAD_REQUEST`。服务端会重新校验每个字段与答案；客户端校验不是安全边界。本文出现的值只是示例，不是任何真实题目的答案。

### 遥测：`track.v1`

SDK 为每次提交构造如下 `telemetry`：

```json
{
  "schema": "track.v1",
  "durationMs": 1240,
  "pointer": [{ "x": 0.12, "y": 0.63, "t": 0 }],
  "clicks": [{ "x": 0.42, "y": 0.31, "t": 980, "n": 1 }],
  "signals": { "webdriver": false, "language": "zh-CN", "timezone": "Asia/Shanghai" },
  "locale": "zh-CN"
}
```

| 字段 | 含义 |
|---|---|
| `schema` | 固定为 `"track.v1"`。 |
| `privacyMode` | 可选，仅在 `telemetryLevel="off"` 时出现，值为字面量 `"off"`。`full` 与 `minimal` 载荷不包含。这个由客户端提供的标记告诉服务端：空的行为字段是显式隐私退出；校验仍会检查答案、限流、许可及其他风险信号。该标记可被伪造，不是身份认证。 |
| `durationMs` | 从第一次交互到提交的毫秒数，使用单调时钟（可用时用 `performance.now()`，否则用 `Date.now()`）测量，取整且不为负。只有在没有记录到交互或遥测为 `off` 时才为 `0`；一旦单调时钟下的交互开始，立即用键盘提交也至少报告 `1` 毫秒。 |
| `pointer` | `{ x, y, t }` 数组：`x`、`y` 是相对画布并限制在 `0..1` 的坐标；`t` 是距第一次交互的毫秒数。均匀抽稀到最多 **256** 个点，保留首尾。 |
| `clicks` | `{ x, y, t, n }` 数组：相对 `0..1` 坐标、时间戳，以及本次尝试内从 1 开始的点击序号。只保留最近 **32** 条。 |
| `signals` | 与出题请求相同结构的 `ClientSignals` 对象；`full`/`minimal` 在提交时重新采集，`off` 为 `{}`（不读取环境 API）。 |
| `locale` | 本次作答规范化后的界面语言（`zh-CN` 或 `en-US`）。 |

`telemetryLevel="off"` 会生成下面这个协议合法的退出信封，不读取时钟、不缓存采样，也不调用 `collectSignals`：

```json
{
  "schema": "track.v1",
  "privacyMode": "off",
  "durationMs": 0,
  "pointer": [],
  "clicks": [],
  "signals": {},
  "locale": "zh-CN"
}
```

这个标记是隐私选择，不是认证绕过：答案正确性、限流、许可与主机校验、场景绑定及其他风险信号仍然适用。由于 `off` 不读取环境信号，也不发送行为采样，它同样无法向评分上报 `webdriver` 或 `automationHints`。客户端可以伪造该标记；它只会减少服务端可用的行为证据。

`telemetryLevel="minimal"` 会在两次请求中把 `signals` 改为 `{ webdriver, language, timezone }`。精简模式仍会采集并发送指针与点击采样；只有 `off` 会关闭行为采样。

行为说明：

- 旋转拖动会记录相对整个画布的指针采样。
- 点选、顺序、配对与数字键盘都会记录点击采样；在同一次题目尝试中，即使点了“清除”，`n` 仍继续递增。换新题会重置轨迹与计数器。`SHAPE_COUNT` 中，真实按键与 Enter/Space 激活都会在提交前发出一次点击采样；键盘激活取被激活按键的中心（而不是合成的 `0,0` 坐标），所以单次按键也带有一次点击和正的 `durationMs`。指针活动还会记录相对题目根节点的指针采样。`off` 模式下这些缓冲区和时钟都保持为空或不被使用。
- 第一次交互才开始计时，仅仅加载题目不计时。
- 信号与遥测（包括 `privacyMode`）来自浏览器，可能被伪造。它们是风险特征，不是身份凭据。
- SDK 从不读取表单值、输入文本、页面内容、存储内容或第三方状态。它只把上述字段发送到 `apiBase`。

服务端校验：Kestrel 1.0 会拒绝超过 1024 个指针条目、超过 32 个点击条目或超过 128 个 `signals` 键的载荷（SDK 保持在 256 / 32 以内）。答案向量另外限制为最多 8 个点。超限或格式错误的遥测返回 `400 KESTREL_BAD_REQUEST`。SDK 读取与不读取的内容见 [隐私说明](../../README.zh-CN.md#遥测与隐私)。

### 成功响应

HTTP 200：

```json
{
  "apiVersion": "1.0",
  "result": "PASS",
  "ticket": "kt_...",
  "expiresIn": 120
}
```

`result` 为 `"PASS"`。`ticket` 是不透明的一次性票据；`expiresIn` 是票据有效期（秒）。如果成功校验响应缺少 `expiresIn` 或值非正，SDK 按 120 秒处理。SDK 触发 `verified`，携带票据；如果来自 `/v1/verify`，还会带上产生它的 `challengeId` 与 `type`。

### 错误与状态码

错误响应的结构如下：

```json
{
  "apiVersion": "1.0",
  "result": "FAIL",
  "code": "KESTREL_MISMATCH",
  "message": "验证未通过，请重试。",
  "requestId": "req_7c1e..."
}
```

`code` 是稳定的机器可读值。`message` 是诊断信息，可能由服务端本地化，也可能变化；SDK 不会渲染未知的服务端消息。`requestId` 在联系支持或查看服务端日志时有用。

| HTTP | `code` | 含义 |
|---|---|---|
| 400 | `KESTREL_BAD_REQUEST` | JSON 或字段格式错误、坐标/答案越界、协议版本不受支持，或遥测超限。 |
| 400 | `KESTREL_MISMATCH` | 答案格式正确但内容错误。题目已被消费。 |
| 403 | `KESTREL_RISK_BLOCKED` | 风险策略阻止了出题或校验。不要循环重试。 |
| 403 | `KESTREL_LICENSE_INVALID` | 服务端许可证缺失、无效、过期，或当前主机/域名/功能位不被允许。这属于运维问题。 |
| 403 | `KESTREL_REQUIRED` | 调用受保护的业务接口时没有携带票据。由服务端的业务票据集成返回，不是 `/v1/verify` 的错误。 |
| 403 | `KESTREL_INVALID_TICKET` | 业务接口收到的票据无效、过期、已使用或场景不匹配。 |
| 410 | `KESTREL_EXPIRED` | 题目或票据过期、不存在或已被消费。请重新请求题目。 |
| 429 | `KESTREL_RATE_LIMITED` | 触发限流。遵守 `Retry-After`，不要自动循环。 |
| 500 / 503 | `KESTREL_INTERNAL` | 服务端故障或依赖不可用。细节只在服务端日志中，反馈时请附上 `requestId`。 |

服务端的错误体包含 `apiVersion`、`result: "FAIL"`、`code`、`message` 与 `requestId`。未知的非 2xx 状态且没有 JSON 错误体时，SDK 内部使用 `HTTP_<status>`。以下 SDK 本地错误码不由服务端发出：

| 错误码 | 来源 | SDK 行为 |
|---|---|---|
| `KESTREL_NETWORK_ERROR` | `fetch` 在收到响应前失败 | `error` 事件，显示重试按钮 |
| `KESTREL_TIMEOUT` | 配置的请求超时（组件默认 30,000 毫秒；直接调用辅助函数回退 15,000 毫秒） | `error` 事件，显示重试按钮 |
| `KESTREL_ABORTED` | 新的加载、配置变化或卸载取消了请求 | 忽略，不触发事件 |
| `KESTREL_BAD_RESPONSE` | 2xx 但非 JSON、响应结构格式错误，或图片未通过白名单 | `error` 事件，显示重试按钮 |
| `KESTREL_UNKNOWN` | 意外的客户端异常 | `error` 事件，显示重试按钮 |
| `HTTP_<status>` | 非 2xx 响应且没有可用 `code` | `failed` 事件，显示重试按钮 |

已知错误码与常见 HTTP 状态（`HTTP_400`、`HTTP_403`、`HTTP_429`、`HTTP_500`）在 SDK 中有本地化文案；未知错误码使用本地化的通用提示。`KESTREL_MISMATCH` 与 `KESTREL_EXPIRED` 会在随机 900–1400 毫秒后自动加载新题目。`KESTREL_RISK_BLOCKED`、`KESTREL_RATE_LIMITED` 与 `KESTREL_LICENSE_INVALID` 会让卡片进入 `blocked` 状态并显示手动重试按钮。其他结构化拒绝停留在 `error` 状态，不会自动循环。SDK 自己的倒计时到期会触发 `failed`（`KESTREL_EXPIRED`），行为与服务端过期一致。

## 3. 在业务后端消费票据

票据证明用户最近完成了针对特定 `scene` 的题目。它**不是**会话令牌、用户身份或 JWT，也不能在浏览器里校验。

规则：

1. 通过 HTTPS 把票据发送到自己的后端，例如放在 Kestrel Spring Boot starter 使用的 `X-Kestrel-Ticket` 请求头中。不要把它放进 URL 或日志。
2. 在校验凭据或执行受保护操作之前，后端通过 Kestrel 服务端的票据校验集成消费票据（`scene` 即为期望的场景）。票据消费是原子操作，只有一个请求能成功。
3. 票据**默认只能使用一次**、有有效期（`expiresIn`），并绑定场景。拿它去访问其他场景不仅会失败，还会销毁它。`KestrelVerifier.verifyTicket` 始终严格单次。
4. 服务端集成可以显式开启有限的重试预算。Kestrel Spring Boot starter 的 `@KestrelProtected` 默认 `retryableAttempts=1`；示例登录配置为 `3`。显式 `N` 表示同一张票据最多授权 `N` 次受保护请求（包含第一次）。只有**最终 HTTP 401**、票据未过期且还有预算时才恢复同一票据。2xx、其他任何最终状态（包括 `403`、`429` 与 `5xx`）、票据过期、场景不匹配或预算耗尽都不会恢复。不要把这种有限预算说成无限重试。
5. 消费票据后，starter 返回 `X-Kestrel-Ticket-Retry-Remaining`：`N=3` 时依次为 `2`、`1`、`0`；默认/单次路径返回 `0`。请在**你自己后端**的登录响应中读取这个头。最终 401 且值 `> 0` 表示保留同一票据并聚焦密码框；值为 `0`、响应头缺失或无法读取、任何 403（`KESTREL_INVALID_TICKET`、`KESTREL_REQUIRED`）、其他失败、票据过期或网络结果不确定时，清除票据并在重试前调用 `reset()`。跨域时后端必须发送 `Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`；这个头只是信息，最终由服务端状态决定。账号/IP 限流、失败计数与锁定仍然必需，401 只表示凭据错误，绝不能用于限流、会话过期或服务故障。
6. 缺少票据返回 `403 KESTREL_REQUIRED`；无效、过期、已使用或场景不匹配的票据返回 `403 KESTREL_INVALID_TICKET`。不要回退到无保护访问。
7. 为不同的受保护操作使用不同的场景（例如 `login`、`register`、`password-reset`），避免为某个操作签发的票据被挪用到另一个操作。

与框架无关的示意 —— `consumeKestrelTicket` 代表你所接入的 Kestrel 服务端票据校验调用，不是本 SDK 暴露的 HTTP 接口：

```ts
// POST /api/login —— 应用后端伪代码。
app.post('/api/login', async (req, res) => {
  const ticket = req.header('X-Kestrel-Ticket');

  // 1. 先消费。这份示意使用严格单次默认值；starter 的显式有限预算配置在注解上。
  const verified = await consumeKestrelTicket(ticket, 'login');
  if (!verified) {
    return res.status(403).json({ code: 'KESTREL_INVALID_TICKET' });
  }

  // 2. 再校验凭据。
  const user = await authenticate(req.body.username, req.body.password);
  if (!user) {
    return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
  }

  // 3. 现在才创建会话。
  return res.json({ ok: true });
});
```

Kestrel 服务端也会通过自己的 Spring MVC 集成保护业务接口；具体 API 请查阅随许可证提供的 Kestrel 服务端文档。本页的协议级契约与具体框架选择无关。
SDK 协议本身只签发票据；票据消费与可选的有限票据重试属于后端/starter 语义，不是客户端自行定义的字段。

## 4. 示例流程

这些示例展示线上格式。真实答案必须来自用户与服务端下发的题目交互（通常通过 `KestrelCaptcha`）；SDK 不包含求解器或测试答案接口。

### curl

把基础地址改成你的服务端实际挂载位置：

```bash
BASE="http://localhost:8080/kestrel"

curl -sS -X POST "$BASE/v1/challenge" \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
    "apiVersion": "1.0",
    "scene": "login",
    "locale": "zh-CN",
    "client": {
      "sdkVersion": "2.0.1",
      "timezone": "Asia/Shanghai",
      "language": "zh-CN",
      "signals": {
        "webdriver": false,
        "language": "zh-CN",
        "timezone": "Asia/Shanghai"
      }
    }
  }'
```

响应是上文描述的 `CHALLENGE` 或 `ALLOW` 对象。用户解出题目后提交实际观察到的答案。下面的 `challengeId` 与 `x` 是示例占位值，无法通过新题目的校验：

```bash
curl -sS -X POST "$BASE/v1/verify" \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  -d '{
    "apiVersion": "1.0",
    "challengeId": "ch_9f2c1a7b8d3e4f50",
    "answer": { "kind": "slide", "x": 6840 },
    "telemetry": {
      "schema": "track.v1",
      "durationMs": 1240,
      "pointer": [{ "x": 0.12, "y": 0.63, "t": 0 }],
      "clicks": [],
      "signals": { "webdriver": false, "language": "zh-CN", "timezone": "Asia/Shanghai" },
      "locale": "zh-CN"
    }
  }'
```

成功响应包含 `"result": "PASS"` 与票据。随后把票据发给受保护的业务接口（请求头名称由你的后端决定；Kestrel Spring Boot starter 使用 `X-Kestrel-Ticket`）：

```bash
curl -sS -X POST "http://localhost:8080/api/login" \
  -H 'Content-Type: application/json' \
  -H 'X-Kestrel-Ticket: kt_...' \
  -d '{"username": "alice", "password": "..."}'
```

### fetch

`KestrelCaptcha` 已经会完成这两次请求。下面的精简浏览器流程适合调试或非 Vue 客户端参考：

```js
const base = '/kestrel';

const challenge = await fetch(`${base}/v1/challenge`, {
  method: 'POST',
  credentials: 'same-origin',
  cache: 'no-store',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  body: JSON.stringify({
    apiVersion: '1.0',
    scene: 'login',
    locale: 'zh-CN',
    client: {
      sdkVersion: '2.0.1',
      timezone: 'Asia/Shanghai',
      language: 'zh-CN',
      signals: { webdriver: false, language: 'zh-CN', timezone: 'Asia/Shanghai' },
    },
  }),
}).then((response) => response.json());

if (challenge.decision === 'ALLOW') {
  // 保存 challenge.ticket 并发送到你的后端。
} else {
  // 渲染 challenge.images / challenge.prompt，收集用户答案，然后：
  const result = await fetch(`${base}/v1/verify`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiVersion: '1.0',
      challengeId: challenge.challengeId,
      answer: { kind: 'slide', x: 6840 }, // 占位值：请使用用户的真实答案
      telemetry: {
        schema: 'track.v1',
        durationMs: 1240,
        pointer: [],
        clicks: [],
        signals: { webdriver: false, language: 'zh-CN', timezone: 'Asia/Shanghai' },
        locale: 'zh-CN',
      },
    }),
  }).then((response) => response.json());

  if (result.result === 'PASS') {
    // 把 result.ticket 发送到你的后端。不要重复使用。
  }
}
```

在 Kestrel 中，非 2xx 响应同样包含 JSON；请检查 `response.ok`、`code` 与 `requestId`，不要假定请求成功。超时、取消、本地化与上文的重试策略由 SDK 处理。

## 5. 版本与兼容性

- **协议 1.0。** 请求发送 `"apiVersion": "1.0"`；响应带 `apiVersion`，题目响应还带 `protocolVersion`，两者均为 `"1.0"`。服务端接受 `"1"` 或 `"1.0"`，其他非空值返回 `400 KESTREL_BAD_REQUEST`。SDK 2.0.1 实现该协议。
- **增量变化。** 在 `/v1` 协议内，服务端可以新增可选响应字段。SDK 忽略未知字段，并丢弃 `params` 中未知的额外条目。客户端不应依赖本文未记载的字段。
- **未知题型会被拒绝。** 响应包含不支持的 `type` 或 `interaction`，或 SDK 不认识的类型/交互配对时，会变成 `KESTREL_BAD_RESPONSE`。新增题型需要同步发布 SDK；客户端不会猜测如何渲染或作答。
- **按错误码分支。** 把 `code`（以及 HTTP 状态）当作稳定契约。`message` 只是诊断信息，可能使用不同语言或被改写。新的错误码会回退到 SDK 的本地化通用提示。
- **SDK 兼容性。** 新增属性、事件、导出项与 CSS 令牌不属于破坏性变更。公开属性、事件、类型与 DOM 钩子的破坏性变更遵循语义化版本。协议主版本与包主版本彼此独立；导出的 `SDK_VERSION` 为 `2.0.1`，`API_VERSION` 为 `1.0`。
- **客户端/服务端升级。** 在 `/v1` 内保持服务端与 SDK 兼容。新增题型时先升级服务端（只有在配置启用时才会下发新题型），再升级 SDK，最后启用使用新题型的配方。

## 6. 服务端强制与 SDK 强制

| 关注点 | Kestrel 服务端 | Vue SDK |
|---|---|---|
| 题目生成与图片内容 | 生成并返回内嵌位图 data URL | 只接受通过图片白名单的 PNG/JPEG/WebP Base64 data URL；拒绝其他 URL 与畸形载荷 |
| 答案正确性、容差、命中判定 | 判定 `PASS` / `MISMATCH` | 序列化并提交归一化答案 |
| 题目有效期与一次性 | 让存储的题目过期并消费它 | 倒计时；过期后自动换题；不复用 `challengeId` |
| 风险判定、静默放行与阻断 | 决定 `ALLOW`、`CHALLENGE` 或阻断 | 渲染结果；不会对阻断自动循环 |
| 限流 | 按客户端执行限制并返回 `Retry-After` | 显示错误；提供手动重试 |
| 许可证与主机校验 | 强制执行 | 显示本地化提示 |
| 票据签发、有效期、场景绑定与消费 | 签发、保护业务接口并默认严格消费；starter 可允许显式有界重试预算 | 把票据交付给前端；读取后端的重试响应头来清理本地状态；从不校验票据 |
| 遥测限制与载荷校验 | 重新校验并拒绝格式错误或超限的数据；识别顶层 `privacyMode: "off"` | 限制为 256 个指针点 / 32 个点击；规范化信号；只在 `off` 时发送退出标记 |
| 传输安全 | no-store 响应头与 JSON 错误体 | 可配的客户端超时、取消、epoch 校验、响应结构与图片白名单校验 |
| 组件文案本地化 | 本地化题面与诊断消息 | 按错误码本地化所有组件文案与错误提示 |
| 无障碍与界面状态 | 不适用 | 键盘、ARIA、焦点管理、减少动态效果、重试/自动换题 |

安全边界在服务端。客户端校验是为了安全地渲染与尽早报错，不是用来保护业务操作的。浏览器可以伪造信号、遥测与答案；它们都不具备身份认证能力。
