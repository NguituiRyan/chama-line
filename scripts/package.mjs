// Builds a ready-to-run zip for Azure App Service (zip deploy, no build on the
// server): dist/, public/ and production node_modules. See DEPLOY.md.
//
//   npm run package        ->  deploy/chamaline.zip
//
// All production dependencies are plain JavaScript, so node_modules installed
// on Windows or macOS runs on the Linux App Service as is.

import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "deploy");
const stage = path.join(out, "app");
const zip = path.join(out, "chamaline.zip");
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: "inherit" });

run("npm run build");
rmSync(out, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
for (const f of ["dist", "public", "package.json", "package-lock.json"]) cpSync(path.join(root, f), path.join(stage, f), { recursive: true });
if (!existsSync(path.join(stage, "public", "app.js"))) throw new Error("public/app.js is missing: the web build did not run");
run("npm ci --omit=dev --ignore-scripts --no-audit --no-fund", stage);

// Windows 10+ ships bsdtar, which writes zips. Call it by full path: Git's GNU tar,
// often first on PATH, can't write zips and reads "C:" as a remote host.
const entries = ["dist", "public", "package.json", "package-lock.json", "node_modules"];
if (process.platform === "win32") {
  const bsdtar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  execFileSync(bsdtar, ["-a", "-c", "-f", "../chamaline.zip", ...entries], { cwd: stage, stdio: "inherit" });
} else execFileSync("zip", ["-qr", "../chamaline.zip", ...entries], { cwd: stage, stdio: "inherit" });
console.log(`\n${path.relative(root, zip)}  ${(statSync(zip).size / 1e6).toFixed(1)} MB  (dist, public, production node_modules)`);
