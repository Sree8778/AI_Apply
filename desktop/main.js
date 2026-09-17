const { app, BrowserWindow } = require("electron");
const path = require("path");
const http = require("http");
const fs = require("fs");
const net = require("net");
const { spawn } = require("child_process");

const BACKEND_PORT = 5005; // matches the hardcoded localhost target already
                            // used by dashboard/src/App.jsx, Workspace.jsx,
                            // and RecruiterWorkspace.jsx -- keeping this
                            // fixed means none of those shared files need
                            // to change for the desktop build.

const RESOURCES_DIR = app.isPackaged
  ? process.resourcesPath
  : path.join(__dirname, "resources");

const DASHBOARD_DIST_DIR = path.join(RESOURCES_DIR, "dashboard-dist");
const BACKEND_DIR = path.join(RESOURCES_DIR, "backend");
const VENDORED_PYTHON = path.join(RESOURCES_DIR, "python", "python.exe");

let backendProcess = null;
let staticServer = null;

// --- Tiny static file server for the built dashboard --------------------
// Serving over a real http://127.0.0.1 origin (rather than file://) means
// window.location.hostname matches what App.jsx etc. already check for
// "local" -- so the API_BASE_URL detection in those files works completely
// unmodified. It also sidesteps dashboard/dist's absolute asset paths
// (vite.config.js has no `base` override), which wouldn't resolve under
// file://.
const MIME_TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2",
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let reqPath = decodeURIComponent(req.url.split("?")[0]);
      let filePath = path.join(rootDir, reqPath);
      // SPA fallback: any path that doesn't resolve to a real file
      // (client-side routing, or just "/") serves index.html.
      if (!filePath.startsWith(rootDir)) {
        filePath = path.join(rootDir, "index.html");
      }
      fs.stat(filePath, (err, stat) => {
        if (err || !stat.isFile()) {
          filePath = path.join(rootDir, "index.html");
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

// --- Backend lifecycle ----------------------------------------------------
function isPortInUse(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("timeout", () => { socket.destroy(); resolve(false); });
    socket.once("error", () => resolve(false));
    socket.connect(port, "127.0.0.1");
  });
}

async function ensureBackendRunning() {
  const alreadyRunning = await isPortInUse(BACKEND_PORT);
  if (alreadyRunning) {
    // Reuse it (e.g. a dev `python app.py` already running on 5005) --
    // never spawn a duplicate, and never kill something we didn't start.
    console.log(`[desktop] Backend already responding on :${BACKEND_PORT}, reusing it.`);
    return;
  }

  const usingVendoredPython = fs.existsSync(VENDORED_PYTHON);
  const pythonExe = usingVendoredPython ? VENDORED_PYTHON : (process.platform === "win32" ? "python" : "python3");
  console.log(`[desktop] Spawning backend via ${pythonExe} in ${BACKEND_DIR}`);

  const backendEnv = { ...process.env, PORT: String(BACKEND_PORT) };
  if (usingVendoredPython) {
    // Must match vendor-python.ps1's PLAYWRIGHT_BROWSERS_PATH=0 at install
    // time -- that's what put Chromium inside resources/python's own
    // site-packages instead of the machine-wide %LOCALAPPDATA%\ms-playwright
    // cache. Only set for the vendored runtime: a system Python on a dev
    // machine already has its own normal (non-"0") Playwright cache, and
    // forcing this here would just point it at a location with nothing
    // installed.
    backendEnv.PLAYWRIGHT_BROWSERS_PATH = "0";
    // The embeddable Python distro ships with a `python*._pth` file, which
    // switches CPython into a mode where it does NOT automatically add the
    // invoked script's own directory to sys.path (confirmed real: app.py's
    // sibling imports like `from ai_engine import ...` raised
    // ModuleNotFoundError under the vendored interpreter despite working
    // fine under a normal system Python). Explicit PYTHONPATH sidesteps
    // this regardless of the underlying cause.
    backendEnv.PYTHONPATH = BACKEND_DIR;
  }

  backendProcess = spawn(pythonExe, ["app.py"], {
    cwd: BACKEND_DIR,
    env: backendEnv,
  });
  backendProcess.stdout.on("data", (d) => process.stdout.write(`[backend] ${d}`));
  backendProcess.stderr.on("data", (d) => process.stderr.write(`[backend] ${d}`));
  backendProcess.on("exit", (code) => {
    console.log(`[desktop] Backend process exited (code ${code})`);
    backendProcess = null;
  });

  // Wait for it to actually start accepting connections rather than racing
  // the window load against a cold start. Confirmed real: importing
  // Flask + Playwright + PyMuPDF + google-generativeai + firebase-admin
  // cold (first launch, no warmed disk cache) measurably exceeds 15s -- an
  // earlier, shorter timeout here raced ahead and opened the dashboard
  // before the backend was actually reachable.
  for (let i = 0; i < 90; i++) {
    if (await isPortInUse(BACKEND_PORT)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  console.warn("[desktop] Backend did not become ready within 45s -- window will still open.");
}

// --- Window -----------------------------------------------------------
async function createWindow() {
  await ensureBackendRunning();
  staticServer = await startStaticServer(DASHBOARD_DIST_DIR);
  const { port } = staticServer.address();

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    icon: path.join(__dirname, "build", "icon.ico"),
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadURL(`http://127.0.0.1:${port}/`);

  // Some launch contexts (e.g. a process spawned without window-activation
  // rights) leave a newly-created BrowserWindow minimized/backgrounded
  // instead of shown in front, the same class of issue
  // automation_engine.py already had to work around for Playwright-launched
  // browser windows (see force_window_foreground there). Explicitly
  // restoring + focusing once the page has actually loaded avoids the app
  // silently opening "behind the scenes" with no visible window.
  win.once("ready-to-show", () => {
    win.show();
    win.focus();
    if (win.isMinimized()) win.restore();
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (staticServer) staticServer.close();
  if (backendProcess) {
    // Only ever terminates a process THIS app spawned -- a pre-existing
    // dev backend detected via ensureBackendRunning() is never touched.
    backendProcess.kill();
  }
});
