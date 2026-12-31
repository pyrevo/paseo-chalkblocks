# Publishing `paseo-openghost` (`v0.1.0`)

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
- The dry-run tarball contains `paseo-plugin.json`, `OVERVIEW.md`, `LICENSE`, `index.client.tsx`, `index.server.ts`, `client/`, `server/`, and `shared/`.
- Neither `node_modules/` nor `tsconfig.json` is included in the tarball.
- `plugin/OVERVIEW.md` keeps the required sections in order (`What it does`, `How it works`, `Setup`, `Capabilities, data, and limits`) and contains **none** of the forbidden install commands (`paseo plugin add`, `npm install`, `npm i`).

## 2. Direct GitHub Monorepo Install

Because the plugin lives in the `plugin/` subdirectory of this repository, users can install it directly without npm:

```bash
paseo plugin install github:pyrevo/paseo-openghost:plugin --ref main
```

After tagging a release on `main` (e.g. `v0.1.0`), pin the tag:

```bash
paseo plugin install github:pyrevo/paseo-openghost:plugin --ref v0.1.0
```

## 3. Optional npm Publish

The `plugin/` package is ready to publish (`private` removed, `version: "0.1.0"`, `license: "MIT"`, `publishConfig.access: "public"`, `plugin/LICENSE` included).

1. Check whether the unscoped name `paseo-openghost` is available on npm; if taken, switch `name` in `plugin/package.json` (and sync `plugin/package-lock.json`) to a scoped name such as `@pyrevo/paseo-openghost`.
2. Publish from `plugin/`:
   ```bash
   cd plugin && npm publish --access public
   ```

## 4. Official Paseo Plugin Registry (`getpaseo/plugins`)

Before opening the registry submission issue:

1. **Capture English default screenshots**: switch Paseo to English (`Settings -> Language -> English`), capture 2–3 clean screenshots showing the rendered blocks across desktop/mobile themes, and save them under `plugin/assets/` (for example `plugin/assets/screenshot-chart.png`).
   - Add those relative paths to `"media"` in `plugin/paseo-plugin.json`.
   - Add `"assets/"` to `"files"` in `plugin/package.json`.
   - Any non-English screenshots belong under `translations.<locale>.media`, never in default `media`.
2. **Tag the release on `main`**:
   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```
3. **Open a submission issue** in [`getpaseo/plugins`](https://github.com/getpaseo/plugins):
   - Issue title: `Paseo OpenGhost`
   - Source: `https://github.com/pyrevo/paseo-openghost/tree/v0.1.0/plugin` (pinned to the release tag; or your published npm package name)
   - Select the relevant categories and submit.
4. Wait for the automated review PR and address any `REVIEW.md` feedback. Once merged, users can install the reviewed listing via `paseo plugin add <owner>/<slug>`.
