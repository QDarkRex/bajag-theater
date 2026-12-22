# Work log

Dated journal of changes and decisions, **newest first**. Append a short entry after any
meaningful change so the next device/agent has continuity. Suggested format:

```
## YYYY-MM-DD — <short title>
- Who: <human / which AI agent>
- Did: <what changed and why>
- Result: <verified? tests/tsc status? deployed?>
- Next: <follow-ups, if any>
```

---

## 2026-12-22 — Production moved to r720 and updated to `59ec248`
- Who: Claude (Claude Code) with QDarkRex
- Did: Production moved from x99 to r720 (see `docs/DEPLOYMENT.md` for addresses). The r720 tree was
  still `2439b36` plus the 2026-12-19 media-live patch; that patch is already in `main`, so the tree
  was fast-forwarded to `59ec248`, the image rebuilt, and `theater-container` recreated with the
  same volumes, port, and env. Cookies, `.env`, runtime config, and the HDD symlinks were kept.
  The friend had recreated the container in Portainer with a different login, so the env came from
  the running container, not from `.env`.
- Result: `/health-check` returns 200 on the LAN, Tailscale, and public addresses. PBTM Portal reads
  health and `/livestream/status` (`offline`, nothing is live). The recorder was tested in a
  throwaway container with a public test stream: Streamlink read through the local proxy with login
  and the file grew to 502 MB. Not yet tested: a real IDN live, Gold cookies, and saving cookies
  during a recording. The earlier `No playback URL found` messages for `grem-261222131805` were
  because that live had ended at 14:28 WIB.
- Next: Before the next Gold show, save a complete cookie export and the new live URL, then check
  that the recording grows.

## 2026-12-19 — Keep recording across cookie refresh
- Who: Cursor Grok with QDarkRex
- Did: Mid-show, CloudFront cookies expired and Streamlink got 403 until a new export
  was saved. Saving cookies restarted the recorder and split the file. Streamlink cannot
  reload `--http-cookie` values in a running process, so the recorder now reads the live
  through the local HLS proxy. That proxy already re-reads the cookie file on every
  request. Save Cookies no longer stops the current recording.
- Result: `npx tsc --noEmit` passed and all 42 tests passed. Not deployed to x99 while
  the concert is still live.
- Next: After the show, deploy this change to x99. Until then, a cookie save on the
  current server still restarts recording.

## 2026-12-19 — Switch Gold media-live shows off the IVS path
- Who: Cursor Grok with QDarkRex
- Did: The live Gold concert `AYO SENYUMLAH | 15th Anniversary Concert` resolved, but
  Streamlink kept getting IVS `404 Can not find channel` and the recording file did not
  grow. The installed cookies were still valid; the failure was not an expired IDN login.
  The IDN page now reports `live_type=idnliveplus`, `provider_slug=media-live`, and a
  playback URL on `media.idn.app`. That playlist returns 403 without CloudFront cookies
  and 200 with `CloudFront-Policy`, `CloudFront-Signature`, and `CloudFront-Key-Pair-Id`.
  Variants were 1440/1080/720/360; the 2K child playlist is `index_2k.m3u8`. The old
  resolver ignored that URL for every Gold room and always asked the IVS APT endpoint.
  This concert therefore uses IDN's own `media.idn.app` path, not Amazon IVS.
- Result: Resolver now prefers a trusted `media.idn.app` playback URL and keeps the IVS
  APT path for older Gold rooms. Added a unit test for the media-live branch, plus a
  1440p/2K quality option and a manifest test for that height. `npx tsc --noEmit` passed
  and all 40 tests passed. The live patch was deployed to x99 during the show on top of
  the server tree at `2439b36`.
  GitHub `main` was already ahead at `ecb75df`, so x99 still does not have the later
  `/livestream/status`, hub, and UI commits. After the patch, the resolved recorder host
  was `media.idn.app`, Streamlink recorded with `best`, and
  `video/2026-12-19 11-27-08.ts` kept growing. `ffprobe` reported 2560x1440 H.264 at
  about 30 fps. `/livestream/output.m3u8`, `/livestream/1440p.m3u8`, and
  `/livestream/1080p.m3u8` returned 200. The previous container was left stopped as
  `theater-old-mediafix`.
- Next: Re-export cookies if CloudFront cookies expire mid-show. After the show, bring
  x99 from `2439b36` plus this live patch up to GitHub `main` and redeploy. Keep watching
  whether later Gold theater shows stay on `media-live` or return to IVS.

