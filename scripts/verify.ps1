$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$requiredFiles = @(
    ".nvmrc",
    "AGENTS.md",
    "README.md",
    "LICENSE",
    "THIRD_PARTY_NOTICES.md",
    "package.json",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
    "docs/product-plan.md",
    "docs/execution-plan.md",
    "docs/execution-status.md"
)

$workspaceEntries = @(
    "apps/web",
    "packages/*",
    "vendor/cn-poetry-meter-check"
)

$requiredIgnoreEntries = @(
    "node_modules/",
    ".venv/",
    "dist/",
    ".env",
    "data/raw/",
    "data/generated/",
    "artifacts/visual/"
)

$secretFileNames = @(
    ".env",
    "id_rsa",
    "id_ed25519"
)

$secretExtensions = @(
    ".pem",
    ".key",
    ".p12",
    ".pfx"
)

function Invoke-GitCheck {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments,
        [Parameter(Mandatory = $true)]
        [string]$Description
    )

    & git @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Description failed with exit code $LASTEXITCODE."
    }
}

function Invoke-VerificationCommand {
    param(
        [Parameter(Mandatory = $true)]
        [string]$FilePath,
        [Parameter(Mandatory = $true)]
        [string]$Description,
        [string[]]$Arguments = @()
    )

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Description failed with exit code $LASTEXITCODE."
    }
}

Push-Location $repoRoot
try {
    foreach ($relativePath in $requiredFiles) {
        if (-not (Test-Path -LiteralPath $relativePath -PathType Leaf)) {
            throw "Missing required file: $relativePath"
        }
    }

    $nodeVersion = (Get-Content -LiteralPath ".nvmrc" -Raw).Trim()
    if ($nodeVersion -notmatch "^22(?:\D|$)") {
        throw ".nvmrc must declare Node.js 22; found '$nodeVersion'."
    }

    $workspaceText = Get-Content -LiteralPath "pnpm-workspace.yaml" -Raw
    foreach ($entry in $workspaceEntries) {
        if ($workspaceText -notmatch [regex]::Escape($entry)) {
            throw "pnpm-workspace.yaml is missing workspace entry: $entry"
        }
    }

    $ignoreText = Get-Content -LiteralPath ".gitignore" -Raw
    foreach ($entry in $requiredIgnoreEntries) {
        if ($ignoreText -notmatch [regex]::Escape($entry)) {
            throw ".gitignore is missing required entry: $entry"
        }
    }

    $files = Get-ChildItem -LiteralPath $repoRoot -Recurse -File -Force |
        Where-Object {
            $_.FullName -notmatch "[\\/](\.git|node_modules|\.venv|\.superpowers)[\\/]"
        }

    foreach ($file in $files) {
        $isEnvironmentFile = $file.Name -eq ".env" -or $file.Name.StartsWith(".env.")
        $isExplicitlyAllowed = $file.Name -eq ".env.example"
        if ($isEnvironmentFile -and -not $isExplicitlyAllowed) {
            throw "Sensitive environment file found: $($file.FullName)"
        }

        if ($secretFileNames -contains $file.Name) {
            throw "Private credential file found: $($file.FullName)"
        }

        if ($secretExtensions -contains $file.Extension.ToLowerInvariant()) {
            throw "Private key material found: $($file.FullName)"
        }
    }

    Invoke-GitCheck -Arguments @("diff", "--check") -Description "Working-tree whitespace check"
    Invoke-GitCheck -Arguments @("diff", "--cached", "--check") -Description "Staged whitespace check"

    $pythonPath = Join-Path $repoRoot ".venv\Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $pythonPath -PathType Leaf)) {
        $pythonPath = Join-Path $repoRoot ".venv/bin/python"
    }
    if (-not (Test-Path -LiteralPath $pythonPath -PathType Leaf)) {
        throw "Project Python environment is missing: expected .venv."
    }

    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @("lint") -Description "Lint"
    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @("typecheck") -Description "Typecheck"
    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @("test", "--", "--run") -Description "JavaScript tests"
    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @("test:launcher") -Description "Beta launcher tests"
    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @("build") -Description "Build"
    Invoke-VerificationCommand -FilePath $pythonPath -Arguments @(
        "-m", "ruff", "check", "apps/api", "scripts"
    ) -Description "Python lint"
    Invoke-VerificationCommand -FilePath $pythonPath -Arguments @(
        "-m", "pytest", "apps/api/tests", "scripts/tests", "-q"
    ) -Description "Python tests"
    Invoke-VerificationCommand -FilePath "pnpm" -Arguments @(
        "exec", "playwright", "test", "--config", "playwright.config.ts"
    ) -Description "Browser acceptance tests"
    Invoke-VerificationCommand -FilePath $pythonPath -Arguments @(
        "scripts/verify_acceptance.py"
    ) -Description "Acceptance evidence"

    Write-Host "Full verification passed."
}
finally {
    Pop-Location
}
