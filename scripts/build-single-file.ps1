# Build a single-file HTML bundle (inline CSS + JS) and write it to the repo root index.html.
# The root index.html is the GitHub Pages artifact; the source entry is app.html.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-single-file.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

Write-Host '[1/3] npm run build ...'
npm run build | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'build failed' }

$distDir = Join-Path $root 'dist'
$entryPath = Join-Path $distDir 'app.html'
if (-not (Test-Path -LiteralPath $entryPath)) { throw "missing build output: $entryPath" }
$html = Get-Content -LiteralPath $entryPath -Raw -Encoding UTF8

# Inline CSS (possibly multiple bundles)
$cssMatches = [regex]::Matches($html, '<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>')
foreach ($cssMatch in $cssMatches) {
    $cssFile = Join-Path $distDir ($cssMatch.Groups[1].Value -replace '^/', '' -replace '/', '\')
    $css = Get-Content -LiteralPath $cssFile -Raw -Encoding UTF8
    $html = $html.Replace($cssMatch.Value, "<style>`n$css`n</style>")
    Write-Host ("  inline CSS: {0:N1} KB" -f ((Get-Item $cssFile).Length / 1KB))
}

# Inline the entry module script
$jsMatch = [regex]::Match($html, '<script type="module"[^>]*src="([^"]+)"[^>]*></script>')
if ($jsMatch.Success) {
    $jsFile = Join-Path $distDir ($jsMatch.Groups[1].Value -replace '^/', '' -replace '/', '\')
    $js = Get-Content -LiteralPath $jsFile -Raw -Encoding UTF8
    $js = $js.Replace('</script', '<\/script')
    $html = $html.Replace($jsMatch.Value, "<script type=`"module`">`n$js`n</script>")
    Write-Host ("  inline JS: {0:N1} KB" -f ((Get-Item $jsFile).Length / 1KB))
} else {
    throw 'entry module script not found'
}

$outPath = Join-Path $root 'index.html'
[System.IO.File]::WriteAllText($outPath, $html, (New-Object System.Text.UTF8Encoding($false)))

$size = (Get-Item $outPath).Length
Write-Host ("[2/3] output: {0} ({1:N2} MB)" -f $outPath, ($size / 1MB))

if ($html -match 'src="/assets/' -or $html -match 'href="/assets/') {
    throw 'external asset references remain'
}
Write-Host '[3/3] OK: no external JS/CSS references'
