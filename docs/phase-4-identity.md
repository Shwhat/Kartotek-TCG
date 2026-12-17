# Phase 4 / 4I-02 — unified identity and authentication

Base: 9429faa37cfb1564b48d877f51080adfdbed24e3 (merged PR #41). Assigned P4-C1, K06, A02/T01–T04. Agents PR #43 records owner acceptance of Phase 3 baseline gaps, without waiving security or third-party rights. No legacy user/data migration, no production activation.

## Implementation and operator requirements

- One server-derived principal for session or Android device, stable UUID public identity distinct from existing numeric Vault account IDs. GET /api/v1/me is a non-cacheable shared-contract display response; old /api/me remains unchanged. Request bodies and arbitrary identity headers are not authority. Existing Vault routes retain their resource checks. New server-side owner/viewer/editor/standard-resource policy is reusable by future Forge repositories; it is NOT a replacement for the existing Vault permission model or a live Forge endpoint.
- For an empty hosted instance, set KARTOTEK_BOOTSTRAP_TOKEN privately to a random 32–128 character URL-safe code before first setup (uppercase random hex is convenient for the existing invite input). The login UI's invite field carries this code. No secret is committed; absent configuration fails closed. Remove the setup code from configuration after initial setup. Tests can explicitly enable unprotected bootstrap only under NODE_ENV=test. Initial admin, invite consumption, account, default collection and session are transactional; no silent promotion when administrators are absent.
- Subsequent registration defaults to invite-only; administrators may explicitly select open or closed. Preserve explicit original environment settings; invalid values fail startup. Invite codes are not logged in activity detail. Existing original auth/insights/physical-library/scan test assertions remain intact; their synthetic setup explicitly enables open registration or trusted proxy behavior where the original fixture relied on it.
- Auto Secure cookie honors direct TLS or a configured exact immediate proxy address in KARTOTEK_TRUSTED_PROXIES (comma-separated IPs). Proxy must overwrite forwarded protocol and preserve the public Host. No implicit broad proxy trust. Keep HTTPS for hosted traffic; the original explicit secure-cookie modes remain. Origin checks and existing guard header protect API requests; Android origin is allowlisted and does not use cross-origin cookies.
- Device tokens expire after 30 days; expiration and revocation are checked when authenticating and when publishing/keeping event streams alive. Android live events use fetch with Authorization and no URL credential or redirect. Legacy query-token streams are rejected. Existing browser EventSource still uses session cookies. Android devices may need to sign in again after expiration; actual Capacitor/WebView testing is still required.
- Shared contracts are compiled from source first, with the existing candidate TypeScript compiler, before Vault server typecheck/build. Relative emitted-module import works in the repository layout. CI reproduces that layout in a temporary runner without changing existing manifests or lockfiles. Coordinated product packaging and workspace registration remain later assignments.

## Verification targets

| Boundary | Evidence |
| --- | --- |
| Bootstrap/race/invite | New Fastify injection tests: missing/wrong setup, competing requests, one admin, one-use invite, transactional rollback |
| Identity/permissions | Shared schema, same public ID across session/device, private collection denial even to admin, explicit grant/role negative tests |
| Credentials | Malformed/duplicate cookie, forged headers, bad bearer, cross-origin denial, untrusted forwarded TLS, URL-token rejection, device expiry/revoke and logout |
| Original behavior | Existing auth suite and affected original backend suites retained with explicit synthetic fixture configuration; original browser, compilation and Vite checks retained |
| Live events | Header-only fetch, bounded SSE split frames, redirect refusal, failed/oversized stream tests; server revalidates credentials on publish and heartbeat |
| Remaining | Actual Android device/browser cross-origin stream and hosted proxy testing, full live server security review, resource repository integration, complete original suite, broader authorization audit, backups and distribution remain outstanding. Shared principal is not proof of all resource-level authorization. |

CI results pending until the exact feature branch completes. No application deployment or release.

## Verification correction

Initial CI: 71 original unit tests passed; expanded backend 63/84 passed, with 20 failures from the release-090 shared signup fixture, one from an empty DELETE carrying JSON content type; strict compile failed on missing audit detail argument. The original fixture now explicitly enables synthetic open registration, checks signup success, and retains every original assertion. Corrected bodyless DELETE headers and audit argument. New tests exercise temporary password enforcement and actual loopback bearer-stream revocation. Stream cleanup binds to the response close event. All source baseline changes are recorded separately with original and target blob identities; strict syntax/hash checks retained. New CI pending.

Second CI revision 258988788087ca0ba9690f9069d03229f2e83f10: Foundation and partial source verification passed; unit 71/71; expanded backend 84/86, with all nine focused server identity groups and both stream parser groups passing; typecheck, Chromium and Vite passed. Two separate release-090 fixtures still required explicit test-only bootstrap. Both are corrected, with signup assertions added. Static audit of WebRoot found it loads /api/me and GET /api/prefs together before showing the mandatory password dialog; restricted accounts now receive empty preferences on that GET only (no preference writes or private application data). Added regression. Fresh CI required.
