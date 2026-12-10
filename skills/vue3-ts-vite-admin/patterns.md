# Patterns

## CRUD Page

Recommended shape:

```txt
src/api/<domain>.ts
src/views/<Domain>/<entity>Management.vue
src/views/<Domain>/<entity>Detail.vue
src/views/<Domain>/Components/<Entity>List.vue
src/router/asyncRoutesModules/<domain>.ts
```

Standard flow:

```txt
CommonQueryForm
  -> searchForm
  -> processedSearchForm
  -> useList(listApi, processedSearchForm, delApi?, pageRequestDTO?)
  -> table or local List component
  -> CommonDialog/CommonPopup
  -> add/edit/delete API
  -> loadData()
```

Rules:

- Create default query/form objects with a factory function when reset behavior matters.
- Serialize arrays, date ranges, and route-derived parameters in `processedSearchForm`.
- Share add/edit forms only when their field rules are materially the same.
- Delete actions require confirmation and should refresh the list after success.
- Keep backend payload normalization in computed values or API helpers, not scattered template expressions.

## API Module

Standard:

```ts
import http from '@/service/http';

export interface AccountQuery {
  accountName?: string;
  platform?: string;
}

export const listAccount = (data: AccountQuery) => {
  return http.post<AccountListRes>('/api/admin/account/list.htm', data);
};
```

Rules:

- One business domain normally maps to one API file; split only when the file becomes hard to navigate.
- Use `http.get`, `http.post`, `http.postParams`, `http.postFormData`, `http.blob`, `http.postBlob`, or `http.postFormDataBlob`.
- Do not add UI prompts in API functions.
- Do not import `axios` in pages/components.

## Query Form

Rules:

- Prefer `CommonQueryForm` and project query field configuration.
- Keep raw form state in `searchForm`.
- Use `processedSearchForm` for transformed request params.
- Reset through the existing list/reset pattern or a local factory function.
- Avoid complex query conditions directly in the template.

## Table

Rules:

- Extract repeated table markup to `views/<Domain>/Components/*List.vue`.
- Use stable `row-key` when selection, expansion, or batch operation depends on identity.
- Map dictionaries before display; do not expose raw enum codes when a label is available.
- Keep table height/layout consistent with existing pages, typically `flex-1 overflow-auto` plus `height="100%"` when the surrounding layout supports it.
- Emit selection and row actions to the page instead of calling page APIs inside reusable table components.

## Form And Dialog

Rules:

- Use Element Plus `el-form`, typed form refs, and explicit validation rules.
- Use `CommonDialog` for normal add/edit flows and `CommonPopup` for existing popup-style flows.
- Common names: `dialogVisible`, `confirmLoading`, `formRef`, `formData`, `confirmSuccess`, `confirmCancel`.
- Use `useDebounceFn`, loading state, or existing button debounce directives for repeated submit protection.
- Close dialogs and refresh lists only after API success.

## Drawer And Detail

Rules:

- Use detail pages for full-page workflows and drawers for contextual preview/records.
- Detail pages read route params/query with `useRoute()`.
- Detail routes must set `meta.hidden = true` and `meta.activeMenu` to the list page.
- A drawer component should accept the minimum context, usually `id`, and load its own detail data.

## Route Module

Rules:

- Add menu/detail routes only in `src/router/asyncRoutesModules`.
- Top-level route uses `Layout`.
- Child route `path`, `name`, `component`, and `meta` must follow nearby modules.
- `meta.menuName` must be unique and stable for backend menu matching.
- Detail page `activeMenu` must point to the visible list page.

## Permission

Rules:

- Use backend menu + `asyncRoutesStore` + route meta matching.
- Use `v-btn-permission="'permission:key'"` for buttons.
- Do not create ad hoc permission booleans scattered across pages.
- When adding buttons, check the existing route/button source for that module before inventing keys.

## Store

Rules:

- Add Pinia modules only for cross-page or long-lived state.
- Use `storeToRefs` when destructuring reactive store state in components.
- Keep API calls in store only when the state is truly owned by the store.
- Do not store one-page form/dialog/table selection state globally.

## Download And Upload

Rules:

- Prefer `useDownload` and `useTemplateDownload` for exports and template downloads.
- Use existing upload components before adding a new upload implementation.
- Blob requests must use existing `http` blob methods.
- Download/import flows should provide visible user feedback and loading/error handling.

## Charts

Rules:

- Prefer existing chart components/hooks such as `CommonChart`, `v-charts`, `useEchartResize`, and domain chart wrappers.
- Dispose or resize chart instances according to existing hooks.
- Keep raw chart option construction in computed values, hooks, or local helpers when it grows.

## Error Handling

Rules:

- Let response interceptors handle generic business errors.
- Pages handle success UI changes: closing dialogs, refreshing data, and success messages.
- Avoid duplicate error toasts for the same failed request.
- Use `try/catch/finally` when a page owns loading state.
