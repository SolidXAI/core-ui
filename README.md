# @solidxai/core-ui

> The React UI framework behind every SolidX application — auth flows, metadata-driven forms and tables, dashboards, and full state management — wired up and ready to use.

`@solidxai/core-ui` is the frontend counterpart to [`@solidxai/core`](https://www.npmjs.com/package/@solidxai/core). It ships a complete set of React components, Redux slices, RTK Query API integrations, route guards, and utility hooks designed to work with the SolidX backend platform — so you can build production-grade admin and data-management interfaces without rebuilding the same infrastructure on every project.

[![npm version](https://img.shields.io/npm/v/@solidxai/core-ui)](https://www.npmjs.com/package/@solidxai/core-ui)
[![License: BSL-1.1](https://img.shields.io/badge/License-BSL--1.1-blue.svg)](https://mariadb.com/bsl11/)
[![Documentation](https://img.shields.io/badge/docs-solidxai.com-blue)](https://docs.solidxai.com/docs)
[![Discord](https://img.shields.io/badge/discord-online-brightgreen.svg)](https://discord.gg/ATQW4CEksA)


## Why @solidxai/core-ui?

Building admin dashboards and data-management UIs involves the same heavy lifting every time: authentication screens, data tables with filtering and pagination, form builders for every field type, role-aware UI elements, file upload flows, and a global state layer that ties it all together.

`@solidxai/core-ui` bundles all of that into a single, cohesive package that is:

- **Metadata-driven** — point `SolidListView` or `SolidFormView` at a model name and get a fully functional table or form without writing column definitions or field components by hand.
- **Fully typed** — complete TypeScript definitions for every component, hook, slice, and utility.
- **Extensible** — register custom components and functions into the extension registry; the core engine picks them up automatically.
- **Backend-agnostic escape hatches** — pre-configured Axios instance and RTK Query base query, but nothing prevents you from calling your own endpoints alongside them.


## Core Capabilities

### Metadata-driven Views

The centrepiece of the library. Describe your data model once and get complete UI for free.

- **`SolidListView`** — data table with multi-column sorting, rich filter expressions, group-by, column visibility, row actions, import/export, and pagination; supports 15+ column types including relations, media, rich text, and computed fields.
- **`SolidFormView`** — full create/edit form rendered from model metadata; supports 15+ field types — boolean, date/time, decimal, integer, short/long text, rich text, JSON, media (single & multiple), static/dynamic selection, relation, email, password, and more.
- **`SolidFormStepper`** — multi-step wizard wrapper for any form.
- **`SolidTreeView` / `SolidTreeTable`** — hierarchical tree display, with optional table columns.
- **`SolidKanbanView`** — kanban board view backed by the same model metadata.

### Authentication

Complete auth UI with no extra wiring needed.

- Login, registration, forgot/reset password, and force-change-password screens
- OTP / passwordless flows (SMS and email)
- Google OAuth2 integration
- JWT access/refresh token management via `authSlice` and the `baseQueryWithAuth` RTK Query adapter
- `AuthGuard` and `GuestGuard` route protection components

### Layouts & Navigation

- `AdminLayout` / `Layout` — shell layouts with sidebar, header, and footer regions
- `SolidAiStudioLayout` / `SolidStudio` — studio/configuration mode for admin users
- `NavbarOne`, `NavbarTwo` — responsive top navigation bars
- `AdminSidebar`, `UserSidebar` — collapsible sidebars
- `GlobalSearch` — application-wide search component
- `FilterMenu` — slide-in advanced filter panel

### Dashboards

- `SolidDashboard` — drag-and-drop dashboard grid backed by Gridstack
- `SolidViewLayoutManager` — layout composer for arranging views
- Chart.js integration: bar, line, pie, doughnut, data table, and meter-group chart types
- Security-aware aggregates that respect the active user's role

### Redux Store & API Layer

A pre-wired Redux Toolkit store with slices and RTK Query API definitions ready to drop in.

| Slices | Purpose |
|---|---|
| `authSlice` | Token storage and logout |
| `userSlice` | Current user and authentication state |
| `themeSlice` | Light / dark theme |
| `toastSlice` | Toast notification queue |
| `popupSlice` | Modal open/close state |
| `navbarSlice` | Navbar visibility |
| `dataViewSlice` | Grid vs list view toggle |

API slices (RTK Query) cover: auth, users, roles, modules, models, fields, views, menus, media, import/export, dashboards, settings, chatter, API keys, and AI interactions.

### UI Component Library

A complete set of primitives built on Radix UI, PrimeReact, and Bootstrap, including:

- Buttons, inputs, textareas, password fields, date pickers, autocomplete
- Dialogs, popovers, tooltips, accordions, tabs, dropdowns
- Checkboxes, radio groups, switches, sliders, progress bars
- Rich text editor (Quill), code editor (Monaco / CodeMirror)
- Media lightbox, image viewer, PDF viewer
- `SolidIcon` — custom icon registry backed by Lucide React

### State, Routing & Providers

- `StoreProvider` — wraps the app with the Redux store
- `SolidThemeProvider` — theme context
- `SolidToastProvider` — toast notification context
- `SolidLayoutRegistryProvider` — layout registry context
- `getSolidRoutes` — generates the full route tree from module metadata
- `useSession`, `useRouter`, `usePathname`, `useSearchParams` — familiar routing hooks

### Named custom frontend layouts

Declare domain applications in the owning `SolidUiModule.layouts` collection:

```ts
const paymentsUiModule = {
  name: "payments",
  layouts: [{
    id: "merchant-app",
    name: "Merchant App",
    description: "Merchant payments and reporting",
    entryPath: "/merchant-app/home",
    route: {
      path: "/merchant-app",
      element: createElement(MerchantProviders),
      children: [
        { path: "auth/login", element: createElement(LoginPage) },
        {
          element: createElement(AuthGuard, { getLoginRoute: () => "/merchant-app/auth/login" }),
          children: [{
            element: createElement(MerchantPermissionBoundary),
            children: [{
              element: createElement(MerchantLayoutWrapper),
              children: [{ path: "home", element: createElement(HomePage) }],
            }],
          }],
        },
      ],
    },
  }],
} satisfies SolidUiModule;
```

`createElement` comes from React; `AuthGuard`, `SolidUiModule` and `SolidCustomLayout` are exported by `@solidxai/core-ui`. Providers/guards/layout wrappers render an `Outlet`. Registrations describe whole experiences, so their public pages and signed-in pages can use different visual shells. A simple public experience can use a leaf `route` without artificial wrappers.

Keep the existing `getSolidUiModules` / `createSolidUiModuleRuntime` pipeline and `getSolidRoutes(solidUiModuleRuntime.routes)` call. Aggregation adds `routes.layouts` with the owning `moduleName`; registered trees mount at the top level, outside the shared admin/auth shells. Module reducers, middleware and extension registrations are unchanged. Callers without module aggregation can pass `layouts` directly to `getSolidRoutes`.

IDs must be globally unique kebab-case identifiers. Names and descriptions are required. Root paths must be static absolute paths (`/` is allowed); SolidX system namespaces are reserved. Entry paths must be concrete absolute paths matching an owned route, not a wildcard fallback. Validation reports duplicate IDs, obvious duplicate route paths across layouts or legacy extra routes, and escaped absolute child routes. It is not an exhaustive overlap checker for dynamic route patterns.

Discovery modes are selected with `getSolidRoutes({ ...solidUiModuleRuntime.routes, layoutDiscoveryMode: "explicit" })`:

| Mode | Cards |
| --- | --- |
| `mixed` (default) | Named registrations plus legacy inferred entries, marked as legacy |
| `legacy` | Infer entries from legacy and registered route trees |
| `explicit` | Named registrations only |

Discovery mode affects cards only. It does not remove routes, exclude code from a bundle, or implement deployment access control. The existing global auto-registry remains a compatibility fallback; applications with multiple routers or an explicit provider override should pass `layouts`, legacy `routes`, and `discoveryMode` to `SolidLayoutRegistryProvider` above the discovery page.

To migrate an existing experience, move its complete `extraRoutes` tree into `layouts[].route`, adding an explicit root path if needed. Preserve public/protected branches, providers, guards, URLs and state registrations; remove the old registration. Existing valid absolute child paths may remain. Keep unrelated standalone pages in `extraRoutes`, or register them explicitly if they should be discoverable. Existing `extraAuthRoutes`, `extraAdminRoutes` and `elementOverrides` retain their behavior. `extraAdminRoutes` renders inside the existing admin shell; independent shells belong in named layouts with their own guards.

Run `npm run test:layouts` for registration, discovery, compatibility and route-composition tests.

Consuming projects need a core-ui package built from this implementation. Installing an older locked package will not recognize `layouts`; upgrade the dependency/lockfile when the corresponding package version is released. The NBF reference migration is in `tranaction.ui-module.ts` (Merchant App) and `merchant-onboarding.ui-module.ts` (About); its discovery mode is explicit.

### Layout-targeted routing

The existing UI bootstrap can select one named layout at build time:

```tsx
const routes = getSolidRoutes({
  ...solidUiModuleRuntime.routes,
  layoutId: import.meta.env.VITE_SOLIDX_LAYOUT,
});
```

An unset/empty ID keeps the combined router. A non-empty ID must identify exactly one registered layout or routing throws an explicit error. Targeted routing returns the selected tree with its existing providers/guards, a `/` redirect to its `entryPath`, and a neutral unmatched-route screen. Built-in admin/auth, embeds, Studio/discovery routes, other layouts and legacy extra routes are excluded. A root-mounted layout whose entry is `/` renders directly without a redirect loop.

Keep shared application infrastructure. Disable only the Studio launcher with `<AppEventListener studioEnabled={!import.meta.env.VITE_SOLIDX_LAYOUT} />`; event subscriptions remain active. `studioEnabled` defaults to `true` for compatibility.

With the updated SolidCTL and standard project wiring, run `solidctl build --ui-only --layout merchant-app --out-dir dist/merchant-app` from the consuming project root. No code exclusion, separate bootstrap or URL remapping is performed. Client-side route selection is not backend access control and does not establish HTTP response status codes.

### Utilities & Helpers

- `solidAxios` — pre-configured Axios instance with auth headers
- `solidGet`, `solidPost`, `solidPut`, `solidPatch`, `solidDelete` — typed HTTP helpers
- `signIn`, `signOut`, `getSession`, `refreshAccessToken` — auth session helpers
- `permissionExpression`, `hasAnyRole` — permission evaluation helpers
- `downloadFileWithProgress`, `downloadMediaFile`, `fetchS3Url` — file utilities
- `eventBus` / `AppEvents` — application-wide event system
- `registerExtensionComponent`, `registerExtensionFunction` — extension registry

### Chatter

- `SolidChatter` — per-record messaging thread and activity feed component, mirroring the backend Chatter feature

Custom messages whose `messageSubType` is neither `custom`, `note`, nor `task` can use a registered chatter widget. Register the component under the exact subtype name:

```tsx
import {
  ExtensionComponentTypes,
  registerExtensionComponent,
  type SolidChatterMessageWidgetProps,
} from '@solidxai/core-ui';

const ApprovalMessage = ({ chatterMessage }: SolidChatterMessageWidgetProps) => {
  const payload = JSON.parse(chatterMessage.messageBody ?? '{}');
  return <div>{payload.title}</div>;
};

registerExtensionComponent('ApprovalMessage', ApprovalMessage, ExtensionComponentTypes.chatterMessageWidget);
```

The chatter post API sets `messageType` to `custom`; provide `messageSubType: ApprovalMessage` and a JSON string in `messageBody`. The widget receives the original chatter API record. An unregistered subtype displays the JSON as formatted plain text inside the normal chatter card.


## Installation

```bash
npm install @solidxai/core-ui
```

### Peer dependencies

```bash
npm install react react-dom react-router-dom \
  @reduxjs/toolkit react-redux \
  bootstrap
```


## Quick Setup

### 1. Create the store

```typescript
import { createSolidStore } from '@solidxai/core-ui';

export const store = createSolidStore({
  entities: ['User', 'Post'],   // your entity names
  reducers: { mySlice: myReducer },
  middlewares: [myMiddleware],
});
```

### 2. Wrap your app

```typescript
import {
  StoreProvider,
  SolidThemeProvider,
  SolidToastProvider,
} from '@solidxai/core-ui';

export default function App() {
  return (
    <StoreProvider store={store}>
      <SolidThemeProvider>
        <SolidToastProvider>
          <Router />
        </SolidToastProvider>
      </SolidThemeProvider>
    </StoreProvider>
  );
}
```

### 3. Use metadata-driven views

```typescript
import { SolidListView, SolidFormView } from '@solidxai/core-ui';

// Renders a full data table for the "users" model
<SolidListView moduleName="users" viewName="list" />

// Renders a create/edit form for the "users" model
<SolidFormView moduleName="users" viewName="create" />
```

For full configuration options — environment variables, theming, extension points, and advanced layout setup — see the [Developer Documentation](https://docs.solidxai.com/docs).


## Technology Stack

| Concern | Technology |
|---|---|
| Framework | React 18 + TypeScript |
| Routing | React Router DOM 7 |
| State management | Redux Toolkit + RTK Query |
| HTTP | Axios |
| UI primitives | Radix UI · PrimeReact · Bootstrap 5 |
| Data tables | TanStack Table 8 |
| Charts | Chart.js |
| Dashboard grid | Gridstack · React Grid Layout |
| Rich text | Quill |
| Code editor | Monaco Editor · CodeMirror |
| Forms | Formik + Yup |
| Drag and drop | @hello-pangea/dnd |
| Date/time | Day.js |
| Icons | Lucide React |

---

## Part of the SolidX Platform

`@solidxai/core-ui` is the frontend foundation of the [SolidX](https://solidxai.com) low-code development platform. It pairs with [`@solidxai/core`](https://www.npmjs.com/package/@solidxai/core) (the NestJS backend module) to form a complete full-stack framework. SolidX generates fully open-source, standards-based NestJS + React code that your team owns outright — no proprietary runtime, no lock-in.

| | |
|---|---|
| Website | [solidxai.com](https://solidxai.com) |
| Documentation | [docs.solidxai.com](https://docs.solidxai.com/docs) |
| Backend package | [@solidxai/core](https://www.npmjs.com/package/@solidxai/core) |
| Discord | [discord.gg/ATQW4CEksA](https://discord.gg/ATQW4CEksA) |
| Support | support@solidxai.com |

---

## License

BSL-1.1 © [Logicloop](https://logicloop.io)
