# 登录与验证模式

[English](../LOGIN_PATTERNS.md) | **简体中文**

`@hzaeonai/kestrel-vue3` 是浏览器端的验证组件。它渲染题目，并通过 `verified` 事件交付一张短期票据。它不管理账号、密码、会话或授权，也不校验票据。你的应用后端必须先通过单独授权的 Kestrel 服务端校验票据，再校验凭据或执行受保护操作。

## 选择验证放在哪一步

| 模式 | 适用场景 | 工作方式 |
|---|---|---|
| 内联验证 | 风险稳定、较低的普通登录 | 账号、密码与题目在同一个表单里。只有 `verified` 后，才携带票据提交凭据。 |
| 延迟弹窗 | 希望表单干净，或按风险触发补强验证 | 点击**登录**时不发送凭据，而是打开弹窗。只有 `verified` 后，才同时发送凭据与票据。 |
| Passkey / WebAuthn | 抗钓鱼登录或补强验证 | 断言通常不需要再叠加一道人机题。仍需配置好 RP、挑战有效期与限流；注册、找回或降级路径按风险检查。 |
| MFA / OTP | 高价值账号或操作 | 发码前先按风险设防，防止短信/邮件轰炸与枚举。验证码校验本身通常不需要重复出题，除非风险较高。 |
| SSO / OIDC | 企业或联盟身份 | 在应用回调、本地降级与账号绑定环节执行策略。不要把验证题塞进身份提供方。 |
| 注册、找回、改密、高风险交易 | 不可逆或敏感操作 | 使用专用 `scene` 与独立策略。不可逆操作的重试预算必须保持 `1`，不要为了便利而放宽。 |
| 授权的机器代理 | 明确批准的自动化 | 使用由管理员另行签发、限定场景/用途/有效期且可撤销的 grant。不要让代理伪装成浏览器，也不要共用人工票据。 |

SDK 只实现浏览器组件。Passkey/WebAuthn、MFA/OTP、SSO/OIDC、账号找回与代理 grant 都属于接入策略：由你的后端、身份提供方或单独授权的 Kestrel 平台提供。本 SDK 与本仓库不包含这些后端。

## 两种前端流程

`mode` 只控制题目显示在哪里，不决定是否发送凭据。下面两个例子都使用这个响应头辅助函数：缺失、格式错误或非正数的 `X-Kestrel-Ticket-Retry-Remaining` 都表示没有重试预算。

```ts
function retryBudget(response: Response): number {
  const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
  const value = raw === null ? 0 : Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
```

### 内联：先拿到票据，再提交

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref<string | null>(null);
const error = ref('');
const busy = ref(false);

