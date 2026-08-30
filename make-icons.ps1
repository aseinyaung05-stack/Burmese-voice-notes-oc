Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "icons"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-MicBitmap([int]$size, [bool]$maskable) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

    $rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(255, 99, 102, 241),
        [System.Drawing.Color]::FromArgb(255, 217, 70, 239),
        45)
    $g.FillRectangle($brush, $rect)

    $white = [System.Drawing.Brushes]::White
    $cx = $size / 2
    if ($maskable) { $k = 0.52 } else { $k = 0.64 }

    $bw = $size * 0.20 * ($k / 0.64)
    $bh = $size * 0.34 * ($k / 0.64)
    $bx = $cx - $bw / 2
    $byTop = $cx - $bh / 2 - $size * 0.02

    $capH = $bw
    $g.FillEllipse($white, $bx, $byTop, $bw, $capH)
    $midY = $byTop + $capH / 2
    $midH = $bh - $capH
    $g.FillRectangle($white, $bx, $midY, $bw, $midH)
    $g.FillEllipse($white, $bx, $byTop + $bh - $capH, $bw, $capH)

    $pw = [Math]::Max(4, [int]($size * 0.038 * ($k / 0.64)))
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, $pw)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

    $aw = $bw * 1.55
    $ah = $bh * 1.00
    $ax = $cx - $aw / 2
    $ay = $byTop - $ah * 0.06
    $g.DrawArc($pen, $ax, $ay, $aw, $ah, 180, 180)

    $barW = $bw * 1.05
    $barH = $pw
    $barY = $ay + $ah + $pw * 0.9
    $g.FillRectangle($white, $cx - $barW / 2, $barY, $barW, $barH)

    $g.Dispose()
    return $bmp
}

function Save-Png([System.Drawing.Bitmap]$bmp, [string]$path) {
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Save-Resized([System.Drawing.Bitmap]$src, [int]$size, [string]$path) {
    $r = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($r)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($src, 0, 0, $size, $size)
    $g.Dispose()
    Save-Png $r $path
    $r.Dispose()
}

$i512 = New-MicBitmap 512 $false
Save-Png $i512 (Join-Path $outDir "icon-512.png")
Save-Resized $i512 192 (Join-Path $outDir "icon-192.png")
Save-Resized $i512 180 (Join-Path $outDir "apple-touch-icon.png")
$i512.Dispose()

$m512 = New-MicBitmap 512 $true
Save-Png $m512 (Join-Path $outDir "icon-maskable-512.png")
$m512.Dispose()

Write-Output "Icons written to $outDir"
Get-ChildItem $outDir | Format-Table Name, Length
