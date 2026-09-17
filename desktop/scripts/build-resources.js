// Orchestrates a full desktop build: builds the dashboard, copies it plus
// the backend source into desktop/resources/, and (unless --skip-python is
// passed, used for fast dev-mode iteration) vendors a standalone Python
// runtime so the packaged app needs nothing pre-installed on the target
// machine.
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const REPO_ROOT = path.join(__dirname, "..", "..");
const DASHBOARD_DIR = path.join(REPO_ROOT, "dashboard");
const BACKEND_DIR = path.join(REPO_ROOT, "backend");
const DESKTOP_DIR = path.join(__dirname, "..");
const RESOURCES_DIR = path.join(DESKTOP_DIR, "resources");

const SKIP_PYTHON = process.argv.includes("--skip-python");

function copyDir(src, dest, { exclude = [] } = {}) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d, { exclude });
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

console.log("[build-resources] Building dashboard (npm run build)...");
execSync("npm run build", { cwd: DASHBOARD_DIR, stdio: "inherit" });

console.log("[build-resources] Copying dashboard/dist -> resources/dashboard-dist");
copyDir(path.join(DASHBOARD_DIR, "dist"), path.join(RESOURCES_DIR, "dashboard-dist"));

console.log("[build-resources] Copying backend/ -> resources/backend");
copyDir(BACKEND_DIR, path.join(RESOURCES_DIR, "backend"), {
  exclude: [".venv", "venv", "__pycache__", ".git", "scratch"],
});

if (SKIP_PYTHON) {
  console.log("[build-resources] --skip-python: leaving resources/python untouched (dev mode uses system Python).");
} else if (fs.existsSync(path.join(RESOURCES_DIR, "python", "python.exe"))) {
  console.log("[build-resources] resources/python already vendored, skipping (delete it to force a re-vendor).");
} else {
  console.log("[build-resources] Vendoring standalone Python via vendor-python.ps1 (this downloads ~150-300MB, may take a while)...");
  execSync(
    `powershell -ExecutionPolicy Bypass -File "${path.join(__dirname, "vendor-python.ps1")}"`,
    { stdio: "inherit" }
  );
}

console.log("[build-resources] Done.");
