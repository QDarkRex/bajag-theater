# Known issues, gotchas & dead ends

Living list so no device/agent re-hits a solved problem. Update the status when things
change. Newest/most important first.

---

## Open

### Gold shows can be media-live or IVS
- **2026-12-19 finding:** Some current Gold / `idnliveplus` shows no longer play through
  Amazon IVS. The live page reports `provider_slug=media-live` and a playback URL on
  `media.idn.app`. Forcing the old APT/IVS resolver against those shows returns
  `404 Can not find channel`, even when the Gold browser session can still play.
- **Cookies:** `media.idn.app` needs the CloudFront cookies from the same export:
  `CloudFront-Policy`, `CloudFront-Signature`, and `CloudFront-Key-Pair-Id`. IDN login
  cookies alone are not enough. CloudFront cookies can expire sooner than `id_token`.
  On 2026-12-19 the concert cookies lasted about one hour (`20:10:54 WIB` after a
  `19:11` export). Saving a fresh export used to restart Streamlink and split the
  recording. After the seamless-cookie change, Save Cookies keeps the current
  recording open and the local proxy uses the new file on the next playlist reload.
- **2K:** When the live offers 2K, the master playlist includes a 1440-height variant
  (`index_2k.m3u8`). The recorder uses Streamlink `best`, so it takes that top variant.
- **Implemented:** If the page already publishes a trusted `media.idn.app` URL, use it.
  Keep the IVS APT path for Gold rooms that still publish an IVS channel URL.
- **Do not assume 2K caused the December 404s.** On 2026-12-19 the 404 happened because
  the resolver asked IVS for a channel that had already moved to `media.idn.app`.
- **Deploy gap closed 2026-12-22:** production (now r720) runs GitHub `main` at `59ec248`, so it has
  `/livestream/status` and the seamless cookie save. The new recording path has not been used on a
  real Gold live yet; it was tested on r720 with a public test stream only.

### A saved IDN Live URL stops the username lookup
- **Symptom:** After a show ends, the log repeats `No playback URL found for https://...` and the
  next show is not recorded.
- **Cause:** When **IDN Live URL** is set, only that URL is checked. A finished live never comes
  back, and the **IDN Username** is ignored until the URL field is empty.
- **Workaround:** Before each show, save the new live URL, or clear the URL field so the username
  is used.

### Recordings are not backed up
- The daily r720 backup skips `video/` and `replay/`. Copy anything worth keeping off
  `/mnt/Data/bajag-theater` by hand.
- The 2026-12-19 concert recording (`2026-12-19 11-27-08.ts` and possible later parts) is not on
  r720. The x99 export of 2026-12-22 did not contain it either: the x99 `video/` folder was already
  empty and had last changed on 2026-12-19 22:50 WIB.

### Gold runtime verification needed after APT resolver fix
- **2026-07-12 finding:** IDN Gold uses an Amazon IVS private channel. The `playback_url`
  embedded in `__NEXT_DATA__` is the bare IVS channel URL and returns 403 without a playback
  JWT. Browser `/v1/playlist/...` URLs are session-bound and also return 403 when copied to
  Streamlink/FFmpeg; copying them is a dead end.
- **Implemented:** Gold streams now call IDN's authenticated
  `POST /api/v1/apt?streamer_uuid=...&slug=...` endpoint and decrypt its `galaktus` response
  using the same AES-256-CBC flow as IDN's public frontend bundle. Unit tests cover the APT
  request, decryption, and trusted IVS URL validation.
- **Still needed:** verify with a newly exported, still-valid paid session during the next
  live Gold show. The cookies available after the 2026-07-12 debugging session returned 401
  from APT even though their JWT `exp` had not passed, consistent with Cognito session
  invalidation/rotation.
- **Status endpoint:** `/livestream/status` now reports `live` while the recorder process is
  active and `offline` when it is not. It does not independently probe IDN/IVS, so a live
  source before recording starts can still appear offline.

### IDN cookies rotate constantly (auth is the hard part)
- **Symptom:** Gold streams need the account cookie, but exported cookies go stale fast; a
  friend observed the token rotating roughly every ~2 seconds while a browser session is
  active.
- **Cause:** IDN auth is **AWS Cognito OAuth**. Access tokens are short-lived (~1h) and the
  web app silently refreshes/rotates them, tied to the active browser session. A static
  cookie export is a frozen snapshot and falls behind.
- **Nuance:** From the VLC test, the IDN **playback URL appears to be a signed URL** (VLC
  played `/livestream/raw` with no cookies). So cookies are needed mainly at **resolve time**
  (to unlock the Gold playback URL for a purchased account), not for every segment.
