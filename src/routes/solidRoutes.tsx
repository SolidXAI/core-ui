import { ExternalConnectionOAuthComplete } from "../components/core/extension/solid-core/externalConnections/ExternalConnectionWidgets";
import { lazy, Suspense, type JSX } from "react";
import type { RouteObject } from "react-router";
import { Navigate } from "react-router";
import { AuthGuard } from "./guards/AuthGuard";
import { AdminGuard } from "./guards/AdminGuard";
import { GuestGuard } from "./guards/GuestGuard";
import { AdminLayoutWrapper } from "../layouts/AdminLayoutWrapper";
import { AuthLayoutWrapper } from "../layouts/AuthLayoutWrapper";
import { ErrorPage } from "./pages/ErrorPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { AdminPage } from "./pages/admin/AdminPage";
import { ModuleHomePage } from "./pages/admin/core/ModuleHomePage";
import { ListPage } from "./pages/admin/core/ListPage";
import { KanbanPage } from "./pages/admin/core/KanbanPage";
import { CardPage } from "./pages/admin/core/CardPage";
import { FormPage } from "./pages/admin/core/FormPage";
import { SettingsPage } from "./pages/admin/core/SettingsPage";
import { DashboardPage } from "./pages/admin/core/DashboardPage";
import { DatasourcesPage } from "./pages/admin/core/DatasourcesPage";
import { DatasourceIntrospectionPage } from "./pages/admin/core/DatasourceIntrospectionPage";
import { WorkflowDefinitionEditorPage } from "./pages/admin/core/WorkflowDefinitionEditorPage";
import { AgentToolRegistryEditorPage } from "./pages/admin/core/AgentToolRegistryEditorPage";
import { AgentRegistryEditorPage } from "./pages/admin/core/AgentRegistryEditorPage";
import { AgentJobsInboxPage } from "./pages/admin/core/AgentJobsInboxPage";
import { AgentConfigComparisonPage } from "./pages/admin/core/AgentConfigComparisonPage";
import { WorkflowExecutionDetailPage } from "./pages/admin/core/WorkflowExecutionDetailPage";
import { MediaUploadPage } from "./pages/admin/core/MediaUploadPage";
import { ArchivedChatterMessagesPage } from "./pages/admin/core/ArchivedChatterMessagesPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { InitiateForgotPasswordPage } from "./pages/auth/InitiateForgotPasswordPage";
import { InitiateForgotPasswordThankYouPage } from "./pages/auth/InitiateForgotPasswordThankYouPage";
import { ConfirmForgotPasswordPage } from "./pages/auth/ConfirmForgotPasswordPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { InitiateLoginPage } from "./pages/auth/InitiateLoginPage";
import { InitiateRegisterPage } from "./pages/auth/InitiateRegisterPage";
import { InitiateGoogleOauthPage } from "./pages/auth/InitiateGoogleOauthPage";
import { InitiateFacebookOauthPage } from "./pages/auth/InitiateFacebookOauthPage";
import { InitiateMicrosoftOauthPage } from "./pages/auth/InitiateMicrosoftOauthPage";
import { InitiateMicrosoftActiveDirectoryOauthPage } from "./pages/auth/InitiateMicrosoftActiveDirectoryOauthPage";
import { SsoPage } from "./pages/auth/SsoPage";
import type { SolidRoutesOptions, SolidRouteKey } from "./types";
import { TreePage } from "./pages/admin/core/TreePage";
import { StudioHomePage } from "./pages/studio/StudioHomePage";
import { StudioLandingPage } from "./pages/studio/StudioLandingPage";
import { _solidRegisterExtraRoutes } from "./SolidLayoutRegistry";
import { SolidRouteMetadataBoundary } from "./SolidRouteMetadataBoundary";
import { AgentEmbedPage } from "./pages/embed/AgentEmbedPage";
import { AdminEmbedPage } from "./pages/embed/AdminEmbedPage";
import { validateSolidLayouts } from "./customLayouts";
import { LayoutNotFoundPage } from "./pages/LayoutNotFoundPage";

