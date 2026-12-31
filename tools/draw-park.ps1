$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$art = Join-Path $PSScriptRoot '../art'

function Color($hex) { [Drawing.ColorTranslator]::FromHtml($hex) }

function Brush($hex) {
    [Drawing.SolidBrush]::new((Color $hex))
}

function Oval($hex, $x, $y, $width, $height) {
    $paint = Brush $hex
    try { $canvas.FillEllipse($paint, $x, $y, $width, $height) }
    finally { $paint.Dispose() }
}

function RoundRect($hex, $x, $y, $width, $height, $radius) {
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    $paint = Brush $hex
    $d = 2 * $radius
    try {
        $path.AddArc($x, $y, $d, $d, 180, 90)
        $path.AddArc(($x + $width - $d), $y, $d, $d, 270, 90)
        $path.AddArc(($x + $width - $d), ($y + $height - $d), $d, $d, 0, 90)
        $path.AddArc($x, ($y + $height - $d), $d, $d, 90, 90)
        $path.CloseFigure()
        $canvas.FillPath($paint, $path)
    } finally { $path.Dispose(); $paint.Dispose() }
}

function Polygon($hex, $coordinates) {
    $points = for ($i = 0; $i -lt $coordinates.Count; $i += 2) {
        [Drawing.PointF]::new($coordinates[$i], $coordinates[$i + 1])
    }
    $paint = Brush $hex
    try { $canvas.FillPolygon($paint, [Drawing.PointF[]]$points) }
    finally { $paint.Dispose() }
}

function Stroke($hex, $weight, $x1, $y1, $x2, $y2) {
    $pen = [Drawing.Pen]::new((Color $hex), $weight)
    $pen.StartCap = $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
    try { $canvas.DrawLine($pen, $x1, $y1, $x2, $y2) }
    finally { $pen.Dispose() }
}

function Spark($hex, $x, $y, $radius) {
    Stroke $hex 2 ($x - $radius) $y ($x + $radius) $y
    Stroke $hex 2 $x ($y - $radius) $x ($y + $radius)
}

function Picture($name, $width, $height, $draw) {
    $bitmap = [Drawing.Bitmap]::new((2 * $width), (2 * $height))
    $canvas = [Drawing.Graphics]::FromImage($bitmap)
    $canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $canvas.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $canvas.ScaleTransform(2, 2)
    try {
        & $draw
        $bitmap.Save((Join-Path $art "$name.png"), [Drawing.Imaging.ImageFormat]::Png)
    } finally { $canvas.Dispose(); $bitmap.Dispose() }
}

function Stamp($name, $x, $y, $width, $height) {
    $img = [Drawing.Image]::FromFile((Join-Path $art "$name.png"))
    try { $canvas.DrawImage($img, [Drawing.Rectangle]::new($x, $y, $width, $height)) }
    finally { $img.Dispose() }
}

function Eyes($x, $y) {
    Oval '#293938' $x $y 4 5
    Oval '#293938' ($x + 14) $y 4 5
    Oval '#293938' ($x + 7) ($y + 6) 4 3
}

Picture sun 72 72 {
    for ($i = 0; $i -lt 8; $i++) {
        $angle = $i * [Math]::PI / 4
        $dx = [Math]::Cos($angle)
        $dy = [Math]::Sin($angle)
        Stroke '#e68e36' 4 (36 + 25 * $dx) (36 + 25 * $dy) (36 + 32 * $dx) (36 + 32 * $dy)
    }
    Oval '#b76a26' 15 15 42 42
    Oval '#ffba47' 17 17 38 38
    Oval '#ffd46d' 20 18 32 29
    Eyes 27 33
}

Picture leaf 72 72 {
    $turn = $canvas.Save()
    $canvas.TranslateTransform(36, 34)
    $canvas.RotateTransform(39)
    Oval '#2d765f' -16 -29 32 56
    Oval '#69b888' -14 -27 28 51
    Stroke '#2d765f' 3 0 -18 0 34
    Stroke '#2d765f' 2 0 0 -8 -8
    Stroke '#2d765f' 2 0 7 9 -3
    $canvas.Restore($turn)
}

Picture star 72 72 {
    $points = for ($i = 0; $i -lt 10; $i++) {
        $angle = (-0.5 + $i / 5) * [Math]::PI
        $radius = if ($i % 2 -eq 0) { 31 } else { 15 }
        36 + $radius * [Math]::Cos($angle)
        38 + $radius * [Math]::Sin($angle)
    }
    Polygon '#a96524' $points
    $turn = $canvas.Save()
    $canvas.TranslateTransform(3.6, 3.8)
    $canvas.ScaleTransform(0.90, 0.90)
    Polygon '#ffd360' $points
    $canvas.Restore($turn)
    Eyes 27 34
}

