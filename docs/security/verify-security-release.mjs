#!/usr/bin/env node
// SolidX UI app checks for the Kotak SBOM security releases of @solidxai/core-ui and the solidctl ui-template.
//   Release 1: removed legacy dependencies (the 7 components in Kotak's mail and the critical CVEs).
//   Release 2: patched the remaining High/Medium/Low CVEs (core-ui bumps and ui-template toolchain/overrides).
//
// Two modes, both run from any folder and both use only Node built-ins:
//
//   PRE-CHECK, before upgrading a consuming app. Read-only; works on the app as it is now:
//     node verify-security-release.mjs <ui-app> --precheck [--target 1|2]      (default --target 2; 2 includes 1)
//   It reports, for the target release:
//     A. blockers: things that will make npm install or the build fail after the upgrade
//     B. what the upgrade fixes, and what stays flagged because the app itself brings it in
//     C. package.json changes to apply (Release 2: the ui-template diff)
//     D. screens to retest, based on what the app uses
//   and ends with a verdict: SAFE, SAFE AFTER ACTIONS, or BLOCKED.
//
//   VERIFY, after upgrading (do a fresh install first: rm -rf node_modules package-lock.json && npm install):
//     node verify-security-release.mjs <ui-app> [--target 1|2] [--allow quill,...]
//   --target 1 verifies a Release 1 install: findings only Release 2 fixes print as "later", not FAIL.
//   1. Release 1 packages are gone  2. every flagged package is at/above its fixed-in version
//   3. npm audit shows only accepted risks (default: quill)  4. themes were synced  5. no undeclared imports
//   of packages core-ui stopped providing  6. package.json has the Release 2 ui-template changes
//   (dompurify override, version floors, sync-themes script). Exits 1 if anything fails.
//
//   FIX, when check 6 fails: writes the missing Release 2 ui-template changes into the app's package.json
//   (nothing else), then tells you to reinstall and verify again:
//     node verify-security-release.mjs <ui-app> --fix

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

// ---------------------------------------------------------------------------------------------- rules

// Release 1 removed these from core-ui; none should be installed after the upgrade.
const BANNED = [
  "mdbreact", "@material-ui/core", "mongoose", "moment", "moment-range", "jspdf", "xlsx", "cloudinary",
  "stripe", "nodemailer", "faker", "@faker-js/faker", "react-js-pagination", "react-star-ratings", "node-geocoder",
];

// Release 1 removed these from core-ui's dependencies/peers. Apps that imported them without declaring
// them got them through hoisting; after Release 1 those imports fail to build.
const REMOVED_FROM_CORE_UI = [
  "@faker-js/faker", "bcryptjs", "cloudinary", "copyfile", "html2canvas", "jspdf", "mdbreact", "moment",
  "moment-range", "mongoose", "nodemailer", "stripe", "uuid", "xlsx", "node-geocoder", "react-js-pagination",
  "react-star-ratings",
];

// Minimum fixed-in version per major line (null = the whole major is flagged). A major with no rule is
// reported for manual review. Sources: Kotak's mail and the step 0 table in sbom-remediation-release-2.md.
const MIN = {
  react: { 16: null, 17: null, 18: "18.0.0", 19: "19.0.0" },
  "react-dom": { 16: null, 17: null, 18: "18.0.0", 19: "19.0.0" },
  "react-router": { 5: null, 6: null, 7: "7.18.5" },
  "react-router-dom": { 5: null, 6: null, 7: "7.18.5" },
  "chart.js": { 2: null, 3: null, 4: "4.0.0" },
  "node-fetch": { 1: null, 2: "2.6.7", 3: "3.1.1" },
  tar: { 2: null, 4: null, 6: null, 7: "7.5.0" },
  handlebars: { 4: "4.7.10" },
  axios: { 0: null, 1: "1.20.0" },
  "follow-redirects": { 1: "1.16.2" },
  qs: { 6: "6.16.1" },
  dompurify: { 2: null, 3: "3.5.1" },
  echarts: { 5: null, 6: "6.1.0" },
  prismjs: { 1: "1.30.0" },
  vite: { 7: "7.3.7" },
  esbuild: { 0: "0.28.1" },
  terser: { 5: "5.51.3" },
  postcss: { 8: "8.5.23" },
  nanoid: { 3: "3.3.18" },
  "source-map-js": { 1: "1.2.2" },
  "postcss-selector-parser": { 6: "6.1.5" },
  immutable: { 5: "5.1.8" },
  "js-yaml": { 4: "4.3.2" },
  minimatch: { 3: "3.1.5", 7: null, 8: null, 9: null, 10: null, 11: "11.0.8" }, // 7-10: GHSA-c859-jr93-m5j4 fixed only in 11.0.8
  "brace-expansion": { 1: "1.1.21", 2: "2.1.7", 3: "3.0.9", 5: "5.0.12" },
  "cross-spawn": { 7: "7.1.1" },
  zod: { 4: "4.6.6" },
};

