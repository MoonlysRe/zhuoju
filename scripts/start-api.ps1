param(
    [switch]$Reload
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$pythonPath = Join-Path $repoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $pythonPath -PathType Leaf)) {
    $pythonPath = Join-Path $repoRoot ".venv/bin/python"
}
if (-not (Test-Path -LiteralPath $pythonPath -PathType Leaf)) {
    throw "Project Python environment is missing: expected .venv."
}

if (-not $env:DEEPSEEK_API_KEY) {
    $secureKey = Read-Host "DeepSeek API Key (memory only)" -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    try {
        $env:DEEPSEEK_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}

if (-not $env:DEEPSEEK_BASE_URL) {
    $env:DEEPSEEK_BASE_URL = "https://api.deepseek.com"
}
if (-not $env:DEEPSEEK_MODEL) {
    $env:DEEPSEEK_MODEL = "deepseek-flash"
}

$uvicornArguments = @(
    "-m",
    "uvicorn",
    "app.main:app",
    "--app-dir",
    "apps/api",
    "--host",
    "127.0.0.1",
    "--port",
    "8000"
)
if ($Reload) {
    $uvicornArguments += "--reload"
}

Push-Location $repoRoot
try {
    & $pythonPath @uvicornArguments
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
