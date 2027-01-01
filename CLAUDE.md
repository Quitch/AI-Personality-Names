# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A **client mod** for Planetary Annihilation and Planetary Annihilation: TITANS that shows each AI's personality after its name on the live game player list, the spectator panel, and the player icon tooltips. The whole mod is [names.js](ui/mods/com.quitch.ai-personality-names/names.js), [names.css](ui/mods/com.quitch.ai-personality-names/names.css), and [modinfo.json](modinfo.json), which registers both files on the `live_game_players` scene. There is no build step: the game loads the files directly.

The checkout lives in the PA user data directory (`client_mods/AI-Personality-Names`). The game install is a separate workspace folder with its own `CLAUDE.md`, which covers base-game layout, file shadowing, and the UI engine. Read it before looking anything up under `ui/main/`. Never edit anything there.

## Commands

```sh
npm ci                  # install pinned tooling (once, or after deps change)
npm run verify          # lint, format check, and tests with an 80% line floor
npm test                # tests only
```

`.github/workflows/ci.yml` runs `npm run verify` on every push and pull request. GitHub also runs CodeQL (default setup), and SonarCloud analyses the project as `Quitch_AI-Personality-Names` (org `quitch`) with automatic analysis, so it shows no coverage.

## Testing

[scripts/lib/scene-loader.js](scripts/lib/scene-loader.js) runs `names.js` unchanged as the `live_game_players` scene does: each test gets its own global scope, so the load guard behaves as in game, with lodash 3.9.3 (the version PA ships) and fake `model`, `$`, and `loc`. Objects the script builds belong to that scope's realm: pass them through `plain()` before `assert.deepEqual`. `test/names.test.js` holds a copy of the stock `data-bind` values from `live_game_players.html`, so the tests cannot see a game update that changes that markup. In game, `names.js` logs a warning for it (see Code).

Check in game as well when a change touches the markup or the tooltip: enable the mod, start a skirmish with AI players, and check the player list, the spectator panel, and the player icon tooltips.

## Code

- PA renders its UI with CEF (Chromium 150), so shipped code may use ES2026, the newest edition Chromium 150 runs in full, and nothing later. Every script in a scene shares one global scope, so a top-level `let`, `const` or `class` is banned: a name another script also declares is a SyntaxError, and the script that declares it second never runs. [eslint.config.mjs](eslint.config.mjs) is the authoritative answer to "may I use X?": its es-x rules ban everything after ES2026, and a function declared inside a block, which behaves differently in the sloppy mode that scene scripts run in. One gap: Chromium 150 lacks `Iterator.prototype.chunks`, `windows`, `join`, and `includes`, and lint flags them only where es-x can tell that the object is an iterator. Elsewhere the call passes lint and throws in game.
- `.prettierrc` pins `trailingComma: "es5"`, which keeps trailing commas out of call arguments. PA's old Chromium 40 UI could not parse them. Chromium 150 can, but changing the setting would reformat every file.
- The script rewrites the stock `text: name` bindings in place, and logs a warning for each selector that has none to rewrite. A warning means a game update changed the stock markup.

## Identity

The two branches carry different mod identities, and both are deliberate:

- `develop`: identifier `com.pa.quitch.ai-personality-names-dev-local`, display name `Show AI Personality Names DEV`, icon URL on `develop`. This lets the working copy install beside the release.
- `main`: identifier `com.pa.quitch.ai-personality-names-dev`, display name without `DEV`, icon URL on `main`.

**The `-dev` in the release identifier is permanent. Never remove it.** v1.0.0 shipped with it by mistake, and the Community Mods index is keyed on it (`462ef57`). The `ui/mods/com.quitch.ai-personality-names/` path matches neither identifier, and does not need to.

## Conventions

- `develop` is the default and working branch. `main` carries releases, tagged `vX.Y.Z`.
- `CHANGELOG.md` takes user-facing changes only, under `## Unreleased`. After a release that heading is gone: add it back above the newest version's heading.
- `.gitattributes` `export-ignore` keeps tooling out of the distributed ZIP. It already covers `CLAUDE.md`, `.claude/`, `package.json`, and `eslint.config.mjs`. Add any new tooling-only file to that list.

## Releasing

GitHub releases on this repo are immutable: a release published on the wrong tag cannot be moved.

1. On `develop`, rename the CHANGELOG's `## Unreleased` heading to `## vX.Y.Z - YYYY-MM-DD`, and set `version`, `build` (the PA build it was tested against), and `date` in `modinfo.json`. Commit as `Prep for release`.
2. Merge `develop` into `main`. A checkout in `client_mods/` is the folder PA loads the DEV mod from, so merge in a separate worktree, or switch the checkout back to `develop` afterwards. The merge conflicts in `modinfo.json` when `develop` changed a line next to the identity lines (v1.1.0's description change did). Resolve it to `develop`'s file with `main`'s three identity lines.
3. Check that `git diff develop main` shows exactly three changed lines, all in `modinfo.json`: `identifier`, `display_name`, and `icon`.
4. Push `develop` and `main`.
5. Tag `main`'s merge commit: `git tag vX.Y.Z <merge SHA>`, then push the tag. Never tag the prep commit: it carries the `-dev-local` identity. v1.0.3 was tagged that way by mistake.
6. Create the release with the version's CHANGELOG section as its notes:

   ```sh
   gh release create vX.Y.Z --verify-tag --title vX.Y.Z --notes-file <file> --discussion-category Announcements
   ```
