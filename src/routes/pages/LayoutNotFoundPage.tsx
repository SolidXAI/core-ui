/** No links or redirects to experiences excluded from a targeted build. */
export function LayoutNotFoundPage() {
  return (
    <main aria-labelledby="layout-not-found-title" style={{ padding: "3rem", textAlign: "center" }}>
      <h1 id="layout-not-found-title">404 — Page not found</h1>
      <p>The requested page is not available in this application.</p>
    </main>
  );
}
