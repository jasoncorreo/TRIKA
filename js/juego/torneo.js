"use strict";

/**
 * TORNEO DE LA CAMPANA (pedido de Yei, 30-dic-2026): el cuadro de 16 del Coliseo. Todo puro: `v` = guardado de Aventura. Solo existe en el modo historia, es
 * opcional y nunca lo exige la trama. Ajustes: Game.ECONOMIA.actividades["ferrum/coliseo"].torneo (aventura/economia.json):
 *   {inscritos: los 14 que se sortean, campeona: siempre la 16, gana: partidas para pasar de ronda, espera: victorias en otros duelos antes de volver tras
 *    perder, fuerza: peso de cada nivel en los duelos entre ellos, carta: la que gana el campeón (una vez), anunciador: quien presenta cada ronda,
 *    anuncio: su escena, con una sección por ronda, otra por rival y el veredicto de la jueza (aventura/escenas/torneo_anuncio.txt)}
 * CUADRO: eliminación directa. Quien juega es siempre el 1 y la campeona el 16, así que solo se cruzan en la final. La campeona gana todos sus duelos previos;
 * quien juega tiene que ganar los suyos. Los demás se resuelven solos. Todo sale de una semilla guardada: recargar no cambia ni el sorteo ni los resultados.
 * v.actividad (Game.Actividades) lleva además {s: semilla, w: partidas ganadas en esta ronda, l: perdidas, p: última ronda presentada (1-4)}; v.copa = {s: semilla del próximo sorteo (0 = sin
 * sortear; cancelar no la cambia), hasta: victorias totales con las que se puede volver a entrar, d: veredicto por contar ("" | "fuera" | "campeon")}.
 */
