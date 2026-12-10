---
name: vue3-ts-vite-admin
description: Project-specific engineering workflow for this Vue 3 + TypeScript + Vite admin system. Use when modifying, adding, reviewing, or refactoring code in this repository, especially pages, CRUD flows, API modules, request handling, dynamic routes, Pinia stores, hooks, shared components, Element Plus UI, UnoCSS/SCSS styles, permissions, dictionaries, downloads, uploads, charts, and UTF-8 Chinese source text.
---

# Vue3 TS Vite Admin

Use this skill as the project convention layer for `yichang-network-comprehensive-front`. It is the detailed companion to the repository `AGENTS.md`.

## Canonical Source

This directory is the canonical project rule source. Tool-specific files such as `CLAUDE.md`, `QWEN.md`, `.github/copilot-instructions.md`, `.cursor/rules/*`, `.windsurf/rules/*`, `.claude/skills/*`, and `.agents/skills/*` are adapters that point here.

When changing project rules, update this skill first. Keep adapters short to avoid rule drift.

## First Steps

1. Inspect the existing implementation in the same business domain before editing.
2. Read the most relevant reference files below instead of loading the whole skill folder.
3. Prefer existing project primitives over new abstractions.
4. Keep edits scoped to the requested behavior.
5. Do not proactively run build, typecheck, lint, tests, or other validation after finishing a fix unless the user explicitly asks for it.

## Reference Map

- `architecture.md`: read before changing module boundaries, directories, request flow, router, store, or shared components.
- `patterns.md`: read before adding CRUD pages, tables, query forms, dialogs, drawers, downloads, routes, permissions, charts, or stores.
- `code-style.md`: read before writing TypeScript/Vue code or public component APIs.
- `anti-patterns.md`: read before refactors or when tempted to add a new request/router/state/style mechanism.
- `rules/rules.yaml`: machine-readable summary of hard rules.
- `examples/crud-page/README.md`: read when creating a management/list/detail workflow.
- `examples/table-page/README.md`: read when building or extracting a table component.
- `examples/request-wrapper/README.md`: read when adding API functions or changing request behavior.
- `examples/route-module/README.md`: read when adding menu/detail routes.
- `examples/pinia-store/README.md`: read when adding cross-page state.
- `examples/login-page/README.md`: read only for login/auth page changes.

## Project Facts

- Stack: Vue 3.5, TypeScript 5, Vite 6, Pinia 2, Vue Router 4, Element Plus 2, UnoCSS, SCSS, Axios.
- Aliases: `@/` -> `src/`, `#/` -> `types/`, `_c/` -> `config/`.
- Request entry: `src/service/http.ts`, backed by `src/service/request`.
- Dynamic routes: `src/router/asyncRoutesModules`.
- Common list hook: `src/hooks/useList`.
- Common query form: `src/components/CommonQueryForm`.
- Common dialogs: `src/components/CommonDialog`, `src/components/CommonPopup`.
- Button permission directive: `v-btn-permission`.
- Dictionary hooks: `useQueryDict`, `useDictList`, and existing enum/global state patterns found near the target module.

## Required Workflow

Before coding:

- Locate same-domain pages under `src/views/<Domain>`.
- Locate the corresponding API module under `src/api`.
- Check whether a shared component or hook already exists.
- Check route modules under `src/router/asyncRoutesModules` when adding pages.
- Check permission usage through `route.meta.buttons` and `v-btn-permission`.
- When the task asks to implement from a reference file together with a UI image, treat the reference file as the primary source for layout, dimensions, spacing, component choices, and local style patterns. Use the UI image mainly to replace business content, fields, labels, and data shown inside that established structure.

While coding:

- Use `<script setup lang="ts">` and Composition API.
- Put request functions in `src/api`, not directly in pages.
- Use `@/service/http` only; do not create a new Axios instance.
- Use `useList` for paginated list pages unless the existing domain clearly uses another pattern.
- Use `CommonQueryForm` for query forms and `CommonDialog`/`CommonPopup` for dialogs.
- Keep page components focused on orchestration; move reusable logic to hooks, local components, or utils.
- Preserve UTF-8 Chinese text and do not escape Chinese characters.
- Do not recreate UI-image dimensions by hand when the reference file already uses project components or layout primitives; keep those components and their native sizing unless the user explicitly asks to change them.

After coding:

- Do not proactively run validation commands such as `npm run build`, `npx vue-tsc --noEmit`, lint, or tests after finishing the issue unless the user explicitly asks for validation.
- Self-check code structure and syntax from the edited files before replying.
- Summarize changed files and reused project patterns; state that validation was not run because project convention leaves verification to the user.

## Hard Boundaries

- Do not use Options API for new code.
- Do not add direct `axios` calls in Vue pages or components.
- Do not create a second router, request client, permission system, pagination system, or modal framework.
- Do not introduce new bare `any` in edited code unless required for a legacy API boundary and explained locally.
- Do not put single-page dialog/form/table state into Pinia.
- Do not add global Element Plus or SCSS overrides unless the change is intentionally global and the scope is documented.
