"use strict";

/* LÓGICA PURA del creador de criaturas de TRIKA (tools/creadores/creador_criaturas.html). Sin DOM: funciona en el navegador (global
 * `CreadorCriaturas`) y en Node (`require('../tools/creadores/creador_criaturas.js')`, ver test/prueba_criaturas.js).
 *
 * Una criatura: {id, nombre, descrip, tipo, elemento, lvl, idCarta}, igual que la tabla SQL CAR_Criaturas
 * (idCriatura, Nombre, Descrip, TipoCriatura, Elemento, Lvl, IDCarta).
 *   id 1..10000 (único) · nombre no vacío y único (sin distinguir mayúsculas, tildes ni espacios de más) · descrip texto libre
 *   tipo 1..15 (15 = Otro: sin clasificar) · elemento 0..8 (0 = NEUTRAL) · lvl 1..5 · idCarta entero >= 0 (0 = sin vincular)
 * La ilustración de la criatura N es img/cards/N-Nombre.png (o ####-Nombre.png): el número antes del guion es el id.
 *
 * Uso:  var K = CreadorCriaturas;  K.validar(lista) · K.estadisticas(lista) · K.desdeImagenes(archivos, lista)
 *       K.exportarSQL(lista) · K.exportarJS(lista) · K.importar(texto)
 */
