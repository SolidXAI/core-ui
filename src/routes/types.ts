import type { ReactNode } from "react";
import type { RouteObject } from "react-router";
import type { SolidRegisteredLayout, SolidLayoutDiscoveryMode } from "./customLayouts";

export type SolidPageMeta = {
  title?: string;
  description?: string;
  titlePrefix?: string;
  titleSuffix?: string;
  manageDocumentMeta?: boolean;
};

export type SolidRouteKey =
  | "error"
  | "notFound"
  | "login"
  | "register"
  | "forgotPassword"
  | "initiateForgotPassword"
  | "initiateForgotPasswordThankYou"
  | "confirmForgotPassword"
  | "resetPassword"
  | "otpVerify"
  | "initiateLogin"
  | "initiateRegister"
  | "initiateGoogleOauth"
  | "initiateFacebookOauth"
  | "initiateMicrosoftOauth"
  | "initiateMicrosoftActiveDirectoryOauth"
  | "sso"
  | "admin"
  | "moduleHome"
  | "list"
  | "tree"
  | "kanban"
  | "card"
  | "dashboard"
  | "form"
  | "settings"
  | "authLayout"
  | "adminLayout"
  | "authGuard"
  | "adminGuard"
  | "studioHome"
  | "landing";

export type SolidRoutesOptions = {
  /** Build-time route selection. Omit to retain the combined application. */
  layoutId?: string;
  layouts?: SolidRegisteredLayout[];
  layoutDiscoveryMode?: SolidLayoutDiscoveryMode;
  extraAuthRoutes?: RouteObject[];
  extraAdminRoutes?: RouteObject[];
  extraRoutes?: RouteObject[];
  elementOverrides?: Partial<Record<SolidRouteKey, ReactNode>>;
};
