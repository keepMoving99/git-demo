# Architecture

## Directory Responsibilities

```txt
src/api/          Business API modules. Export semantic request functions and API types.
src/assets/       Images, SVG icons, static assets.
src/components/   Cross-page UI components and project primitives.
src/config/       Runtime constants and Vite/plugin/proxy configuration.
src/directives/   Global directives such as debounce and permission.
src/hooks/        Reusable Composition API logic.
src/layouts/      Admin layout, sidebar, header, layout hooks.
src/router/       Router instance, guards, dynamic route modules, route utils.
src/service/      Axios core, interceptors, HTTP method wrappers.
src/store/        Pinia modules for cross-page state.
src/styles/       Global styles, theme, Element Plus overrides, reset.
src/utils/        Pure utilities, auth/storage wrappers, formatting, encryption, browser helpers.
src/views/        Page-level business modules grouped by domain.
types/            Global and shared type declarations.
config/           Vite and application configuration outside src.
mock/             Mock data when enabled by project config.
```

## Layering

```txt
views page
  -> views/<Domain>/Components or src/components
  -> hooks/useList, useQueryDict, useDownload, business hooks
  -> api/<domain>
  -> service/http
  -> service/request
```

Pages orchestrate UI, user actions, route parameters, and local state. Request protocol, token handling, gateway prefix, 401 handling, business error prompts, and blob handling stay in `src/service`.

## Module Boundaries

- `api` may depend on `@/service/http` and shared types, but not on `views`, router navigation, or UI components.
- `views` may compose API functions, hooks, common components, domain components, route/store state, and UI state.
- `hooks` may depend on API functions or general utilities; a cross-page hook must not depend on one specific page component.
- `src/views/<Domain>/Components` is local to that domain; promote to `src/components` only after real cross-domain reuse appears.
- `store` is for cross-page or long-lived state. Dialog visibility, form models, selected table rows, and one-page filters normally stay in the page or a local hook.
- `utils` should hold pure functions or browser capability wrappers, not Vue business state.
- `styles` is the only place for intentional global style effects.

## Request Architecture

- `src/service/http.ts` is the only HTTP method entry for API modules.
- `src/service/request` owns Axios instance behavior, interceptors, cancellation, auth errors, and low-level response handling.
- API functions should expose semantic names such as `listAccount`, `detailAccount`, `addAccount`, `editAccount`, `delAccount`.
- Pages should import API functions, not URLs.

## Routing And Permissions

- Dynamic route modules live in `src/router/asyncRoutesModules`.
- Route modules are gathered by `import.meta.glob` in `src/router/asyncRoutesModules/index.ts`.
- Top-level menu routes use `Layout` from `@/layouts/index.vue`.
- Backend menu matching and dynamic route state live in `src/store/modules/asyncRoutes.ts`.
- Button permissions flow through route `meta.buttons` and `v-btn-permission`.

## UI Architecture

- Query forms should use `CommonQueryForm` unless the existing feature has a stronger local pattern.
- Edit/create dialogs should use `CommonDialog` or `CommonPopup`.
- Repeated business tables should become local components under `views/<Domain>/Components`.
- Charts should use existing chart wrappers/components where available before adding a new chart abstraction.
- File upload/download should reuse existing `UploadFile`, `FileUp`, `FileList`, `useDownload`, or `useTemplateDownload` patterns.

## State Ownership

- Page-local state: query form, dialog state, selected rows, loading state, current detail object.
- Hook-local state: reusable page workflow state such as list loading, download loading, shared query handling.
- Pinia state: user/session info, dynamic routes, app-wide settings, cross-page filters or long-lived task state.
