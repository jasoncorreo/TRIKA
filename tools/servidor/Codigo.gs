/**
 * GUARDADO CENTRAL DE PARTIDAS DE TRIKA (Google Apps Script, pegado en una hoja de cálculo). Instalación: INSTRUCCIONES.md.
 * Recibe las partidas terminadas que envía el juego (js/juego/central.js) y las escribe en la hoja «TRIKA» del libro, una por fila (las reglas, en «TRIKA_REGLAS»). No lee ni toca ninguna otra hoja.
 * Escribir es público (el juego es una página estática), así que aquí se valida todo. Leer pide la clave que crea preparar(); la clave vive en
 * las propiedades del script, nunca en este archivo ni en el juego.
 *
 * Petición: POST con JSON en el cuerpo (como texto, para que el navegador no haga una consulta previa).
 *   {accion: "guardar", partidas: [...], reglas: {rg: {...}}}  ->  {ok, guardadas: [clave], repetidas: [clave], rechazadas: [posición]}
 *   {accion: "leer", clave, desde, cuantas}                    ->  {ok, total, desde, siguiente, partidas: [...], reglas: {...}}
 */
var HOJA = "TRIKA", HOJA_REGLAS = "TRIKA_REGLAS";
var COLUMNAS = ["clave", "recibida", "fecha", "jugador", "modo", "rival", "lado", "empieza", "gana", "final", "turnos", "minutos", "version", "reglas", "datos"];
var MAX_PETICION = 600000;   // caracteres de una petición
var MAX_LOTE = 20;           // partidas por petición
var MAX_PARTIDA = 45000;     // caracteres: una celda admite 50.000
var MAX_REGLAS = 20000;
var MAX_DIA = 5000;          // partidas al día: freno si alguien abusa
var MAX_FILAS = 100000;
// Lo único que se guarda de cada partida. Los apodos se descartan.
var CAMPOS = ["id", "jugador", "fecha", "version", "modo", "rival", "local", "pantalla", "tactil", "semilla", "esquina", "rg", "mazosIds", "mazosFijos", "reglasCambiadas",
	"elementos", "azul", "rojo", "subasta", "inicia", "jugadas", "turnos", "gana", "motivo", "segundos", "hist"];

/** Ejecutar UNA vez a mano: crea las hojas y la clave de lectura, que se ve en el registro de ejecución. */
function preparar() {
	var libro = SpreadsheetApp.getActiveSpreadsheet(), props = PropertiesService.getScriptProperties();
	props.setProperty("LIBRO", libro.getId());
	if (!props.getProperty("CLAVE_LECTURA")) props.setProperty("CLAVE_LECTURA", Utilities.getUuid().replace(/-/g, "").substring(0, 12));
	crearHoja_(libro, HOJA, COLUMNAS);
	crearHoja_(libro, HOJA_REGLAS, ["reglas", "datos"]);
	console.log("Todo listo. Clave de lectura: " + props.getProperty("CLAVE_LECTURA"));
}

function crearHoja_(libro, nombre, columnas) {
	var h = libro.getSheetByName(nombre);
	if (h && h.getLastRow() > 0) {   // ya preparada, o con otros datos que no hay que pisar
		if (h.getRange(1, 1, 1, columnas.length).getValues()[0].join() !== columnas.join()) throw new Error("La hoja «" + nombre + "» ya tiene otros datos: vacíala o cámbiale el nombre, y vuelve a ejecutar preparar.");
		return;
	}
	h = h || libro.insertSheet(nombre);
	h.getRange(1, 1, 1, columnas.length).setValues([columnas]);
	h.setFrozenRows(1);
}

/** Abrir la dirección en el navegador sirve para comprobar que está publicada. */
function doGet() { return responder_(JSON.stringify({ok: true, servicio: "TRIKA"})); }

function doPost(e) {
	var txt = e && e.postData && e.postData.contents, q;
	if (!txt || txt.length > MAX_PETICION) return error_("tamaño");
	try { q = JSON.parse(txt); } catch (x) { return error_("formato"); }
	if (!q || typeof q !== "object") return error_("formato");
	try {
		if (q.accion === "guardar") return guardar_(q);
		if (q.accion === "leer") return leer_(q);
	} catch (x) {
		console.error(x);
		return error_("servidor");
	}
	return error_("accion");
}

