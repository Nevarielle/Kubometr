# SPDX-License-Identifier: AGPL-3.0-only
# Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
param([switch]$Personal)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (!(Test-Path -LiteralPath 'vendor/webview/lib/net462/Microsoft.Web.WebView2.Core.dll')) {
    New-Item -ItemType Directory -Path vendor -Force | Out-Null
    Invoke-WebRequest -Uri https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/microsoft.web.webview2.1.0.3537.50.nupkg -OutFile vendor/webview.zip
    if ((Get-FileHash vendor/webview.zip -Algorithm SHA256).Hash -ne '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA') {
        throw 'WebView2 package checksum mismatch.'
    }
    Expand-Archive -LiteralPath vendor/webview.zip -DestinationPath vendor/webview -Force
}
node catalog.cjs
if ($LASTEXITCODE) { throw "catalog.cjs" }
if($Personal){$out='dist/personal';node build.cjs --personal}
else{$out='dist';node build.cjs}
if ($LASTEXITCODE) { throw "build.cjs" }
Add-Type -AssemblyName System.Drawing
$bitmap = [System.Drawing.Bitmap]::new(128,128)
$g = [System.Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
function Add-IconFace([string]$color,[int[]]$points) {
    $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($color))
    $vertices = for ($i=0;$i -lt $points.Count;$i+=2) { [System.Drawing.Point]::new($points[$i],$points[$i+1]) }
    $g.FillPolygon($brush, [System.Drawing.Point[]]$vertices)
    $brush.Dispose()
}
Add-IconFace '#181C24' @(64,0,125,31,125,96,64,128,3,96,3,31)
Add-IconFace '#FFC45D' @(64,6,117,33,64,60,11,33)
Add-IconFace '#E5952E' @(9,40,60,66,60,119,9,93)
Add-IconFace '#FFB443' @(68,66,119,40,119,63,68,89)
Add-IconFace '#FFB443' @(68,97,119,71,119,93,68,119)
$icon = [System.Drawing.Icon]::FromHandle($bitmap.GetHicon())
$stream = [System.IO.File]::Create((Join-Path $PSScriptRoot 'dist/Kubometr.ico'))
$icon.Save($stream)
$stream.Dispose()
$icon.Dispose()
$bitmap.Dispose()
$g.Dispose()
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$lib = 'vendor/webview/lib/net462/Microsoft.Web.WebView2'
& $compiler /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ "/out:$out/Kubometr.exe" /win32icon:dist/Kubometr.ico /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll /reference:System.IO.Compression.dll "/reference:$lib.Core.dll" "/reference:$lib.WinForms.dll" "/resource:$lib.Core.dll,Microsoft.Web.WebView2.Core" "/resource:$lib.WinForms.dll,Microsoft.Web.WebView2.WinForms" /resource:vendor/webview/runtimes/win-x64/native/WebView2Loader.dll,Loader /resource:vendor/webview/LICENSE.txt,WebView2License /resource:vendor/webview/NOTICE.txt,WebView2Notice "/resource:$out/Kubometr.html,UI" src\Windows.cs src\Library.cs src\Client.cs
if ($LASTEXITCODE) { throw 'Build failed' }
Get-Item "$out/Kubometr.exe" | Select-Object Name,Length
