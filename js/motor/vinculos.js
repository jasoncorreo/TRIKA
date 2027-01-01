"use strict";

/* CRIATURAS y su vínculo: CARTA -> CRIATURA (lógica pura, sin DOM; 22-dic-2026). Reglas y campos: docs/DICCIONARIO_DATOS.md.
 * La base TRIKA (SQL Server) es la única fuente. `npm run base` genera js/datos/criaturas.js (todas las criaturas, cada una con su
 * carta; 0 = sin asignar). Aquí no se escribe ningún vínculo. El juego de cartas no tiene habilidades (decisión del usuario, 1-ene-2027).
 * En el navegador queda como global `Vinculos`; en Node, require('../js/motor/vinculos.js').
 */
(function(raiz, fabrica) {
	if (typeof module === "object" && module.exports) module.exports = fabrica();
	else raiz.Vinculos = fabrica();
})(this, function() {
	/** Elementos por número (CAR_Elemento.id), con los identificadores del motor. */
	var ELEMENTOS = ["NEUTRAL", "FUEGO", "AGUA", "TIERRA", "RAYO", "HIELO", "VIENTO", "VENENO", "BOSQUE"];

	/** Tipos de criatura por número (CAR_CriaturaTipo). */
	var TIPOS = ["", "Aberración", "Bestia", "Celestial", "Constructo", "Dragón", "Elemental", "Féérico", "Gigante", "Humanoide", "Monstruosidad",
		"Limo", "Infernal", "Planta", "No-muerto", "Otro"];

	function porId(lista) {
		var m = {};
		(lista || []).forEach(function(x) { m[x.id] = x; });
		return m;
	}

	function enteroEn(n, min, max) { return typeof n === "number" && Math.floor(n) === n && n >= min && n <= max; }

	/**
	 * Comprueba las criaturas y sus vínculos. Una criatura con cualquier problema no se pone en su carta.
	 * Estados válidos: sin carta (aún no está en el juego), y con carta.
	 * @param {{cartas: Array, criaturas: Array}} datos
	 * @return {{validos: Array<{carta: Object, criatura: Object}>, errores: string[], sinCarta: number}}
	 */
	function validar(datos) {
		var cartas = porId(datos.cartas);
		var ids = {}, nombres = {}, cartaDe = {}, r = {validos: [], errores: [], sinCarta: 0};
		(datos.criaturas || []).forEach(function(k) {
			var mal = [], c = k.carta ? cartas[k.carta] : null;
			var n = String(k.nombre || "").replace(/\s+/g, " ").trim().toLowerCase();
			if (!enteroEn(k.id, 1, 10000)) mal.push("el id no es de 1 a 10000");
			if (ids[k.id]) mal.push("el id se repite");
			if (!n) mal.push("no tiene nombre");
			else if (nombres[n]) mal.push("el nombre «" + k.nombre + "» ya lo tiene la criatura " + nombres[n]);
			if (!enteroEn(k.tipo, 1, 15)) mal.push("el tipo no es de 1 a 15");
			if (!enteroEn(k.elemento, 0, 8)) mal.push("el elemento no es de 0 a 8");
			if (!enteroEn(k.nivel, 1, 5)) mal.push("el nivel no es de 1 a 5");
			if (k.carta) {
				if (!c) mal.push("la carta " + k.carta + " no existe");
				else {
					if (c.level !== k.nivel) mal.push("nivel distinto (carta " + c.level + ", criatura " + k.nivel + ")");
					if (c.element !== ELEMENTOS[k.elemento]) mal.push("elemento distinto (carta " + c.element + ", criatura " + ELEMENTOS[k.elemento] + ")");
				}
				if (cartaDe[k.carta]) mal.push("la carta " + k.carta + " ya la tiene la criatura " + cartaDe[k.carta]);
			}
			ids[k.id] = true;
			if (n && !nombres[n]) nombres[n] = k.id;
			if (k.carta && !cartaDe[k.carta]) cartaDe[k.carta] = k.id;
			if (mal.length) { r.errores.push("criatura " + k.id + " «" + k.nombre + "»: " + mal.join("; ")); return; }
			if (!k.carta) { r.sinCarta++; return; }
			r.validos.push({carta: c, criatura: k});
		});
		return r;
	}

	/**
	 * Pone en cada carta asignada el nombre y el id de su criatura (`name`, `criatura`). Las demás cartas no cambian. Repetirlo da el mismo resultado.
	 * @return {Object} lo de validar() y `criaturaDe`: {id de carta: criatura}
	 */
	function aplicar(datos) {
		var r = validar(datos);
		r.criaturaDe = {};
		r.validos.forEach(function(v) {
			v.carta.name = v.criatura.nombre;
			v.carta.criatura = v.criatura.id;
			r.criaturaDe[v.carta.id] = v.criatura;
		});
		return r;
	}

	/** Lo mismo con los datos de un objeto Game; deja Game.CRIATURA_DE {id de carta: criatura} y avisa de los errores en la consola. */
	function aplicarA(Game) {
		var r = aplicar({cartas: Game.CARTAS, criaturas: Game.CRIATURAS});
		Game.CRIATURA_DE = r.criaturaDe;
		if (typeof console !== "undefined") r.errores.forEach(function(e) { console.error("TRIKA: " + e + ". Se omite."); });
		return r;
	}

	return {ELEMENTOS: ELEMENTOS, TIPOS: TIPOS, validar: validar, aplicar: aplicar, aplicarA: aplicarA};
});
