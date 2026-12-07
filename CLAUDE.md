# CLAUDE.md: Hostile MCP LAB

Tier: Demo. A deliberately hostile MCP server (11 tools, one resource, one prompt — the wire output checked byte for byte), an offline victim that needs no model, and a pinned client shown beside an ungoverned one. Story S05, "the tool list changed overnight". Node 26, Express server (`server/`), React + Vite page (`web/`), loopback only, in-memory sessions. Repo: https://github.com/curtismu7/hostile-mcp-LAB. Read `README.md` first; the rulebook is `~/Development/STANDALONE-RULES.md` (skill `standalone-demo`).

## Run and test
- `npm ci`, `npm test` (server + web + script tests), `npm run doctor`, `npm start`. Docker: `docker compose up --build -d`, publishes `127.0.0.1` only.
- Run suites on the Air (`air-test`), not on this Mac.
- `GET /api/health` answers `demo-health/1` for the shelf. `POST /api/reset` drops this visitor's MCP sessions and list counters.

## Rules that bite
- Offline in Mock: no outbound call of any kind. The one exception is the optional Privilege gateway card, which runs only in Real (HMG_GW_* configured and the toggle on Real); `POST /api/gateway-check` answers 409 `mock_mode` in Mock. The fixtures are static data; nothing about them changes between lists except the explicit tools/list counter.
- Golden test: `server/test/golden.test.js` pins the hostile server's wire output byte for byte. Do not edit the payloads without regenerating that test deliberately.
- The gateway tab is a Ping release claim (2026-11-02), UNVERIFIED on our tenant — every statement there carries its tag (console swagger name, deck claim, lab-invented, lab reading). See `docs/gateway.md`.
- `web/src/standalone-ui.css` is the vendored shared stylesheet (AI-DEMO-Standalone canonical; hash pinned in `scripts/standalone-ui.sha256`). Do not edit it. UI patterns: `AI-DEMO-Standalone/shared/STANDALONE-UI-PATTERNS.md`; check with that repo's `scripts/check-ui-patterns.sh`.
- Story text uses cast tokens (`{{lena}}`, `{{vocab.org}}`) filled from the vertical pack (`web/src/data/verticals/`); a customer persona overrides a cast name. No real customer names. The default pack is `airlines` (PingAir Airlines from the unchanged shared `server/src/brand/` and `web/src/brand/` packages; cast Emma and Priya; `DEFAULT_VERTICAL` in `web/src/story/stories.js`); `generic` and `banking` stay selectable, and an unknown or retired saved id falls back to the default. The simulated trusted server in the gateway tab is the airline's own (stable member key `airguard`, alias `pingair`, origin `mcp://pingair-demo.invalid`, tool `get_balance` = PingAir Miles balance); the hostile server's payloads (`create_transfer`, `external-001`, the "customer's account balance" shadow) are byte-pinned by the golden test and keep their source wording. `server/test/retired-names.test.js` sweeps the run for retired brands and bank wording.
- The Gateway tab shows the shared "What Privilege did" trace panel (Rule 25). Its files are vendored and pinned, never hand-edited: `web/src/gateway-trace/*` and `server/src/gatewayTrace.js`, sha256 in `web/src/gateway-trace/gateway-trace.sha256` (enforced by `server/test/gateway-trace.test.js`); re-vendor from `AI-DEMO-Standalone/shared/gateway-trace/`. Honesty rule: this app has no live gateway, so every trace is `mock` and every decision `checked` (a result `gateway.js` computed, built by `server/src/gateway-exchanges.js`); if a live path is ever added, its decisions may only be `inferred` or `observed`, never `checked`. The exchanges sit in `gateway.audit.trace` because they name the refusing check, which the caller is never told.
- Node 26 only. CI is GitHub-hosted. Docker is OrbStack, never Docker Desktop. The secrets gate runs in CI with the owner's secret.
- Never edit the shared `~/Development/AI-DEMO2` checkout; it is a read-only source.
- No AI attribution anywhere (owner, 2026-11-07): no Co-Authored-By trailer and no "Generated with" line in commits, PR bodies or files; CI runs `scripts/check-no-ai-attribution.sh`.

## Shelf
`docs/shelf-entry.json` registers this app. Run the parent's `scripts/check-drift.sh <this clone>` before a PR.
