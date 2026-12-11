# Release 1: Kotak SBOM remediation (mail items + all Critical CVEs)

## Context
Kotak's TPA audit flagged Mswipe's SolidX UI app SBOM (`SNK-IN-2026-00144`; client on `@solidxai/core-ui@0.1.22-beta.2`).

- **The mail names 7 legacy components:** React 16.14.0, React Router 5.3.4, Material UI 3.x, Chart.js 2.9.3, Moment 2.24.0, Mongoose 7.8.9, node-fetch 1.7.3.
- **The SBOM also lists 3 Critical CVEs:** handlebars 4.7.9 (9.8), mongoose 7.8.9 (9.8), jspdf 2.5.2 (9.6).
- **All of these come through `@solidxai/core-ui`.** 6 of the 7 come from `mdbreact@4.27.0`, which core-ui never imports. mongoose and jspdf are core-ui dependencies that are never imported. handlebars is a used dependency, one patch version behind the fix.

**Release 1 scope** is removing unused packages, one patch bump and one 3-line code change, so no library the app uses changes major version. High/medium CVEs needing real upgrades are Release 2, tracked separately (see `sbom-remediation-release-2.md`).

**Repo:** `core-ui`, branch `dev`, starting from `0.1.24-beta.2` (`ab5683d9`).
**Implementation:** a Sonnet subagent implements. Opus reviews, fixes anything critical, then commits (per the usual task flow).

## Expected outcome (pre-verified by simulating the removals against core-ui's lockfile)
| Item | Before | After |
|---|---|---|
| React / react-dom | 16.14.0 + 18.2.0 | 18.2.0 only |
| react-router(-dom) | 5.3.4 + 7.13.0 | 7.x only |
| @material-ui/core, material-ui-pickers | 3.9.3, 2.2.4 | gone |
| chart.js / react-chartjs-2 | 2.9.3 + 4.5.0 / 2.9.0 + 5.3 | 4.x / 5.x only |
| moment | 2.24.0 + 2.30.1 | gone |
| mongoose (+mongodb, bson, ip-address) | 7.8.x | gone |
| node-fetch 1.7.3 (+isomorphic-fetch, fbjs) | present | gone |
| handlebars | 4.7.8/4.7.9 | ≥ 4.7.10 |
| jspdf (+dompurify 2.5.9) | 2.5.2 | gone |
| Also cleared | tar 2.2.2, xlsx, cloudinary, faker, uuid, nodemailer, fast-uri, webpack/sass-loader | gone |
| Runtime tree size | ~814 packages | ~500 packages |

## Step-by-step changes

### Step 1: Pre-removal safety check (read-only)
Confirm each package is referenced nowhere except package.json, the lockfile and CHANGELOG. Check every reference form: static imports, `require()`, dynamic `import()`, `.scss/.css @import`, `src/index.ts` re-exports and `tsconfig` paths:
`mdbreact mongoose moment moment-range jspdf html2canvas cloudinary stripe nodemailer @faker-js/faker xlsx uuid bcryptjs copyfile react-js-pagination node-geocoder react-star-ratings`

Already verified in the planning pass:
- **None of these packages is imported anywhere in `src/` except:**
  - moment: `src/helpers/helpers.ts`, handled in step 3
  - react-js-pagination: the fully commented-out `CustomPagination.tsx`
- **The `xlsx` and `uuid` string matches aren't imports.** They are the `.xlsx` file extension and `uuid` used as a filter field type.

If anything new turns up, stop and report. Don't remove that package.

### Step 2: `package.json`
- **`dependencies`.** Remove `@faker-js/faker`, `bcryptjs`, `cloudinary`, `copyfile`, `html2canvas`, `jspdf`, `mdbreact`, `moment`, `moment-range`, `mongoose`, `nodemailer`, `stripe`, `uuid`, `xlsx`.
  - Change `handlebars` `^4.7.8` → `^4.7.10`.
  - Move `copyfiles` to `devDependencies`. It's used by the `copy-resources` and `copy-styles` build scripts.
- **`peerDependencies`.** Remove `node-geocoder`, `react-js-pagination`, `react-star-ratings`.
- **`devDependencies`.** Remove `node-geocoder`, `react-js-pagination`, `react-star-ratings`, `@types/react-js-pagination`, `@types/uuid`.
- Leave every other entry unchanged. No other version bumps in this release.