function onVerified(event: VerifiedEvent) { ticket.value = event.ticket; }

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kestrel-Ticket': ticket.value },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    if (response.ok) { ticket.value = null; /* 保存会话并跳转 */ return; }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = '密码错误，请重试。';
      passwordInput.value?.focus();
      return; // 保留同一票据与密码状态
    }
    ticket.value = null;
    error.value = '登录失败，请重新完成验证后再试。';
    await captcha.value?.reset();
  } catch {
    ticket.value = null;
    error.value = '网络异常，请重新完成验证后再试。';
    await captcha.value?.reset();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <form @submit.prevent="login">
    <input v-model="username" autocomplete="username" aria-label="用户名" />
    <input ref="passwordInput" v-model="password" type="password"
      autocomplete="current-password" aria-label="密码" />
    <KestrelCaptcha ref="captcha" api-base="/kestrel" scene="login" @verified="onVerified" />
    <p role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy || !ticket">登录</button>
  </form>
</template>
```

### 延迟弹窗：验证前不发送凭据

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { KestrelCaptcha, type KestrelCaptchaExpose, type VerifiedEvent } from '@hzaeonai/kestrel-vue3';

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref<string | null>(null);
const error = ref('');
const busy = ref(false);

function begin() {
  error.value = '';
  if (!username.value.trim() || !password.value) {
    error.value = '请输入用户名和密码。';
    return;
  }
  if (ticket.value) { void login(); return; } // 可重试的 401 之后继续使用同一票据
  captcha.value?.open(); // 这时才显示题目；尚未发送凭据
}

async function login() {
  if (!ticket.value || busy.value) return;
  busy.value = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Kestrel-Ticket': ticket.value },
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    captcha.value?.close();
    if (response.ok) {
      ticket.value = null;
      password.value = '';
      await captcha.value?.reset(); // 仅当本页还可以再次登录时需要
      return;
    }
    if (response.status === 401 && retryBudget(response) > 0) {
      error.value = '密码错误，请重试。';
      passwordInput.value?.focus();
      return;
    }
    ticket.value = null;
    error.value = '登录失败，请重新完成验证后再试。';
    await captcha.value?.reset();
  } catch {
    ticket.value = null;
    error.value = '网络异常，请重新完成验证后再试。';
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
  if (!busy.value && !ticket.value) void captcha.value?.reset(); // 放弃的题目
}
</script>

<template>
  <form @submit.prevent="begin">
    <input v-model="username" autocomplete="username" aria-label="用户名" />
    <input ref="passwordInput" v-model="password" type="password"
      autocomplete="current-password" aria-label="密码" />
    <KestrelCaptcha ref="captcha" mode="modal" :auto-load="false" api-base="/kestrel"
      scene="login" @verified="onVerified" @closed="onClosed" />
    <p role="alert">{{ error }}</p>
    <button type="submit" :disabled="busy">登录</button>
  </form>
</template>
```

`verified` 携带 `event.ticket`；`open()` 按需加载题目，`close()` 在非校验期间关闭弹窗，`reset()` 丢弃当前题目与票据并加载新题目。用户在弹窗中取消时不得发送任何登录请求。请求未完成期间请禁用登录按钮，避免两个请求花掉同一张票据。

## 票据重试边界与失败处理

SDK 协议本身只签发票据，消费发生在后端。Kestrel Spring Boot starter 中，`@KestrelProtected` 默认 `retryableAttempts=1`（严格单次），示例登录则显式配置为 `3`。`retryableAttempts=N` 允许同一张票据最多完成 `N` 次受保护请求（包含第一次）。`KestrelVerifier.verifyTicket` 始终严格单次。只有**最终 HTTP 401**、票据未过期且还有剩余预算时才恢复同一票据。成功、`403`、`429`、`5xx`、其他最终失败、票据过期、场景不匹配或预算耗尽都不会恢复。

消费票据后，starter 通过 `X-Kestrel-Ticket-Retry-Remaining` 返回还能恢复的次数：`N=3` 时依次为 `2`、`1`、`0`；默认与单次路径返回 `0`。请在**你自己后端**的登录响应中读取这个头。浏览器只有下一次真的用同一张票据请求时，服务端才会继续扣减。跨域时，后端必须发送 `Access-Control-Expose-Headers: X-Kestrel-Ticket-Retry-Remaining`，浏览器才能读取。

| 你的登录结果 | 对票据的处理 |
|---|---|
| 2xx | 清除票据。页面需要再次使用前，关闭或重置组件。 |
| 最终 401 且响应头 `> 0` | 保留同一票据、用户名与密码状态，聚焦密码框。不要重新请求题目。 |
| 401 且响应头为 `0`、缺失或无法读取 | 清除票据并调用 `reset()`；重试前重新验证。非 starter 后端没有重试预算。 |
| `403 KESTREL_REQUIRED` / `KESTREL_INVALID_TICKET`、票据过期、场景不匹配 | 清除票据并调用 `reset()`。不要回退到无保护路径。 |
| 429、5xx、其他 4xx、网络错误或结果不确定 | 重试前清除票据并调用 `reset()`。遵守 `Retry-After`；`401` 只表示凭据错误，不要用于限流或服务故障。 |

这是安全权衡：解出一次题目最多换来 `N` 次密码尝试。默认 `1` 最严格；登录示例用 `3`，只是为了避免密码手误后被迫重新做题。账号/IP 限流、失败计数与锁定仍然必需，不属于 SDK。

## 无障碍与错误处理

- 内联卡片与弹窗提供带标签的区域/对话框、键盘操作、焦点样式、实时播报与减少动态效果。弹窗焦点循环、Escape/遮罩关闭、滚动锁定与焦点归还由 SDK 处理。
- 失败后保留用户名。除非确有必要，不要清空密码；可重试的 401 之后聚焦密码框，并把错误放在附近。用 `role="alert"` 或礼貌播报的实时区域通知错误，不要只靠颜色。
- 请求未完成期间禁用重复提交。仍有可重试票据时不要为同一张票据再开一道题。延迟弹窗模式下，`verified` 前不要发送凭据。
- 票据只保存在页面内存中，不写日志、不放进 URL 查询字符串；后端只返回不含敏感信息的失败细节。

[Vue 快速开始](../../examples/vue-quickstart/src/App.vue) 实现了内联模式。独立的 Kestrel 参考应用实现了内联与提交后弹窗两种流程；它不属于这个 Apache-2.0 SDK 仓库。完整登录与后端示例见 [INTEGRATION.md](INTEGRATION.md)，线上票据契约见 [PROTOCOL.md](PROTOCOL.md#3-在业务后端消费票据)。
