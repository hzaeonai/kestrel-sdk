# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 2.x | Latest published release of each SDK package |

Use the current Vue or Web SDK release for security fixes. There is no long-term
support commitment for pre-release snapshots or forks.

## Reporting a vulnerability

Please **do not open a public issue** for a vulnerability.

Use GitHub's private vulnerability reporting for this repository
(**Security → Advisories → Report a vulnerability**). Include:

- the affected SDK version (`@hzaeonai/kestrel-vue3` 2.0.1, or the version you tested);
- the impact and the conditions needed to trigger the issue;
- a minimal reproduction or proof of concept;
- relevant browser/OS details and any sanitized logs.

Do not include production tickets, customer data, credentials, private keys or
other secrets. If private reporting is not enabled for the repository, contact
the maintainers through the support route in [SUPPORT.md](SUPPORT.md) and ask
for a private channel before sharing details.

Reports are handled on a best-effort basis. We will acknowledge receipt, work
with you to understand and reproduce the issue, and coordinate disclosure
timing.

## Scope

This repository contains the browser SDK only. The Kestrel server, risk policy,
license issuance, ticket storage and business-endpoint enforcement are not part
of this repository and should be reported through the Kestrel server vendor's
security/support channel supplied with your license.

**In scope for the SDK:**

- client-side exposure of tickets, answers, target data or sensitive telemetry;
- cross-site scripting or unsafe HTML injection in the widget;
- telemetry collecting data beyond what the documentation describes;
- validation bugs that let a malicious server payload cause unexpected
  behaviour in the component;
- dependency or build-pipeline risks in this repository.

**Out of scope for the SDK:**

- missing or weak enforcement of answers, risk decisions, rate limits, ticket
  consumption or licensing on the server;
- forged browser signals, forged telemetry or forged answers — these are
  attacker-controlled by design and are not authentication;
- self-XSS or attacks that require the user to paste malicious code into their
  own browser;
- reports about third-party sites that embed the SDK.

Browser signals and telemetry are risk features, never security credentials.
The server is the security boundary: it must validate answers, enforce rate
limits and risk policy, and consume tickets atomically. A report that the
browser can be modified to bypass client-side checks is not a vulnerability by
itself, but a concrete path that bypasses server checks is valuable — please
report it through the vendor's channel.

## Good-faith research

We welcome good-faith security research that respects users' privacy and avoids
service disruption. Do not access other users' data, do not run denial-of-service
tests, and give us a reasonable opportunity to fix the issue before public
disclosure. We will not take action against researchers who follow this policy.

## Handling

Valid reports are fixed privately, covered by regression tests where practical,
and documented in the changelog/security advisory at an agreed time. Credit is
given on request.
