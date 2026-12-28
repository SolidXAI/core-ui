import type { AdminViewRefreshRequest } from "../../../../helpers/adminViewRefresh";
import { buildAdminCustomPath, buildAdminDashboardPath, buildAdminModelViewPath, buildAdminRecordFormPath } from "../../../../helpers/routePaths";
import type { AgentPublicEventPayloads } from "./agentPublicEvents";

/** What a SolidX admin page should do for an agent's `navigation-intent`. */
export type AdminNavigationIntentResolution =
    | { kind: "navigate"; path: string }
    | { kind: "refresh"; request: AdminViewRefreshRequest };

type NavigationRequest = Pick<AgentPublicEventPayloads["onAgentNavigationRequested"], "schemaVersion" | "kind" | "domain" | "payload">;

const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;
const COLLECTION_VIEWS = ["list", "tree", "kanban", "card"];

/**
 * Validates an `onAgentNavigationRequested` payload for the SolidX admin (`solidx.admin` domain)
 * and returns the admin path to open or the view to refresh. Returns null for anything invalid,
 * unknown or outside `/admin/`. Callers decide which conversation's intents they act on.
 */
export function resolveAdminNavigationIntent(request: NavigationRequest | null | undefined): AdminNavigationIntentResolution | null {
    if (!request || request.schemaVersion !== 1 || request.kind !== "navigation" || request.domain !== "solidx.admin") return null;
    if (!request.payload || typeof request.payload !== "object" || Array.isArray(request.payload)) return null;

    const { operation, scope, moduleName, modelName, viewName, recordId, dashboardName, customRoute } = request.payload;
    if (typeof moduleName !== "string" || typeof viewName !== "string") return null;
    if (!SAFE_SEGMENT.test(moduleName.trim())) return null;
    if (operation === "refresh") {
        if (typeof modelName !== "string" || !SAFE_SEGMENT.test(modelName.trim())) return null;
        if (scope === "collection" && COLLECTION_VIEWS.includes(viewName)) {
            return { kind: "refresh", request: { moduleName, modelName, viewName: viewName as "list" | "tree" | "kanban" | "card", scope } };
        }
        if (scope === "record" && viewName === "form" && (typeof recordId === "string" || typeof recordId === "number")) {
            const refreshRecordId = String(recordId);
            if (!SAFE_SEGMENT.test(refreshRecordId)) return null;
            return { kind: "refresh", request: { moduleName, modelName, viewName, scope, recordId: refreshRecordId } };
        }
        return null;
    }
    if (operation !== undefined && operation !== "navigate") return null;
    let path = "";
    if (viewName === "dashboard" && typeof dashboardName === "string") {
        path = buildAdminDashboardPath({ moduleName, dashboardName });
    } else if (viewName === "custom" && typeof customRoute === "string") {
        path = buildAdminCustomPath(customRoute);
    } else if (COLLECTION_VIEWS.includes(viewName) && typeof modelName === "string") {
        path = buildAdminModelViewPath({ moduleName, modelName, viewName });
    } else if (viewName === "form" && typeof modelName === "string"
        && SAFE_SEGMENT.test(modelName.trim())
        && (typeof recordId === "string" || typeof recordId === "number")) {
        const recordKey = String(recordId);
        if (!SAFE_SEGMENT.test(recordKey)) return null;
        path = buildAdminRecordFormPath({ moduleName, modelName, recordId: recordKey, viewMode: "view" });
    }
    return path ? { kind: "navigate", path } : null;
}
