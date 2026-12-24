/**
 * Genera las imágenes ligeras del Modo básico (basico/img/) a partir de img/ (que solo se lee).
 *
 *   node tools/basico_recursos.js              incremental: rehace lo que falte o haya cambiado
 *   node tools/basico_recursos.js --todo       rehace todo
 *   node tools/basico_recursos.js --comprobar  no escribe; sale 1 si falta, sobra o no corresponde (no mira fechas)
 *
 * Salida: c/ID.jpg (miniatura 144x144; ID = número del archivo de img/cards = id de la criatura), e/1..8.png (iconos
 * de elemento, 48x48), reverso.jpg, logo.png (480 px, fondo transparente) y manifiesto.json (original y tamaño de cada salida).
 *
 * Generar necesita Windows (PowerShell 5.1 con System.Drawing; el logo WebP se lee con WIC). El código de PowerShell
 * se pasa con -Command, así no hace falta cambiar la directiva de ejecución de scripts. --comprobar vale en cualquier sistema.
 */
"use strict";
var fs = require("fs");
var os = require("os");
var path = require("path");
var spawn = require("child_process").spawn;

var RAIZ = path.join(__dirname, "..");
var ORIGEN = path.join(RAIZ, "img");
var DESTINO = path.join(RAIZ, "basico", "img");
var MANIFIESTO = path.join(DESTINO, "manifiesto.json");
var PROCESOS = 4;

// orden de los elementos en img/element.png (Game.Element.IMAGE_ORDER, js/grafica/images.js): 12 cuadros de 96 px cada uno, en una columna
var ELEMENTOS_HOJA = ["TIERRA", "FUEGO", "BOSQUE", "HIELO", "VENENO", "RAYO", "AGUA", "VIENTO"];
var ELEMENTOS_ID = {FUEGO: 1, AGUA: 2, TIERRA: 3, RAYO: 4, HIELO: 5, VIENTO: 6, VENENO: 7, BOSQUE: 8};

/** Lista de salidas esperadas: {o: ruta relativa a basico/img, f: ruta relativa a img, t: tipo, y: fila en la hoja}. */
function trabajos() {
	var lista = [], vistos = {};
	fs.readdirSync(path.join(ORIGEN, "cards")).sort().forEach(function(nombre) {
		var m = /^(\d+)(-.*)?\.png$/i.exec(nombre);
		if (!m) return;
		var id = parseInt(m[1], 10);
		if (vistos[id]) { console.warn("Aviso: id repetido en img/cards, se ignora " + nombre); return; }
		vistos[id] = true;
		lista.push({o: "c/" + id + ".jpg", f: "cards/" + nombre, t: "mini", ancho: 144, alto: 144});
	});
	if (!vistos[0]) throw new Error("Falta la imagen por defecto img/cards/0.png");
	ELEMENTOS_HOJA.forEach(function(nombre, fila) {
		lista.push({o: "e/" + ELEMENTOS_ID[nombre] + ".png", f: "element.png", t: "icono", y: fila * 12 * 96, ancho: 48, alto: 48});
	});
	lista.push({o: "reverso.jpg", f: "card-back.png", t: "mini", ancho: 144, alto: 144});
	lista.push({o: "logo.png", f: "logo.webp", t: "logo", ancho: 480, alto: 0});
	return lista;
}

function leerManifiesto() {
	try { return JSON.parse(fs.readFileSync(MANIFIESTO, "utf8")); } catch (e) { return {}; }
}

function firma(t) {
	return [t.f, fs.statSync(path.join(ORIGEN, t.f)).size];
}

/** null si la imagen es válida y de las medidas pedidas; si no, el motivo. */
function defecto(t) {
	var b;
	try { b = fs.readFileSync(path.join(DESTINO, t.o)); } catch (e) { return "falta"; }
	var ancho = 0, alto = 0;
	if (/\.png$/.test(t.o)) {
		if (b.length < 33 || b.toString("hex", 0, 8) !== "89504e470d0a1a0a" || b.toString("ascii", b.length - 8, b.length - 4) !== "IEND")
			return "PNG no válido";
		ancho = b.readUInt32BE(16);
		alto = b.readUInt32BE(20);
	} else {
		if (b.length < 4 || b.readUInt16BE(0) !== 0xFFD8 || b.readUInt16BE(b.length - 2) !== 0xFFD9) return "JPEG no válido";
		for (var i = 2; i + 9 < b.length && b[i] === 0xFF; i += 2 + b.readUInt16BE(i + 2)) {
			var marca = b[i + 1];
			if (marca === 0xC0) { alto = b.readUInt16BE(i + 5); ancho = b.readUInt16BE(i + 7); break; }
			if (marca === 0xC2) return "JPEG progresivo";
			if (marca === 0xDA) break;
		}
		if (!ancho) return "JPEG no baseline";
	}
	if (t.t === "logo") return ancho <= t.ancho && ancho > 0 ? null : "medidas " + ancho + "x" + alto;
	return ancho === t.ancho && alto === t.alto ? null : "medidas " + ancho + "x" + alto;
}

