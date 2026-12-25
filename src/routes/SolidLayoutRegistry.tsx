import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import type { SolidRegisteredLayout, SolidLayoutDiscoveryMode } from "./customLayouts";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SolidLayoutEntry {
  id?: string;
  moduleName?: string;
  source?: "registered" | "legacy";
  /** The root path of this layout, e.g. "/jenendar" */
  path: string;
  /** Display title. Falls back to title-casing the path segment. */
  title: string;
  /** Optional subtitle shown on the card. */
  description?: string;
  /** Resolved URL to navigate to when the card is clicked (first child). */
  to: string;
}

/**
 * Optionally attach this to a route's `handle` to customise the card.
 *
 * @example
 * ```tsx
 * {
 *   path: "/my-layout",
 *   handle: { title: "My Layout", description: "Custom layout" } satisfies SolidLayoutHandle,
 *   element: <MyLayout />,
 *   children: [...],
 * }
 * ```
 */
export interface SolidLayoutHandle {
  title?: string;
  description?: string;
}

// ── Module-level store ────────────────────────────────────────────────────────
// Populated automatically inside getSolidRoutes() — no consumer changes needed.

let _autoRoutes: RouteObject[] = [];
let _autoLayouts: SolidRegisteredLayout[] = [];
let _autoDiscoveryMode: SolidLayoutDiscoveryMode = "mixed";

/**
 * Called by getSolidRoutes() whenever extraRoutes are provided.
 * @internal — not part of the public API.
 */
export function _solidRegisterExtraRoutes(
  routes: RouteObject[],
  layouts: SolidRegisteredLayout[] = [],
  discoveryMode: SolidLayoutDiscoveryMode = "mixed",
): void {
  _autoRoutes = routes;
  _autoLayouts = layouts;
  _autoDiscoveryMode = discoveryMode;
}

// ── Context (optional override) ───────────────────────────────────────────────
// Mount SolidLayoutRegistryProvider anywhere above StudioLandingPage to
// override the auto-registered list (e.g. async / runtime route lists).

const SolidLayoutRegistryContext = createContext<SolidLayoutEntry[] | null>(null);

// ── Helpers ───────────────────────────────────────────────────────────────────

function pathToTitle(path: string): string {
  return (
    path
      .replace(/^\//, "")
      .split(/[-_/]/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ") || path
  );
}

/**
 * Walk a route tree and return the first concrete relative or absolute path found.
 * Skips index routes (they render at the parent path) and pathless wrappers
 * (guards, layout wrappers) by looking inside their children recursively.
 */
function findFirstConcretePath(children: RouteObject[]): string | undefined {
  // 1. FIRST PASS → prioritize index (including inside pathless wrappers)
  for (const child of children) {
    if ((child as any).index || child.path === "") {
      return "";
    }
    // Deep check for pathless wrappers in the first pass too
    if (!child.path && child.children?.length) {
      const nested = findFirstConcretePath(child.children);
      if (nested === "") return "";
    }
  }

  // 2. SECOND PASS → find first path
  for (const child of children) {
    if (child.path) return child.path;

    if (child.children?.length) {
      const nested = findFirstConcretePath(child.children);
      if (nested !== undefined) return nested;
    }
  }

  return undefined;
}
function resolveFirstChildTo(basePath: string, children: RouteObject[]): string {
  const concretePath = findFirstConcretePath(children);
  if (concretePath === undefined || concretePath === "") return basePath;
  if (concretePath.startsWith("/")) return concretePath;
  return `${basePath.replace(/\/$/, "")}/${concretePath}`;
}

function inferPathFromChildren(children: RouteObject[]): string | undefined {
  for (const child of children) {
    // Absolute path → use root
    if (child.path?.startsWith("/")) {
      const root = child.path.split("/").filter(Boolean)[0];
      // return root ? `/${root}` : undefined;
      // treat absolute path with no segments as home..
      return root ? `/${root}` : 'home'; 
    }

    // Relative path → use first segment
    if (child.path) {
      const root = child.path.split("/")[0];
      return root ? `/${root}` : undefined;
    }

    // Nested
    if (child.children?.length) {
      const nested = inferPathFromChildren(child.children);
      if (nested) return nested;
    }
  }

  return undefined;
}

function extractLayouts(routes: RouteObject[]): SolidLayoutEntry[] {
  const layouts: SolidLayoutEntry[] = [];
  const seen = new Set<string>();

  for (const route of routes) {
    // ✅ Use explicit path OR infer from children
    const basePath =
      route.path ??
      (route.children?.length
        ? inferPathFromChildren(route.children)
        : undefined);

    if (!basePath || seen.has(basePath)) continue;

    const handle = route.handle as SolidLayoutHandle | undefined;

    const to = route.children?.length
      ? resolveFirstChildTo(basePath, route.children)
      : basePath;

    layouts.push({
      source: "legacy",
      path: basePath,
      title: handle?.title ?? pathToTitle(basePath),
      description: handle?.description,
      to,
    });

    seen.add(basePath);
  }

  return layouts;
}

/** Discovery affects cards only; it never filters mounted routes. */
export function getSolidLayoutEntries(
  routes: RouteObject[] = [],
  layouts: SolidRegisteredLayout[] = [],
  discoveryMode: SolidLayoutDiscoveryMode = "mixed",
): SolidLayoutEntry[] {
  if (discoveryMode === "legacy") return extractLayouts([...routes, ...layouts.map((layout) => layout.route)]);
  const registered: SolidLayoutEntry[] = layouts.map((layout) => ({
    id: layout.id,
    moduleName: layout.moduleName,
    source: "registered",
    path: layout.route.path,
    title: layout.name,
    description: layout.description,
    to: layout.entryPath,
  }));
  if (discoveryMode === "explicit") return registered;
  const paths = new Set(registered.map((layout) => layout.path));
  return [...registered, ...extractLayouts(routes).filter((layout) => !paths.has(layout.path))];
}
// ── Provider (optional override) ──────────────────────────────────────────────

/**
 * Optional — most apps do NOT need this.
 * Use only when you need to override the auto-registered list at runtime.
 */
export function SolidLayoutRegistryProvider({
  routes = [],
  layouts = [],
  discoveryMode = "mixed",
  children,
}: {
  routes?: RouteObject[];
  layouts?: SolidRegisteredLayout[];
  discoveryMode?: SolidLayoutDiscoveryMode;
  children: ReactNode;
}) {
  const entries = useMemo(() => getSolidLayoutEntries(routes, layouts, discoveryMode), [routes, layouts, discoveryMode]);
  return (
    <SolidLayoutRegistryContext.Provider value={entries}>
      {children}
    </SolidLayoutRegistryContext.Provider>
  );
}



// ── Hook ──────────────────────────────────────────────────────────────────────

/**
 * Returns the registered layout entries.
 *
 * Priority order:
 * 1. SolidLayoutRegistryProvider context (if mounted)
 * 2. Routes auto-registered when getSolidRoutes({ extraRoutes }) was called
 */
export function useSolidLayoutRegistry(): SolidLayoutEntry[] {
  const contextLayouts = useContext(SolidLayoutRegistryContext);
  if (contextLayouts !== null) return contextLayouts;
  return getSolidLayoutEntries(_autoRoutes, _autoLayouts, _autoDiscoveryMode);
}
