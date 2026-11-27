# 把 Vite 生产构建打包成单文件 HTML（CSS/JS 全内联）
# 用法：pwsh -File .\scripts\build-single-file.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

Write-Host '[1/3] npm run build ...'
npm run build | Out-Null
if ($LASTEXITCODE -ne 0) { throw '构建失败' }

$distDir = Join-Path $root 'dist'
$indexPath = Join-Path $distDir 'index.html'
$html = Get-Content -LiteralPath $indexPath -Raw -Encoding UTF8

# 内联 CSS
$cssMatch = [regex]::Match($html, '<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>')
if ($cssMatch.Success) {
    $cssFile = Join-Path $distDir ($cssMatch.Groups[1].Value -replace '^/', '' -replace '/', '\')
    $css = Get-Content -LiteralPath $cssFile -Raw -Encoding UTF8
    $html = $html.Replace($cssMatch.Value, "<style>`n$css`n</style>")
    Write-Host "  内联 CSS: $([math]::Round((Get-Item $cssFile).Length / 1KB, 1)) KB"
}

# 内联 JS（转义可能提前闭合的 </script）
$jsMatch = [regex]::Match($html, '<script type="module"[^>]*src="([^"]+)"[^>]*></script>')
if ($jsMatch.Success) {
    $jsFile = Join-Path $distDir ($jsMatch.Groups[1].Value -replace '^/', '' -replace '/', '\')
    $js = Get-Content -LiteralPath $jsFile -Raw -Encoding UTF8
    $js = $js.Replace('</script', '<\/script')
    $html = $html.Replace($jsMatch.Value, "<script type=`"module`">`n$js`n</script>")
    Write-Host "  内联 JS: $([math]::Round((Get-Item $jsFile).Length / 1KB, 1)) KB"
}

$outPath = Join-Path $root 'COSMOS.html'
[System.IO.File]::WriteAllText($outPath, $html, (New-Object System.Text.UTF8Encoding($false)))

$size = (Get-Item $outPath).Length
Write-Host "[2/3] 输出: $outPath  ($([math]::Round($size / 1MB, 2)) MB)"

if ($html -match 'src="/assets/' -or $html -match 'href="/assets/') {
    throw '仍存在未内联的外部资源引用'
}
Write-Host '[3/3] 校验通过：无外部 JS/CSS 引用'
