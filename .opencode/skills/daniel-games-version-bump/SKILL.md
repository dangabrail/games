---
name: Daniel Games Version Bump
description: Use whenever making any change, commit, or push in the daniel-games repository (dangabrail/games, published at daniel.gabrails.com), even if the user does not mention versioning. Ensures the root VERSION semantic version is bumped in the same commit so the frontend always shows the deployed version. Load this before every commit/push in this repo.
---

# Daniel Games Version Bump

The root `VERSION` file is the single source of truth for the deployed
version. The landing page and both games fetch it and display it, so the
live site proves which push is deployed. That only works if `VERSION`
increases on every pushed commit.

## Rule

Every commit pushed to `main` in this repo MUST include a bumped
`VERSION` in that same commit. Never push a commit whose `VERSION`
equals the version already on `origin/main`. Never make a separate
version-only follow-up commit — bump in the same commit as the change.

This skill does not by itself authorize committing or pushing. Sam's
standing rule (never commit on your own) still applies: bump when a
commit/push has been requested or authorized, as part of that commit.

## Choosing the bump

Default to **patch**. Only move up a level when the change fits:

- patch (`0.1.1` → `0.1.2`): fixes, tweaks, styling/content/doc changes
- minor (`0.1.1` → `0.2.0`): new feature, new game, new page/capability
- major (`0.1.1` → `1.0.0`): first stable release, or breaking/incompatible
  redesign (pre-1.0: resetting minor/patch to 0 is the breaking signal)

## Workflow

1. Run the bump script — do not hand-edit version numbers:

   ```bash
   bash .opencode/skills/daniel-games-version-bump/scripts/bump-version.sh patch   # or minor / major
   ```

   It reads `VERSION`, validates it is `MAJOR.MINOR.PATCH`, computes the
   next version, rewrites `VERSION`, and updates the fallback
   `<span id="version">` text in `index.html`, `carcombat/index.html`,
   and `sinkcity/index.html` to match (the spans are the no-JS fallback;
   the fetched `VERSION` is what normally displays).

2. Check for double-bumping before running it: if `git diff origin/main -- VERSION`
   already shows a bump (e.g. you amended a commit that already bumped,
   or the user bumped it), include that bump as-is instead of bumping again.

3. Stage `VERSION` together with the change files in the one commit,
   e.g. `git add VERSION <changed files>`. Confirm with
   `git diff --cached -- VERSION` that the version increased by exactly
   one step from `origin/main`'s version.

4. Push as usual (`origin` is `git@github-tekanaid:dangabrail/games.git` —
   pushes as the `tekanaid-user` collaborator). Pushing `main` triggers
   the GitHub Pages rebuild.

5. Verify the deploy before reporting done:

   ```bash
   gh api repos/dangabrail/games/pages/builds/latest --jq '{status, commit: .commit[0:7]}'
   curl -s https://daniel.gabrails.com/VERSION
   ```

   The build's commit must be your HEAD and status `built`; the live
   `VERSION` must equal the new version. If the build is still
   `building`, wait and re-check rather than declaring success.

6. Report old → new version, new commit SHA, and build status.

## Edge cases

- `VERSION` missing or not `MAJOR.MINOR.PATCH`: stop, fix it to a valid
  semantic version first, then bump.
- Amending the most recent commit: keep its existing bump (compare
  against `origin/main`, not `HEAD~1`) — do not bump twice for one push.
- Multiple local commits pushed together: the pushed `VERSION` must be
  strictly greater than `origin/main`'s; bump once per commit if each
  commit is pushed separately.
