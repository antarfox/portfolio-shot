# Skill Scan review — Portfolio Shot

Scope: read-only source review of this standalone 0.1.0 working tree before publication. Applied the Skill Scan pre-install checklist to the portable agent skill instructions, CLI, pinned dependency manifest, shared capture engine, optional UI and server, tests, and README. This is a **first-party review**, not an independent audit or a guarantee of security. No private projects or real user data were used. Dynamic tests listed below are separate from the static assessment.

| Gate | Assessment |
| --- | --- |
| Fit / provenance | Original application and shared UI source; packaged IBM Plex Mono Light under SIL OFL 1.1; one pinned runtime dependency, playwright-core 1.66.1 (Apache-2.0). External Chrome is not bundled. Project source is licensed under the Sustainable Use License 1.0. |
| Reachable behavior | UI calls only the loopback API. Capture visits user-specified HTTP(S) URL and permitted public resources; no separate upload, analytics or LLM/Codex service. Browser is isolated; the optional UI stores output in memory and the CLI writes only the requested new local directory. |
| Integration | Explicit local CLI invocation or optional web startup; no agent hooks, lifecycle scripts, plugins, account access, background monitoring or global settings changes. Node.js and Chrome required. |
| Evidence | Source review plus unit and synthetic browser tests; public example.com rendering; no test with private credentials or user projects. |

## Static observations

1. `src/server.mjs`: local listener binds 127.0.0.1 only, validates Host for every request; writes require same Origin, local session token and JSON body. Static file paths are allowlisted. No external API, database, upload or persistent capture storage. Last job only, bounded output memory.
2. `skills/portfolio-shot/scripts/network.mjs` (re-exported by `src/network.mjs`): target URLs reject URL credentials, nonstandard ports, local hostnames and private/reserved IPv4. The HTTP/HTTPS proxy resolves IPv4 and connects to the validated IP rather than looking up the host again. IPv6 is unsupported. Chromium proxy configuration removes the loopback bypass; private resources are denied even when requested by a page.
3. `skills/portfolio-shot/scripts/capture.mjs` (re-exported by `src/capture.mjs`): fresh browser contexts, sandbox enabled, no imported browser profile; service workers, downloads, non-GET/HEAD requests and WebSockets are blocked. Capture prep is bounded and does not click, sign in or consent. External page scripts still execute in Chromium and permitted public resources receive network requests. No claim that a target page has no tracking.
4. `public/`: all text/assets are local, blank URL and optional label/credit on first load; no default identity, user-specific template, CDN, remote fonts, analytics or LLM/Codex integration. The optional UI bundles IBM Plex Mono Light under SIL OFL 1.1; Ki Light is local-only. Input is rendered with textContent; credit and project label are added only to the local ZIP manifest if entered.
5. `skills/portfolio-shot/scripts/zip.mjs`, `package.json`, `package-lock.json`: ZIP is generated locally from fixed filenames, with no shell command. No postinstall/lifecycle script or runtime vendor besides pinned playwright-core.
6. `skills/portfolio-shot/SKILL.md` and `scripts/capture-kit.mjs`: specific public screenshot trigger; no hidden instructions, URLs supplied as literal values, no shell spawning, account lookup or secret reads. CLI refuses existing output directory and creates fixed filenames exclusively with local-only output permissions; no source URL in manifest. The bundled scripts contain their own locked manifest, and the web app re-exports this exact engine. Only the documented npm package install and authorized target/public resources need network access.

## Limits

- This is not a multi-tenant API. No penetration test, third-party dependency audit, Chromium exploit analysis, network firewall audit or formal verification was performed.
- DNS validation plus proxy are defense-in-depth, not proof against hostile browsers, malicious pages or nonstandard network routing. Keep local-only and do not capture sensitive URLs.
- Target scripts can change dynamically and may call public GET resources for analytics. App itself has no analytics and never uploads captures or optional metadata to another service.
- Chrome updates, dependencies and any future source changes require a new review. The owner selected the Sustainable Use License 1.0 for the original application and shared UI.

## Dynamic verification (separate)

- Unit tests: address parsing, reserved IP blocks, direct private target resolution, proxy rejection of private HTTP/CONNECT, ZIP CRC/format, bounded settings.
- Chromium synthetic fixture: five delayed scroll-triggered sections appear; page returns to top; full-page PNG dimensions verified for desktop 1440×3500 and mobile 390×3500.
- Example.com, full UI smoke test: desktop 1440×960, mobile 390×921 and cover 1440×960 PNGs rendered via the real public proxy. Clicked Download ZIP; verified all 4 entries, CRC32, dimensions and optional manifest values. The UI made no separate outbound calls. No private target involved.
- Local UI integration test: default identity fields empty; no outbound requests when opening the UI or submitting a rejected local URL; missing token request rejected; 390px viewport has no horizontal document overflow.

- Standalone CLI verification from a fresh copy outside the application: pinned dependency installed from local cache; www.example.com yielded desktop 1440×960, mobile 390×921 and cover 1440×960, validated PNG dimensions and ZIP CRCs. Private loopback URL and existing output directory both refused. The earlier example.com hostname returned HTTP 403 in this environment; no bypass was attempted.

**Verdict: suitable for isolated local trial**, with an independent static review and subsequent recheck completed before release. Do not deploy as an Internet-exposed service.

## Pre-release independent static review

An independent read-only review of the candidate source and standalone archives, followed by a recheck of corrective changes, found no personal email, credentials, unrelated private project content or embedded telemetry in the release candidates. This was a scoped static review, not a penetration test or security guarantee. See LICENSE.md and NOTICE.md for the selected distribution terms.
