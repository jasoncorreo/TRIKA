"use strict";

/**
 * «MIS ESTADÍSTICAS» (Fase 3, 21-dic-2026): pantalla del jugador, sin contraseña. Solo lee resúmenes de lo que ya guarda el navegador:
 *   trika.progreso (Game.Progreso: récord por nivel y logros), trika.aprende (Game.Tutorial) y trika.historial (Game.Historial, solo
 *   el resultado de cada partida; nunca muestra jugadas ni lo exporta). «Borrar progreso» vive aquí; NO borra el historial.
 * Las estadísticas de equilibrio (Game.EstadisticasUI) son solo del menú Pruebas, con contraseña.
 * `calcular` es puro (las pruebas le pasan datos de ejemplo); `html` lo pinta; `abrir` lo muestra en Game.Viewer (kind "misEstadisticas").
 */
Game.MisEstadisticas = {
	pct: function(v, p) { return p > 0 ? Math.round(100 * v / p) : null; },

	/**
	 * @param {Object} progreso  como Game.Progreso.leer()
	 * @param {Object} historial como Game.Historial.leer(): {jugador, partidas}
	 * @param {Object} aprende   como Game.Tutorial.progreso(): {hechas: number[]}
	 * @param {Object} [opc]     {todo: interruptor de Pruebas (solo para el desbloqueo), totalLecciones}
	 */
	calcular: function(progreso, historial, aprende, opc) {
		var M = Game.MisEstadisticas, P = Game.Progreso, ids = Game.idsNivelesIA(), op = opc || {}, r = {}, i;
		progreso = progreso || P.vacio();
		var partidas = (historial && historial.partidas) || [], yo = historial && historial.jugador;
		var tot = {p: 0, v: 0, d: 0, e: 0};
		r.niveles = ids.map(function(id) {
			var v = progreso.victorias[id] || 0, d = progreso.derrotas[id] || 0, e = progreso.empates[id] || 0, p = v + d + e;
			tot.p += p; tot.v += v; tot.d += d; tot.e += e;
			return {id: id, nombre: Game.NIVELES_IA[id].nombre, p: p, v: v, d: d, e: e, pct: M.pct(v, p), abierto: P.desbloqueado(id, progreso, !!op.todo)};
		});
		tot.pct = M.pct(tot.v, tot.p);
		r.cpu = tot;
		r.alcanzado = null; r.vencido = null;   // el más alto desbloqueado y el más alto vencido (nombres)
		r.niveles.forEach(function(n) { if (n.abierto) r.alcanzado = n.nombre; if (n.v > 0) r.vencido = n.nombre; });
		r.logros = P.LOGROS.map(function(l) {
			var f = progreso.logros[l.id];
			return {id: l.id, nombre: l.nombre, desc: l.desc, conseguido: f !== undefined, fecha: f !== undefined && f > 0 ? f : null};
		});
		var N = op.totalLecciones || 0, hechas = ((aprende && aprende.hechas) || []).filter(function(n) { return !N || n <= N; }).length;
		r.lecciones = {hechas: hechas, total: N};
		// Historial: solo las partidas de este navegador (las que llegan de otros jugadores por red o archivo no son suyas)
		var mias = partidas.filter(function(p) { return p && (!p.jugador || !yo || p.jugador === yo); });
		r.red = {jugadas: 0, ganadas: 0, perdidas: 0, empates: 0};
		r.local = 0;
		mias.forEach(function(p) {
			if (p.modo === "red" && (p.local === "azul" || p.local === "rojo")) {
				r.red.jugadas++;
				if (p.gana === "empate") r.red.empates++; else if (p.gana === p.local) r.red.ganadas++; else r.red.perdidas++;
			} else if (p.modo === "local") r.local++;
		});
		// Racha contra la CPU (del historial, por orden de fecha; una rendición cuenta como derrota): null si no hay partidas
		var cpu = mias.filter(function(p) { return p.modo === "cpu" && p.local === "azul"; })
			.sort(function(a, b) { return a.fecha < b.fecha ? -1 : (a.fecha > b.fecha ? 1 : 0); });
		var actual = 0, mejor = 0;
		cpu.forEach(function(p) { actual = p.gana === "azul" ? actual + 1 : 0; if (actual > mejor) mejor = actual; });
		r.racha = cpu.length ? {actual: actual, mejor: mejor} : null;
		r.vacio = !tot.p && !r.red.jugadas && !r.local && !hechas && !r.logros.some(function(l) { return l.conseguido; });
		return r;
	},

	/** Datos reales del navegador. */
	datos: function() {
		var M = Game.MisEstadisticas, T = Game.Tutorial, h = null;
		try { h = Game.Historial ? Game.Historial.leer() : null; } catch (e) { h = null; }
		return M.calcular(Game.Progreso.leer(), h, T && T.progreso ? T.progreso() : null, {todo: Game.Progreso.todo(), totalLecciones: T && T.total ? T.total() : 0});
	},

	html: function(d) {
		var M = Game.MisEstadisticas, esc = Game.Viewer.esc, h = [];
		d = d || M.datos();
		function pc(n) { return n === null ? "—" : n + " %"; }
		function fila(a, b) { return "<div class=\"me-fila\"><span>" + a + "</span><b>" + b + "</b></div>"; }
		if (d.vacio) h.push("<p class=\"note\">Aún no has jugado ninguna partida. Cuando juegues contra la CPU, en red o con un amigo, aquí verás cómo te va.</p>");
		h.push("<h3>Contra la CPU</h3>");
		if (!d.cpu.p) h.push("<p class=\"note\">Todavía no has terminado ninguna partida contra la CPU.</p>");
		else h.push(fila("Partidas", d.cpu.p) + fila("Victorias · derrotas · empates", d.cpu.v + " · " + d.cpu.d + " · " + d.cpu.e) + fila("Victorias", pc(d.cpu.pct)));
		if (d.alcanzado) h.push(fila("Nivel alcanzado", esc(d.alcanzado)));
		h.push(fila("Nivel más alto vencido", d.vencido ? esc(d.vencido) : "ninguno aún"));
		if (d.racha) h.push(fila("Racha de victorias (actual · mejor)", d.racha.actual + " · " + d.racha.mejor));
		h.push("<div class=\"me-niveles\">");
		d.niveles.forEach(function(n) {
			h.push("<div class=\"me-nivel" + (n.abierto ? "" : " cerrado") + "\"><span class=\"me-nom\">" + esc(n.nombre) + " <em>" + Game.Progreso.estrellasHtml(n.id) + "</em></span>" +
				(n.abierto ? (n.p ? "<span>" + n.v + " V · " + n.d + " D" + (n.e ? " · " + n.e + " E" : "") + " · " + pc(n.pct) + "</span>" : "<span>sin partidas</span>") : "<span>🔒 " + esc(Game.Progreso.requisito(n.id)) + "</span>") + "</div>");
		});
		h.push("</div><h3>Logros</h3><div class=\"me-logros\">");
		d.logros.forEach(function(l) {
			h.push("<div class=\"me-logro" + (l.conseguido ? " ok" : "") + "\"><b>" + (l.conseguido ? "✓ " : "") + esc(l.nombre) + "</b><small>" + esc(l.desc) +
				(l.fecha ? " · " + esc(new Date(l.fecha).toLocaleDateString()) : "") + "</small></div>");
		});
		h.push("</div><h3>Aprende TRIKA</h3>" + fila("Lecciones completadas", d.lecciones.hechas + " de " + d.lecciones.total));
		h.push("<h3>Otras partidas</h3>");
		h.push(fila("En red (jugadas)", d.red.jugadas) + (d.red.jugadas ? fila("En red: ganadas · perdidas · empates", d.red.ganadas + " · " + d.red.perdidas + " · " + d.red.empates) : "") +
			fila("Dos jugadores en la misma pantalla", d.local));
		h.push("<div class=\"me-borrar\"><button type=\"button\" data-borrar-progreso title=\"Borra tu récord contra la CPU, los rivales desbloqueados, los logros y las lecciones de Aprende TRIKA (pide confirmación)\">Borrar progreso</button></div>");
		return h.join("");
	},

	abrir: function() { Game.Viewer.open("misEstadisticas"); },

	/** Botón «Borrar progreso» de la pantalla: pide confirmación, borra (no toca el historial) y refresca. */
	borrar: function() {
		if (!Game.Progreso.pedirBorrar()) return false;
		if (Game.Titulo && Game.Titulo.rellenarNiveles) Game.Titulo.rellenarNiveles();
		if (Game.Viewer && Game.Viewer.kind === "misEstadisticas") Game.Viewer.render();
		return true;
	}
};
