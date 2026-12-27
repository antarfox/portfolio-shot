# Portfolio Shot

**Agent Skill for creating portfolio-ready responsive website screenshots.** Make a complete desktop + mobile screenshot kit with Claude Code, Codex or Gemini CLI, using the bundled local renderer. No hosted screenshot API or login. The included web preview/editor is optional, for people who prefer a browser UI.

![Desktop and mobile full-page PNGs of a fictional sample website](docs/preview.png)

*Actual full-page screenshots of a synthetic responsive sample page, produced with the capture preparation routine.*

[Project page](https://antarfox.github.io/portfolio-shot/)

## Use as an Agent Skill

Copy the entire [`skills/portfolio-shot/`](skills/portfolio-shot/) folder (including `scripts/`) to your agent's project-level skills directory:

| Agent | Project location | Example invocation |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/portfolio-shot/` | `/portfolio-shot https://www.example.com` |
| [Codex](https://developers.openai.com/codex/skills) | `.agents/skills/portfolio-shot/` | `$portfolio-shot Capture https://www.example.com for my portfolio` |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `.gemini/skills/portfolio-shot/` | Ask Gemini to use Portfolio Shot for your URL; confirm skill activation if required. |

Read [SKILL.md](skills/portfolio-shot/SKILL.md) before installing or executing it. Node.js 22+ and an available Chrome/Chromium are required. The skill folder contains its own pinned dependency lock and the actual screenshot engine; it can run completely without the optional website.

### Direct command line

From this repository (one-time dependency installation):

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run capture -- --url https://www.example.com --out ./portfolio-kit
```

From a standalone copy of the skill folder, go into its `scripts/` directory, run `npm ci --ignore-scripts --no-audit --no-fund`, then run `node capture-kit.mjs --url https://www.example.com --out ./portfolio-kit`. The output folder must be new. Run `--help` for all options.

Example agent request: “Capture my public portfolio in desktop and mobile, include a cover and a ZIP, and check that lazy-loaded sections are visible.”

## Optional web editor — run locally

Requires Node.js 22+ and Google Chrome (or Chromium installed through Playwright).

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm start
```

Open **http://127.0.0.1:4177**. To choose another port, set `PORT`. To use another browser executable, set `CHROME_PATH`. The renderer is an isolated, sandboxed Chromium instance; do not disable the sandbox.

## What it exports

- Desktop 1440 × 960 viewport, full-page PNG
- Mobile 390 × 844 viewport, full-page PNG
- Desktop cover (first viewport) PNG
- ZIP of all three and a JSON manifest (dimensions, motion setting, warnings, capture timestamp)
- 1× or 2× pixel density; actual PNG sizes are displayed.

The capture visits each page in a fresh browser context, performs a bounded scroll sweep, waits for fonts and images, returns to the top, and takes screenshots with finite CSS animations disabled. Reduced motion is enabled by default.

## Privacy & security

**Local-only. No telemetry, API keys, LLM/Codex, or separate screenshot uploads.** The selected target and its permitted public resources receive normal network requests.

[Reviewed using the Skill Scan checklist](SECURITY-REVIEW.md) — first-party read-only source assessment, not independent certification or a security guarantee.


No analytics, user accounts, cookies copied from active browsers, external upload, or automatic publishing. The optional web editor keeps results in memory until a new capture replaces them or it exits. The skill CLI writes only to the fresh output directory selected by the user. The manifest does not preserve the source URL. Optional project label and credit/GitHub username are supplied by the user, left blank by default and included only in the locally downloaded manifest. No personal voice, content, identity or default user-specific templates are included. The tool has no Codex/LLM/API integrations. A URL typed into the app is visited, so the destination and its permitted public subresources receive normal browser network requests. Never enter URLs containing sensitive tokens or data.

The service binds only to loopback and checks Host, Origin and a random local session token. Capture traffic is routed through a loopback-only DNS-validating proxy; targets must resolve to public IPv4 addresses, and the proxy connects to the validated IP. Nonstandard ports, private/reserved network targets, credentials in URLs, non-HTTP(S) navigation and non-GET/HEAD content requests and WebSockets are blocked. HTTPS is not intercepted. This is defense-in-depth for local personal use, **not a hardened multi-tenant screenshot API**. Do not expose the server to the network or deploy it remotely.

## Limitations

Not all JavaScript animation timelines, parallax, nested scroll areas, canvas/video, cookie walls, authentication, infinite lists or lazy iframes can be captured faithfully. The script never clicks or bypasses a login or consent dialog. Reduced motion may change visual behavior on some sites. A screenshot may be wider than its viewport if the page has horizontal overflow. The app reports incomplete images and time-bound scroll preparation; inspect every result before sending it to a gallery. It does not submit to any gallery or guarantee acceptance.

A single job runs at a time, with conservative scroll, screenshot dimensions, image size and time limits. 2× is more memory intensive. IPv6-only targets are not currently supported. Existing Chrome is launched with a fresh temporary profile.

## Tests

```sh
npm test
npm run test:capture
npm run test:ui
```

An additional opt-in `npm run test:public` visits only www.example.com to exercise the complete capture/download path. The integration test creates a synthetic page in Chromium, exercises scroll-triggered content and verifies PNG dimensions at both device sizes. It makes no requests to user projects.

Dependency: playwright-core (Apache-2.0). No other runtime npm dependencies. Chrome/Chromium is external, not bundled. The application and shared interface source are original. The bundled IBM Plex font has its own SIL Open Font License; The original application and shared CSS are licensed under the Sustainable Use License 1.0.

## Shared interface system

The app and its landing page consume the shared Utility Design System stylesheet snapshots, generated together from the canonical tokens and components. The app serves these local files through an explicit static allowlist. Ki Light is optional and resolved through local font lookup; IBM Plex Mono Light is bundled under SIL OFL 1.1 for selected UI symbols, with its license in `public/vendor/fonts/OFL.txt`. No remote font service or external stylesheet is used. Portfolio-specific composition lives in `public/styles.css`. The shared CSS is licensed under the Sustainable Use License 1.0.

Current vendored SHA-256:

- `tokens.css`: 83d3458ad1217b4dc92a6e7a4bf9f942170deda03d4d9141e3d55fc8eb9b8d83
- `components.css`: d3be981264337868c0592c26f654dd0733d716895b5c40a5daf995328499dda1

Both stylesheets are synchronized byte-for-byte from the shared source. Recompare after future changes; do not edit the vendor copies independently.

### Alternative local visual exploration
Append `?theme=bento` to the local page URL to preview the alternate rounded-cell visual theme. The original ruled workspace remains the default. Both themes share the same functionality and local-only data policy.

## License and attribution

Original project by [antarfox — andreyantar.com](https://andreyantar.com/). Licensed under [Sustainable Use License 1.0](LICENSE.md). See [NOTICE.md](NOTICE.md) and preserve the original attribution in copies and public forks. Third-party components retain their own licenses.

[Project page](https://antarfox.github.io/portfolio-shot/) · [Contributing](CONTRIBUTING.md)