const AgentDashboardPage = lazy(() => import("./pages/admin/core/agent-dashboard/AgentDashboardPage"));
const ExternalConnectionActivityPage = lazy(() => import("./pages/admin/core/external-connections/ExternalConnectionActivityPage"));
const ExternalConnectionsHub = lazy(() => import("./pages/admin/core/external-connections/ExternalConnectionsPage").then(m => ({ default: m.ExternalConnectionsHub })));
const ExternalConnectionEditor = lazy(() => import("./pages/admin/core/external-connections/ExternalConnectionsPage").then(m => ({ default: m.ExternalConnectionEditor })));
const AgentsHubPage = lazy(() => import("./pages/admin/core/agent-hub/AgentsHubPage"));
const AgentProposalPage = lazy(() => import("./pages/admin/core/agent-hub/AgentProposalPage"));
const ToolsHubPage = lazy(() => import("./pages/admin/core/agent-hub/ToolsHubPage"));
const ToolGroupPage = lazy(() => import("./pages/admin/core/agent-hub/ToolGroupPage"));
const ToolProposalPage = lazy(() => import("./pages/admin/core/agent-hub/ToolProposalPage"));
const SkillsHubPage = lazy(() => import("./pages/admin/core/agent-hub/SkillsHubPage"));
const SkillPage = lazy(() => import("./pages/admin/core/agent-hub/SkillPage"));
const AgentProvidersPage = lazy(() => import("./pages/admin/core/agent-providers/AgentProvidersPage"));

