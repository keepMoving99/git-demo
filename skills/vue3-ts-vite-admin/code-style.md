# Code Style

## Vue SFC

- Use `<script setup lang="ts">` for new SFCs.
- Keep file order predictable: imports, types, constants, props/emits, route/store, state, computed, methods, lifecycle, expose.
- Use semantic variable names; avoid `data1`, `obj`, `flag2`, `list2`.
- Keep template expressions simple; move branching and formatting into computed values or helper functions.
- Add comments only for non-obvious business rules or complex transformations.

## TypeScript

- Use `interface XxxItem`, `interface XxxQuery`, `interface XxxForm`, `interface XxxDetail`, `type XxxStatus`.
- Type component props and emits explicitly.
- Type form refs with Element Plus types when available.
- Keep `any` out of new code. Prefer `unknown`, generics, or minimal structural types.
- Avoid broad type assertions. If legacy API data forces an assertion, keep it close to the boundary.

## Naming

- Pages: follow nearby domain casing, usually `xxxManagement.vue`, `xxxDetail.vue`.
- Components: `XxxList.vue`, `XxxDialog.vue`, `XxxDrawer.vue`, `XxxChart.vue`.
- API functions: `listXxx`, `detailXxx`, `addXxx`, `editXxx`, `delXxx`, `exportXxx`, `importXxx`.
- Query state: `searchForm`, `processedSearchForm`.
- Dialog state: `dialogVisible`, `confirmLoading`, `formRef`, `formData`.
- Events: `handleSearch`, `handleReset`, `handleSubmit`, `handleSelectionChange`, `confirmSuccess`, `confirmCancel`.

## Components

- Cross-page components belong in `src/components`.
- Domain-only components belong in `src/views/<Domain>/Components`.
- Reusable components should receive data through props and emit actions; they should not call page-specific APIs.
- Keep component contracts small and typed.
- Do not nest new abstractions unless they remove real duplication.

## Hooks

- Name composables `useXxx`.
- Return explicit state and actions.
- A shared hook should not depend on one page component.
- A domain hook may depend on that domain's API and route assumptions if kept under the domain.
- Use hooks for reusable stateful workflows, not for one-off line-count reduction.

## API

- Put endpoint calls under `src/api`.
- Import `http` from `@/service/http`.
- Define request and response types near the functions unless a shared type already exists.
- Do not hardcode URLs in pages.
- Do not put `ElMessage` or UI behavior in API modules.

## Router

- Add dynamic route modules under `src/router/asyncRoutesModules`.
- Use `Layout` for top-level menu groups.
- Keep `name`, `path`, `meta.title`, `meta.icon`, `meta.activeMenu`, and `meta.menuName` consistent with nearby routes.
- Detail routes should be `hidden: true`.

## Store

- Put store modules under `src/store/modules`.
- Store only shared, long-lived, or cross-page state.
- Use `storeToRefs` for reactive state destructuring.
- Do not put temporary page UI state in Pinia.

## Style

- Prefer UnoCSS utilities for layout and simple spacing.
- Use scoped SCSS for page-specific styles.
- Use global styles only from `src/styles`.
- Preserve existing Element Plus override patterns.
- Avoid large duplicated CSS blocks across pages.
