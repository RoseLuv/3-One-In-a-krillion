# Starts the app for local development on Windows. Run it with start.cmd.
# The first run installs whatever is missing. Use -Install after dependencies change.
# Keep this file ASCII: Windows PowerShell 5.1 misreads UTF-8 without a BOM.
param([switch]$Install)

$ErrorActionPreference = 'Stop'

$backend = Join-Path $PSScriptRoot 'backend'
$frontend = Join-Path $PSScriptRoot 'frontend'
$python = Join-Path $backend '.venv\Scripts\python.exe'
$envFile = Join-Path $backend '.env'

function Write-Step($text) {
    Write-Host "==> $text" -ForegroundColor Cyan
}

function Assert-LastExit($what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed. See the messages above." }
}

function Test-Listening($port) {
    [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}

# --- Backend dependencies ---
if (-not (Test-Path $python)) {
    Write-Step 'Creating the Python virtual environment'
    $systemPython = 'python'
    if (Get-Command py -ErrorAction SilentlyContinue) { $systemPython = 'py' }
    & $systemPython -m venv (Join-Path $backend '.venv')
    Assert-LastExit 'Creating the virtual environment (is Python 3.12 or newer installed?)'
}

if ($Install -or -not (Test-Path (Join-Path $backend '.venv\Scripts\uvicorn.exe'))) {
    Write-Step 'Installing backend packages'
    Push-Location $backend
    try {
        & $python -m pip install -e '.[dev]'
        Assert-LastExit 'Installing backend packages'
    } finally { Pop-Location }
}

# --- Settings ---
if (-not (Test-Path $envFile)) {
    Write-Step 'Creating backend\.env'
    Copy-Item (Join-Path $backend '.env.example') $envFile
}

$settings = [IO.File]::ReadAllText($envFile)
if ($settings -match '(?m)^JWT_SECRET=[ \t]*\r?$') {
    Write-Step 'Generating JWT_SECRET'
    $secret = & $python -c 'import secrets; print(secrets.token_urlsafe(48))'
    Assert-LastExit 'Generating JWT_SECRET'
    $settings = $settings -replace '(?m)^JWT_SECRET=[ \t]*(?=\r?$)', "JWT_SECRET=$secret"
    # WriteAllText adds no BOM. A BOM would break the first setting in the file.
    [IO.File]::WriteAllText($envFile, $settings)
}

# --- Database ---
$dbPort = $null
if ($settings -match '(?m)^DATABASE_URL=\S*@(localhost|127\.0\.0\.1):(\d+)/') {
    $dbPort = [int]$Matches[2]
    if (-not (Test-Listening $dbPort)) {
        throw "Nothing is listening on database port $dbPort. Start PostgreSQL (see: Get-Service postgresql*) or fix DATABASE_URL in backend\.env."
    }
}

Write-Step 'Updating the database tables'
Push-Location $backend
try {
    & $python -m alembic upgrade head
    if ($LASTEXITCODE -ne 0) {
        throw "Could not update the database. Check DATABASE_URL in backend\.env (port used: $dbPort)."
    }
} finally { Pop-Location }

# --- Frontend dependencies ---
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw 'npm was not found. Install Node.js 22 or newer, then open a new terminal.'
}

if ($Install -or -not (Test-Path (Join-Path $frontend 'node_modules\.bin\vite.cmd'))) {
    Write-Step 'Installing frontend packages'
    Push-Location $frontend
    try {
        & npm.cmd install
        Assert-LastExit 'Installing frontend packages'
    } finally { Pop-Location }
}

# --- Start both servers, each in its own window ---
if (Test-Listening 8000) {
    Write-Host 'Port 8000 is already in use, so the backend was not started again.' -ForegroundColor Yellow
} else {
    Write-Step 'Starting the backend'
    Start-Process cmd.exe -WorkingDirectory $backend -ArgumentList '/k', '.venv\Scripts\python.exe -m uvicorn app.main:app --reload'
}

if (Test-Listening 5173) {
    Write-Host 'Port 5173 is already in use, so the frontend was not started again.' -ForegroundColor Yellow
} else {
    Write-Step 'Starting the frontend'
    Start-Process cmd.exe -WorkingDirectory $frontend -ArgumentList '/k', 'npm.cmd run dev'
}

Write-Step 'Waiting for the app'
$deadline = (Get-Date).AddSeconds(60)
while (-not ((Test-Listening 8000) -and (Test-Listening 5173))) {
    if ((Get-Date) -gt $deadline) {
        throw 'The app did not start within 60 seconds. Check the backend and frontend windows for errors.'
    }
    Start-Sleep -Seconds 1
}

Start-Process 'http://localhost:5173'
Write-Host 'The app is running at http://localhost:5173 (organiser area: /admin).' -ForegroundColor Green
Write-Host 'To stop it, close the backend and frontend windows.'