// Which core-ui release removes a flagged copy that core-ui itself brings in.
const R1_FIXED_NAMES = new Set([...BANNED, "node-fetch", "tar", "handlebars"]);
const R1_FIXED_MAJORS = { react: 18, "react-dom": 18, "react-router": 7, "react-router-dom": 7, "chart.js": 4, dompurify: 3 };
const fixedByCoreUiRelease = (name, version) =>
  R1_FIXED_NAMES.has(name) || (name in R1_FIXED_MAJORS && majorOf(version) < R1_FIXED_MAJORS[name]) ? 1 : 2;

// Release 2 ui-template (solidctl templates/ui-template/package.json): app-level versions to match.
const TEMPLATE_DEPS = {
  axios: "^1.22.0", "react-router-dom": "^7.18.7", sass: "^1.109.0",
  vite: "^7.3.8", "@vitejs/plugin-react": "^5.2.0", postcss: "^8.5.34", autoprefixer: "^10.7.1",
  eslint: "^9.39.5", "@eslint/js": "^9.39.5", "typescript-eslint": "^8.75.0",
  "eslint-plugin-react-hooks": "^7.1.1", "eslint-plugin-react-refresh": "^0.4.26", tailwindcss: "^3.4.19", globals: "^16.5.0",
};
const TEMPLATE_OVERRIDES = { dompurify: "^3.5.1" };
const NEW_SYNC_THEMES =
  "node -e \"const fs=require('node:fs');const s='node_modules/@solidxai/core-ui/dist/resources/themes';if(fs.existsSync(s)){fs.cpSync(s,'public/themes',{recursive:true})}else{console.warn('[sync-themes] '+s+' not found; skipping')}\"";

// Release 2 changed core-ui's peer ranges. An app that pins an older version gets an ERESOLVE error on install.
const R2_PEERS = { "react-syntax-highlighter": "16.1.2", "react-chartjs-2": "5.3.0" };
// Release 2 moved these core-ui dependencies to a new major. Code in the app that imports them without
// declaring them gets the new major's API through hoisting.
const R2_MAJOR_BUMPS = { echarts: "6", "react-syntax-highlighter": "16" };

// Screens to retest (sections D1/D2 of verify-security-releases.md), keyed by what the app uses.
const RETEST = [
  { release: 1, when: "always", text: "D1.1/D1.2 relation-field fixed filters and CustomHtml widgets (handlebars 4.7.10)" },
  { release: 1, imports: ["calculateDaysOfStay"], text: "D1.3 app calls calculateDaysOfStay (moment -> dayjs, same results)" },
  { release: 2, when: "always", text: "D2.1-D2.4 login/token refresh, API errors, list filters (qs), routing (react-router)" },
  { release: 2, when: "always", text: "D2.5-D2.8 rich text, chatter and password helper text (dompurify sanitizing)" },
  { release: 2, when: "always", text: "D2.9-D2.12 markdown code blocks, dashboards/heatmap (echarts 6), MQ chart" },
  { release: 2, imports: ["echarts", "echarts-for-react"], text: "app imports echarts directly: retest its own charts on echarts 6" },
  { release: 2, imports: ["react-syntax-highlighter"], text: "app imports react-syntax-highlighter: check style import paths on v16" },
  { release: 2, imports: ["dompurify"], text: "app uses dompurify directly: check its sanitized output on 3.5" },
  { release: 2, imports: ["chart.js", "react-chartjs-2"], text: "app renders its own chart.js charts: retest on chart.js 4.6" },
];

