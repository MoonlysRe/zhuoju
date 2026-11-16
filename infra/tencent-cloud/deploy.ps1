$ErrorActionPreference = "Stop"

$required = @(
    "TENCENTCLOUD_SECRET_ID",
    "TENCENTCLOUD_SECRET_KEY",
    "TENCENTCLOUD_ENV_ID",
    "DATABASE_URL"
)

foreach ($name in $required) {
    if (-not [Environment]::GetEnvironmentVariable($name)) {
        throw "Missing required deployment environment variable: $name"
    }
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "../..")
Push-Location $repoRoot
try {
    pnpm build
    if ($LASTEXITCODE -ne 0) {
        throw "Production build failed."
    }
    Write-Host "Deployment preflight passed; web artifact is in apps/web/dist."
    Write-Host "The account-specific Tencent hosting adapter must be applied before a live deploy."
}
finally {
    Pop-Location
}
