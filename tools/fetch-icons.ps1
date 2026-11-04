# 抓取站点图标（Windows 自带 PowerShell 5.1 就能跑，不用装任何东西）
# 用法：双击根目录的「更新站点图标.bat」，或者手动执行：
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-icons.ps1
#   加 -Force 可以无视 90 天缓存全部重抓
#
# 只会把图标下载到 src/site-icons-raw/，不会改动线上文件。
# 处理成 dist 用的尺寸由生成器负责，这里只管拿到原图。

param(
  [switch]$Force,
  [int]$Days = 90,
  [int]$TimeoutSec = 8
)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $root 'sites.json'))) {
  # 脚本可能被放在别处，再从当前目录找一次
  $root = (Get-Location).Path
}
$sitesPath = Join-Path $root 'sites.json'
if (-not (Test-Path $sitesPath)) {
  Write-Host "找不到 sites.json，请把脚本放在「网站项目」文件夹里。" -ForegroundColor Red
  exit 1
}

$rawDir   = Join-Path $root 'src\site-icons-raw'
$customDir = Join-Path $root 'src\site-icons-custom'
New-Item -ItemType Directory -Force -Path $rawDir | Out-Null

Write-Host ""
Write-Host "== 抓取站点图标 ==" -ForegroundColor Cyan
Write-Host "项目目录：$root"

$json = Get-Content -Raw -Encoding UTF8 $sitesPath | ConvertFrom-Json
if (-not $json.sites) {
  Write-Host "sites.json 里没有 sites 数组，格式不对。" -ForegroundColor Red
  exit 1
}

# 站长自选页的图标一律不抓，只用首字方块
$pickCats = @()
if ($json.categories) {
  $pickCats = @($json.categories | Where-Object { $_.page -eq 'picks' } | ForEach-Object { $_.id })
}

$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36'
$report = New-Object System.Collections.ArrayList

function Add-Report($id, $url, $result, $from, $note) {
  [void]$report.Add([pscustomobject]@{ id = $id; url = $url; result = $result; from = $from; note = $note })
}

function Get-IconExt([string]$contentType, [string]$url) {
  $ct = ''
  if ($contentType) { $ct = $contentType.ToLower() }
  if ($ct -match 'svg') { return 'svg' }
  if ($ct -match 'png') { return 'png' }
  if ($ct -match 'jpe?g') { return 'jpg' }
  if ($ct -match 'webp') { return 'webp' }
  if ($ct -match 'x-icon|vnd.microsoft.icon|icon') { return 'ico' }
  $u = $url.ToLower()
  if ($u -match '\.svg($|\?)') { return 'svg' }
  if ($u -match '\.png($|\?)') { return 'png' }
  if ($u -match '\.jpe?g($|\?)') { return 'jpg' }
  if ($u -match '\.webp($|\?)') { return 'webp' }
  return 'ico'
}

function Get-Rel([string]$base, [string]$href) {
  if (-not $href) { return $null }
  $href = $href.Trim()
  if ($href -match '^data:') { return $null }
  if ($href -match '^//') { return 'https:' + $href }
  try {
    if ($href -match '^https?://') { return $href }
    $b = [Uri]$base
    return ([Uri]::new($b, $href)).AbsoluteUri
  } catch { return $null }
}

# 从首页 HTML 里找图标链接，按尺寸从大到小排
function Find-IconLinks([string]$html, [string]$baseUrl) {
  $found = New-Object System.Collections.ArrayList
  if (-not $html) { return $found }
  # 注意：不能把结果赋给 $matches，那是 PowerShell 的自动变量
  $tagList = [regex]::Matches($html, '(?is)<link\b[^>]*>')
  foreach ($tm in $tagList) {
    $tag = $tm.Value
    if ($tag -notmatch '(?i)rel\s*=\s*["'']?([^"'' >]+)') { continue }
    $rel = $Matches[1].ToLower()
    if ($rel -notmatch 'icon') { continue }
    if ($tag -notmatch '(?i)href\s*=\s*["'']([^"'']+)["'']') { continue }
    $href = $Matches[1]
    $size = 0
    if ($tag -match '(?i)sizes\s*=\s*["'']?([^"'' >]+)') {
      $sz = $Matches[1]
      if ($sz -match '(?i)any') { $size = 512 }
      elseif ($sz -match '(\d+)x(\d+)') { $size = [int]$Matches[1] * [int]$Matches[2] }
    }
    if ($size -eq 0) {
      if ($rel -match 'apple-touch') { $size = 180 * 180 }
      elseif ($rel -match 'shortcut') { $size = 16 * 16 }
      else { $size = 32 * 32 }
    }
    $full = Get-Rel $baseUrl $href
    if ($full) {
      [void]$found.Add([pscustomobject]@{ url = $full; size = $size; rel = $rel })
    }
  }
  return @($found | Sort-Object -Property size -Descending)
}

$ok = 0; $fail = 0; $skip = 0
$failList = New-Object System.Collections.ArrayList
$total = @($json.sites).Count
$i = 0

