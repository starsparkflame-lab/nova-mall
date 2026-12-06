@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================
echo   NovaMall 交易中台 - 启动
echo ============================================
echo.

if not exist "web\node_modules" (
  echo [1/3] 安装前端依赖...
  pushd web
  call npm install --no-audit --no-fund --registry=https://registry.npmmirror.com
  popd
) else (
  echo [1/3] 前端依赖已存在，跳过
)

echo [2/3] 编译 TypeScript -> server/src/main/resources/static/js
pushd web
call npx tsc -p tsconfig.json
if errorlevel 1 (
  echo 编译失败，请检查 Node 环境
  popd
  pause
  exit /b 1
)
copy /y index.html "..\server\src\main\resources\static\index.html" >nul
popd

echo [3/3] 启动 Spring Boot（端口 18081）...
cd server
call mvn -q -DskipTests spring-boot:run

pause
