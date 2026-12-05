# Aegis additions to txAdmin

This fork keeps txAdmin's UI and MIT licence. Our code lives in files and folders named `aegis`, with one-line hooks in upstream files so upstream merges stay easy.

## What is added

| Piece | Where |
|---|---|
| Game Settings page (`/aegis/game-settings`) | `panel/src/pages/Aegis/` |
| `GET` and `POST /aegis/gameSettings` | `core/routes/aegis/`, `core/lib/aegis/`, `shared/aegisApiTypes.ts` |
| Permission `aegis.settings` | `core/modules/AdminStore/index.js` |
| Hooks | `core/routes/index.ts`, `core/modules/WebServer/router.ts`, `MainRouter.tsx`, `DesktopNavbar.tsx`, `MainSheets.tsx` |

The page manages the Slide settings of a running Aegis development server: length and cooldown apply at once, the default key does not. It talks to the server's dev API with the token from the server data folder (`secrets/dev.cfg`), so it only works where that API is enabled. The browser never sees the token.

## Run it locally

Use a **copy** of the FXServer folder. The steps below replace its `monitor` resource, so never point them at a folder another server runs from.

1. `npm ci`
2. Build: `GITHUB_REF="refs/tags/v8.1.3" npm run build`
3. Copy `dist/` over `<fxserver copy>/citizen/system_resources/monitor` (move the bundled one away first).
4. Start `<fxserver copy>/FXServer.exe` with no `+exec`, with `TXHOST_DATA_PATH`, `TXHOST_TXA_PORT`, `TXHOST_INTERFACE=127.0.0.1` and `TXHOST_FXS_PORT` set (see `docs/env-config.md`).

For watch mode, follow `docs/development.md` with `TXDEV_FXSERVER_PATH` in `.env` pointing at the copy.

## Test

`npm test -w core -- --run lib/aegis`