## 2026-12-13 — Track suspected IDN Gold 2K playback issue
- Who: QDarkRex (live observation), Sol (incident notes)
- Did: On Dec 10, x99 received `404: channel not found` from the IVS master playlist,
  before Streamlink could select a quality. A direct request from the container reproduced
  the error while the same live link played in the Gold browser session. The failed show
  offered a 2K option; on Dec 13 the operator confirmed that pulling worked on a show
  without 2K. The 2K option is a clue, not a confirmed cause.
- Result: Treat playback as operational for now. No code change, encoder setup, restart,
  or deployment.
- Next, if 2K returns or playback fails again:
  1. If the master playlist returns 404, compare its hostname and path on x99 with the
     successful browser request for the same live at the same time. Do not capture or
     share query strings, cookies, tokens, or request headers.
  2. If the master playlist loads but the 2K variant fails, test 1080p if available.
     Consider a recorder quality cap only if the lower variant works reliably.
  3. If 2K records successfully but fails in the web player, check the codec and browser
     support before considering a 1080p transcode. An encoder cannot fix a master 404.

## 2026-08-27 — Add read-only livestream status endpoint
- Who: Luna implementation from Sol contract
- Did: Added `GET /livestream/status`, derived from the configured runtime and recorder state,
  without requesting an IVS token or exposing URLs, cookies, or credentials. Added unit coverage
  and documented the distinction between recorder activity and source-only live detection.
- Result: Sol review replaced the persisted `isDownloading` flag with the actual in-memory
  recorder process state to avoid false live reports after a crash. TypeScript and production
  build passed, all 38 tests passed, and Biome passed for every changed source/test file. The
  pnpm wrapper remains incompatible with the installed runtime, so repository-local binaries
  were used.
- Next: Deploy Bajag Theater and PBTM Portal together, then verify offline and active-recording
  states through the portal using the private Theater route.

## 2026-08-20 — Add BTM application hub
- Who: Sol implementation with QDarkRex
- Did: Added a responsive static launcher for Bajag Theater, VAR/Jellyfin, VAR Music,
  Photobook, and BTM Cloud, plus a shortcut from the Bajag Theater navigation. The portal
  opens each service in a separate tab because cross-domain sessions cannot be shared and
  the Bajag Theater response cannot be embedded cross-origin. It also explains that shared
  credentials still require a separate session per domain and that the launcher never stores
  or sends a password.
- Result: All five verified public services are linked explicitly. The replacement
  `stream.bajag-theater.my.id` domain is shown as planned and unavailable because DNS/routing
  is not active. The portal includes the operator's fiber 30 Mbps recommendation for content
  passing through Cloudflare, without enforcing a connection restriction.
- Next: Deploy the updated image when approved, then verify each launcher link from the
  production domain. DNS and routing for the planned stream subdomain remain separate work.

## 2026-08-20 — Refresh web UI
- Who: Luna implementation, Sol review, with QDarkRex
- Did: Reworked the live player, stream settings, weekly schedule, calendar, replay link, and
  server-rendered login into a consistent dark, minimalist, responsive interface. Preserved
  existing IDs, endpoints, parser-compatible calendar markup, and all stream/auth behavior.
- Result: `tsc --noEmit` passed; all 34 tests passed; the production build passed; and
  `git diff --check` passed. The main page and login were also smoke-tested in a local
  browser at desktop and 390 px mobile widths; a mobile grid overflow found during review
  was corrected. The `pnpm` wrapper could not run because the current lockfile is
  incompatible with the installed pnpm and dependency cleanup had no TTY, so local project
  binaries were used for validation.
- Next: Deploy the updated image and confirm the production player with a real live stream.

## 2026-07-18 — Add server-side login for web and VLC
- Who: Codex with QDarkRex
- Did: Added a static login page backed by real server-side authentication. Browser access
  uses a signed, expiring `HttpOnly` session cookie; VLC and other HLS clients can use HTTP
  Basic authentication. The middleware protects UI, API, manifests, proxy segments, and
  recordings while leaving `/health-check` public. Added login rate limiting, constant-time
  credential checks, safe redirect handling, fail-closed validation for partial config, and
  restricted Express proxy trust to the single directly connected reverse proxy.
- Result: Credentials are environment-only and are not committed to Git. Unit coverage was
  added for redirects, login success/failure, protected HLS, VLC Basic auth, and invalid
  configuration. Not deployed to `x99` during the active show.
- Next: After the show, set private auth values on the target host, deploy, then verify one
  browser login and one VLC prompt through the public HTTPS domain.

## 2026-07-18 — Add web and VLC quality selection
- Who: Codex with QDarkRex
- Did: Added Auto plus fixed 1080p60, 720p60, 480p30, 360p30, and 160p30 choices to the
  web UI. The same selector updates the copyable VLC URL. Added dedicated quality endpoints
  that issue a fresh IVS session and reduce its master playlist to exactly one resolution;
  recorder behavior remains `best` and independent.
