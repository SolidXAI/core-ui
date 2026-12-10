# Verifying the SBOM security releases (Release 1 and Release 2)

This is the regression check for the two Kotak SBOM remediation releases (report SNK-IN-2026-00144). Run it before cutting each beta, and again on the published betas before giving Mswipe the upgrade note. It answers two questions:

1. **Are the vulnerabilities gone?** Section A checks the installed tree.
2. **Did anything break?** Sections B to E check the build, the automated suite, the affected screens and a fresh app.

| Release | core-ui branch | What changed | Main regression risk |
|---|---|---|---|
| 1 | `kotak-sbom-remediation-release-1` | Removed 17 unused deps (mdbreact, mongoose, jspdf, moment, uuid, xlsx, cloudinary, nodemailer, stripe, faker, …), handlebars ^4.7.10, moment → dayjs in `calculateDaysOfStay`, deleted dead `CustomPagination` | An app that imported a removed package through core-ui no longer builds. Handlebars-based relation filters. |
| 2 | `kotak-sbom-remediation-release-2` (core-ui and solidctl) | axios, qs, dompurify, react-router-dom, react-syntax-highlighter 16, echarts 6, chart.js 4.6, rich-text sanitizing, ui-template toolchain and `overrides`, new `sync-themes` script | Dashboard charts (echarts 6), markdown code blocks, sanitized HTML losing formatting, list filters, routing |

Use the **solid-library-management** project as the test bed. Every step has a pass condition; record results in the sign-off table at the end.

## Setup

Build what you are testing: the local branches before a release, the published betas after.

```bash
# Local branches: build and pack core-ui, then point the test bed at the tgz
cd /Users/ll/projects/core-ui && npm run clean && npm ci && npm run build && npm pack
cp solidxai-core-ui-*.tgz /Users/ll/projects/solid-library-management/solid-ui/local_packages/
#   ...or use: cd /Users/ll/projects/solid-library-management && solidctl local-upgrade --ui

# Always do a fresh install so the lockfile can't hide an old version
cd /Users/ll/projects/solid-library-management/solid-ui
rm -rf node_modules package-lock.json && npm install
```

To verify only Release 1, check out `kotak-sbom-remediation-release-1` in core-ui and skip the Release 2 rows below.

## A. Dependency and CVE checks (automated, about 1 minute)

```bash
cd /Users/ll/projects/core-ui
node docs/security/verify-security-release.mjs ../solid-library-management/solid-ui
```

The script [`verify-security-release.mjs`](verify-security-release.mjs) checks the installed tree, not package.json ranges:

1. **Release 1 removals.** None of the removed packages is installed anywhere in the tree.
2. **Fixed-in versions.** Every copy of each flagged package is at or above its fixed-in version. This covers the 7 components in Kotak's mail (react 16, react-router 5, @material-ui, chart.js 2, moment, mongoose, node-fetch 1) and every row of the Release 2 step 0 table.
3. **npm audit**, dev deps included as in the SBOM. The only accepted finding is quill (Low, no upstream fix).
4. **Themes.** `public/themes` was filled by the postinstall `sync-themes` step.
5. **App imports.** The app's `src` does not import any package core-ui stopped providing in Release 1 without declaring it in its own package.json.

**Pass:** it prints `All checks passed` and exits 0. Lines marked `info` need a look but don't fail the run.

**Run it on Mswipe's app too** (their repo, after they upgrade): check 5 is the one most likely to catch a real break for them.

**Self-test:** the script has been run against the pre-release tree (the template lockfile that still resolves core-ui 0.1.23). It flagged every Release 1 component and every Release 2 CVE, so a pass means something.

## B. Builds

| # | Command | Pass |
|---|---|---|
| B1 | `cd core-ui && npm run clean && npm ci && npm run build` | 0 TypeScript errors |
| B2 | `cd core-ui && npm audit --omit=dev` | quill only |
| B3 | `cd solid-library-management/solid-ui && npm run build` | builds; the chunk-size warning is pre-existing |
| B4 | `cd solid-library-management/solid-ui && npm run lint` | no new errors compared with `dev`. 349 errors already existed before these releases, so compare counts: `npm run lint 2>&1 \| tail -1` on both branches |
| B5 | `cd solid-library-management/solid-api && npm run build` | builds (core is unchanged; this proves the test bed is healthy) |

## C. Automated regression suite (about 30 minutes each)

This is the release validation suite the `oswald-solidx-release` skill runs: Test Hub scenarios against solid-library-management with local core and core-ui.

