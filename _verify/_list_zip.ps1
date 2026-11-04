Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$zip = Get-ChildItem $root -Filter 'dist-*.zip' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$z = [IO.Compression.ZipFile]::OpenRead($zip.FullName)
Write-Host ("zip    : " + $zip.Name)
Write-Host ("entries: " + $z.Entries.Count)
$top = $z.Entries | ForEach-Object { ($_.FullName -split '/')[0] } | Sort-Object -Unique
Write-Host ("top    : " + ($top -join ', '))
$z.Dispose()
