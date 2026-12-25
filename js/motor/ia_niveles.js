"use strict";

/**
 * NIVELES DE IA (fase 1): APRENDIZ, GUARDIAN, HECHICERO y LEYENDA. Los parámetros están en js/ajustes/niveles_ia.js (Game.NIVELES_IA).
 * Se registran en AI_STYLES, así que createAI("LEYENDA", mano, tablero, elementos) funciona sin más. Cada nivel hereda de BalancedAI o
 * StrategistAI (su perfil) y conserva su apertura y su subasta.
 *
 *  - Sin búsqueda (Aprendiz, Guardián): la mejor jugada por valor, con una probabilidad de error (jugada razonable al azar) y un
 *    filtro de los bonos que valora.
 *  - Con búsqueda (Hechicero, Leyenda): las K mejores jugadas por valor de un turno se simulan en muestras. SIN TRAMPAS: en cada
 *    muestra se baraja el mazo propio y la mano y el mazo del rival se INVENTAN a partir solo de lo público (cuántas cartas tiene y
 *    las suyas ya vistas). Números aleatorios comunes (la muestra j es la misma para todas las candidatas) y reducción sucesiva.
 *  - Azar de cada decisión: depende solo del estado (semilla, jugadas hechas, turno): misma partida = misma jugada, y cortar por tiempo
 *    no cambia las decisiones siguientes. La búsqueda puede hacerse de una vez o por partes (update con incremental + paso(ms)).
 */
