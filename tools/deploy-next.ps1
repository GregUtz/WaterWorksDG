[CmdletBinding()]
param(
    [string]$Bucket = "gs://www.waterworksdg.com",
    [string]$Folder = "next",
    [switch]$Deploy,
    [switch]$Delete
)

# Publishes the experimental site in next/ to its own folder in the bucket,
# https://www.waterworksdg.com/next/. It never touches the live pages at the
# bucket root. Without -Deploy it only previews what would change.

$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$source = Join-Path $repoRoot "next"
$target = "$Bucket/$Folder"
$excludePattern = "(^|[\\/])_template\.html$|(^|[\\/])README\.md$"

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    Write-Host "Google Cloud CLI was not found. Install it and run: gcloud auth login" -ForegroundColor Red
    exit 1
}

Write-Host "WaterWorksDG experimental deploy"
Write-Host "Source: $source"
Write-Host "Target: $target"
if (-not $Deploy) { Write-Host "Mode: dry run. Add -Deploy to upload." }
elseif ($Delete) { Write-Host "Mode: deploy, removing files in $target that are gone locally." }
else { Write-Host "Mode: deploy." }

$rsync = @("storage", "rsync", $source, $target, "--recursive", "--exclude=$excludePattern")
if (-not $Deploy) { $rsync += "--dry-run" }
if ($Deploy -and $Delete) { $rsync += "--delete-unmatched-destination-objects" }

& gcloud @rsync
$exitCode = $LASTEXITCODE

if ($exitCode -eq 0 -and $Deploy) {
    Write-Host "Setting no-cache metadata on the experimental site."
    & gcloud storage objects update "$target/**" --cache-control="no-cache, max-age=0, must-revalidate"
    $exitCode = $LASTEXITCODE
}

if ($exitCode -eq 0 -and $Deploy) {
    Write-Host "Live at https://www.waterworksdg.com/$Folder/"
}

exit $exitCode
