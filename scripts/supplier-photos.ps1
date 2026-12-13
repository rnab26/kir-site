# Product photos supplied as finished pictures (a supplier's catalogue) instead of the annotated shop photos
# that scripts/process-images.ps1 reads. For each product: photo A = the panel alone, photo B = the panel on a wall.
#   A -> src/assets/img/tex/<id>.jpg (real photo), pack/<id>.jpg (main view of the product page, 1000x1250),
#        thumb/<id>.jpg (cards, 520x650), products/<id>.jpg (reference copy kept by sync-sheet.ps1)
#   B -> src/assets/img/room/<id>.jpg (second view of the product page, 1500x1000)
# Every file is decoded and encoded again: no EXIF, GPS or software tag survives, and the EXIF orientation is applied first.
# The list stays outside the repository (source file names may carry the supplier's name):
#   [ { "id": "<image id of the product>", "a": "C:/.../alone.jpg", "b": "C:/.../installed.jpg or empty", "crop": 0.06 }, ... ]
#   crop = share of the height cut from the top of A (screenshot badges).
# Ids handled here are listed in data/supplier-photos.json; process-images.ps1 leaves them alone.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/supplier-photos.ps1 -List <list.json>
# Keep this file ASCII-only.
param([Parameter(Mandatory = $true)][string]$List)
$ErrorActionPreference = 'Stop'
[Threading.Thread]::CurrentThread.CurrentCulture = [Globalization.CultureInfo]::InvariantCulture
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$img = Join-Path $root 'src/assets/img'
foreach ($d in @('tex', 'pack', 'thumb', 'products', 'room')) { New-Item -ItemType Directory -Force (Join-Path $img $d) | Out-Null }
$utf8 = New-Object Text.UTF8Encoding($false)
$codec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }

function LoadUpright([string]$path) {
  $src = [Drawing.Image]::FromFile($path)
  try {
    if ($src.PropertyIdList -contains 0x0112) {
      switch ([int]$src.GetPropertyItem(0x0112).Value[0]) {
        3 { $src.RotateFlip('Rotate180FlipNone') } 6 { $src.RotateFlip('Rotate90FlipNone') } 8 { $src.RotateFlip('Rotate270FlipNone') }
        2 { $src.RotateFlip('RotateNoneFlipX') } 4 { $src.RotateFlip('RotateNoneFlipY') } 5 { $src.RotateFlip('Rotate90FlipX') } 7 { $src.RotateFlip('Rotate270FlipX') }
      }
    }
    # fresh bitmap on white: drops every metadata block and flattens transparent cut-outs
    $bmp = New-Object Drawing.Bitmap $src.Width, $src.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [Drawing.Graphics]::FromImage($bmp); $g.Clear([Drawing.Color]::White); $g.DrawImage($src, 0, 0, $src.Width, $src.Height); $g.Dispose()
    return $bmp
  } finally { $src.Dispose() }
}
function CropTop($bmp, [double]$f) {
  if ($f -le 0) { return $bmp }
  $cut = [int]($bmp.Height * $f)
  $out = $bmp.Clone((New-Object Drawing.Rectangle 0, $cut, $bmp.Width, ($bmp.Height - $cut)), $bmp.PixelFormat); $bmp.Dispose(); $out
}
function NewCanvas([int]$w, [int]$h) {
  $b = New-Object Drawing.Bitmap $w, $h, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  @($b, $g)
}
# cover: fill the frame and crop the overflow; when the photo shape is far from the frame shape, the photo is shown whole
# over a blurred, enlarged copy of itself (no white bars, nothing important cut)
function Frame($bmp, [int]$w, [int]$h, [double]$tolerance) {
  $ar = $bmp.Width / [double]$bmp.Height; $fr = $w / [double]$h
  $cv = NewCanvas $w $h; $b = $cv[0]; $g = $cv[1]
  if ([Math]::Abs([Math]::Log($ar / $fr)) -le $tolerance) {
    $sc = [Math]::Max($w / [double]$bmp.Width, $h / [double]$bmp.Height)
    $dw = $bmp.Width * $sc; $dh = $bmp.Height * $sc
    $g.DrawImage($bmp, [float](($w - $dw) / 2), [float](($h - $dh) / 2), [float]$dw, [float]$dh)
  } else {
    $tiny = New-Object Drawing.Bitmap 24, 24
    $tg = [Drawing.Graphics]::FromImage($tiny); $tg.InterpolationMode = 'HighQualityBilinear'
    $sc = [Math]::Max($w / [double]$bmp.Width, $h / [double]$bmp.Height); $cw = $w / $sc; $ch = $h / $sc
    $tg.DrawImage($bmp, (New-Object Drawing.Rectangle 0, 0, 24, 24), [float](($bmp.Width - $cw) / 2), [float](($bmp.Height - $ch) / 2), [float]$cw, [float]$ch, [Drawing.GraphicsUnit]::Pixel); $tg.Dispose()
    $g.InterpolationMode = 'HighQualityBilinear'; $g.DrawImage($tiny, -40, -40, $w + 80, $h + 80); $tiny.Dispose()
    $veil = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(40, 255, 255, 255)); $g.FillRectangle($veil, 0, 0, $w, $h); $veil.Dispose()
    $g.InterpolationMode = 'HighQualityBicubic'
    $sc = [Math]::Min($w / [double]$bmp.Width, $h / [double]$bmp.Height)
    $dw = $bmp.Width * $sc; $dh = $bmp.Height * $sc
    $g.DrawImage($bmp, [float](($w - $dw) / 2), [float](($h - $dh) / 2), [float]$dw, [float]$dh)
  }
  $g.Dispose(); $b
}
function Fit($bmp, [int]$long) {
  $sc = [Math]::Min(1.0, $long / [double][Math]::Max($bmp.Width, $bmp.Height))
  $w = [int][Math]::Round($bmp.Width * $sc); $h = [int][Math]::Round($bmp.Height * $sc)
  $cv = NewCanvas $w $h; $cv[1].DrawImage($bmp, 0, 0, $w, $h); $cv[1].Dispose(); $cv[0]
}
function SaveJpg($bmp, [string]$path, [long]$q) {
  $ep = New-Object Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), $q
  $bmp.Save($path, $codec, $ep); $bmp.Dispose()
}
function ReadDims([string]$rel) {
  $f = Join-Path $root $rel; $h = [ordered]@{}
  if (Test-Path $f) { $o = Get-Content -Raw -Encoding UTF8 $f | ConvertFrom-Json; foreach ($p in $o.PSObject.Properties) { $h[$p.Name] = @{ w = [int]$p.Value.w; h = [int]$p.Value.h } } }
  $h
}

