"use strict";

/**
 * LAS DOS IA DE LA TRAMA (pedido de Yei, 1-ene-2027: «Esto es hacer trampa pero es parte de la historia ya que la trama lo necesita»). Solo las usa el modo
 * Historia, en los duelos que pide una escena (js/juego/trama.js); ni el motor, ni las reglas, ni los niveles de IA cambian.
 *  GANA    juega para ganar siempre.
 *  PIERDE  juega para perder siempre, sin que se note: empieza peleando con sus cartas de verdad y, cuando ya ha hecho algo de daño, abre el lado que no debe, no
 *          completa líneas y, si hace falta, paga de más y se queda sin maná.
 * Las dos hacen las mismas trampas, a la vista de nadie:
 *  1. En cada turno pueden tener en la mano CUALQUIER carta del catálogo: eligen la que les conviene y una de las suyas (boca abajo) se convierte en ella.
 *     Nunca repiten una que ya se haya visto y, a igual resultado, prefieren la más corriente y con ilustración.
 *  2. Ven la mano de quien juega y conocen su mazo, también la próxima carta que va a robar.
 * Cómo deciden: para cada casilla calculan qué valores hacen falta en cada lado (se sabe con qué puede responder el otro), buscan esas cartas, se quedan con las
 * mejores y las prueban sobre una copia del estado real contra las mejores respuestas de la persona. La búsqueda va por partes, como la de los niveles.
 */
