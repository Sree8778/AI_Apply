# Build-time only. Vendors a standalone Python runtime + backend
# dependencies + Playwright's Chromium into desktop/resources/python/, so
# the packaged app needs nothing pre-installed on the target machine.
#
# Uses python.org's "embeddable package" -- a minimal, redistributable
# runtime meant exactly for bundling with applications. It ships with
# site-packages DISABLED by default (via a `._pth` file), and without pip,
# so both need to be bootstrapped manually.

$ErrorActionPreference = "Stop"

$PythonVersion = "3.13.1"
$DesktopDir = Split-Path -Parent $PSScriptRoot
$ResourcesDir = Join-Path $DesktopDir "resources"
$PythonDir = Join-Path $ResourcesDir "python"
$BackendDir = Join-Path $ResourcesDir "backend"

if (Test-Path $PythonDir) {
    Write-Host "[vendor-python] $PythonDir already exists, removing for a clean vendor..."
    Remove-Item -Recurse -Force $PythonDir
}
New-Item -ItemType Directory -Force -Path $PythonDir | Out-Null

$EmbedZipUrl = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
$EmbedZipPath = Join-Path $env:TEMP "python-$PythonVersion-embed-amd64.zip"

Write-Host "[vendor-python] Downloading embeddable Python $PythonVersion..."
Invoke-WebRequest -Uri $EmbedZipUrl -OutFile $EmbedZipPath
Expand-Archive -Path $EmbedZipPath -DestinationPath $PythonDir -Force

# Re-enable site-packages: the embeddable distro ships with the `import
# site` line commented out in its ._pth file, which disables site-packages
# entirely (so a plain `pip install` target would never actually be
# importable). Also add Lib/site-packages explicitly for clarity.
$PthFile = Get-ChildItem -Path $PythonDir -Filter "python*._pth" | Select-Object -First 1
if (-not $PthFile) { throw "Could not find python*._pth in vendored Python -- embeddable package layout may have changed." }
$PthContent = Get-Content $PthFile.FullName
$PthContent = $PthContent -replace "^#import site$", "import site"
if ($PthContent -notcontains "Lib\site-packages") {
    $PthContent += "Lib\site-packages"
}
Set-Content -Path $PthFile.FullName -Value $PthContent

$PythonExe = Join-Path $PythonDir "python.exe"

Write-Host "[vendor-python] Bootstrapping pip..."
$GetPipPath = Join-Path $env:TEMP "get-pip.py"
Invoke-WebRequest -Uri "https://bootstrap.pypa.io/get-pip.py" -OutFile $GetPipPath
& $PythonExe $GetPipPath --no-warn-script-location

Write-Host "[vendor-python] Installing backend requirements..."
& $PythonExe -m pip install --no-warn-script-location -r (Join-Path $BackendDir "requirements.txt")

Write-Host "[vendor-python] Installing Playwright's Chromium browser (for headless fallback paths -- PDF generation, background auto-apply)..."
# PLAYWRIGHT_BROWSERS_PATH=0 installs browsers INSIDE the playwright
# package's own directory (site-packages\playwright\driver\package\.local-browsers)
# instead of the default shared per-user cache (%LOCALAPPDATA%\ms-playwright).
# Without this, the browser would download to THIS machine's cache and never
# actually end up inside resources/python -- meaning it wouldn't exist at
# all on a machine that installs the packaged app fresh. main.js must set
# the same env var when spawning the backend so it looks in the same place.
$env:PLAYWRIGHT_BROWSERS_PATH = "0"
& $PythonExe -m playwright install chromium

Write-Host "[vendor-python] Done. Vendored Python at $PythonDir"