/** Archivos de basico/img/c y basico/img/e que no corresponden a ninguna salida. */
function sobrantes(lista) {
	var esperados = {}, fuera = [];
	lista.forEach(function(t) { esperados[t.o] = true; });
	["c", "e"].forEach(function(carpeta) {
		var dir = path.join(DESTINO, carpeta);
		if (!fs.existsSync(dir)) return;
		fs.readdirSync(dir).forEach(function(n) {
			if (!esperados[carpeta + "/" + n]) fuera.push(carpeta + "/" + n);
		});
	});
	return fuera;
}

/** Motivo por el que una salida está pendiente (sin mirar fechas), o null. */
function pendiente(t, manifiesto) {
	var d = defecto(t);
	if (d) return d;
	var antes = manifiesto[t.o], ahora = firma(t);
	if (!antes || antes[0] !== ahora[0] || antes[1] !== ahora[1]) return "el original cambió (" + t.f + ")";
	return null;
}

function comprobar() {
	var lista = trabajos(), manifiesto = leerManifiesto(), fallos = [];
	lista.forEach(function(t) {
		var motivo = pendiente(t, manifiesto);
		if (motivo) fallos.push(t.o + ": " + motivo);
	});
	sobrantes(lista).forEach(function(n) { fallos.push(n + ": sobra"); });
	if (fallos.length) {
		console.log("basico/img NO está al día (" + fallos.length + "; npm run basico:recursos):");
		fallos.slice(0, 15).forEach(function(f) { console.log("  " + f); });
		return 1;
	}
	console.log("basico/img al día: " + lista.length + " imágenes.");
	return 0;
}