```bash
export SOLID_UI_PATH=/Users/ll/projects/core-ui SOLID_CORE_MODULE_PATH=/Users/ll/projects/core \
       SOLID_CODE_BUILDER_PATH=/Users/ll/projects/code-builder \
       SOLIDX_RELEASE_TEST_CONSUMING_PRJ_PATH=/Users/ll/projects/solid-library-management
cd /Users/ll/projects/core-ui && solidctl release --preid=beta --tests-only --headless
cd /Users/ll/projects/core    && solidctl release --preid=beta --tests-only
```

You can also ask Claude to run `/oswald-solidx-release beta ui core` without `release`; it runs the same validation and publishes nothing.

- Ports 8080 and 5173 must be free.
- If you cancel a run, run `solidctl test data --teardown` in solid-library-management.

**Pass:** each run ends with `Release validation completed successfully (--tests-only)` and has no `FAILED` scenario lines. If a scenario fails, rerun it on `dev` before blaming these releases, so you can tell a flaky test from a regression.

## D. Targeted manual checks (about 45 minutes)

The suite in C covers the general flows. These checks cover the specific code paths the releases touched, plus a few malicious inputs to confirm the security fixes work.

Start the test bed:
- solid-api: `npm run start:dev` (or `solidctl start`)
- solid-ui: `npm run dev`

Keep the browser console open. Any new red error is a failure.

### D1. Release 1

| # | Area (library) | Steps | Pass |
|---|---|---|---|
| D1.1 | Many-to-one / many-to-many relation filters (handlebars) | Open a form whose relation field has a `fixedFilter` that references another field, e.g. `{{ formik.values.x }}`. In the library app, use a relation dropdown that depends on another field. Change the parent field, then open the dropdown. | The options are filtered by the new value. No "Handlebars" errors in the console. |
| D1.2 | Custom HTML form widget (handlebars) | Open a form layout that uses the `CustomHtml` widget with `{{field}}` placeholders. | The placeholders are filled with record values. |
| D1.3 | `calculateDaysOfStay` (moment → dayjs) | Library function only, no screen uses it. Already checked: same results as moment, including partial days (2026-03-28 10:00 → 03-30 09:00 = 2) and across a year end. To recheck: `cd core-ui && node -e 'const d=require("dayjs");console.log(d("2026-01-03").diff(d("2026-01-01"),"days")+1)'` should print `3`. | `3` |
| D1.4 | Pagination (CustomPagination deleted) | Open any list view with more than one page and page forwards and back. | Paging works. The list view paginates in `SolidDataTable`; the deleted component was fully commented out, so this is a sanity check only. |
| D1.5 | Removed packages | Covered by check 5 of the script in A. For extensions or modules outside `src`, also run `grep -rEn "from ['\"](moment\|uuid\|html2canvas\|jspdf\|xlsx\|bcryptjs)" <app>` | No hits, or the app declares the package itself |

### D2. Release 2

