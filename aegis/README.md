# Aegis additions to txAdmin

This fork keeps txAdmin's UI and MIT licence. Our code lives in files and folders named `aegis`, with one-line hooks in upstream files so upstream merges stay easy.

## What is added

| Piece | Where |
|---|---|
| Game Settings page (`/aegis/game-settings`) | `panel/src/pages/Aegis/`, `shared/aegisSettings.ts` |
| `GET` and `POST /aegis/gameSettings` | `core/routes/aegis/`, `core/lib/aegis/`, `shared/aegisApiTypes.ts` |
| Permissions `aegis.settings` and `aegis.settings.permissions` | `core/modules/AdminStore/index.js` |
| Hooks | `core/routes/index.ts`, `core/modules/WebServer/router.ts`, `MainRouter.tsx`, `DesktopNavbar.tsx`, `MainSheets.tsx` |

The page shows every setting the running Aegis server declares, read from the server itself (`GET /Aegis/config/schema` on its dev API), so a new setting appears without a change here. Controls follow the declared type; tables that cannot be set are shown read only. A save sends one batch (`POST /Aegis/config/batch`) that applies as one revision or not at all, and writes one action log line. Friendly names, descriptions and the "needs restart or rejoin" mark come from the game's labels file; a setting without an entry shows its technical name.

It needs a server whose Aegis has those two routes, and the token from the server data folder (`secrets/dev.cfg`), so it only works where the dev API is enabled. The browser never sees the token. No setting names or values of any game are stored in this repository.

Settings that decide who is staff or what staff may do also need `aegis.settings.permissions`. The game marks them (`guarded` in its settings list) and the save route refuses and logs a batch that touches one without that permission. The site treats any key the game does not list as `guarded: false` as guarded. In the game a module is open unless its declaration names `guarded` settings, so a new admin module has to declare them.

## Run it locally

Use a **copy** of the FXServer folder. The steps below replace its `monitor` resource, so never point them at a folder another server runs from.

1. `npm ci`
2. Build: `GITHUB_REF="refs/tags/v8.1.3" npm run build`
3. Copy `dist/` over `<fxserver copy>/citizen/system_resources/monitor` (move the bundled one away first).
4. Start `<fxserver copy>/FXServer.exe` with no `+exec`, with `TXHOST_DATA_PATH`, `TXHOST_TXA_PORT`, `TXHOST_INTERFACE=127.0.0.1` and `TXHOST_FXS_PORT` set (see `docs/env-config.md`).

For watch mode, follow `docs/development.md` with `TXDEV_FXSERVER_PATH` in `.env` pointing at the copy.

## Local auto-login (this machine only)

`AEGIS_LOCAL_AUTOLOGIN=1` opens the site already signed in as the master account, with no login page. It is off by default, and without it txAdmin behaves as upstream.

> **Warning: never enable it behind a reverse proxy, tunnel or port forward** (nginx, Cloudflare Tunnel, `ssh -L`, `netsh portproxy`, `tailscale serve`). Through those every visitor looks local, and every visitor would get full control of the server. Nothing in the code can reliably detect this: a default nginx `proxy_pass` or a plain TCP forward passes every check below. Never enable it on a machine other people use.

- txAdmin refuses to start with it unless `TXHOST_INTERFACE` is `127.0.0.1`. That setting also makes txAdmin send its own outgoing requests (update check, recipe downloads) from the loopback address, so expect them to fail, and the game server's endpoints must use the same address, so only this machine can join it.
- A session is opened only for a browser page load from a loopback socket address, with a `Host` of `127.0.0.1`, `localhost` or `[::1]` on the txAdmin port. Only a page load the user started signs in (typed address, bookmark, link opened from another program): page loads started by a web page (txAdmin's own redirects included) or a frame, requests with `X-Forwarded-*`, `Forwarded` or `X-Real-IP` headers and the in-game menu are not signed in. From then on the normal session, CSRF and permission checks apply.
- **Any program on the machine can imitate that page load, including the resources of any game server running there.** Treat the switch as giving all of them master access.
- Logging out does not stick while it is on: opening the address again signs in again. If a login form shows up (after a logout, or an expired session), open the address again instead of reloading.

Code: `core/lib/aegis/localAutoLogin.ts`, `core/modules/WebServer/aegisAutoLogin.ts`, hooks in `core/modules/WebServer/getReactIndex.ts` and `index.ts`.

## Test

`npm test -w core -- --run lib/aegis`
