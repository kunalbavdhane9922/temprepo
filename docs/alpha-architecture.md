# Alpha architecture

## Product boundary

The Alpha is a local, offline-first Chrome extension for supported LeetCode problem attempts. It observes bounded behavioural signals, applies the shared minimum-intervention policy locally, and renders deterministic fallback hints. It does not implement accounts, authentication, cloud synchronization, a database service, analytics, deployment, dashboards, or a model provider.

```text
LeetCode DOM (adapter-local only)
  -> normalized, source-free observations
  -> content-side event broker
  -> validated extension messages
  -> MV3 worker coordinator
  -> bounded IndexedDB timeline + future-sync outbox
  -> shared contracts/core policy
  -> Shadow-DOM mentor panel
```

The shared contracts and core packages remain platform-independent. They know nothing about LeetCode routes, selectors, Monaco, buttons, or `MutationObserver`.

## Platform adapter boundary

`LeetCodeAdapter` is the only module that contains LeetCode DOM and route assumptions. It:

- recognizes `leetcode.com/problems/<lowercase-slug>/` routes and uses the slug as stable problem identity;
- reads title and difficulty only as optional display metadata;
- attaches a debounced listener to a narrowly selected editor and detaches it when the editor remounts;
- normalizes run/submit actions through stable data attributes, then accessibility attributes, then a tightly scoped label fallback;
- observes the `#app` scope when available, inspects only added result candidates, converts result text immediately to an enum, and discards the raw text.

The final text fallback and result selectors are intentional fragility points: LeetCode does not publish a stable extension DOM contract. They are isolated in `src/platform/leetcode-adapter.ts` and covered by fixtures; a release still needs manual validation against the current website.

`RouteMonitor` instruments History API navigation and `popstate`. The lifecycle controller closes an active non-solved attempt as `abandoned`, stops all adapter observers, and starts a fresh attempt on a new problem route. Going back to a previous slug deliberately creates a new session. A content-script singleton disposes an earlier controller before reinitialization, preventing duplicate panels, listeners, and observers.

## Event broker and worker boundary

The adapter emits `NormalizedObservation` values, not policy calls or DOM objects. `ExtensionEventBroker` validates timestamp/problem inputs, uses the observation ID as the stable event ID, de-duplicates in-flight and completed deliveries, and associates each event with the active service-worker-issued session ID. It retains an event ID across a response retry, so a duplicate delivery is harmless under the Phase 2 core idempotency rules.

The MV3 worker is a coordinator only. `ExtensionMessageCoordinator` validates each message, loads the corresponding persistent timeline, binds extension producer metadata, runs the shared privacy and contract validation, applies the policy, and saves the result. Every asynchronous listener path returns an explicit success/failure response and has a terminal `catch`, preventing unhandled message rejections. A newly created coordinator can load an existing timeline, so worker restart does not lose the attempt.

## Local storage, offline behavior, and controls

`IndexedDbLocalTimelineStore` stores sessions, events, decisions, hints, and outbox entries in separate object stores. It reconstructs an in-memory timeline only to apply one event. Events are retained in a small outbox shape (`eventId`, session ID, timestamp, retry count, status) ready for a future synchronization phase; this phase performs no network synchronization.

Limits are explicit and configurable in `DEFAULT_LOCAL_STORAGE_LIMITS`: 1,000 total events, 250 events per session, 25 solved sessions, 25 closed sessions, and three future-sync retry attempts. Retention removes the oldest terminal sessions first, then the oldest events, together with their derived decisions, hints, and outbox records. A storage failure becomes an explicit response rather than silently dropping an event.

`chrome.storage.local` contains only the small `{ paused }` tracking setting. The panel provides keyboard-accessible buttons to pause/resume behavioural capture and clear all local mentor data. While paused, the extension records no new behavioural events or sessions. No source code, raw editor text, or arbitrary result text is stored or sent anywhere.

## Session, learner state, and hint authority

A `MentoringSession` is one attempt. It is separate from events and has the Phase 2 lifecycle: `active`, `solved`, or `closed`, with an explicit terminal timestamp/reason. Session IDs, decision IDs, and hint IDs remain distinct. The local fallback hint is available without a server.

Observed learner signals remain bounded facts: elapsed time, time since a successful run or accepted submission, revision bursts, run/submission outcomes, idle periods, solved state, and recent intervention. Typing is activity, not progress. The shared policy remains the sole authority for whether to intervene and the approved maximum level; no adapter, UI, or future model may escalate that level.

## Tests and remaining fragility

The extension test harness bundles TypeScript tests for Node and uses fixtures/mocks rather than the live website. Coverage includes route/problem extraction, changed UI labels, missing metadata/editor, result/action normalization, broker deduplication, repeated lifecycle initialization, SPA switches/back navigation, worker restart persistence, outbox retention/retries/failure, malformed/stale/paused messages, and raw-payload rejection.

Known limitations are intentionally local to the adapter: selectors and result interpretation can break when LeetCode changes its SPA DOM; there is no explicit “end attempt” panel action beyond navigation/pause; and the future outbox is retained locally but never sent. A later phase should add user-facing adapter health, live compatibility validation, and a reviewed synchronization protocol before any cloud work.
