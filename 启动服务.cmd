@echo off
chcp 65001 >nul
title NovaMall 服务 - 启动
cd /d "%~dp0"

echo ============================================
echo   NovaMall 交易中台  后台启动
echo ============================================
echo.

if not exist "server\target\nova-mall.jar" (
  echo [1/2] 未找到 jar，正在打包...
  cd server
  call mvn -q -DskipTests package
  cd ..
  if not exist "server\target\nova-mall.jar" (
    echo 打包失败，请检查是否装了 JDK 17 和 Maven
    pause
    exit /b 1
  )
)

echo [1/2] 检查端口 18081...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":18081" ^| findstr "LISTENING"') do (
  echo     端口已被进程 %%a 占用，先停止它
  taskkill /PID %%a /F >nul 2>&1
)

echo [2/2] 后台启动服务（关闭本窗口不影响运行）...
start "NovaMall-Server" /min cmd /c "cd /d %~dp0server && java -jar target\nova-mall.jar > logs.txt 2>&1"

echo.
echo     等待服务就绪...
set /a n=0
:wait
timeout /t 2 /nobreak >nul
set /a n+=1
curl -s -o nul -w "" http://127.0.0.1:18081/api/ping 2>nul
if %errorlevel% neq 0 (
  if %n% lss 20 goto wait
  echo     启动超时，请查看 server\logs.txt
  pause
  exit /b 1
)

echo.
echo ============================================
echo   启动完成
echo ============================================
echo.
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        echo   商城:  http://%%b:18081/shop.html
        echo   后台:  http://%%b:18081/
    )
)
echo.
echo   停止服务请运行「停止服务.cmd」
echo.
pause
