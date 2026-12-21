# 接入指南

[English](../INTEGRATION.md) | **简体中文**

本指南介绍如何把 `@hzaeonai/kestrel-vue3` 加入 Vue 3 应用：安装、注册组件、把登录表单接到后端登录接口、使用弹窗模式、定制主题与语言，以及在 Nuxt 或其他 SSR 框架中安全挂载。

SDK 只运行在浏览器端。你需要一个正在运行的 Kestrel 服务端（单独授权），以及自己的应用后端来消费一次性票据。两者都不包含在本仓库中。如何在登录中选用内联或提交后弹窗，以及 Passkey/WebAuthn、MFA/OTP、SSO/OIDC 与敏感操作的策略，见 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)。

## 准备工作

- Vue `^3.2.0`，以及能够处理 Vue 单文件组件的打包器（示例使用 Vite）。
- 浏览器可以访问的 Kestrel 服务端。示例假设它挂载在应用同源的 `/kestrel`。如果服务端挂载在其他位置，请把该前缀或完整地址传给 `api-base`。
- 自己后端上的业务接口（例如 `POST /api/login`）。它必须在校验凭据之前，通过 Kestrel 服务端的票据校验集成消费票据。
- 从源码构建 SDK 需要 Node 20 或更高版本。

在业务前端项目目录中从 [npm](https://www.npmjs.com/package/@hzaeonai/kestrel-vue3) 安装 SDK。

```bash
npm install @hzaeonai/kestrel-vue3@2.0.0
```

无法访问公共 npm 源时，可安装交付包中对应版本的 tgz。从源码打包时，在 SDK 目录运行 `npm ci` 和 `npm pack`，再到业务项目中安装命令输出的 tgz。包名和版本以所用源码的 `package.json` 为准。以下示例对应上述 npm 发行版。

## 注册组件（原生 Vue 3）

一个最小的 Vite + Vue 3 入口会全局注册组件，并引入一次样式表：

```ts
// main.ts
import { createApp } from 'vue';
import KestrelCaptcha from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';
import App from './App.vue';

createApp(App).component('KestrelCaptcha', KestrelCaptcha).mount('#app');
```

局部导入同样有效，也是 `<script setup>` 中推荐的方式：

```vue
<script setup lang="ts">
import { KestrelCaptcha } from '@hzaeonai/kestrel-vue3';
</script>
```

组件既有默认导出，也有命名导出。如果已经在全局入口引入 CSS，就不需要在每个组件中重复引入 `style.css`；一次即可。组件样式来自包导出的 `@hzaeonai/kestrel-vue3/style.css`，不会在运行时自动注入。

## Vue 3 单文件组件

下面是一个完整的登录表单：等待票据，把票据放进 `X-Kestrel-Ticket` 请求头，并在登录失败后重置组件：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const ticket = ref('');
const error = ref('');
const busy = ref(false);
const passwordInput = ref<HTMLInputElement | null>(null);

function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  error.value = '';
}