function responder_(txt) { return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON); }
function error_(motivo) { return responder_(JSON.stringify({ok: false, error: motivo})); }
function hoja_(nombre) { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("LIBRO")).getSheetByName(nombre); }
function esObjeto_(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

/** Copia con los campos conocidos, o null si algo no cuadra. Los textos que van a celdas no pueden empezar por «=». */
function validar_(p) {
	var es = function(v, r) { return typeof v === "string" && r.test(v); }, numero = function(v, max) { return typeof v === "number" && v >= 0 && v <= max; }, q = {};
	if (!esObjeto_(p) || !es(p.id, /^[a-zA-Z0-9-]{1,60}$/) || !es(p.jugador, /^[A-Z0-9]{1,8}$/) || !es(p.fecha, /^\d{4}-\d\d-\d\dT[\d:.]{5,15}Z$/) || !es(p.version, /^[a-zA-Z0-9.]{1,20}$/) ||
		!es(p.modo, /^(cpu|local|red|pruebas)$/) || !es(p.rival, /^[a-zA-Z_]{1,20}$/) || !es(p.local, /^(azul|rojo|ambos)$/) || !es(p.inicia, /^(azul|rojo)$/) ||
		!es(p.gana, /^(azul|rojo|empate)$/) || !es(p.motivo, /^[a-z]{1,20}$/) || /^(abandono|anulada)$/.test(p.motivo) || !es(p.rg, /^[a-z0-9]{1,20}$/) ||
		!numero(p.turnos, 1000) || !numero(p.segundos, 1e7) || !Array.isArray(p.jugadas) || !p.jugadas.length || p.jugadas.length > 1000 || !Array.isArray(p.hist) || p.hist.length > 2000) return null;
	CAMPOS.forEach(function(c) { if (p[c] !== undefined) q[c] = p[c]; });
	return q;
}

function claves_(h) {
	var n = h.getLastRow() - 1, hay = {};
	if (n > 0) h.getRange(2, 1, n, 1).getValues().forEach(function(f) { hay["_" + f[0]] = true; });
	return hay;
}

function guardar_(q) {
	if (!Array.isArray(q.partidas) || !q.partidas.length || q.partidas.length > MAX_LOTE) return error_("formato");
	var r = {ok: true, guardadas: [], repetidas: [], rechazadas: []}, buenas = [], reglas = esObjeto_(q.reglas) ? q.reglas : {};
	q.partidas.forEach(function(x, i) {
		var p = validar_(x), txt = p && JSON.stringify(p), rt = p && esObjeto_(reglas[p.rg]) ? JSON.stringify(reglas[p.rg]) : "";
		if (!p || txt.length > MAX_PARTIDA || !rt || rt.length > MAX_REGLAS) r.rechazadas.push(i);
		else buenas.push({p: p, txt: txt, reglas: rt, clave: p.jugador + "/" + p.id + "/" + p.local});
	});
	if (!buenas.length) return responder_(JSON.stringify(r));
	var cerrojo = LockService.getScriptLock();
	if (!cerrojo.tryLock(20000)) return error_("ocupado");
	try {
		var h = hoja_(HOJA), hr = hoja_(HOJA_REGLAS), props = PropertiesService.getScriptProperties(), hoy = new Date().toISOString().substring(0, 10);
		var cuenta = String(props.getProperty("DIA") || "").split(" "), van = cuenta[0] === hoy ? Number(cuenta[1]) : 0;
		if (van + buenas.length > MAX_DIA || h.getLastRow() + buenas.length > MAX_FILAS) return error_("lleno");
		var hay = claves_(h), hayReglas = claves_(hr), filas = [], filasReglas = [];
		buenas.forEach(function(b) {
			var p = b.p;
			if (hay["_" + b.clave]) { r.repetidas.push(b.clave); return; }
			hay["_" + b.clave] = true;
			r.guardadas.push(b.clave);
			if (!hayReglas["_" + p.rg]) { hayReglas["_" + p.rg] = true; filasReglas.push([p.rg, b.reglas]); }
			filas.push([b.clave, new Date(), p.fecha, p.jugador, p.modo, p.rival, p.local, p.inicia, p.gana, p.motivo, p.turnos, Math.round(p.segundos / 6) / 10, p.version, p.rg, b.txt]);
		});
		escribir_(hr, filasReglas);   // antes que las partidas: una partida guardada siempre tiene sus reglas
		escribir_(h, filas);
		if (filas.length) props.setProperty("DIA", hoy + " " + (van + filas.length));
		SpreadsheetApp.flush();
	} finally { cerrojo.releaseLock(); }
	return responder_(JSON.stringify(r));
}

/** Añade filas al final; como texto salvo las columnas de fecha de llegada, turnos y minutos (para que «12E4» no se vuelva un número). */
function escribir_(h, filas) {
	if (!filas.length) return;
	var ancho = filas[0].length, rango = h.getRange(h.getLastRow() + 1, 1, filas.length, ancho);
	rango.setNumberFormats(filas.map(function(f) { return f.map(function(v) { return typeof v === "string" ? "@" : (typeof v === "number" ? "0.##" : "yyyy-mm-dd hh:mm"); }); }));
	rango.setValues(filas);
}

function leer_(q) {
	var clave = PropertiesService.getScriptProperties().getProperty("CLAVE_LECTURA");
	if (!clave || typeof q.clave !== "string" || q.clave.trim() !== clave) { Utilities.sleep(500); return error_("clave"); }
	var h = hoja_(HOJA), hr = hoja_(HOJA_REGLAS), total = Math.max(0, h.getLastRow() - 1);
	var desde = Math.max(0, Math.floor(Number(q.desde)) || 0), n = Math.max(0, Math.min(Math.floor(Number(q.cuantas)) || 300, 500, total - desde));
	var partidas = n ? h.getRange(desde + 2, COLUMNAS.length, n, 1).getValues().map(function(f) { return f[0]; }).filter(String) : [];
	var nr = hr.getLastRow() - 1, reglas = desde === 0 && nr > 0 ? hr.getRange(2, 1, nr, 2).getValues().map(function(f) { return JSON.stringify(String(f[0])) + ":" + f[1]; }) : [];
	// los datos ya son JSON: se juntan tal cual. Las reglas solo van en la primera página
	return responder_('{"ok":true,"total":' + total + ',"desde":' + desde + ',"siguiente":' + (desde + n) + ',"partidas":[' + partidas.join(",") + '],"reglas":{' + reglas.join(",") + '}}');
}
