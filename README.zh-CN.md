<div align="center">
  <p><a href="README.md">English</a> · <strong>简体中文</strong></p>
  <h1>Kestrel 锐识前端 SDK</h1>
  <p><strong>给现有登录接入按风险触发的人机验证。</strong> 服务端判定可放行时，用户可以直接登录。需要验证时，一个组件就能呈现服务端选定的题型，并以同一种方式把短时票据交给你的应用。</p>
  <p><a href="#安装">安装</a> · <a href="#保护一次登录">登录示例</a> · <a href="#界面截图">截图</a> · <a href="#安全性">安全性</a></p>
  <p><a href="#接入流程">接入流程</a> · <a href="#组件-api">组件 API</a> · <a href="#主题与语言">主题与语言</a> · <a href="#仓库结构">源码结构</a></p>
</div>

<div align="center">
  <p><a href="docs/screenshots/zh-CN/sdk-banner.png"><img src="docs/screenshots/zh-CN/sdk-banner.png" alt="Kestrel Vue 与 Web SDK，展示滑动拼图和计数验证界面" /></a></p>
</div>

## 为什么用 Kestrel 锐识

- **一套组件覆盖多种验证。** 滑块、旋转、点选和计数共用同一套验证组件。由 Kestrel 选择题型并校验答案，调整服务端策略时无需重写表单。
- **把验证放进现有产品体验。** 可在表单内展示，也可在提交时弹出。组件内置中英文提示、键盘和触屏交互、焦点处理、减少动态效果支持以及浅色和深色外观。
- **业务方掌握登录流程。** 表单只向自己的登录接口提交凭据。Kestrel 通过服务端票据校验保护该接口，身份校验、会话及页面跳转继续由你的应用负责。

验证卡片用 Aperture K 标志和小写字标呈现 Kestrel 锐识品牌，并在旁边显示「安全验证」标题。可按宿主应用的风格定制卡片样式与标题，见[主题指南](docs/zh-CN/THEMING.md)。

**服务端要求**

受保护的业务请求需要独立授权的 Kestrel 自托管后端。2.0.1 平台的 Spring Boot 4.2 / JDK 21 或 25 用于受控试点，Spring Boot 2.7 / JDK 8 用于隔离兼容验证。下文的 Spring Boot 示例将 Starter 嵌入业务应用。

## 界面截图

这里可以看到六大题型的真实控件，以及验证通过和阻断后的界面。点击图片可查看原图。

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-slider.png"><img src="docs/screenshots/zh-CN/widget-slider.png" alt="拖动拼图块对齐缺口。" /></a>
      <br /><strong>滑块拼图 · SLIDER</strong><br />拖动拼图块对齐缺口。
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-rotate.png"><img src="docs/screenshots/zh-CN/widget-rotate.png" alt="旋转内圈，让图像与背景对齐。" /></a>
      <br /><strong>旋转对齐 · ROTATE</strong><br />旋转内圈，让图像与背景对齐。
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-icon-pick.png"><img src="docs/screenshots/zh-CN/widget-icon-pick.png" alt="在平面图标中选出最小的三角形。" /></a>
      <br /><strong>图标点选 · ICON_PICK</strong><br />在平面图标中选出最小的三角形。
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-solid-pick.png"><img src="docs/screenshots/zh-CN/widget-solid-pick.png" alt="在立体图形中选出最小的圆锥。" /></a>
      <br /><strong>立体点选 · SOLID_PICK</strong><br />在立体图形中选出最小的圆锥。
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-pair.png"><img src="docs/screenshots/zh-CN/widget-pair.png" alt="选中两个相同的图形。" /></a>
      <br /><strong>配对点选 · ICON_PAIR</strong><br />选中两个相同的图形。
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-count.png"><img src="docs/screenshots/zh-CN/widget-count.png" alt="数出指定图案，在数字键盘选择结果。" /></a>
      <br /><strong>图案计数 · SHAPE_COUNT</strong><br />数出指定图案，在数字键盘选择结果。
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-success.png"><img src="docs/screenshots/zh-CN/widget-success.png" alt="控件显示验证通过，应用收到票据。" /></a>
      <br /><strong>验证通过</strong><br />控件显示验证通过，应用收到票据。
    </td>
    <td align="center" valign="top" width="50%">
      <a href="docs/screenshots/zh-CN/widget-error.png"><img src="docs/screenshots/zh-CN/widget-error.png" alt="控件显示本地化提示，并提供重试入口。" /></a>
      <br /><strong>验证被阻断</strong><br />控件显示本地化提示，并提供重试入口。
    </td>
  </tr>
</table>

## 支持的题型

| 类型 id       | 名称         | 交互                        | 用户操作                                                     | 提交的答案                                                          |
| ------------- | ------------ | --------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------- |
| `SLIDER`      | 滑块拼图     | `slide`                     | 拖动拼图块，使其嵌入缺口。                                   | `{ kind: 'slide', x }`                                              |
| `ICON_PICK`   | 图标点选     | `click` 或 `sequence-click` | 点击题目要求的二维图标；顺序题还要按要求的顺序逐个点击。     | `{ kind: 'click', points }` 或 `{ kind: 'sequence-click', points }` |
| `SOLID_PICK`  | 立体图形点选 | `click` 或 `sequence-click` | 点击题目要求的三维立体图形；顺序题还要按要求的顺序逐个点击。 | `{ kind: 'click', points }` 或 `{ kind: 'sequence-click', points }` |
| `ROTATE`      | 旋转对齐     | `rotate`                    | 顺时针转动内圈，直到它和背景图案对齐。                       | `{ kind: 'rotate', angle }`                                         |
| `ICON_PAIR`   | 图形配对     | `pair-click`                | 依次点击两个完全相同的图形，顺序不限。                       | `{ kind: 'click', points: [p1, p2] }`                               |
| `SHAPE_COUNT` | 图形计数     | `number`                    | 数出目标图形的数量，在数字键盘上选择对应的数字。             | `{ kind: 'number', value }`                                         |

