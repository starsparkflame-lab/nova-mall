@echo off
chcp 65001 >nul
title NovaMall - 手机访问模式
cd /d "%~dp0"

echo ============================================
echo   NovaMall 交易中台 / 商城  手机访问
echo ============================================
echo.

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        echo   手机浏览器打开:  http://%%b:18081/shop.html
        echo   后台管理打开:    http://%%b:18081/
        echo.
    )
)

echo   * 手机和电脑需要连同一个 WiFi
echo   * 首次打开后可在浏览器菜单里「添加到主屏幕」，像 App 一样使用
echo.
echo ============================================
echo.

cd server
call mvn spring-boot:run
pause
