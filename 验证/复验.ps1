#requires -Version 7.0
# 隔离复验，只运行构建脚本、内存数据库测试及可选的浏览器回放。
[CmdletBinding()]
param([switch]$Core)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$site = Join-Path $root '服务'
$oldPath = $env:NODE_PATH
function Invoke-WenguCheck([string]$File) {
    node --no-warnings $File
    if ($LASTEXITCODE -ne 0) { throw "复验失败 $File" }
}
try {
    foreach ($script in 'build.mjs','validate-artifact.mjs','test.mjs') {
        Invoke-WenguCheck (Join-Path $site "scripts/$script")
    }
    if (!$Core) {
        $paths = @((Join-Path $site 'node_modules'), $oldPath) | Where-Object { $_ }
        $env:NODE_PATH = $paths -join [IO.Path]::PathSeparator
        Invoke-WenguCheck (Join-Path $PSScriptRoot '页面回放.mjs')
    }
    Write-Output '隔离复验通过。'
} finally {
    $env:NODE_PATH = $oldPath
}
