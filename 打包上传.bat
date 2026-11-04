@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo.
echo ============================================
echo   打包上传
echo ============================================
echo.
echo 会先把 dist 文件夹压成一个带日期的 zip，
echo 上传到服务器后解压，覆盖网站根目录就行。
echo.

if not exist "dist\index.html" (
  echo [停] 没找到 dist\index.html。
  echo      先在「生成网站.html」里点一次「生成网站」，再回来打包。
  echo.
  pause
  exit /b 1
)

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmm"') do set STAMP=%%i
set ZIP=dist-%STAMP%.zip

echo 正在压缩 dist 到 %ZIP% ……
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop';" ^
  "if (Test-Path '%ZIP%') { Remove-Item '%ZIP%' -Force };" ^
  "Compress-Archive -Path 'dist\*' -DestinationPath '%ZIP%' -CompressionLevel Optimal;" ^
  "$mb=[math]::Round((Get-Item '%ZIP%').Length/1MB,2);" ^
  "Write-Host ('  完成：%ZIP%  ' + $mb + ' MB')"

if errorlevel 1 (
  echo.
  echo [停] 压缩失败。可以用系统自带的「发送到 - 压缩文件夹」手动压 dist 里的内容。
  echo.
  pause
  exit /b 1
)

echo.
echo ============================================
echo   下一步
echo ============================================
echo.
echo 1. 打开当前文件夹，找到 %ZIP%
echo 2. 上传到服务器的网站根目录（就是原来放 index.html 的那一层）
echo 3. 在服务器上解压，选「覆盖同名文件」
echo 4. 浏览器打开你的域名，按 Ctrl+F5 强刷一次
echo.
echo 详细步骤和常见问题见 docs\上线操作手册-小白版.md
echo.

explorer /select,"%ZIP%"
pause
endlocal