Game.Torneo = {
	RONDAS: ["Octavos de final", "Cuartos de final", "Semifinal", "Gran final"],
	EN: ["octavos de final", "cuartos de final", "la semifinal", "la gran final"],
	YO: "tu",
	MAXIMO: 2147483646,
	de: function(id) { var a = Game.Actividades.de(id); return a && a.torneo || null; },
	/** Semilla nueva para un sorteo. */
	sortear: function() { return 1 + Math.floor(Game.Aventura.azar() * (Game.Torneo.MAXIMO - 1)); },
	/** Generador con semilla (Park y Miller): siempre la misma serie de números en [0, 1). */
	serie: function(s) {
		var i;
		for (i = 0; i < 3; i++) s = s * 16807 % 2147483647;
		return function() { s = s * 16807 % 2147483647; return (s - 1) / Game.Torneo.MAXIMO; };
	},
	/**
	 * El torneo entero que sale de una semilla, si quien juega gana todas sus rondas. @return {Array<Array<{a, b, g, m}>>} por ronda, sus duelos: a y b = quién
	 * juega, g = quién pasa (0 | 1; -1 en la final, que se juega de verdad), m = partidas que ganó quien quedó fuera
	 */
	cuadro: function(id, s) {
		var T = Game.Torneo, t = T.de(id), azar = T.serie(s), l = t.inscritos.slice(), rondas = [], i, j, x, y, p, fila, sigue;
		var fuerza = function(q) { return t.fuerza[Game.NPCS[q].rango]; };
		for (i = l.length - 1; i > 0; i--) { j = Math.floor(azar() * (i + 1)); x = l[i]; l[i] = l[j]; l[j] = x; }
		fila = [T.YO].concat(l, t.campeona);
		while (fila.length > 1) {
			sigue = [];
			rondas.push([]);
			for (i = 0; i < fila.length; i += 2) {
				p = {a: fila[i], b: fila[i + 1], g: 0, m: 0};
				x = azar(); y = azar();
				if (fila.length === 2) p.g = -1;
				else if (p.a !== T.YO) p.g = p.b === t.campeona || x >= fuerza(p.a) / (fuerza(p.a) + fuerza(p.b)) ? 1 : 0;
				p.m = Math.floor(y * t.gana);
				rondas[rondas.length - 1].push(p);
				sigue.push(p.g === 1 ? p.b : p.a);
			}
			fila = sigue;
		}
		return rondas;
	},
	/** Contra quién toca ahora. x = v.actividad */
	rival: function(x) { return Game.Torneo.cuadro(x.nodo, x.s)[x.e][0].b; },
	/**
	 * Lo que se puede enseñar del cuadro: los duelos ya jugados con su resultado, los de esta ronda sin resolver y las rondas que faltan vacías.
	 * @return {Array<{nombre, estado: "hecha" | "toca" | "falta", duelos: [{a, b, ga, gb, gana: "a" | "b" | ""}]}>} a y b = "" si aún no se sabe
	 */
	vista: function(x) {
		var T = Game.Torneo, n = T.de(x.nodo).gana;
		return T.cuadro(x.nodo, x.s).map(function(ronda, e) {
			var estado = e < x.e ? "hecha" : e === x.e ? "toca" : "falta";
			return {nombre: T.RONDAS[e], estado: estado, duelos: ronda.map(function(p, i) {
				var mio = estado === "toca" && !i, hecha = estado === "hecha";
				return estado === "falta" ? {a: "", b: e === T.RONDAS.length - 1 ? p.b : "", ga: 0, gb: 0, gana: ""} :
					{a: p.a, b: p.b, ga: hecha ? (p.g ? p.m : n) : mio ? x.w : 0, gb: hecha ? (p.g ? n : p.m) : mio ? x.l : 0, gana: hecha ? (p.g ? "b" : "a") : ""};
			})};
		});
	},
	/** Victorias que faltan para poder volver a inscribirse (0 = ya se puede). */
	espera: function(v) { return Math.max(0, v.copa.hasta - v.contadores.ganadas); },
	/** ¿Falta que el anunciador presente esta ronda? Una vez por ronda, antes de su primera partida. */
	porPresentar: function(x) { var t = Game.Torneo.de(x.nodo); return !!(t && t.anuncio) && !x.w && !x.l && x.p !== x.e + 1; },
	/** El veredicto de la jueza que falta por contar, al acabar una Copa: detrás de la escena del Coliseo, si la hay. null = ninguno. */
	veredicto: function(v) {
		var id = v.copa.d && Object.keys(Game.ECONOMIA.actividades).filter(function(x) { var t = Game.Torneo.de(x); return t && t.anuncio && Game.ESCENAS[t.anuncio] && Game.ESCENAS[t.anuncio].s[v.copa.d]; })[0];
		return id ? {escena: Game.Torneo.de(id).anuncio, sec: v.copa.d, nodo: id, npc: ""} : null;
	},
	/** Una frase de la lista, siempre la misma para el mismo número. */
	frase: function(l, n) { return l[n % l.length]; },
	/** Lo que grita el anunciador al acabar una partida. p = lo que devolvió `partida`, n = número cualquiera para variar. */
	anuncio: function(p, ganador, rival, fin, n) {
		var F = Game.CHISMES.torneo.anuncios, k = fin ? "campeon" : p.fuera ? "fuera" : p.pasa ? "pasa" : ganador > 0 ? "gana" : ganador < 0 ? "pierde" : "empata";
		return Game.Torneo.frase(F[k], n).replace("{rival}", Game.NPCS[rival].nombre);
	},
	/** Lo que comentan Tik y Tok desde la grada de prensa, «Tik | Tok» ("" = todavía no las conoces). Entre rondas hablan de otro duelo del cuadro. */
	comentario: function(x, v) {
		var T = Game.Torneo, C = Game.CHISMES.torneo.comentarios, l, d;
		if (!v.npcs.tik || !v.npcs.tik.visto) return "";
		if (x.w || x.l) return T.frase(C[x.w && x.l ? "uno_uno" : x.w ? "uno_cero" : "cero_uno"], x.s);
		if (!x.e) return T.frase(C.inicio, x.s);
		if (x.e === T.RONDAS.length - 1) return T.frase(C.final, x.s);
		l = T.cuadro(x.nodo, x.s)[x.e - 1].slice(1);
		d = l[x.s % l.length];
		return T.frase(C[d.m ? "renida" : "paliza"], x.s + x.e).replace("{gana}", Game.NPCS[d.g ? d.b : d.a].nombre).replace("{pierde}", Game.NPCS[d.g ? d.a : d.b].nombre);
	},
	/** Una partida terminada. Cambia x (v.actividad) y v.copa. @return {{nombre, en, w, l, gana, pasa, fuera, siguiente}} */
	partida: function(x, ganador, v) {
		var T = Game.Torneo, t = T.de(x.nodo), o;
		if (ganador > 0) x.w++;
		else if (ganador < 0) x.l++;
		o = {nombre: T.RONDAS[x.e], en: T.EN[x.e], w: x.w, l: x.l, gana: t.gana, pasa: x.w >= t.gana, fuera: x.l >= t.gana, siguiente: ""};
		if (o.pasa || o.fuera) x.w = x.l = 0;
		if (o.fuera) v.copa.hasta = v.contadores.ganadas + t.espera;
		if (o.fuera || (o.pasa && x.e === T.RONDAS.length - 1)) { v.copa.s = 0; v.copa.d = o.fuera ? "fuera" : "campeon"; }   // el próximo torneo sortea otro cuadro
		else if (o.pasa) o.siguiente = T.cuadro(x.nodo, x.s)[x.e + 1][0].b;
		return o;
	},
	/**
	 * Actividad guardada de un torneo, válida o null. La Copa de tres duelos que había antes (sin semilla) se cambia por un cuadro nuevo desde octavos con el
	 * pase ya pagado, que además se puede cancelar: nadie pierde lo que pagó.
	 */
	limpiar: function(x, jugadas) {
		var T = Game.Torneo, t = T.de(x.nodo), ent = function(n, a, b) { return typeof n === "number" && n === Math.floor(n) && n >= a && n <= b; };
		if (!ent(x.s, 1, T.MAXIMO)) { x.s = 1 + Game.Bazar.hash("copa" + jugadas) % T.MAXIMO; x.e = x.w = x.l = x.jug = 0; delete x.p; return x; }
		x.w = ent(x.w, 0, t.gana - 1) ? x.w : 0;
		x.l = ent(x.l, 0, t.gana - 1) ? x.l : 0;
		if (x.w || x.l) x.jug = 1;
		if (!ent(x.p, 1, T.RONDAS.length)) delete x.p;
		return x;
	}
};