服务端响应从不包含目标坐标、答案或容差。SDK 校验响应结构后完成渲染，只提交用户答案与 `track.v1` 遥测。完整的线上格式见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md)。

### 题型交互

- **滑块（`SLIDER` / `slide`）。** 将 48px 的手柄拖过轨道，拼图块按 `progress × maxSlide` 移动。释放时进度低于 2% 会回弹且不提交。答案为 `x = round(progress × 10000)`。键盘：`←` / `→` 每次移动 1%（按 Shift 为 2%），`Home` / `End` 跳到两端，`Enter` / `Space` 提交。
- **图标点选与立体图形点选（`ICON_PICK`、`SOLID_PICK` / `click`、`sequence-click`）。** 在画布上点击符合题意的位置。单点题约 180 毫秒后提交；顺序题收集 `params.maxClicks` 个点（默认 3 个）后按点击顺序提交。提交前可用“清除”移除已选点。键盘：方向键移动目标点（按 Shift 更快），`Enter` / `Space` 确认。
- **旋转（`ROTATE` / `rotate`）。** 拖动内圈。旋转角度根据指针围绕画布中心的移动顺时针累加；拖动至少转过 2° 才会在释放时提交 `0..359` 的整数角度。键盘：`←` / `→` 每次转 2°（按 Shift 为 10°），`Home` 归零，`Enter` / `Space` 提交。
- **配对（`ICON_PAIR` / `pair-click`）。** 依次选择两个完全相同的图形；第二次选择后约 160 毫秒按点击顺序提交。答案复用 `click` 结构，包含两个点。提交前可用“清除”移除两个标记。键盘：方向键移动目标点，`Enter` / `Space` 依次放置每次选择。
- **计数（`SHAPE_COUNT` / `number`）。** 数字键盘渲染 `1..params.maxValue`（默认 8，限制在 1–10）。选中任一按键立即提交 `{ kind: 'number', value }`；按键是原生按钮，支持标准键盘激活。每次按键还会记录一条点击采样（键盘激活取按键中心），因此 `full` 与 `minimal` 提交都带有一次点击和正数 `durationMs`；`off` 不记录任何一项。

