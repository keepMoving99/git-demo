# Anti-Patterns

## Request Layer

- Do not create another Axios instance. The project already has `src/service/request` and `src/service/http.ts`.
- Do not call `axios.get/post` in pages or components. This bypasses gateway, token, 401, cancellation, and unified error handling.
- Do not put UI prompts or route navigation in API modules.
- Do not duplicate blob/download handling outside existing `http` and download hooks.

## Routing And Permission

- Do not create another router.
- Do not add menu pages outside `src/router/asyncRoutesModules`.
- Do not invent page-local permission checks when `v-btn-permission` and route button metadata should be used.
- Do not set detail `activeMenu` to itself unless the existing module intentionally uses that pattern and the menu behavior is verified.

## Vue

- Do not add Options API in new code.
- Do not place complex business logic in templates.
- Do not directly manipulate DOM except for necessary download, copy, focus, measurement, or third-party initialization cases.
- Do not put multiple unrelated workflows into one oversized page when local components/hooks would clarify ownership.

## TypeScript

- Do not introduce new bare `any`.
- Do not use `as any` to silence real type mismatches.
- Do not widen a precise backend model into `{ [key: string]: any }` unless the endpoint is genuinely dynamic.
- Do not leave important API payloads untyped when adding new code.

## State

- Do not put dialog visibility, form models, current selected rows, or one-page query state into Pinia.
- Do not mutate shared store state from reusable components without a clear owner action.
- Do not use global event buses for ordinary parent-child communication.

## UI And Components

- Do not reimplement query forms, dialogs, popups, pagination, uploads, or downloads when existing primitives fit.
- Do not make common components depend on one business API.
- Do not copy an entire table/form implementation across pages when a local component or helper would remove real duplication.

## Styles

- Do not add broad global Element Plus overrides without checking affected pages.
- Do not scatter the same magic colors, spacing, and status styles across many pages.
- Do not use one-off inline styles for maintainable page layout unless the surrounding code already follows that pattern.

## Agent Behavior

- Do not generate demo code that ignores current directories, naming, permissions, or request patterns.
- Do not refactor unrelated files while fixing a local issue.
- Do not overwrite user edits or formatting churn unrelated files.
