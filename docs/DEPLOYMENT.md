# Deployment runbook

Production runs in Docker on **`r720`**, a friend's server (user `telecomadmin`), since
2026-12-22. The previous hosts (`x99`, `caddy-1`, and the first VPS) are no longer used.

| Access | Address |
|---|---|
| Public | `https://bajag-theater.my.id`, through the friend's Cloudflare tunnel |
| LAN (the tunnel's target) | `http://192.168.50.10:6969` |
| Tailscale (PBTM Portal uses this) | `http://100.89.11.21:6969` |

- Publish the port on **all interfaces** (`-p 6969:6969`). The tunnel reaches the app on the LAN
  address, so binding only to Tailscale takes the public site down.
- The app is public, so keep `AUTH_USERNAME`, `AUTH_PASSWORD`, and `AUTH_SESSION_SECRET` set.
  Without a login, `/` returns 401 and `/health-check` returns 200; both are normal.
- Recordings live on the HDD. `~/bajag-theater/video` and `~/bajag-theater/replay` are symlinks to
  `/mnt/Data/bajag-theater/{video,replay}`. Keep them. The daily backup does **not** copy recordings; move
  them to the NAS after each stream.
- The friend can recreate `theater-container` from Portainer. That happened on 2026-12-22 and
  changed the login, so **the running container's env is authoritative**. `.env` was synced to it on
  2026-12-22 and goes into the daily backup; sync it again whenever the login changes.

> ⚠️ The bundled `docker-compose.yml` requests an **NVIDIA GPU** (`deploy.resources`), which the
> container does not need. Deploy with a **GPU-free `docker run`** instead. The live-recording
> path uses `streamlink` (no GPU transcode), so nothing is lost.

## Redeploy after pulling new code

Do this only while nothing is recording; replacing the container ends the recording.

```bash
cd ~/bajag-theater
docker exec theater-container cat isDownloading   # false, or "No such file" if nothing was recorded yet

git status --short      # cookies/cookies always shows as modified; never reset or commit it
git fetch origin && git merge --ff-only origin/main

docker tag theater:latest theater:previous
docker build -t theater:latest .

# Reuse the env of the running container. The file holds the login: mode 600, never commit it.
(umask 077; docker inspect theater-container --format '{{range .Config.Env}}{{println .}}{{end}}' |
  grep -v -E '^(PATH|PNPM_HOME|NODE_VERSION|YARN_VERSION)=|^$' > ~/theater-run.env)

docker rename theater-container theater-old
docker stop theater-old
docker run -d --name theater-container --restart unless-stopped \
  --env-file ~/theater-run.env \
  --log-opt max-size=50m --log-opt max-file=3 \
  -p 6969:6969 \
  -v ~/bajag-theater/cookies:/app/cookies \
  -v ~/bajag-theater/video:/app/video \
  -v ~/bajag-theater/replay:/app/replay \
  theater:latest

curl -s -o /dev/null -w '%{http_code}\n' http://192.168.50.10:6969/health-check   # 200
# once healthy:
docker rm theater-old
```

For a first deploy there is no container to copy from: create the env file from `.env.example`,
create the two symlinks, and start from `docker build`.

## Rollback

```bash
docker rm -f theater-container
docker rename theater-old theater-container
docker start theater-container
```

If `theater-old` is already removed, run the `docker run` command above with `theater:previous`.

## State & volumes (important)

- **Persisted (survive rebuilds via the volume mounts):**
  `/app/cookies` (cookie file + `runtime-config.json`), `/app/video` (recordings),
  `/app/replay`.
- **Ephemeral (recreated per container, NOT volumes):** `/app/url` and `/app/isDownloading`
  — the current-stream state files. A fresh container starts with these empty, which is
  fine (it re-resolves the stream on boot).

## Verifying a running deploy

```bash
docker ps                                   # theater-container should be Up
docker exec theater-container sh -c 'cat url; echo; ls -lh video/'   # resolved URL + recording size
docker logs --tail 100 theater-container 2>&1 | grep -Ei "found|progress|error|attempt"
```

Healthy signs in the log: `Server (production) running on port ...`, then either
`IDN Live stream found ... / Starting stream download` (recording), or
`No playback URL found` when the target is not live (normal standby).

`GET /livestream/status` (login required) reports `live` while the recorder runs and `offline`
otherwise. PBTM Portal reads it.

## Playback

- **VLC (works today):** open network stream
  `https://bajag-theater.my.id/livestream/output.m3u8` (proxied, attaches cookies — best for
  Gold) or `https://bajag-theater.my.id/livestream/raw` (redirect to the raw IDN URL; fine
  for free / signed-URL streams).
- **Browser web player:** the public HTTPS playback problem was fixed on 2026-07-18; see
  `docs/KNOWN_ISSUES.md`. It has not been checked with a real live since the move to r720.

## Configuration

Runtime settings (IDN username / live URL / cookies) can be set from the web UI at `/`, or
via env in `.env`. See `README.md` for the full env-var table. Cookies are the tricky part —
see `docs/KNOWN_ISSUES.md` → "IDN cookies".
