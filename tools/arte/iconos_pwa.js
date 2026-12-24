/**
 * Genera los iconos de la app instalable (PWA) en img/iconos/: el mismo emblema del favicon (tools/arte/favicon.py: trébol de
 * tres círculos dorados con gema celeste sobre degradado violeta/azul noche), con su misma geometría y colores, dibujado en
 * vectorial a 1024 px y reducido.
 *
 *   icono-192.png, icono-512.png                    purpose "any": esquinas redondeadas transparentes y doble borde dorado
 *   icono-maskable-192.png, icono-maskable-512.png  purpose "maskable": fondo a sangre, sin bordes, emblema dentro del 80 % central
 *   apple-touch-icon.png (180x180)                  opaco, a sangre (iOS redondea las esquinas)
 *
 * Uso:  node tools/arte/iconos_pwa.js
 * Necesita Windows (PowerShell 5.1 con System.Drawing). El código se pasa con -Command (solo comillas simples).
 */
"use strict";
var fs = require("fs");
var path = require("path");
var execFileSync = require("child_process").execFileSync;

var DESTINO = path.join(__dirname, "..", "..", "img", "iconos");

var CODIGO_PS = [
	"$ErrorActionPreference = 'Stop'",
	"Add-Type -AssemblyName System.Drawing",
	"function Color($r, $g, $b, $a = 255) { [System.Drawing.Color]::FromArgb($a, $r, $g, $b) }",
	"$oro = Color 233 201 138",
	"$oroOsc = Color 168 128 58",
	// rectángulo redondeado: x, y, lado y radio
	"function Redondeado([single]$x, [single]$y, [single]$l, [single]$r) {",
	"  $p = New-Object System.Drawing.Drawing2D.GraphicsPath",
	"  $d = 2 * $r",
	"  $p.AddArc($x, $y, $d, $d, 180, 90)",
	"  $p.AddArc($x + $l - $d, $y, $d, $d, 270, 90)",
	"  $p.AddArc($x + $l - $d, $y + $l - $d, $d, $d, 0, 90)",
	"  $p.AddArc($x, $y + $l - $d, $d, $d, 90, 90)",
	"  $p.CloseFigure()",
	"  return $p",
	"}",
	"function Disco($g, $color, [single]$x0, [single]$y0, [single]$x1, [single]$y1) {",
	"  $b = New-Object System.Drawing.SolidBrush $color",
	"  $g.FillEllipse($b, $x0, $y0, $x1 - $x0, $y1 - $y0)",
	"  $b.Dispose()",
	"}",
	// trébol y gema, con centro (cx, cy) y escala k (1 = tamaños de favicon.py)
	"function Emblema($g, [single]$cx, [single]$cy, [single]$k) {",
	"  $radio = 205 * $k; $dist = 150 * $k; $w = 62 * $k",
	"  $rm = $radio - $w / 2",   // PIL traza el contorno hacia dentro; GDI+ lo centra en la línea
	"  $aros = New-Object System.Drawing.Drawing2D.GraphicsPath",
	"  foreach ($i in 0..2) {",
	"    $a = (-90 + 120 * $i) * [math]::PI / 180",
	"    $x = $cx + $dist * [math]::Cos($a); $y = $cy + $dist * [math]::Sin($a)",
	"    $aros.StartFigure()",
	"    $aros.AddEllipse([single]($x - $rm), [single]($y - $rm), [single](2 * $rm), [single](2 * $rm))",
	"  }",
	// sombra suave: trazos de ancho creciente y poca opacidad (GDI+ no tiene desenfoque)
	"  foreach ($i in 0..7) {",
	"    $p = New-Object System.Drawing.Pen (Color 10 6 30 36), ([single]($w + (-28 + 8 * $i) * $k))",
	"    $g.DrawPath($p, $aros)",
	"    $p.Dispose()",
	"  }",
	"  $p = New-Object System.Drawing.Pen $oro, ([single]$w)",
	"  $g.DrawPath($p, $aros)",
	"  $p.Dispose(); $aros.Dispose()",
	"  $r = 78 * $k; $m = 22 * $k",
	"  Disco $g $oro ($cx - $r - $m) ($cy - $r - $m) ($cx + $r + $m) ($cy + $r + $m)",
	"  Disco $g (Color 111 200 255) ($cx - $r) ($cy - $r) ($cx + $r) ($cy + $r)",
	"  Disco $g (Color 235 250 255) ($cx - $r * 0.45) ($cy - $r * 0.6) ($cx + $r * 0.05) ($cy - $r * 0.1)",
	"}",
	"function Lienzo($redondo, [single]$escala) {",
	"  $formato = [System.Drawing.Imaging.PixelFormat]::Format32bppArgb",
	"  if (-not $redondo) { $formato = [System.Drawing.Imaging.PixelFormat]::Format24bppRgb }",
	"  $b = New-Object System.Drawing.Bitmap 1024, 1024, $formato",
	"  $g = [System.Drawing.Graphics]::FromImage($b)",
	"  $g.SmoothingMode = 'AntiAlias'",
	"  $g.PixelOffsetMode = 'HighQuality'",
	"  $todo = New-Object System.Drawing.Rectangle 0, 0, 1024, 1024",
	"  $fondo = New-Object System.Drawing.Drawing2D.LinearGradientBrush $todo, (Color 58 34 112), (Color 28 22 72), ([single]90)",
	"  if ($redondo) {",
	"    $p = Redondeado 0 0 1024 190; $g.FillPath($fondo, $p); $p.Dispose()",
	"    foreach ($borde in @(@(46, 932, 150, $oro, 52), @(107, 810, 103, $oroOsc, 14))) {",
	"      $p = Redondeado $borde[0] $borde[0] $borde[1] $borde[2]",
	"      $pluma = New-Object System.Drawing.Pen $borde[3], ([single]$borde[4])",
	"      $g.DrawPath($pluma, $p)",
	"      $pluma.Dispose(); $p.Dispose()",
	"    }",
	"    Emblema $g 512 552 1",
	"  } else {",
	"    $g.FillRectangle($fondo, $todo)",
	// la caja del trébol queda centrada (su centro está 37.5 px por encima del centro de los aros)
	"    Emblema $g 512 (512 + 37.5 * $escala) $escala",
	"  }",
	"  $fondo.Dispose(); $g.Dispose()",
	"  return $b",
	"}",
	"function Guardar($src, $lado, $nombre) {",
	"  $b = New-Object System.Drawing.Bitmap $lado, $lado, $src.PixelFormat",
	"  $g = [System.Drawing.Graphics]::FromImage($b)",
	"  $g.InterpolationMode = 'HighQualityBicubic'",
	"  $g.PixelOffsetMode = 'HighQuality'",
	"  $g.CompositingQuality = 'HighQuality'",
	"  $a = New-Object System.Drawing.Imaging.ImageAttributes",
	"  $a.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)",
	"  $r = New-Object System.Drawing.Rectangle 0, 0, $lado, $lado",
	"  $g.DrawImage($src, $r, 0, 0, 1024, 1024, [System.Drawing.GraphicsUnit]::Pixel, $a)",
	"  $a.Dispose(); $g.Dispose()",
	"  $b.Save((Join-Path $env:ICONOS_DESTINO $nombre), [System.Drawing.Imaging.ImageFormat]::Png)",
	"  $b.Dispose()",
	"}",
	"$any = Lienzo $true 1",
	"Guardar $any 192 'icono-192.png'",
	"Guardar $any 512 'icono-512.png'",
	"$mask = Lienzo $false 1",   // a escala 1 el emblema (con su sombra) cabe en el círculo de radio 409 (80 %)
	"Guardar $mask 192 'icono-maskable-192.png'",
	"Guardar $mask 512 'icono-maskable-512.png'",
	"$apple = Lienzo $false 1.12",
	"Guardar $apple 180 'apple-touch-icon.png'",
	"$any.Dispose(); $mask.Dispose(); $apple.Dispose()"
].join("\n");

if (process.platform !== "win32") {
	console.error("Hace falta Windows (PowerShell con System.Drawing).");
	process.exit(1);
}
fs.mkdirSync(DESTINO, {recursive: true});
var entorno = {};
Object.keys(process.env).forEach(function(k) { entorno[k] = process.env[k]; });
entorno.ICONOS_DESTINO = DESTINO;
execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", CODIGO_PS], {env: entorno, stdio: "inherit"});
console.log("Iconos generados en " + DESTINO);
