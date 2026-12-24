param([Parameter(Mandatory=$true)][string]$Source)

Add-Type -AssemblyName System.Drawing
$destination = Join-Path $PSScriptRoot '..\public\specimens\test-vdb'
[System.IO.Directory]::CreateDirectory($destination) | Out-Null
$original = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $Source).Path)
try {
  # Coordinates refer to the 500 by 253 preview of the Smithsonian image.
  $crops = @{
    obverse = @(3,3,244,244); reverse = @(253,3,244,244)
    portrait = @(60,20,145,165); date = @(170,130,68,64); vdb = @(352,219,55,33)
    liberty = @(20,70,95,90); wheat = @(265,95,90,117); motto = @(300,8,151,57)
  }
  foreach ($name in $crops.Keys) {
    $c = $crops[$name]
    $sx = $original.Width / 500.0; $sy = $original.Height / 253.0
    $rect = [System.Drawing.Rectangle]::new([int]($c[0]*$sx), [int]($c[1]*$sy), [int]($c[2]*$sx), [int]($c[3]*$sy))
    $width = if ($name -in @('obverse','reverse')) { 650 } else { 450 }
    $height = [int]($width * $c[3] / $c[2])
    $bitmap = [System.Drawing.Bitmap]::new($width, $height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.DrawImage($original, [System.Drawing.Rectangle]::new(0,0,$width,$height), $rect, [System.Drawing.GraphicsUnit]::Pixel)
      $bitmap.Save((Join-Path $destination "$name.jpg"), [System.Drawing.Imaging.ImageFormat]::Jpeg)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
  }
} finally { $original.Dispose() }