async function login() {
  if (!ticket.value) {
    error.value = '请先完成安全验证。';
    return;
  }

  busy.value = true;
  error.value = '';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': ticket.value,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });

    if (!response.ok) {
      // starter 只在最终 401 且预算未用完时恢复同一票据。
      // 此时保留票据并聚焦密码框，直接重试。
      if (response.status === 401 && retryBudget(response) > 0) {
        error.value = '密码错误，验证仍然有效，请重试。';
        passwordInput.value?.focus();
        return;
      }
      // 预算为 0/缺失、403、其他失败或结果不确定时，票据已失效或耗尽：
      // 清除票据并重新请求题目。
      ticket.value = '';
      await captcha.value?.reset();
      error.value = '登录失败，请重新完成安全验证。';
      return;
    }

    // 登录成功：票据已用掉。清除票据并创建会话。
    ticket.value = '';
  } catch {
    // 请求可能已经到达后端，票据也可能已被消费。
    // 重置总是安全的；没用掉的票据会自动过期。
    ticket.value = '';
    await captcha.value?.reset();
    error.value = '网络异常，请稍后重试。';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="login">
    <label>
      用户名
      <input v-model="username" autocomplete="username" />
    </label>

    <label>
      密码
      <input ref="passwordInput" v-model="password" type="password" autocomplete="current-password" />
    </label>

    <KestrelCaptcha
      ref="captcha"
      api-base="/kestrel"
      scene="login"
      locale="zh-CN"
      @verified="onVerified"
      @failed="(event) => console.warn(event.code)"
      @error="(event) => console.warn(event.code)"
    />

    <p v-if="error" role="alert">{{ error }}</p>

    <button type="submit" :disabled="busy">
      {{ busy ? '正在登录…' : '登录' }}
    </button>
  </form>
</template>
```

要点：

- 表单与凭据由页面管理。SDK 从不读取它们，也不会调用 `/api/login`。
- 正常 `PASS` 与静默放行 `ALLOW` 都会触发 `verified`。两种情况按同样方式处理：只把票据保留到发出受保护请求为止。
- 票据放在请求头里，不要放进查询字符串，也不要写日志。
- 读取登录响应中的 `X-Kestrel-Ticket-Retry-Remaining`。只有最终 `401` 且响应头 `> 0` 才保留票据：聚焦密码框并直接重试，不要重新做题。`401` 但响应头为 `0`/缺失、任何 `403`（包括 `KESTREL_INVALID_TICKET` 与 `KESTREL_REQUIRED`）、其他失败或网络错误时，清除票据并调用 `reset()`。票据过期、场景不匹配或预算耗尽同样需要新票据。
- 票据默认只能使用一次。starter 显式配置的 `retryableAttempts` 预算是有限的；不要把 `401` 当成无限重试。账号/IP 限流与锁定仍然必需。
- 登录成功后票据同样已经用掉。清除它。如果页面继续挂载并可能再次使用，在下一次验证前调用 `reset()` 或重新挂载组件。
- 示例中的 `locale` 是静态值。带语言切换的写法见[语言、标题与外观](#语言标题与外观)。

包含语言切换与本地化消息的完整可运行版本位于 [examples/vue-quickstart](../../examples/vue-quickstart)。

## 后端流程与票据消费

浏览器端的流程是：

1. `KestrelCaptcha` 携带场景、语言与信号，向 `/v1/challenge` 发起请求。
2. 若返回 `ALLOW`，SDK 已经拿到票据。若返回 `CHALLENGE`，SDK 展示返回的题目，随后把答案与遥测提交到 `/v1/verify`。这条路径只有在返回 `PASS` 时才会获得票据。
3. 两种成功路径都触发 `verified`，由业务登录表单向自己的接口提交票据和凭据。
4. 在 Spring Boot 接入方式中，Starter 运行在业务应用进程内。`@KestrelProtected("login")` 拦截器先消费 `login` 场景的票据，业务处理方法再校验凭据、执行业务操作并建立会话。

与框架无关的后端伪代码（`consumeKestrelTicket` 代表你所接入的 Kestrel 服务端票据校验调用，不是本 SDK 导出的 HTTP 接口）：

```ts
// POST /api/login —— 你的应用后端（伪代码）。
app.post('/api/login', async (req, res) => {
  const ticket = req.header('X-Kestrel-Ticket');

  // 1. 先按严格单次方式消费票据。Spring Boot starter 可以显式开启有限重试预算。
  const verified = await consumeKestrelTicket(ticket, 'login');
  if (!verified) {
    return res.status(403).json({ code: 'KESTREL_INVALID_TICKET' });
  }

  // 2. 再校验凭据。
  const user = await authenticate(req.body.username, req.body.password);
  if (!user) {
    return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
  }

  // 3. 创建会话。
  return res.json({ ok: true });
});
```

关键规则：

- **先消费，再校验凭据。** 如果票据在密码校验成功之后才检查，它其实什么也没保护：攻击者只要跳过验证码就能不断尝试密码。
- **一张票据只对应一个动作。** 传给票据消费者的动作必须与传给 `KestrelCaptcha` 的 `scene` 相同。用于 `login` 的票据不能用于 `password-reset`。
- **票据默认只能使用一次。** Kestrel Spring Boot starter 的 `@KestrelProtected` 默认 `retryableAttempts=1`，`KestrelVerifier.verifyTicket` 始终严格单次。示例登录显式配置 `retryableAttempts=3`，允许同一票据最多完成三次受保护请求（包含第一次）。只有最终 HTTP `401`、票据未过期且仍有预算时才恢复同一票据。2xx、其他任何最终状态（包括 403/429/5xx）、票据过期、场景不匹配或预算耗尽都不会恢复。这是有限预算，不是无限重试。
- **请求头名称由你决定。** Kestrel Spring Boot starter 默认读取 `X-Kestrel-Ticket`。线上协议约定的是票据值与消费语义，不约定你自己接口的请求头名称。
- **不要在浏览器里校验票据。** 票据不是 JWT，不携带客户端可读的声明；只有服务端集成才能校验并消费它。
- **使用 HTTPS。** 传输过程中，票据与密码都是持有即可使用的敏感凭据。

### 读取重试响应头

消费票据后，starter 会在响应中返回 `X-Kestrel-Ticket-Retry-Remaining`：`retryableAttempts=3` 时依次为 `2`、`1`、`0`；默认/单次路径返回 `0`。这个头只是信息，最终由服务端状态决定票据是否还能恢复。SDK 不解析也不校验票据，因此由你的登录页读取**你自己后端**的响应：

| 你后端的登录响应 | 对票据的处理 |
|---|---|
| 2xx | 清除票据；页面需要再次使用前，关闭/重置组件。 |
| 最终 `401` 且响应头 `> 0` | 保留同一票据与密码状态，聚焦密码输入框，不重新做题直接重试。 |
| `401` 且响应头为 `0`、缺失或格式错误 | 清除票据并调用 `reset()`。没有重试预算的自定义后端不存在剩余预算。 |
| `403 KESTREL_INVALID_TICKET` / `KESTREL_REQUIRED`、过期或场景不匹配 | 清除票据并调用 `reset()`；不要回退到无保护路径。 |
| 429、5xx、其他 4xx、网络错误或结果不确定 | 重试前清除票据并调用 `reset()`。遵守 `Retry-After`；401 只表示凭据错误。 |

跨源应用需要后端发送 `Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`，否则 JavaScript 读取不到该头。限流、失败计数与账号锁定仍然必需：一次做题成功永远不能替代它们。

票据规则的权威说明与相关错误码（`KESTREL_REQUIRED`、`KESTREL_INVALID_TICKET`）见 [PROTOCOL.md](PROTOCOL.md#3-在业务后端消费票据)。
完整登录模式见 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)。

## 弹窗模式：先提交，再验证

如果希望延迟补强验证，请使用 `mode="modal"`：先让用户在干净的表单里输入用户名与密码，点击**登录**后再调用 `open()`。在 `verified` 之前，不要把凭据发送到登录接口。对话框会被传送到 `body`，具备焦点循环，可通过 Escape 或点击遮罩关闭，关闭后会恢复焦点。请传 `:auto-load="false"`，这样在第一次调用 `open()` 之前不会请求题目。

```vue
<script setup lang="ts">
import { ref } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref('');
const error = ref('');
const busy = ref(false);

function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function begin() {
  error.value = '';
  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码。';
    return;
  }
  if (ticket.value) { void login(); return; } // 可重试的 401 之后继续使用同一票据
  captcha.value?.open(); // 尚未发送凭据
}

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': ticket.value,
      },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    captcha.value?.close();
    if (response.ok) {
      ticket.value = '';
      password.value = '';
      await captcha.value?.reset(); // 仅当本页还可以再次登录时需要
      return;
    }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = '密码错误，验证仍然有效，请重试。';
      passwordInput.value?.focus();
      return;
    }
    ticket.value = '';
    error.value = '登录失败，请重新完成安全验证。';
    await captcha.value?.reset();
  } catch {
    ticket.value = '';
    error.value = '网络异常，请重新完成安全验证。';
    await captcha.value?.reset();
  } finally {
    busy.value = false;
  }
}

