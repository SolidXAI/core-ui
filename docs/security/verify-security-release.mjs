#!/usr/bin/env node
// Verifies a SolidX UI app after the Kotak SBOM security releases (Release 1 + Release 2).
//
// Usage:  node verify-security-release.mjs <path-to-ui-app> [--allow <pkg>,<pkg>]
//   e.g.  node docs/security/verify-security-release.mjs ../solid-library-management/solid-ui
//
// Run it after a fresh install (rm -rf node_modules package-lock.json && npm install).
// Checks, in order:
//   1. Release 1: legacy packages are gone from the installed tree (the 7 components in Kotak's mail and the critical CVEs).
//   2. Release 1 + 2: every remaining copy of a flagged package is at or above its fixed-in version.
//   3. npm audit (dev deps included, like the SBOM) reports nothing except the accepted-risk list (default: quill).
//   4. The template's postinstall sync-themes step copied the core-ui themes into public/themes.
//   5. The app's own source does not import a package that core-ui stopped providing in Release 1.
// Exits 1 if any check fails.

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const appDir = path.resolve(args.find((a) => !a.startsWith("--")) ?? ".");
const allowIdx = args.indexOf("--allow");
const allowed = new Set(allowIdx >= 0 ? args[allowIdx + 1].split(",") : ["quill"]);
// npm audit also reports the parent of a vulnerable package; core-ui is reported because of quill.
const auditParents = new Set(["@solidxai/core-ui"]);

// Release 1: must not be installed at all.
const BANNED = [
  "mdbreact", "@material-ui/core", "mongoose", "moment", "moment-range", "jspdf", "xlsx",
  "cloudinary", "stripe", "nodemailer", "faker", "@faker-js/faker", "react-js-pagination", "react-star-ratings", "node-geocoder",
];

// Minimum fixed-in version per major line. A major not listed passes, but is printed for review.
// Sources: Kotak mail (Release 1) and docs/security/sbom-remediation-release-2.md step 0 table.
const MIN = {
  react: { 16: null, 17: null, 18: "18.0.0", 19: "19.0.0" }, // null = this major is banned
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
  minimatch: { 3: "3.1.5", 10: null, 11: "11.0.8" },
  "brace-expansion": { 1: "1.1.21", 5: "5.0.12" },
  "cross-spawn": { 7: "7.1.1" },
  zod: { 4: "4.6.6" },
};

const parse = (v) => v.split("-")[0].split(".").map(Number);
const gte = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return true;
};
// For 0.x packages the minor is the breaking line, but one rule per name is enough here.
const majorOf = (v) => parse(v)[0];

let failures = 0;
const fail = (msg) => { failures++; console.log(`  FAIL  ${msg}`); };
const ok = (msg) => console.log(`  ok    ${msg}`);
const info = (msg) => console.log(`  info  ${msg}`);

const lockPath = path.join(appDir, "package-lock.json");
if (!fs.existsSync(lockPath)) {
  console.error(`No package-lock.json in ${appDir}. Run npm install there first.`);
  process.exit(1);
}
const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));

// name -> Set of "version (install path)"
const installed = new Map();
for (const [key, meta] of Object.entries(lock.packages ?? {})) {
  if (!key.includes("node_modules/") || !meta.version) continue;
  const name = meta.name ?? key.slice(key.lastIndexOf("node_modules/") + "node_modules/".length);
  if (!installed.has(name)) installed.set(name, []);
  installed.get(name).push({ version: meta.version, where: key });
}

console.log(`\nVerifying ${appDir}\n`);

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
    if (min === null) fail(`${name}@${h.version}: major ${major} is not allowed (${h.where})`);
    else if (!gte(h.version, min)) fail(`${name}@${h.version} < ${min} (${h.where})`);
    else ok(`${name}@${h.version} >= ${min}`);
  }
}

console.log("\n3. npm audit (dev deps included)");
let audit;
try {
  audit = JSON.parse(execSync("npm audit --json", { cwd: appDir, stdio: ["ignore", "pipe", "ignore"] }).toString());
} catch (e) {
  // npm audit exits non-zero when it finds anything; the JSON is still on stdout.
  audit = JSON.parse(e.stdout?.toString() || "{}");
}
const vulns = Object.entries(audit.vulnerabilities ?? {});
if (!audit.vulnerabilities) fail("npm audit returned no JSON (offline or registry error?)");
for (const [name, v] of vulns) {
  const label = `${name} (${v.severity}) ${v.range}`;
  if (allowed.has(name)) info(`${label}: accepted risk, see exception register`);
  else if (auditParents.has(name) && v.via.every((x) => typeof x === "string" && allowed.has(x))) info(`${label}: reported only via ${v.via.join(", ")}`);
  else fail(label);
}
if (audit.vulnerabilities && vulns.length === 0) ok("no vulnerabilities");

console.log("\n4. Themes synced by postinstall");
const themes = path.join(appDir, "public", "themes");
if (fs.existsSync(themes) && fs.readdirSync(themes).length > 0) ok(`public/themes: ${fs.readdirSync(themes).join(", ")}`);
else fail("public/themes missing or empty (postinstall sync-themes did not run or core-ui has no themes)");

console.log("\n5. App source does not import packages core-ui stopped providing (Release 1 breaking change)");
// Release 1 removed these from core-ui's dependencies. An app that imported them without declaring them
// itself used to work through hoisting and now fails to build.
const REMOVED_FROM_CORE_UI = [
  "@faker-js/faker", "bcryptjs", "cloudinary", "copyfile", "html2canvas", "jspdf", "mdbreact", "moment",
  "moment-range", "mongoose", "nodemailer", "stripe", "uuid", "xlsx", "node-geocoder", "react-js-pagination",
  "react-star-ratings",
];
const appPkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
const declared = new Set(Object.keys({ ...appPkg.dependencies, ...appPkg.devDependencies, ...appPkg.peerDependencies }));
const srcFiles = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(m?[jt]sx?)$/.test(e.name)) srcFiles.push(p);
  }
};
if (fs.existsSync(path.join(appDir, "src"))) walk(path.join(appDir, "src"));
let undeclared = 0;
for (const file of srcFiles) {
  const text = fs.readFileSync(file, "utf8");
  for (const pkg of REMOVED_FROM_CORE_UI) {
    if (declared.has(pkg)) continue;
    const esc = pkg.replace(/[/.]/g, "\\$&");
    const re = new RegExp(`(from\\s+|require\\(\\s*|import\\(\\s*|import\\s+)["']${esc}(/[^"']*)?["']`);
    if (re.test(text)) { undeclared++; fail(`${path.relative(appDir, file)} imports ${pkg}, which is not in the app's package.json`); }
  }
}
if (!undeclared) ok(`${srcFiles.length} source files scanned, no undeclared imports of removed packages`);

console.log(failures ? `\n${failures} check(s) FAILED\n` : "\nAll checks passed\n");
process.exit(failures ? 1 : 0);
