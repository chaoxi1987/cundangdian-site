$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$zip = Join-Path $root "dist-$stamp.zip"

if (-not (Test-Path (Join-Path $dist 'index.html'))) {
  throw "dist/index.html missing - run the generator first"
}

# copy deployment instructions into the package so the deployer sees it on unzip
$doc = Get-ChildItem (Join-Path $root 'docs') -Filter '*2026-11-04.md' |
  Where-Object { $_.Name -like '*2026-11-04*' -and $_.Length -gt 3000 } |
  Sort-Object Length -Descending | Select-Object -First 1
$readme = Join-Path $dist 'DEPLOY.md'
if ($doc) { Copy-Item $doc.FullName $readme -Force }

if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $dist '*') -DestinationPath $zip -CompressionLevel Optimal

$size = [math]::Round((Get-Item $zip).Length / 1MB, 2)
$count = (Get-ChildItem $dist -Recurse -File).Count
$top = (Get-ChildItem $dist | Select-Object -ExpandProperty Name) -join ', '
Write-Host "zip : $zip"
Write-Host "size: $size MB, files: $count"
Write-Host "root: $top"

Remove-Item $readme -Force -ErrorAction SilentlyContinue