题面使用 `aria-live="polite"` 播报。滑块与旋转使用带本地化数值文本的 `role="slider"`；点选、顺序与配对画布提供方向键目标光标；数字键盘是带标签的分组。内嵌卡片是带标签的 `region`；弹窗是 `dialog`，具有 `aria-modal="true"`、初始焦点、Tab 焦点循环、Escape 关闭、遮罩点击、页面滚动锁定与焦点恢复。错误使用 `role="alert"`。开启减少动态效果的用户仍可完成全部交互，只是动画被折叠。详见 [docs/zh-CN/API.md](docs/zh-CN/API.md#无障碍) 与 [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md)。

## 安装

在业务前端目录按框架选择一个 npm 包。两份 SDK 共用验证组件和服务端协议。

### Vue 3.2+

```bash
npm install @hzaeonai/kestrel-vue3@2.0.1
```

从 `@hzaeonai/kestrel-vue3` 导入 `KestrelCaptcha`，并加载 `@hzaeonai/kestrel-vue3/style.css`。使用 script 标签时，先加载 Vue 3.2+，再加载 `dist/kestrel-vue3.umd.cjs` 和 `dist/style.css`。UMD 组件入口为 `KestrelVue3.KestrelCaptcha`。见 [Vue 示例](https://github.com/hzaeonai/kestrel-sdk/tree/main/examples/vue-quickstart)。

### HTML、React、Next.js、Angular 和 Svelte

```bash
npm install @hzaeonai/kestrel-web@2.0.1
```

在应用入口加载一次 `@hzaeonai/kestrel-web/style.css`。按框架接入组件，将收到的票据交给现有业务接口。

| 前端框架          | 示例                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| HTML / JavaScript | [Web Component 示例](https://github.com/hzaeonai/kestrel-sdk/tree/main/examples/web-quickstart)                   |
| React 19          | [React 适配器](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/adapters/README.md#react-19-and-nextjs) |
| Next.js           | [客户端组件示例](https://github.com/hzaeonai/kestrel-sdk/tree/main/examples/next-quickstart)                      |
| Angular 21        | [Angular 适配器](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/adapters/README.md#angular-21)        |
| Svelte 5          | [Svelte 适配器](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/adapters/README.md#svelte-5)           |

离线安装时使用交付包中对应的 2.0.1 TGZ。[各框架示例指南](https://github.com/hzaeonai/kestrel-sdk/blob/main/examples/README.zh-CN.md)列出了启动命令和成功结果。

## 保护一次登录

### Vue 3 登录示例

其他框架按[安装](#安装)章节接入 Web SDK，把组件返回的票据随现有登录请求提交。

1. 将 Starter 的验证路由暴露在 `/kestrel`，配置 `login` 场景。让 Vue 页面和这些路由处于同一来源，也可通过代理转发。
2. 在业务 `POST /api/login` 处理方法上加 `@KestrelProtected("login")`。由业务处理方法校验账号密码，成功时建立会话并返回 2xx。示例按后端设置 Cookie 的会话方式编写。如果业务接口返回令牌，在请求成功的分支接入自己的会话逻辑。
3. 将以下代码作为现有 Vue 3 项目的 `App.vue`。使用有效账号登录，票据和凭据都通过校验后，页面会显示 **登录成功。**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const ticket = ref('');
const busy = ref(false);
const status = ref('');
const canSubmit = computed(
  () => !busy.value && Boolean(ticket.value && captcha.value?.getTicket() === ticket.value),
);

function onVerified({ ticket: value }: VerifiedEvent) {
  ticket.value = value;
}

async function signIn() {
  if (!canSubmit.value) return;
  const submittedTicket = ticket.value;
  ticket.value = '';
  busy.value = true;
  status.value = '';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': submittedTicket,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    if (!response.ok) throw new Error('登录失败');
    password.value = '';
    status.value = '登录成功。';
  } catch {
    status.value = '登录失败，请重新完成安全验证后再试。';
  } finally {
    await captcha.value?.reset();
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="signIn">
    <label>用户名 <input v-model="username" autocomplete="username" required /></label>
    <label>
      密码
      <input v-model="password" type="password" autocomplete="current-password" required />
    </label>
    <KestrelCaptcha
      ref="captcha"
      api-base="/kestrel"
      scene="login"
      locale="zh-CN"
      @verified="onVerified"
    />
    <button :disabled="!canSubmit" type="submit">登录</button>
    <p role="status">{{ status }}</p>
  </form>
</template>
```

示例使用默认单次票据。每次提交会清除已提交的票据并在本次请求结束后刷新组件。可运行的 Vite 项目带有开发代理和语言切换，见[快速开始示例](examples/README.zh-CN.md)。要在用户提交时才打开验证弹窗，见[登录接入方式](docs/zh-CN/LOGIN_PATTERNS.md)。

### 内联与提交后弹窗怎么选

| 验证位置   | 适合的场景                                     | 接法                                                                                                          |
| ---------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 内联       | 登录或注册时，希望用户在填写表单时就看到验证。 | 将组件放在表单字段旁，收到 `verified` 票据后允许提交。                                                        |
| 提交后弹窗 | 敏感操作或空间有限的表单，希望用到时再出现。   | 设置 `mode="modal"`。表单校验通过后调用 `open()`，收到 `verified` 再提交凭据。处理 `closed`，让用户回到表单。 |

完整弹窗代码，以及 Passkey、MFA 和 SSO 的接入位置，见[登录接入方式](docs/zh-CN/LOGIN_PATTERNS.md)。

## 接入流程

<p align="center">
  <a href="docs/diagrams/zh-CN/backend-contract.png"><img src="docs/diagrams/zh-CN/backend-contract.png" alt="Vue 应用与业务 Spring Boot 应用之间的受保护登录时序，票据在业务进程内校验和消费" /></a>
</p>

1. SDK 调用 `POST /kestrel/v1/challenge`。如果返回 `ALLOW`，直接取得票据。如果返回 `CHALLENGE`，SDK 渲染题目，把答案交给 `POST /kestrel/v1/verify`，校验返回 `PASS` 后才取得票据。被阻断或本次校验失败时没有可用票据。
2. 两种成功路径均触发 `verified`，事件参数为 `{ ticket, expiresIn }`。Vue 业务表单把凭据及 `X-Kestrel-Ticket` 请求头发给自己的登录接口。
3. 在同一个 Spring Boot 进程内，Starter 会在业务处理方法校验凭据前，校验并消费对应场景的票据。登录响应和会话由业务接口处理。

### 票据有效期与重试

Spring Boot Starter 默认读取 `X-Kestrel-Ticket`。每张票据都有有效期，并绑定请求时传入的 `scene`。`@KestrelProtected` 默认 `retryableAttempts=1`，直接调用 `KestrelVerifier.verifyTicket` 始终只消费一次。

| 业务登录接口的结果                                                            | 前端如何处理                                                                                                    |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `2xx`                                                                         | 清除票据，以业务返回的登录结果继续操作。                                                                        |
| 最终为 `401`、票据未过期，且 `X-Kestrel-Ticket-Retry-Remaining > 0`           | 若后端显式允许重试，则保留原票据，将焦点移到密码框。预算为 3 表示总共可提交三次，剩余次数依次为 `2`、`1`、`0`。 |
| `401` 且次数为零、缺失或不可读，或返回 `403`、`429`、其他错误、网络结果不确定 | 清除票据并调用 `reset()`，再进行下一次尝试。遵循业务后端限流。                                                  |

登录接口跨源时，要通过 `Access-Control-Expose-Headers` 暴露重试响应头。有效期和剩余次数由后端强制执行。上面的 Vue 表单使用默认单次票据。[完整示例](examples/vue-quickstart/src/App.vue)演示剩余次数的读取，[通信协议](docs/zh-CN/PROTOCOL.md)列出响应格式。

## 安全性

Kestrel 为登录等敏感操作增加一道服务端强制校验。在示例接法中，票据缺失、过期、已使用或场景不匹配时，请求会在进入业务登录处理方法前被拒绝。

- **服务端掌握验证。** 服务端生成题目、校验答案、作出风险决策。浏览器先收到渲染所需的数据，验证通过后取得短时、不透明的票据。
- **票据强制校验。** Starter 在业务进程内核对场景并原子消费票据，默认单次使用。显式启用重试时遵循上节规则。票据仅在提交前临时保存在内存，避免流入日志与分析系统。
- **题图安全渲染。** SDK 校验响应结构，只接受规范的内嵌 PNG、JPEG、WebP Data URL，每张上限 2,000,000 字符。题图通过校验后的绑定渲染，外链、SVG、HTML 和无效编码都会被拒绝。
- **可控的数据采集。** 环境信号与交互采样发往配置的验证服务。SDK 可缩减或关闭遥测，读取范围不含凭据、表单字段和存储的用户数据。
- **部署方责任。** 前端和受保护接口使用 HTTPS，业务层继续执行授权、限流、CSRF 防护与会话策略。跨源接入时限制允许的来源，并按实际拓扑配置 CSP 的 `connect-src` 和 `img-src`。

仓库中的[协议测试](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/sdk/tests/protocol-client.test.ts)、[组件安全与隐私测试](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/sdk/tests/components/security-telemetry.test.ts)及 [Chrome 浏览器套件](https://github.com/hzaeonai/kestrel-sdk/blob/main/frontend/sdk/scripts/browser-smoke.mjs)覆盖响应校验、题图白名单与关闭遥测。后端策略、票据存储及生产部署需要独立验证。安全问题见[私下报告渠道](SECURITY.md)，部署配置见[接入指南](docs/zh-CN/INTEGRATION.md)。

## 遥测与隐私

`/v1/verify` 会发送一个 `telemetry` 对象，其 `schema` 为 `track.v1`：

| 字段          | 内容                                                                           | 限制                                                                                         |
| ------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `privacyMode` | 仅在 `telemetryLevel="off"` 时出现，值为 `'off'`。                             | `full` 与 `minimal` 载荷不包含。                                                             |
| `durationMs`  | 从第一次交互到提交的毫秒数。                                                   | 取整且非负。只有在没有记录到交互或遥测为 `off` 时才为 `0`；立即用键盘提交也至少有 `1` 毫秒。 |
| `pointer`     | 相对画布的 `{ x, y, t }` 采样，`x`/`y` 在 `0..1`；`t` 是距第一次交互的毫秒数。 | 均匀抽稀到最多 **256** 个点，保留首尾。                                                      |
| `clicks`      | 相对画布的 `{ x, y, t, n }` 采样；`n` 从 1 开始计数。                          | 只保留最近 **32** 条。                                                                       |
| `signals`     | 下文列出的环境信号。                                                           | `minimal` 只保留三个字段；`off` 发送 `{}`。                                                  |
| `locale`      | 本次作答规范化后的 `zh-CN` 或 `en-US`。                                        | —                                                                                            |

`full` 模式下的 `signals` 会在浏览器提供时包含 `webdriver`、`languages`、`language`、`platform`、`timezone`、`hardwareConcurrency`、`deviceMemory`、`touchPoints`、`screen { w, h }`、`viewport { w, h }`、`devicePixelRatio` 与 `cookieEnabled`。只有 `full` 模式还可能在 `signals.automationHints` 中附带固定类别列表：仅检查一组有界的浏览器全局辅助对象名称是否存在，不读取原始值或属性内容。该提示可选、可伪造；它只是补充风险信号，不能证明访客是机器人。`minimal` 与 `off` 不发送 `automationHints`。出题请求中的 `client.signals` 使用同样的结构。

`telemetryLevel="off"` 是显式的隐私退出选项。SDK 不读取 `navigator`、`screen`、`window` 或 `Intl`，不缓存指针或点击采样，也不启动交互计时。出题请求发送 `client.signals: {}`、不带 `automationHints`，并使用固定占位 `client.timezone: "UTC"`（规范化后的语言仍会发送）。校验遥测保留 `track.v1` 信封，并在顶层带 `privacyMode: 'off'`、`durationMs: 0`、`pointer: []`、`clicks: []`、`signals: {}` 与 `locale`；出题请求从不包含 `privacyMode`。服务端据此识别显式退出，因此仅缺失行为证据不会阻断校验，但答案校验、限流、许可检查与其他风险信号仍然适用。`privacyMode` 由客户端提供，可被伪造；`off` 也无法上报 `webdriver` 或自动化辅助提示。它只减少行为证据，不是认证。

在 `full` 与 `minimal` 模式下，SDK 只读取上面列出的值（来自 `navigator`、`screen`、`window` 的固定辅助对象存在性检查、`Intl` 与 `performance`）。它**不会**读取表单字段、输入值、页面文本、存储内容、Cookie 或任何第三方状态，也不会请求分析服务、字体、CDN 或其他来源。请求只会发往 `apiBase`。题目图片必须是通过严格白名单的内嵌 PNG/JPEG/WebP Base64 data URL，详见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md#sdk-侧的响应校验)。`headers` 用于接入授权或 CSRF 请求头等集成需求；不要把密钥放进浏览器端代码。

浏览器信号与遥测（包括 `privacyMode`）都可能被伪造，它们只是风险特征，不是身份凭据。限制由 SDK 执行，并由服务端再次校验；详见 [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md#遥测trackv1)。

## 组件 API

以下 API 对应 Vue 3 组件。HTML、React、Next.js、Angular 和 Svelte 的适配接口见 [Web SDK 指南](https://github.com/hzaeonai/kestrel-sdk/tree/main/frontend/adapters)。

### 属性

| 属性               | 类型                           | 默认值       | 说明                                                                                                                                                                                                            |
| ------------------ | ------------------------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apiBase`          | `string`                       | `''`         | Kestrel 接口前缀，例如 `/kestrel`。末尾斜杠会被去掉。为 `''` 时请求同源 `/v1/challenge` 与 `/v1/verify`。                                                                                                       |
| `scene`            | `string`                       | `'login'`    | 业务场景，随出题请求发送并绑定到票据。后端必须使用同一个值。                                                                                                                                                    |
| `siteKey`          | `string`                       | —            | 可选的站点标识，仅在提供时发送。                                                                                                                                                                                |
| `theme`            | `string`                       | —            | 可选的服务端视觉主题 id，仅在提供时发送。它不是 SDK 的 CSS 主题；改样式请用 CSS 变量。                                                                                                                          |
| `locale`           | `string`                       | `'zh-CN'`    | 界面与题面语言。`en` / `en-*` 规范化为 `en-US`；中文及其他标签规范化为 `zh-CN`。规范化结果同时作为 `locale` 与 `client.language` 发送。                                                                         |
| `title`            | `string`                       | 本地化默认值 | 非空时覆盖本地化的次级卡片标题（默认 `安全验证` / `Security check`）。Aperture K 与字标头部保持不变；标题不会自动翻译。                                                                                         |
| `mode`             | `'inline' \| 'modal'`          | `'inline'`   | 内嵌卡片，或由 `open()` 打开、`close()` 关闭的居中弹窗。                                                                                                                                                        |
| `appearance`       | `'light' \| 'dark'`            | `'light'`    | 亮色或暗色 `--kst-*` 令牌集，同时在根节点设置 `data-appearance`。                                                                                                                                               |
| `preferredType`    | `ChallengeType`                | —            | 实验室/测试提示，仅在提供时发送。只有运营方策略允许该场景使用偏好（例如实验室的精确 `demo` 场景）且存在合规配方时，服务端才会考虑；绝不会凌驾于风险或服务端策略之上。生产登录/业务动作流程请省略。              |
| `preferredRecipe`  | `string`                       | —            | 实验室/测试用配方提示，仅在提供时发送。场景与资格规则同 `preferredType`；生产登录/业务动作流程请省略。                                                                                                          |
| `telemetryLevel`   | `'full' \| 'minimal' \| 'off'` | `'full'`     | `minimal` 时信号对象只保留 `webdriver`、`language` 与 `timezone`，指针与点击采样照常发送。`off` 不读取环境信号或采样，校验遥测带 `privacyMode: 'off'`。                                                         |
| `requestTimeoutMs` | `number`                       | `30000`      | 每次出题与校验请求的超时毫秒数。合法范围为闭区间 `1000..120000`；其他值回退到 `30000`。直接调用 `postJson`/端点辅助函数时使用 `normalizePostJsonTimeoutMs`：同一合法范围，省略或非法 `timeoutMs` 回退 `15000`。 |
| `autoLoad`         | `boolean`                      | `true`       | 为 `false` 时先显示开始按钮。弹窗模式在调用 `open()` 时加载题目。                                                                                                                                               |
| `headers`          | `Record<string, string>`       | —            | 合并到默认 `Accept` / `Content-Type` 之上的附加请求头。不要把密钥放进浏览器端代码。                                                                                                                             |

请求默认值：`POST`、JSON、`Accept: application/json`、`Content-Type: application/json`、`credentials: 'same-origin'`、`cache: 'no-store'`，并把规范化后的 `requestTimeoutMs`（默认 30,000 毫秒）用于两个端点。直接调用 `postJson` / 请求辅助函数时用 `normalizePostJsonTimeoutMs` 校验 `timeoutMs`；省略或非法值回退 15,000 毫秒。会影响请求的属性（`apiBase`、`scene`、`siteKey`、`theme`、`locale`、`preferredType`、`preferredRecipe`、`telemetryLevel`、`requestTimeoutMs`、`autoLoad`、`headers`）变化时，会中止进行中的请求、重置状态，并在 `autoLoad` 开启时重新加载。

### 事件

| 事件       | 载荷                                                                                                  | 触发时机                                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `verified` | `{ ticket: string; expiresIn: number; challengeId?: string; type?: ChallengeType }`                   | `/v1/verify` 返回 `PASS`，或 `/v1/challenge` 返回 `ALLOW`。`ALLOW` 没有 `challengeId` 与 `type`。                        |
| `failed`   | `{ code: string; message: string }`                                                                   | 结构化拒绝：答案不匹配、过期、风险阻断、限流、授权异常、请求无效、服务端错误，或本地题目倒计时到期。`message` 已本地化。 |
| `error`    | `{ code: string; message: string }`                                                                   | 传输层问题：网络失败、超时或响应格式错误。`message` 已本地化。                                                           |
| `loaded`   | `{ challengeId: string; type: ChallengeType; interaction: InteractionKind; prompt: ChallengePrompt }` | 题目通过校验，已经可以交互。                                                                                             |
| `closed`   | —                                                                                                     | 弹窗被关闭按钮、遮罩、Escape 或 `close()` 关闭。                                                                         |

`failed` 与 `error` 互斥。`verified` 携带原始票据；只在发起受保护请求所需的时间内保存它。SDK 不会在控制台输出票据或答案。

### 暴露的方法

| 成员        | 签名                        | 说明                                                                                                                   |
| ----------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `refresh`   | `() => Promise<void>`       | 清除票据、答案与错误，然后加载新题目。                                                                                 |
| `reset`     | `() => Promise<void>`       | 与 `refresh` 相同。服务端重试预算耗尽或失败导致票据失效后调用；见后端契约。                                            |
| `open`      | `() => void`                | 仅弹窗模式：显示弹窗；在空闲、错误或阻断状态下加载题目。                                                               |
| `close`     | `() => void`                | 仅弹窗模式：关闭弹窗。验证进行中会被忽略；关闭时触发 `closed` 并恢复焦点。                                             |
| `getState`  | `() => KestrelCaptchaState` | 返回 `{ status, challengeId, type, interaction, prompt, ticket, expiresIn, secondsRemaining, error, answer }` 的快照。 |
| `getTicket` | `() => string \| null`      | 成功状态下返回当前票据，否则返回 `null`。                                                                              |

```ts
const state = captcha.value?.getState();
// state?.status: 'idle' | 'loading' | 'ready' | 'verifying' | 'success' | 'error' | 'blocked'
```

根节点还会暴露 `data-state`、`data-kestrel-ready`、`data-locale`、`data-mode`、`data-appearance`、`data-interaction` 与 `data-challenge-type`。完整的类型说明见 [docs/zh-CN/API.md](docs/zh-CN/API.md)。

### TypeScript 用法

本包使用严格 TypeScript 编写，并为组件、属性、事件、状态与协议类型提供声明。模板引用可以沿用登录示例中的类型，事件回调则用对应的载荷类型。

```ts
import { type VerifiedEvent, type FailedEvent } from '@hzaeonai/kestrel-vue3';

function ticketLifetime(event: VerifiedEvent) {
  return event.expiresIn;
}

function onFailed(event: FailedEvent) {
  console.warn(event.code, event.message);
}
```

其他导出的类型包括 `KestrelCaptchaProps`、`KestrelCaptchaState`、`CaptchaErrorEvent`、`LoadedEvent`、`TelemetryLevel`、`TelemetryInput`、`VerifyTelemetryInput`、`ClickSampleEventLike`、`ChallengeData`、`AllowData`、`ChallengeResponse`、`ChallengeRequest`、`ChallengeParams`、`CaptchaAnswer`、`Telemetry`、`VerifyRequest`、`ApiErrorPayload` 与 `KestrelRequestError`。导出的常量包括 `SDK_VERSION`、`API_VERSION`、`DEFAULT_REQUEST_TIMEOUT_MS`、`MIN_REQUEST_TIMEOUT_MS`、`MAX_REQUEST_TIMEOUT_MS`、`TELEMETRY_LEVELS`、`OFF_TELEMETRY_TIMEZONE` 与 `MAX_IMAGE_DATA_URL_LENGTH`。`buildChallengeRequest`、`parseChallengeResponse`、`parseImageDataUrl`、`isCaptchaAnswer`、`serializeAnswer`、`normalizeRequestTimeoutMs`、`normalizePostJsonTimeoutMs`、`normalizeTelemetryLevel`、`buildVerifyTelemetry`、`resolveClickSamplePoint`、`normalizeLocale`、`collectSignals` 等纯函数也对外导出，便于测试与自定义集成；全部导出见 [docs/zh-CN/API.md](docs/zh-CN/API.md)。

## 状态、错误与自动换题

| 情况                                                                                                      | 状态               | 事件                       | 是否自动加载新题目                                    |
| --------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------- | ----------------------------------------------------- |
| 答案不匹配（`KESTREL_MISMATCH`）                                                                          | `error`            | `failed`                   | 是，随机等待 900–1400 毫秒后                          |
| 题目过期（`KESTREL_EXPIRED`），含本地倒计时到期                                                           | `error`            | `failed`                   | 是，随机等待 900–1400 毫秒后                          |
| 风险阻断、触发限流或授权无效（`KESTREL_RISK_BLOCKED`、`KESTREL_RATE_LIMITED`、`KESTREL_LICENSE_INVALID`） | `blocked`          | `failed`                   | 否，只能手动重试                                      |
| 其他结构化拒绝（如 `KESTREL_BAD_REQUEST`、`KESTREL_INTERNAL`、未知服务端错误码）                          | `error`            | `failed`                   | 否                                                    |
| 网络错误、超时或响应格式错误（`KESTREL_NETWORK_ERROR`、`KESTREL_TIMEOUT`、`KESTREL_BAD_RESPONSE`）        | `error`            | `error`                    | 否                                                    |
| 被新的加载、属性变化、关闭或卸载取消的请求（`KESTREL_ABORTED`）                                           | 由取消它的操作决定 | 无 —— 被取消的请求会被忽略 | 不适用 —— 过期响应会被丢弃                            |
| `PASS` 或 `ALLOW`                                                                                         | `success`          | `verified`                 | 不适用；保持到调用 `reset()` / `refresh()` 或重新挂载 |

等待自动换题时，旧题目保持可见但不可操作，并显示本地化的“正在换一题”提示。其他状态会显示手动重试按钮。`success` 不会自行推进。每次加载与校验都带递增的 epoch 与 `AbortController`，过期响应和被取消的请求会被丢弃。

`failed` / `error` 的文案按错误码本地化。SDK 刻意不回显未知的服务端诊断信息，因此中文卡片不会被英文服务端消息污染。排查问题见 [docs/zh-CN/FAQ.md](docs/zh-CN/FAQ.md#错误与刷新)。

## 主题与语言

### 外观与样式

只需引入一次 `@hzaeonai/kestrel-vue3/style.css`。所有样式都限定在 `.kestrel-captcha` 下，颜色、圆角与阴影来自根节点声明的 `--kst-*` 自定义属性。在 SDK 样式之后加载的包装选择器中覆盖它们：

```css
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-card-radius: 16px;
}
```

部分规则还会读取 `--kst-cobalt` 与 `--kst-handle-*` 等兼容别名；[docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md#一套协调的品牌覆盖) 给出了亮色与暗色都可用的完整品牌覆盖示例。

| 令牌                                                                      | 亮色默认值                                                                                                                                    | 用途                     |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `--kst-card-bg`                                                           | `#ffffff`                                                                                                                                     | 卡片表面                 |
| `--kst-text` / `--kst-text-2` / `--kst-text-3`                            | `#101828` / `#475467` / `#667085`                                                                                                             | 主文字、次文字与弱化文字 |
| `--kst-border` / `--kst-border-strong`                                    | `#e4e7ec` / `#d0d5dd`                                                                                                                         | 细线与较强边框           |
| `--kst-primary-bg` / `--kst-primary-hover-bg` / `--kst-primary-active-bg` | `#2563eb` / `#1d4ed8` / `#1e40af`                                                                                                             | 主要操作                 |
| `--kst-primary-soft` / `--kst-primary-border`                             | `#eff4ff` / `#bfd0ff`                                                                                                                         | 浅色强调状态             |
| `--kst-cobalt`                                                            | `#2563eb`                                                                                                                                     | 滑块填充及部分兼容别名   |
| `--kst-focus` / `--kst-focus-ring`                                        | `#2563eb` / `0 0 0 4px rgba(37, 99, 235, 0.16)`                                                                                               | 焦点轮廓与光晕           |
| `--kst-success` / `--kst-danger` / `--kst-warning`                        | `#079455` / `#d92d20` / `#dc6803`                                                                                                             | 状态色                   |
| `--kst-shadow`                                                            | `0 1px 2px rgba(16, 24, 40, 0.05), 0 4px 12px rgba(16, 24, 40, 0.08)`                                                                         | 卡片阴影                 |
| `--kst-card-radius` / `--kst-canvas-radius` / `--kst-control-radius`      | `14px` / `10px` / `10px`                                                                                                                      | 形状与圆角               |
| `--kst-font`                                                              | `'Geist', 'Kestrel Sans SC', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif` | 字体栈                   |

`appearance="dark"` 会把同一组令牌切换到深蓝灰配色（例如 `--kst-card-bg: #101828`、`--kst-text: #f2f4f7`、`--kst-primary-bg: #2e90fa`）。SDK 不会自动跟随 `prefers-color-scheme`；需要的话请根据自己的偏好绑定 `appearance`。它会响应 `prefers-reduced-motion: reduce`，折叠动画与过渡。

稳定的钩子包括 `.kestrel-captcha`、`.k-card`、`.k-canvas`、`.k-slider-handle`、`.k-number-key[data-value]`、`.k-clear-btn`、`.k-success` 与 `.k-error-panel`。请把这些类名与 `data-*` 属性当作公开的样式与测试接口，其余都是内部实现。亮色和暗色的完整令牌表、类名清单与尺寸说明见 [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md)。字体永远不会下载：只有你的页面已经提供 Geist 与 Kestrel Sans SC 时才会使用它们，否则回退到系统字体。

### 本地化

组件只提供两种语言：

- `zh-CN` —— 默认值。
- `en-US` —— 由 `en`、`en-*`、`EN`、`en_US` 等标签选中（不区分大小写，接受下划线）。其他标签一律回退到 `zh-CN`。

`locale` 控制卡片标题、按钮、提示、进度文案、倒计时、角度读数、成功与错误文案，以及所有 `aria-label` / `title`。规范化后的值同时作为请求的 `locale` 与 `client.language` 发送，因此服务端题面使用同一语言。SDK 不会修改页面的 `document.documentElement.lang`，请自行设置。改变 `locale` 会丢弃当前题目、票据与计时器，并用新语言加载新题目。[示例应用](examples/vue-quickstart/src/App.vue)中的语言切换会同步更新组件与页面语言。

`title` 是显式覆盖项，SDK 不会翻译它。服务端 `prompt.text` 按收到的内容显示。已知协议错误码与常见 HTTP 状态的错误文案来自 SDK 词典，而不是服务端 `message`。完整词典与辅助函数（`normalizeLocale`、`getCopy`、`getErrorMessage`、`formatCopy`、`CAPTCHA_COPY`）见 [docs/zh-CN/API.md](docs/zh-CN/API.md#本地化辅助函数)。

## 运行开销

Vue SDK 2.0.1 的 Vite 生产构建输出约 **21.85 kB 的 gzip 压缩 ESM** 和 **4.74 kB 的 CSS**。该体积不含 Vue、业务代码与服务端返回的题图。

直接放行路径只需一次验证请求。出题时，用户作答后增加一次校验请求。两条路径最后都提交同一个业务请求，示例中的 Spring Boot 宿主在进程内完成票据校验。

## 浏览器支持与 SSR

Vue SDK 面向支持原生 ES2020、Pointer Events、`AbortController` 与 `fetch` 的现代常青浏览器：桌面与移动端的当前版本 Chrome、Edge、Firefox 与 Safari。不支持 Internet Explorer 11。滑块与旋转依赖 Pointer Events，缺少该能力的旧版内嵌 WebView 不受支持。自动化测试套件包含 Node 单元测试、jsdom 组件测试、真实 Chrome 的 Playwright 浏览器套件（11 场景 / 375 断言：键盘采样、`off` 隐私、拦截非法图片地址、弹窗焦点/Escape/滚动、响应式布局与超时）以及 axe-core 对三种浅色状态的 WCAG 2 A/AA 审计（发布记录为 0 违规）。配置的质量检查见 [CONTRIBUTING.md](CONTRIBUTING.md)；自动化检查不能替代你在目标浏览器与辅助技术上的验证，本套件未覆盖 Firefox/Safari 与深色主题 axe 状态。

**SSR：** 组件实际上只能在浏览器中运行。它使用 `Teleport`、指针坐标测量和每个实例的随机 id，因此不应直接水合服务端渲染出的标记。在 Nuxt 或其他 Vue SSR 项目中，请把它放在仅在客户端渲染的边界内（Nuxt 使用 `<ClientOnly>`），或从仅客户端插件中注册。两种模式见 [docs/zh-CN/INTEGRATION.md](docs/zh-CN/INTEGRATION.md#nuxt-与-ssr)。如果项目不用打包器、而是使用全局 `Vue` 3.2+ 构建，也可以使用 UMD 产物。

Next.js 使用 Web SDK 的 React 适配器，在[客户端组件](https://github.com/hzaeonai/kestrel-sdk/tree/main/examples/next-quickstart)内挂载。

## 开发与测试

使用 Node.js 24 构建两个 SDK 包。在公开仓根目录执行：

```bash
cd frontend/sdk
npm ci
npm run lint
npm run format:check
npm run test:coverage
npm run test:browser -- --require-chrome
npm pack
cd ../adapters
npm ci
npm pack
```

`npm pack` 会检查类型并构建对应的包。[示例](examples/README.zh-CN.md)覆盖 Vue 3、HTML、React、Next.js、Angular 和 Svelte。两包共用验证协议和组件。

## 仓库结构

```text
kestrel-sdk/
├─ frontend/sdk/           Vue 3 SDK
├─ frontend/adapters/      Web Component、React、Angular、Svelte
├─ examples/               Vue、Web 和 Next.js 示例
├─ docs/                   协议与集成指南
└─ .github/workflows/      检查与发布
```

## 文档

| 文档                                                         | 内容                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| [docs/zh-CN/API.md](docs/zh-CN/API.md)                       | 属性、事件、暴露方法、类型、导出项与无障碍说明                                       |
| [docs/zh-CN/INTEGRATION.md](docs/zh-CN/INTEGRATION.md)       | 原生与 Vue 3 接入、登录流程、后端示例、弹窗模式、主题、语言与 Nuxt/SSR               |
| [docs/zh-CN/LOGIN_PATTERNS.md](docs/zh-CN/LOGIN_PATTERNS.md) | 内联与提交后弹窗流程、Passkey/MFA/SSO 与敏感操作策略、票据重试边界                   |
| [docs/zh-CN/THEMING.md](docs/zh-CN/THEMING.md)               | 全部 `--kst-*` 令牌（亮色与暗色）、类名钩子、尺寸、动效与截图说明                    |
| [docs/zh-CN/PROTOCOL.md](docs/zh-CN/PROTOCOL.md)             | `/v1` 请求与响应格式、`track.v1` 遥测、错误码、票据、示例与版本兼容                  |
| [docs/zh-CN/FAQ.md](docs/zh-CN/FAQ.md)                       | CORS、混合内容、加载失败、403/429、语言、Vue/SSR、关闭遥测、图片外链、超时与票据复用 |
| [docs/zh-CN/ROADMAP.md](docs/zh-CN/ROADMAP.md)               | 未来版本的设想，不构成承诺                                                           |
| [docs/zh-CN/README.md](docs/zh-CN/README.md)                 | 中文文档索引                                                                         |
| [examples/README.zh-CN.md](examples/README.zh-CN.md)         | Vue、HTML、React、Next.js、Angular 和 Svelte 示例                                    |
| [CHANGELOG.md](CHANGELOG.md)                                 | 版本历史                                                                             |
| [CONTRIBUTING.md](CONTRIBUTING.md)                           | 开发流程与评审清单                                                                   |
| [SECURITY.md](SECURITY.md)                                   | 如何私下报告漏洞                                                                     |
| [SUPPORT.md](SUPPORT.md)                                     | 支持渠道与报告时需附上的信息                                                         |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)                     | 社区行为准则                                                                         |
| [NOTICE](NOTICE)                                             | 商标与内置资源说明                                                                   |
| [LICENSE](LICENSE)                                           | Apache License 2.0                                                                   |

英文文档：[README.md](README.md) 与 [docs/README.md](docs/README.md)。

欢迎提交 issue 与拉取请求。请先阅读[贡献指南](CONTRIBUTING.md)和[社区行为准则](CODE_OF_CONDUCT.md)。安全问题走[私下报告渠道](SECURITY.md)。

## 开源协议

Vue 3 SDK 和 Web SDK 采用 [Apache License 2.0](LICENSE)。自托管 Kestrel 后端、风险策略、题目生成及票据存储属于独立授权的商业产品。Kestrel、Kestrel 锐识与 Aperture K 标志是项目商标，署名与商标使用范围见 [NOTICE](NOTICE)。
