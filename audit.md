Phase 0 audit complete
No source, configuration, or documentation files were changed during this audit.
The Alpha has a sound product boundary, but it is not release-ready. The immediate issue is that strict TypeScript compilation currently fails in both the API and extension.
1. Current Architecture Summary
Area	Current implementation
Extension	MV3 content script on LeetCode problem URLs, Shadow-DOM mentor panel, service worker
Data flow	Content script → chrome.runtime message → service worker → chrome.storage.local mutable session blob → local policy → fallback hint
Contracts	Shared TypeScript types, but no runtime schemas or per-event session relationship
Policy	Deterministic heuristic policy; defaults to silence and applies a 90-second cooldown
API	Stateless native Node HTTP server that evaluates a supplied session; extension does not call it
Persistence	One session blob per platform + problemSlug; no session close, event outbox, sync cursor, or retention
Delivery	pnpm workspace, TypeScript, esbuild; no Git repository, CI, deployment definition, or operational environment


The existing core separation is directionally correct:
LeetCode DOM
  -> content integration
  -> normalized behavioural event
  -> policy engine
  -> approved hint level
  -> fallback / future AI generation
  -> in-page UI
2. Critical Problems
Severity	Finding
CRITICAL	The repository does not typecheck. [`apps/api/src/server.ts`](D:/College/Projects/Personal/coder_ai/apps/api/src/server.ts) and [`apps/extension/src/service-worker.ts`](D:/College/Projects/Personal/coder_ai/apps/extension/src/service-worker.ts) pass boolean | undefined to an exact optional property. No release should proceed while the baseline fails strict compilation.
CRITICAL — production deployment blocker	The API has no authentication, authorization, runtime request validation, rate limiting, trusted CORS policy, persistence, audit trail, or timeout controls. It also sends Access-Control-Allow-Origin: *. It is acceptable only as a local Alpha stub, never as a public endpoint.
CRITICAL — AI integration blocker	validateStructuredHint is only a weak regex check; it has no runtime schema, no content-length limits, and can miss solution leakage in ordinary prose or many code forms. An AI provider must not be connected until this becomes a server-side, schema-first validation boundary.


3. Architecture-Gap Report
Severity	Finding and impact
HIGH	Events lack sessionId, event-level schema version, producer/version metadata, and discriminated payloads. The future backend cannot ingest individual events safely or link them reliably to sessions.
HIGH	Session storage is an ever-growing mutable blob keyed only by platform and problem slug. Returning to a problem reuses the old session indefinitely; no retry/attempt lifecycle exists. This will hit extension storage limits and cannot become a durable server model.
HIGH	Deduplication is not idempotent. A duplicate manual event may be ignored in the event array but still recalculate a decision and append another hint_rendered event.
HIGH	The privacy guard is only a shallow deny-list of payload keys. Runtime callers can use another key or a string value containing source code; the API does not invoke the guard at all.
HIGH	The content script temporarily reads and retains raw DOM result text in lastResult. The broad console/result selectors may capture more information than intended. Normalise immediately to an outcome enum; never retain source/result text.
HIGH	LeetCode integration is brittle: URL regex, text-labelled buttons, class-name substring selectors, and mutation scanning all live in one content script. There is no adapter interface, capability detection, selector fixture, health signal, or SPA navigation handling.
HIGH	Message failures are not handled consistently. Background/service-worker loss or storage failure can become unhandled promise rejection; the UI records hint_rendered before confirming that it rendered the hint.
HIGH	No pause, delete, export, consent, retention, external-AI disclosure, or account-data controls exist. These are intentionally deferred, but mandatory before any beta collecting user data.
HIGH	No integration, extension, API, privacy, contract, sync, malformed-input, or failure-mode tests exist. Four policy tests pass when directly invoked; the normal Node test runner is sandbox-blocked here, but the coverage gap is real.
HIGH	No Git metadata, CI pipeline, release gates, deployment definition, secret-management plan, migration tooling, or operational runbook is present.
MEDIUM	The learner-state model treats every editor input burst as meaningful progress. This prevents the time-without-progress rule from triggering during unproductive editing. Difficulty, topic history, hint dependency, and outcome correlation are not modeled.
MEDIUM	Levels 3 and 5 have fallback text but are never selected by policy. This is acceptable for Alpha, but the hierarchy is not yet a complete mentoring model.
MEDIUM	The API builds a request body before enforcing its size limit, has no request IDs or structured logs, and returns a JSON body for HTTP 204.
MEDIUM	pnpm typecheck is not clean-build reproducible: workspace package exports point to dist, but the no-emit typecheck process does not produce dependency declarations. In this environment pnpm also aborts before checking because it wants to purge node_modules non-interactively.
MEDIUM	Extension production bundles include source maps. Avoid shipping source maps publicly unless deliberately handled.
MEDIUM	whole_code.md duplicates implementation and will drift unless generated as part of documentation tooling.
LOW	The global panel variable is assigned but not used; the extension has no icons, settings page, user-visible adapter status, or accessibility test coverage.


