$root = (Get-Location).Path
$src = Join-Path $root "src\css\site.css"
$tmp = Join-Path $root "src\css\_site.recovered.css"
$utf8 = New-Object Text.UTF8Encoding($false)
$s = [IO.File]::ReadAllText($src, $utf8)
$gbk = [Text.Encoding]::GetEncoding(936)
$bytes = $gbk.GetBytes($s)
[IO.File]::WriteAllBytes($tmp, $bytes)
$check = [IO.File]::ReadAllText($tmp, $utf8)
$n = [Math]::Min(120, $check.Length)
Write-Output ("HEAD: " + $check.Substring(0, $n))
Write-Output ("len=" + $check.Length + " catpills=" + $check.Contains(".cat-pills"))
