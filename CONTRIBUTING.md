# Contributing to Paseo Chalkblocks

Thank you for contributing! Paseo Chalkblocks focuses strictly on **in-chat visual explanations** for science and study without modifying Paseo's global UI, sidebar, or layout chrome.

## Development Setup

Requires Node.js `>= 24` and npm:

```bash
npm --prefix plugin ci
```

## Verification Commands

Run these before opening a pull request (`.github/workflows/ci.yml` runs `npm --prefix plugin ci`, `npm run typecheck:plugin`, `npm test` — which includes an `npm pack --dry-run` tarball check — and `npm run validate`):

```bash
npm test                  # Unit + integration tests (plugin, tarball check, Cycle 1 catalog harness)
npm run typecheck:plugin  # tsc --noEmit against @getpaseo/plugin
npm run validate          # Validate Cycle 1 catalog schema and scope guard
npm run pack:plugin:check # Standalone dry-run tarball check inside plugin/
```

## Architectural Constraints

These guardrails are verified by automated checks in `tests/integration/plugin-contract.test.ts`:

- **Zero new runtime dependencies**: keep `plugin/package.json` free of runtime `dependencies`.
- **Zero daemon permissions**: no network calls, file I/O, shell commands, or custom RPCs in server code.
- **Cross-platform React Native UI only**: no DOM APIs, HTML tags, `className`, or `node:` imports in `plugin/client/` or `plugin/index.client.tsx`.
- **Safe expressions**: zero `eval()` or `new Function()`.
- **Theme colors**: always route component accents through `plugin/client/lib/theme-colors.ts` instead of reading `theme.colors.accent` / `theme.colors.accentForeground` directly in `plugin/client/components/`.
- **Permanent aliases**: keep `openghost-*` and `og-*` fence tags supported alongside `chalk-*`.

## Pull Request Workflow

1. Open or reference a GitHub issue describing the problem and scope.
2. Create a dedicated feature or fix branch from `main`.
3. Write failing tests first (TDD), implement the minimal change, and ensure all verification commands pass.
4. Keep `README.md`, `plugin/OVERVIEW.md`, `plugin/shared/prompt.ts`, and `docs/CONTEXT.md` synchronized when behavior or schemas change.
5. Open a pull request against `main` and wait for `CI / verify` to pass before merging.
