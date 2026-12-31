# Publishing `paseo-chalkblocks` (`v0.2.0`)

This guide covers pre-release verification, direct GitHub monorepo installation, optional npm publishing, and submission to the official [Paseo Plugin Registry](https://github.com/getpaseo/plugins).

## 1. Pre-Release Verification

Run from the repository root:

```bash
npm run typecheck:plugin
npm test
npm run validate
npm run pack:plugin:check
```

Confirm that:

- `npm run pack:plugin:check` runs from inside `plugin/` (note: `npm pack` ignores `--prefix`, so always use `npm run pack:plugin:check` or `cd plugin && npm pack --dry-run`).
- The dry-run tarball contains `paseo-plugin.json`, `OVERVIEW.md`, `LICENSE`, `assets/`, `index.client.tsx`, `index.server.ts`, `client/`, `server/`, and `shared/`.
- Neither `node_modules/`, `tsconfig.json`, `.zip`, nor `.DS_Store` is included in the tarball.
- `plugin/OVERVIEW.md` keeps the required sections in order (`What it does`, `How it works`, `Setup`, `Capabilities, data, and limits`) and contains **none** of the forbidden install commands (`paseo plugin add`, `npm install`, `npm i`).

## 2. Direct GitHub Monorepo Install

Because the plugin lives in the `plugin/` subdirectory of this repository, users can install it directly without npm:

```bash
paseo plugin install github:pyrevo/paseo-chalkblocks:plugin --ref main
```

After tagging a release on `main` (e.g. `v0.2.0`), pin the tag:

```bash
paseo plugin install github:pyrevo/paseo-chalkblocks:plugin --ref v0.2.0
```

## 3. Optional npm Publish

The `plugin/` package is ready to publish (`private` removed, `version: "0.2.0"`, `license: "MIT"`, `publishConfig.access: "public"`, `plugin/LICENSE` included).

1. Check whether the unscoped name `paseo-chalkblocks` is available on npm; if taken, switch `name` in `plugin/package.json` (and sync `plugin/package-lock.json`) to a scoped name such as `@pyrevo/paseo-chalkblocks`.
2. Publish from `plugin/`:
   ```bash
   cd plugin && npm publish --access public
   ```

## 4. Official Paseo Plugin Registry (`getpaseo/plugins`)

Before opening a registry submission issue:

1. **English default media (done)**: 7 English 1920×1080 showcase slides (`slide-hero.png`, `slide-flow-chart.png`, `slide-heatmap.png`, `slide-explain.png`, `slide-interactive.png`, `slide-overview.png`, `slide-mobile.png`) and the 15-second promo video (`assets/paseo-chalkblocks-promo-15s.mp4`, mirrored in `docs/media/paseo-chalkblocks-promo-15s.mp4`) are bundled under `plugin/assets/`, listed in exact order inside `plugin/paseo-plugin.json` `"media"`, and included via `"assets/"` in `plugin/package.json` `"files"`. Raw `mobile-light-*.jpg` screenshots stay in `plugin/assets/` but are excluded from `"media"`. Any localized media belongs under `translations.<locale>.media`, never in default `media`.
2. **Tag the release on `main`**:
   ```bash
   git tag -a v0.2.0 -m "Release v0.2.0"
   git push origin v0.2.0
   ```
3. **Open a submission issue** in [`getpaseo/plugins`](https://github.com/getpaseo/plugins):
   - Issue title: `Paseo Chalkblocks`
   - Source: `https://github.com/pyrevo/paseo-chalkblocks/tree/v0.2.0/plugin` (pinned to the release tag; or your published npm package name)
   - Note any rename migration context for reviewers (replacing the previous listing when applicable).
4. Once approved and merged, users can install the reviewed listing via `paseo plugin add pyrevo/paseo-chalkblocks`.