async function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  await login();
}

function onClosed() {
  if (!busy.value && !ticket.value) void captcha.value?.reset();
}
</script>

<template>
  <form @submit.prevent="begin">
    <label>
      用户名
      <input v-model="username" autocomplete="username" />
    </label>
    <label>
      密码
      <input ref="passwordInput" v-model="password" type="password"
        autocomplete="current-password" />
    </label>

    <KestrelCaptcha
      ref="captcha"
      mode="modal"
      :auto-load="false"
      api-base="/kestrel"
      scene="login"
      @verified="onVerified"
      @closed="onClosed"
    />

    <p v-if="error" role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy">登录</button>
  </form>
</template>
```

说明：

- `begin()` 校验表单并打开弹窗；在 `verified` 交付 `event.ticket` 前，不发送任何登录请求。此时关闭弹窗不会发送任何内容。登录请求未完成期间请禁用提交按钮，避免两个请求花掉同一张票据。
- 组件挂载后，通过组件 ref 调用 `open()`。它会显示对话框、锁定页面滚动、把焦点移到卡片；如果状态为 `idle`、`error` 或 `blocked`，则加载题目。
- 正在校验答案时，`close()` 会被忽略。Escape 与点击遮罩遵循同一规则。
- 首次加载还在进行时关闭对话框会中止请求，并让组件回到 `idle`。使用 `:auto-load="false"` 且尚未打开时，不会发起任何请求。
- 在 `verified` 之后调用 `close()` 是安全的：它会触发 `closed`。示例随后提交凭据并读取 `X-Kestrel-Ticket-Retry-Remaining`；最终 401 且值 `> 0` 时保留票据并聚焦密码输入框。预算为 `0`/缺失、403 或其他失败时，清除票据并调用 `reset()`。
- 对话框只在打开期间渲染，组件实例上的 ref 始终可用。
- 如果 `autoLoad` 为 `true` 的弹窗模式，组件一挂载就会在不可见时开始加载题目。弹窗模式推荐使用 `:auto-load="false"`。

内联流程、延迟弹窗的其他变体与票据重试边界见 [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)。

## 语言、标题与外观

`locale` 控制所有组件文案、错误消息、无障碍标签，以及随出题请求发送的语言。支持 `zh-CN` 与 `en-US`；任何 `en*` 标签都会变成 `en-US`，其他任何标签都会变成 `zh-CN`。改变这个属性会丢弃当前票据并加载新题目。

```vue
<script setup lang="ts">
import { ref, watch } from 'vue';