foreach ($s in $json.sites) {
  $i++
  $id = $s.id
  if (-not $id) { continue }

  if ($pickCats -contains $s.cat) {
    $skip++
    Add-Report $id $s.url '跳过' '' '站长自选页不抓图标'
    continue
  }

  # 自定义图标优先，有就不抓
  $custom = Get-ChildItem -Path $customDir -Filter "$id.*" -ErrorAction SilentlyContinue
  if ($custom) {
    $skip++
    Add-Report $id $s.url '跳过' 'src/site-icons-custom' '已经有自定义图标'
    continue
  }

  # 90 天缓存
  $exist = Get-ChildItem -Path $rawDir -Filter "$id.*" -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '_report.csv' }
  if ($exist -and -not $Force) {
    $age = (New-TimeSpan -Start $exist[0].LastWriteTime -End (Get-Date)).TotalDays
    if ($age -lt $Days) {
      $skip++
      Add-Report $id $s.url '跳过' $exist[0].Name ('上次抓取 ' + [int]$age + ' 天前')
      continue
    }
  }
  if ($exist) { $exist | Remove-Item -Force -ErrorAction SilentlyContinue }

  if ($s.url -notmatch '^https?://') {
    $fail++
    $failList.Add($id + '（网址不是 http 开头）') | Out-Null
    Add-Report $id $s.url '失败' '' '网址不是 http(s)'
    continue
  }

  Write-Host ("[{0}/{1}] {2} … " -f $i, $total, $id) -NoNewline -ForegroundColor DarkGray

  $done = $false
  $lastErr = ''

  # ① 先看首页里的 <link rel="icon">
  try {
    $resp = Invoke-WebRequest -Uri $s.url -UseBasicParsing -TimeoutSec $TimeoutSec -UserAgent $ua -MaximumRedirection 5
    $html = ''
    if ($resp.Content -is [byte[]]) {
      $html = [Text.Encoding]::UTF8.GetString($resp.Content)
    } else {
      $html = [string]$resp.Content
    }
    $links = Find-IconLinks $html $s.url
    foreach ($l in $links) {
      try {
        $r2 = Invoke-WebRequest -Uri $l.url -UseBasicParsing -TimeoutSec $TimeoutSec -UserAgent $ua -MaximumRedirection 5
        $bytes = $r2.RawContentStream.ToArray()
        if ($bytes.Length -lt 64) { continue }
        $ext = Get-IconExt ([string]$r2.Headers['Content-Type']) $l.url
        [IO.File]::WriteAllBytes((Join-Path $rawDir "$id.$ext"), $bytes)
        $ok++
        $done = $true
        Add-Report $id $s.url '成功' $l.url ('link rel=' + $l.rel + '，' + $bytes.Length + ' 字节')
        break
      } catch { $lastErr = $_.Exception.Message }
    }
  } catch {
    $lastErr = $_.Exception.Message
  }

  # ② 退到 /favicon.ico
  if (-not $done) {
    try {
      $b = [Uri]$s.url
      $ico = $b.GetLeftPart([UriPartial]::Authority) + '/favicon.ico'
      $r3 = Invoke-WebRequest -Uri $ico -UseBasicParsing -TimeoutSec $TimeoutSec -UserAgent $ua -MaximumRedirection 5
      $bytes = $r3.RawContentStream.ToArray()
      if ($bytes.Length -ge 64) {
        $ext = Get-IconExt ([string]$r3.Headers['Content-Type']) $ico
        [IO.File]::WriteAllBytes((Join-Path $rawDir "$id.$ext"), $bytes)
        $ok++
        $done = $true
        Add-Report $id $s.url '成功' $ico ('favicon.ico，' + $bytes.Length + ' 字节')
      }
    } catch { $lastErr = $_.Exception.Message }
  }

  if ($done) {
    Write-Host "好" -ForegroundColor Green
  } else {
    $fail++
    $failList.Add($id) | Out-Null
    Add-Report $id $s.url '失败' '' $lastErr
    Write-Host "失败" -ForegroundColor DarkYellow
  }

  Start-Sleep -Milliseconds 120
}

# 写报告（UTF-8 BOM，Excel 直接打开不乱码）
$csvPath = Join-Path $rawDir '_report.csv'
$report | Export-Csv -Path $csvPath -NoTypeInformation -Encoding UTF8

Write-Host ""
Write-Host "== 完成 ==" -ForegroundColor Cyan
Write-Host ("成功 {0} 个，失败 {1} 个，跳过 {2} 个" -f $ok, $fail, $skip)
if ($failList.Count -gt 0) {
  Write-Host ""
  Write-Host "失败的站（会显示成首字方块，不影响页面）：" -ForegroundColor DarkYellow
  $failList | ForEach-Object { Write-Host ("  - " + $_) }
  Write-Host ""
  Write-Host "可以到后台「站点」页签点「上传图标」手动补，或者换个网络再跑一次。"
}
Write-Host ""
Write-Host "原图在 src\site-icons-raw\，明细见 _report.csv"
Write-Host "接下来打开「生成网站.html」重新生成，图标会处理成 dist 用的尺寸。"
Write-Host ""
Read-Host "按回车关闭"
