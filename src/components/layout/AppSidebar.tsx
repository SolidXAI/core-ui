import { useGetSolidMenuBasedOnRoleQuery } from "../../redux/api/solidMenuApi";
import { hideNavbar, toggleNavbar } from "../../redux/features/navbarSlice";
import { setIsAuthenticated, setUser } from "../../redux/features/userSlice";
import { useSession } from "../../hooks/useSession";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { AdminHeaderActions } from "./AdminHeaderActions";
import UserProfileMenu from "./user-profile-menu";
import SolidLink from "../common/Link";
import { usePathname } from "../../hooks/usePathname";
import { useSearchParams } from "../../hooks/useSearchParams";
import { env } from "../../adapters/env";
import { normalizeAssetUrl } from "../../helpers/assetUrl";
import { getMenuContextForActiveRoute, resolveRetainedModelViewRoute } from "../../helpers/modelViewPersistence";
import { firstMenuPath } from "../../helpers/menuLandingPath";
import type { MenuItemIconSource } from "../../helpers/menuItemIcons";
import { SolidMenuItemIcon } from "./SolidMenuItemIcon";

type SolidMenuItem = Omit<MenuItemIconSource, "children" | "icon"> & {
    key?: string;
    moduleKey?: string;
    title: string;
    path?: string;
    icon?: string | null;
    iconName?: string | null;
    children?: SolidMenuItem[];
};

const defaultMenuKey = env("NEXT_PUBLIC_DEFAULT_MENU_KEY");
const SIDEBAR_STORAGE_KEY = "solidx.sidebar.collapsed";
const SELECTED_WORKSPACE_STORAGE_KEY = "solidx.sidebar.selected-workspace";
const SIDEBAR_TOGGLE_EVENT = "solidx:sidebar-toggle";
const DESKTOP_SIDEBAR_WIDTH = "272px";
const DEFAULT_WORKSPACE_TITLE = "Solid Core";
const DEFAULT_WORKSPACE_KEY = "solid-core";

function normalizePath(path: string): string {
    if (!path || path === "/") return "/";
    return path.endsWith("/") ? path.slice(0, -1) : path;
}

function getPathAndParams(targetPath: string): { pathname: string; searchParams: URLSearchParams } {
    const parsed = new URL(targetPath, "http://localhost");
    return {
        pathname: normalizePath(parsed.pathname),
        searchParams: new URLSearchParams(parsed.search),
    };
}

function doesSearchParamsMatchSubset(requiredParams: URLSearchParams, currentParams: URLSearchParams): boolean {
    const currentValueCounts = new Map<string, number>();
    currentParams.forEach((value, key) => {
        const token = `${key}=${value}`;
        currentValueCounts.set(token, (currentValueCounts.get(token) || 0) + 1);
    });

    let isSubset = true;
    requiredParams.forEach((value, key) => {
        if (!isSubset) return;
        const token = `${key}=${value}`;
        const count = currentValueCounts.get(token) || 0;
        if (count <= 0) {
            isSubset = false;
            return;
        }
        currentValueCounts.set(token, count - 1);
    });

    return isSubset;
}

