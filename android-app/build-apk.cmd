@echo off
setlocal
chcp 65001 >nul
title NovaMall APK Builder

set SDK=E:\ceshi\Android\Sdk
set BT=%SDK%\build-tools\36.1.0
set AJAR=%SDK%\platforms\android-36\android.jar
set JAVA_HOME=D:\soft\jdk-17.0.19+10
set PATH=%JAVA_HOME%\bin;%BT%;%PATH%

rem ===== 签名配置（本地自行设置，不要提交到仓库）=====
rem set KS_FILE=build\novamall.keystore
rem set KS_ALIAS=novamall
rem set KS_PASS=你的签名密码
if "%KS_FILE%"==""  set KS_FILE=build\novamall.keystore
if "%KS_ALIAS%"=="" set KS_ALIAS=novamall
if "%KS_PASS%"==""  (
  echo [错误] 未设置 KS_PASS 环境变量，无法签名
  echo 请先执行: set KS_PASS=你的签名密码
  exit /b 1
)

cd /d "%~dp0"

echo [1/7] 清理
if exist build rmdir /s /q build
mkdir build\compiled 2>nul
mkdir build\gen 2>nul
mkdir build\obj 2>nul
mkdir build\dex 2>nul

echo [2/7] 编译资源
call aapt2 compile --dir res -o build\compiled\res.zip || goto :fail

echo [3/7] 链接资源
call aapt2 link -o build\base.apk -I "%AJAR%" --manifest AndroidManifest.xml --java build\gen --min-sdk-version 21 --target-sdk-version 34 --version-code 2 --version-name "1.1.0" build\compiled\res.zip || goto :fail

echo [4/7] 编译 Java
call javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "%AJAR%" -classpath "%AJAR%" -d build\obj src\com\stellaborne\mall\MainActivity.java build\gen\com\stellaborne\mall\R.java || goto :fail

echo [5/7] 转 dex
dir /b /s build\obj\*.class > build\classes.txt
call d8 --lib "%AJAR%" --min-api 21 --output build\dex @"build\classes.txt" || goto :fail

echo [6/7] 打包 APK
copy build\base.apk build\unsigned.apk >nul
pushd build\dex
call aapt add ..\unsigned.apk classes.dex || goto :fail_err
popd
call zipalign -f -p 4 build\unsigned.apk build\aligned.apk || goto :fail

echo [7/7] 签名
call apksigner sign --ks "%KS_FILE%" --ks-key-alias "%KS_ALIAS%" --ks-pass pass:"%KS_PASS%" --key-pass pass:"%KS_PASS%" --out NovaMall-1.1.0.apk build\aligned.apk || goto :fail
call apksigner verify NovaMall-1.1.0.apk || goto :fail

echo.
echo ============================================
echo   构建成功: NovaMall-1.1.0.apk
echo ============================================
dir /b NovaMall-1.1.0.apk
exit /b 0

:fail_err
popd
:fail
echo.
echo 构建失败
exit /b 1
