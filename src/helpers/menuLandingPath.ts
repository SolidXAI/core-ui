export type MenuPathItem = { path?: string; children?: MenuPathItem[] };

/** The first page a menu opens, top to bottom. An item with children only expands, so its children are used instead. */
export function firstMenuPath(items: MenuPathItem[] = []): string | undefined {
  for (const item of items) {
    const path = item.children?.length ? firstMenuPath(item.children) : item.path;
    if (path) return path;
  }
  return undefined;
}