(function() {
	var E = Engine;

	// ------------------------------------------------------------------ azar
	/** Mezcla tres enteros en una semilla de 32 bits. */
	function mezclar(a, b, c) {
		var h = (a ^ 0x9E3779B9) | 0;
		h = Math.imul(h ^ (b | 0), 0x85EBCA6B); h ^= h >>> 13;
		h = Math.imul(h ^ (c | 0), 0xC2B2AE35); h ^= h >>> 16;
		return h | 0;
	}

	// ------------------------------------------------------------------ copia ligera del estado
	/** Copia plana de una carta (campos simples y `ranks`); sin imágenes ni métodos. */
	function copiarCarta(c) {
		var r = {}, k, v;
		for (k in c) {
			v = c[k];
			if (typeof v === "function") continue;
			if (typeof v === "object" && v !== null) {
				if (Array.isArray(v)) r[k] = v.slice();
				continue;
			}
			r[k] = v;
		}
		return r;
	}

	/**
	 * Copia ligera y explícita del estado del motor: sin historial (vacío), sin registro de habilidades, con `rules` compartido. Una carta
	 * referida desde varios sitios sigue siendo el mismo objeto (tabla por uid). `ocultarDe` (dueño o undefined): la mano y el mazo de ese
	 * jugador NO se copian (quedan como huecos del mismo tamaño): garantiza que no se mira lo oculto.
	 */
	function copiarEstado(st, ocultarDe) {
		var tabla = [], k;
		function cc(c) {
			if (c === undefined || c === null) return c;
			var r = tabla[c.uid];
			if (r === undefined) { r = copiarCarta(c); tabla[c.uid] = r; }
			return r;
		}
		function lista(a) {
			var r = new Array(a.length);
			for (var i = 0; i < a.length; i++) r[i] = cc(a[i]);
			return r;
		}
		function huecos(a) {
			var r = new Array(a.length);
			for (var i = 0; i < a.length; i++) r[i] = null;
			return r;
		}
		function lado(s, owner) {
			var o = {}, i;
			for (var q in s) o[q] = s[q];
			var oculto = (ocultarDe !== undefined && ocultarDe === owner);
			o.deck = oculto ? huecos(s.deck) : lista(s.deck);
			o.hand = oculto ? huecos(s.hand) : lista(s.hand);
			o.graveyard = lista(s.graveyard);
			o.exile = lista(s.exile);
			o.volatile = [];
			for (i = 0; i < (s.volatile || []).length; i++) o.volatile.push({amount: s.volatile[i].amount, expires: s.volatile[i].expires});
			return o;
		}
		var r = {};
		for (k in st) r[k] = st[k];
		r.board = lista(st.board);
		if (st.elements) r.elements = st.elements.slice();
		r.player = lado(st.player, E.PLAYER);
		r.opponent = lado(st.opponent, E.OPPONENT);
		r.timed = lista(st.timed || []);
		r.abilityLog = [];
		r.history = [];
		if (st.pendingCost) r.pendingCost = {owner: st.pendingCost.owner, cost: st.pendingCost.cost};
		if (st.lastPlay) r.lastPlay = {card: cc(st.lastPlay.card), position: st.lastPlay.position, captured: lista(st.lastPlay.captured || [])};
		return r;
	}

	// ------------------------------------------------------------------ información pública y cartas inventadas
	var poolsSet = {}, poolGeneral = null, poolGeneralLen = -1;

	/** Mazo fijo (siempre el mismo) de un set del catálogo: la base de las cartas inventadas. No depende de la partida. */
	function poolDeSet(cat, set) {
		var key = cat.length + ":" + set;
		if (!poolsSet[key]) poolsSet[key] = E.setDeck(cat, E.rule(Game, "MAX_DECK_MANA"), {rngState: 7000 + set}, {set: set});
		return poolsSet[key];
	}
	function poolDeTodo(cat) {
		if (!poolGeneral || poolGeneralLen !== cat.length) {
			poolGeneral = E.randomDeck(cat, 2 * E.rule(Game, "MAX_DECK_MANA"), 12345);
			poolGeneralLen = cat.length;
		}
		return poolGeneral;
	}

	/** Lo que se sabe del rival: tamaños de su mano y mazo y las cartas suyas ya vistas (tablero, cementerios, destierros). */
	function infoPublica(state, me) {
		var foe = !me, vistas = [], ids = {};
		function ver(c) {
			if (c && c.originalOwner === foe && !ids[c.id]) { ids[c.id] = true; vistas.push(c.id); }
		}
		var i, s;
		for (i = 0; i < state.board.length; i++) ver(state.board[i]);
		var lados = [state.player, state.opponent];
		for (s = 0; s < 2; s++) {
			for (i = 0; i < lados[s].graveyard.length; i++) ver(lados[s].graveyard[i]);
			for (i = 0; i < lados[s].exile.length; i++) ver(lados[s].exile[i]);
		}
		var sf = E.side(state, foe);
		return {foe: foe, nMano: sf.hand.length, nMazo: sf.deck.length, vistas: vistas, ids: ids,
			abierta: !!(Game.rules && Game.rules.OPEN)};
	}

	/** Datos de carta para inventar `n` cartas del rival según lo público (set de las vistas, set al azar o catálogo entero). */
	function datosInventados(pub, n, s) {
		var cat = Game.CARTAS, out = [], i;
		var excluir = pub.ids;
		if (!cat || !cat.length) return out;
		var idx = E.catalogIndex(cat), sets = E.catalogSets(cat), pool = null;
		if (sets.length) {
			var setsVistas = {}, nSets = 0, unico = 0;
			for (i = 0; i < pub.vistas.length; i++) {
				var c = idx[pub.vistas[i]], st = c ? c.set : undefined;
				if (st === undefined || st === null) st = -1;
				if (!setsVistas[st]) { setsVistas[st] = true; nSets++; unico = st; }
			}
			if (pub.vistas.length >= 2 && nSets === 1 && unico > 0) pool = poolDeSet(cat, unico);
			else if (pub.vistas.length < 2) pool = poolDeSet(cat, sets[E.randomInt(s, sets.length)]);
		}
		var general = poolDeTodo(cat);
		var libres = [];
		if (pool) for (i = 0; i < pool.length; i++) if (!excluir[pool[i].id]) libres.push(pool[i]);
		E.shuffle(s, libres);
		out = libres.slice(0, n);
		if (out.length < n) {   // faltan: se completa con el catálogo general
			var usados = {};
			for (i = 0; i < out.length; i++) usados[out[i].id] = true;
			var resto = general.filter(function(d) { return !excluir[d.id] && !usados[d.id]; });
			E.shuffle(s, resto);
			for (i = 0; out.length < n && i < resto.length; i++) out.push(resto[i]);
			for (i = 0; out.length < n && out.length > 0; i++) out.push(out[i % out.length]);   // último recurso: repetir
		}
		return out;
	}

	/**
	 * MUESTRA SIN TRAMPAS: copia del estado base en la que se baraja el mazo de `me` y la mano y el mazo del rival se sustituyen por cartas
	 * inventadas (solo con lo público); `s.rngState` cambia. La misma `j` da siempre la misma muestra.
	 */
	function construirMuestra(base, pub, me, semilla, j) {
		var s = copiarEstado(base);
		s.rngState = mezclar(semilla, j, 1);
		var mine = E.side(s, me), foe = E.side(s, !me);
		mine.deck.sort(function(a, b) { return (a.id - b.id) || (a.uid - b.uid); });   // se parte de un orden neutro: el orden real del mazo no influye
		mine.deck = E.shuffle(s, mine.deck);
		var n = pub.abierta ? pub.nMazo : pub.nMano + pub.nMazo;
		var datos = datosInventados(pub, n, s), cartas = [], i;
		for (i = 0; i < datos.length; i++) {
			var c = E.makeCard(datos[i]);
			c.uid = s.nextUid++;
			c.owner = c.deckOwner = c.originalOwner = !me;
			c.position = -1;
			cartas.push(c);
		}
		if (pub.abierta) {   // OPEN: la mano real del rival se ve (el mazo no)
			foe.hand = E.side(base, !me).hand.slice();
			foe.deck = cartas;
		} else {
			foe.hand = cartas.slice(0, pub.nMano);
			foe.deck = cartas.slice(pub.nMano);
		}
		return s;
	}

	// ------------------------------------------------------------------ valoración de una posición
	function manaCementerio(side) {
		if (!E.rule(Game, "BONUS_EXHUMAR") || !side.graveyard.length) return 0;
		var m = [];
		for (var i = 0; i < side.graveyard.length; i++) m.push(E.exhumeMana(side.graveyard[i], Game));
		m.sort(function(a, b) { return b - a; });
		return (m[0] || 0) + (m[1] || 0);
	}

	/** Probabilidad (0-1) de que gane `me` en la posición `s`: 1 / 0,5 / 0 si terminó; si no, sigmoide de una combinación lineal. */
	function valorar(s, me, V, ia) {
		if (E.isOver(s)) {
			var w = E.winner(s);
			return w === 0 ? 0.5 : (((w > 0) === (me === E.PLAYER)) ? 1 : 0);
		}
		var foe = !me, sm = E.side(s, me), sf = E.side(s, foe), vm = E.life(s, me), vf = E.life(s, foe);
		var peso = V.vida * (1 + V.vidaBaja * Math.max(0, 1 - Math.min(vm, vf) / V.vidaRef));
		var x = peso * (vm - vf);
		x += V.mana * (Math.min(sm.mana, V.manaTope) - Math.min(sf.mana, V.manaTope));
		if (sm.mana < V.manaMinimo) x -= V.manaBajo * (V.manaMinimo - sm.mana);
		x += V.mano * (sm.hand.length - sf.hand.length);
		x += V.cementerio * (manaCementerio(sm) - manaCementerio(sf));
		x += V.racha * ((sm.racha || 0) - (sf.racha || 0));
		var cm = 0, cf = 0, own = [];
		for (var i = 0; i < Game.BOARD_CELLS; i++) {
			var c = s.board[i];
			if (c !== undefined) { own[i] = c.owner; if (c.owner === me) cm++; else cf++; }
		}
		x += V.casillas * (cm - cf);
		var pm = ia.potential(own, me), pf = ia.potential(own, foe);
		var a = pm.best + 0.5 * pm.second, b = pf.best + 0.5 * pf.second;
		x += (s.turn === me) ? (V.potMueve * a - V.potOtro * b) : (V.potOtro * a - V.potMueve * b);
		// victorias alternativas: niveles crecientes (0, 1, 3, 7) de esquinas y de marcadores de Tríada
		if (E.nexosAbiertosCon(Game, vm, vf))
			x += V.nexo * (ia.vicNivel(E.nexosDe(s.board, me, Game)) - ia.vicNivel(E.nexosDe(s.board, foe, Game)));
		if (E.rule(Game, "VICTORIA_TRIADA"))
			x += V.triada * (ia.vicNivel(ia.contarMarcadores(sm.triada)) - ia.vicNivel(ia.contarMarcadores(sf.triada)));
		return 1 / (1 + Math.exp(-V.escala * x));
	}

	// ------------------------------------------------------------------ política de las simulaciones
	/** Mezcla de pesos: (1 - t) * base + t * ofensivos. */
	function mezclaPesos(base, t) {
		if (!(t > 0)) return base;
		var o = OffensiveAI.prototype.weights, w = {};
		for (var k in base) w[k] = (o[k] === undefined) ? base[k] : (1 - t) * base[k] + t * o[k];
		return w;
	}

	/** Factores propios de un nivel sobre unos pesos (p. ej. {threat: 0.2}: apenas ve las amenazas). */
	function aplicarFactores(base, f) {
		if (!f) return base;
		var w = {}, k;
		for (k in base) w[k] = base[k] * (f[k] === undefined ? 1 : f[k]);
		if (w.exhumeLife === undefined) w.exhumeLife = 0.2 * (f.exhumeLife === undefined ? 1 : f.exhumeLife);   // 0,2 = valor por defecto de sacrificePlan
		return w;
	}

	/** Política voraz de las simulaciones: BalancedAI con todos los bonos, pesos cacheados por jugada y plan de maná simplificado. */
	function PoliticaSimAI(hand, board, elements) {
		BalancedAI.call(this, hand, board, elements);
		this.mezcla = 0;
		this.factores = null;
		this._w = null;
	}
	PoliticaSimAI.prototype = Object.create(BalancedAI.prototype);
	PoliticaSimAI.prototype.constructor = PoliticaSimAI;
	PoliticaSimAI.prototype.update = function() {
		this._w = null;
		return BalancedAI.prototype.update.apply(this, arguments);
	};
	PoliticaSimAI.prototype.currentWeights = function() {
		if (this._w === null) this._w = aplicarFactores(mezclaPesos(balancedWeights(this), this.mezcla), this.factores);
		return this._w;
	};
	/** Versión simplificada de AI.sacrificePlan: sin recorrer todos los subconjuntos, solo prefijos de las cartas menos valiosas. */
	PoliticaSimAI.prototype.sacrificePlan = function(card, bonus) {
		var mana = this.info.thisMana, W = this.currentWeights(), others = [], i;
		for (i = 0; i < this.hand.length; i++) if (this.hand[i] !== card) others.push(this.hand[i]);
		var bonusMana = bonus || 0, pay = this.payCost(card);
		var lifeCost = Engine.rule(Game, "EXHUMAR_LIFE_COST") || 0;
		var exhumeCost = ((W.exhume !== undefined) ? W.exhume : 0.3) + lifeCost * ((W.exhumeLife !== undefined) ? W.exhumeLife : 0.2);
		var tCost = this.templanceCost();
		var gy = this.exhumable(), gyGain = [0], g;
		for (g = 0; g < gy.length; g++) gyGain.push(gyGain[g] + this.exhumeMana(gy[g]) + Engine.umbralMana(this.graveyard.length - g, Game));
		var best = null;
		for (var k = 0; k <= gy.length; k++) {
			var after = mana + gyGain[k] - pay;
			if (after + bonusMana < 1) continue;
			var stress = this.manaStress(after, others);
			var pen = k * exhumeCost + (k > 0 ? tCost : 0) + stress;
			if (best === null || pen < best.penalty) best = {cards: [], exhume: gy.slice(0, k), penalty: pen, manaAfter: after, remaining: others.length};
			if (stress === 0) break;
		}
		if (best !== null && best.penalty <= 0.5) return best;
		var self = this;
		var orden = others.slice().sort(function(a, b) { return self.keepValue(a) - self.keepValue(b); });
		var gain = 0, lost = 0;
		for (var m = 1; m <= orden.length; m++) {
			gain += this.sacMana(orden[m - 1]);
			lost += this.keepValue(orden[m - 1]);
			var kk = lifeCost > 0 ? 0 : gy.length;
			while (kk < gy.length && mana + gyGain[kk] + gain - pay + bonusMana < 1) kk++;
			var manaAfter = mana + gyGain[kk] + gain - pay;
			if (manaAfter + bonusMana < 1) continue;
			var rest = orden.slice(m);
			var penalty = lost + kk * exhumeCost + tCost + this.manaStress(manaAfter, rest);
			if (best === null || penalty < best.penalty)
				best = {cards: orden.slice(0, m), exhume: gy.slice(0, kk), penalty: penalty, manaAfter: manaAfter, remaining: rest.length};
		}
		return best;
	};

	// ------------------------------------------------------------------ el nivel
	function iniciarNivel(ia, id) {
		ia.idNivel = id;
		ia.nivel = Game.NIVELES_IA[id];
		ia.pensando = false;
		ia.job = null;
		ia.ultimoMs = 0;
		ia.cortada = false;
		var sub = ia.nivel.subasta;   // puja propia del nivel; sin ella, la de su perfil
		if (sub) {
			ia.AUCTION_CARDS = sub.cartas;
			ia.auctionExtra = function() { return sub.extra || 0; };
		}
		ia.muestrasHechas = 0;
		ia.plysSimulados = 0;
		ia._w = null;
		ia._sinExhumar = false;
		ia._modoBase = false;
	}

	function pesosValoracion(ia) {
		var V = {}, k, base = Game.VALORACION_IA, own = ia.nivel.valoracion || {};
		for (k in base) V[k] = base[k];
		for (k in own) V[k] = own[k];
		return V;
	}

	var Nivel = {
		update: function(thisScore, thatScore, thisMana, thatMana, pileCount, opts) {
			opts = opts || {};
			this.t0 = Date.now();
			this.cortada = false;
			this.muestrasHechas = 0;
			this.plysSimulados = 0;
			this.pensando = false;
			this.job = null;
			this._w = null;
			var externo = this.random, st = opts.state, self = this;
			if (st) {
				var rng = {rngState: mezclar(st.seed | 0, st.history.length, st.turn ? 1 : 0)};
				this.random = function() { return E.random(rng); };
			}
			try {
				AI.prototype.update.call(this, thisScore, thatScore, thisMana, thatMana, pileCount, opts);
			} finally {
				this.random = externo;
			}
			if (this.pensando && !opts.incremental) this.paso(Infinity);
			else if (!this.pensando) this.ultimoMs = Date.now() - this.t0;
			void self;
		},

		currentWeights: function() {
			if (this._w === null) {
				var base = (this.nivel.perfil === "STRATEGIST" || this.nivel.perfil === "BALANCED") ? balancedWeights(this) : this.weights;
				this._w = mezclaPesos(base, this.nivel.ofensivo);
				this._w = aplicarFactores(this._w, this.nivel.pesos);
			}
			return this._w;
		},

		exhumable: function() {
			if (this._sinExhumar) return [];
			return AI.prototype.exhumable.call(this);
		},

		/** Los bonos que valora el nivel (no cambia los que recibe de verdad). */
		features: function(card, position) {
			var f = AI.prototype.features.call(this, card, position), lista = this.nivel.bonos;
			if (lista && f.combo) {
				var s = 0, b = f.combo.bonuses;
				for (var i = 0; i < b.length; i++) if (lista.indexOf(b[i].tipo) >= 0) s += b[i].cantidad;
				f.manaGain = f.manaGain - f.combo.total + s;
			}
			return f;
		},

		chooseByValue: function() {
			if (this._modoBase) { AI.prototype.chooseByValue.call(this); return; }
			this.elegir();
		},

		elegir: function() {
			var apuro = this.nivel.exhumar === "apuro";
			this._sinExhumar = apuro;
			var lista = this.candidatas();
			if (!lista.length && apuro) { this._sinExhumar = false; lista = this.candidatas(); }
			this._sinExhumar = false;
			if (!lista.length) { this.resign(); return; }
			lista.sort(function(a, b) { return b.value - a.value; });
			var st = this.info.state, b = this.nivel.busqueda;
			if (b && st && st.phase === "turn" && !E.isOver(st) && lista.length > 1 && !lista[0].winNow) {
				this.prepararBusqueda(lista, st);
				return;
			}
			this.jugar(this.elegirSimple(lista));
		},

		/** Mejor jugada, o con probabilidad `error` una razonable entre las `errorEntre` mejores. */
		elegirSimple: function(lista) {
			var N = this.nivel;
			if (!(N.error > 0) || this.random() >= N.error) return lista[0];
			var ref = null, i;
			for (i = 0; i < lista.length; i++) if (!lista[i].winNow) { ref = lista[i].value; break; }
			var pool = [];
			for (i = 0; i < lista.length && pool.length < N.errorEntre; i++) {
				var c = lista[i];
				if (c.loseNow) continue;
				if (!c.winNow && ref !== null && c.value < ref - N.umbralError) continue;
				pool.push(c);
			}
			if (!pool.length) return lista[0];
			return pool[Math.floor(this.random() * pool.length)];
		},

		jugar: function(c) {
			var order = this.hand.slice();
			this.banish = c.plan.cards.slice().sort(function(a, b) { return order.indexOf(a) - order.indexOf(b); });
			this.exhume = c.plan.exhume.slice();
			this.nextCard = c.card;
			this.nextPosition = c.position;
		},

		prepararBusqueda: function(lista, st) {
			var B = this.nivel.busqueda, me = st.turn, cands = [], i;
			for (i = 0; i < lista.length; i++) if (!lista[i].loseNow) cands.push(lista[i]);
			if (!cands.length) cands = lista.slice();
			cands = cands.slice(0, B.candidatas);
			if (cands.length < 2) { this.jugar(cands[0]); return; }
			var M = Math.max(1, B.muestras), objetivos = [M];
			if (B.profundidad > 1 && cands.length > 2) {
				objetivos = [];
				var div = [8, 4, 2, 1];
				for (i = 0; i < div.length; i++) {
					var t = Math.max(1, Math.ceil(M / div[i]));
					if (objetivos.length === 0 || t > objetivos[objetivos.length - 1]) objetivos.push(t);
				}
			}
			var pub = infoPublica(st, me), prior = cands[0].value;
			var entradas = cands.map(function(c) { return {c: c, r: [], vivo: true}; });
			this.job = {st: st, me: me, B: B, V: pesosValoracion(this), pub: pub, prior: prior,
				semilla: mezclar(st.seed | 0, st.history.length, 99), base: copiarEstado(st, !me), muestras: [],
				entradas: entradas, vivos: entradas.slice(), objetivos: objetivos, ronda: 0, jm: 0, ci: 0, completo: false, ais: null};
			this.pensando = true;
		},

		/** Una simulación (candidata `ent`, muestra `j`): juega la candidata, `profundidad` jugadas más y valora. */
		unidad: function(ent, j) {
			var J = this.job, me = J.me, c = ent.c, plan = c.plan, i;
			if (!J.muestras[j]) J.muestras[j] = construirMuestra(J.base, J.pub, me, J.semilla, j);
			var s = copiarEstado(J.muestras[j]);
			if (!J.ais) {
				J.ais = {};
				J.ais[E.PLAYER] = new PoliticaSimAI(s.player.hand, s.board, s.elements);
				J.ais[E.OPPONENT] = new PoliticaSimAI(s.opponent.hand, s.board, s.elements);
				J.ais[me].mezcla = this.nivel.ofensivo;
				J.ais[!me].mezcla = 0;
				J.ais[me].factores = J.ais[!me].factores = J.B.pesosSim || this.nivel.pesos || null;
			}
			var rng = {rngState: mezclar(J.semilla, j, 7)}, rnd = function() { return E.random(rng); };
			J.ais[E.PLAYER].random = J.ais[E.OPPONENT].random = rnd;
			var mine = E.side(s, me);
			function porUid(lista, uid) { for (var q = 0; q < lista.length; q++) if (lista[q].uid === uid) return q; return -1; }
			for (i = 0; i < plan.exhume.length; i++) {
				var gi = porUid(mine.graveyard, plan.exhume[i].uid);
				if (gi >= 0) E.apply(s, {type: "exhume", index: gi});
			}
			for (i = 0; i < plan.cards.length; i++) {
				var hi = porUid(mine.hand, plan.cards[i].uid);
				if (hi >= 0) E.apply(s, {type: "sacrifice", index: hi});
			}
			var pi = porUid(mine.hand, c.card.uid);
			var res;
			if (pi < 0 || E.isOver(s)) res = valorar(s, me, J.V, J.ais[me]);
			else {
				E.playTurn(s, pi, c.position);
				this.plysSimulados++;
				for (var n = 0; n < J.B.profundidad && !E.isOver(s); n++) {
					var who = s.turn, side = E.side(s, who), a = J.ais[who];
					a.hand = side.hand; a.board = s.board; a.elements = s.elements;
					a.update(Game.CARDS_TO_WIN - E.life(s, !who), Game.CARDS_TO_WIN - E.life(s, who), side.mana, E.side(s, !who).mana, side.deck.length,
						{graveyard: side.graveyard, exhumes: s.exhumes, mods: E.turnModifiers(s, who), thisLife: E.life(s, who), thatLife: E.life(s, !who)});
					var x, y;
					for (x = 0; x < a.exhume.length; x++) { var gx = side.graveyard.indexOf(a.exhume[x]); if (gx >= 0 && !E.isOver(s)) E.apply(s, {type: "exhume", index: gx}); }
					for (y = 0; y < a.banish.length; y++) { var hy = side.hand.indexOf(a.banish[y]); if (hy >= 0 && !E.isOver(s)) E.apply(s, {type: "sacrifice", index: hy}); }
					if (E.isOver(s) || a.nextCard === undefined) break;
					E.playTurn(s, side.hand.indexOf(a.nextCard), a.nextPosition);
					this.plysSimulados++;
				}
				res = valorar(s, me, J.V, J.ais[me]);
			}
			ent.r[j] = res;
			this.muestrasHechas++;
		},

		media: function(ent, n) {
			var t = 0;
			for (var i = 0; i < n; i++) t += ent.r[i];
			return n > 0 ? t / n : 0;
		},

		/** Siguiente unidad de trabajo; false si la búsqueda está completa. */
		siguiente: function() {
			var J = this.job;
			if (J.completo) return false;
			if (J.jm >= J.objetivos[J.ronda]) {   // fin de ronda: se queda la mitad mejor
				if (J.ronda === J.objetivos.length - 1) { J.completo = true; return false; }
				var self = this, n = J.jm;
				J.vivos.sort(function(a, b) { return self.media(b, n) - self.media(a, n); });
				var keep = Math.max(1, Math.ceil(J.vivos.length / 2));
				for (var i = keep; i < J.vivos.length; i++) J.vivos[i].vivo = false;
				J.vivos = J.vivos.slice(0, keep);
				J.ronda++; J.ci = 0;
				if (J.vivos.length === 1) { J.completo = true; return false; }
				return this.siguiente();
			}
			this.unidad(J.vivos[J.ci], J.jm);
			J.ci++;
			if (J.ci >= J.vivos.length) { J.ci = 0; J.jm++; }
			return true;
		},

		/** Avanza la búsqueda hasta gastar `ms`; true cuando terminó (y ya está la jugada elegida). */
		paso: function(ms) {
			if (!this.pensando) return true;
			var J = this.job, fin = Date.now() + ms, limite = this.t0 + this.nivel.limiteMs - (this.nivel.margenMs || 0);
			for (;;) {
				if (!J.completo && Date.now() >= limite) { this.cortada = true; break; }
				if (!this.siguiente()) break;
				if (Date.now() >= fin) return false;
			}
			this.terminarBusqueda();
			return true;
		},

		/** Elige entre las candidatas con muestras (solo las que siguen vivas) la de mejor nota. */
		terminarBusqueda: function() {
			var J = this.job, B = J.B, i, mejor = null;
			var el = J.vivos.filter(function(e) { return e.r.length >= B.minMuestras; });
			if (!el.length) el = J.vivos.filter(function(e) { return e.r.length >= 1; });
			if (el.length) {
				var nc = Infinity;
				for (i = 0; i < el.length; i++) nc = Math.min(nc, el[i].r.length);
				var pmax = -Infinity;
				for (i = 0; i < el.length; i++) pmax = Math.max(pmax, el[i].c.value);
				var bn = -Infinity;
				for (i = 0; i < el.length; i++) {
					var nota = this.media(el[i], nc) + B.pesoValor * Math.tanh((el[i].c.value - pmax) / B.escalaValor);
					if (nota > bn) { bn = nota; mejor = el[i].c; }
				}
			} else mejor = J.entradas[0].c;
			this.jugar(mejor);
			this.nextIndex = this.hand.indexOf(this.nextCard);
			this.pensando = false;
			this.job = null;
			this.ultimoMs = Date.now() - this.t0;
		},

		cancelar: function() {
			this.pensando = false;
			this.job = null;
			this.nextCard = undefined;
			this.nextPosition = undefined;
			this.nextIndex = undefined;
		}
	};

	function aplicar(K) {
		for (var k in Nivel) K.prototype[k] = Nivel[k];
	}

	function NivelBalanceada(id, hand, board, elements) {
		BalancedAI.call(this, hand, board, elements);
		iniciarNivel(this, id);
	}
	NivelBalanceada.prototype = Object.create(BalancedAI.prototype);
	NivelBalanceada.prototype.constructor = NivelBalanceada;
	aplicar(NivelBalanceada);

	function NivelEstratega(id, hand, board, elements) {
		StrategistAI.call(this, hand, board, elements);
		iniciarNivel(this, id);
	}
	NivelEstratega.prototype = Object.create(StrategistAI.prototype);
	NivelEstratega.prototype.constructor = NivelEstratega;
	aplicar(NivelEstratega);
	/** La respuesta de la apertura usa el criterio de un turno (como la Estratega de hoy), sin búsqueda. */
	NivelEstratega.prototype.respond = function(foePos) {
		this._modoBase = true;
		try { return StrategistAI.prototype.respond.call(this, foePos); } finally { this._modoBase = false; }
	};

	/** Crea la IA de un nivel. */
	function NivelAI(id, hand, board, elements) {
		var N = Game.NIVELES_IA[id];
		var K = (N && N.perfil === "STRATEGIST") ? NivelEstratega : NivelBalanceada;
		return new K(id, hand, board, elements);
	}

	Object.keys(Game.NIVELES_IA).forEach(function(id) {
		AI_STYLES[id] = function(hand, board, elements) { return NivelAI(id, hand, board, elements); };
	});

	Game.IANiveles = {NivelAI: NivelAI, copiarEstado: copiarEstado, construirMuestra: construirMuestra, infoPublica: infoPublica,
		valorar: valorar, mezclar: mezclar, PoliticaSimAI: PoliticaSimAI};
})();