function isMenuPathActive(itemPath: string | undefined, currentPathname: string, currentSearchParams: URLSearchParams): boolean {
    if (!itemPath) return false;

    const { pathname: itemPathname, searchParams: itemSearchParams } = getPathAndParams(itemPath);
    const currentPath = normalizePath(currentPathname);
    const modelMenuMatch = itemPathname.match(/^(\/admin\/core\/[^/]+\/[^/]+)\/(?:list|tree|kanban|card)$/);

    // A model's custom hub page (e.g. agent-registry/hub) stays active on that model's other pages.
    const hubMenuMatch = itemPathname.match(/^(\/admin\/core\/[^/]+\/[^/]+)\/hub$/);
    if (hubMenuMatch && currentPath.startsWith(hubMenuMatch[1] + "/")) return true;

    if (!modelMenuMatch) {
        return itemPathname === currentPath && doesSearchParamsMatchSubset(itemSearchParams, currentSearchParams);
    }

    const modelPath = modelMenuMatch[1];
    if (currentPath !== modelPath && !currentPath.startsWith(modelPath + "/")) return false;

    // New routes keep identity in the URL. Older form routes use the saved view as a fallback.
    const activeContext = getMenuContextForActiveRoute(currentPath, currentSearchParams);
    const itemMenuId = itemSearchParams.get("menuItemId");
    const activeMenuId = activeContext.get("menuItemId");
    if (itemMenuId && activeMenuId) return itemMenuId === activeMenuId;

    const itemActionId = itemSearchParams.get("actionId");
    const activeActionId = activeContext.get("actionId");
    if (itemActionId && activeActionId) return itemActionId === activeActionId;

    // A model link without menu identity is matched by its model path alone.
    return !itemMenuId && !itemActionId;
}

function cloneMenuItems(items: SolidMenuItem[] = []): SolidMenuItem[] {
    return items.map((item) => ({
        ...item,
        children: item.children ? cloneMenuItems(item.children) : [],
    }));
}

function filterMenuItems(items: SolidMenuItem[], query: string): SolidMenuItem[] {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return items;

    const next: SolidMenuItem[] = [];
    items.forEach((item) => {
        const children = item.children ? filterMenuItems(item.children, normalizedQuery) : [];
        const matchesSelf = item.title.toLowerCase().includes(normalizedQuery);
        const isPathlessParentMatch = matchesSelf && !item.path && item.children && item.children.length > 0;

        if (isPathlessParentMatch) {
            next.push({ ...item, children: cloneMenuItems(item.children) });
            return;
        }

        if (matchesSelf || children.length > 0) {
            next.push({ ...item, children });
        }
    });
    return next;
}

function resolveDefaultWorkspace(items: SolidMenuItem[]) {
    return (
        items.find((item) => item.key === DEFAULT_WORKSPACE_KEY) ||
        items.find((item) => item.title.trim().toLowerCase() === DEFAULT_WORKSPACE_TITLE.toLowerCase()) ||
        items.find((item) => item.key === defaultMenuKey) ||
        items.find((item) => item.moduleKey === defaultMenuKey && defaultMenuKey) ||
        items.find((item) => item.moduleKey === DEFAULT_WORKSPACE_KEY) ||
        items[0]
    );
}

const WorkspaceIcon = ({ workspace, className }: { workspace?: SolidMenuItem; className: string }) => {
    const iconUrl = normalizeAssetUrl(workspace?.icon) || null;
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const iconName = workspace?.iconName;
    const showImage = !iconName && !!iconUrl && failedUrl !== iconUrl;

    useEffect(() => {
        setFailedUrl(null);
    }, [iconUrl]);

    return (
        <span className={`${className}${showImage ? " has-image" : ""}`}>
            {iconName ? (
                <SolidMenuItemIcon item={{ icon: iconName }} />
            ) : showImage ? (
                <img
                    src={iconUrl}
                    alt=""
                    aria-hidden="true"
                    onError={() => setFailedUrl(iconUrl)}
                />
            ) : (
                (workspace?.title || "W").slice(0, 1).toUpperCase()
            )}
        </span>
    );
};