// PowerShell 5.1. Solo comillas simples: el código viaja como un único argumento de -Command.
var CODIGO_PS = [
	"$ErrorActionPreference = 'Stop'",
	"Add-Type -AssemblyName System.Drawing",
	"$datos = [IO.File]::ReadAllText($env:BASICO_TRABAJOS) | ConvertFrom-Json",
	"$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }",
	"$calidad = New-Object System.Drawing.Imaging.EncoderParameters 1",
	"$calidad.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]75)",
	"$argb = [System.Drawing.Imaging.PixelFormat]::Format32bppArgb",
	"$rgb = [System.Drawing.Imaging.PixelFormat]::Format24bppRgb",
	"$hojas = @{}",
	// recorte (x, y, an, al) del origen, escalado a $w x $h; con $fondo se rellena antes (imagen opaca)
	"function Escalar($src, $x, $y, $an, $al, $w, $h, $formato, $fondo) {",
	"  $b = New-Object System.Drawing.Bitmap $w, $h, $formato",
	"  $g = [System.Drawing.Graphics]::FromImage($b)",
	"  if ($fondo) { $g.Clear([System.Drawing.Color]::FromArgb(255, 18, 16, 26)) }",
	"  $g.InterpolationMode = 'HighQualityBicubic'",
	"  $g.PixelOffsetMode = 'HighQuality'",
	"  $g.CompositingQuality = 'HighQuality'",
	"  $a = New-Object System.Drawing.Imaging.ImageAttributes",
	"  $a.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)",
	"  $r = New-Object System.Drawing.Rectangle 0, 0, $w, $h",
	"  $g.DrawImage($src, $r, $x, $y, $an, $al, [System.Drawing.GraphicsUnit]::Pixel, $a)",
	"  $a.Dispose(); $g.Dispose()",
	"  return $b",
	"}",
	// logo: System.Drawing no lee WebP, se decodifica con WIC
	"function LeerWic($ruta) {",
	"  Add-Type -AssemblyName PresentationCore",
	"  $s = [IO.File]::OpenRead($ruta)",
	"  try { $d = [System.Windows.Media.Imaging.BitmapDecoder]::Create($s, 'None', 'OnLoad') } finally { $s.Close() }",
	"  $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder",
	"  $enc.Frames.Add($d.Frames[0])",
	"  $m = New-Object IO.MemoryStream",
	"  $enc.Save($m)",
	"  $m.Position = 0",
	"  return [System.Drawing.Image]::FromStream($m)",
	"}",
	// el logo original tiene el fondo negro (el juego lo funde con lighten): aquí el negro pasa a transparencia
	"function QuitarNegro($b) {",
	"  $r = New-Object System.Drawing.Rectangle 0, 0, $b.Width, $b.Height",
	"  $d = $b.LockBits($r, 'ReadWrite', $argb)",
	"  $n = $d.Stride * $b.Height",
	"  $p = New-Object byte[] $n",
	"  [Runtime.InteropServices.Marshal]::Copy($d.Scan0, $p, 0, $n)",
	"  for ($i = 0; $i -lt $n; $i += 4) {",
	"    $m = $p[$i]",
	"    if ($p[$i + 1] -gt $m) { $m = $p[$i + 1] }",
	"    if ($p[$i + 2] -gt $m) { $m = $p[$i + 2] }",
	"    if ($m -lt 12) { $p[$i] = 0; $p[$i + 1] = 0; $p[$i + 2] = 0; $p[$i + 3] = 0; continue }",
	"    $f = 255.0 / $m",
	"    $p[$i] = [byte][math]::Min(255, $p[$i] * $f)",
	"    $p[$i + 1] = [byte][math]::Min(255, $p[$i + 1] * $f)",
	"    $p[$i + 2] = [byte][math]::Min(255, $p[$i + 2] * $f)",
	"    $p[$i + 3] = [byte]$m",
	"  }",
	"  [Runtime.InteropServices.Marshal]::Copy($p, 0, $d.Scan0, $n)",
	"  $b.UnlockBits($d)",
	"}",
	"foreach ($t in $datos) {",
	"  try {",
	"    if ($t.t -eq 'mini') {",
	"      $src = [System.Drawing.Image]::FromFile($t.origen)",
	"      $l = [math]::Min($src.Width, $src.Height)",
	"      $b = Escalar $src ([int](($src.Width - $l) / 2)) ([int](($src.Height - $l) / 2)) $l $l $t.ancho $t.alto $rgb $true",
	"      $b.Save($t.destino, $codec, $calidad)",
	"      $src.Dispose(); $b.Dispose()",
	"    } elseif ($t.t -eq 'icono') {",
	"      if (-not $hojas[$t.origen]) { $hojas[$t.origen] = [System.Drawing.Image]::FromFile($t.origen) }",
	// primero el cuadro suelto, para que el escalado no tome píxeles del cuadro vecino
	"      $cuadro = $hojas[$t.origen].Clone((New-Object System.Drawing.Rectangle 0, ([int]$t.y), 96, 96), $argb)",
	"      $b = Escalar $cuadro 0 0 96 96 $t.ancho $t.alto $argb $false",
	"      $b.Save($t.destino, [System.Drawing.Imaging.ImageFormat]::Png)",
	"      $cuadro.Dispose(); $b.Dispose()",
	"    } else {",
	"      $src = LeerWic $t.origen",
	"      $w = [math]::Min($t.ancho, $src.Width)",
	"      $h = [int][math]::Round($src.Height * $w / $src.Width)",
	"      $b = Escalar $src 0 0 $src.Width $src.Height $w $h $argb $false",
	"      QuitarNegro $b",
	"      $b.Save($t.destino, [System.Drawing.Imaging.ImageFormat]::Png)",
	"      $src.Dispose(); $b.Dispose()",
	"    }",
	"  } catch { [Console]::Out.WriteLine('ERROR ' + $t.o + ': ' + $_.Exception.Message) }",
	"}"
].join("\n");

