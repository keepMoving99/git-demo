# Stack

## Current Runtime

- Vue: `^3.5.13`
- TypeScript: `^5.3.3`
- Vite: `^6.0.3`
- Pinia: `^2.0.30`
- Vue Router: `^4.1.6`
- Element Plus: `^2.10.2`
- Axios: `^1.3.1`
- UnoCSS: `^0.53.4`
- SCSS/Sass: `^1.58.0`

## Important Libraries

- Charts: `echarts`, `echarts-gl`, `echarts-wordcloud`, `highcharts`
- Utilities: `lodash`, `radash`, `dayjs`, `qs`, `@vueuse/core`
- UI/interaction: `@element-plus/icons-vue`, `vxe-table`, `sortablejs`, `vue-draggable-plus`
- Security/rendering: `vue-dompurify-html`
- Assets/build plugins: `vite-plugin-svg-icons`, `unplugin-auto-import`, `unplugin-vue-components`, `unplugin-element-plus`

## Vite Conventions

- Alias `@/` points to `src/`.
- Alias `#/` points to `types/`.
- Alias `_c/` points to `config/`.
- Vite plugins are configured through `config/vite/plugins`.
- Proxy configuration lives in `config/vite/proxy`.
- Environment variables must use the `VITE_` prefix and be read from `import.meta.env`.

## Vue Conventions

- Use `<script setup lang="ts">` for new SFC code.
- Use Composition API primitives: `ref`, `reactive`, `computed`, `watch`, lifecycle hooks.
- Use `defineProps`, `defineEmits`, `defineExpose`, and `v-model` for component contracts.
- Keep complex logic out of templates; move it to computed values, functions, hooks, or child components.

## TypeScript Conventions

- Define API/query/form/table/detail types close to the API module or feature module.
- Prefer `interface XxxItem`, `interface XxxQuery`, `interface XxxForm`, `interface XxxDetail`.
- Prefer `unknown` plus narrowing for unknown data.
- Do not introduce new bare `any`; if legacy interop forces it, keep it at the boundary and explain why.

## Styling Conventions

- Prefer existing UnoCSS utility classes and local `scoped` SCSS.
- Reuse current CSS variables and Element Plus override patterns.
- Put intentionally global styles under `src/styles`.
- Do not copy large scoped CSS blocks across pages; extract a component or shared style when duplication is real.