(function(raiz, fabrica) {
	if (typeof module === "object" && module.exports) module.exports = fabrica();
	else raiz.CreadorCriaturas = fabrica();
})(typeof self !== "undefined" ? self : this, function() {

	var MAX_ID = 10000;
	var TIPOS = {1: "Aberración", 2: "Bestia", 3: "Celestial", 4: "Constructo", 5: "Dragón", 6: "Elemental", 7: "Féérico", 8: "Gigante",
		9: "Humanoide", 10: "Monstruosidad", 11: "Limo", 12: "Infernal", 13: "Planta", 14: "No-muerto", 15: "Otro"};
	var TIPO_OTRO = 15;
	var ELEMENTOS = {0: "NEUTRAL", 1: "FUEGO", 2: "AGUA", 3: "TIERRA", 4: "RAYO", 5: "HIELO", 6: "VIENTO", 7: "VENENO", 8: "BOSQUE"};
	/** Cantidad de criaturas que debe haber de cada elemento y de cada nivel (10.000 en total en ambos casos). */
	var CUOTA_ELEMENTO = {0: 5904, 1: 512, 2: 512, 3: 512, 4: 512, 5: 512, 6: 512, 7: 512, 8: 512};
	var CUOTA_NIVEL = {1: 1000, 2: 2000, 3: 4000, 4: 2000, 5: 1000};
	/** Valores con los que nace una criatura nueva (desde una imagen o en blanco). */
	var POR_DEFECTO = {tipo: TIPO_OTRO, elemento: 0, lvl: 3, idCarta: 0, descrip: ""};
	var PATRON_IMAGEN = /^(\d{1,5})-(.+)\.png$/i;

	function entero(v) { var n = Number(v); return (typeof v !== "boolean" && v !== "" && v !== null && isFinite(n) && Math.floor(n) === n) ? n : NaN; }
	function texto(v) { return (v === undefined || v === null) ? "" : String(v); }
	/** Nombre visible: sin espacios al principio/final ni dobles. */
	function limpiarNombre(s) { return texto(s).replace(/\s+/g, " ").trim(); }
	/** Clave para comparar nombres: minúsculas, sin tildes ni espacios de más. */
	function claveNombre(s) {
		return limpiarNombre(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
	}

	/** Criatura con los campos normalizados (los que faltan toman POR_DEFECTO). */
	function nueva(d) {
		d = d || {};
		var n = function(v, def) { var x = entero(v); return isNaN(x) ? def : x; };
		return {id: n(d.id, NaN), nombre: limpiarNombre(d.nombre), descrip: texto(d.descrip).trim(),
			tipo: n(d.tipo, POR_DEFECTO.tipo), elemento: n(d.elemento, POR_DEFECTO.elemento), lvl: n(d.lvl, POR_DEFECTO.lvl), idCarta: n(d.idCarta, POR_DEFECTO.idCarta)};
	}

	/**
	 * Errores de UNA criatura frente a las reglas y al resto de la lista (`excepto`: el id que se está editando, para no
	 * compararla consigo misma). @return {string[]}
	 */
	function erroresDe(c, lista, excepto) {
		var e = [];
		if (!(c.id >= 1 && c.id <= MAX_ID && entero(c.id) === c.id)) e.push("El id debe ser un entero de 1 a " + MAX_ID + ".");
		if (!limpiarNombre(c.nombre)) e.push("Falta el nombre.");
		if (!(TIPOS[c.tipo] && entero(c.tipo) === c.tipo)) e.push("Tipo de criatura no válido (1 a 15).");
		if (!(ELEMENTOS[c.elemento] !== undefined && entero(c.elemento) === c.elemento)) e.push("Elemento no válido (0 a 8).");
		if (!(c.lvl >= 1 && c.lvl <= 5 && entero(c.lvl) === c.lvl)) e.push("Nivel no válido (1 a 5).");
		if (!(c.idCarta >= 0 && entero(c.idCarta) === c.idCarta)) e.push("IDCarta debe ser un entero >= 0 (0 = sin vincular).");
		var k = claveNombre(c.nombre);
		for (var i = 0; i < (lista || []).length; i++) {
			var o = lista[i];
			if (o === c || (excepto !== undefined && o.id === excepto)) continue;
			if (o.id === c.id) e.push("El id " + c.id + " ya es de «" + o.nombre + "».");
			else if (k && claveNombre(o.nombre) === k) e.push("El nombre «" + c.nombre + "» ya lo tiene la criatura " + o.id + ".");
		}
		return e;
	}

	/** Estado de toda la lista: {valido, errores: [{id, nombre, errores[]}], idsRepetidos[], nombresRepetidos[[ids]], sinClasificar[]} */
	function validar(lista) {
		var porId = {}, porNombre = {}, errores = [], sinClasificar = [];
		lista.forEach(function(c) {
			(porId[c.id] = porId[c.id] || []).push(c);
			var k = claveNombre(c.nombre); if (k) (porNombre[k] = porNombre[k] || []).push(c.id);
			if (c.tipo === TIPO_OTRO) sinClasificar.push(c.id);
		});
		var idsRepetidos = Object.keys(porId).filter(function(k) { return porId[k].length > 1; }).map(Number);
		var nombresRepetidos = Object.keys(porNombre).filter(function(k) { return porNombre[k].length > 1; }).map(function(k) { return porNombre[k]; });
		lista.forEach(function(c) {
			var e = erroresDe(c, []);   // reglas de campo; las repeticiones se dan aparte
			if (porId[c.id] && porId[c.id].length > 1) e.push("Id repetido.");
			var k = claveNombre(c.nombre); if (k && porNombre[k].length > 1) e.push("Nombre repetido (ids " + porNombre[k].join(", ") + ").");
			if (e.length) errores.push({id: c.id, nombre: c.nombre, errores: e});
		});
		return {valido: errores.length === 0, errores: errores, idsRepetidos: idsRepetidos, nombresRepetidos: nombresRepetidos, sinClasificar: sinClasificar};
	}

	/** Cuenta frente a la cuota: {cantidad, cuota, diferencia (+ sobran, − faltan), porcentaje (de la lista), porcentajeCuota, estado} */
	function frenteACuota(n, cuota, total) {
		var d = n - cuota;
		return {cantidad: n, cuota: cuota, diferencia: d, porcentaje: total ? 100 * n / total : 0, porcentajeCuota: 100 * cuota / MAX_ID,
			estado: d > 0 ? "sobran" : d < 0 ? "faltan" : "exacto"};
	}

	/** Estadísticas: por nivel y por elemento frente a su cuota, por tipo, total y huecos de id. */
	function estadisticas(lista) {
		var total = lista.length, nv = {}, el = {}, tp = {}, k;
		for (k in CUOTA_NIVEL) nv[k] = 0;
		for (k in CUOTA_ELEMENTO) el[k] = 0;
		for (k in TIPOS) tp[k] = 0;
		lista.forEach(function(c) { if (nv[c.lvl] !== undefined) nv[c.lvl]++; if (el[c.elemento] !== undefined) el[c.elemento]++; if (tp[c.tipo] !== undefined) tp[c.tipo]++; });
		var porNivel = {}, porElemento = {}, porTipo = {};
		for (k in CUOTA_NIVEL) porNivel[k] = frenteACuota(nv[k], CUOTA_NIVEL[k], total);
		for (k in CUOTA_ELEMENTO) porElemento[k] = frenteACuota(el[k], CUOTA_ELEMENTO[k], total);
		for (k in TIPOS) porTipo[k] = {cantidad: tp[k], porcentaje: total ? 100 * tp[k] / total : 0};
		return {total: total, maximo: MAX_ID, faltanParaMaximo: MAX_ID - total, porNivel: porNivel, porElemento: porElemento, porTipo: porTipo};
	}

	/** Primer id libre (1..10000) o null. */
	function siguienteId(lista) {
		var usados = {};
		lista.forEach(function(c) { usados[c.id] = true; });
		for (var i = 1; i <= MAX_ID; i++) if (!usados[i]) return i;
		return null;
	}

	/**
	 * Imágenes de img/cards: {id: archivo} de los nombres ####-Nombre.png (id 1..10000; el 0 es la imagen por defecto de las cartas).
	 * @param {string[]} archivos
	 */
	function indiceImagenes(archivos) {
		var mapa = {};
		archivos.slice().sort().forEach(function(n) {
			var m = PATRON_IMAGEN.exec(n), id = m ? parseInt(m[1], 10) : 0;
			if (m && id >= 1 && id <= MAX_ID && mapa[id] === undefined) mapa[id] = n;
		});
		return mapa;
	}

	/**
	 * Criaturas nuevas para las imágenes que aún no tienen criatura: id = número del archivo, nombre = el texto tras el guion,
	 * el resto POR_DEFECTO (tipo 15 = sin clasificar). @return {Array}
	 */
	function desdeImagenes(archivos, lista) {
		var mapa = indiceImagenes(archivos), usados = {}, nuevas = [];
		lista.forEach(function(c) { usados[c.id] = true; });
		Object.keys(mapa).map(Number).sort(function(a, b) { return a - b; }).forEach(function(id) {
			if (usados[id]) return;
			nuevas.push(nueva({id: id, nombre: PATRON_IMAGEN.exec(mapa[id])[2]}));
		});
		return nuevas;
	}

	/** Texto entre comillas para T-SQL: N'...' (las comillas simples se duplican). */
	function sqlTexto(s) { return "N'" + texto(s).replace(/'/g, "''") + "'"; }

	/**
	 * Script T-SQL (SQL Server) que INSERTA las criaturas nuevas y ACTUALIZA las existentes en CAR_Criaturas (MERGE por idCriatura),
	 * en bloques de 1000 filas (límite de VALUES). IDCarta: si la criatura tiene 0 no se toca el valor que ya haya en la tabla
	 * (lo vincula otro sistema); un valor distinto de 0 sí se escribe. Nunca borra filas.
	 * @param {Array} lista
	 * @param {{tabla?: string}} [opciones]
	 */
	function exportarSQL(lista, opciones) {
		opciones = opciones || {};
		var tabla = opciones.tabla || "CAR_Criaturas";
		var orden = lista.slice().sort(function(a, b) { return a.id - b.id; });
		var out = ["-- TRIKA: criaturas de tools/creadores/criaturas.js para la tabla " + tabla + " (" + orden.length + " filas).",
			"-- Inserta las nuevas y actualiza las existentes por idCriatura; no borra nada. IDCarta = 0 no sobrescribe un vínculo existente.",
			"SET NOCOUNT ON;", "BEGIN TRANSACTION;"];
		for (var i = 0; i < orden.length; i += 1000) {
			var filas = orden.slice(i, i + 1000).map(function(c) {
				return "\t(" + c.id + ", " + sqlTexto(c.nombre) + ", " + sqlTexto(c.descrip) + ", " + c.tipo + ", " + c.elemento + ", " + c.lvl + ", " + c.idCarta + ")";
			});
			out.push("MERGE " + tabla + " AS t",
				"USING (VALUES",
				filas.join(",\n"),
				") AS s (idCriatura, Nombre, Descrip, TipoCriatura, Elemento, Lvl, IDCarta)",
				"ON t.idCriatura = s.idCriatura",
				"WHEN MATCHED THEN UPDATE SET t.Nombre = s.Nombre, t.Descrip = s.Descrip, t.TipoCriatura = s.TipoCriatura, t.Elemento = s.Elemento, t.Lvl = s.Lvl,",
				"\tt.IDCarta = CASE WHEN s.IDCarta <> 0 THEN s.IDCarta ELSE t.IDCarta END",
				"WHEN NOT MATCHED BY TARGET THEN INSERT (idCriatura, Nombre, Descrip, TipoCriatura, Elemento, Lvl, IDCarta)",
				"\tVALUES (s.idCriatura, s.Nombre, s.Descrip, s.TipoCriatura, s.Elemento, s.Lvl, s.IDCarta);");
		}
		out.push("COMMIT TRANSACTION;", "");
		return out.join("\n");
	}

	/** Texto de tools/creadores/criaturas.js (el archivo de datos del creador). */
	function exportarJS(lista) {
		var orden = lista.slice().sort(function(a, b) { return a.id - b.id; });
		return "\"use strict\";\n\n" +
			"/* CRIATURAS de TRIKA: copia de trabajo del creador de criaturas (creador_criaturas.html); la fuente es la base TRIKA (npm run base). Mismo formato que la tabla SQL CAR_Criaturas:\n" +
			" * id = idCriatura (1..10000), nombre = Nombre (único), descrip = Descrip, tipo = TipoCriatura (1..15; 15 = Otro, sin clasificar),\n" +
			" * elemento = Elemento (0 NEUTRAL, 1 FUEGO, 2 AGUA, 3 TIERRA, 4 RAYO, 5 HIELO, 6 VIENTO, 7 VENENO, 8 BOSQUE), lvl = Lvl (1..5),\n" +
			" * idCarta = IDCarta (0 = sin vincular). La ilustración es img/cards/<id>-<Nombre>.png. El juego usa js/datos/criaturas.js.\n" +
			" * (" + orden.length + " criaturas; formato de tools/creadores/creador_criaturas.js.)\n" +
			" */\n" +
			"var CRIATURAS = [\n" + orden.map(function(c) {
				return "\t" + JSON.stringify({id: c.id, nombre: c.nombre, descrip: c.descrip, tipo: c.tipo, elemento: c.elemento, lvl: c.lvl, idCarta: c.idCarta});
			}).join(",\n") + (orden.length ? "\n" : "") + "];\n" +
			"if (typeof module === \"object\" && module.exports) module.exports = CRIATURAS;\n";
	}

	var COLUMNAS = {idcriatura: "id", id: "id", nombre: "nombre", descrip: "descrip", descripcion: "descrip", tipocriatura: "tipo", tipo: "tipo",
		elemento: "elemento", lvl: "lvl", nivel: "lvl", idcarta: "idCarta"};
	var ORDEN_SQL = ["id", "nombre", "descrip", "tipo", "elemento", "lvl", "idCarta"];

	/** Divide una línea CSV/TSV respetando las comillas dobles. */
	function partir(linea, sep) {
		var out = [], cur = "", q = false;
		for (var i = 0; i < linea.length; i++) {
			var ch = linea[i];
			if (q) { if (ch === "\"") { if (linea[i + 1] === "\"") { cur += "\""; i++; } else q = false; } else cur += ch; }
			else if (ch === "\"" && cur === "") q = true;
			else if (ch === sep) { out.push(cur); cur = ""; }
			else cur += ch;
		}
		out.push(cur);
		return out;
	}

	/**
	 * Lee criaturas de texto: un tools/creadores/criaturas.js (o una lista JSON de criaturas), o filas copiadas de SQL Server Management Studio
	 * (tabulaciones; con o sin la fila de títulos idCriatura, Nombre, Descrip, TipoCriatura, Elemento, Lvl, IDCarta; si no hay títulos,
	 * en ese orden) o CSV con ; o ,. Los valores NULL cuentan como vacíos. @return {{criaturas: Array, avisos: string[]}}
	 */
	function importar(txt) {
		txt = texto(txt).replace(/^﻿/, "");
		var avisos = [], criaturas = [];
		var m = /CRIATURAS\s*=\s*\[/.exec(txt);   // criaturas.js: la lista empieza en «CRIATURAS = [» (los comentarios pueden tener corchetes)
		var a = m ? m.index + m[0].length - 1 : txt.indexOf("["), b = txt.lastIndexOf("]");
		if (a >= 0 && b > a && /\{/.test(txt.slice(a, b))) {
			try {
				var arr = JSON.parse(txt.slice(a, b + 1).replace(/,\s*([\]}])/g, "$1"));
				arr.forEach(function(d) { criaturas.push(nueva(d)); });
				return {criaturas: criaturas, avisos: avisos};
			} catch (e) { avisos.push("No se pudo leer como lista de criaturas (" + e.message + "); se prueba como tabla."); }
		}
		var lineas = txt.split(/\r?\n/).filter(function(l) { return l.trim() !== ""; });
		if (!lineas.length) return {criaturas: [], avisos: avisos.concat(["El texto está vacío."])};
		var sep = lineas[0].indexOf("\t") >= 0 ? "\t" : lineas[0].indexOf(";") >= 0 ? ";" : ",";
		var cab = partir(lineas[0], sep).map(function(h) { return COLUMNAS[h.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")]; });
		var conTitulos = cab.indexOf("id") >= 0 && cab.indexOf("nombre") >= 0;
		var campos = conTitulos ? cab : ORDEN_SQL;
		lineas.slice(conTitulos ? 1 : 0).forEach(function(l, i) {
			var v = partir(l, sep), d = {};
			campos.forEach(function(c, j) { if (c && v[j] !== undefined) d[c] = (v[j].trim().toUpperCase() === "NULL") ? "" : v[j]; });
			var c = nueva(d);
			if (isNaN(c.id)) { avisos.push("Fila " + (i + 1) + ": sin id válido, se omite."); return; }
			criaturas.push(c);
		});
		return {criaturas: criaturas, avisos: avisos};
	}

	/** Combina: las importadas sustituyen a las de la lista con el mismo id; las demás se añaden. @return {{lista, nuevas, cambiadas}} */
	function combinar(lista, importadas) {
		var porId = {}, r = lista.slice(), nuevas = 0, cambiadas = 0;
		r.forEach(function(c, i) { porId[c.id] = i; });
		importadas.forEach(function(c) {
			if (porId[c.id] !== undefined) { r[porId[c.id]] = c; cambiadas++; }
			else { porId[c.id] = r.length; r.push(c); nuevas++; }
		});
		r.sort(function(a, b) { return a.id - b.id; });
		return {lista: r, nuevas: nuevas, cambiadas: cambiadas};
	}

	return {
		MAX_ID: MAX_ID, TIPOS: TIPOS, TIPO_OTRO: TIPO_OTRO, ELEMENTOS: ELEMENTOS, CUOTA_ELEMENTO: CUOTA_ELEMENTO, CUOTA_NIVEL: CUOTA_NIVEL,
		POR_DEFECTO: POR_DEFECTO, PATRON_IMAGEN: PATRON_IMAGEN,
		limpiarNombre: limpiarNombre, claveNombre: claveNombre, nueva: nueva, erroresDe: erroresDe, validar: validar, estadisticas: estadisticas,
		siguienteId: siguienteId, indiceImagenes: indiceImagenes, desdeImagenes: desdeImagenes, exportarSQL: exportarSQL, exportarJS: exportarJS,
		importar: importar, combinar: combinar
	};
});