/** Procesa un lote en un PowerShell; devuelve las líneas de error. */
function lanzar(lote, n) {
	var archivo = path.join(os.tmpdir(), "basico_recursos_" + process.pid + "_" + n + ".json");
	fs.writeFileSync(archivo, JSON.stringify(lote.map(function(t) {
		return {t: t.t, o: t.o, origen: path.join(ORIGEN, t.f), destino: path.join(DESTINO, t.o), y: t.y || 0, ancho: t.ancho, alto: t.alto};
	})), "utf8");
	return new Promise(function(resolver) {
		var salida = "", entorno = {};
		Object.keys(process.env).forEach(function(k) { entorno[k] = process.env[k]; });
		entorno.BASICO_TRABAJOS = archivo;
		var p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", CODIGO_PS], {env: entorno, stdio: ["ignore", "pipe", "pipe"]});
		p.stdout.on("data", function(d) { salida += d; });
		p.stderr.on("data", function(d) { salida += d; });
		function fin(extra) {
			try { fs.unlinkSync(archivo); } catch (e) {}
			resolver((salida + (extra || "")).split(/\r?\n/).filter(Boolean));
		}
		p.on("error", function(e) { fin("ERROR no se pudo ejecutar PowerShell: " + e.message); });
		p.on("close", function(codigo) { fin(codigo ? "\nERROR PowerShell salió con código " + codigo : ""); });
	});
}

function generar(todo) {
	var inicio = Date.now(), lista = trabajos(), manifiesto = leerManifiesto();
	var hacer = lista.filter(function(t) {
		return todo || pendiente(t, manifiesto) !== null ||
			fs.statSync(path.join(ORIGEN, t.f)).mtimeMs > fs.statSync(path.join(DESTINO, t.o)).mtimeMs;
	});
	// solo se borran miniaturas (número.jpg) de criaturas que ya no existen, y solo en basico/img/c
	var borrar = sobrantes(lista).filter(function(n) { return /^c\/\d+\.jpg$/.test(n); });

	if (hacer.length && process.platform !== "win32") {
		console.error("No se pueden generar las imágenes en este sistema: hace falta Windows (PowerShell con System.Drawing). " +
			hacer.length + " pendientes; --comprobar sí funciona aquí.");
		return Promise.resolve(1);
	}
	borrar.forEach(function(n) { fs.unlinkSync(path.join(DESTINO, n)); });
	["c", "e"].forEach(function(c) { fs.mkdirSync(path.join(DESTINO, c), {recursive: true}); });
	// lo anterior se quita antes: así un fallo no deja una salida vieja dada por buena
	hacer.forEach(function(t) {
		try { fs.unlinkSync(path.join(DESTINO, t.o)); } catch (e) {}
	});

	var lotes = [], n = hacer.length < 40 ? 1 : PROCESOS;
	for (var i = 0; i < n; i++) lotes.push(hacer.filter(function(t, j) { return j % n === i; }));

	return Promise.all(hacer.length ? lotes.map(lanzar) : []).then(function(salidas) {
		var errores = [].concat.apply([], salidas), nuevo = {}, peso = 0, miniaturas = 0, pesoMini = 0;
		lista.forEach(function(t) {
			var d = defecto(t);
			if (d) { errores.push(t.o + ": " + d); return; }
			nuevo[t.o] = firma(t);
			var bytes = fs.statSync(path.join(DESTINO, t.o)).size;
			peso += bytes;
			if (t.o.indexOf("c/") === 0) { miniaturas++; pesoMini += bytes; }
		});
		var lineas = Object.keys(nuevo).sort().map(function(k) { return JSON.stringify(k) + ":" + JSON.stringify(nuevo[k]); });
		var texto = "{\n" + lineas.join(",\n") + "\n}\n";
		if (!fs.existsSync(MANIFIESTO) || fs.readFileSync(MANIFIESTO, "utf8") !== texto) fs.writeFileSync(MANIFIESTO, texto, "utf8");
		console.log("basico/img: " + hacer.length + " generadas, " + borrar.length + " borradas, " + Object.keys(nuevo).length + "/" + lista.length +
			" correctas; " + miniaturas + " miniaturas " + (pesoMini / 1048576).toFixed(2) + " MB (media " + (pesoMini / (miniaturas || 1) / 1024).toFixed(1) +
			" KB); total " + (peso / 1048576).toFixed(2) + " MB; " + ((Date.now() - inicio) / 1000).toFixed(1) + " s");
		errores.slice(0, 15).forEach(function(e) { console.error("  " + e); });
		return errores.length ? 1 : 0;
	});
}

var args = process.argv.slice(2);
if (args.indexOf("--comprobar") >= 0) process.exitCode = comprobar();
else generar(args.indexOf("--todo") >= 0).then(function(codigo) { process.exitCode = codigo; });
