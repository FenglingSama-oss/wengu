#requires -Version 7.0
# 不访问线上服务、个人数据库或已安装的设备配对。
[CmdletBinding()]
param([switch]$Core)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$site = Join-Path $root '服务'
$node = (Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$prior = $env:NODE_PATH
$shot = $env:PONY_NETWORK_SHOT
$uiShot = $env:PONY_UI_SHOT

function Invoke-WenguTest([string]$File, [string[]]$Arguments) {
    & $node --no-warnings $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "检查失败 $File" }
}
try {
    $env:PONY_NETWORK_SHOT = $null
    $env:PONY_UI_SHOT = $null
    $major = & $node -p "process.versions.node.split('.')[0]"
    if ([int]$major -lt 24) { throw '请使用 Node.js 24 或更新的兼容版本。' }
    if (!$Core) {
        $runtime = Join-Path $HOME '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'
        $paths = @((Join-Path $root 'node_modules'), $prior, $runtime) | Where-Object { $_ }
        $env:NODE_PATH = $paths -join [IO.Path]::PathSeparator
        & $node -e "require.resolve('playwright')" 2>$null
        if ($LASTEXITCODE) { throw '缺少 Playwright。可先用 -Core 运行核心测试。' }
        Invoke-WenguTest (Join-Path $site 'scripts/test.mjs')
    } else {
        foreach ($scriptName in 'build.mjs','validate-artifact.mjs') {
            Invoke-WenguTest (Join-Path $site "scripts/$scriptName")
        }
        foreach ($file in Get-ChildItem -LiteralPath (Join-Path $site 'scripts') -Filter 'test-*.mjs' -File | Sort-Object Name) {
            $options = if ($file.Name -eq 'test-network.mjs') { @('--data-only') } else { @() }
            Invoke-WenguTest $file.FullName $options
        }
    }
    Invoke-WenguTest (Join-Path $PSScriptRoot '镜像接收.mjs')
    Invoke-WenguTest (Join-Path $PSScriptRoot '镜像测试.mjs') @($site)
    if ($Core) { Write-Output '温故核心测试通过，未启动浏览器。' }
    else {
        Invoke-WenguTest (Join-Path $PSScriptRoot '页面回放.mjs') @((Join-Path $site 'worker/learning/page.js'))
        Write-Output '温故完整隔离回归通过。'
    }
} finally {
    $env:NODE_PATH = $prior
    $env:PONY_NETWORK_SHOT = $shot
    $env:PONY_UI_SHOT = $uiShot
}