Chrome documents that storage.local is exposed to content scripts by default and has a quota, so the service worker should restrict access and use a bounded local event store rather than unbounded session blobs. Chrome Storage API
4. What to Preserve
Module	Decision	Reason
packages/contracts boundary	KEEP + IMPROVE	Shared versioned contracts are the right seam; add runtime schemas and event envelopes.
packages/core policy separation	KEEP + REFACTOR	Policy is framework-independent and correctly owns intervention decisions.
Minimum-intervention principle	KEEP	It is the product differentiator.
Local fallback hints	KEEP + IMPROVE	Maintains useful behaviour during provider/network failures.
Limited LeetCode host permissions	KEEP	Good privacy minimisation.
Shadow-DOM mentor UI	KEEP	Proper isolation from host-page styles.
chrome.storage.local as temporary Alpha persistence	KEEP + REFACTOR	Useful for settings/session metadata, but not long-lived mutable event history.
Native HTTP API	REPLACE before public use	It is too incomplete to safely carry authentication, validation, rate limits, observability, and AI access.


5. Recommended Target Architecture
```mermaid
flowchart LR
  A["LeetCode Adapter"] --> B["Extension Event Broker"]
  B --> C["Bounded Local Event Outbox"]
  B --> D["Shared Policy Core"]
  D --> E["Mentor UI"]
  C --> F["Authenticated API"]

  F --> G["Event / Session Service"]
  F --> H["Mentoring Service"]
  F --> I["Privacy & Account Service"]

  G --> J[("PostgreSQL")]
  H --> K["AI Gateway"]
  K --> L["Provider Adapter"]
  L --> M["AI Provider"]

  F --> N["Rate limit / short-lived state"]
  N --> O[("Redis")]
  F --> P["Logs, metrics, tracing, errors"]
```



Use a modular monolith first. Keep the extension as a client and the shared policy as a pure package. Represent sessions separately from append-only events; use a unique event ID at ingestion for database-enforced idempotency.
6. Migration Plan and Phase Order
Build baseline
Fix the two strict TypeScript failures.
Make pnpm typecheck, test, and build reproducible from a clean checkout.
Add Git, CI, formatting/lint policy, and required quality gates.

Contract and core hardening
Introduce runtime validation and a versioned EventEnvelope.
Add sessionId, producer/adapter version, policy version, idempotency semantics, decision ID, and hint-render acknowledgement.
Replace the deny-list privacy guard with allow-listed schemas.
Expand unit tests for invalid timestamps, duplicates, malformed events, privacy leaks, cooldowns, and output validation.

Extension reliability and adapter boundary
Create CodingPlatformAdapter and isolate LeetCodeAdapter.
Add SPA-navigation handling, capability checks, selector fixtures, safe result normalization, bounded IndexedDB outbox, retry/backoff, and storage access restriction.
Add pause and transparent local-data controls before any cloud upload.

Secure backend foundation
Add validated API modules, chosen authentication, authorization, strict CORS, rate limiting, request IDs, health/readiness, structured redacted logging, PostgreSQL migrations, and Redis only for bounded cache/rate-limit needs.

Cloud sync and learner profile
Sync immutable events idempotently; derive sessions and profile projections server-side.
Implement deletion, export, retention, and account-disconnect workflows.

AI gateway
Keep intervention level server-policy controlled.
Add provider adapters, server-only secrets, structured output schemas, output validation, timeout/circuit-breaker behaviour, cost limits, and local fallback.

Private beta
Add integration and E2E tests for supported LeetCode flows, adapter breakage, sync failures, malformed model output, provider outage, and privacy controls.
Add observability dashboards and operational runbooks.

7. First Implementation Task
After your approval, the first change should be a narrowly scoped Build and Contract Baseline phase:
repair strict TypeScript errors;
add TypeScript project references or path strategy so clean typechecking works;
make root scripts deterministic;
add foundational tests for event validation, privacy enforcement, and policy outputs;
make no account, database, AI-provider, or cloud-sync changes yet.
That leaves the repository buildable before evolving the event model and backend.