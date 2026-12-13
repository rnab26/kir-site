# Re-encodes heavy JPEG images of the site so pages load faster (Raphael 13/12/2026: "accelere les chargements de toutes les pages").
# Same size in pixels, JPEG quality lowered to a level where the eye sees no difference on screen; a file is only replaced
# when it gets at least MinGain smaller (an image already light enough is left alone, so the script can run again safely).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/optimize-images.ps1 [-DryRun]
param([switch]$DryRun, [double]$MinGain = 0.15)
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
# folder (under src/assets), file pattern, JPEG quality
$jobs = @(
  @('img\tex', '*.jpg', 80),      # product photos (product page zoom, material covers)
  @('img\face', '*.jpg', 82),     # wall textures of the studio
  @('img\home', '*.jpg', 80),     # home page animation and covers
  @('exp', 'albedo-*.jpg', 82)    # 3D slat textures of the studio story
)
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$before = 0; $after = 0; $changed = 0; $seen = 0
foreach ($j in $jobs) {
  $dir = Join-Path $root ('src\assets\' + $j[0])
  if (-not (Test-Path $dir)) { continue }
  $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$j[2])
  foreach ($f in Get-ChildItem $dir -Recurse -Filter $j[1]) {
    $seen++; $old = $f.Length; $before += $old
    $ms = New-Object System.IO.MemoryStream
    $img = [System.Drawing.Image]::FromFile($f.FullName)
    try { $img.Save($ms, $codec, $ep) } finally { $img.Dispose() }
    $new = $ms.Length
    if ($new -lt $old * (1 - $MinGain)) {
      if (-not $DryRun) { [System.IO.File]::WriteAllBytes($f.FullName, $ms.ToArray()) }
      $after += $new; $changed++
    } else { $after += $old }
    $ms.Dispose()
  }
}
"{0} images seen, {1} re-encoded: {2:N1} MB -> {3:N1} MB" -f $seen, $changed, ($before / 1MB), ($after / 1MB)
# Material covers of the home page (data/taxonomy.json > lookCover): the cards are a few hundred pixels wide, so a 720 px copy
# (src/assets/img/cover/<id>.jpg, used by build.ps1 when present) replaces the 1600 px product photo there.
$tax = Get-Content (Join-Path $root 'data\taxonomy.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$cdir = Join-Path $root 'src\assets\img\cover'; if (-not (Test-Path $cdir)) { New-Item -ItemType Directory $cdir | Out-Null }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]80)
foreach ($pp in $tax.lookCover.PSObject.Properties) {
  $src = Join-Path $root ('src\assets\img\tex\' + $pp.Value + '.jpg'); if (-not (Test-Path $src)) { continue }
  $img = [System.Drawing.Image]::FromFile($src)
  try {
    $k = [Math]::Min([double]1, 720.0 / [double][Math]::Max($img.Width, $img.Height)); $w = [int]($img.Width * $k); $h = [int]($img.Height * $k)
    $bmp = New-Object System.Drawing.Bitmap $w, $h; $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic; $g.DrawImage($img, 0, 0, $w, $h); $g.Dispose()
    if (-not $DryRun) { $bmp.Save((Join-Path $cdir ($pp.Value + '.jpg')), $codec, $ep) }; $bmp.Dispose()
  } finally { $img.Dispose() }
}
'covers: ' + @($tax.lookCover.PSObject.Properties).Count
# Studio teaser (before / after) shown on many pages: 800 and 1200 px copies for srcset; the 1600 px originals stay (share image)
foreach ($n in @('before', 'after-035')) {
  $src = Join-Path $root ('src\assets\exp\' + $n + '.jpg'); if (-not (Test-Path $src)) { continue }
  foreach ($w in @(800, 1200)) {
    $img = [System.Drawing.Image]::FromFile($src)
    try {
      $h = [int]([double]$img.Height * $w / [double]$img.Width)
      $bmp = New-Object System.Drawing.Bitmap $w, $h; $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic; $g.DrawImage($img, 0, 0, $w, $h); $g.Dispose()
      if (-not $DryRun) { $bmp.Save((Join-Path $root ('src\assets\exp\' + $n + '-' + $w + '.jpg')), $codec, $ep) }; $bmp.Dispose()
    } finally { $img.Dispose() }
  }
}
'teaser copies: 800, 1200'