export function getSolidRoutes(options: SolidRoutesOptions = {}): RouteObject[] {
  const {
    extraAuthRoutes = [],
    extraAdminRoutes = [],
    extraRoutes = [],
    elementOverrides = {},
    layouts = [],
    layoutDiscoveryMode = "mixed",
    layoutId,
  } = options;

  if (layoutId !== undefined && layoutId !== "") {
    const selected = layouts.find((layout) => layout.id === layoutId);
    if (!selected) {
      throw new Error(`Unknown Solid UI layout "${layoutId}". Available layouts: ${layouts.map((layout) => layout.id).join(", ") || "none"}`);
    }
    if (layouts.filter((layout) => layout.id === layoutId).length !== 1) {
      throw new Error(`Duplicate Solid UI layout id "${layoutId}"`);
    }
    validateSolidLayouts([selected]);
    _solidRegisterExtraRoutes([], [selected], "explicit");
    return [
      ...(selected.entryPath === "/" ? [] : [{ path: "/", index: true as const, element: <Navigate to={selected.entryPath} replace /> }]),
      selected.route,
      { path: "*", element: <LayoutNotFoundPage /> },
    ];
  }

  // Auto-register layout routes so StudioLandingPage can discover them
  // without any changes in the consuming project.
  validateSolidLayouts(layouts, extraRoutes);
  _solidRegisterExtraRoutes(extraRoutes, layouts, layoutDiscoveryMode);

  const pick = (key: SolidRouteKey, fallback: JSX.Element) =>
    (elementOverrides[key] as JSX.Element) || fallback;

  const authChildren: RouteObject[] = [
    // Password based login, Passwordless login initiate otp
    { path: "/auth/login", element: pick("login", <LoginPage />), handle: { title: "Login", manageDocumentMeta: true } },
    // Password based registration, Passwordless registration initiate otp
    { path: "/auth/register", element: pick("register", <RegisterPage />), handle: { title: "Register", manageDocumentMeta: true } },
    // Passwordless login confirm otp
    { path: "/auth/initiate-login", element: pick("initiateLogin", <InitiateLoginPage />), handle: { title: "Verify Login", manageDocumentMeta: true } },
    // Passwordless registration confirm otp
    { path: "/auth/initiate-register", element: pick("initiateRegister", <InitiateRegisterPage />), handle: { title: "Verify Registration", manageDocumentMeta: true } },

    // Forgot password flow
    { path: "/auth/forgot-password", element: pick("forgotPassword", <ForgotPasswordPage />), handle: { title: "Forgot Password", manageDocumentMeta: true } },
    { path: "/auth/initiate-forgot-password", element: pick("initiateForgotPassword", <InitiateForgotPasswordPage />), handle: { title: "Send Reset Code", manageDocumentMeta: true } },
    { path: "/auth/initiate-forgot-password-thank-you", element: pick("initiateForgotPasswordThankYou", <InitiateForgotPasswordThankYouPage />), handle: { title: "Check Your Email", manageDocumentMeta: true } },
    { path: "/auth/confirm-forgot-password", element: pick("confirmForgotPassword", <ConfirmForgotPasswordPage />), handle: { title: "Confirm Reset Code", manageDocumentMeta: true } },

    // ??? not used ???
    { path: "/auth/reset-password", element: pick("resetPassword", <ResetPasswordPage />), handle: { title: "Reset Password", manageDocumentMeta: true } },

    { path: "/auth/initiate-google-oauth", element: pick("initiateGoogleOauth", <InitiateGoogleOauthPage />), handle: { title: "Google Sign In", manageDocumentMeta: true } },
    { path: "/auth/initiate-facebook-oauth", element: pick("initiateFacebookOauth", <InitiateFacebookOauthPage />), handle: { title: "Facebook Sign In", manageDocumentMeta: true } },
    { path: "/auth/initiate-microsoft-oauth", element: pick("initiateMicrosoftOauth", <InitiateMicrosoftOauthPage />), handle: { title: "Microsoft Sign In", manageDocumentMeta: true } },
    { path: "/auth/initiate-microsoft-active-directory-oauth", element: pick("initiateMicrosoftActiveDirectoryOauth", <InitiateMicrosoftActiveDirectoryOauthPage />), handle: { title: "Microsoft Active Directory Sign In", manageDocumentMeta: true } },
    { path: "/auth/sso", element: pick("sso", <SsoPage />), handle: { title: "Single Sign-On", manageDocumentMeta: true } },
    ...extraAuthRoutes,
  ];

  const adminChildren: RouteObject[] = [
    { path: "/admin/core/solid-core/external-connection-provider/hub", element: <Suspense fallback="Loading providers…"><ExternalConnectionsHub key="provider" kind="provider" /></Suspense>, handle: { title: "Connection Providers", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/external-connection-provider/editor/:id", element: <Suspense fallback="Loading provider…"><ExternalConnectionEditor kind="provider" /></Suspense>, handle: { title: "Connection Provider", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/external-connection/hub", element: <Suspense fallback="Loading connections…"><ExternalConnectionsHub key="connection" kind="connection" /></Suspense>, handle: { title: "Connections", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/external-connection/editor/:id", element: <Suspense fallback="Loading connection…"><ExternalConnectionEditor kind="connection" /></Suspense>, handle: { title: "External Connection", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/external-connection-activity/hub", element: <Suspense fallback="Loading activity…"><ExternalConnectionActivityPage /></Suspense>, handle: { title: "External Connection Activity", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/external-connection/oauth-complete", element: <ExternalConnectionOAuthComplete />, handle: { title: "External connection", manageDocumentMeta: true } },
    { path: "/admin", element: pick("admin", <AdminPage />), handle: { title: "Admin", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/home", element: pick("moduleHome", <ModuleHomePage />), handle: { title: "Module Home", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/workflow-execution/detail/:id", element: <WorkflowExecutionDetailPage />, handle: { title: "Workflow Execution Detail", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/:modelName/list", element: pick("list", <ListPage />), handle: { title: "List", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/:modelName/tree", element: pick("tree", <TreePage />), handle: { title: "Tree", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/:modelName/kanban", element: pick("kanban", <KanbanPage />), handle: { title: "Kanban", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/:modelName/card", element: pick("card", <CardPage />), handle: { title: "Card", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/dashboard/:dashboardName", element: pick("dashboard", <DashboardPage />), handle: { title: "Dashboard", manageDocumentMeta: true } },
    { path: "/admin/core/:moduleName/:modelName/form/:id", element: pick("form", <FormPage />), handle: { title: "Form", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/media/upload", element: <MediaUploadPage />, handle: { title: "Upload Media", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/chatter/archived", element: <ArchivedChatterMessagesPage />, handle: { title: "Archived Messages", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/workflow-definition/editor/:id", element: <WorkflowDefinitionEditorPage />, handle: { title: "Workflow Definition Editor", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-skill-registry/hub", element: <Suspense fallback="Loading skills…"><SkillsHubPage /></Suspense>, handle: { title: "Skills", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-skill-registry/editor/:id", element: <Suspense fallback="Loading…"><SkillPage /></Suspense>, handle: { title: "Skill", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-tool-registry/editor/:id", element: <AgentToolRegistryEditorPage />, handle: { title: "Agent Tool Registry Editor", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-tool-group/hub", element: <Suspense fallback="Loading tool groups…"><ToolsHubPage /></Suspense>, handle: { title: "Tool groups", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-tool-group/propose/:id", element: <Suspense fallback="Loading…"><ToolGroupPage /></Suspense>, handle: { title: "Tool group", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-tool-registry/propose/:id", element: <Suspense fallback="Loading…"><ToolProposalPage /></Suspense>, handle: { title: "New tool", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-registry/editor/:id", element: <AgentRegistryEditorPage />, handle: { title: "Agent Registry Editor", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-registry/hub", element: <Suspense fallback="Loading agents…"><AgentsHubPage /></Suspense>, handle: { title: "Agents", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-registry/propose/:id", element: <Suspense fallback="Loading…"><AgentProposalPage /></Suspense>, handle: { title: "New agent", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent/dashboard", element: <Suspense fallback="Loading agent analytics…"><AgentDashboardPage /></Suspense>, handle: { title: "Agent dashboard", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent/providers", element: <Suspense fallback="Loading providers…"><AgentProvidersPage /></Suspense>, handle: { title: "Agent providers", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-session/inbox", element: <AgentJobsInboxPage />, handle: { title: "Jobs inbox", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/agent-registry/editor/compare-config", element: <AgentConfigComparisonPage />, handle: { title: "Compare Agent Config Versions", manageDocumentMeta: true } },
    { path: "/admin/core/settings", element: pick("settings", <SettingsPage />), handle: { title: "Settings", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/datasources", element: <DatasourcesPage />, handle: { title: "Datasources", manageDocumentMeta: true } },
    { path: "/admin/core/solid-core/modules/:moduleId/datasource-introspection", element: <DatasourceIntrospectionPage />, handle: { title: "Datasource Introspection", manageDocumentMeta: true } },
    ...extraAdminRoutes,
  ];

  return [
    { path: "/embed/agent/:agentId", element: <AgentEmbedPage /> },
    { path: "/embed/admin", element: <AdminEmbedPage routes={adminChildren} authGuard={elementOverrides.authGuard} /> },
    { path: "/error", element: pick("error", <ErrorPage />) },
    { path: "/not-found", element: pick("notFound", <NotFoundPage />) },
    {
      element: <GuestGuard />,
      children: [
        {
          element: pick("authLayout", <AuthLayoutWrapper />),
          children: [
            {
              element: <SolidRouteMetadataBoundary routes={authChildren} />,
              handle: { title: "Auth", description: "Authentication pages", manageDocumentMeta: true },
              children: authChildren,
            },
          ],
        },
      ],
    },
    {
      element: pick("authGuard", <AuthGuard />),
      children: [
        {
          element: pick("adminLayout", <AdminLayoutWrapper />),
          children: [
            {
              element: <SolidRouteMetadataBoundary routes={adminChildren} />,
              handle: { title: "Admin", description: "Administration pages", manageDocumentMeta: true },
              children: adminChildren,
            },
          ],
        },
        {
          element: pick("adminGuard", <AdminGuard />),
          children: [
            { path: "/studio", element: pick("studioHome", <StudioHomePage />), handle: { title: "Studio", manageDocumentMeta: true } },
            { path: "/landing", element: pick("landing", <StudioLandingPage />), handle: { title: "Landing", manageDocumentMeta: true } },
          ],
        },
      ],
    },
    ...layouts.map((layout) => layout.route),
    ...extraRoutes,
    { path: "/", element: <Navigate to="/auth/login" replace /> },
    { path: "*", element: <Navigate to="/not-found" replace /> },
  ];
}
