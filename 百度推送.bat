@echo off
chcp 936 >/dev/null
setlocal
cd /d "%~dp0."

echo.
echo ============================================
echo  百度推送（每日收录提交）
echo ============================================
echo.
echo  作用：把本站页面提交给百度，帮助收录。
echo  每天最多推 3 条，按优先级自动挑，不用自己选。
echo  同一页面 14 天内不会重复推。
echo.

set "ARGS=%*"
if not "%ARGS%"=="" goto run_quiet

set "N="
set /p "N=今天推几条？直接回车=3 条（配额少就填 1 或 2）："
if "%N%"=="" set "N=3"
set "ARGS=--limit %N%"

:run
echo.
py -3 "_verify\baidu_push.py" %ARGS%
echo.
echo 只想看今天会推哪几条、不真正提交：运行本文件时加 --dry-run
echo.
pause
exit /b

:run_quiet
py -3 "_verify\baidu_push.py" %ARGS%
exit /b
