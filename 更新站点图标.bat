@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo.
echo ============================================
echo   更新站点图标
echo ============================================
echo.
echo 会去每个站的首页找图标，下载到 src\site-icons-raw\
echo 抓不到的站不影响页面，会显示成首字方块。
echo.
echo 正在运行，站点多的话要几分钟，别关窗口……
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\fetch-icons.ps1"
if errorlevel 1 (
  echo.
  echo 出错了。如果提示「无法加载文件，未对文件进行数字签名」，
  echo 说明系统策略拦住了，可以右键这个 bat「以管理员身份运行」再试。
  echo.
  pause
)
endlocal