Picture berry 72 72 {
    Polygon '#9c3d53' @(13,30, 18,19, 34,16, 48,17, 58,24, 59,35, 54,46, 37,64, 31,64, 17,48)
    Polygon '#ee7884' @(15,30, 20,21, 34,19, 47,19, 56,25, 57,34, 52,45, 37,61, 32,61, 19,47)
    Polygon '#398369' @(18,19, 28,14, 33,17, 35,9, 40,9, 39,16, 49,14, 54,20, 42,20, 36,26, 31,20, 24,23)
    foreach ($point in @(@(23,30), @(35,33), @(46,28), @(28,43), @(43,41), @(35,50))) {
        Oval '#ffe0ad' $point[0] $point[1] 3 5
    }
}

Picture moon 72 72 {
    $path = [Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddBezier(49, 9, 3, 5, 0, 66, 42, 64)
    $path.AddBezier(42, 64, 55, 62, 65, 50, 64, 42)
    $path.AddBezier(64, 42, 41, 58, 25, 24, 49, 9)
    $path.CloseFigure()
    $paint = Brush '#aa9adb'
    $pen = [Drawing.Pen]::new((Color '#5c4d88'), 2)
    try { $canvas.FillPath($paint, $path); $canvas.DrawPath($pen, $path) }
    finally { $paint.Dispose(); $pen.Dispose(); $path.Dispose() }
    Oval '#d8cef2' 17 33 7 7
    Oval '#d8cef2' 25 48 5 5
    Spark '#d58a27' 54 22 5
}

Picture frog 72 72 {
    Oval '#306d60' 8 26 56 34
    Oval '#306d60' 13 14 21 24
    Oval '#306d60' 38 14 21 24
    Oval '#77bd7c' 10 27 52 31
    Oval '#77bd7c' 15 16 17 22
    Oval '#77bd7c' 40 16 17 22
    Oval '#fdf9dc' 18 20 11 13
    Oval '#fdf9dc' 43 20 11 13
    Oval '#213936' 22 23 5 7
    Oval '#213936' 45 23 5 7
    Stroke '#285c51' 2.5 29 43 42 43
    Oval '#ed9893' 15 38 9 5
    Oval '#ed9893' 48 38 9 5
}

Picture engine 72 61 {
    RoundRect '#386253' 7 38 59 12 4
    RoundRect '#e5914d' 7 13 29 32 4
    RoundRect '#4b8e73' 29 26 34 19 5
    RoundRect '#335e50' 3 9 36 7 3
    RoundRect '#ffe2a3' 13 20 15 12 3
    RoundRect '#335e50' 48 15 10 15 3
    Oval '#fff4cf' 56 29 9 9
    Oval '#335e50' 13 41 16 16
    Oval '#335e50' 45 41 16 16
    Oval '#e1c67c' 18 46 6 6
    Oval '#e1c67c' 50 46 6 6
}

Picture picture 216 122 {
    Oval '#f6d2a8' 17 93 182 18
    RoundRect '#d69559' 34 23 68 75 13
    RoundRect '#fff7df' 36 23 64 70 12
    RoundRect '#d69559' 110 23 68 75 13
    RoundRect '#fff7df' 112 23 64 70 12
    Stamp sun 41 31 54 54
    Stamp sun 117 31 54 54
    Spark '#be7544' 14 57 5
    Spark '#be7544' 197 38 6
}

Picture memory 216 122 {
    Oval '#c5d1f6' 22 94 174 17
    RoundRect '#374779' 31 28 68 74 13
    RoundRect '#6175ae' 33 28 64 69 12
    RoundRect '#e1e9ff' 42 37 46 50 10
    RoundRect '#6175ae' 44 39 42 46 9
    Spark '#e1e9ff' 65 62 12
    RoundRect '#7c93c1' 111 18 68 76 13
    RoundRect '#fffaee' 113 18 64 70 12
    Stamp star 118 26 54 54
    Spark '#7b8fba' 17 32 5
    Spark '#7b8fba' 195 64 7
}

Picture train 216 122 {
    Oval '#add9bc' 13 91 188 20
    Stroke '#6c9d85' 3 19 96 197 96
    Stamp engine 19 39 74 63
    for ($i = 0; $i -lt 2; $i++) {
        $x = 96 + 51 * $i
        RoundRect '#51816d' $x 63 45 29 5
        RoundRect '#fff5db' ($x + 2) 63 41 24 4
        Oval '#386253' ($x + 6) 86 12 12
        Oval '#386253' ($x + 27) 86 12 12
    }
    Stamp sun 106 64 23 23
    Stamp leaf 157 64 23 23
    Oval '#a5cfb5' 68 29 10 7
    Oval '#a5cfb5' 79 21 14 9
    Spark '#599177' 179 28 5
}

Picture rally 216 122 {
    Oval '#ead89a' 20 89 176 25
    Polygon '#f7eed1' @(19,103, 74,59, 144,59, 194,103)
    Polygon '#7a8389' @(28,103, 78,59, 140,59, 186,103)
    Polygon '#fff3d4' @(117,101, 114,84, 119,84, 125,101)
    Polygon '#fff3d4' @(112,76, 110,64, 113,64, 116,76)
    Oval '#406d54' 45 39 27 26
    Oval '#659f64' 54 28 31 34
    Oval '#dd7650' 66 40 7 7
    RoundRect '#825b48' 61 56 6 14 2
    Oval '#406d54' 148 47 30 27
    Oval '#5b9c68' 159 32 29 34
    Oval '#efbc5e' 170 46 7 7
    RoundRect '#825b48' 164 64 6 13 2
    RoundRect '#25353b' 69 84 19 21 5
    RoundRect '#25353b' 125 84 19 21 5
    RoundRect '#9d3e2f' 75 75 64 27 8
    RoundRect '#e66644' 78 73 58 20 7
    RoundRect '#ffd58e' 78 76 58 6 3
    Oval '#2b3c3a' 93 55 27 26
    Oval '#fff1bd' 95 54 23 22
    RoundRect '#344b51' 96 63 21 7 3
    Oval '#ffbd91' 82 90 8 4
    Oval '#ffbd91' 123 90 8 4
    Spark '#b98132' 134 32 8
}

Picture bubble 72 72 {
    Oval '#548eaa' 7 7 58 58
    Oval '#94d7ef' 9 9 54 54
    Oval '#bcecf7' 11 10 47 45
    Oval '#d7f6fb' 15 13 32 30
    Oval '#fffcf0' 20 18 15 9
    Oval '#fffcf0' 16 28 5 5
    Oval '#e1faf9' 44 45 12 9
}

function Firefly($lit) {
    if ($lit) {
        Oval '#b09252' 8 8 56 56
        Oval '#f4ce69' 13 13 46 46
        Spark '#fff0a5' 8 22 4
        Spark '#fff0a5' 61 46 4
        Spark '#fff0a5' 56 12 5
    }
    Oval '#d0d6ed' 16 26 23 16
    Oval '#d0d6ed' 33 26 23 16
    Oval '#59536f' 28 24 16 30
    if ($lit) {
        Oval '#fff3a4' 29 38 14 15
    } else {
        Oval '#a99463' 29 38 14 15
    }
    Stroke '#252743' 2 32 24 28 18
    Stroke '#252743' 2 40 24 44 18
    Oval '#252743' 27 21 18 14
    Oval '#fff7ce' 31 25 3 3
    Oval '#fff7ce' 38 25 3 3
}

Picture firefly 72 72 { Firefly $false }
Picture firefly-lit 72 72 { Firefly $true }

Picture bubbles 216 122 {
    Oval '#a7d8e1' 22 91 172 19
    Stamp bubble 30 47 48 48
    Stamp bubble 67 22 78 78
    Stamp bubble 139 40 45 45
    Spark '#6294a8' 21 43 5
    Spark '#6294a8' 190 35 6
    Spark '#6294a8' 145 22 4
}

Picture glow 216 122 {
    RoundRect '#3a3b69' 23 15 170 93 23
    Oval '#56567c' 46 34 121 62
    Stamp firefly-lit 69 20 78 78
    Spark '#ecdda2' 47 49 6
    Spark '#ecdda2' 165 40 7
    Spark '#ecdda2' 158 77 5
}

Picture trail 216 122 {
    Oval '#a8d7ce' 15 27 186 79
    Oval '#dff1d6' 25 41 166 53
    Oval '#877d63' 34 69 49 29
    Oval '#fff0c8' 35 67 47 26
    Oval '#877d63' 83 48 50 31
    Oval '#fff0c8' 84 46 48 27
    Oval '#877d63' 137 29 46 29
    Oval '#fff0c8' 138 27 44 26
    Stamp frog 80 20 56 56
    Spark '#5c9b89' 24 56 4
    Spark '#5c9b89' 176 77 5
}
