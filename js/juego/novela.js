"use strict";

/**
 * NOVELA (25-dic-2026): intérprete de las escenas de la Aventura (Game.ESCENAS, generado desde aventura/escenas/*.txt; formato en
 * docs/AVENTURA_PLAN.md). Sin pantalla: js/interfaz/novela_ui.js pide el siguiente paso y lo dibuja.
 * Una sesión trabaja sobre una COPIA del guardado y solo se confirma al acabar (`confirmar`): si se cierra a medias, la escena se repite entera y nada
 * queda a medio dar. En repaso (volver a ver una escena) no cambia nada y las elecciones salen como se tomaron.
 * Paso (`avanzar`): {tipo: "di", q: quién ("" = narración), e: expresión, t, a: cómo se le llama si aún no se ha oído su nombre} | {tipo: "elige", id, l: [textos]} | {tipo: "carta", id, nombre, rota: "rota" | "cosida"} |
 *   {tipo: "nudos", n} | {tipo: "pausa"} | {tipo: "fin", duelo, tienda, ir}. Lo que cambia en escena está en la sesión: fondo, mirada (la cámara sobre un mural), musica, figuras {i, c, d}
 *   y `sonidos` (los pedidos desde el paso anterior).
 */
Game.Novela = {
	/** o: {nodo, npc (rival de la escena), repaso, v (Banco de pruebas: el guardado con el que se cuenta), rota: el lugar de la carta que se cose, y: otra sección de la misma escena que se cuenta a continuación}. null si no existe la sección. */
	crear: function(escena, sec, v, o) {
		var E = Game.ESCENAS[escena], S;
		o = o || {};
		if (!E || !E.s[sec]) return null;
		S = {escena: escena, sec: sec, titulo: E.t, nodo: o.nodo || "", npc: o.npc || "", repaso: !!o.repaso, prueba: !!o.v, v: JSON.parse(JSON.stringify(v)), pila: [{l: E.s[sec], i: 0}],
			fondo: "", mirada: null, musica: "", figuras: {i: null, c: null, d: null}, sinMentor: {}, dibujo: {}, sonidos: [], cuento: 0, mano: "", opcion: 0, espera: null, cartas: [], adornos: [], rotas: [], rota: o.rota || "", fin: null, historial: []};
		if (o.y && E.s[o.y]) S.pila.unshift({l: E.s[o.y], i: 0});
		S.veces = S.v.vistas[escena + ":" + sec] || 0;
		return S;
	},

	// ---------------------------------------------------------------- condiciones
	condicion: function(c, S) {
		var v = S.v, A = Game.Aventura, n;
		switch (c[0]) {
			case "no": return !Game.Novela.condicion(c.slice(1), S);
			case "mano": return (S.mano || Game.Postura.mano(v) || v.manoPrevia || "abierta") === c[1];
			case "opcion": return S.opcion === c[1];
			case "eleccion": return v.elecciones[c[1]] === c[2] - 1;
			case "bandera": return c[2] ? v.banderas[c[1]] === c[2] : !!v.banderas[c[1]];
			case "hito": return v.hitos.indexOf(c[1]) >= 0;
			case "postura": return c[2].indexOf(Game.Postura.de(c[1], v)) >= 0;
			case "perfil": return c[2].indexOf(Game.Perfil.de(c[1], v)) >= 0;
			case "fama": return c[1].indexOf(Game.Postura.fama(v)) >= 0;
			case "visita": n = S.veces + 1; return c[2] ? n >= c[1] : n === c[1];
			case "travesia": return c[2] ? v.travesia >= c[1] : v.travesia === c[1];
			case "conoce": return Game.Nombres.sabe(c[1], v);
			case "vencio": return !!(v.npcs[c[1]] && v.npcs[c[1]].v);
			case "trasDerrota": n = v.npcs[S.npc || (S.nodo && A.npcDe(S.nodo, v))]; return !!n && n.u === -1;
			case "superado": return A.superado(c[1], v);
			case "objeto": return Game.Objetos.tiene(c[1], v);
			case "pasaje": return Game.Economia.alcanza(c[1], v);
			case "lugar": return S.nodo === c[1];
			case "cosida": return Object.keys(v.rotas).some(function(k) { return v.rotas[k].e === 3; });   // Tabitha ya cosió alguna carta; no se olvida en otra travesía
		}
		return false;
	},
	/** ¿La escena entrega esa carta de la historia? */
	entrega: function(E, clave) {
		var mira = function(l) { return l.some(function(o) { return (o.o === "carta" && o.v === clave) || (o.o === "si" && (mira(o.a) || mira(o.b))) || (o.o === "varia" && o.l.some(mira)); }); };
		return Object.keys(E.s).some(function(k) { return mira(E.s[k]); });
	},

	// ---------------------------------------------------------------- avance
	/** Quita de escena a un personaje. */
	quitar: function(S, q) { ["i", "c", "d"].forEach(function(p) { if (S.figuras[p] && S.figuras[p].q === q) S.figuras[p] = null; }); },
	figura: function(S, q) { var r = null; ["i", "c", "d"].forEach(function(p) { if (S.figuras[p] && S.figuras[p].q === q) r = S.figuras[p]; }); return r; },
	/** Confianza (c) o respeto (r) de un personaje. */
	sumar: function(v, npc, clave, n) { var p = v.npcs[npc] || (v.npcs[npc] = {}); p[clave] = Math.max(-9, Math.min(9, (p[clave] || 0) + n)); },

	/** Siguiente paso. Con una elección sin contestar, vuelve a dar la misma. */
	avanzar: function(S) {
		var N = Game.Novela, m, o, f, x;
		S.sonidos = [];
		if (S.espera) return S.espera;
		if (S.fin) return S.fin;
		S.trae = ""; S.solo = false;
		while (S.pila.length) {
			m = S.pila[S.pila.length - 1];
			if (m.i >= m.l.length) { S.pila.pop(); continue; }
			o = m.l[m.i++];
			switch (o.o) {
				case "di":
					f = o.q && N.figura(S, o.q);
					if (f) f.e = o.e;
					if (o.q && Game.NPCS[o.q]) (S.v.npcs[o.q] || (S.v.npcs[o.q] = {})).visto = 1;
					(o.p || []).forEach(function(q) { Game.Nombres.aprender(q, S.v); });   // se presenta, o alguien dice su nombre
					x = {tipo: "di", q: o.q || "", e: o.e || "", t: o.t};
					if (o.q && !Game.Nombres.sabe(o.q, S.v)) x.a = Game.Nombres.anonimo(o.q);   // todavía no se sabe cómo se llama
					if (o.n) x.n = o.n;   // criatura de la carta que se enseña con la frase (solo atrezo)
					S.historial.push(x);
					return x;
				case "elige":
					x = S.v.elecciones[o.id];
					if (typeof x === "number" && o.l[x]) {   // ya contestada en esta travesía: sale tal como se dijo, sin sumar otra vez
						N.aplicar(S, o, x, true);
						if (o.z) break;   // mirar un detalle no es decir nada
						x = {tipo: "di", q: "tu", e: "", t: o.l[x].t};
						S.historial.push(x);
						return x;
					}
					S.espera = {tipo: "elige", id: o.id, l: o.l.map(function(y) { return y.t; }), op: o};
					return S.espera;
				case "si": S.pila.push({l: o.c.every(function(c) { return N.condicion(c, S); }) ? o.a : o.b, i: 0}); break;
				case "varia": S.pila.push({l: o.l[S.veces % o.l.length], i: 0}); break;
				case "entra": N.quitar(S, o.q); S.figuras[o.p] = {q: o.q, e: o.e}; break;
				case "sale": N.quitar(S, o.q); S.desvanece = o.l ? o.q : ""; break;
				case "mentor": S.sinMentor[o.q] = o.n === 1 ? 1 : 0; S.trae = o.n === 1 ? "" : o.q; S.solo = o.n === 2; break;   // su Mentor no está (1) o se ve desde aquí (0 y 2); trae: lo presenta la frase que sigue (con 2, aunque su invocador no esté). Game.NovelaUI.mentorDe
				case "dibujo": S.dibujo[o.q] = o.v; break;   // otro retrato suyo: Game.personajeArte y Game.NovelaUI.rutaMentor
				case "fondo": S.fondo = o.v === "lugar" ? N.fondoDe(S.nodo) : o.v; S.figuras = {i: null, c: null, d: null}; S.mirada = null; break;
				case "mirada": S.mirada = o.v; break;
				case "musica": S.musica = o.v; break;
				case "cuento": S.cuento = o.v; break;
				case "sonido": S.sonidos.push(o.v); break;
				case "pausa": return {tipo: "pausa"};
				case "duelo":
					S.fin = {tipo: "fin", duelo: S.repaso ? "" : o.q, tienda: "", ir: ""};
					x = S.repaso ? "" : N.aviso(S, o.q);
					if (!x) return S.fin;
					x = {tipo: "di", q: "ulu", e: "habla", t: x};
					S.historial.push(x);
					return x;
				case "carta":
					if (S.repaso && !S.prueba) break;   // en el Banco de pruebas se ve, aunque no se guarda
					S.cartas.push(o.v);
					return {tipo: "carta", clave: o.v, id: Game.Aventura.cartaHistoria(o.v), nombre: Game.Aventura.nombreCarta(o.v), sellar: !!o.s};
				case "rota": case "cosida":   // una carta partida en dos, o la que Tabitha acaba de coser (js/juego/costura.js)
					x = Game.Costura.enEscena(S, o.o);
					if (!x) break;
					return {tipo: "carta", clave: "", id: x, nombre: Game.Costura.nombre(x), rota: o.o};
				case "nudos": if (!S.repaso || S.prueba) { S.v.nudos += o.v; return {tipo: "nudos", n: o.v}; } break;
				case "bolsa": if (!S.repaso) S.v.bolsa = Game.ECONOMIA.pasajes[o.v].precio; break;   // solo paga ese pasaje (Game.Economia.viajar)
				case "adorno": if (!S.repaso && Game.Bazar.dar(o.v, S.v)) S.adornos.push(o.v); break;
				case "hito": if (!S.repaso) Game.Hitos.conceder(Game.Hitos.buscar(o.v), S.v); break;
				case "bandera": S.v.banderas[o.k] = o.v; break;
				case "confianza": case "respeto": N.sumar(S.v, o.q, o.o === "confianza" ? "c" : "r", o.n); break;
				case "decision": if (!S.repaso) S.v.mano = S.mano || Game.Postura.mano(S.v) || "abierta"; break;
				case "superado": if (S.nodo && !Game.Aventura.hecho(S.nodo, S.v)) S.v.superados.push(S.nodo); break;
				case "tienda": S.tienda = o.q; break;
				case "ir": S.ir = o.v; break;
			}
		}
		S.fin = {tipo: "fin", duelo: "", tienda: (!S.repaso && S.tienda) || "", ir: (!S.repaso && S.ir) || ""};
		return S.fin;
	},
	/** La orden que viene justo después, sin avanzar. */
	siguiente: function(S) { var m = S.pila[S.pila.length - 1]; return (m && m.l[m.i]) || null; },
	/** El próximo fondo de la escena, para pedir su imagen antes de que haga falta. */
	proximoFondo: function(S) { var m = S.pila[S.pila.length - 1], l = m ? m.l.slice(m.i).filter(function(o) { return o.o === "fondo" && o.v !== "lugar"; }) : []; return l.length ? l[0].v : ""; },
	/** Fondo del lugar donde ocurre ([fondo: lugar]): el primero de su propia escena. */
	fondoDe: function(id) {
		var n = Game.Aventura.nodo(id), E = n && Game.ESCENAS[n.escena], l = E ? E.s.antes.filter(function(o) { return o.o === "fondo" && o.v !== "lugar"; }) : [];
		return l.length ? l[0].v : "cruce_caminos";
	},
	/** La guía dice cómo juega el rival antes del duelo (decisión de Yei, 26-dic-2026), hasta que le ganas por primera vez. "" = nada que decir. */
	aviso: function(S, npc) {
		var A = Game.Aventura, n;
		if (npc && S.nodo && Game.Actividades.de(S.nodo)) {
			n = Game.Torneo.de(S.nodo);
			if (n && S.escena && S.escena !== n.anuncio && S.v.actividad && Game.Torneo.porPresentar(S.v.actividad)) return "";   // lo dirá tras la presentación
			npc = A.npcDe(S.nodo, S.v);   // en un torneo el rival lo dice el cuadro
		}
		else if (npc === "paso_*") npc = S.npc && Game.NPCS[S.npc] ? S.npc : S.nodo && A.npcDe(S.nodo, S.v);
		n = npc && S.v.npcs[npc];
		return n && n.v ? "" : npc && Game.NPCS[npc] && Game.NPCS[npc].aviso || "";
	},
	/** Consecuencias de una opción. ya = se contestó antes: solo cuenta para las condiciones de esta escena. */
	aplicar: function(S, op, i, ya) {
		var o = op.l[i], v = S.v;
		S.opcion = i + 1;
		if (o.m) S.mano = o.m;
		if (ya) return;
		v.elecciones[op.id] = i;
		if (o.m) v.tendencia += o.m === "abierta" ? 1 : -1;
		o.e.forEach(function(e) { if (e[0] === "bandera") v.banderas[e[1]] = e[2]; else Game.Novela.sumar(v, e[1], e[0] === "confianza" ? "c" : "r", e[2]); });
	},
	/** Quien está en pantalla y se siente aludido pone cara al oír la respuesta. Si contesta enseguida, manda la cara de su réplica. */
	reaccion: function(S, opcion) {
		var suma = {};
		opcion.e.forEach(function(e) { if (e[0] === "confianza" || e[0] === "respeto") suma[e[1]] = (suma[e[1]] || 0) + e[2]; });
		["i", "c", "d"].forEach(function(p) { var f = S.figuras[p], n = f && suma[f.q]; if (n) f.e = n > 0 ? "alegre" : n < -1 ? "enojo" : "duda"; });
	},
	/** Contesta la elección pendiente (0, 1, 2). @return {boolean} */
	elegir: function(S, i) {
		var e = S.espera;
		if (!e || !e.op.l[i]) return false;
		S.espera = null;
		Game.Novela.aplicar(S, e.op, i, false);
		Game.Novela.reaccion(S, e.op.l[i]);
		if (!e.op.z) S.historial.push({tipo: "di", q: "tu", e: "", t: e.op.l[i].t});
		return true;
	},

	/** Acabó la escena: guarda la copia, entrega las cartas y apunta las hazañas. @return {{cartas, hazanas}} */
	confirmar: function(S) {
		var A = Game.Aventura, v = S.v, n = S.nodo && A.nodo(S.nodo), k = S.escena + ":" + S.sec, o = {cartas: [], hazanas: [], piezas: [], adornos: S.adornos};
		if (S.repaso) return o;
		v.vistas[k] = (v.vistas[k] || 0) + 1;
		if (v.pendiente && n && A.escenaDe(v.pendiente.nodo, v.pendiente.npc) === S.escena && v.pendiente.sec === S.sec) v.pendiente = null;
		if (v.copa.d === S.sec && n && Game.Torneo.de(S.nodo) && Game.Torneo.de(S.nodo).anuncio === S.escena) v.copa.d = "";
		if (S.nodo) v.lugar = S.nodo;
		if (/^trabajo_/.test(S.escena)) Object.keys(v.elecciones).forEach(function(x) { if (/^trabajo_/.test(x)) delete v.elecciones[x]; });   // la próxima vez se vuelve a preguntar
		S.cartas.forEach(function(c) { var x = A.darCarta(c, v, (n && n.nombre) || S.titulo); if (x) o.cartas.push(x); });
		S.rotas.forEach(function(id) { Game.Album.hallar(id, Date.now(), (n && n.nombre) || S.titulo); });
		o.piezas = Game.Codice.revisar(v);
		o.hazanas = A.hazanas(v, null);
		o.cartas = o.cartas.concat(A.cartasDeHazanas(v));
		o.hazanas.forEach(function(h) { if (h.entrega) o.cartas.push(h.entrega); });
		o.medallas = Game.Medallas.revisar(v);
		A.guardar(v);
		return o;
	}
};
