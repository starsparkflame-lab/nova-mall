<#
.SYNOPSIS
  一键把 NovaMall 部署到 Linux 服务器（jar + systemd 开机自启）

.EXAMPLE
  # 用密钥
  .\deploy-server.ps1 -Server 1.2.3.4 -User root -KeyFile "$HOME\.ssh\id_rsa"

  # 用密码（需要服务器装了 sshpass，或用交互式 ssh）
  .\deploy-server.ps1 -Server 1.2.3.4 -User root

.NOTES
  要求：本机有 ssh / scp；服务器是 x86_64 Linux，能联网（首次装 JDK）
#>
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [string]$User = "root",
  [string]$KeyFile = "",
  [int]$Port = 22,
  [int]$AppPort = 18081,
  [string]$RemoteDir = "/opt/novamall"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$jar = Join-Path $root "server\target\nova-mall.jar"

function Info($msg) { Write-Host "[deploy] $msg" -ForegroundColor Cyan }
function Ok($msg)   { Write-Host "[  ok  ] $msg" -ForegroundColor Green }
function Die($msg)  { Write-Host "[ fail ] $msg" -ForegroundColor Red; exit 1 }

# ---------- 0. 本地准备 ----------
if (-not (Test-Path $jar)) {
  Info "未找到 jar，先打包..."
  Push-Location (Join-Path $root "server")
  mvn -q -DskipTests package
  Pop-Location
  if (-not (Test-Path $jar)) { Die "打包失败" }
}
$size = [math]::Round((Get-Item $jar).Length / 1MB, 1)
Ok "jar 就绪：$size MB"

$sshArgs = @("-p", "$Port", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
$scpArgs = @("-P", "$Port", "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=accept-new")
if ($KeyFile) {
  if (-not (Test-Path $KeyFile)) { Die "密钥文件不存在：$KeyFile" }
  $sshArgs += @("-i", $KeyFile)
  $scpArgs += @("-i", $KeyFile)
}
$target = "$User@$Server"

# ---------- 1. 连通性 ----------
Info "测试 SSH 连接 $target ..."
$probe = & ssh @sshArgs $target "echo NOVAMALL_OK; uname -m" 2>&1
if ("$probe" -notmatch "NOVAMALL_OK") {
  Die "连接失败。请确认：IP、用户、端口、密钥；或服务器安全组放行了 $Port 端口。`n$probe"
}
$arch = ("$probe" -split "`n")[-1].Trim()
Ok "已连接，架构 $arch"

# ---------- 2. 环境检查（缺 JDK 就装） ----------
Info "检查服务器 Java 环境..."
$javaOk = & ssh @sshArgs $target "command -v java >/dev/null 2>&1 && java -version 2>&1 | head -1 || echo NOJAVA" 2>&1
if ("$javaOk" -match "NOJAVA") {
  Info "未安装 Java，尝试自动安装 JDK 17..."
  $install = & ssh @sshArgs $target "if command -v apt-get >/dev/null; then apt-get update -qq && apt-get install -y -qq openjdk-17-jre-headless; elif command -v yum >/dev/null; then yum install -y -q java-17-openjdk-headless; elif command -v dnf >/dev/null; then dnf install -y -q java-17-openjdk-headless; else echo NO_PKG_MANAGER; fi" 2>&1
  $check2 = & ssh @sshArgs $target "command -v java >/dev/null 2>&1 && echo INSTALLED || echo MISSING" 2>&1
  if ("$check2" -notmatch "INSTALLED") { Die "JDK 安装失败，请手动安装 Java 17 后重试`n$install" }
  Ok "JDK 已安装"
} else {
  Ok "服务器已有 Java：$javaOk"
}

# ---------- 3. 上传 ----------
Info "创建目录并上传 jar..."
& ssh @sshArgs $target "mkdir -p $RemoteDir && mkdir -p $RemoteDir/data" | Out-Null
& scp @scpArgs $jar "${target}:$RemoteDir/nova-mall.jar" | Out-Null
Ok "jar 已上传到 $RemoteDir/nova-mall.jar"

# ---------- 4. systemd ----------
Info "安装 systemd 服务（开机自启）..."
$unit = @"
[Unit]
Description=NovaMall Trade Platform
After=network.target

[Service]
Type=simple
User=$User
WorkingDirectory=$RemoteDir
ExecStart=/usr/bin/java -Xms256m -Xmx512m -jar $RemoteDir/nova-mall.jar --server.port=$AppPort
SuccessExitStatus=143
Restart=always
RestartSec=5
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
"@
$tmp = Join-Path $env:TEMP "novamall.service"
[System.IO.File]::WriteAllText($tmp, $unit, (New-Object System.Text.UTF8Encoding($false)))
& scp @scpArgs $tmp "${target}:/etc/systemd/system/novamall.service" | Out-Null
& ssh @sshArgs $target "systemctl daemon-reload && systemctl enable novamall >/dev/null 2>&1 && (systemctl restart novamall || systemctl start novamall)" | Out-Null
Ok "服务已安装并启动"

# ---------- 5. 验证 ----------
Info "等待服务就绪..."
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Seconds 3
  $ping = & ssh @sshArgs $target "curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$AppPort/api/ping" 2>&1
  if ("$ping" -match "200") { $ready = $true; break }
}
if (-not $ready) {
  Info "健康检查未通过，最近日志："
  & ssh @sshArgs $target "journalctl -u novamall -n 30 --no-pager"
  Die "部署未就绪"
}
Ok "健康检查通过"

# ---------- 6. 结果 ----------
Write-Host ""
Write-Host "============================================" -ForegroundColor Green
Write-Host "  部署完成" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor Green
Write-Host "  商城:  http://${Server}:$AppPort/shop.html"
Write-Host "  后台:  http://${Server}:$AppPort/"
Write-Host ""
Write-Host "  查看日志: ssh $target 'journalctl -u novamall -f'"
Write-Host "  重启服务: ssh $target 'systemctl restart novamall'"
Write-Host ""
Write-Host "  注意: 云服务器需要在安全组放行 $AppPort 端口" -ForegroundColor Yellow
