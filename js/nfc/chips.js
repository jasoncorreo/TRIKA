"use strict";

/**
 * Vínculos chip → carta. Cada chip NFC trae de fábrica un ID; la lista dice qué carta es cada uno (muchos chips, una carta) sin grabar nada en él.
 * Lista en uso = la publicada (Game.CHIPS, js/datos/chips.js) más los cambios de este navegador (`trika.chips`; 0 = quitado). Sin DOM.
 * El ID identifica, pero no es una prueba criptográfica: hay chips a los que se les puede copiar un ID ajeno.
 */
Game.Chips = {
	CLAVE: "trika.chips",
	MAX_ID: 10000,
	_cambios: null,

	/** "04:a1:b2…", "04 A1…" o "04A1…" -> "04A1B2…"; null si no es un ID de 4, 7 o 10 bytes. */
	normalizar: function(texto) {
		var s = String(texto === undefined || texto === null ? "" : texto).replace(/[\s:.\-]/g, "").toUpperCase();
		return /^([0-9A-F]{8}|[0-9A-F]{14}|[0-9A-F]{20})$/.test(s) ? s : null;
	},

	/** 04A1B2 -> 04:A1:B2 (para leerlo mejor). */
	mostrar: function(chip) { return String(chip).replace(/(..)(?=.)/g, "$1:"); },

	/** "bien" | "corto" (4 bytes: el fabricante puede repetirlo) | "azar" (4 bytes que empiezan por 08: cambia en cada lectura). */
	clase: function(chip) { return chip.length > 8 ? "bien" : (chip.slice(0, 2) === "08" ? "azar" : "corto"); },

	idValido: function(id) { return typeof id === "number" && id % 1 === 0 && id >= 1 && id <= Game.Chips.MAX_ID; },

	cambios: function() {
		var C = Game.Chips, d, k, n;
		if (C._cambios) return C._cambios;
		C._cambios = {};
		try { d = JSON.parse(window.localStorage.getItem(C.CLAVE)); } catch (e) { d = null; }
		if (d && typeof d === "object") for (k in d) if ((n = C.normalizar(k)) && (d[k] === 0 || C.idValido(d[k]))) C._cambios[n] = d[k];
		return C._cambios;
	},

	/** Lista completa en uso {chip: carta}. */
	lista: function() {
		var C = Game.Chips, r = {}, p = Game.CHIPS || {}, c = C.cambios(), k;
		for (k in p) r[k] = p[k];
		for (k in c) if (c[k]) r[k] = c[k]; else delete r[k];
		return r;
	},

	/** Carta vinculada al chip, o 0. */
	cartaDe: function(chip) {
		var C = Game.Chips, k = C.normalizar(chip), c = C.cambios();
		if (!k) return 0;
		return Object.prototype.hasOwnProperty.call(c, k) ? c[k] : ((Game.CHIPS && Game.CHIPS[k]) || 0);
	},

	/** Chips de una carta, ordenados. */
	deCarta: function(id) {
		var l = Game.Chips.lista(), r = [], k;
		for (k in l) if (l[k] === id) r.push(k);
		return r.sort();
	},

	/** Aplica {chip: carta | 0} de una vez. false = el navegador no pudo guardarlo (y nada cambia). */
	_aplicar: function(nuevos) {
		var C = Game.Chips, viejo = C.cambios(), c = {}, k;
		for (k in viejo) c[k] = viejo[k];
		for (k in nuevos) if (((Game.CHIPS && Game.CHIPS[k]) || 0) === nuevos[k]) delete c[k]; else c[k] = nuevos[k];
		try { window.localStorage.setItem(C.CLAVE, JSON.stringify(c)); } catch (e) { return false; }
		C._cambios = c;
		return true;
	},

	/** @return {{ok: boolean, razon: ""|"chip"|"azar"|"carta"|"guardar"}} */
	vincular: function(chip, id) {
		var C = Game.Chips, k = C.normalizar(chip), n = {};
		if (!k) return {ok: false, razon: "chip"};
		if (C.clase(k) === "azar") return {ok: false, razon: "azar"};
		if (!C.idValido(id)) return {ok: false, razon: "carta"};
		n[k] = id;
		return C._aplicar(n) ? {ok: true, razon: ""} : {ok: false, razon: "guardar"};
	},

	quitar: function(chip) {
		var C = Game.Chips, k = C.normalizar(chip), n = {};
		if (!k) return false;
		n[k] = 0;
		return C._aplicar(n);
	},

	/** {chip: carta} -> JSON ordenado por carta, un chip por línea. */
	aTexto: function(l) {
		var filas = Object.keys(l).sort(function(a, b) { return l[a] - l[b] || (a < b ? -1 : 1); }).map(function(k) { return "\t\"" + k + "\": " + l[k]; });
		return "{\n" + filas.join(",\n") + (filas.length ? "\n" : "") + "}";
	},

	/** La lista en uso, para descargarla. */
	textoExportar: function() { return Game.Chips.aTexto(Game.Chips.lista()) + "\n"; },

	/** Suma una lista descargada. No pisa lo que ya hay: un chip con otra carta se cuenta en `choques`. null = no es una lista. */
	importar: function(texto) {
		var C = Game.Chips, r = {nuevos: 0, iguales: 0, choques: 0, malos: 0}, l = C.lista(), n = {}, d, k, c;
		try { d = JSON.parse(String(texto || "").replace(/^\uFEFF/, "")); } catch (e) { return null; }
		if (!d || typeof d !== "object" || Array.isArray(d)) return null;
		for (k in d) {
			c = C.normalizar(k);
			if (!c || C.clase(c) === "azar" || !C.idValido(d[k])) r.malos++;
			else if (!l[c]) { n[c] = l[c] = d[k]; r.nuevos++; }
			else if (l[c] === d[k]) r.iguales++;
			else r.choques++;
		}
		if (r.nuevos && !C._aplicar(n)) return {error: true};
		return r;
	}
};