// ---------------------------------------------------------------------------------------------- helpers

const VER = /(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(-[0-9A-Za-z.-]+)?/;
const parse = (v) => {
  const m = String(v).match(VER);
  return m ? [Number(m[1]), Number(m[2]) || 0, Number(m[3]) || 0] : [0, 0, 0];
};
const gte = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return true;
};
const majorOf = (v) => parse(v)[0];

// Can a declared range resolve to a version >= min? null = cannot tell (file:, git, tags ...).
function rangeReaches(range, min) {
  if (range == null) return null;
  const r = String(range).trim();
  if (r === "" || r === "*" || r === "x" || r === "latest") return true;
  if (/^(file:|link:|git|github:|https?:|workspace:|npm:)/.test(r)) return null;
  if (r.includes("||")) return r.split("||").some((part) => rangeReaches(part, min));
  if (/>/.test(r) && !/</.test(r)) return true;
  if (!VER.test(r)) return null;
  const [a, b] = parse(r);
  const [ma, mb] = parse(min);
  if (r.startsWith("^")) return a > 0 ? ma === a || gte(r, min) : (ma === 0 && mb === b) || gte(r, min);
  if (r.startsWith("~")) return (ma === a && mb === b) || gte(r, min);
  if (/x|\*/.test(r)) return ma === a || gte(r, min);
  return gte(r, min); // exact pin
}

function findFlagged(name, version) {
  const lines = MIN[name];
  if (!lines) return null;
  const major = majorOf(version);
  if (!(major in lines)) return { review: true };
  const min = lines[major];
  return min === null ? { why: `major ${major} is flagged` } : !gte(version, min) ? { why: `< ${min}` } : null;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function sourceFiles(appDir) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["node_modules", "dist", "build", "public", "local_packages"].includes(e.name) || e.name.startsWith(".")) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?[jt]sx?|cjs)$/.test(e.name)) out.push(p);
    }
  };
  if (fs.existsSync(path.join(appDir, "src"))) walk(path.join(appDir, "src"));
  return out;
}

const importRe = (pkg) =>
  new RegExp(`(from\\s+|require\\(\\s*|import\\(\\s*|import\\s+)["']${pkg.replace(/[/.]/g, "\\$&")}(/[^"']*)?["']`);

// package name -> [files] for imports of the given packages.
function findImports(files, appDir, pkgs) {
  const hits = new Map();
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const pkg of pkgs) {
      if (importRe(pkg).test(text)) {
        if (!hits.has(pkg)) hits.set(pkg, []);
        hits.get(pkg).push(path.relative(appDir, file));
      }
    }
  }
  return hits;
}

const sample = (files) => files.slice(0, 3).join(", ") + (files.length > 3 ? ` (+${files.length - 3} more)` : "");

