/** The names people see for tools and skills. Agents, code and links keep using the technical name. */

/** Words that are not simply written with a capital first letter. */
const SPELLINGS: Record<string, string> = Object.fromEntries([
  "AI", "API", "APIs", "AWS", "CLI", "CRM", "CRUD", "CSS", "CSV", "DB", "ERP", "FTP", "HR", "HTML", "HTTP", "ID", "IDs", "IT", "JSON", "JWT", "LLM", "MCP", "OCR", "PDF", "PR", "QA", "QC",
  "S3", "SDK", "SFTP", "SMS", "SQL", "SSO", "UI", "URL", "URLs", "UX", "XML", "YAML",
  "AgentHub", "GitHub", "GitLab", "GraphQL", "HubSpot", "LinkedIn", "MongoDB", "MSSQL", "MySQL", "OAuth", "OneDrive", "OpenSearch", "PayPal", "PostgreSQL", "SharePoint", "SolidX", "TypeORM", "WhatsApp", "YouTube",
  "solidctl", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "to", "with",
].map((word) => [word.toLowerCase(), word]));

/** A readable name made from a technical one: "search_jira_issues" becomes "Search Jira Issues". */
export function nameFromTechnical(name: string | null | undefined): string {
  const words = String(name ?? "").replace(/([a-z\d])([A-Z])/g, "$1 $2").split(/[\s_-]+/).filter(Boolean);
  return words.map((word, index) => {
    const known = SPELLINGS[word.toLowerCase()];
    const isSmallWord = known === known?.toLowerCase() && known !== "solidctl";
    return known && !(isSmallWord && index === 0) ? known : word[0].toUpperCase() + word.slice(1);
  }).join(" ");
}

type Named = { id?: number; name?: string | null; displayName?: string | null };

/** What to call a tool or skill: the name someone gave it, or else one made from its technical name. */
export const displayNameOf = (item: Named | null | undefined): string => item?.displayName?.trim() || nameFromTechnical(item?.name) || (item?.id ? `#${item.id}` : "");

/** What to save for a typed display name. Null when it is the automatic one, so it keeps following the technical name. */
export function displayNameToSave(typed: string, name: string): string | null {
  const text = typed.trim();
  return text && text !== nameFromTechnical(name) ? text : null;
}

/** Finds text in a display name, a technical name or the description. "search issues" also finds `search_issues`. */
export function displayNameFilters(search: string): object[] {
  const technical = search.trim().replace(/[\s-]+/g, "_");
  return [
    ...["displayName", "name", "description"].map((field) => ({ [field]: { $containsi: search } })),
    ...(technical !== search ? [{ name: { $containsi: technical } }] : []),
    ...(technical !== search && technical.includes("_") ? [{ name: { $containsi: technical.replace(/_/g, "-") } }] : []),
  ];
}
