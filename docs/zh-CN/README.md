# Kestrel Vue 3 SDK 文档

[English](../README.md) | **简体中文**

功能概览、安装、快速开始与 API 摘要请先看[项目 README](../../README.zh-CN.md)。下面的指南会更深入一些。

| 指南 | 内容 |
|---|---|
| [API.md](API.md) | 属性、事件、暴露的方法、状态、协议类型、导出辅助函数与无障碍说明。 |
| [INTEGRATION.md](INTEGRATION.md) | 原生与 Vue 3 接入、登录流程、后端票据消费、弹窗模式、语言、标题、外观、UMD 与 Nuxt/SSR 挂载。 |
| [LOGIN_PATTERNS.md](LOGIN_PATTERNS.md) | 内联与提交后弹窗登录、Passkey/WebAuthn、MFA/OTP、SSO/OIDC、敏感操作、代理 grant、票据重试边界与无障碍。 |
| [THEMING.md](THEMING.md) | Aperture K 控件头尾品牌与标题分离、全部 `--kst-*` 令牌及亮色/暗色默认值、尺寸、暗色外观、减少动态效果、品牌覆盖与稳定类名钩子。 |
| [PROTOCOL.md](PROTOCOL.md) | `/v1` HTTP 协议：出题请求、主题家族与偏好提示、六种响应结构、校验请求、`track.v1` 遥测、错误、票据、示例流程与版本兼容。 |
| [FAQ.md](FAQ.md) | 排查安装、CORS、混合内容、加载失败、403/429、图片地址、超时、关闭遥测、语言、SSR 与票据复用。 |
| [ROADMAP.md](ROADMAP.md) | 正在考虑的想法 —— 不构成承诺。 |
| [examples/README.zh-CN.md](../../examples/README.zh-CN.md) | 用 Vite + Vue 快速开始示例接入 Kestrel 服务端。 |

项目文件：

- [CHANGELOG.md](../../CHANGELOG.md) —— 版本历史。
- [CONTRIBUTING.md](../../CONTRIBUTING.md) —— 开发流程与评审清单。
- [SECURITY.md](../../SECURITY.md) —— 私下报告漏洞。
- [SUPPORT.md](../../SUPPORT.md) —— 获取帮助的途径。
- [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md) —— 社区行为准则。
- [NOTICE](../../NOTICE) —— 商标与内置资源说明。
- [LICENSE](../../LICENSE) —— Apache License 2.0。

## 语言覆盖

每份开发者指南都在 [`docs/zh-CN/`](README.md) 下有中文版本：[API.md](API.md)、[INTEGRATION.md](INTEGRATION.md)、[LOGIN_PATTERNS.md](LOGIN_PATTERNS.md)、[THEMING.md](THEMING.md)、[PROTOCOL.md](PROTOCOL.md)、[FAQ.md](FAQ.md) 与 [ROADMAP.md](ROADMAP.md)。两份 README 分别是 [README.md](../../README.md) 与 [README.zh-CN.md](../../README.zh-CN.md)；示例说明有 [examples/README.md](../../examples/README.md) 与 [examples/README.zh-CN.md](../../examples/README.zh-CN.md) 两个版本。

README 与指南引用的截图位于 `docs/screenshots/en/` 与 `docs/screenshots/zh-CN/`，文件名为 `widget-slider.png`、`widget-rotate.png`、`widget-pair.png`、`widget-count.png`、`widget-success.png` 与 `widget-error.png`。请使用与页面语言对应的目录。

仓库的社区文档（贡献、安全、支持、行为准则）与版本记录使用英文维护。欢迎用中文或英文提交 issue 与拉取请求。