| # | Area (library) | Steps | Pass |
|---|---|---|---|
| D2.1 | Login and token refresh (axios) | Log out and back in. Leave the tab idle past the access-token lifetime (or delete the access token in devtools → Application), then click around. | The session continues through a silent refresh; you are not logged out unexpectedly. Network tab: the refresh call returns 200 and the failed request is retried. |
| D2.2 | API errors (axios) | Trigger a validation error, e.g. save a form with a required field empty, and open a record you can't access. | Error toasts show the server message, as before. |
| D2.3 | List views (qs) | On a list: apply 2 or more filters, use search, sort by a column, change the page size, use a saved filter, then reload the page. | The results match the filters. After the reload the URL query restores the same state. A filter with a long `$in` list (select 25 or more values in a multi-select filter) still works. |
| D2.4 | Routing (react-router) | Use menu navigation, open a record and press browser back/forward. Paste a deep link to a record's form into a new tab. Open an unknown URL. | The correct pages load, back/forward keep their state, the deep link opens after login, and the unknown URL shows the 404 / redirect page as before. |
| D2.5 | Rich text, read-only (dompurify + quill) | Open a record with a rich-text field: headings, bold, lists, links, a table if supported, an image. | Formatting looks the same as on `dev`. Links still work. |
| D2.6 | Rich text, XSS (quill mitigation) | In a rich-text field, use the source/HTML mode or the API to save `<img src=x onerror=alert(1)>` and `<a href="javascript:alert(1)">x</a>`, then view the record read-only. | No alert appears. The image is shown broken or removed, and the link has no `javascript:` href. |
| D2.7 | Chatter (dompurify + markdown) | Post a chatter message with formatting, a link and a code block. Also post `<img src=x onerror=alert(1)>`. | The formatting renders, with syntax highlighting in code blocks. No alert. |
| D2.8 | Password helper text (newly sanitized) | Open Register and Account settings → Change password. | The password-rules helper text renders with its formatting (lists or bold). |
| D2.9 | Markdown viewer (react-syntax-highlighter 16) | Open an AI interaction record (message and metadata widgets) and a workflow node's docs panel, with fenced code blocks in json, ts, bash, and one with no language. | Code is highlighted with the dark theme. A block with no language shows as plain text. No console errors about refractor or language registration. |
| D2.10 | Dashboards (echarts 6) | Open each dashboard with pie/donut, line and bar widgets. Hover the points. Resize the window to mobile width. | Charts render. Legends are at the top. Axis labels are not clipped (the `containLabel` layout). Tooltips show the right values. The colour palette may differ from v5; that is expected. |
| D2.11 | Queue SLA heatmap (echarts 6) | Open the queue SLA heatmap widget and hover several cells. If you can, name a queue `<b>q</b>`. | The cells and the visualMap legend render. The tooltip shows queue, bucket, elapsed and count. `<b>q</b>` appears as literal text, not bold. |
| D2.12 | MQ message summary chart (chart.js 4.6) | MQ messages list → summarize header action. | The chart renders with correct counts. |
| D2.13 | Code/JSON editor fields (monaco; dompurify override) | Open a form with a JSON or code editor field. Hover a token and trigger autocomplete. | The editor loads. Hover cards and suggestions render. |
| D2.14 | Themes (`sync-themes`) | Switch between the light, dark and enterprise themes in settings. | Every theme loads. Network tab: no 404s on `/themes/...`. |

## E. Fresh app from the new ui-template (solidctl Release 2)

This proves a brand-new app, and Mswipe's app after applying the template diff, installs, builds and passes the audit.

```bash
T=$(mktemp -d) && cp -R /Users/ll/projects/solidctl/templates/ui-template/. $T/ && cd $T
rm -rf node_modules package-lock.json
mkdir local_packages && cp /Users/ll/projects/core-ui/solidxai-core-ui-*.tgz local_packages/
npm pkg set dependencies.@solidxai/core-ui="file:local_packages/$(ls local_packages)"
npm install && npm run build && npm run lint
node /Users/ll/projects/core-ui/docs/security/verify-security-release.mjs $T

# sync-themes must not break install when the themes folder is missing:
rm -rf node_modules/@solidxai/core-ui/dist/resources/themes && npm run sync-themes; echo "exit=$?"
```

**Pass:**
- Install, build and the script all pass.
- `npm run lint` passes on the unmodified template. If it fails, the `typescript-eslint ^8.75.0` range brought in new rules; pin it.
- The last command prints the `[sync-themes] … skipping` warning with `exit=0`.

After the core-ui beta is published, also regenerate `templates/ui-template/package-lock.json` in solidctl, because it still pins the old registry core-ui 0.1.23.

## F. SBOM evidence (before giving Mswipe the note)

```bash
cd /Users/ll/projects/solid-library-management/solid-ui
npx @cyclonedx/cyclonedx-npm --output-file sbom-after.json
```

Compare against Kotak's report (SNK-IN-2026-00144). None of the 7 mail components and none of the Release 2 packages should appear at a flagged version. If a Snyk CLI token is available, `snyk test` on the same folder gives the closest match to what Kotak will see. The only expected result is quill (Low), which is in the exception register of [sbom-remediation-release-2.md](sbom-remediation-release-2.md).

## Sign-off

| Check | Release 1 | Release 2 | Notes |
|---|---|---|---|
| A. Script (`All checks passed`) | | | |
| B1–B5. Builds, audit, lint counts | | | |
| C. ui validation suite | | | run number, pass count |
| C. core validation suite | | | |
| D1.1–D1.5 | | n/a | |
| D2.1–D2.14 | n/a | | |
| E. Fresh template app | n/a | | |
| F. SBOM / Snyk | | | |

**If anything fails:**
- **D2.10 or D2.11 (echarts 6 layout):** revert the echarts commit (`cb33aa69`) and record echarts in the exception register as "not affected" (core-ui has no Lines series and the heatmap escapes HTML). This keeps the release moving.
- **Any other failure:** fix it on the release branch before the beta. Don't ship with a known regression.
