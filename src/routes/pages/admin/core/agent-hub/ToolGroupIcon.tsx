import React from "react";
import { SolidMaterialSymbol } from "../../../../../components/common/SolidMaterialSymbol";
import { curatedLogo } from "./curatedLogos";
import { groupImages, type ToolGroupRecord } from "./toolsHubData";

/** A tool group's image, the logo of a well-known service, or its icon when it has none or the image cannot be loaded. `imageUrl` shows another image, or none when null. */
export function ToolGroupIcon({ group, large = false, imageUrl = groupImages(group)[0]?.url ?? curatedLogo(group.name) }: { group: Pick<ToolGroupRecord, "name" | "iconName" | "_media">; large?: boolean; imageUrl?: string | null }) {
  const [failedUrl, setFailedUrl] = React.useState("");
  return <span className={`agent-hub__icon-tile${large ? " agent-hub__icon-tile--lg" : ""}`} aria-hidden="true">
    {imageUrl && imageUrl !== failedUrl ? <img className="tool-group__image" src={imageUrl} alt="" onError={() => setFailedUrl(imageUrl)} />
      : <SolidMaterialSymbol name={group.iconName?.trim() || "handyman"} size={large ? 22 : 18} />}
  </span>;
}
