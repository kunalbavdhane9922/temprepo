# Adaptive AI Mentor

A learning-first Chrome extension for supported LeetCode problems. It aims to help users solve problems independently through minimal, behaviour-aware hints rather than generating a solution.

This repository currently contains the **Alpha foundation** described in the PRD:

- a Manifest V3 extension that stores privacy-minimised events locally;
- a shared, typed learner-state and transparent hint policy;
- a safe local fallback hint renderer and output validator for a future AI gateway;
- a minimal HTTP API boundary for local policy evaluation.

## Workspace layout

| Path | Purpose |
| --- | --- |
| `apps/extension` | LeetCode content script, MV3 service worker, and in-page mentor panel |
| `apps/api` | Minimal local policy API; not an authenticated production service |
| `packages/contracts` | Versioned platform/session/event/hint contracts |
| `packages/core` | Privacy guard, learner-state derivation, and heuristic policy |
| `docs/alpha-architecture.md` | PRD-to-implementation map and unresolved decisions |

## Run locally

Use Node 24.14+ and pnpm 11.16+ (the supported ranges are enforced in `package.json`).

```powershell
pnpm install
pnpm test
pnpm build
```

`pnpm typecheck` builds the internal TypeScript project references so every package resolves the declarations from the same clean source state.

To try the extension, open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose `apps/extension/dist`. Open a supported LeetCode problem and use **Ask for a small nudge**.

To run the local API:

```powershell
pnpm dev:api
```

Then visit `http://localhost:8787/health`.

## What is intentionally not in Alpha

No raw source code is collected, synchronised, or sent to a model provider. There is no account system, database, API key in the extension, cloud sync, or production AI integration yet. Those require the product decisions listed in [the Alpha architecture](docs/alpha-architecture.md).