### Step 3: Code changes
1. **`src/helpers/helpers.ts`.** Replace `import moment from "moment"` with `import dayjs from "dayjs"` and use `dayjs(...)` in `calculateDaysOfStay`. This function is a public export (`src/index.ts:113`), so keep its signature and result identical: `endDate.diff(startDate, "days") + 1`. dayjs's `diff(..., "days")` truncates the same way moment's does.
2. **Delete `src/components/layout/CustomPagination.tsx`.** It's fully commented out and nothing imports it.
3. **`src/types/index.d.ts`.** Remove these lines:
   - `declare module "react-star-ratings";`
   - `declare module "react-js-pagination";`
   - `declare module "bcryptjs";`
   - `declare module "nodemailer";`
   - `declare module "moment";`

   Keep mapbox-gl, react-datepicker and jsoneditor.

### Step 4: Lockfile
- Run `rm -rf node_modules package-lock.json && npm install` to get a clean lockfile, which is needed so the removed trees disappear.
- Then check the diff: only the removed packages and their exclusive transitive deps should drop. If unrelated direct deps jumped minor versions as a side effect, keep the result only if the build and smoke tests pass. Otherwise use `npm uninstall <pkgs>` against the existing lockfile instead, so churn stays minimal.

### Step 5: CHANGELOG + version
- Add a CHANGELOG entry. Under "Security", list the removed legacy dependencies and the handlebars CVE fix.
- Under "Breaking for consumers", say that apps which imported moment, uuid, xlsx, jspdf, mdbreact etc. transitively through core-ui must now declare them in their own package.json.
- Bump the version through the release skill, which produces the next beta (e.g. `0.1.24-beta.3`).

## Verification
1. **Build:** in core-ui, run `npm ci && npm run build` (prebuild runs check-visibility, tailwind, copy-resources and copy-styles, which use copyfiles from devDeps). It must pass with no TypeScript errors.
2. **Dependency proof:** run
   `npm ls react@16 react-dom@16 react-router@5 react-router-dom@5 @material-ui/core material-ui-pickers chart.js@2 moment mongoose node-fetch@1 jspdf tar@2 xlsx mdbreact`
   It must return empty, and `npm ls handlebars` must show ≥ 4.7.10.
3. **Audit:** `npm audit --omit=dev` must show no Critical findings. Save the output as evidence.
4. **Integration:** run `solidctl local-upgrade --ui` to install the build into `solid-library-management/solid-ui`. Run `npm install && npm run build` there, then start the app and smoke-test:
   - login and menu/navigation (react-router 7)
   - list and form views
   - many-to-one / many-to-many relation fields with fixed filters (`Handlebars.compile` in `SolidRelationManyToOneField.tsx`)
   - the CustomHtml widget (`src/components/core/form/widgets/CustomHtml.tsx`, handlebars)
   - date picker, dashboards (echarts), the MQ messages summary chart (chart.js 4), generic import and rich text
5. **Regression:** run the test-hub release validation tests via the `oswald-solidx-release` skill (beta), and publish only after they pass.
6. **SBOM evidence (optional, recommended):** run `npx @cyclonedx/cyclonedx-npm` on the upgraded solid-ui and diff it against the client's SBOM to show before/after.

## Client handoff (Mswipe)
1. **Check their own code first.** grep their `src/` for imports of moment, mdbreact, uuid, xlsx, jspdf, mongoose, nodemailer, cloudinary, stripe, bcryptjs, @material-ui, react-chartjs-2, chart.js. Anything they really use must be added to their own package.json; otherwise their build fails after the upgrade.
2. Bump `@solidxai/core-ui` to the Release 1 version.
3. Delete `node_modules` and `package-lock.json`, reinstall, build and smoke-test.
4. Re-run the Snyk SBOM and share it with Kotak, along with the Release 2 timeline for the remaining High/Medium CVEs (axios, react-router, vite/eslint toolchain, dompurify, echarts, quill, etc.).

## Out of scope (Release 2)
- core-ui bumps: axios, qs, dompurify 3.5, chart.js 4.6 / react-chartjs-2 6, react-router-dom, react-syntax-highlighter 16, echarts.
- solidctl ui-template toolchain bumps and overrides.
- Backend hygiene: core / api-template / code-builder.
