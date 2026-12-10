# SBOM remediation, Release 2 (Kotak report SNK-IN-2026-00144)

Fixed-in versions come from OSV (`api.osv.dev`, queried with the exact SBOM version, 2026-12-10). Target = highest `fixed` across all advisories of the package, then bumped to the latest clean version in that line (checked against OSV).

## Step 0 results

| package | SBOM version | advisory IDs | fixed-in | target version | major bump? | where fixed |
|---|---|---|---|---|---|---|
| axios | 1.18.0 | GHSA-3pq3-5fj3-cg6v, 44g4-m2mj-wpvx, 4hqw-qxg8-jxx2, 542g-h47m-68v8, 9fr6-4gfg-395g, c29m-xwm3-cm6r, j8rh-479h-cp32, m8m8-qj5v-23w3, mghh-pgcx-3jjj, r4gj-5m52-g5wh, vh66-26gq-q6x8, x97p-jq2g-jp4f | 1.20.0 | ^1.22.0 | no | core-ui dep, template dep |
| follow-redirects | 1.16.0 | GHSA-8r9p-f939-6h3c, q3jh-wrc6-jgq8, mrwp-f3q8-3g9p | 1.16.2 | 1.16.3 (via axios 1.22) | no | transitive (axios) |
| react-router | 7.18.0 | GHSA-2rq8-3rm6-2w8f, 7m2v-44vx-v55w, 8wpx-2pj4-ggvx, mjj8-rxh9-q8f5, qhgm-jj2j-75wj, qwww-vcr4-c8h2, x8j4-g9rr-8j87 | 7.18.5 (7.x line) | react-router-dom ^7.18.7 | no | core-ui dep, template dep |
| qs | 6.15.2 | GHSA-4mjr-xmp4-gh2g, 6pq8-jhm2-2vcw, x5fp-wj9c-mxmx | 6.16.1 | ^6.17.2 | no | core-ui dep |
| dompurify | 3.2.7 / 3.4.17 | 24 advisories (highest GHSA-hrxw-jjj6-2g2j, High); GHSA-x4vx-rjvf-j5p4 (Low, CVE-2026-65901) lists no fixed version but OSV reports 3.5.1 clean | 3.5.0 | ^3.5.1 | no | core-ui dep; template override ^3.5.1 (monaco-editor's nested copy) |
| echarts | 5.6.0 | GHSA-fgmj-fm8m-jvvx | 6.1.0 (major only) | ^6.1.0 (+ echarts-for-react ^3.1.0) | yes | core-ui dep (after STOP review, see below) |
| quill | 2.0.3 | GHSA-v3m3-f69x-jf25 (CVE-2025-15056, Low) | none | unchanged | n/a | accepted risk, mitigated |
| prismjs | 1.27.0 | GHSA-x7hr-w5r2-h6wg | 1.30.0 | 1.30.0 via react-syntax-highlighter ^16.1.2 (refractor 5) | rsh 15 -> 16 | core-ui dep |
| vite | 7.3.5 | GHSA-587h-7wmj-h5pm, 698v-4r3x-3vcv, 9jrq-w75r-8gcw, r825-w8mm-5pxw, rq7h-c2jc-7f22 | 7.3.7 | ^7.3.8 | no | template dep |
| esbuild | 0.27.7 | GHSA-g7r4-m6w7-qqqr | 0.28.1 | 0.28.2 (via vite 7.3.8) | no (0.x minor, resolved natively) | resolves natively, no override needed |
| terser | 5.48.0 | GHSA-6jpm-p5cq-9q44 | 5.51.3 | 5.51.4 | no | resolves natively |
| postcss | 8.5.15 | GHSA-r28c-9q8g-f849, fxqj-rqcc-2cmp | 8.5.23 | ^8.5.34 | no | core-ui devDep, template devDep |
| nanoid | 3.3.15 | GHSA-28wg-ghj8-5hjv, 2v37-7h3g-55p8 | 3.3.18 | 3.3.20 | no | resolves natively (postcss) |
| source-map-js | 1.2.1 | GHSA-68fv-2mgg-jv7q | 1.2.2 | 1.3.0 | no | resolves natively |
| postcss-selector-parser | 6.1.4 | GHSA-rj75-hqrm-r3gf | 6.1.5 | 6.1.6 | no | resolves natively (tailwind 3) |
| immutable | 5.1.6 | GHSA-v56q-mh7h-f735, xvcm-6775-5m9r | 5.1.8 | 5.2.1 | no | resolves natively (sass ^1.109) |
| js-yaml | 4.2.0 | GHSA-2883-xcg3-v3hh, 52cp-r559-cp3m, 5p4m-2wfm-xmqj | 4.3.2 | 4.3.3 | no | resolves natively (eslint 9.39.5) |
| minimatch | 3.1.5 (clean) / 10.2.5 | GHSA-c859-jr93-m5j4, g3hv-75wg-m249 (10.x) | 11.0.8 | 11.0.12 (typescript-estree now resolves it natively) | transitive major, no parent conflict | resolves natively |
| brace-expansion | 1.1.15 / 5.0.6 | six advisories, highest GHSA-q2hr-2g5m-vwhr | 1.1.21 / 5.0.12 | 1.1.22 / 5.1.4 | no | resolves natively |
| cross-spawn | 7.0.6 | GHSA-ghv9-86vm-4v8m (Critical), m6qr-m48x-3xhh, w3gc-668g-rf8f | 7.1.1 | 7.1.2 | no | resolves natively (eslint) |
| zod | 4.4.3 | GHSA-mrhx-c7xc-m3w5 | 4.6.6 | 4.6.7 | no | resolves natively |

Because a fresh `npm install` resolves all of the "resolves natively" rows to patched versions once the direct bumps are in, only one `overrides` entry was needed in the template (`dompurify: ^3.5.1`, for monaco-editor's nested copy). Pinning the others is optional defence for clients that keep an old lockfile; the upgrade note tells them to delete it.

## New finding not in the SBOM table

- glob 7.2.3 (GHSA-c6wh-w8c3-cv3g, Moderate, fixed 14.0.6) came from the template's `copyfiles` devDependency (pins glob 7; glob 14 is a different API major). Resolved by dropping `copyfiles` and making `sync-themes` a `node -e fs.cpSync(...)` call (same output: `public/themes/**`).
- core-ui's own lockfile pinned old lodash-es, mdast-util-to-hast, protocol-buffers-schema and ajv; refreshed with `npm audit fix` (lockfile only).

## Exception register

| package | advisory | why open | mitigation |
|---|---|---|---|
| quill 2.0.3 | GHSA-v3m3-f69x-jf25 / CVE-2025-15056 (Low, XSS via HTML export) | no upstream fix, 2.0.3 is latest | Every place that renders Quill HTML goes through `DOMPurify.sanitize` (SolidRichTextField read-only view, SolidChatterCustomMessage). The editor's `quill.root.innerHTML` output is stored, never rendered unsanitized. SolidPasswordHelperText was rendering admin HTML unsanitized and is now sanitized. |

## echarts 6 upgrade (GHSA-fgmj-fm8m-jvvx)

The advisory is limited to the built-in tooltip of the **Lines** series (raw `series.data[i].name` reaches `innerHTML` when no custom `tooltip.formatter` is set). core-ui was not exploitable on 5.6.0: `echartsOptionMapper.ts` only emits pie, line and bar series, and `QueueSlaHeatmapWidget.tsx` uses a custom tooltip formatter that passes every value through `escapeHtml`. It was upgraded anyway so version-based scanners report it clean.

- `echarts` ^5.6.0 → ^6.1.0; `echarts-for-react` ^3.0.2 → ^3.1.0 (its peer range already includes `echarts ^6`).
- `EChartsOption` typing in the mapper compiles unchanged.
- `grid.containLabel` (mapper, heatmap) is still honoured in v6: the full `echarts` bundle registers `LegacyGridContainLabel`. The mapper sets `legend.top: 0` explicitly, so the v6 legend default does not move it. The v6 default theme changes the palette (visual only).

## Verification evidence

### core-ui: `npm run clean && npm ci && npm run build` (0 TS errors), `npm audit --omit=dev` after all commits

```
quill    =2.0.3   Low       GHSA-v3m3-f69x-jf25  (no fix)
1 low severity vulnerability
```

Before this work (after Release 1 lockfile, same command) the report listed 6 vulnerabilities (ajv, echarts, lodash-es high, mdast-util-to-hast, protocol-buffers-schema, quill).

### solid-ui test bed (`rm -rf node_modules package-lock.json && npm install`, packed core-ui 0.1.24-beta.2)

- `npm run build`: passes.
- `npm run lint`: fails with 349 pre-existing errors in app source and vite.config.ts (identical class of failures on the pre-change template, 2 in vite.config.ts); not caused by this change and app source was not modified.
- `npm audit` (dev deps included): quill only (reported twice: quill itself and @solidxai/core-ui as its parent). echarts resolves to 6.1.0, dompurify to a single 3.5.1 copy (monaco-editor's nested copy forced up by the template's `^3.5.1` override).
- `npm ls react@16 react-router@5 chart.js@2 moment mongoose node-fetch@1 prismjs@1.27.0`: empty.
- SBOM: `sbom-release-2.json` generated with `@cyclonedx/cyclonedx-npm` (not committed; ~1.1 MB).
- ui-template with packed core-ui: build passes; `npm audit` shows the quill finding only (it was 25 vulnerabilities, incl. 4 critical, against the registry core-ui 0.1.23 lock before the new core-ui is published).
