# Kyrti AI — Adaptive AI Mentor for Competitive Programming

[![Manifest V3](https://img.shields.io/badge/Chrome_Extension-Manifest_V3-blue.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9+-blue.svg)](https://www.typescriptlang.org/)
[![pnpm workspace](https://img.shields.io/badge/pnpm-workspace-orange.svg)](https://pnpm.io/workspaces)
[![Node Version](https://img.shields.io/badge/Node-%3E%3D24.14.0-brightgreen.svg)](https://nodejs.org/)

**Kyrti AI** is an offline-first, learning-centric Chrome Extension and local intelligence framework designed to assist software engineers and students on competitive programming platforms like LeetCode. Unlike conventional generative code assistants that dump complete solutions and hinder problem-solving growth, Kyrti AI observes real-time editor telemetry, models learner state, and delivers minimal, deterministic, progressive nudges.

---

## 🏗️ System Architecture

The architecture separates platform-specific DOM adapters, service worker event brokers, local persistence engines, and platform-agnostic core policy engines.

![Kyrti AI System Architecture](./docs/kyrti_architecture.svg)

---

## 🌟 Key Features & Guarantees

- **Learning-First Intervention Policy**: Evaluates learner signal state (elapsed attempt time, revision bursts, idle duration, run/submission outcomes) to enforce a non-escalating intervention ceiling.
- **Privacy-Preserving Telemetry**: Zero source code, raw editor snippets, or sensitive payload data are ever collected, persisted, or transmitted.
- **Offline-First Architecture**: Powered by Manifest V3 Service Workers and IndexedDB, providing local heuristic hints without needing an external cloud API or database.
- **DOM & Route Isolation**: `LeetCodeAdapter` isolates fragile DOM selectors and single-page navigation observers (`RouteMonitor`), exposing normalized, source-free observations to internal queues.
- **Event Idempotency & Deduplication**: `ExtensionEventBroker` guarantees deduplicated, session-scoped delivery across service worker lifecycle restarts.

---

## 📂 Workspace Structure

This project is organized as a modular `pnpm` monorepo:

```text
coder_ai/
├── apps/
│   ├── extension/          # Manifest V3 extension (LeetCode adapter, MV3 worker, Shadow-DOM UI)
│   └── api/                # Local HTTP policy API boundary for evaluation
├── packages/
│   ├── contracts/          # Strongly-typed platform, session, event, and hint schemas
│   └── core/               # Privacy guard, learner-state derivation engine, & policy engine
├── docs/
│   ├── alpha-architecture.md   # Architectural boundary specifications & PRD mapping
│   └── kyrti_architecture.svg  # Sovereign AI Protocol Vector System Architecture
├── adaptive_ai_mentor_production_prd.docx # Core Product Requirements Document
├── pnpm-workspace.yaml     # Monorepo configuration
├── package.json
└── README.md
```

---

## 🧱 Component Breakdown

### 1. Platform Adapter Boundary (`apps/extension/src/platform`)
- **`LeetCodeAdapter`**: Isolates LeetCode SPA route changes (`leetcode.com/problems/<slug>/`), extracts problem identity slugs, and monitors editor events without capturing raw source text.
- **`RouteMonitor`**: Instruments History API navigation (`pushState`, `popstate`), cleanly terminating active sessions when switching problems and resetting session state.

### 2. Event Broker & Service Worker (`apps/extension/src/worker`)
- **`ExtensionEventBroker`**: Validates observation timestamps, de-duplicates in-flight messages, and tags events with worker-issued session tokens.
- **`ExtensionMessageCoordinator`**: Coordinates MV3 service worker tasks, executing state updates against persistent storage.

### 3. Local Persistence (`IndexedDbLocalTimelineStore`)
- Operates isolated object stores for `sessions`, `events`, `decisions`, `hints`, and `outbox`.
- Implements strict storage limits (e.g., 1,000 total events, 250 events per session) with automated FIFO retention trimming.

### 4. Core Policy & Privacy Guard (`packages/core`)
- Enforces strict data sanitization before event storage.
- Derives learner state (typing frequency vs actual progress) to determine hint eligibility.

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: `>= 24.14.0`
- **pnpm**: `>= 11.16.0`

### Installation & Setup

1. **Clone the repository**:
   ```powershell
   git clone https://github.com/kunalbavdhane9922/Adaptive-AI-Mentoring-Extension-for-Competitive-Programming-.git
   cd Adaptive-AI-Mentoring-Extension-for-Competitive-Programming-
   ```

2. **Install dependencies**:
   ```powershell
   pnpm install
   ```

3. **Build workspace packages and extension**:
   ```powershell
   pnpm build
   ```

4. **Run test suite & type checks**:
   ```powershell
   pnpm test
   pnpm typecheck
   ```

---

## 🔌 Running locally

### Load Extension in Chrome
1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** (toggle switch in the top right corner).
3. Click **Load unpacked** and select the folder:
   `apps/extension/dist`
4. Navigate to any supported LeetCode problem page (`https://leetcode.com/problems/<problem-slug>/`).
5. The Kyrti AI Shadow-DOM mentor panel will mount seamlessly in the bottom right corner.

### Run Local Policy API
To start the standalone HTTP policy service:
```powershell
pnpm dev:api
```
The server will start on `http://localhost:8787`. Verify health status at `http://localhost:8787/health`.

---

## 🛠️ Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend UI / Overlay** | Shadow DOM, Vanilla TS, React Tailwind UI Components |
| **Extension Engine** | Chrome Extensions MV3, Service Workers, Content Scripts |
| **Local Storage** | IndexedDB, Chrome Local Storage API |
| **Monorepo Tools** | pnpm Workspaces, TypeScript Project References |
| **Local Policy Server** | Node.js, Express / HTTP Services |

---

## 📄 License & Attribution

Developed by [Kunal Bavdhane](https://github.com/kunalbavdhane9922) as part of the Sovereign AI Enterprise & Learning Protocol initiatives.
