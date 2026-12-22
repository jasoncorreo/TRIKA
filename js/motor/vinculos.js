"use strict";

/* CRIATURAS y sus vínculos: CARTA -> CRIATURA -> HABILIDAD (lógica pura, sin DOM; 22-dic-2026). Reglas y campos: DICCIONARIO_DATOS.md.
 * La base TRIKA (SQL Server) es la única fuente. `npm run base` genera js/datos/criaturas.js (todas las criaturas, cada una con su
 * carta y su habilidad; 0 = sin asignar) y js/datos/habilidades.js (las habilidades asignadas). Aquí no se escribe ningún vínculo.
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

	/** Tipos de criatura por número (CAR_CriaturaTipo). */
	var TIPOS = ["", "Aberración", "Bestia", "Celestial", "Constructo", "Dragón", "Elemental", "Féérico", "Gigante", "Humanoide", "Monstruosidad",
		"Limo", "Infernal", "Planta", "No-muerto", "Otro"];

	function porId(lista) {
		var m = {};
		(lista || []).forEach(function(x) { m[x.id] = x; });
		return m;
	}

	function textoHabilidad(h) { return ACTIVADORES[h.activa] + "; " + h.detalle; }

	function enteroEn(n, min, max) { return typeof n === "number" && Math.floor(n) === n && n >= min && n <= max; }

	/**
	 * Comprueba las criaturas y sus vínculos. Una criatura con cualquier problema no se pone en su carta.
	 * Estados válidos: sin carta (aún no está en el juego), con carta y sin habilidad (se ve; la habilidad queda pendiente) y completa.
	 * @param {{cartas: Array, criaturas: Array, habilidades: Array}} datos
	 * @return {{validos: Array<{carta: Object, criatura: Object, habilidad: ?Object}>, errores: string[], sinCarta: number, sinHabilidad: number}}
	 */
	function validar(datos) {
		var cartas = porId(datos.cartas), habilidades = porId(datos.habilidades);
		var ids = {}, nombres = {}, cartaDe = {}, habilidadDe = {}, r = {validos: [], errores: [], sinCarta: 0, sinHabilidad: 0};
		(datos.criaturas || []).forEach(function(k) {
			var mal = [], c = k.carta ? cartas[k.carta] : null, h = k.habilidad ? habilidades[k.habilidad] : null;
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
			if (k.habilidad) {
				if (!h) mal.push("la habilidad " + k.habilidad + " no existe");
				else if (!ACTIVADORES[h.activa]) mal.push("la habilidad " + k.habilidad + " no tiene un activador de 1 a 8");
				if (habilidadDe[k.habilidad]) mal.push("la habilidad " + k.habilidad + " ya la tiene la criatura " + habilidadDe[k.habilidad]);
			}
			ids[k.id] = true;
			if (n && !nombres[n]) nombres[n] = k.id;
			if (k.carta && !cartaDe[k.carta]) cartaDe[k.carta] = k.id;
			if (k.habilidad && !habilidadDe[k.habilidad]) habilidadDe[k.habilidad] = k.id;
			if (mal.length) { r.errores.push("criatura " + k.id + " «" + k.nombre + "»: " + mal.join("; ")); return; }
			if (!k.carta) { r.sinCarta++; return; }
			if (!h) r.sinHabilidad++;
			r.validos.push({carta: c, criatura: k, habilidad: h});
		});
		return r;
	}

	/**
	 * Pone en cada carta asignada el nombre y el id de su criatura (`name`, `criatura`) y, si la criatura ya tiene habilidad, la
	 * habilidad (`habilidad` = su id, `hability`, `activa`, `turnos`). Las demás cartas no cambian. Repetirlo da el mismo resultado.
	 * @return {Object} lo de validar() y `criaturaDe`: {id de carta: criatura}
	 */
	function aplicar(datos) {
		var r = validar(datos);
		r.criaturaDe = {};
		r.validos.forEach(function(v) {
			v.carta.name = v.criatura.nombre;
			v.carta.criatura = v.criatura.id;
			if (v.habilidad) {
				v.carta.habilidad = v.habilidad.id;
				v.carta.hability = textoHabilidad(v.habilidad);
				v.carta.activa = v.habilidad.activa;
				v.carta.turnos = v.habilidad.turnos;
			}
			r.criaturaDe[v.carta.id] = v.criatura;
		});
		return r;
	}

	/** Lo mismo con los datos de un objeto Game; deja Game.CRIATURA_DE {id de carta: criatura} y avisa de los errores en la consola. */
	function aplicarA(Game) {
		var r = aplicar({cartas: Game.CARTAS, criaturas: Game.CRIATURAS, habilidades: Game.HABILIDADES});
		Game.CRIATURA_DE = r.criaturaDe;
		if (typeof console !== "undefined") r.errores.forEach(function(e) { console.error("TRIKA: " + e + ". Se omite."); });
		return r;
	}

	return {ACTIVADORES: ACTIVADORES, ELEMENTOS: ELEMENTOS, TIPOS: TIPOS, textoHabilidad: textoHabilidad, validar: validar, aplicar: aplicar, aplicarA: aplicarA};
});
