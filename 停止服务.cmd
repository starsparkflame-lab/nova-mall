@echo off
chcp 65001 >nul
title NovaMall 服务 - 停止
cd /d "%~dp0"

echo 正在停止 NovaMall 服务...
set found=0
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":18081" ^| findstr "LISTENING"') do (
  echo   结束进程 %%a
  taskkill /PID %%a /F >nul 2>&1
  set found=1
)

if "%found%"=="0" (
  echo   没有正在运行的服务
) else (
  echo.
  echo   已停止
)
timeout /t 2 /nobreak >nul