// Flatten `npm ls --all --json --package-lock-only`: every occurrence with the top-level dependency it hangs off.
function dependencyOccurrences(appDir) {
  let json;
  try {
    json = execSync("npm ls --all --json --package-lock-only", { cwd: appDir, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).toString();
  } catch (e) {
    json = e.stdout?.toString(); // npm ls exits 1 on peer problems but still prints the tree
  }
  if (!json) return null;
  const tree = JSON.parse(json);
  const occ = [];
  const walk = (deps, top, trail) => {
    for (const [name, node] of Object.entries(deps ?? {})) {
      if (!node?.version || trail.has(`${name}@${node.version}`)) continue;
      occ.push({ name, version: node.version, top: top ?? name });
      const next = new Set(trail).add(`${name}@${node.version}`);
      walk(node.dependencies, top ?? name, next);
    }
  };
  walk(tree.dependencies, null, new Set());
  return occ;
}

// ---------------------------------------------------------------------------------------------- template changes

// Lowest version a declared range allows, or null for file:, git, tags and the like.
function floorOf(range) {
  const r = String(range ?? "").trim();
  if (!r || /^(file:|link:|git|github:|https?:|workspace:|npm:)/.test(r) || !VER.test(r)) return null;
  const [a, b, c] = parse(r);
  return `${a}.${b}.${c}`;
}

// The Release 2 ui-template changes an app's package.json is missing. Each entry:
//   required: true when the installed tree cannot be fixed without it (a range that cannot reach the fix,
//             a missing override, a copyfiles sync-themes); false when a fresh install already reaches the
//             fix but the range's floor is below the template's (an old lockfile would keep the old version).
//   apply(pkg): makes the change on the parsed package.json.
function templateChanges(pkg) {
  const changes = [];
  const sectionOf = (dep) => ["dependencies", "devDependencies"].find((s) => pkg[s]?.[dep] != null);
  const setRange = (dep, range, required, why) => {
    const section = sectionOf(dep);
    const cur = pkg[section][dep];
    changes.push({ required, text: `${section}."${dep}": "${cur}" -> "${range}"${why ? ` (${why})` : ""}`, apply: (p) => { p[section][dep] = range; } });
  };

  for (const [dep, range] of Object.entries(TEMPLATE_DEPS)) {
    const section = sectionOf(dep);
    if (!section) continue; // not declared by the app: core-ui or the toolchain brings it
    const cur = pkg[section][dep];
    const floor = floorOf(cur);
    const target = floorOf(range);
    if (floor && !gte(floor, target)) setRange(dep, range, rangeReaches(cur, target) === false);
  }
  for (const [peer, min] of Object.entries(R2_PEERS)) {
    const section = sectionOf(peer);
    if (section && rangeReaches(pkg[section][peer], min) === false) setRange(peer, `^${min}`, true, "core-ui's peer range; npm install fails with ERESOLVE otherwise");
  }
  for (const [dep, major] of Object.entries(R2_MAJOR_BUMPS)) {
    const section = sectionOf(dep);
    const fixed = MIN[dep]?.[major] ?? `${major}.0.0`;
    if (section && !(dep in R2_PEERS) && rangeReaches(pkg[section][dep], fixed) === false) setRange(dep, `^${fixed}`, true, `the app's own copy stays flagged otherwise; retest its use of ${dep}`);
  }
  for (const [dep, range] of Object.entries(TEMPLATE_OVERRIDES)) {
    const cur = pkg.overrides?.[dep];
    if (cur == null || /^\d/.test(String(cur)) || rangeReaches(cur, floorOf(range)) === false) {
      changes.push({
        required: true,
        text: `overrides."${dep}": ${cur == null ? "missing" : `"${cur}"`} -> "${range}" (forces monaco-editor's nested copy up to the fixed version)`,
        apply: (p) => { p.overrides = { ...(p.overrides ?? {}), [dep]: range }; },
      });
    }
  }
  if (/copyfiles/.test(pkg.scripts?.["sync-themes"] ?? "")) {
    changes.push({
      required: true,
      text: `scripts."sync-themes" uses copyfiles (brings in flagged glob 7) -> the template's node script; copyfiles removed`,
      apply: (p) => {
        p.scripts["sync-themes"] = NEW_SYNC_THEMES;
        for (const s of ["dependencies", "devDependencies"]) if (p[s]) delete p[s].copyfiles;
      },
    });
  }
  return changes;
}

// --fix: write the Release 2 template changes into the app's package.json. Changes nothing else.
function fix(appDir, target) {
  const pkgPath = path.join(appDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    console.error(`No package.json in ${appDir}`);
    return 2;
  }
  console.log(`\nFixing ${pkgPath} for Release ${target}\n`);
  if (target < 2) {
    console.log("Release 1 needs no package.json changes. If check 5 of the verify run listed imports of removed");
    console.log("packages, add those packages to the app's package.json yourself: only you know if the app still needs them.\n");
    return 0;
  }
  const text = fs.readFileSync(pkgPath, "utf8");
  const pkg = JSON.parse(text);
  const changes = templateChanges(pkg);
  if (!changes.length) {
    console.log("Nothing to change: package.json already has the Release 2 template changes.\n");
    return 0;
  }
  for (const c of changes) {
    c.apply(pkg);
    console.log(`  changed  ${c.text}`);
  }
  const indent = text.match(/^[ \t]+(?=")/m)?.[0] ?? "  ";
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, indent) + (text.endsWith("\n") ? "\n" : ""));
  console.log(`\n${changes.length} change(s) written. Next, in ${appDir}:`);
  console.log("  rm -rf node_modules package-lock.json && npm install");
  console.log(`  then run this script again without --fix to verify\n`);
  return 0;
}

// ---------------------------------------------------------------------------------------------- pre-check

function precheck(appDir, target) {
  const pkgPath = path.join(appDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    console.error(`No package.json in ${appDir}`);
    process.exit(2);
  }
  const pkg = readJson(pkgPath);
  const declared = { ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies };
  const coreUiRange = declared["@solidxai/core-ui"];
  const files = sourceFiles(appDir);
  const blockers = [];
  const actions = [];

  console.log(`\nPre-check: upgrading ${pkg.name ?? appDir} to SBOM security Release ${target}${target === 2 ? " (includes Release 1)" : ""}`);
  console.log(`App: ${appDir}`);
  console.log(`Current @solidxai/core-ui: ${coreUiRange ?? "NOT DECLARED (is this a SolidX UI app?)"}`);
  console.log(`Source files scanned: ${files.length} under src/\n`);

  // A. Blockers
  console.log("A. Blockers (install or build would fail after the upgrade)");
  const removedImports = findImports(files, appDir, REMOVED_FROM_CORE_UI.filter((p) => !(p in declared)));
  for (const [p, where] of removedImports) {
    blockers.push(`Add "${p}" to the app's package.json (or remove its use): core-ui no longer provides it. Imported in ${sample(where)}`);
  }
  if (target >= 2) {
    for (const [peer, min] of Object.entries(R2_PEERS)) {
      if (peer in declared && rangeReaches(declared[peer], min) === false) {
        blockers.push(`"${peer}": "${declared[peer]}" conflicts with core-ui's new peer range (needs >= ${min}): npm install fails with ERESOLVE. Change it to "^${min}"`);
      }
    }
    const rr = declared["react-router-dom"];
    if (rr && rangeReaches(rr, "7.18.7") === false) {
      blockers.push(`"react-router-dom": "${rr}" cannot reach core-ui's ^7.18.7: the app and core-ui would load two router copies (blank pages, "useNavigate() may be used only in the context of a <Router>"). Change it to "^7.18.7"`);
    }
  }
  if (!["18.2.0", "^18.2.0"].includes(declared.react ?? "18.2.0")) {
    actions.push(`react is "${declared.react}"; core-ui's peer is react 18.2.0 (unchanged by these releases, but check it before upgrading)`);
  }
  if (blockers.length === 0) console.log("  none");
  blockers.forEach((b) => console.log(`  BLOCKER  ${b}`));

  // B. What the upgrade fixes, and what stays flagged
  console.log(`\nB. Flagged packages in the app's current dependency tree (from its lockfile)`);
  const occ = fs.existsSync(path.join(appDir, "package-lock.json")) ? dependencyOccurrences(appDir) : null;
  if (!occ) {
    console.log("  skipped: no package-lock.json (run npm install once, or rely on the post-upgrade verify run)");
  } else {
    const groups = { core: new Map(), template: new Map(), later: new Map(), app: new Map(), review: new Map() };
    for (const o of occ) {
      const f = findFlagged(o.name, o.version) ?? (BANNED.includes(o.name) ? { why: "removed in Release 1" } : null);
      if (!f) continue;
      const label = `${o.name}@${o.version}`;
      const add = (g, owner) => {
        if (!groups[g].has(label)) groups[g].set(label, new Set());
        groups[g].get(label).add(owner);
      };
      if (f.review) { add("review", o.top); continue; }
      if (o.top === "@solidxai/core-ui") {
        const rel = fixedByCoreUiRelease(o.name, o.version);
        add(rel <= target ? "core" : "later", `core-ui Release ${rel}`);
      } else if (o.top in TEMPLATE_DEPS) {
        add(target >= 2 ? "template" : "later", target >= 2 ? `template change: ${o.top}` : `Release 2 template change: ${o.top}`);
      } else {
        add("app", o.top === o.name ? "declared by the app itself" : `via the app's dependency ${o.top}`);
      }
    }
    const show = (g, title, prefix) => {
      if (!groups[g].size) return;
      console.log(`  ${title}`);
      for (const [label, owners] of groups[g]) console.log(`    ${prefix}  ${label}  (${[...owners].join("; ")})`);
    };
    show("core", `Fixed by upgrading @solidxai/core-ui to Release ${target}:`, "fixed  ");
    show("template", "Fixed by applying the package.json changes in section C:", "fixed  ");
    show("later", "Still flagged after this target (fixed by Release 2):", "later  ");
    show("app", "STILL FLAGGED after the upgrade: the app brings these in itself, so it must remove, bump or override them:", "ACTION ");
    show("review", "Major version with no rule, review manually:", "review ");
    for (const [label, owners] of groups.app) actions.push(`${label} stays flagged (${[...owners].join("; ")}): remove it, bump it, or add an override`);
    if (![...Object.values(groups)].some((m) => m.size)) console.log("  none found");
  }

  // C. package.json changes
  console.log(`\nC. package.json changes to apply`);
  console.log(`  set "@solidxai/core-ui" to the Release ${target} version`);
  if (target >= 2) {
    for (const [dep, range] of Object.entries(TEMPLATE_DEPS)) {
      const cur = declared[dep];
      if (cur == null) continue; // not declared by the app: nothing to align
      if (rangeReaches(cur, range.replace(/^[\^~]/, "")) === false) {
        const msg = `"${dep}": "${cur}" -> "${range}"`;
        console.log(`  ${msg}`);
        actions.push(msg);
      } else if (cur !== range) {
        console.log(`  "${dep}": "${cur}" already reaches ${range} on a fresh install (optional: set "${range}")`);
      }
    }
    for (const [dep, range] of Object.entries(TEMPLATE_OVERRIDES)) {
      const cur = pkg.overrides?.[dep];
      if (cur == null || rangeReaches(cur, range.slice(1)) === false || /^\d/.test(cur)) {
        const msg = `add "overrides": { "${dep}": "${range}" } (monaco-editor's nested copy is otherwise flagged)`;
        console.log(`  ${msg}`);
        actions.push(msg);
      }
    }
    const sync = pkg.scripts?.["sync-themes"];
    if (sync && /copyfiles/.test(sync)) {
      const msg = `"sync-themes" uses copyfiles (brings in flagged glob 7): replace it with the template's node script and drop copyfiles`;
      console.log(`  ${msg}`);
      console.log(`      "sync-themes": ${JSON.stringify(NEW_SYNC_THEMES)}`);
      actions.push(msg);
    }
    for (const [dep, major] of Object.entries(R2_MAJOR_BUMPS)) {
      const cur = declared[dep];
      if (cur && rangeReaches(cur, `${major}.0.0`) === false && !(dep in R2_PEERS)) {
        const msg = `"${dep}": "${cur}" keeps the app's own pre-${major} copy (still flagged): bump it to ^${MIN[dep]?.[major] ?? major + ".0.0"} or drop it and use core-ui's`;
        console.log(`  ${msg}`);
        actions.push(msg);
      }
    }
  }
  console.log("  then: rm -rf node_modules package-lock.json && npm install   (an old lockfile keeps old copies and can split react-router)");

  // D. Retest
  console.log(`\nD. Retest after the upgrade (see verify-security-releases.md)`);
  // "imports" entries are package names, except camelCase entries, which are core-ui exports looked up by name.
  const isExportName = (i) => /^[a-z]+[A-Z]/.test(i);
  const used = findImports(files, appDir, [...new Set(RETEST.flatMap((r) => r.imports ?? []).filter((i) => !isExportName(i)))]);
  const usesNamed = (name) => files.some((f) => fs.readFileSync(f, "utf8").includes(name));
  for (const r of RETEST.filter((r) => r.release <= target)) {
    if (r.when === "always") console.log(`  - ${r.text}`);
    else if (r.imports.some((i) => (isExportName(i) ? usesNamed(i) : used.has(i)))) console.log(`  - ${r.text}`);
  }
  for (const [dep, major] of Object.entries(R2_MAJOR_BUMPS)) {
    if (target >= 2 && used.has(dep) && !(dep in declared)) {
      console.log(`  - app imports ${dep} without declaring it: after Release 2 it gets ${dep} ${major} through core-ui. Declare it, and check ${sample(used.get(dep))}`);
      actions.push(`declare "${dep}" in package.json (the app imports it but relies on core-ui's copy, which moves to v${major})`);
    }
  }

  // Verdict
  const verdict = blockers.length ? "BLOCKED" : actions.length ? "SAFE AFTER ACTIONS" : "SAFE";
  console.log(`\nVerdict for Release ${target}: ${verdict}`);
  if (blockers.length) console.log(`  ${blockers.length} blocker(s) in A must be fixed first.`);
  if (actions.length) console.log(`  ${actions.length} action(s) in B/C/D.`);
  console.log("  After upgrading, run this script without --precheck to verify.\n");
  return verdict === "BLOCKED" ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------- verify

function verify(appDir, allowed, target) {
  // npm audit also reports the parent of a vulnerable package; core-ui is reported because of quill.
  const auditParents = new Set(["@solidxai/core-ui"]);
  let failures = 0;
  let deferred = 0;
  const fail = (msg) => { failures++; console.log(`  FAIL  ${msg}`); };
  const ok = (msg) => console.log(`  ok    ${msg}`);
  const info = (msg) => console.log(`  info  ${msg}`);
  // With --target 1, a finding outside Release 1's scope is reported, not failed: Release 2 fixes it.
  const later = (msg) => { deferred++; console.log(`  later ${msg}: left for Release 2`); };
  const failOrLater = (isR1, msg) => (target >= 2 || isR1 ? fail(msg) : later(msg));

  const lockPath = path.join(appDir, "package-lock.json");
  if (!fs.existsSync(lockPath)) {
    console.error(`No package-lock.json in ${appDir}. Run npm install there first.`);
    process.exit(1);
  }
  const lock = readJson(lockPath);
  const installed = new Map();
  for (const [key, meta] of Object.entries(lock.packages ?? {})) {
    if (!key.includes("node_modules/") || !meta.version) continue;
    const name = meta.name ?? key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
    if (!installed.has(name)) installed.set(name, []);
    installed.get(name).push({ version: meta.version, where: key });
  }

  console.log(`\nVerifying ${appDir} against Release ${target}${target === 1 ? " only (Release 2 findings are listed as 'later')" : " (includes Release 1)"}\n`);

  console.log("1. Release 1: legacy packages removed");
  for (const name of BANNED) {
    const hits = installed.get(name);
    if (hits) hits.forEach((h) => fail(`${name}@${h.version} still installed (${h.where})`));
    else ok(`${name} not installed`);
  }

  console.log("\n2. Flagged packages at or above fixed-in version");
  for (const [name, lines] of Object.entries(MIN)) {
    const hits = installed.get(name);
    if (!hits) { ok(`${name} not installed`); continue; }
    for (const h of hits) {
      const major = majorOf(h.version);
      if (!(major in lines)) { info(`${name}@${h.version}: major ${major} has no rule, review manually (${h.where})`); continue; }
      const min = lines[major];
      const isR1 = fixedByCoreUiRelease(name, h.version) === 1;
      if (min === null) failOrLater(isR1, `${name}@${h.version}: major ${major} is not allowed (${h.where})`);
      else if (!gte(h.version, min)) failOrLater(isR1, `${name}@${h.version} < ${min} (${h.where})`);
      else ok(`${name}@${h.version} >= ${min}`);
    }
  }

  console.log("\n3. npm audit (dev deps included)");
  let audit;
  try {
    audit = JSON.parse(execSync("npm audit --json", { cwd: appDir, stdio: ["ignore", "pipe", "ignore"] }).toString());
  } catch (e) {
    audit = JSON.parse(e.stdout?.toString() || "{}"); // npm audit exits non-zero when it finds anything
  }
  const vulns = Object.entries(audit.vulnerabilities ?? {});
  if (!audit.vulnerabilities) fail("npm audit returned no JSON (offline or registry error?)");
  // A finding is in Release 1's scope when Release 1 removes or fixes an installed copy of that package.
  const inRelease1 = (name) => (installed.get(name) ?? []).some((h) => fixedByCoreUiRelease(name, h.version) === 1);
  const viaNames = (v) => v.via.map((x) => (typeof x === "string" ? x : x.name));
  for (const [name, v] of vulns) {
    const label = `${name} (${v.severity}) ${v.range}`;
    if (allowed.has(name)) info(`${label}: accepted risk, see exception register`);
    else if (auditParents.has(name) && viaNames(v).every((x) => allowed.has(x))) info(`${label}: reported only via ${viaNames(v).join(", ")}`);
    else failOrLater(inRelease1(name) || viaNames(v).some((x) => x !== name && inRelease1(x)), label);
  }
  if (audit.vulnerabilities && vulns.length === 0) ok("no vulnerabilities");

  console.log("\n4. Themes synced by postinstall");
  const themes = path.join(appDir, "public", "themes");
  if (fs.existsSync(themes) && fs.readdirSync(themes).length > 0) ok(`public/themes: ${fs.readdirSync(themes).join(", ")}`);
  else fail("public/themes missing or empty (postinstall sync-themes did not run or core-ui has no themes)");

  console.log("\n5. App source does not import packages core-ui stopped providing (Release 1 breaking change)");
  const appPkg = readJson(path.join(appDir, "package.json"));
  const declared = new Set(Object.keys({ ...appPkg.dependencies, ...appPkg.devDependencies, ...appPkg.peerDependencies }));
  const files = sourceFiles(appDir);
  const hits = findImports(files, appDir, REMOVED_FROM_CORE_UI.filter((p) => !declared.has(p)));
  for (const [p, where] of hits) where.forEach((f) => fail(`${f} imports ${p}, which is not in the app's package.json`));
  if (!hits.size) ok(`${files.length} source files scanned, no undeclared imports of removed packages`);

  console.log("\n6. package.json has the Release 2 ui-template changes (overrides, version floors, sync-themes)");
  const changes = templateChanges(appPkg);
  for (const c of changes) {
    if (c.required) failOrLater(false, c.text);
    else info(`${c.text}: a fresh install already reaches the fix; recommended so an old lockfile can't keep the old version`);
  }
  if (!changes.length) ok("matches the template");

  console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll Release ${target} checks passed`);
  if (deferred) console.log(`${deferred} finding(s) left for Release 2 (not failures for --target 1)`);
  if (changes.length && target >= 2) {
    console.log(`Check 6 can be fixed automatically: run this script with --fix, then delete the lockfile, reinstall and verify again.`);
  }
  console.log("");
  return failures ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------- main

const args = process.argv.slice(2);
const flag = (name) => args.indexOf(name);
const valueOf = (name) => (flag(name) >= 0 ? args[flag(name) + 1] : undefined);
const positional = args.filter((a, i) => !a.startsWith("--") && !["--target", "--allow"].includes(args[i - 1]));
const appDir = path.resolve(positional[0] ?? ".");

const target = Number(valueOf("--target") ?? 2);
if (![1, 2].includes(target)) {
  console.error("--target must be 1 or 2");
  process.exit(2);
}
if (flag("--precheck") >= 0) process.exit(precheck(appDir, target));
else if (flag("--fix") >= 0) process.exit(fix(appDir, target));
else process.exit(verify(appDir, new Set((valueOf("--allow") ?? "quill").split(",")), target));
