# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`single-scripture-rcl` is a React Component Library (RCL) by unfoldingWord for rendering, editing and aligning a single scripture resource (USFM from a DCS/Gitea server). It is consumed by other apps, which supply the peer dependencies (`react@17`, `@material-ui/*` v4, `scripture-resources-rcl`, `translation-helps-rcl`, `gitea-react-toolkit`, `word-aligner-rcl`, `tc-ui-toolkit`, etc.). Built with Node v20 and Yarn.

## Commands

- `yarn start` — run the Styleguidist dev server on port 6003 (live examples come from each component's `README.md`).
- `yarn build` — build the static Styleguidist site.
- `yarn test` — run Jest (ts-jest, `node` environment, coverage on by default).
- Single test file: `npx jest src/components/ScriptureCard/ScriptureCard.spec.tsx`. Single test: add `-t "test name"`. Add `--coverage=false` for faster runs.
- `yarn prepublishOnly` — compile `src/` to `dist/` with Babel (this is what gets published; `main` is `dist/index.js`).
- `yarn pack-next` — bump the prerelease version, build and create a `.tgz` for local testing in a consuming app. (`yalc` has also been used for local linking.)
- There is no lint script. Run `npx eslint src` to lint. Key style rules from `.eslintrc.js`: no semicolons, single quotes, 2-space indent, trailing commas on multiline, `object-curly-newline` when 3+ properties, blank lines required around `if`/`for`/blocks, and `react/prop-types` enforced.

Known test state: `src/utils/__tests__/diff.spec.tsx` fails to compile because it imports `../files`, which was removed when the patch code moved to `gitea-react-toolkit` (commit c5a8238). `ScriptureCard.spec.tsx` passes.

## Architecture

Public exports come from `src/index.ts` → `components`, `hooks`, `utils`.

The main entry point for consumers is **`ScriptureCard`** (`src/components/ScriptureCard/ScriptureCard.tsx`, very large). It ties the layers together:

1. **Settings / resource selection** — `useScriptureSettings` (`src/hooks/useScriptureSettings.tsx`) resolves which resource a card shows (owner, language, resourceId, ref/version). It persists per-card settings and a version history (`ScriptureVersionHistory`) through a **`useUserLocalStorage` hook that the consuming app passes in** — this library does not own storage. It then calls `useScriptureResources`, which calls `useScripture`.
2. **Fetching** — `useScripture` (`src/hooks/useScripture.tsx`) fetches the USFM book from the server (`fetchBibleBook` / `fetchBibleBookCore` in `src/utils/ScriptureSettings.ts`), parses it with `usfm-js`, and exposes `bookObjects`, `bibleUsfm`, sha, and verse lookups (`getVersesForRef`, which handles verse ranges via `bible-reference-range`). It can load a whole book (`wholeBook`) or follow a reference.
3. **Selection UI** — `ScriptureSelector` / `ComboBox` / `useScriptureSelector` let the user choose versions or enter a DCS URL. URL validation and error messages live in `src/utils/ScriptureSettings.ts`.
4. **Rendering and editing** — `ScriptureCard` renders one `ScripturePane` per verse in the current reference. `ScripturePane` uses `useScriptureAlignmentEdit` (`src/hooks/useScriptureAlignmentEdit.tsx`) for per-verse text editing and word alignment (with `word-aligner-rcl`, aligning to the original-language Bible: Greek UGNT for NT, Hebrew UHB for OT, chosen via `isNT`).
5. **Saving** — `ScriptureCard` merges edited verse objects back into the book USFM and saves through `useEdit` / `getPatch` from `gitea-react-toolkit` (patch-based uploads). The original-language data and quote matching (`uw-quote-helpers`) are used for highlighting selections via `SelectionsContextProvider` from `scripture-resources-rcl`.

`src/utils/ScriptureSettings.ts` is the shared toolbox: resource-link parsing/building (`owner/languageId/resourceId/ref`), repo URL construction, verse-object cleanup, alignment extraction, and fetching. Constants such as `ORIGINAL_SOURCE` and `TARGET_LITERAL` come from `src/utils/common.ts`. Shared types are in `src/types/index.ts`.

## Conventions

- Source is TypeScript/TSX. Jest uses ts-jest. Styleguidist uses ts-loader. The `dist` build uses Babel (`babel.config.js`), so syntax must work with both toolchains (e.g. use `import type` for type-only imports).
- Tests sit next to source as `*.spec.tsx` or under `__tests__/` with fixtures in `__tests__/fixture/`.
- Styleguidist sections are configured explicitly in `styleguide.config.js`. A new documented component needs a `README.md` and an entry there.
- PRs use `.github/PULL_REQUEST_TEMPLATE.md` (description + test instructions checklists).
