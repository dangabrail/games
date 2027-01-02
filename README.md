# Daniel's Games

Static HTML/CSS/JS games, published free via GitHub Pages (no build step).

- `carcombat/` — Extreme City Driving
- `sinkcity/` — Sink City
- `stumble/` — Stumble Royale (3D bean battle-royale racer; loads Three.js from CDN)
- `index.html` (root) — landing page linking all games; add a card per new game

## Publishing (GitHub Pages + custom domain)

Repo: `dangabrail/games` (public, so Pages is free; `tekanaid-user` is a collaborator with push access). Custom domain `daniel.gabrails.com` is set in the root `CNAME` file.

1. The repo owner enables Pages once: Settings → Pages → Source: **Deploy from a branch** → Branch: `main`, Folder: `/ (root)` → Save (equivalent API as owner/admin):
   `gh api -X POST repos/dangabrail/games/pages -f source[branch]=main -f source[path]=/`
   then set the domain: `gh api -X PUT repos/dangabrail/games/pages -f cname=daniel.gabrails.com`
2. Push to `main`; Pages rebuilds in ~1 minute. The site appears at `https://dangabrail.github.io/games/` and, once DNS below resolves, at `https://daniel.gabrails.com/`.
3. **Cloudflare DNS** for the `gabrails.com` zone — add:
   - Type `CNAME`, Name `daniel`, Target `dangabrail.github.io`, **Proxy status: DNS only (grey cloud, proxy OFF)**. (Proxied records break GitHub Pages' certificate.)
4. In repo Settings → Pages → Custom domain, confirm `daniel.gabrails.com` shows **DNS check successful** and **Enforce HTTPS** is on. Certificate issuance can take a few minutes after DNS resolves.

## Versioning

The root `VERSION` file (semantic version, currently `0.1.1`) is the single source of truth. The landing page and both games fetch it and display it, so the live site always tells you which version is deployed — if the displayed version matches `VERSION` on `main`, the latest push is live.

**Bump `VERSION` on every push to `main`:** patch (`0.1.1` → `0.1.2`) for fixes/small changes, minor (`0.1.1` → `0.2.0`) for new features/games, major (`0.1.1` → `1.0.0`) for a first stable release or breaking changes. In OpenCode, run `.opencode/skills/daniel-games-version-bump/scripts/bump-version.sh patch|minor|major` — the `daniel-games-version-bump` skill (`.opencode/skills/daniel-games-version-bump/SKILL.md`) loads automatically for changes/commits in this repo and enforces the bump in the same commit.

## Adding a game

Create a folder (`newgame/index.html`, `style.css`, `game.js`), then add a card to the root `index.html`. Push to `main` and it's live — no other config.

## Future: Firebase (not set up yet)

Deferred by request. When ready, the free Spark plan covers Authentication (e.g. Google sign-in) and a small amount of Firestore. That means: create a Firebase project in the browser (needs Sam's Google account), enable Auth + Firestore, paste the web `firebaseConfig` into a config file, and deploy `firestore.rules`. GitHub Pages hosting stays as-is; Firebase is only used from the browser via its JS SDK, and the games work without it until you opt in.
