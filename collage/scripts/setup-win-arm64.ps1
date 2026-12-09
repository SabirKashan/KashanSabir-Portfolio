<#
  Sets up the collage pipeline on Windows on ARM (Surface Pro X and friends).

  Everything installed here is native ARM64 except where it says otherwise.
  Nothing is installed without asking. Run from the repo root:

      powershell -ExecutionPolicy Bypass -File collage\scripts\setup-win-arm64.ps1
#>
[CmdletBinding()]
param(
  [switch]$Yes,          # skip the prompts
  [switch]$SkipPython    # Node + ffmpeg only
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$collage = Join-Path $repo 'collage'

function Say([string]$m, [string]$c = 'White') { Write-Host $m -ForegroundColor $c }
function Ok([string]$m)   { Say "  [ok]   $m" 'Green' }
function Warn([string]$m) { Say "  [warn] $m" 'Yellow' }
function Bad([string]$m)  { Say "  [fail] $m" 'Red' }
function Ask([string]$m) {
  if ($Yes) { return $true }
  $a = Read-Host "$m [y/N]"
  return $a -match '^(y|yes)$'
}

Say ''
Say '=== collage setup — Windows on ARM ===' 'Cyan'
Say ''

# ---------- architecture ----------
$arch = $env:PROCESSOR_ARCHITECTURE
Say "Machine: $arch"
if ($arch -ne 'ARM64') {
  Warn "This script targets ARM64; you are on $arch. It will still work, but the ARM-specific notes do not apply."
}

# ---------- Node.js ----------
Say ''
Say 'Node.js' 'Cyan'
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
  $v = (& node -p "process.versions.node + ' ' + process.arch")
  if ([int]((& node -p "process.versions.node.split('.')[0]")) -ge 20) { Ok "node $v" }
  else { Bad "node $v is too old — need 20 or newer" }
  if ($v -notmatch 'arm64' -and $arch -eq 'ARM64') {
    Warn 'This Node is the x64 build running under emulation. The ARM64 build renders noticeably faster.'
    Warn 'Get it from https://nodejs.org/en/download (Windows / ARM64).'
  }
} else {
  Bad 'node not found'
  if (Ask 'Install Node.js LTS (ARM64) with winget?') {
    winget install --id OpenJS.NodeJS.LTS --architecture arm64 --accept-source-agreements --accept-package-agreements
    Warn 'Open a new terminal so PATH picks up node, then re-run this script.'
    exit 0
  }
}

# ---------- Microsoft Edge (the browser we render with) ----------
Say ''
Say 'Browser' 'Cyan'
$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($edge) {
  Ok "Microsoft Edge found — $edge"
  Say '         Playwright ships no native ARM64 Chromium for Windows, so we drive this Edge'
  Say '         instead (native ARM64, no emulation). Always render with --browser msedge.'
} else {
  Bad 'Microsoft Edge not found. Install it, or pass --browser chrome if you have Chrome.'
}

# ---------- ffmpeg ----------
Say ''
Say 'ffmpeg' 'Cyan'
$toolsDir = Join-Path $collage 'tools'
$ff = Get-Command ffmpeg -ErrorAction SilentlyContinue
$localFf = Join-Path $toolsDir 'ffmpeg\bin\ffmpeg.exe'
if ($ff) {
  Ok "ffmpeg on PATH — $($ff.Source)"
} elseif (Test-Path $localFf) {
  Ok "ffmpeg at $localFf"
  Warn "Add to PATH for this session:  `$env:Path = '$(Split-Path $localFf)' + ';' + `$env:Path"
} else {
  Bad 'ffmpeg not found'
  if (Ask 'Download the native ARM64 ffmpeg build (BtbN, ~110 MB)?') {
    New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null
    $url = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-winarm64-gpl.zip'
    $zip = Join-Path $toolsDir 'ffmpeg-winarm64.zip'
    Say "  downloading $url"
    curl.exe -L -f --retry 3 -o $zip $url
    Expand-Archive -Path $zip -DestinationPath $toolsDir -Force
    $extracted = Get-ChildItem $toolsDir -Directory | Where-Object { $_.Name -like 'ffmpeg-*winarm64*' } | Select-Object -First 1
    if ($extracted) {
      $dest = Join-Path $toolsDir 'ffmpeg'
      if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
      Move-Item $extracted.FullName $dest
      Remove-Item $zip -Force
      Ok "ffmpeg installed to $dest"
      Warn "Add $dest\bin to your PATH to make it permanent."
      $env:Path = (Join-Path $dest 'bin') + ';' + $env:Path
    } else { Bad 'could not find the extracted ffmpeg folder' }
  }
}

# ---------- Python / TTS ----------
if (-not $SkipPython) {
  Say ''
  Say 'Python + Kokoro TTS' 'Cyan'
  $py = Get-Command python -ErrorAction SilentlyContinue
  if (-not $py) {
    Bad 'python not found'
    if (Ask 'Install Python 3.12 (ARM64) with winget?') {
      winget install --id Python.Python.3.12 --architecture arm64 --accept-source-agreements --accept-package-agreements
      Warn 'Open a new terminal, then re-run this script.'
      exit 0
    }
  } else {
    $pyv = & python -c "import sys,platform;print('%d.%d %s'%(sys.version_info[0],sys.version_info[1],platform.machine()))"
    Ok "python $pyv"
    if ($pyv -notmatch 'ARM64' -and $arch -eq 'ARM64') {
      Warn 'This Python is x64 under emulation. The ARM64 build gets native onnxruntime wheels and is much faster.'
    }
    $venv = Join-Path $collage '.venv'
    if (-not (Test-Path $venv)) {
      if (Ask 'Create the virtualenv and install the TTS packages (~200 MB)?') {
        & python -m venv $venv
        & (Join-Path $venv 'Scripts\python.exe') -m pip install --upgrade pip
        & (Join-Path $venv 'Scripts\python.exe') -m pip install -r (Join-Path $collage 'py\requirements.txt')
        Ok 'virtualenv ready'
      }
    } else { Ok "virtualenv already at $venv" }
  }
}

# ---------- npm deps ----------
Say ''
Say 'npm packages' 'Cyan'
if (Test-Path (Join-Path $collage 'node_modules\playwright')) {
  Ok 'playwright installed'
} elseif (Ask 'Run npm install in collage/?') {
  Push-Location $collage
  npm install --no-fund --no-audit
  Pop-Location
  Ok 'npm packages installed'
}

# ---------- verify ----------
Say ''
Say '=== verifying ===' 'Cyan'
Push-Location $repo
$env:COLLAGE_BROWSER = 'msedge'
& node (Join-Path $collage 'bin\collage.mjs') doctor --browser msedge
Pop-Location

Say ''
Say 'Done. Render with:' 'Cyan'
Say '  node collage\bin\collage.mjs render <slug> --browser msedge'
Say ''
Say 'Tip: set it once per terminal instead of passing the flag every time:' 'DarkGray'
Say '  $env:COLLAGE_BROWSER = "msedge"' 'DarkGray'
Say ''