- Result: TypeScript and production build clean; 28/28 tests pass. The selector was also
  exercised against the active IVS master from `x99`: all five requested heights produced
  exactly one matching variant. Intentionally not deployed during the active show.
- Next: Deploy after the show, then verify one fixed-quality URL in VLC and the browser UI.

## 2026-07-18 — Fix public HTTPS HLS playback
- Who: Codex with QDarkRex
- Did: Reproduced the public browser failure during the live `Pajama Drive` show on `x99`.
  The public master manifest returned HTTP 200 but rewrote every child resource to the
  private `http://192.168.60.10:6969` proxy. Changed manifest rewriting to same-origin
  relative proxy URLs and corrected the UI's VLC link to use public/LAN origin plus
  `/livestream/output.m3u8`.
- Result: TypeScript and production build clean; 26/26 tests pass. Deployed commit `40be6d2`
  to `x99` during the live show. Recording automatically resumed in a new growing `.ts`
  part. Public master playlist, child playlist, and a real media segment all returned HTTP
  200 with zero absolute/private HTTP references; the deployed page shows the corrected VLC
  URL.
- Next: Keep the pre-fix container stopped as a temporary rollback until the show is over.

## 2026-07-12 — Implement IDN Gold Amazon IVS playback authorization
- Who: Codex with QDarkRex
- Did: Re-deployed the service on replacement VPS/Tailscale node `100.84.221.74`; reproduced
  Gold failures end-to-end; traced IDN's current frontend bundle; found the authenticated APT
  endpoint and AES-256-CBC `galaktus` decryption flow; implemented Gold playback authorization;
  hardened Netscape cookie parsing against empty-name rows from the exporter.
- Result: TypeScript clean, Biome clean, 25/25 tests pass. Free-stream resolution remains
  unchanged. Production APT probe with the post-debug cookie snapshot returned 401, so a real
  recording with a newly exported paid session is not yet verified. Browser player status was
  not re-evaluated; direct copied IVS playlist URLs returned 403 by design (session protection).
- Next: Deploy this commit, export cookies fresh during the next purchased Gold live, and
  confirm `Starting stream download` plus file growth twice. If APT still returns 401, capture
  only the APT request-header names and status from DevTools and compare session selection.

## 2026-07-11 — Set up shared multi-agent workspace
- Who: Claude (Claude Code) with QDarkRex
- Did: Added `AGENTS.md`, `CLAUDE.md`, and `docs/` (`DEPLOYMENT.md`, `KNOWN_ISSUES.md`, this
  `WORKLOG.md`) so multiple devices and multiple AI agents can collaborate through Git
  without losing context or repeating mistakes.
- Result: Docs only; no code change. Committed to `main`.
- Next: Each agent should follow the protocol in `AGENTS.md` (read → work → log → push).

## 2026-07-11 — Gold preview URLs + cookie-authed HLS proxy
- Who: Claude (Claude Code)
- Did: Unwrap `/{user}/live/preview/{slug}` paywall URLs to the real live page; attach the
  account cookie when proxying HLS but only to IDN hosts / the current stream host (avoid
  leaking a paid session to an arbitrary proxied URL).
- Result: `tsc` clean, 22/22 tests pass. Commit `77795b0`. Deployed to the VPS and
  redeployed via `--volumes-from`.
- Next: Verify a real Gold show end-to-end once cookies are sorted (see KNOWN_ISSUES → IDN
  cookies). Web player still not playing.

## 2026-07-11 — Security & docs hardening
- Who: Claude (Claude Code)
- Did: Fixed path traversal in `/replay/*`, SSRF in `/livestream/proxy/*`, missing-file 500→
  404, a pino logging misuse, two pre-existing type errors; rewrote the README to document
  the actual IDN re-streaming service.
- Result: `tsc` clean (was 5 baseline errors), 21/21 tests pass (added 2 security tests).
  Commit `f5bc431`. Deployed to VPS on port 6969 (Tailscale-bound), GPU-free `docker run`.
- Next: Deploy verified; stream plays in VLC via `/livestream/raw`.

## Deployment snapshot (as of 2026-07-11)
- Host: Tailscale node `100.103.179.11` ("caddy"), container `theater-container`, image
  `theater:latest`, port 6969 bound to the Tailscale interface.
- Playback: VLC works (`/livestream/output.m3u8` preferred for Gold, `/livestream/raw` for
  free/signed). Web player: not working (deprioritized).