type Locale = 'zh-CN' | 'en-US';
type Appearance = 'light' | 'dark';

const locale = ref<Locale>('zh-CN');
const appearance = ref<Appearance>('light');

watch(
  locale,
  (value) => {
    // SDK 不会修改文档语言，这一步由宿主页面完成。
    document.documentElement.lang = value;
  },
  { immediate: true },
);
</script>

<template>
  <button type="button" @click="locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'">
    {{ locale === 'zh-CN' ? 'English' : '中文' }}
  </button>

  <KestrelCaptcha
    api-base="/kestrel"
    scene="login"
    :locale="locale"
    :appearance="appearance"
  />
</template>
```

- `title` 会覆盖次级卡片标题文字（默认 `安全验证` / `Security check`）。SDK 不翻译它；如果配合语言切换使用，请自己传入对应语言的字符串。头部的 Aperture K 与小写字标属于独立品牌 lockup，不会被 `title` 替换。
- `theme` 选择服务端的图片主题，与 CSS 主题无关；photo 主题用于 `SLIDER`/`ROTATE`，studio 主题用于点选/配对/计数，若服务端回退，以返回的 `theme` 为准。
- `appearance` 选择亮色或暗色令牌集。SDK 不会自动跟随 `prefers-color-scheme`；请根据自己的偏好或媒体查询监听器绑定它。
- 如需调整颜色、圆角、字体等样式，可以加一层包装类并覆盖 `--kst-*` 令牌。全部令牌与暗色覆盖见 [THEMING.md](THEMING.md)。

```vue
<template>
  <div class="captcha-zone">
    <KestrelCaptcha api-base="/kestrel" scene="login" :locale="locale" />
  </div>
</template>

<style>
.captcha-zone .kestrel-captcha {
  --kst-primary-bg: #0f766e;
  --kst-primary-hover-bg: #115e59;
  --kst-primary-active-bg: #134e4a;
  --kst-card-radius: 16px;
}
</style>
```

请让覆盖样式在 `@hzaeonai/kestrel-vue3/style.css` 之后加载。如果支持 `appearance="dark"`，还要定义对应的暗色值（或把覆盖限定在 `[data-appearance='light']` 下），避免暗色令牌集失去可读性。

## Nuxt 与 SSR

组件使用了 `Teleport`、指针坐标计算、DOM 焦点管理，以及初始化阶段生成的实例随机 id。服务端渲染出的标记不应直接与它水合。请只在客户端渲染。

在 Nuxt 3 中，用 `<ClientOnly>` 包裹组件：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

const ticket = ref('');

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket; // 放进登录请求
}
</script>

<template>
  <ClientOnly>
    <KestrelCaptcha
      api-base="/kestrel"
      scene="login"
      locale="zh-CN"
      @verified="onVerified"
    />
    <template #fallback>
      <div class="captcha-placeholder" aria-hidden="true"></div>
    </template>
  </ClientOnly>
</template>
```

