import { matchRoutes, type RouteObject } from "react-router";

/** A named frontend experience. Its route owns providers, guards and visual shells. */
export type SolidCustomLayout = {
  id: string;
  name: string;
  description: string;
  entryPath: string;
  route: RouteObject & { path: string };
};

export type SolidRegisteredLayout = SolidCustomLayout & { moduleName?: string };
export type SolidLayoutDiscoveryMode = "legacy" | "mixed" | "explicit";

const normalizePath = (path: string) => path.replace(/\/+$/, "") || "/";
const isReservedPath = (path: string) => /^\/(admin|auth|studio|landing|embed|error|not-found)(\/|$)/i.test(path);

function routePaths(routes: RouteObject[], parent = ""): string[] {
  return routes.flatMap((route) => {
    const path = route.path === undefined
      ? parent
      : normalizePath(route.path.startsWith("/") ? route.path : `${parent.replace(/\/$/, "")}/${route.path}`);
    return [
      ...(route.path === undefined ? [] : [path]),
      ...routePaths(route.children ?? [], path),
    ];
  });
}

/** Also used for direct getSolidRoutes callers that do not use module aggregation. */
export function validateSolidLayouts(
  layouts: SolidRegisteredLayout[],
  legacyRoutes: RouteObject[] = [],
): void {
  const ids = new Set<string>();
  const paths = new Map<string, string>();
  const legacyPaths = new Set(routePaths(legacyRoutes).map((path) => path.toLowerCase()));

  for (const layout of layouts) {
    const owner = `layout "${layout.id}"${layout.moduleName ? ` in module "${layout.moduleName}"` : ""}`;
    const fail = (message: string): never => { throw new Error(`Invalid Solid UI ${owner}: ${message}`); };
    if (!layout.id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(layout.id)) fail("id must be a stable kebab-case identifier");
    if (ids.has(layout.id)) fail("duplicate layout id");
    ids.add(layout.id);
    if (!layout.name?.trim() || !layout.description?.trim()) fail("name and description are required");

    const base = layout.route?.path;
    if (!base || !base.startsWith("/") || /[:*?#\s]|\/\//.test(base) ||
        base.split("/").some((part) => part === "." || part === "..") || layout.route.index) {
      fail("route.path must be a static absolute root path and cannot be an index route");
    }
    const root = normalizePath(base);
    if (isReservedPath(root)) {
      fail("route.path overlaps a reserved SolidX route namespace");
    }
    const entry = layout.entryPath;
    if (!entry?.startsWith("/") || /[:*?#]/.test(entry) ||
        (root !== "/" && entry !== root && !entry.startsWith(`${root}/`))) {
      fail("entryPath must be a concrete absolute URL within route.path");
    }
    // Check the whole tree: absolute descendants must remain under their parent.
    const walk = (route: RouteObject, parent: string) => {
      const path = route.path?.startsWith("/") ? normalizePath(route.path) :
        normalizePath(`${parent.replace(/\/$/, "")}/${route.path ?? ""}`);
      if (parent !== "/" && path !== parent && !path.startsWith(`${parent}/`)) {
        fail(`route "${path}" escapes its parent namespace "${parent}"`);
      }
      for (const child of route.children ?? []) walk(child, path);
    };
    walk(layout.route, "/");
    const matches = matchRoutes([layout.route], entry);
    if (!matches || matches[matches.length - 1].route.path?.includes("*")) {
      fail("entryPath must match an owned route, not just a wildcard fallback");
    }
    for (const path of routePaths([layout.route])) {
      if (isReservedPath(path)) fail(`route "${path}" overlaps a reserved SolidX route namespace`);
      const key = path.toLowerCase();
      if (legacyPaths.has(key)) fail(`route "${path}" is also registered in extraRoutes; remove the old registration`);
      const previous = paths.get(key);
      if (previous && previous !== layout.id) fail(`route "${path}" is already owned by layout "${previous}"`);
      paths.set(key, layout.id);
    }
  }
}
