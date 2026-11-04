@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo.
echo ============================================
echo   本地预览
echo ============================================
echo.
echo 会在 http://127.0.0.1:8080 起一个本地服务，
echo 用它看才准：直接双击 html 打开时，404 页和一些相对路径是错的。
echo.
echo 关掉这个窗口就等于关掉服务。
echo.

if not exist "dist\index.html" (
  echo [停] 没找到 dist\index.html，先去「生成网站.html」点一次生成。
  echo.
  pause
  exit /b 1
)

cd dist

where py >nul 2>nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:8080/"
  py -m http.server 8080
  goto done
)

where python >nul 2>nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:8080/"
  python -m http.server 8080
  goto done
)

where node >nul 2>nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:8080/"
  node -e "const h=require('http'),f=require('fs'),p=require('path');h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const fp=p.join(process.cwd(),u);f.readFile(fp,(e,b)=>{if(e){s.writeHead(404,{'content-type':'text/html; charset=utf-8'});f.readFile('404.html',(e2,b2)=>{s.end(e2?'404':b2)});}else{const t={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'}[p.extname(fp)]||'application/octet-stream';s.writeHead(200,{'content-type':t});s.end(b);}});}).listen(8080,()=>console.log('http://127.0.0.1:8080'));"
  goto done
)

echo [停] 这台机器上没找到 Python 或 Node，装一个再用这个 bat。
echo      或者直接双击 dist\index.html 凑合看（404 页会没样式）。
echo.
pause

:done
endlocal