(function() {
	var E = Engine, H = Game.IANiveles;
	var T = Game.IATrama = {
		CANDIDATAS: 14,      // jugadas que se prueban
		RESPUESTAS: 3,       // por cada una, cuántas respuestas de la persona (de la mejor a la tercera)
		JUGADAS: 3,          // jugadas simuladas después de la candidata
		LIMITE: 1500,        // ms como mucho por jugada
		RARA: [0, 0, 0, 1, 3, 5, 7, 9],   // lo que se aleja de lo corriente una carta, por rareza (en puntos de un lado)
		SIN_ARTE: 4,
		PELEA: 13,           // PIERDE: con más vida que esta en la persona, pelea de verdad
		PELIGRO: 6,          // PIERDE: con esta vida o menos en la persona, se acaba pagando de más
		LARGO: 36            // PIERDE: y también si la partida va por esta jugada
	};
	var LADOS = [-4, 1, 4, -1];   // arriba, derecha, abajo, izquierda

	// ------------------------------------------------------------------ el catálogo en listas de números
	var cat = null;
	function catalogo() {
		var l = Game.CARTAS, i, c, arte;
		if (cat && cat.l === l && cat.n === l.length) return cat;
		cat = {l: l, n: l.length, r: new Uint8Array(l.length * 4), el: new Uint8Array(l.length), mana: new Uint8Array(l.length), pena: new Uint8Array(l.length)};
		for (i = 0; i < l.length; i++) {
			c = l[i];
			cat.r[i * 4] = c.ranks[0]; cat.r[i * 4 + 1] = c.ranks[1]; cat.r[i * 4 + 2] = c.ranks[2]; cat.r[i * 4 + 3] = c.ranks[3];
			cat.el[i] = E.elementCode(c.element) || 0;
			cat.mana[i] = E.manaCost(c.ranks);
			arte = !Game.cartaDisponible || Game.cartaDisponible(c.id);
			cat.pena[i] = (T.RARA[c.rarity || 0] || 0) + (arte ? 0 : T.SIN_ARTE);
		}
		return cat;
	}

	/**
	 * La carta que mejor encaja. `min`: valor que necesita cada lado (GANA) o el que no puede pasar (PIERDE, con `meta`: el valor deseado de cada lado).
	 * `el`: elemento obligado, o -1. `usadas`: {id: true}. Pura. @return {object|null} la carta del catálogo
	 */
	T.buscar = function(min, el, usadas, meta) {
		var C = catalogo(), r = C.r, i, j, a, b, c, d, nota, mejor = null, menor = 1e9;
		for (i = 0, j = 0; i < C.n; i++, j += 4) {
			a = r[j]; b = r[j + 1]; c = r[j + 2]; d = r[j + 3];
			if (el >= 0 && C.el[i] !== el) continue;
			if (meta) {
				if (a > min[0] || b > min[1] || c > min[2] || d > min[3]) continue;
				nota = Math.abs(a - meta[0]) + Math.abs(b - meta[1]) + Math.abs(c - meta[2]) + Math.abs(d - meta[3]) + C.pena[i];
			} else {
				if (a < min[0] || b < min[1] || c < min[2] || d < min[3]) continue;
				nota = a + b + c + d + C.pena[i];
			}
			if (nota < menor && !usadas[C.l[i].id]) { menor = nota; mejor = C.l[i]; }
		}
		return mejor;
	};

	/** La carta más corriente que cuesta al menos `coste` (PIERDE: pagar de más), o null. */
	T.cara = function(coste, usadas) {
		var C = catalogo(), i, nota, mejor = null, menor = 1e9;
		for (i = 0; i < C.n; i++) {
			if (C.mana[i] < coste || usadas[C.l[i].id]) continue;
			nota = C.mana[i] * 10 + C.pena[i];
			if (nota < menor) { menor = nota; mejor = C.l[i]; }
		}
		return mejor;
	};

	/** Convierte una carta de la mano en otra del catálogo sin sacarla de su sitio: el mismo objeto (uid, dueño, lugar en pantalla) con otros datos. */
	T.transformar = function(carta, datos) {
		var n = (typeof Card !== "undefined" && carta instanceof Card) ? new Card(datos) : E.makeCard(datos);
		["id", "name", "hability", "ranks", "mana", "activa", "turnos", "turnosLeft", "element", "level", "rareza"].forEach(function(k) { if (n[k] !== undefined) carta[k] = n[k]; });
		["criatura", "habilidad"].forEach(function(k) { if (datos[k]) carta[k] = datos[k]; else delete carta[k]; });
		if (Game.Image && Game.Image.preloadCardArt && carta.getOwnFileName) Game.Image.preloadCardArt([carta]);
		return carta;
	};

	// ------------------------------------------------------------------ lo que se sabe de la mesa
	function vecina(p, d) {
		if ((d === 0 && p < 4) || (d === 1 && p % 4 === 3) || (d === 2 && p > 11) || (d === 3 && p % 4 === 0)) return -1;
		return p + LADOS[d];
	}
	/** +1, -1 o 0: lo que el elemento de la casilla le hace a una carta de ese elemento. */
	function ajuste(ia, el, p) {
		var x = ia.elements && ia.elements[p];
		return !x ? 0 : (x === el ? 1 : -1);
	}
	/** Ids que no puede usar: las suyas que ya se han visto. */
	function vistas(st, yo) {
		var u = {};
		st.board.concat(st.player.graveyard, st.opponent.graveyard, st.player.exile, st.opponent.exile).forEach(function(c) { if (c && c.originalOwner === yo) u[c.id] = true; });
		return u;
	}

	/** Por cada lado de una casilla: {tipo: "borde" | "mia" | "suya" | "libre", v: valor con el que esa vecina se defiende o con el que pueden atacar por ahí}. */
	function lados(ia, st, yo, p) {
		var otro = E.side(st, !yo), sig = otro.deck[otro.deck.length - 1], mano = sig ? otro.hand.concat([sig]) : otro.hand, d, q, c, out = [];
		var mejor = function(lado, donde) {
			var m = 0;
			mano.forEach(function(x) { m = Math.max(m, E.valorLado(x, lado) + ajuste(ia, x.element, donde)); });
			return m;
		};
		for (d = 0; d < 4; d++) {
			q = vecina(p, d);
			c = q < 0 ? null : st.board[q];
			if (q < 0) out.push({tipo: "borde", v: 0});
			else if (!c) out.push({tipo: "libre", v: mejor((d + 2) % 4, q)});
			else out.push({tipo: c.owner === yo ? "mia" : "suya", v: E.valorLado(c, (d + 2) % 4) + ajuste(ia, c.element, q)});
		}
		return out;
	}
	function entre(x, a, b) { return Math.max(a, Math.min(b, x)); }

	// ------------------------------------------------------------------ las propuestas de cada turno
	var IA = {
		/** Ni apertura ni planes de su perfil: aquí solo se busca. */
		choose: function() { this.elegir(); },

		auctionOffer: function(max) { return this.quiere > 0 ? Object.getPrototypeOf(this).auctionOffer.call(this, max) : []; },   // quien va a perder deja empezar

		/** Carta de la mano que se convertirá en la elegida: la que menos da al sacrificarla. */
		ficha: function() {
			var m = this.hand.slice().sort(function(a, b) { return a.mana - b.mana || a.uid - b.uid; });
			return m[0];
		},

		/** Añade a la lista una jugada con esa carta del catálogo en la casilla p. */
		proponer: function(lista, datos, p) {
			var k, c, f, plan, clave;
			if (!datos || lista.hay[(k = datos.id + "." + p)]) return;
			lista.hay[k] = true;
			c = E.makeCard(datos);
			c.uid = this._ficha.uid;
			c.owner = c.deckOwner = c.originalOwner = this._yo;
			f = this.features(c, p);
			clave = c.mana;
			if (lista.planes[clave] === undefined) lista.planes[clave] = this.sacrificePlan(c, 0);
			plan = lista.planes[clave];
			if (!plan) return;
			lista.push({card: c, datos: datos, position: p, plan: plan, f: f, winNow: f.winNow, loseNow: f.loseNow, value: this.moveValue(f) - plan.penalty - this.currentWeights().spend * this.payCost(c)});
		},

		propuestas: function(st) {
			var ia = this, lista = [], usadas = vistas(st, this._yo), mano = this.hand, W;
			lista.hay = {}; lista.planes = {};
			this._ficha = this.ficha();
			this.hand = mano.filter(function(c) { return c !== ia._ficha; });   // el plan de maná cuenta con las demás
			W = this.emptySpaces();
			W.forEach(function(p) {
				var L = lados(ia, st, ia._yo, p), el = (ia.elements && ia.elements[p]) || 0, aj = el ? -1 : 0, x;
				if (ia.quiere > 0) {
					var ataca = L.map(function(l) { return l.tipo === "suya" ? entre(l.v + 1 - aj, 1, 10) : 1; }), cubre = L.map(function(l) { return l.tipo === "libre" ? entre(l.v - aj, 1, 10) : 1; });
					var todo = ataca.map(function(v, d) { return Math.max(v, cubre[d]); });
					[todo, ataca, cubre].forEach(function(min) {
						ia.proponer(lista, T.buscar(min, -1, usadas), p);
						if (el) ia.proponer(lista, T.buscar(min.map(function(v) { return entre(v - 2, 1, 10); }), el, usadas), p);   // del elemento de la casilla: +1 en lugar de -1
					});
				} else {
					x = function(a, b) { return a + Math.floor(ia.random() * (b - a + 1)); };
					var tope = L.map(function(l) { return l.tipo === "suya" ? entre(l.v - aj, 1, 10) : l.tipo === "libre" ? entre(l.v - 1 - aj, 1, 10) : 8; });
					[[1, 3], [2, 4]].forEach(function(r) {   // por donde la pueden atacar, un lado bajo; por los demás, un valor corriente para que no se note
						ia.proponer(lista, T.buscar(tope, -1, usadas, L.map(function(l, d) { return Math.min(tope[d], l.tipo === "libre" ? x(r[0], r[1]) : l.tipo === "suya" ? x(3, 6) : x(4, 7)); })), p);
					});
				}
			});
			this.hand = mano;
			return lista;
		},

		elegir: function() {
			var st = this.info.state, l, q = this.quiere, ia = this;
			this._yo = st ? st.turn : undefined;
			if (!st || !this.hand.length || E.isOver(st)) { this.resign(); return; }
			if (q < 0 && (this.pagarDeMas(st) || this.pelear(st))) return;
			l = this.propuestas(st);
			if (!l.length) { this.pagarDeMas(st, true); return; }
			if (q > 0) {
				l.sort(function(a, b) { return b.value - a.value; });
				if (l[0].winNow) { this.jugarTrama(l[0]); return; }
				l = l.filter(function(c) { return !c.loseNow; }).concat(l.filter(function(c) { return c.loseNow; }));
			} else {
				l.forEach(function(c) { c.value += 30 * (c.f.points || 0) + (c.winNow ? 1000 : 0) + ia.gasto(c); });   // ni líneas propias ni el maná fuera de donde lo quiere
				l.sort(function(a, b) { return a.value - b.value; });
			}
			l = l.slice(0, T.CANDIDATAS);
			if (l.length < 2) { this.jugarTrama(l[0]); return; }
			this.job = {st: st, base: H.copiarEstado(st), V: this.pesosTrama(), entradas: l.map(function(c) { return {c: c, r: []}; }), i: 0, j: 0, ais: null};
			this.pensando = true;
		},

		pesosTrama: function() {
			var V = {}, k;
			for (k in Game.VALORACION_IA) V[k] = Game.VALORACION_IA[k];
			return V;
		},

		/** PIERDE: quiere quedarse siempre con poco maná (entre 3 y 9), para poder acabar la partida cuando haga falta. */
		gasto: function(c) {
			var m = c.plan.manaAfter;
			return m > 9 ? (m - 9) * 1.5 : m < 3 ? (3 - m) * 2 : 0;
		},

		/** PIERDE: mientras a la persona le sobra vida, una jugada normal con sus cartas, sin acercarse a ninguna victoria. @return {boolean} true si ya eligió */
		pelear: function(st) {
			var yo = this._yo, t = E.side(st, yo).triada || {}, sobra = E.life(st, !yo) - T.PELEA, ia = this, l;
			if (sobra <= 0 || ia.contarMarcadores(t) > 1 || E.nexosDe(st.board, yo, Game) > 1) return false;
			l = this.candidatas().filter(function(c) { return !c.winNow && !c.loseNow && (c.f.points || 0) <= sobra + 3 && c.plan.manaAfter > 0; });
			if (!l.length) return false;
			l.sort(function(a, b) { return b.value - a.value; });
			l = l[Math.min(l.length - 1, Math.floor(this.random() * 3))];   // una de las tres mejores
			this._ficha = l.card;
			this.jugarTrama(l);
			return true;
		},

		/**
		 * PIERDE: si la persona está en peligro, no va a poder seguir o la partida se alarga, coloca una carta que no puede pagar y se queda sin maná.
		 * Con más maná del que cuesta la carta más cara, gasta todo lo que puede y lo hace en el turno siguiente. @return {boolean} true si ya eligió
		 */
		pagarDeMas: function(st, obligado) {
			var yo = this._yo, el = E.side(st, !yo), vida = E.life(st, !yo), mana = this.info.thisMana, n = 0, datos, sitios = this.emptySpaces(), ia = this, libre;
			st.history.forEach(function(a) { if (a.type === "play") n++; });
			var apuro = vida <= T.PELIGRO && vida <= E.life(st, yo) + 2, agotado = el.deck.length < 2 || (el.hand.length < 2 && el.mana < 4) || (el.mana < 3 && el.hand.length < 4);
			if (!obligado && !apuro && !agotado && n < T.LARGO) return false;
			datos = T.cara(Math.min(mana, 9), vistas(st, yo)) || T.cara(9, {});
			if (!sitios.length || !datos) { this.resign(); return true; }
			this._ficha = this.ficha();
			libre = sitios.map(function(p) {   // donde menos gane si todavía le alcanza el maná
				var c = E.makeCard(datos);
				c.owner = c.originalOwner = yo;
				return {p: p, v: ia.moveValue(ia.features(c, p))};
			}).sort(function(a, b) { return a.v - b.v; })[0];
			this.jugarTrama({datos: datos, position: libre.p, plan: {cards: [], exhume: []}});
			return true;
		},

		/** La jugada elegida: la carta de la mano que hace de ficha se convierte ahora en la que hace falta. */
		jugarTrama: function(c) {
			var orden = this.hand.slice();
			if (c.datos) T.transformar(this._ficha, c.datos);
			this.banish = c.plan.cards.slice().sort(function(a, b) { return orden.indexOf(a) - orden.indexOf(b); });
			this.exhume = c.plan.exhume.slice();
			this.nextCard = this._ficha;
			this.nextPosition = c.position;
			this.nextIndex = this.hand.indexOf(this._ficha);
		},

		// -------------------------------------------------------------- probar las jugadas sobre una copia de la partida real
		/** Una jugada completa en la copia `s` con la IA sencilla `a`; `cual` = qué respuesta elige (0 la mejor, 1 la segunda...). */
		responder: function(s, a, cual) {
			var who = s.turn, lado = E.side(s, who), x, k;
			a.hand = lado.hand; a.board = s.board; a.elements = s.elements; a.cual = cual;
			a.update(Game.CARDS_TO_WIN - E.life(s, !who), Game.CARDS_TO_WIN - E.life(s, who), lado.mana, E.side(s, !who).mana, lado.deck.length,
				{graveyard: lado.graveyard, exhumes: s.exhumes, mods: E.turnModifiers(s, who), thisLife: E.life(s, who), thatLife: E.life(s, !who)});
			for (x = 0; x < a.exhume.length; x++) { k = lado.graveyard.indexOf(a.exhume[x]); if (k >= 0 && !E.isOver(s)) E.apply(s, {type: "exhume", index: k}); }
			for (x = 0; x < a.banish.length; x++) { k = lado.hand.indexOf(a.banish[x]); if (k >= 0 && !E.isOver(s)) E.apply(s, {type: "sacrifice", index: k}); }
			if (E.isOver(s) || a.nextCard === undefined) return false;
			E.playTurn(s, lado.hand.indexOf(a.nextCard), a.nextPosition);
			return true;
		},

		unidad: function(ent, j) {
			var J = this.job, yo = this._yo, s = H.copiarEstado(J.base), mio = E.side(s, yo), c = ent.c, uid = this._ficha.uid, n, ia = this;
			var por = function(l, u) { for (var q = 0; q < l.length; q++) if (l[q].uid === u) return q; return -1; };
			if (!J.ais) {
				J.ais = {};
				[E.PLAYER, E.OPPONENT].forEach(function(o) {
					var a = J.ais[o] = new H.PoliticaSimAI([], s.board, s.elements);
					a.random = function() { return 0.5; };
					a.choose = function() {
						var l = this.candidatas(), x;
						if (!l.length) return;
						l.sort(function(p, q) { return q.value - p.value; });
						x = l[Math.min(this.cual, l.length - 1)];
						if (x.loseNow) x = l[0];
						this.banish = x.plan.cards.slice(); this.exhume = x.plan.exhume.slice();
						this.nextCard = x.card; this.nextPosition = x.position;
					};
				});
			}
			T.transformar(mio.hand[por(mio.hand, uid)], c.datos);
			c.plan.exhume.forEach(function(x) { var k = por(mio.graveyard, x.uid); if (k >= 0) E.apply(s, {type: "exhume", index: k}); });
			c.plan.cards.forEach(function(x) { var k = por(mio.hand, x.uid); if (k >= 0) E.apply(s, {type: "sacrifice", index: k}); });
			n = por(mio.hand, uid);
			if (n >= 0 && !E.isOver(s)) {
				E.playTurn(s, n, c.position);
				for (n = 0; n < T.JUGADAS && !E.isOver(s); n++) if (!ia.responder(s, J.ais[s.turn], n === 0 ? j : 0)) break;
			}
			ent.r[j] = H.valorar(s, yo, J.V, J.ais[yo]);
		},

		/** Avanza la búsqueda hasta gastar `ms`; true cuando terminó (y ya está la jugada elegida). Primero, la mejor respuesta a todas; luego, la segunda... */
		paso: function(ms) {
			if (!this.pensando) return true;
			var J = this.job, fin = Date.now() + ms, limite = this.t0 + T.LIMITE;
			while (J.j < T.RESPUESTAS) {
				if (J.j > 0 && Date.now() >= limite) { this.cortada = true; break; }
				this.unidad(J.entradas[J.i], J.j);
				if (++J.i >= J.entradas.length) { J.i = 0; J.j++; }
				if (Date.now() >= fin && J.j < T.RESPUESTAS) return false;
			}
			this.terminarTrama();
			return true;
		},

		terminarTrama: function() {
			var J = this.job, q = this.quiere, mejor = null, nota = -1e9, vmax = -1e9, n = J.cortada ? 1 : 1e9, i, e, m, s, k, x;
			for (i = 0; i < J.entradas.length; i++) { n = Math.min(n, J.entradas[i].r.length); vmax = Math.max(vmax, q * J.entradas[i].c.value); }
			for (i = 0; i < J.entradas.length; i++) {
				e = J.entradas[i]; m = 1; s = 0;
				for (k = 0; k < n; k++) { x = q > 0 ? e.r[k] : 1 - e.r[k]; m = Math.min(m, x); s += x; }
				x = 0.5 * m + 0.5 * s / n + 0.03 * Math.tanh((q * e.c.value - vmax) / 20);
				if (x > nota) { nota = x; mejor = e.c; }
			}
			this.pensando = false;
			this.job = null;
			this.jugarTrama(mejor);
			this.ultimoMs = Date.now() - this.t0;
		}
	};

	/** @param {number} quiere  1 = ganar siempre, -1 = perder siempre. El resto, como createAI. */
	T.crear = function(quiere, hand, board, elements) {
		var ia = H.NivelAI("LEYENDA", hand, board, elements), k;
		for (k in IA) ia[k] = IA[k];
		ia.quiere = quiere;
		return ia;
	};
})();