const SidebarMenuTree = ({
    items,
    pathname,
    searchParams,
    forceExpand,
}: {
    items: SolidMenuItem[];
    pathname: string;
    searchParams: URLSearchParams;
    forceExpand?: boolean;
}) => {
    const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

    const buildNodeId = (node: SolidMenuItem, parentId: string, index: number) => {
        const base = node.key || node.path || node.title || `node-${index}`;
        return `${parentId}/${base}`;
    };

    useEffect(() => {
        const initialExpanded: Record<string, boolean> = {};
        if (forceExpand) {
            const walk = (nodes: SolidMenuItem[], parentId = "root") => {
                nodes.forEach((node, index) => {
                    const nodeId = buildNodeId(node, parentId, index);
                    if (node.children && node.children.length > 0 && node.key) {
                        initialExpanded[nodeId] = true;
                        walk(node.children, nodeId);
                    } else if (node.children && node.children.length > 0) {
                        initialExpanded[nodeId] = true;
                        walk(node.children, nodeId);
                    }
                });
            };
            walk(items);
        }
        setExpandedKeys(initialExpanded);
    }, [items, forceExpand]);

    const toggleExpanded = (nodeId: string) => {
        setExpandedKeys((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
    };

    const renderNode = (node: SolidMenuItem, depth = 0, parentId = "root", index = 0) => {
        const nodeId = buildNodeId(node, parentId, index);
        const hasChildren = !!(node.children && node.children.length > 0);
        const isExpanded = expandedKeys[nodeId] === true;
        const isActive = isMenuPathActive(node.path, pathname, searchParams);
        const resolvedPath = node.path ? resolveRetainedModelViewRoute(node.path) : undefined;
        const paddingLeft = 12 + depth * 14;

        return (
            <li key={nodeId} className="solid-sidebar-tree-item">
                <div
                    className={`solid-sidebar-tree-row ${isActive ? "is-active" : ""}`}
                    style={{ paddingLeft }}
                >
                    {hasChildren ? (
                        <button
                            type="button"
                            className="solid-sidebar-tree-parent flex items-center gap-2"
                            onClick={() => toggleExpanded(nodeId)}
                            aria-expanded={isExpanded}
                            aria-label={`Toggle ${node.title}`}
                        >
                            <SolidMenuItemIcon item={node} />
                            <span className="solid-sidebar-tree-label">{node.title}</span>
                        </button>
                    ) : node.path ? (
                        <SolidLink href={resolvedPath} className="solid-sidebar-tree-link flex items-center gap-2">
                            <SolidMenuItemIcon item={node} />
                            <span className="solid-sidebar-tree-label">{node.title}</span>
                        </SolidLink>
                    ) : (
                        <span className="solid-sidebar-tree-link flex items-center gap-2">
                            <SolidMenuItemIcon item={node} />
                            <span className="solid-sidebar-tree-label">{node.title}</span>
                        </span>
                    )}
                    {hasChildren && (
                        <button
                            type="button"
                            className="solid-sidebar-tree-toggle"
                            onClick={() => toggleExpanded(nodeId)}
                            aria-label={`Toggle ${node.title}`}
                        >
                            <span className="solid-tree-plusminus">{isExpanded ? "−" : "+"}</span>
                        </button>
                    )}
                </div>
                {hasChildren && isExpanded && (
                    <ul className="solid-sidebar-tree-list solid-sidebar-tree-children">
                        {node.children!.map((child, childIndex) => renderNode(child as SolidMenuItem, depth + 1, nodeId, childIndex))}
                    </ul>
                )}
            </li>
        );
    };

    return <ul className="solid-sidebar-tree-list">{items.map((item, index) => renderNode(item, 0, "root", index))}</ul>;
};

const AppSidebar = () => {
    const dispatch = useDispatch();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const visibleNavbar = useSelector((state: any) => state.navbarState.visibleNavbar);
    const { data: menu } = useGetSolidMenuBasedOnRoleQuery("");
    const workspaceSwitcherRef = useRef<HTMLDivElement | null>(null);

    const [searchTerm, setSearchTerm] = useState("");
    const [workspaceOpen, setWorkspaceOpen] = useState(false);
    const [selectedWorkspaceKey, setSelectedWorkspaceKey] = useState<string>(() => {
        if (typeof window === "undefined") return "";
        return window.localStorage.getItem(SELECTED_WORKSPACE_STORAGE_KEY) || "";
    });
    const [isDesktop, setIsDesktop] = useState<boolean>(typeof window === "undefined" ? true : window.innerWidth > 1199);
    const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
        if (typeof window === "undefined") return false;
        const stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (stored === null) return true;
        return stored === "true";
    });

    const { data } = useSession();

    useEffect(() => {
        if (data) {
            dispatch(setUser(data?.user));
            dispatch(setIsAuthenticated(true));
        }
    }, [data, dispatch]);

    useEffect(() => {
        const onResize = () => {
            const desktop = window.innerWidth > 1199;
            setIsDesktop(desktop);
            if (desktop) {
                dispatch(hideNavbar());
            }
        };

        onResize();
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, [dispatch]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isCollapsed));
    }, [isCollapsed]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        if (!selectedWorkspaceKey) {
            window.localStorage.removeItem(SELECTED_WORKSPACE_STORAGE_KEY);
            window.dispatchEvent(new CustomEvent("solidx:workspace-change", { detail: "" }));
            return;
        }
        window.localStorage.setItem(SELECTED_WORKSPACE_STORAGE_KEY, selectedWorkspaceKey);
        window.dispatchEvent(new CustomEvent("solidx:workspace-change", { detail: selectedWorkspaceKey }));
    }, [selectedWorkspaceKey]);

    useEffect(() => {
        const width = isDesktop ? (isCollapsed ? "0px" : DESKTOP_SIDEBAR_WIDTH) : "0px";
        document.documentElement.style.setProperty("--solid-sidebar-width", width);
    }, [isDesktop, isCollapsed]);

    useEffect(() => {
        if (!menu?.data?.length) return;
        const defaultWorkspace = resolveDefaultWorkspace(menu.data);
        const hasSelectedWorkspace = menu.data.some((workspace: SolidMenuItem) => workspace.key === selectedWorkspaceKey);
        const nextWorkspaceKey = hasSelectedWorkspace ? selectedWorkspaceKey : defaultWorkspace?.key || "";

        if (nextWorkspaceKey !== selectedWorkspaceKey) {
            setSelectedWorkspaceKey(nextWorkspaceKey);
        }
    }, [menu, selectedWorkspaceKey]);

    useEffect(() => {
        if (!isDesktop) {
            dispatch(hideNavbar());
        }
    }, [pathname, dispatch, isDesktop]);

    useEffect(() => {
        const onToggleRequest = () => {
            if (window.innerWidth > 1199) {
                setIsCollapsed((prev) => !prev);
                return;
            }
            dispatch(toggleNavbar());
        };

        window.addEventListener(SIDEBAR_TOGGLE_EVENT, onToggleRequest);
        return () => window.removeEventListener(SIDEBAR_TOGGLE_EVENT, onToggleRequest);
    }, [dispatch]);

    useEffect(() => {
        if (!workspaceOpen) return;

        const handlePointerDown = (event: MouseEvent) => {
            const switcher = workspaceSwitcherRef.current;
            const target = event.target as Node;

            if (!switcher || switcher.contains(target)) {
                return;
            }

            setWorkspaceOpen(false);
        };

        document.addEventListener("pointerdown", handlePointerDown);
        return () => document.removeEventListener("pointerdown", handlePointerDown);
    }, [workspaceOpen]);

    const workspaces: SolidMenuItem[] = menu?.data || [];
    const selectedWorkspace = workspaces.find((m) => m.key === selectedWorkspaceKey) || workspaces[0];
    const selectedWorkspaceChildren = selectedWorkspace?.children || [];

    const filteredMenu = useMemo(
        () => filterMenuItems(selectedWorkspaceChildren, searchTerm),
        [selectedWorkspaceChildren, searchTerm]
    );

    const shellClasses = [
        "solid-sidebar",
        isDesktop && isCollapsed ? "is-collapsed" : "",
        !isDesktop && visibleNavbar ? "is-open" : "",
    ]
        .filter(Boolean)
        .join(" ");
    // The collapsed preference belongs to the desktop sidebar. Mobile uses
    // the navbar visibility state for its drawer, so it must always render
    // the full menu when opened.
    const isSidebarContentCollapsed = isDesktop && isCollapsed;

    const selectWorkspace = (workspace: SolidMenuItem) => {
        setSelectedWorkspaceKey(workspace.key || "");
        setSearchTerm("");
        setWorkspaceOpen(false);
    };

    return (
        <>
            {!isDesktop && visibleNavbar && <div className="solid-sidebar-backdrop" onClick={() => dispatch(toggleNavbar())} />}

            <aside className={shellClasses}>
                <div className="solid-sidebar-header">
                    <div className="solid-workspace-switcher" ref={workspaceSwitcherRef}>
                        <button
                            type="button"
                            className="solid-workspace-trigger"
                            onClick={() => setWorkspaceOpen((prev) => !prev)}
                            aria-label="Select workspace"
                        >
                            <WorkspaceIcon workspace={selectedWorkspace} className="solid-workspace-avatar" />
                            {!isSidebarContentCollapsed && (
                                <>
                                    <span className="solid-workspace-label-wrap">
                                        <span className="solid-workspace-label-top">Workspace</span>
                                        <span className="solid-workspace-label">{selectedWorkspace?.title || "Workspace"}</span>
                                    </span>
                                    <span className={`solid-workspace-chevron-dual ${workspaceOpen ? "is-open" : ""}`} aria-hidden="true">
                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" fill="none">
                                            <path d="M4 6L7 3L10 6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                                            <path d="M4 8L7 11L10 8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    </span>
                                </>
                            )}
                        </button>

                        {/* Stays mounted while closed: an editor with unsaved changes asks first, then clicks the same link again. */}
                        {!isSidebarContentCollapsed && (
                            <div className="solid-workspace-menu" style={workspaceOpen ? undefined : { display: "none" }}>
                                {workspaces.map((workspace) => {
                                    const isSelected = workspace.key === selectedWorkspace?.key;
                                    const landingPath = isSelected ? undefined : firstMenuPath(workspace.children);
                                    const itemKey = workspace.key || workspace.title;
                                    const className = `solid-workspace-item ${isSelected ? "is-active" : ""}`;
                                    const content = (
                                        <>
                                            <WorkspaceIcon workspace={workspace} className="solid-workspace-item-avatar" />
                                            <span className="solid-workspace-item-label">{workspace.title}</span>
                                        </>
                                    );
                                    return landingPath ? (
                                        <SolidLink
                                            key={itemKey}
                                            href={resolveRetainedModelViewRoute(landingPath)}
                                            className={className}
                                            onClick={() => selectWorkspace(workspace)}
                                        >
                                            {content}
                                        </SolidLink>
                                    ) : (
                                        <button type="button" key={itemKey} className={className} onClick={() => selectWorkspace(workspace)}>
                                            {content}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                </div>

                {!isSidebarContentCollapsed ? (
                    <>
                        <div className="solid-sidebar-search-wrap">
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search in menu..."
                                className="solid-sidebar-search"
                            />
                        </div>

                        <div className="solid-sidebar-tree-wrap">
                            <SidebarMenuTree items={filteredMenu} pathname={pathname} searchParams={searchParams} forceExpand={!!searchTerm.trim()} />
                        </div>
                    </>
                ) : (
                    <div className="solid-sidebar-collapsed-nav">
                        {filteredMenu.slice(0, 10).map((item) => (
                            <SolidLink
                                key={item.key || item.title}
                                href={item.path || "#"}
                                className={`solid-collapsed-item ${isMenuPathActive(item.path, pathname, searchParams) ? "is-active" : ""}`}
                                title={item.title}
                            >
                                {item.title.slice(0, 1).toUpperCase()}
                            </SolidLink>
                        ))}
                    </div>
                )}

                <div className="solid-sidebar-footer">
                    <AdminHeaderActions variant="sidebar" />
                    <UserProfileMenu />
                </div>
            </aside>

            {isDesktop && isCollapsed && (
                <button
                    type="button"
                    className="solid-sidebar-hotspot"
                    onClick={() => setIsCollapsed(false)}
                    aria-label="Expand sidebar"
                    title="Expand sidebar"
                />
            )}
        </>
    );
};

export default AppSidebar;
