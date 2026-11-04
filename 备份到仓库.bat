@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo  Backup this project to a git remote
echo ==========================================
echo.

where git >nul 2>nul
if errorlevel 1 goto NOGIT

git remote get-url origin >nul 2>nul
if errorlevel 1 goto NOREMOTE

echo [1/3] staging changes ...
git add -A

echo [2/3] committing ...
git commit -m "backup" >nul 2>nul
if errorlevel 1 echo       nothing new to commit, skip.

echo [3/3] pushing ...
git push
if errorlevel 1 goto PUSHFAIL

echo.
echo Done. Remote is up to date.
goto END

:NOGIT
echo [!] git not found. Install it first:
echo     https://git-scm.com/download/win
goto END

:NOREMOTE
echo [!] No remote configured yet. Run this once in this folder:
echo.
echo     git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
echo.
goto END

:PUSHFAIL
echo.
echo [!] Push failed. Usual reasons:
echo     1. not logged in / no personal access token
echo     2. cannot reach github.com from your network
echo        (use Gitee instead, or a proxy)
goto END

:END
echo.
pause
