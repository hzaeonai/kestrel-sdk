<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  KestrelCaptcha,
  type KestrelCaptchaExpose,
  type VerifiedEvent,
} from '@kestrel/vue3';

type Locale = 'zh-CN' | 'en-US';

const copy = {
  'zh-CN': {
    brand: 'Kestrel 快速开始',
    title: '登录你的账户',
    intro: '在提交账号密码之前完成一次安全验证。',
    username: '用户名',
    password: '密码',
    usernamePlaceholder: '输入用户名',
    passwordPlaceholder: '输入密码',
    signIn: '登录',
    signingIn: '正在登录…',
    needTicket: '请先完成安全验证。',
    needCredentials: '请输入用户名和密码。',
    wrongPassword: '密码错误，请重试。',
    failed: '登录失败，请重新完成安全验证后再试。',
    success: '登录成功。',
    switchLanguage: 'English',
    noServer: '示例不包含后端：请将 /kestrel 与 /api/login 指向你的服务。',
  },
  'en-US': {
    brand: 'Kestrel quickstart',
    title: 'Sign in to your account',
    intro: 'Complete one security check before submitting your credentials.',
    username: 'Username',
    password: 'Password',
    usernamePlaceholder: 'Enter your username',
    passwordPlaceholder: 'Enter your password',
    signIn: 'Sign in',
    signingIn: 'Signing in…',
    needTicket: 'Complete the security check first.',
    needCredentials: 'Enter your username and password.',
    wrongPassword: 'Incorrect password. Please try again.',
    failed: 'Sign-in failed. Complete the security check again and retry.',
    success: 'Signed in successfully.',
    switchLanguage: '中文',
    noServer: 'This example has no backend: point /kestrel and /api/login at your server.',
  },
} as const;

const locale = ref<Locale>('zh-CN');
const text = computed(() => copy[locale.value]);

const captcha = ref<KestrelCaptchaExpose | null>(null);
const username = ref('');
const password = ref('');
const passwordInput = ref<HTMLInputElement | null>(null);
const ticket = ref('');
const message = ref('');
const messageTone = ref<'neutral' | 'error' | 'success'>('neutral');
const busy = ref(false);

watch(
  locale,
  (value) => {
    document.documentElement.lang = value;
    // Changing the SDK locale discards its current ticket, so clear ours too.
    ticket.value = '';
    message.value = '';
    messageTone.value = 'neutral';
  },
  { immediate: true },
);

function switchLocale() {
  locale.value = locale.value === 'zh-CN' ? 'en-US' : 'zh-CN';
}

function onVerified(event: VerifiedEvent) {
  ticket.value = event.ticket;
  message.value = '';
  messageTone.value = 'neutral';
}

async function resetVerification() {
  ticket.value = '';
  await captcha.value?.reset();
}

async function signIn() {
  if (busy.value) return;

  if (!username.value.trim() || !password.value) {
    message.value = text.value.needCredentials;
    messageTone.value = 'error';
    return;
  }

  if (!ticket.value) {
    message.value = text.value.needTicket;
    messageTone.value = 'error';
    return;
  }

  busy.value = true;
  message.value = '';

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Kestrel-Ticket': ticket.value,
      },
      body: JSON.stringify({
        username: username.value,
        password: password.value,
      }),
    });

    if (!response.ok) {
      // A final 401 may keep the same ticket when the server reports remaining
      // retry budget in the response header. Keep it and focus the password.
      if (response.status === 401) {
        const raw = response.headers.get('X-Kestrel-Ticket-Retry-Remaining');
        const remaining = raw === null ? 0 : Number(raw);
        if (Number.isFinite(remaining) && remaining > 0) {
          message.value = text.value.wrongPassword;
          messageTone.value = 'error';
          passwordInput.value?.focus();
          return;
        }
      }
      // A 0/missing budget, 403, any other failure or an ambiguous result means
      // the ticket is spent or rejected. Drop it and request a fresh challenge.
      await resetVerification();
      message.value = text.value.failed;
      messageTone.value = 'error';
      return;
    }

    password.value = '';
    ticket.value = '';
    await captcha.value?.reset();

    message.value = text.value.success;
    messageTone.value = 'success';
  } catch {
    // The request may have reached the backend, so assume the ticket is spent.
    await resetVerification();
    message.value = text.value.failed;
    messageTone.value = 'error';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="page">
    <section class="panel" aria-labelledby="quickstart-title">
      <header class="panel__top">
        <div class="brand">
          <span class="brand__mark" aria-hidden="true">K</span>
          <span>{{ text.brand }}</span>
        </div>
        <button type="button" class="text-button" @click="switchLocale">
          {{ text.switchLanguage }}
        </button>
      </header>

      <div class="intro">
        <h1 id="quickstart-title">{{ text.title }}</h1>
        <p>{{ text.intro }}</p>
      </div>

      <form class="form" novalidate @submit.prevent="signIn">
        <div class="field">
          <label for="quickstart-username">{{ text.username }}</label>
          <input
            id="quickstart-username"
            v-model="username"
            type="text"
            name="username"
            autocomplete="username"
            :placeholder="text.usernamePlaceholder"
          />
        </div>

        <div class="field">
          <label for="quickstart-password">{{ text.password }}</label>
          <input
            id="quickstart-password"
            ref="passwordInput"
            v-model="password"
            type="password"
            name="password"
            autocomplete="current-password"
            :placeholder="text.passwordPlaceholder"
          />
        </div>

        <KestrelCaptcha
          ref="captcha"
          api-base="/kestrel"
          scene="login"
          :locale="locale"
          @verified="onVerified"
        />

        <p
          v-if="message"
          class="message"
          :class="`message--${messageTone}`"
          :role="messageTone === 'error' ? 'alert' : 'status'"
        >
          {{ message }}
        </p>

        <button class="submit" type="submit" :disabled="busy">
          {{ busy ? text.signingIn : text.signIn }}
        </button>

        <p class="note">{{ text.noServer }}</p>
      </form>
    </section>
  </main>
</template>
