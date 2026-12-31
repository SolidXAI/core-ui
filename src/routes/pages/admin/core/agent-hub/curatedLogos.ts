/**
 * Logos of the built-in tool groups, by group name. An image uploaded for a group is shown instead.
 * These are drawn by hand as stand-ins: replace them with the official artwork before a public release.
 */
const LOGOS: Record<string, string> = {
  gmail: '<path fill="#4285f4" d="M4 39h7V21L2 14v22a3 3 0 0 0 2 3z"/><path fill="#34a853" d="M37 39h7a3 3 0 0 0 2-3V14l-9 7z"/><path fill="#fbbc04" d="M37 10v11l9-7v-3c0-4-4-6-7-4z"/><path fill="#ea4335" d="M11 21V10l13 10 13-10v11L24 31z"/><path fill="#c5221f" d="M2 11v3l9 7V10L9 8C6 6 2 8 2 11z"/>',
  google_drive: '<path fill="#0066da" d="M7 38l4 7 9-15H2c0 1 0 2 1 3z"/><path fill="#00ac47" d="M24 18L15 3c-1 1-2 1-2 2L3 27c-1 1-1 2-1 3h18z"/><path fill="#ea4335" d="M37 45c1-1 2-1 2-2l6-10c1-1 1-2 1-3H28l4 8z"/><path fill="#00832d" d="M24 18l9-15c-1-1-2-1-3-1H18c-1 0-2 0-3 1z"/><path fill="#2684fc" d="M28 30H20l-9 15c1 1 2 1 3 1h20c1 0 2 0 3-1z"/><path fill="#ffba00" d="M37 17l-2-12c-1-1-1-2-2-2l-9 15 4 12h18c0-1 0-2-1-3z"/>',
  google_calendar: '<rect x="5" y="5" width="38" height="38" rx="4" fill="#fff"/><path fill="#4285f4" d="M5 9a4 4 0 0 1 4-4h26v8H13v22H5z"/><path fill="#fbbc04" d="M35 13h8v22h-8z"/><path fill="#34a853" d="M13 35h22v8H13z"/><path fill="#1967d2" d="M35 5h4a4 4 0 0 1 4 4v4h-8z"/><path fill="#188038" d="M5 35h8v8H9a4 4 0 0 1-4-4z"/><path fill="#ea4335" d="M35 35h8l-8 8z"/><text x="24" y="30" font-family="Arial" font-weight="700" font-size="16" text-anchor="middle" fill="#4285f4">31</text>',
  google_sheets: '<path fill="#0f9d58" d="M10 5a3 3 0 0 1 3-3h17l10 10v31a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z"/><path fill="#87ceac" d="M30 2l10 10H30z"/><path fill="#fff" d="M16 21h18v16H16zm3 3v3h4.500v-3zm7.500 0v3H31v-3zM19 30v4h4.500v-4zm7.500 0v4H31v-4z" fill-rule="evenodd"/>',
  slack: '<rect x="4" y="17" width="20" height="7" rx="3.5" fill="#36c5f0"/><rect x="17" y="4" width="7" height="7" rx="3.5" fill="#36c5f0"/><rect x="26" y="4" width="7" height="20" rx="3.5" fill="#2eb67d"/><rect x="37" y="17" width="7" height="7" rx="3.5" fill="#2eb67d"/><rect x="26" y="26" width="20" height="7" rx="3.5" fill="#ecb22e"/><rect x="26" y="37" width="7" height="7" rx="3.5" fill="#ecb22e"/><rect x="17" y="26" width="7" height="20" rx="3.5" fill="#e01e5a"/><rect x="4" y="26" width="7" height="7" rx="3.5" fill="#e01e5a"/>',
  notion: '<rect x="6" y="5" width="36" height="38" rx="5" fill="#fff" stroke="#111" stroke-width="3"/><path d="M16 34V15l16 19V15" fill="none" stroke="#111" stroke-width="4"/>',
};

export function curatedLogo(name: string | undefined): string | null {
  const body = name && Object.hasOwn(LOGOS, name) ? LOGOS[name] : "";
  return body ? `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${body}</svg>`)}` : null;
}