也可以在仅在客户端执行的 Nuxt 插件中注册一次，然后在需要的地方导入类型：

```ts
// plugins/kestrel.client.ts
import KestrelCaptcha from '@hzaeonai/kestrel-vue3';
import '@hzaeonai/kestrel-vue3/style.css';

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.component('KestrelCaptcha', KestrelCaptcha);
});
```

如果在模板中使用全局注册的组件并运行 `vue-tsc`，请补充 `GlobalComponents` 类型声明，或在每个页面局部导入组件，让模板类型检查能够识别它。本包没有提供 Nuxt 模块；它就是一个普通 Vue 组件，只是通过客户端注册的方式使用。

其他 Vue SSR 项目可以使用已挂载标志来保护渲染：

```vue
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { KestrelCaptcha } from '@hzaeonai/kestrel-vue3';

const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
});
</script>

<template>
  <KestrelCaptcha v-if="mounted" api-base="/kestrel" scene="login" locale="zh-CN" />
</template>
```

不要在服务端渲染的树中无条件导入并渲染 `KestrelCaptcha`。包本身的类型与组件定义可以被评估，但组件应像上面这样只在浏览器中挂载。不需要特殊的加载器或服务端入口。

## 脚本标签（UMD）接入

不使用打包器的页面可以先加载全局 Vue 3.2+，再加载 UMD 产物与样式表：

```html
<link rel="stylesheet" href="/assets/kestrel-vue3/style.css" />
<script src="/assets/vue.global.prod.js"></script>
<script src="/assets/kestrel-vue3/kestrel-vue3.umd.cjs"></script>
<script>
  const app = Vue.createApp(App);
  app.component('KestrelCaptcha', KestrelVue3.KestrelCaptcha);
  app.mount('#app');
</script>
```

`KestrelVue3.KestrelCaptcha` 是组件的命名导出，`KestrelVue3.default` 是默认导出。全局 `Vue` 对象必须在 UMD 脚本运行前存在。模板中的短横线属性写法与单文件组件示例一致（`api-base`、`auto-load`、`preferred-type`）。

## 多个实例与共享页面

每个 `KestrelCaptcha` 实例都有独立的状态、计时器、票据与遥测。使用不同 `scene` 的两个组件彼此独立；使用相同 `scene` 的两个组件都可以请求题目，它们得到的票据在该场景内可以互换。如果页面只需要一次验证，优先使用单个实例，并在需要再次验证时调用 `reset()`。

## 内容安全策略与跨源说明

- 题目图片以 `data:` URL 形式到达。严格的 `img-src` 策略必须允许 `data:`，否则图片无法渲染。
- 请求通过 `fetch` 发往 `apiBase`。如果 `apiBase` 是另一个源，请把该源加入 `connect-src`，并在 Kestrel 服务端配置 CORS。推荐使用同源反向代理；`credentials: 'same-origin'` 意味着跨源请求不会携带 Cookie。
- 如果浏览器跨源调用你的登录接口，请通过 `Access-Control-Expose-Headers` 暴露 `X-Kestrel-Ticket-Retry-Remaining`；否则读取该头会得到 `null`，必须按没有重试预算处理。
- SDK 不加载远程字体、图片或脚本。题目图片嵌入在你所配置服务端返回的 JSON 中。

CORS、混合内容与代理示例见 [FAQ.md](FAQ.md#cors-与网络)。

## 相关文档

- [API.md](API.md) —— 属性、事件、暴露的方法与类型。
- [THEMING.md](THEMING.md) —— 令牌、暗色模式、动效与类名钩子。
- [PROTOCOL.md](PROTOCOL.md) —— 线上协议、票据语义与错误。
- [FAQ.md](FAQ.md) —— 故障排查。
- [examples/README.zh-CN.md](../../examples/README.zh-CN.md) —— 运行示例应用。
