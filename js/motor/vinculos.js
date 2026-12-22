"use strict";

/* VÍNCULOS carta -> criatura -> habilidad (lógica pura, sin DOM; 22-dic-2026). Reglas y campos: DICCIONARIO_DATOS.md.
 * Datos: js/datos/vinculos.js (a mano), js/datos/criaturas.js y js/datos/habilidades.js (generados con `npm run vinculos`).
 * En el navegador queda como global `Vinculos`; en Node, require('../js/motor/vinculos.js').
 */
(function(raiz, fabrica) {
	if (typeof module === "object" && module.exports) module.exports = fabrica();
	else raiz.Vinculos = fabrica();
})(this, function() {
	/** Texto de cada activador (CAR_HActiva.Descrip). El texto de una habilidad es «activador; detalle». */
	var ACTIVADORES = {
		1: "Al colocar esta carta en el tablero",
		2: "Al sacrificar esta carta",
		3: "Cuando esta carta se retira del tablero",
		4: "Mientras esta carta esté en el tablero",
		5: "Si esta carta está en tu mano",
		6: "Para invocar esta carta",
		7: "Si esta carta revive y vuelve al tablero",
		8: "Si esta carta está en el cementerio"
	};
	/** Elementos por número (CAR_Elemento.id), con los identificadores del motor. */
	var ELEMENTOS = ["NEUTRAL", "FUEGO", "AGUA", "TIERRA", "RAYO", "HIELO", "VIENTO", "VENENO", "BOSQUE"];

	function porId(lista) {
		var m = {};
		(lista || []).forEach(function(x) { m[x.id] = x; });
		return m;
	}

	function textoHabilidad(h) { return ACTIVADORES[h.activa] + "; " + h.detalle; }

	/**
	 * Comprueba los vínculos. Uno con cualquier problema se descarta entero.
	 * @param {{cartas: Array, criaturas: Array, habilidades: Array, vinculos: Array}} datos
	 * @return {{validos: Array<{carta: Object, criatura: Object, habilidad: Object}>, errores: string[]}}
	 */
	function validar(datos) {
		var cartas = porId(datos.cartas), criaturas = porId(datos.criaturas), habilidades = porId(datos.habilidades);
		var usadas = {carta: {}, criatura: {}, habilidad: {}}, nombres = {}, validos = [], errores = [];
		(datos.vinculos || []).forEach(function(v, i) {
			var mal = [], c = cartas[v.carta], k = criaturas[v.criatura], h = habilidades[v.habilidad];
			if (!c) mal.push("la carta " + v.carta + " no existe");
			if (!k) mal.push("la criatura " + v.criatura + " no está en criaturas.js");
			if (!v.habilidad) mal.push("la criatura no tiene habilidad");
			else if (!h) mal.push("la habilidad " + v.habilidad + " no está en habilidades.js");
			else if (!ACTIVADORES[h.activa]) mal.push("la habilidad " + v.habilidad + " no tiene un activador de 1 a 8");
			if (c && k && c.level !== k.nivel) mal.push("nivel distinto (carta " + c.level + ", criatura " + k.nivel + ")");
			if (c && k && c.element !== ELEMENTOS[k.elemento]) mal.push("elemento distinto (carta " + c.element + ", criatura " + ELEMENTOS[k.elemento] + ")");
			["carta", "criatura", "habilidad"].forEach(function(campo) {
				if (!v[campo]) return;
				if (usadas[campo][v[campo]]) mal.push("la " + campo + " " + v[campo] + " ya se usa en otro vínculo");
				usadas[campo][v[campo]] = true;
			});
			if (k) {
				var n = String(k.nombre).toLowerCase();
				if (nombres[n] && nombres[n] !== k.id) mal.push("el nombre «" + k.nombre + "» ya lo tiene la criatura " + nombres[n]);
				nombres[n] = nombres[n] || k.id;
			}
			if (mal.length) errores.push("vínculo " + (i + 1) + " (carta " + v.carta + ", criatura " + v.criatura + "): " + mal.join("; "));
			else validos.push({carta: c, criatura: k, habilidad: h});
		});
		return {validos: validos, errores: errores};
	}

	/**
	 * Pone en las cartas del catálogo el nombre y la habilidad de su criatura (`name`, `hability`, `activa`, `turnos`) y su id
	 * (`criatura`). Las demás cartas no cambian. Repetirlo da el mismo resultado.
	 * @return {{validos: Array, errores: string[], criaturaDe: Object<number, number>}} criaturaDe: id de carta -> id de criatura
	 */
	function aplicar(datos) {
		var r = validar(datos), criaturaDe = {};
		r.validos.forEach(function(v) {
			v.carta.name = v.criatura.nombre;
			v.carta.criatura = v.criatura.id;
			v.carta.hability = textoHabilidad(v.habilidad);
			v.carta.activa = v.habilidad.activa;
			v.carta.turnos = v.habilidad.turnos;
			criaturaDe[v.carta.id] = v.criatura.id;
		});
		return {validos: r.validos, errores: r.errores, criaturaDe: criaturaDe};
	}

	/** Lo mismo con los datos de un objeto Game; deja Game.CRIATURA_DE para las imágenes y avisa de los errores en la consola. */
	function aplicarA(Game) {
		var r = aplicar({cartas: Game.CARTAS, criaturas: Game.CRIATURAS, habilidades: Game.HABILIDADES, vinculos: Game.VINCULOS});
		Game.CRIATURA_DE = r.criaturaDe;
		if (typeof console !== "undefined") r.errores.forEach(function(e) { console.error("TRIKA: " + e + ". Se omite."); });
		return r;
	}

	return {ACTIVADORES: ACTIVADORES, ELEMENTOS: ELEMENTOS, textoHabilidad: textoHabilidad, validar: validar, aplicar: aplicar, aplicarA: aplicarA};
});