- **Manual workaround (ok for a single show):** export cookies **fresh right before the
  show**, Save in the UI, then **close/logout that browser** and don't use the account
  elsewhere at the same time (one session = one owner, or they invalidate each other).
- **Export gotcha found 2026-07-12:** the cookies.txt exporter split the JSON-valued
  `toggleState` cookie across malformed Netscape rows with an empty cookie name. This made
  Streamlink fail on `--http-cookie =...`. The parser now rejects invalid/empty cookie names;
  the important `id_token`, `access_token`, and `session-id` rows remain intact.
- **Robust fix (not yet built):** auto-refresh. Reuse `idn_auth.py` from the sibling project
  `idn-live-logger` (keeps a persistent logged-in browser, grabs a fresh token/cookies
  headless) on a schedule to overwrite `~/bajag-theater/cookies/cookies` every few minutes.
  The app re-reads the cookie file each 15s cycle, so it always has a live cookie. Requires a
  dedicated single-owner IDN account.

---

## Resolved

### Public player and settings had no access control
- **Risk:** Anyone who knew the public URL could open the live stream, recordings, settings,
  and cookie update endpoint.
- **Fix:** Optional server-side authentication now protects the UI, APIs, HLS manifests,
  proxy segments, and recordings. Browsers receive an `HttpOnly` signed session; VLC uses
  HTTP Basic authentication with the same credentials. `/health-check` remains public.
- **Deployment requirement:** Set all three `AUTH_USERNAME`, `AUTH_PASSWORD`, and a unique
  `AUTH_SESSION_SECRET` of at least 32 characters in the server's private `.env`. A partial
  configuration deliberately stops startup.

### Public HTTPS VLC/web player did not load
- **2026-07-18 cause:** HLS manifests embedded the configured absolute `PROXY_URL`. On `x99`
  that was `http://192.168.60.10:6969`, so remote HTTPS clients received private,
  mixed-content child playlist and segment URLs even though `/output.m3u8` itself returned
  HTTP 200.
- **Fix:** Manifest resources now use relative `/livestream/proxy/...` URLs, preserving the
  caller's LAN or public HTTPS origin. The UI's VLC field now uses
  `window.location.origin/livestream/output.m3u8` instead of a malformed `/raw` URL.
- **Quality selection:** The staged follow-up adds Auto plus fixed 1440p/1080p/720p/480p/360p/160p
  endpoints. 1440p is the 2K variant when the live offers it. Web and VLC use the same
  selector; the recorder remains fixed to `best`.

### `docker compose up` fails: `could not select device driver "nvidia"`
- **Cause:** `docker-compose.yml` reserves an NVIDIA GPU; the original VPS had none. The app does not need one.
- **Fix:** Deploy with a GPU-free `docker run` (see `docs/DEPLOYMENT.md`). The compose file
  is left as-is because other environments may have a GPU.

### Port 6969 "already allocated" on deploy
- **Cause:** an older container (`bajag-theater-test`) was still publishing 6969.
- **Fix:** stop/replace the old container and mount the same folders in the new one. Two containers with `--restart always` on the same port will fight after a daemon
  restart — keep only one.

### Path traversal in `/replay/*` (LFI)
- Fixed: paths are confined to the `replay/` dir. Missing files now return 404 (was a
  crash-500). Commit `f5bc431`.

### SSRF / open proxy in `/livestream/proxy/*`
- Fixed: proxy refuses loopback/private/link-local targets; cookies are attached **only** to
  IDN hosts or the current stream host (so a paid session can't be leaked to an arbitrary
  proxied URL). Commits `f5bc431`, `77795b0`.

### Gold `/live/preview/{slug}` URLs didn't resolve
- Fixed: preview URLs are unwrapped to the canonical `/{user}/live/{slug}` page. Using the
  **IDN Username** instead of a URL is still the most reliable path. Commit `77795b0`.

---

## Dead ends (tried, doesn't work — don't retry)

- **Deploying via `docker compose up` on the server** — fails on the GPU reservation. Use
  `docker run`.
- **Relying on a one-time static cookie export for long/continuous recording** — dies mid-way
  due to IDN token rotation. Needs the auto-refresh approach instead.
- **Copying Amazon IVS `/v1/playlist/` or `/v1/segment/` URLs from DevTools** — these are
  session-bound URLs created after IVS accepts the playback JWT. They return 403 in another
  client, even on the same Windows device with the same User-Agent. Acquire a fresh JWT from
  IDN's APT endpoint and use the original channel playback URL instead.
- **Forcing the IVS APT resolver on a `media-live` Gold show** — the live page already
  publishes `media.idn.app`. Asking IVS for that show returns `404 Can not find channel`.
  Use the page playback URL and the CloudFront cookies instead.
