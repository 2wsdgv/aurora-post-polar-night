# Submission dossier — make.fun "Make the best flight game"

Bounty: https://make.fun/bounty/best-flight-game-20261220-1200
Deadline: 2026-12-21 12:00 UTC (20:00 Asia/Shanghai). Free entry, $100
pool, 50 paid places, minimum $1. Nothing has been submitted, signed or
paid by the build agent.

## Ready in this directory

- `game/index.html` + `game/src/{world,logic,render,audio,main}.js` —
  Aurora Post: Polar Night Run, a complete original flight game. Offline,
  keyboard + mouse, no network requests, runs from `file://` (classic
  scripts). Title screen with live orbit background, chase + cockpit
  cameras, eight parcel-drop stations, blizzard walls, fuel/hull/night
  management, ski landings with home-strip service, win/lose debrief
  with grades D–S.
- `screenshots/1-cover.jpg` … `4-debrief.jpg` — real renders of the
  game's own code at 1280×800, 58–110 KiB each (cap 256 KiB).
  Reproducible via the `?shot=` states in shots.json.
  `screenshots-b64/*.b64` holds base64 copies for text-only pushes.
- `main.ts` — kit entry point with an authored header for this game;
  `vendor/makefun-game.ts` copied unchanged from this round's kit,
  sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129,
  verified against kit.json (all 24 kit files verified).
  `MAKEFUN_OUTPUT_DIR=out node main.ts` builds `out/dossier.json`.
- `README.md` with the three live make.fun badges for
  2wsdgv/aurora-post-polar-night, `LICENSE` (MIT),
  `tests/logic.test.mjs` (43 passing), `BUILD_LOG.md`, `.gitignore`
  covering `out/` and `transcripts.tar.gz`.

## Still needed before an entry can be submitted (coordinator)

1. **Public GitHub repository `aurora-post-polar-night`** under 2wsdgv,
   created after the competition opened (2026-12-20T12:00Z). Push this
   directory including screenshots/ (screenshots-b64/ helps if the push
   route is text-only), excluding transcripts.tar.gz and out/. Set
   GitHub About: website on make.fun + topic `makefun` (repo_about).
2. **Transcript bundle** with the kit CLI after all agents finish,
   attaching `--muse-usage` rows for every agent id (rows are written at
   turn end), `--provider meta`, `--effort default`, and the GitHub MCP
   flag if used. Do not fabricate; the build session began after the
   competition opened, as thinking_in_window requires.
3. **Official check + submit** — run the kit `check`, fix refusals, then
   submit repo URL + commit SHA with the account's signing flow (wallet
   already linked to make.fun; any wallet signature/approval is the
   owner's step). Record the submission id and update the tracker/space.

## Local verification

- Kit audited before running: all 24 kit.json sha256s match; vendor has
  no fetch/network/subprocess. The kit CLI was not run by the builder.
- `node tests/logic.test.mjs`: 43 passed, 0 failed.
- Headless Chromium smoke test: title → take-off → climb → drop →
  cockpit → mouse turn → pause/resume, zero page errors.
- Dossier size is reported by the builder after
  `MAKEFUN_OUTPUT_DIR=out node main.ts` (cap 1,572,864 bytes).
