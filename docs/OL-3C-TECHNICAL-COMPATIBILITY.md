# OL-3C: Writing Test Technical compatibility candidate

Repository preparation on base `1dd282e2d449ea807b75d6c3155af54c4bd08dc9` only. **Do not deploy or merge as a rollout instruction.** This is part of the coordinated KG shared-access correction, not a new release phase. No hosted database inspection or mutation, account enrollment, provider request, production deployment, General_apps change, or activation was performed.

## Candidate behavior

The actual `js/japanese_source.js` browsing workflows now carry one verified Technical identity lease through the complete multi-request operation. Exact counts still use `Prefer: count=exact`. Requests use a verified user JWT, explicit resource/method declarations, the existing Technical origin and project-specific session storage. They cannot fall back to a public key or the Learning Hub project's session. A signed-in identity is not itself a trust decision: server policy still must enforce the independently reviewed trust boundary.

`js/ghost_test.js` uses the same lease for review reads/writes, writing-rating reads/writes and the optional `japanese_daily_test_log` insert. The optional log setting is checked before any write; arbitrary log destinations are held for review. The existing configured Japanese record owner remains unchanged. If that identifier differs from the verified Technical UID, the candidate refuses access until the owner mapping is privately reviewed. It does not migrate old rows, infer account relationships, or copy a General_apps identity into Technical.

A dedicated `technical-signin.html` callback loads only the Technical client. It uses the already-pinned SDK version and the same Technical storage key as the adapter. The Learning Hub client never handles this callback URL. The owner must separately review/authorize the exact callback, any required Auth configuration and eventual deployment. No callback configuration has been changed here. Browser storage remains origin-specific: signing in on another application origin does not transfer its session.

The canonical `js/technical-verified-rest.mjs` is vendored byte-for-byte from the consolidated KG `tools/ol3c-client/verified-rest.mjs` candidate. `js/technical-access.mjs` declares Writing Test's resources and local compatibility checks. There is no new SDK dependency or package installation.

## Preserved work and uncertain saves

Session and account changes invalidate in-flight requests and clear the rendered Japanese source cache. Server verification failures and denied data requests trigger the same boundary even if the SDK emits no Auth event. An online writing sheet is hidden while its original Technical account is unverified; its ink, marks, attempt UUIDs and session ID remain in memory and its existing durable draft. Tagged private Japanese history is only shown to its original verified account. New online Japanese drafts use a key bound to both original Hub owner and Technical UID. Downloaded Japanese handwriting uses a separate draft key bound to its original Hub owner, so offline access does not require a live Technical session and another Hub account cannot restore that learner's ink. Before the old shared draft slot is reused for Hub work, legacy Japanese evidence receives an immutable retained copy with no inferred owner. A Hub reset cannot delete a legacy Japanese record from that slot. Legacy Japanese draft/history records without a verified owner mapping remain retained for private review; the candidate does not assign them to whichever account signs in next.

Every mutation first persists its intent and original identity/session details without storing tokens. A response lost after dispatch, or a failure after an earlier step was acknowledged, leaves the original sheet pending for reconciliation/export. Pressing Save again does not resend that operation. No failed daily-log request is silently treated as a confirmed full save. A confirmed response is still not a cross-table transaction; existing aggregate-review tables have no durable atomic idempotency receipt, and recent `history.sid` entries cannot establish safety after arbitrary concurrent writes or history truncation. This limitation remains a hosted rollout gate.

New Japanese operations do not erase an unsaved sheet to open another set. Tagged retained sheets can be exported privately with **Export retained writing** after confirming the original Hub account. Existing downloaded Japanese sheets, offline packs, multilingual packs, Hub and Quick results and pending queues remain stored. Japanese offline queue replay stays disabled in the unchanged `js/offline_sync.js`; this change does not turn historical Japanese pending results into live writes. The new shell/assets use a separate cache version and never delete old caches or IndexedDB stores.

## Exact consumed resources

| Resource | Candidate operations |
| --- | --- |
| `japanese_unified_words` | GET / exact count |
| `japanese_unified_word_books` | GET |
| `japanese_self_study_topics`, `japanese_self_study_words` | GET |
| `japanese_unified_user_progress` | GET |
| `japanese_v_words_per_day`, `japanese_v_vocabulary_full` | GET; view/underlying dependencies still require exact private review |
| `japanese_vocabulary` | GET fallback for lesson grouping |
| `japanese_user_reviews`, `japanese_user_markings` | GET, POST / existing upsert semantics |
| `japanese_daily_test_log` | Optional POST; never a fallback for failed reviews |

This list comes from checked-in callers. It is not a production catalog inventory and does not classify these objects as public. View/routine/sequence/policy/Storage dependencies and actual server grants remain part of the consolidated private scope review.

`ghost-test-20-standalone.html` is a separate historical self-contained artifact, listed in the README and not imported by `index.html`. Its bytes are unchanged. If any active user still uses that artifact or downloaded copies, include it in the exact legacy-client inventory before server enforcement; this PR does not certify or retire it.

## Validation and publication boundary

Run `node --test tests/*.test.cjs tests/*.test.mjs`. There are 129 passing isolated checks: 93 existing regression checks, 17 canonical transport checks and 19 actual-source/compatibility checks. The latter exercise the real Ghost save, all three write destinations, private-session transitions, exact counts, delayed multi-stage reads, original IDs/ink, failed/partial save retention and refusal to replay. They also cover verification/403 failures without an Auth event, owner changes during verification/download, and owner-scoped offline Japanese draft recovery. No test contacts Technical, General_apps, Google or a paid provider. Existing regression fixtures were adapted only for the new verified-read signature and new cache name.

The new workflow is pull-request-only with read-only contents permission and no deployment step; it checks the exact PR head. Branch-specific `vercel.json` disables Git deployment of `ol3c-technical-writing-compatibility`. The coordinating commit uses the Cloudflare Pages skip marker. These settings do not replace checking any separately configured hosting integration before publishing a PR. Manual merge remains held for the coordinated review.

Still required before rollout: privately approved identities/owner mapping and public-reference classification; complete dependency correction and rollback review; real hosted trust/session/logout/raw-API tests; approved sign-in callback; existing-owner compatibility; actual iPad/Android/offline-update acceptance; reconciliation of any uncertain preexisting Japanese saves. Local tests provide none of those approvals. Friend access remains inactive.
