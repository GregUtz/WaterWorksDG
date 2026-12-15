[CmdletBinding()]
param(
    [string]$Bucket = "gs://www.waterworksdg.com",
    [switch]$Deploy,
    [switch]$Delete,
    [switch]$UseGsutil
)

# Publishes the repo to the website bucket. Without -Deploy it only previews
# what would change. -Delete also removes live files that are gone locally.

$ErrorActionPreference = "Stop"

function Test-Command {
    param([string]$Name)
    return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $repoRoot

$excludePattern = "(^|[\\/])\.git([\\/]|$)|(^|[\\/])tools([\\/]|$)|(^|[\\/])tmp([\\/]|$)|(^|[\\/])server\..*\.log$|(^|[\\/])\.gitignore$|(^|[\\/])README\.md$|(^|[\\/])CLAUDE\.md$|(^|[\\/])\.claude([\\/]|$)|(^|[\\/])test1?\.html$|(^|[\\/])names\.txt$"

# Files that change from week to week. no-cache makes browsers and Cloudflare
# check for a new copy on every visit.
$cacheControl = "no-cache, max-age=0, must-revalidate"
$noCache = @(
    "$Bucket/*.html",
    "$Bucket/robots.txt",
    "$Bucket/sitemap.xml",
    "$Bucket/feed.xml",
    "$Bucket/assets/**",
    "$Bucket/data/**",
    "$Bucket/week/*.html",
    "$Bucket/next/*.html"
)

# The old leaderboard address has no file extension, so it needs its type set.
$oldLeaderboard = "$Bucket/2026-leaderboard"

Write-Host "WaterWorksDG deploy"
Write-Host "Source: $repoRoot"
Write-Host "Target: $Bucket"

if (-not $Deploy) {
    Write-Host "Mode: dry run. Add -Deploy to upload changes."
}
elseif ($Delete) {
    Write-Host "Mode: deploy with destination cleanup."
}
else {
    Write-Host "Mode: deploy."
}

if (-not $UseGsutil -and (Test-Command "gcloud")) {
    $args = @(
        "storage",
        "rsync",
        ".",
        $Bucket,
        "--recursive",
        "--exclude=$excludePattern"
    )

    if (-not $Deploy) {
        $args += "--dry-run"
    }

    if ($Deploy -and $Delete) {
        $args += "--delete-unmatched-destination-objects"
    }

    & gcloud @args
    $exitCode = $LASTEXITCODE

    if ($exitCode -eq 0 -and $Deploy) {
        Write-Host "Setting no-cache metadata on pages, data and assets."
        & gcloud storage objects update @noCache "--cache-control=$cacheControl"
        $exitCode = $LASTEXITCODE
    }

    if ($exitCode -eq 0 -and $Deploy) {
        Write-Host "Setting HTML metadata on the old leaderboard address."
        & gcloud storage objects update $oldLeaderboard --content-type="text/html" "--cache-control=$cacheControl"
        $exitCode = $LASTEXITCODE
    }

    if ($exitCode -eq 0 -and $Deploy) {
        Write-Host "Live at https://www.waterworksdg.com/"
    }

    exit $exitCode
}

if (Test-Command "gsutil") {
    $args = @(
        "-m",
        "rsync",
        "-r",
        "-x",
        $excludePattern
    )

    if (-not $Deploy) {
        $args += "-n"
    }

    if ($Deploy -and $Delete) {
        $args += "-d"
    }

    $args += @(".", $Bucket)

    & gsutil @args
    $exitCode = $LASTEXITCODE

    if ($exitCode -eq 0 -and $Deploy) {
        Write-Host "Setting no-cache metadata on pages, data and assets."
        & gsutil -m setmeta -h "Cache-Control:$cacheControl" @noCache
        $exitCode = $LASTEXITCODE
    }

    if ($exitCode -eq 0 -and $Deploy) {
        Write-Host "Setting HTML metadata on the old leaderboard address."
        & gsutil setmeta -h "Content-Type:text/html" -h "Cache-Control:$cacheControl" $oldLeaderboard
        $exitCode = $LASTEXITCODE
    }

    exit $exitCode
}

$message = @"
Google Cloud CLI was not found.

Install the Google Cloud CLI, then authenticate:
  gcloud auth login

After that, preview the live sync:
  .\tools\deploy-gcs.ps1

When the preview looks right, deploy:
  .\tools\deploy-gcs.ps1 -Deploy
"@

Write-Host $message -ForegroundColor Red
exit 1