$items = @(Get-Content -Raw -Encoding UTF8 $List | ConvertFrom-Json | ForEach-Object { $_ })
$texDims = ReadDims 'data/tex-dims.json'; $imgDims = ReadDims 'data/images.json'
$doneFile = Join-Path $root 'data/supplier-photos.json'
$done = @(); if (Test-Path $doneFile) { $done = @(Get-Content -Raw -Encoding UTF8 $doneFile | ConvertFrom-Json | ForEach-Object { $_ } | ForEach-Object { [string]$_ }) }
$nRoom = 0
foreach ($it in $items) {
  $id = [string]$it.id
  if ($id -notmatch '^[A-Za-z0-9_-]{25,}$') { throw "bad image id: $id" }
  $a = CropTop (LoadUpright ([string]$it.a)) ([double]$it.crop)
  $tex = Fit $a 1600; $texDims[$id] = @{ w = $tex.Width; h = $tex.Height }; SaveJpg $tex (Join-Path $img "tex/$id.jpg") 85
  SaveJpg (Frame $a 1000 1250 0.4) (Join-Path $img "pack/$id.jpg") 86
  SaveJpg (Frame $a 520 650 0.4) (Join-Path $img "thumb/$id.jpg") 84
  SaveJpg (Frame $a 520 650 0.4) (Join-Path $img "products/$id.jpg") 84
  $imgDims[$id] = @{ w = 520; h = 650 }
  $a.Dispose()
  $roomFile = Join-Path $img "room/$id.jpg"
  if ([string]$it.b) { $b = LoadUpright ([string]$it.b); SaveJpg (Frame $b 1500 1000 0.3) $roomFile 84; $b.Dispose(); $nRoom++ }
  elseif (Test-Path $roomFile) { Remove-Item $roomFile }
  if ($done -notcontains $id) { $done += $id }
}
[IO.File]::WriteAllText((Join-Path $root 'data/tex-dims.json'), (ConvertTo-Json -InputObject $texDims -Depth 3), $utf8)
[IO.File]::WriteAllText((Join-Path $root 'data/images.json'), (ConvertTo-Json -InputObject $imgDims -Depth 3), $utf8)
[IO.File]::WriteAllText($doneFile, (ConvertTo-Json -InputObject @($done | Sort-Object)), $utf8)
Write-Host ("supplier photos: {0} products, {1} with a photo on a wall" -f $items.Count, $nRoom)
