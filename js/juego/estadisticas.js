"use strict";

/**
 * ESTADÍSTICAS DE LAS PRUEBAS CON PERSONAS (15-dic-2026, decisión del usuario): qué hacen los jugadores humanos, a partir de las partidas
 * que guarda Game.Historial. Solo cuentan las terminadas con resultado o rendición (Game.Historial.valida). Funciones puras: las usan la
 * pantalla (js/interfaz/estadisticas_ui.js) y tools/historial.js.
 *
 * Una partida en red puede llegar por los dos lados: `unir` la deja en una, con los tiempos reales de cada jugador.
 * «Lado humano» = cada jugador que es una persona (contra la CPU uno, el azul; entre dos personas, los dos). Las partidas con ayuda de F1
 * no entran: ahí juega la IA.
 */
Game.Estadisticas = {
	MINIMO: 30,   // con menos partidas los porcentajes son solo orientativos

	/** Partidas en red guardadas por los dos jugadores: una sola, con las jugadas de cada uno tal como las midió su navegador. */
	unir: function(partidas) {
		var red = {}, out = [];
		partidas.forEach(function(p) {
			if (p.modo !== "red") { out.push(p); return; }
			var v = red["_" + p.id], q = {}, k;
			if (!v) {
				for (k in p) q[k] = p[k];
				q.jugadas = p.jugadas.slice();
				q.medidos = [p.local];
				red["_" + p.id] = q;
				out.push(q);
			} else if (v.medidos.indexOf(p.local) < 0 && v.jugadas.length === p.jugadas.length) {
				v.medidos.push(p.local);
				p.jugadas.forEach(function(x, i) { if (x.j === p.local) v.jugadas[i] = x; });
			}
		});
		return out;
	},

	/** Lados que jugó una persona. */
	humanos: function(p) { return p.modo === "red" || p.local === "ambos" ? ["azul", "rojo"] : [p.local]; },

	conAyuda: function(p) { return p.jugadas.some(function(x) { return x.por === "f1"; }); },

	/** Filtro: {modo: "" | "personas" | cpu | local | red | pruebas, rival, jugador, version, reglas: "" | "defecto" | "cambiadas", motivo (cómo terminó: vida, nexos, triada...; "alternativa" = Nexos o Tríada), propio}. */
	filtrar: function(partidas, f) {
		return partidas.filter(function(p) {
			if (f.modo === "personas" ? p.modo === "pruebas" : (f.modo && p.modo !== f.modo)) return false;
			if (f.rival && p.rival !== f.rival) return false;
			if (f.version && p.version !== f.version) return false;
			if (f.motivo && (f.motivo === "alternativa" ? !/^(nexos|triada)$/.test(p.motivo) : p.motivo !== f.motivo)) return false;
			if (f.jugador && (p.jugador || f.propio) !== f.jugador) return false;
			if (f.reglas && (Object.keys(p.reglas || {}).length ? "cambiadas" : "defecto") !== f.reglas) return false;
			return true;
		});
	},

	/** Intervalo de confianza del 95 % de una proporción (Wilson), en %. */
	intervalo: function(a, n) {
		if (!n) return [0, 100];
		var p = a / n, z = 1.96, q = 1 + z * z / n, m = (p + z * z / (2 * n)) / q, d = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / q;
		return [100 * Math.max(0, m - d), 100 * Math.min(1, m + d)];
	},

	mediana: function(a) {
		if (!a.length) return 0;
		var b = a.slice().sort(function(x, y) { return x - y; }), m = Math.floor(b.length / 2);
		return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
	},

	/**
	 * @param {Object[]} partidas  ya filtradas y unidas
	 * @param {function(number): ?Object} carta  {coste, elemento, nivel} de una carta por su id
	 * @param {boolean=} unJugador  el filtro es de un solo jugador: en red cuenta su lado y no el del rival
	 * Las parejas [a, n] son «veces que pasó» de «veces posibles».
	 */
	calcular: function(partidas, carta, unJugador) {
		var E = Game.Estadisticas, ceros = function() { var a = []; for (var c = 0; c < 16; c++) a.push(0); return a; };
		var r = {n: 0, ayuda: 0, empates: 0, inicia: [0, 0], lados: 0, turnos: [], minutos: [], ms: [], motivos: {},
			cpu: {total: [0, 0], iniciando: [0, 0], respondiendo: [0, 0], rival: {}},
			jugadas: 0, capturas: 0, lineas: 0, danio: 0, sacrificios: 0, exhumados: 0, conBono: 0, manaBonos: 0, ofertas: [], bonos: {}, combos: {}, cartas: {},
			casillas: ceros(), primera: ceros(), coste: {}, elemento: {}, nivel: {}, partidas: []};
		var mas = function(o, k) { o[k] = (o[k] || 0) + 1; };
		partidas.forEach(function(p) {
			if (E.conAyuda(p)) { r.ayuda++; return; }
			var lados = unJugador && p.medidos ? p.medidos : E.humanos(p), cuenta = {};
			r.n++; r.partidas.push(p);
			r.turnos.push(p.turnos); r.minutos.push(p.segundos / 60);
			mas(r.motivos, p.motivo);
			if (p.gana === "empate") r.empates++;
			r.inicia[1]++;
			if (p.gana === p.inicia) r.inicia[0]++;
			if (p.modo !== "red" && lados.length === 1) {
				var g = p.gana === lados[0] ? 1 : 0, c = r.cpu, v = c.rival[p.rival] = c.rival[p.rival] || [0, 0];
				[c.total, p.inicia === lados[0] ? c.iniciando : c.respondiendo, v].forEach(function(x) { x[0] += g; x[1]++; });
			}
			lados.forEach(function(l) {
				cuenta[l] = {cartas: {}, bonos: {}, primera: true};
				r.lados++;
				if (p.subasta) r.ofertas.push(p.subasta[l]);
			});
			p.jugadas.forEach(function(x) {
				var l = cuenta[x.j];
				if (!l) return;   // la CPU
				var tipos = Object.keys(x.bon || {}).sort(), suma = 0, k;
				tipos.forEach(function(t) {
					var b = r.bonos[t] = r.bonos[t] || {tipo: t, veces: 0, valor: 0, lados: 0, gana: 0};
					b.veces++; b.valor += x.bon[t];
					if (t !== "PRIMER_GOLPE") suma += x.bon[t];   // ese da daño, no maná
					if (!l.bonos[t]) { l.bonos[t] = true; b.lados++; if (p.gana === x.j) b.gana++; }
				});
				r.manaBonos += suma;
				if (x.c === undefined) return;   // rendirse
				k = r.cartas["c" + x.c] = r.cartas["c" + x.c] || {id: x.c, usos: 0, lados: 0, gana: 0, cap: 0, dan: 0, mana: 0, sac: 0, exh: 0};
				if (x.a === "sacrifica") { r.sacrificios++; k.sac++; }
				else if (x.a === "exhuma") { r.exhumados++; k.exh++; }
				if (x.a !== "coloca") return;
				r.jugadas++;
				if (!p.medidos || p.medidos.indexOf(x.j) >= 0) r.ms.push(x.ms);
				r.casillas[x.p]++;
				if (l.primera) { l.primera = false; r.primera[x.p]++; }
				r.capturas += x.cap || 0; r.lineas += x.lin || 0; r.danio += x.dan || 0;
				k.usos++; k.cap += x.cap || 0; k.dan += x.dan || 0; k.mana += suma;
				if (!l.cartas[x.c]) { l.cartas[x.c] = true; k.lados++; if (p.gana === x.j) k.gana++; }
				var d = carta(x.c);
				if (d) { mas(r.coste, d.coste); mas(r.elemento, d.elemento); mas(r.nivel, d.nivel); }
				if (tipos.length) r.conBono++;
				var juntos = tipos.filter(function(t) { return t !== "COMBO" && t !== "RESILIENCIA" && t !== "ULTRA"; });   // COMBO y los multiplicadores son consecuencia de los demás
				if (juntos.length > 1) mas(r.combos, juntos.join("+"));
			});
		});
		return r;
	}
};
