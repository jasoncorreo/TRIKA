// Pruebas del juego en red (js/red/red.js): anfitrión e invitado en el mismo proceso, unidos por TransporteMemoria (cola asíncrona) y con un
// reloj falso. Sin pantalla: cada cliente tiene su propio estado del motor (Engine.createGame con la semilla del anfitrión) y los ganchos
// de la sesión aplican las acciones con Engine.apply; la IA solo sirve de generador de jugadas. Comprueba que los dos estados quedan idénticos.
// Uso: node test/prueba_red.js   (también forma parte de npm test)
const fs = require('fs'), vm = require('vm'), path = require('path');
const cargar = require('./motor.js');
const {nuevaIA} = require('./partida_ia.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) {
	try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const P = true, O = false;

/** Mundo de una prueba: motor + Game.Red (red.js en el mismo contexto), reloj falso y una red en memoria. */
function mundo(opts) {
	opts = opts || {};
	const t = cargar();
	t.Game.VERSION = opts.version || 'T1';
	if (opts.subasta) t.Game.START_AUCTION = true;
	vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'red', 'red.js'), 'utf8'), t.sb, {filename: 'js/red/red.js'});
	const R = t.sb.Game.Red;
	const w = {t, R, Engine: t.Engine, reloj: 1000000, red: R.crearRedMemoria({asincrono: true})};
	R.ahora = () => w.reloj;
	R.almacen = null;
	/** Un cliente: su estado del motor y los ganchos de la sesión. */
	w.cliente = (rol, extremo, extra) => {
		extra = extra || {};
		const c = {rol, extremo, state: undefined, rechazos: [], invalidas: [], estados: [], ocupado: false, almacen: extra.almacen};
		const crear = config => { c.state = t.Engine.createGame(opts.partida ? opts.partida(t, config) : {rules: t.Game, seed: config.semilla, catalog: t.Game.CARTAS, mazosIds: config.mazos}); c.config = config; };   // opts.partida: partida de guion (cartas fijas)
		const derivar = a => {   // el resto del turno lo deriva cada cliente de la jugada (como Engine.playTurn)
			if (a.type !== 'play') return;
			if (c.state.phase === 'placed') t.Engine.apply(c.state, {type: 'resolve'});
			if (c.state.phase === 'resolved') t.Engine.apply(c.state, {type: 'endTurn'});
		};
		c.juego = {
			apodoLocal: () => extra.apodo || '',
			mazoLocal: () => extra.mazo || null,   // el «mazo activo» de este cliente (ids)
			crearPartida: config => { crear(config); },
			aplicar: accion => {
				const evs = t.Engine.apply(c.state, accion).events, inv = evs.find(e => e.type === 'invalid');
				if (inv) return {ok: false, reason: inv.reason};
				derivar(accion);
				return {ok: true};
			},
			puedeAplicar: () => !c.ocupado,
			reiniciar: (config, acciones) => {
				crear(config);
				for (const a of acciones) { t.Engine.apply(c.state, a); derivar(a); }
			},
			turno: () => (c.state && c.state.phase === 'turn') ? c.state.turn : undefined,
			terminada: () => !!c.state && t.Engine.isOver(c.state),
			alEstado: s => c.estados.push(s.estado),
			alRechazo: info => c.rechazos.push(info),
			alInvalida: (accion, reason) => c.invalidas.push({accion, reason}),
			alError: m => c.error = m
		};
		return c;
	};
	/** Un paso de tiempo: avanza el reloj, hace tick en las dos sesiones y entrega todo lo pendiente. */
	w.avanzar = (ms, clientes) => {
		w.reloj += ms;
		for (const c of (clientes || w.clientes)) if (c.sesion) c.sesion.tick();
		w.red.vaciar();
		for (const c of (clientes || w.clientes)) if (c.sesion) c.sesion.tick();
		w.red.vaciar();
	};
	w.avanzarTotal = (ms, paso) => { for (let x = 0; x < ms; x += (paso || 500)) w.avanzar(paso || 500); };
	/** Anfitrión + invitado conectados y con la partida empezada. */
	w.par = (extra) => {
		extra = extra || {};
		const a = w.red.extremo(), b = w.red.extremo();
		const h = w.cliente('anfitrion', a, {mazo: extra.mazoH, apodo: extra.apodoH}), g = w.cliente('invitado', b, {mazo: extra.mazoG, apodo: extra.apodoG});
		h.sesion = w.R.crearSala(h.juego, {transporte: a, semilla: extra.semilla || 77, codigo: 'ABCDE', aparte: true, almacen: extra.almacenH});
		g.sesion = w.R.unirse(g.juego, 'abcde', {transporte: b, aparte: true, version: extra.versionInvitado, almacen: extra.almacenG});
		w.clientes = [h, g];
		w.red.vaciar();
		return {h, g, a, b};
	};
	w.flush = () => { w.red.vaciar(); for (const c of w.clientes) if (c.sesion) c.sesion.tick(); w.red.vaciar(); };
	/** Resumen comparable de un estado. */
	w.resumen = s => JSON.stringify({turn: s.turn, phase: s.phase, first: s.first, rng: s.rngState, hist: s.history.length,
		loser: s.loser, razon: s.loseReason, anulada: s.anulada, life: [t.Engine.life(s, P), t.Engine.life(s, O)], mana: [s.player.mana, s.opponent.mana],
		manos: [s.player.hand.length, s.opponent.hand.length], mazos: [s.player.deck.length, s.opponent.deck.length],
		tablero: s.board.map(c => c ? c.uid + ':' + (c.owner ? 'a' : 'r') : '-'), exilio: [s.player.exile.length, s.opponent.exile.length]});
	/** Una jugada del cliente cuyo turno es: la IA elige (exhumar, sacrificar, colocar) y se envía por la sesión. */
	w.jugarTurno = c => {
		const {Engine} = t, s = c.state, me = s.turn, side = Engine.side(s, me), otro = Engine.side(s, !me);
		let semilla = (s.history.length * 7919 + 13) >>> 0;
		const rnd = () => { semilla = (semilla * 1664525 + 1013904223) >>> 0; return semilla / 4294967296; };   // azar propio de la IA (no el del motor)
		const a = nuevaIA(t, 'BALANCED', side.hand, s.board, s.elements);
		a.random = rnd;
		a.update(t.Game.CARDS_TO_WIN - Engine.life(s, !me), t.Game.CARDS_TO_WIN - Engine.life(s, me), side.mana, otro.mana, side.deck.length,
			{graveyard: side.graveyard, exhumes: s.exhumes, cardBonus: Engine.firstCardBonus(s, me), mods: Engine.turnModifiers(s, me), thisLife: Engine.life(s, me), thatLife: Engine.life(s, !me), state: s});
		const local = accion => { const r = c.sesion.accionLocal(accion); w.flush(); return r; };
		for (const carta of a.exhume.slice()) {
			const i = side.graveyard.indexOf(carta);
			if (i >= 0 && !Engine.isOver(c.state)) local({type: 'exhume', index: i});
		}
		for (const carta of a.banish.slice()) {
			const i = side.hand.indexOf(carta);
			if (i >= 0 && !Engine.isOver(c.state)) local({type: 'sacrifice', index: i});
		}
		if (Engine.isOver(c.state) || a.nextCard === undefined) return false;
		const r = local({type: 'play', index: side.hand.indexOf(a.nextCard), position: a.nextPosition});
		if (!r.ok) throw new Error('jugada rechazada: ' + JSON.stringify(r));
		return true;
	};
	/** Juega hasta el final (o hasta `max` turnos) con la IA moviendo en el cliente del jugador en turno. */
	w.jugarHasta = (h, g, max) => {
		for (let n = 0; n < (max || 1000) && !t.Engine.isOver(h.state); n++) {
			if (h.state.phase !== 'turn') break;
			const c = (h.state.turn === P) ? h : g;
			if (!w.jugarTurno(c)) break;
		}
	};
	return w;
}

// ---------- código de sala ----------
prueba('RED: el código de sala son 5 letras mayúsculas sin ambiguas (sin O, I, L, 0, 1) y no usa el azar del motor', () => {
	const w = mundo(), R = w.R;
	const vistos = {};
	for (let i = 0; i < 300; i++) {
		const c = R.generarCodigo();
		if (!/^[A-Z]{5}$/.test(c) || /[OIL01]/.test(c)) throw new Error('código no válido: ' + c);
		if (!R.codigoValido(c)) throw new Error('codigoValido rechaza ' + c);
		vistos[c] = true;
	}
	if (Object.keys(vistos).length < 250) throw new Error('los códigos se repiten demasiado');
	eq(R.codigoValido('ABCDO'), false); eq(R.codigoValido('ABCD'), false); eq(R.codigoValido('abcde'), false); eq(R.normalizarCodigo(' ab cde '), 'ABCDE');
	// con un azar inyectado el código es el esperado (no depende del azar del motor)
	eq(R.generarCodigo(() => 0), 'AAAAA');
	const semilla = R.nuevaSemilla(); eq(typeof semilla, 'number'); eq(semilla >= 0 && semilla < 4294967296, true);
});

// ---------- (a) partida completa ----------
prueba('RED (a): partida completa con jugadas de la IA en cada lado; los dos estados quedan idénticos', () => {
	const w = mundo(), {h, g} = w.par();
	eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando');
	eq(w.resumen(h.state), w.resumen(g.state), 'estado inicial');
	eq(h.state.seed, 77); eq(g.state.seed, 77, 'la semilla es la del anfitrión');
	w.jugarHasta(h, g);
	eq(w.Engine.isOver(h.state), true, 'la partida terminó'); eq(w.Engine.isOver(g.state), true);
	eq(w.resumen(h.state), w.resumen(g.state), 'estado final');
	eq(h.sesion.acciones.length, g.sesion.acciones.length, 'las dos listas de acciones coinciden');
	eq(JSON.stringify(h.sesion.acciones), JSON.stringify(g.sesion.acciones));
	eq(h.state.history.length, g.state.history.length);
	eq(h.sesion.estado, 'terminada'); eq(g.sesion.estado, 'terminada');
	if (h.state.history.length < 20) throw new Error('la partida fue demasiado corta: ' + h.state.history.length);
});

prueba('RED (a2): varias semillas, siempre estados idénticos y el invitado nunca aplica nada que no venga numerado', () => {
	for (const semilla of [1, 2, 3, 12345]) {
		const w = mundo(), {h, g} = w.par({semilla});
		w.jugarHasta(h, g);
		eq(w.resumen(h.state), w.resumen(g.state), 'semilla ' + semilla);
		eq(w.Engine.isOver(g.state), true);
	}
});

// ---------- mazos propios (11-dic-2026) ----------
prueba('RED (mazos): cada jugador juega con SU mazo activo; los dos viajan (hola → config) y el anfitrión los valida; estados idénticos', () => {
	const w0 = mundo(), cat = w0.t.Game.CARTAS, E = w0.Engine;
	const A = E.randomDeck(cat, 300, 11).map(c => c.id), B = E.randomDeck(cat, 300, 12).map(c => c.id);
	const w = mundo(), {h, g} = w.par({mazoH: A, mazoG: B});
	const ordenado = s => s.slice().sort((x, y) => x - y).join();
	eq(JSON.stringify(h.config.mazos), JSON.stringify({player: A, opponent: B}), 'el anfitrión rellenó el mazo del invitado en la config');
	eq(JSON.stringify(g.config.mazos), JSON.stringify({player: A, opponent: B}), 'el invitado recibió los dos mazos');
	eq(h.config.avisos.length, 0);
	for (const c of [h, g]) {
		eq(ordenado(c.state.player.hand.concat(c.state.player.deck).map(x => x.id)), ordenado(A), 'el azul (anfitrión) juega con su mazo');
		eq(ordenado(c.state.opponent.hand.concat(c.state.opponent.deck).map(x => x.id)), ordenado(B), 'el rojo (invitado) con el suyo');
		eq(c.state.deckInfo.player.fuente + '/' + c.state.deckInfo.opponent.fuente, 'propio/propio');
	}
	eq(w.resumen(h.state), w.resumen(g.state), 'estado inicial idéntico');
	w.jugarHasta(h, g);
	eq(w.resumen(h.state), w.resumen(g.state), 'estado final idéntico'); eq(w.Engine.isOver(g.state), true);
});

prueba('RED (mazos): un mazo no legal (del invitado o del anfitrión) se descarta y se avisa; ese jugador usa uno aleatorio y los estados coinciden', () => {
	const w0 = mundo(), cat = w0.t.Game.CARTAS, E = w0.Engine;
	const A = E.randomDeck(cat, 300, 21).map(c => c.id), mal = A.concat([A[0]]), pocas = [1, 2, 3];
	// el invitado manda uno ilegal: solo el del anfitrión es propio
	let w = mundo(), {h, g} = w.par({mazoH: A, mazoG: mal});
	eq(JSON.stringify(h.config.mazos), JSON.stringify({player: A, opponent: null})); eq(JSON.stringify(g.config.mazos), JSON.stringify(h.config.mazos));
	eq(h.config.avisos.length, 1); eq(h.config.avisos[0].lado, 'opponent'); eq(/repetidas/.test(h.config.avisos[0].motivo), true, h.config.avisos[0].motivo);
	eq(g.config.avisos[0].lado, 'opponent', 'el invitado también recibe el aviso');
	eq(g.state.deckInfo.opponent.fuente, 'aleatorio'); eq(g.state.deckInfo.player.fuente, 'propio');
	eq(w.resumen(h.state), w.resumen(g.state)); w.jugarHasta(h, g); eq(w.resumen(h.state), w.resumen(g.state));
	// el anfitrión manda uno con pocas cartas; el invitado, nada
	w = mundo(); ({h, g} = w.par({mazoH: pocas}));
	eq(JSON.stringify(h.config.mazos), JSON.stringify({player: null, opponent: null})); eq(h.config.avisos.length, 1); eq(h.config.avisos[0].lado, 'player');
	eq(/solo 3 cartas/.test(h.config.avisos[0].motivo), true); eq(w.resumen(h.state), w.resumen(g.state));
	// basura en el «hola» (no es una lista): se descarta sin romper
	w = mundo();
	const cfg = w.R.crearConfig(5, null); w.R.validarMazos(cfg, {x: 1}); eq(cfg.mazos.opponent, null); eq(cfg.avisos.length, 1);
	w.R.validarMazos(cfg, new Array(600).fill(1)); eq(cfg.avisos.length, 1, 'listas enormes descartadas');
	w.R.validarMazos(cfg, null); eq(cfg.avisos.length, 0, 'sin mazo = sin aviso');
});

prueba('RED (mazos): el anfitrión descarta el mazo del invitado con cartas reservadas a la IA (sin criatura)', () => {
	const w = mundo(), G = w.t.Game, A = w.Engine.randomDeck(G.CARTAS, 300, 51).map(c => c.id), cfg = w.R.crearConfig(5, null);
	G.cartaDisponible = id => id !== A[3];
	try { w.R.validarMazos(cfg, A); eq(cfg.mazos.opponent, null); eq(/1 cartas aún no disponibles/.test(cfg.avisos[0].motivo), true); } finally { delete G.cartaDisponible; }
	w.R.validarMazos(cfg, A); eq(cfg.avisos.length, 0);
});

prueba('RED (mazos): reconexión del invitado (sync) y partida sin mazos propios siguen como antes', () => {
	const w0 = mundo(), E = w0.Engine, A = E.randomDeck(w0.t.Game.CARTAS, 300, 31).map(c => c.id), B = E.randomDeck(w0.t.Game.CARTAS, 300, 32).map(c => c.id);
	const w = mundo(), {h, g} = w.par({mazoH: A, mazoG: B});
	for (let i = 0; i < 6; i++) w.jugarTurno(h.state.turn === P ? h : g);
	g.juego.reiniciar(g.sesion.config, g.sesion.acciones);
	eq(w.resumen(h.state), w.resumen(g.state), 'la partida reconstruida en el invitado usa los mismos mazos');
	eq(g.state.deckInfo.opponent.fuente, 'propio');
	const w2 = mundo(), p = w2.par(); eq(JSON.stringify(p.h.config.mazos), JSON.stringify({player: null, opponent: null}), 'sin mazos activos: nada cambia'); eq(p.h.state.deckInfo.player.fuente, 'aleatorio');
});

// ---------- (b) acción inválida ----------
prueba('RED (b): una acción inválida del invitado se rechaza y no cambia ningún estado', () => {
	const w = mundo(), {h, g} = w.par();
	// sin ser su turno
	while (h.state.turn !== P) w.jugarTurno(g);
	const antes = w.resumen(h.state), n = h.sesion.acciones.length;
	let r = g.sesion.accionLocal({type: 'play', index: 0, position: 5});
	eq(r.pendiente, true, 'el invitado solo propone'); eq(g.sesion.puedeActuar(), false, 'espera la respuesta');
	w.flush();
	eq(g.invalidas.length, 1); eq(g.invalidas[0].reason, 'turno'); eq(g.sesion.puedeActuar(), true);
	eq(w.resumen(h.state), antes); eq(w.resumen(g.state), antes); eq(h.sesion.acciones.length, n);
	// en su turno pero con un índice que no existe
	w.jugarTurno(h);
	eq(h.state.turn, O);
	const antes2 = w.resumen(h.state);
	g.sesion.accionLocal({type: 'play', index: 99, position: 5}); w.flush();
	eq(g.invalidas.length, 2); eq(g.invalidas[1].reason, 'index');
	eq(w.resumen(h.state), antes2); eq(w.resumen(g.state), antes2);
	// acciones que el invitado no puede proponer (la de otro jugador, el fin de partida, cosas de pruebas)
	g.sesion.accionLocal({type: 'rendirse', player: P}); w.flush();   // se le fuerza a rendirse él mismo: el motor la acepta, pero con SU color
	eq(h.state.loser, O, 'rendirse solo vale para quien la envía');
	const w2 = mundo(), p2 = w2.par();
	for (const tipo of ['banish', 'drawExtra', 'abandono', 'anular', 'endTurn']) {
		while (p2.h.state.turn !== O) w2.jugarTurno(p2.h);
		p2.g.sesion.accionLocal({type: tipo, index: 0}); w2.flush();
		eq(p2.g.invalidas[p2.g.invalidas.length - 1].reason, 'no permitida', tipo);
	}
	eq(w2.resumen(p2.h.state), w2.resumen(p2.g.state)); eq(w2.Engine.isOver(p2.h.state), false);
});

// ---------- (c) reconexión ----------
prueba('RED (c): desconexión del invitado y vuelta dentro de 60 s: se pausa, se resincroniza y termina igual', () => {
	const w = mundo(), {h, g, b} = w.par();
	for (let i = 0; i < 6; i++) w.jugarTurno(h.state.turn === P ? h : g);
	w.avanzarTotal(20000);   // 20 s de latidos sin nada: nadie se desconecta
	eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando');
	const antes = h.sesion.acciones.length;
	b.cortar(); w.red.vaciar();
	eq(h.sesion.estado, 'pausada'); eq(g.sesion.estado, 'pausada');
	eq(h.sesion.puedeActuar(), false); eq(h.sesion.accionLocal({type: 'sacrifice', index: 0}).reason, 'pausa');
	eq(g.sesion.accionLocal({type: 'sacrifice', index: 0}).reason, 'pausa');
	w.avanzarTotal(10000, 1000);
	const resto = h.sesion.restante();
	if (resto > 50500 || resto < 49000) throw new Error('cuenta regresiva: ' + resto);
	eq(h.sesion.estado, 'pausada');
	b.reconectar();
	w.avanzarTotal(6000, 1000);
	eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando', 'el invitado reintenta unirse solo y se resincroniza');
	eq(h.sesion.acciones.length, antes); eq(w.resumen(h.state), w.resumen(g.state));
	w.jugarHasta(h, g);
	eq(w.resumen(h.state), w.resumen(g.state), 'estado final');
	if (h.state.loseReason === 'abandono') throw new Error('nadie abandonó');
	eq(w.Engine.isOver(h.state), true);
});

prueba('RED (c2): el anfitrión se cae, recrea la sala con el mismo código y el invitado vuelve a entrar', () => {
	const w = mundo(), {h, g, a, b} = w.par();
	for (let i = 0; i < 5; i++) w.jugarTurno(h.state.turn === P ? h : g);
	a.cortar(); w.red.vaciar();
	eq(h.sesion.estado, 'pausada'); eq(g.sesion.estado, 'pausada');
	w.avanzarTotal(12000, 1000);   // el invitado no encuentra la sala (el anfitrión no tiene red)
	eq(g.sesion.estado, 'pausada'); eq(w.R.codigoValido(g.sesion.codigo), true);
	a.reconectar();
	w.avanzarTotal(8000, 1000);
	eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando');
	eq(w.resumen(h.state), w.resumen(g.state));
	w.jugarHasta(h, g);
	eq(w.resumen(h.state), w.resumen(g.state)); eq(w.Engine.isOver(g.state), true);
});

prueba('RED (c3): el invitado recarga la pestaña (sessionStorage): se restaura con el mismo código y rol y sigue', () => {
	const almacenG = {d: {}, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; }};
	const w = mundo(), {h, g, b} = w.par({almacenG});
	for (let i = 0; i < 6; i++) w.jugarTurno(h.state.turn === P ? h : g);
	const guardado = JSON.parse(almacenG.getItem('trika.red'));
	eq(guardado.codigo, 'ABCDE'); eq(guardado.rol, 'invitado'); eq(guardado.config.semilla, 77); eq(guardado.acciones.length, g.sesion.acciones.length);
	// «recarga»: el cliente viejo desaparece y uno nuevo restaura la sesión con un transporte nuevo
	b.cortar(); w.red.vaciar();
	const nuevo = w.red.extremo(), g2 = w.cliente('invitado', nuevo, {almacen: almacenG});
	g2.sesion = w.R.restaurar(g2.juego, {transporte: nuevo, aparte: true, almacen: almacenG});
	w.clientes = [h, g2];
	eq(g2.sesion.estado, 'pausada'); eq(w.resumen(g2.state), w.resumen(h.state), 'la partida se reconstruye con la semilla y las acciones');
	w.avanzarTotal(6000, 1000);
	eq(h.sesion.estado, 'jugando'); eq(g2.sesion.estado, 'jugando');
	w.jugarHasta(h, g2);
	eq(w.resumen(h.state), w.resumen(g2.state)); eq(w.Engine.isOver(g2.state), true);
	eq(almacenG.getItem('trika.red'), null, 'al terminar se borra la sesión guardada');
});

// ---------- (d) abandono ----------
prueba('RED (d): si el otro no vuelve en 60 s pierde por "abandono" (invitado ausente y anfitrión ausente)', () => {
	{   // el invitado se va
		const w = mundo(), {h, g, b} = w.par();
		for (let i = 0; i < 4; i++) w.jugarTurno(h.state.turn === P ? h : g);
		b.cortar(); w.red.vaciar();
		w.avanzarTotal(59000, 1000); eq(h.sesion.estado, 'pausada'); eq(h.state.loser, undefined);
		w.avanzarTotal(3000, 1000);
		eq(h.sesion.estado, 'terminada'); eq(h.state.loser, O); eq(h.state.loseReason, 'abandono'); eq(w.Engine.winner(h.state), 1);
		eq(h.sesion.resultado, 'abandono');
	}
	{   // el anfitrión se va
		const w = mundo(), {h, g, a} = w.par();
		for (let i = 0; i < 4; i++) w.jugarTurno(h.state.turn === P ? h : g);
		a.cortar(); w.red.vaciar();
		w.avanzarTotal(62000, 1000);
		eq(g.sesion.estado, 'terminada'); eq(g.state.loser, P); eq(g.state.loseReason, 'abandono'); eq(w.Engine.winner(g.state), -1);
	}
});

// ---------- (e) rendición ----------
prueba('RED (e): rendirse (del invitado y del anfitrión) hace perder por "rendicion" en ambos', () => {
	for (const quien of ['invitado', 'anfitrion']) {
		const w = mundo(), {h, g} = w.par();
		for (let i = 0; i < 3; i++) w.jugarTurno(h.state.turn === P ? h : g);
		const c = (quien === 'invitado') ? g : h;
		const r = c.sesion.accionLocal({type: 'rendirse', player: quien === 'invitado' ? O : P});
		eq(r.ok, true); w.flush();
		for (const x of [h, g]) { eq(x.state.loseReason, 'rendicion'); eq(x.state.loser, quien === 'invitado' ? O : P); eq(x.sesion.estado, 'terminada'); }
		eq(w.resumen(h.state), w.resumen(g.state));
	}
});

// ---------- (f) versiones ----------
prueba('RED (f): versiones distintas: el anfitrión rechaza y los dos ven las dos versiones; con la misma versión sí entra', () => {
	const w = mundo({version: 'V-ANF'}), a = w.red.extremo(), b = w.red.extremo(), c = w.red.extremo();
	const h = w.cliente('anfitrion', a), g = w.cliente('invitado', b), g2 = w.cliente('invitado', c);
	h.sesion = w.R.crearSala(h.juego, {transporte: a, semilla: 5, codigo: 'QWERT', aparte: true});
	g.sesion = w.R.unirse(g.juego, 'QWERT', {transporte: b, aparte: true, version: 'V-INV'});
	w.clientes = [h, g, g2]; w.red.vaciar();
	eq(g.sesion.estado, 'rechazada'); eq(h.state, undefined, 'el anfitrión no empezó la partida'); eq(g.state, undefined);
	for (const x of [h, g]) {
		eq(x.rechazos.length, 1); eq(x.rechazos[0].versionAnfitrion, 'V-ANF'); eq(x.rechazos[0].versionInvitado, 'V-INV'); eq(x.rechazos[0].motivo, 'version');
	}
	eq(h.sesion.estado, 'esperando', 'la sala sigue abierta');
	g2.sesion = w.R.unirse(g2.juego, 'QWERT', {transporte: c, aparte: true, version: 'V-ANF'}); w.red.vaciar();
	eq(g2.sesion.estado, 'jugando'); eq(h.sesion.estado, 'jugando'); eq(w.resumen(h.state), w.resumen(g2.state));
	// sin sala: error claro
	const d = w.red.extremo(), g3 = w.cliente('invitado', d);
	g3.sesion = w.R.unirse(g3.juego, 'ZZZZZ', {transporte: d, aparte: true, version: 'V-ANF'}); w.red.vaciar();
	eq(g3.sesion.estado, 'cerrada'); eq(/No existe/.test(g3.error), true);
});

// ---------- (g) se desconectan los dos ----------
/** Un tercero intenta entrar en la sala de `w`. */
function tercero(w, version) {
	const x = w.red.extremo(), c = w.cliente('invitado', x);
	c.sesion = w.R.unirse(c.juego, 'ABCDE', {transporte: x, aparte: true, version});
	w.red.vaciar();
	return c;
}
prueba('RED (sala llena): el tercero se rechaza con «llena» y la partida en curso ni se pausa ni cambia; sigue hasta el final', () => {
	const w = mundo(), {h, g} = w.par();
	w.jugarHasta(h, g, 5);
	const antes = w.resumen(h.state), eh = h.estados.length, eg = g.estados.length;
	for (const v of [undefined, 'OTRA']) {
		const c = tercero(w, v);
		eq(c.sesion.estado, 'rechazada'); eq(c.rechazos.length, 1); eq(c.rechazos[0].motivo, 'llena'); eq(c.state, undefined, 'el tercero no recibe la partida');
		c.sesion.enviar({tipo: 'propuesta', accion: {type: 'rendirse'}}); w.flush();
	}
	eq(w.resumen(h.state), antes); eq(w.resumen(g.state), antes); eq(h.estados.length, eh, 'el anfitrión no cambia de estado'); eq(g.estados.length, eg); eq(h.rechazos.length, 0, 'el anfitrión no ve ningún aviso');
	w.avanzarTotal(12000); eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando');
	w.jugarHasta(h, g); w.flush();
	eq(w.t.Engine.isOver(h.state), true); eq(w.resumen(h.state), w.resumen(g.state));
	eq(tercero(w).rechazos[0].motivo, 'llena', 'también con la partida terminada');
});
prueba('RED (sala llena): con el invitado caído el asiento sigue siendo suyo: el tercero no entra y él vuelve', () => {
	const w = mundo(), {h, g, b} = w.par();
	w.jugarHasta(h, g, 5);
	b.cortar(); w.red.vaciar(); eq(h.sesion.estado, 'pausada');
	const antes = w.resumen(h.state), c = tercero(w);
	eq(c.rechazos[0].motivo, 'llena'); eq(h.sesion.estado, 'pausada', 'la pausa sigue'); eq(w.resumen(h.state), antes);
	b.reconectar(); w.avanzarTotal(5000); eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando');
	w.jugarHasta(h, g); w.flush(); eq(w.resumen(h.state), w.resumen(g.state));
});
prueba('RED (sala llena): el invitado que recarga antes de que el anfitrión note su caída sí vuelve a entrar (misma clave)', () => {
	const w = mundo(), caja = {}, almacen = {getItem: k => k in caja ? caja[k] : null, setItem: (k, v) => { caja[k] = v; }, removeItem: k => { delete caja[k]; }};
	const {h, g} = w.par({almacenG: almacen});
	w.jugarHasta(h, g, 5);
	const x = w.red.extremo(), g2 = w.cliente('invitado', x, {almacen});
	g2.sesion = w.R.restaurar(g2.juego, {transporte: x, aparte: true, almacen, version: 'T1'});
	w.clientes = [h, g2]; w.red.vaciar();
	eq(g2.sesion.estado, 'jugando'); eq(h.sesion.estado, 'jugando'); eq(w.resumen(h.state), w.resumen(g2.state));
	w.jugarHasta(h, g2); w.flush(); eq(w.resumen(h.state), w.resumen(g2.state));
});
prueba('RED (apodo): viajan en el «hola» y la config, limpios y de 16 caracteres como mucho; sin apodo, vacío', () => {
	const w = mundo(), R = w.R, {h, g} = w.par({apodoH: '  Yei  ', apodoG: 'Un apodo demasiado largo\u202e'});
	for (const c of [h, g]) eq(JSON.stringify(c.sesion.config.apodos), '{"player":"Yei","opponent":"Un apodo demasia"}');
	eq(JSON.stringify(mundo().par().h.sesion.config.apodos), '{"player":"","opponent":""}');
	eq(R.limpiarApodo('a\n\u0000b\u200b  c'), 'ab c'); eq(R.limpiarApodo(5), ''); eq(R.limpiarApodo(null), ''); eq(R.limpiarApodo('123456789012345😀'), '123456789012345', 'sin medio emoji'); eq(R.limpiarApodo('   '), '');
});
prueba('RED (g): si se desconectan los dos, la partida se anula (sin ganador)', () => {
	const w = mundo(), {h, g, a, b} = w.par();
	for (let i = 0; i < 4; i++) w.jugarTurno(h.state.turn === P ? h : g);
	a.cortar(); b.cortar(); w.red.vaciar();
	eq(h.sesion.estado, 'pausada'); eq(g.sesion.estado, 'pausada');
	w.avanzarTotal(62000, 1000);
	for (const x of [h, g]) {
		eq(x.state.anulada, true); eq(x.state.loser, undefined); eq(w.Engine.winner(x.state), 0); eq(x.sesion.estado, 'terminada'); eq(x.sesion.resultado, 'anulada');
		eq(x.state.phase, 'over');
	}
});

// ---------- (h) subasta ----------
prueba('RED (h): la subasta de cartas con las ofertas secretas de los dos; el anfitrión la aplica al tener ambas', () => {
	const w = mundo({subasta: true}), {h, g} = w.par({semilla: 9});
	eq(h.state.phase, 'auction'); eq(g.state.phase, 'auction');
	eq(h.sesion.ofrecer([0, 1]), true); w.flush();
	eq(h.state.phase, 'auction', 'con una sola oferta no se aplica nada'); eq(g.state.phase, 'auction');
	eq(h.sesion.ofrecer([2]), false, 'no se puede ofrecer dos veces');
	// una oferta no válida del invitado (todas las cartas) se rechaza y se pide de nuevo a los dos
	eq(g.sesion.ofrecer([0, 1, 2, 3, 4, 5, 6]), true); w.flush();
	eq(g.invalidas.length, 1); eq(g.invalidas[0].accion.type, 'auction'); eq(h.invalidas.length, 1);
	eq(h.state.phase, 'auction'); eq(g.sesion.ofertaEnviada, false); eq(h.sesion.ofertaEnviada, false, 'los dos vuelven a ofrecer (la interfaz reabre el recuadro)');
	eq(g.sesion.ofrecer([2]), true); eq(h.sesion.ofrecer([0, 1]), true); w.flush();
	eq(h.state.phase, 'turn'); eq(g.state.phase, 'turn');
	eq(h.state.history[0].type, 'auction'); eq(h.state.history[0].player.length, 2); eq(h.state.history[0].opponent.length, 1);
	eq(w.resumen(h.state), w.resumen(g.state));
	eq(h.state.first, g.state.first, 'los dos saben quién empieza');
	w.jugarHasta(h, g);
	eq(w.resumen(h.state), w.resumen(g.state)); eq(w.Engine.isOver(g.state), true);
});

// ---------- (i) las acciones esperan a que el juego esté listo ----------
prueba('RED (i): una acción que llega mientras el juego está ocupado (animación) espera y se aplica después, en orden', () => {
	const w = mundo(), {h, g} = w.par();
	while (h.state.turn !== P) w.jugarTurno(g);
	g.ocupado = true;
	const antes = w.resumen(g.state);
	w.jugarTurno(h);   // el anfitrión juega; el invitado está «animando»
	eq(w.resumen(g.state), antes, 'el invitado aún no la aplicó'); eq(g.sesion.acciones.length < h.sesion.acciones.length, true);
	g.ocupado = false; w.flush();
	eq(w.resumen(h.state), w.resumen(g.state));
	// y al revés: el anfitrión ocupado retiene la propuesta del invitado
	h.ocupado = true;
	let pos = -1;
	for (let p = 0; p < 16 && pos < 0; p++) if (w.Engine.preview(g.state, 0, p).valid) pos = p;
	eq(g.sesion.accionLocal({type: 'play', index: 0, position: pos}).pendiente, true);   // el invitado propone: el anfitrión espera a estar listo
	w.flush();
	eq(g.sesion.puedeActuar(), false, 'el invitado espera el eco'); eq(h.sesion.propuestas.length, 1);
	h.ocupado = false; w.flush();
	eq(g.sesion.puedeActuar(), true); eq(w.resumen(h.state), w.resumen(g.state));
});

// ---------- la capa gráfica (main.js) en red: el juego completo de test/entorno.js contra un cliente de motor puro ----------
/**
 * El juego de pantalla (main.js, con stubs) hace de `rolEntorno` y el otro lado es una sesión pura con el motor. Se juega con un bucle de
 * fotogramas y un reloj falso: la pantalla anima cada acción (jugada, resolver, fin de turno) y las que llegan esperan a que termine.
 */
function pantallaEnRed(rolEntorno) {
	const e = require('./entorno.js')();
	const {game, global, sb} = e, E = sb.Engine;
	const els = {}, base = sb.document.getElementById;   // elementos del DOM de mentira, recordados para ver los textos que la interfaz les pone
	sb.document.getElementById = id => els[id] || (els[id] = base(id));
	global('Game.aplicarModo("red"); Game.START_AUCTION = false; Game.VERSION = "T1"');
	const R = global('Game.Red');
	let reloj = 5000000; R.ahora = () => reloj;
	R.almacen = null;
	const red = R.crearRedMemoria({asincrono: true}), a = red.extremo(), b = red.extremo();
	// cliente de motor puro
	const puro = {state: undefined, registros: []};
	const caja = {}; sb.window.localStorage = {getItem: k => k in caja ? caja[k] : null, setItem: (k, v) => { caja[k] = String(v); }, removeItem: k => { delete caja[k]; }};
	const derivar = x => { if (x.type === 'play') { if (puro.state.phase === 'placed') E.apply(puro.state, {type: 'resolve'}); if (puro.state.phase === 'resolved') E.apply(puro.state, {type: 'endTurn'}); } };
	const crear = config => {   // sin mazos propios: los dos lados reciben uno al azar de cartas con criatura, calculado de la semilla
		const mazos = {player: null, opponent: null}; sb.Game.Mazos.completarAzar(config.semilla, mazos, ['player', 'opponent']);
		puro.state = E.createGame({rules: sb.Game, seed: config.semilla, catalog: sb.Game.CARTAS, mazosIds: mazos});
	};
	puro.juego = {
		crearPartida: crear,
		aplicar: x => { const inv = E.apply(puro.state, x).events.find(v => v.type === 'invalid'); if (inv) return {ok: false, reason: inv.reason}; derivar(x); return {ok: true}; },
		puedeAplicar: () => true,
		reiniciar: (config, acciones) => { crear(config); for (const x of acciones) { E.apply(puro.state, x); derivar(x); } },
		turno: () => puro.state && puro.state.phase === 'turn' ? puro.state.turn : undefined,
		terminada: () => !!puro.state && E.isOver(puro.state),
		alRegistro: (r, id) => puro.registros.push({r, id})
	};
	const pura = rolEntorno === 'invitado' ? 'anfitrion' : 'invitado';
	if (rolEntorno === 'anfitrion') {
		R.crearSala(game.redGanchos(), {transporte: a, semilla: 31, codigo: 'HHHHH'});
		puro.sesion = new R.Sesion({rol: 'invitado', transporte: b, juego: puro.juego, codigo: 'HHHHH'});
		puro.sesion.unir();
	} else {
		puro.sesion = new R.Sesion({rol: 'anfitrion', transporte: a, juego: puro.juego, codigo: 'HHHHH', config: R.crearConfig(31), iniciada: false});
		puro.sesion.crear();
		R.unirse(game.redGanchos(), 'hhhhh', {transporte: b});
	}
	const duenoPuro = pura === 'anfitrion' ? true : false, duenoEntorno = !duenoPuro;
	const elegir = (s, dueno) => {   // la carta más barata en la primera casilla donde se puede colocar
		const mano = E.side(s, dueno).hand;
		let idx = 0;
		for (let i = 1; i < mano.length; i++) if (mano[i].mana < mano[idx].mana) idx = i;
		for (let p = 0; p < 16; p++) if (E.preview(s, idx, p).valid) return {index: idx, position: p};
		return null;
	};
	let dibujadas = 0;
	for (let i = 0; i < 120000; i++) {
		reloj += 16;
		game.update();
		if (i % 4 === 0) { game.draw(); dibujadas++; }
		red.vaciar();
		puro.sesion.tick();
		const s = game.getState();
		if (s && puro.state && E.isOver(s) && E.isOver(puro.state) && !e.ev('anim') && i > 50) { for (let k = 0; k < 20; k++) { game.update(); game.draw(); } break; }
		if (!puro.state || !s || s.phase !== 'turn' || s.history.length !== puro.state.history.length) continue;
		if (s.turn === duenoPuro && puro.sesion.puedeActuar()) {
			const j = elegir(puro.state, duenoPuro);
			if (j) puro.sesion.accionLocal({type: 'play', index: j.index, position: j.position});
		} else if (s.turn === duenoEntorno && e.ev('canAct()')) {
			const j = elegir(s, duenoEntorno);
			if (j) e.ev('playCard(' + j.index + ', ' + j.position + ')');
		}
	}
	return {e, puro, game, global, E, R, red, dibujadas, els};
}
for (const rol of ['anfitrion', 'invitado']) {
	prueba('RED (pantalla, ' + rol + '): main.js juega una partida en red completa (animaciones incluidas) y queda igual que el cliente de motor puro', () => {
		const {e, puro, game, global, E, dibujadas, els} = pantallaEnRed(rol), w = mundo();
		const s = game.getState();
		{   // HISTORIAL: cada lado guarda la suya con el mismo id; el del invitado llega al anfitrión
			const ps = global('Game.Historial.leer().partidas'), id = 'red-HHHHH-' + (31).toString(36);
			if (rol === 'invitado') { eq(puro.registros.length, 1, 'un registro enviado'); eq(puro.registros[0].id, id); eq(puro.registros[0].r.partida.id, id); eq(puro.registros[0].r.partida.local, 'rojo'); eq(!!puro.registros[0].r.partida.gana, true); }
			eq(ps.length, 1); eq(ps[0].id, id); eq(ps[0].jugadas.length > 5, true);
		}
		eq(E.isOver(s), true, 'la partida terminó en pantalla'); eq(E.isOver(puro.state), true);
		eq(w.resumen(s), w.resumen(puro.state), 'estado final');
		eq(global('Game.vistaInvertida'), rol === 'invitado', 'solo el invitado ve el tablero girado');
		eq(global('Game.duenoLocal()'), rol === 'anfitrion', 'el anfitrión es el azul y el invitado el rojo');
		if (!global('Game.rules.OPEN')) { eq(global('Game.isHandVisible(Game.duenoLocal())'), true); eq(global('Game.isHandVisible(!Game.duenoLocal())'), false, 'la mano del rival no se muestra'); }
		if (dibujadas < 20 || s.history.length < 10) throw new Error('partida demasiado corta para la prueba');
		// COLOR (11-dic-2026): el aviso del color al empezar y las etiquetas junto a los orbes según el rol
		const av = els['red-color-aviso'];
		eq(av && av.textContent, rol === 'anfitrion' ? 'Eres el AZUL (anfitrión)' : 'Eres el ROJO (invitado)', 'aviso de color');
		eq(av.style.color, rol === 'anfitrion' ? global('Game.RedUI.COLOR.AZUL') : global('Game.RedUI.COLOR.ROJO'), 'color del aviso');
		eq(global('Game.RedUI.etiquetaLado(Game.duenoLocal()).texto'), 'Tú · ' + (rol === 'anfitrion' ? 'AZUL' : 'ROJO'));
		eq(global('Game.RedUI.etiquetaLado(!Game.duenoLocal()).texto'), 'Rival · ' + (rol === 'anfitrion' ? 'ROJO' : 'AZUL'));
	});
}
prueba('RED (historial): al terminar o al rendirse el registro del invitado llega al anfitrión, una vez; si alguien sale a mitad no se manda nada', () => {
	const par = () => {
		const w = mundo(), p = w.par();
		p.h.regs = []; p.h.juego.alRegistro = (r, id) => p.h.regs.push({r, id}); p.g.juego.registro = () => ({partida: {n: p.g.state.history.length, relleno: 'ñ"'.repeat(9000)}});   // varios trozos
		return {w, ...p};
	};
	let x = par(); x.w.jugarHasta(x.h, x.g); x.w.flush(); eq(x.h.regs.length, 1, 'al terminar'); eq(x.h.regs[0].id, 'red-ABCDE-' + (77).toString(36)); eq(x.h.regs[0].r.partida.n, x.g.state.history.length); eq(x.h.regs[0].r.partida.relleno.length, 18000);
	x = par(); x.w.jugarHasta(x.h, x.g, 4); x.g.sesion.accionLocal({type: 'rendirse', player: O}); x.w.flush(); eq(x.h.regs.length, 1, 'al rendirse');
	for (const [sale, queda] of [['g', 'h'], ['h', 'g']]) {
		x = par(); x.w.jugarHasta(x.h, x.g, 4); x[sale].sesion.cerrar(); x.w.red.vaciar(); eq(x.h.regs.length, 0, 'a mitad no hay registro'); eq(x[queda].sesion.estado, 'pausada');
	}
	x = par(); x.w.jugarHasta(x.h, x.g, 4); for (const m of [{i: 1, total: 2, trozo: 'a'}, {i: 0, total: 1, trozo: '{mal'}, {i: 0, total: 9999, trozo: 'a'}, {i: 0, total: 1, trozo: 5}]) x.h.sesion.recibir(Object.assign({tipo: 'historial'}, m)); eq(x.h.regs.length, 0, 'lo dañado se descarta');
});
prueba('RED (historial): el anfitrión guarda la copia del invitado con el mismo id, se puede repetir, lo que no cuadra se descarta y npm run historial no la duplica', () => {
	const {global, puro, e} = pantallaEnRed('invitado'), J = JSON.stringify, r = JSON.parse(J(puro.registros[0].r)), id = puro.registros[0].id;
	const rec = (v, i) => { e.sb.__x = JSON.parse(J(v)); return global('Game.Historial.recibirRegistro(__x, ' + J(i || id) + ')'); };
	const propio = global('Game.Historial.leer()'); r.partida.jugador = 'ZZ';
	eq(rec(r), true); eq(rec(r), true, 'repetida: se sustituye');
	const d = JSON.parse(J(global('Game.Historial.leer()'))); eq(d.partidas.length, 2); eq(d.partidas[0].id, d.partidas[1].id, 'mismo id'); eq(d.partidas[1].jugador, 'ZZ');
	e.sb.__p = d.partidas[1]; e.sb.__r = d.reglas; eq(global('Game.Historial.ganador(Game.Historial.reproducir(__p, __r, {catalog: Game.CARTAS}))'), d.partidas[1].gana, 'la copia se repite con el mismo ganador');
	const mal = f => { const y = JSON.parse(J(r)); f(y.partida); return rec(y); };
	eq(rec(r, 'otra'), false); eq(mal(p => { p.jugador = '<b>'; }), false); eq(mal(p => { p.local = 'azul'; }), false); eq(mal(p => { p.jugadas[0][1] = 77; }), false); eq(rec(null), false); eq(rec({partida: 5}), false);
	eq(mal(p => { p.turnos = '<img>'; p.motivo = '<img>'; }), true); eq(global('Game.EstadisticasUI.html()').indexOf('<img'), -1); for (const f of [p => { p.gana = undefined; }, p => { p.motivo = 'abandono'; }, p => { p.motivo = 'sin terminar'; }]) eq(mal(f), false, 'solo terminadas');
	const H2 = require('../tools/historial.js'), suyo = {jugador: 'ZZ', partidas: [Object.assign({}, propio.partidas[0])], reglas: propio.reglas};
	const u = H2.unir([d, JSON.parse(J(suyo))]); eq(u.partidas.length, 2); const E2 = H2.cargar().Estadisticas, una = E2.unir(d.partidas.map((p, i) => Object.assign({}, p, {local: i ? 'rojo' : 'azul'}))); eq(una.length, 1, 'una sola partida'); eq(una[0].medidos.length, 2); eq(E2.calcular(una, () => null).n, 1);
});
prueba('RED (apodo, pantalla): el rival se ve en la cinta por su apodo o por su color; se guarda en trika.apodo y en el historial de los dos', () => {
	const {global, els, e} = pantallaEnRed('anfitrion'), J = JSON.stringify, cinta = d => global('Game.hudNombre(' + d + ').nombre + "·" + Game.hudNombre(' + d + ').letra');
	eq(cinta(true), 'TÚ·AZUL'); eq(cinta(false), 'ROJO·', 'sin apodo, su color');
	global('Game.Red.sesion.config.apodos = {player: "Yei", opponent: "Ana"}'); eq(cinta(false), 'Ana·ROJO'); eq(cinta(true), 'TÚ·AZUL');
	global('Game.Red.sesion.config.apodos.opponent = "Un apodo largo"'); eq(cinta(false), 'Un apodo largo·', 'el largo, sin el color al lado');
	global('Game.Historial.empezar(Game.instance.getState(), "red", {catalog: Game.CARTAS})'); eq(global('Game.Historial.actual.apodo + "/" + Game.Historial.actual.apodoRival'), 'Yei/Un apodo largo');
	const p = JSON.parse(J(global('Game.Historial.leer().partidas[0]'))); eq(p.apodo, undefined, 'sin apodo no se anota nada');
	Object.assign(p, {jugador: 'ZZ', apodo: '<img src=x> muy largo', apodoRival: 7}); e.sb.__p = p; e.sb.__r = global('Game.Historial.leer().reglas')[p.rg];
	const q = global('Game.Historial.limpiar(__p, __r)'); eq(q.apodo, '<img src=x> muy'); eq(q.apodoRival, undefined);
	e.sb.__q = q; global('Game.Historial.agregar(__q, __r)'); const h = global('Game.EstadisticasUI.html()'); eq(h.indexOf('<img src=x'), -1, 'escapado'); eq(h.indexOf('ZZ · &lt;img') > 0, true, 'junto al código');
	eq(global('Game.Red.fijarApodo("  Yei ")'), 'Yei'); eq(e.sb.window.localStorage.getItem('trika.apodo'), 'Yei'); eq(global('Game.Red.apodoLocal()'), 'Yei'); global('Game.Red.fijarApodo("")'); eq(e.sb.window.localStorage.getItem('trika.apodo'), null);
	global('Game.RedUI.rechazo({motivo: "llena"})'); eq([els['red-estado'].textContent, els['red-pausa'].innerHTML].join().indexOf('La sala ya está completa') >= 0, true);
	let salio = 0; const tec = (id, k) => global('Game.RedUI').tecla({keyCode: k, target: {id, blur: () => { salio++; }}}); eq(tec('red-apodo', 13), true); eq(salio, 1, 'Intro en el apodo no une a la sala'); eq(tec('red-apodo', 65), false);
});
prueba('RED (color, 11-dic-2026): el anfitrión es el AZUL y el invitado el ROJO; textos del aviso, de la sala y de las etiquetas; el aviso desaparece solo', () => {
	const e = require('./entorno.js')(), {global, sb} = e;
	global('Game.aplicarModo("red")');
	const els = {}, base = sb.document.getElementById;
	sb.document.getElementById = id => els[id] || (els[id] = base(id));
	const a = global('Game.RedUI.colores(true)'), i = global('Game.RedUI.colores(false)');
	eq(a.yo, 'AZUL'); eq(a.rival, 'ROJO'); eq(a.aviso, 'Eres el AZUL (anfitrión)'); eq(i.yo, 'ROJO'); eq(i.rival, 'AZUL'); eq(i.aviso, 'Eres el ROJO (invitado)');
	eq(a.sala, 'Serás el AZUL (anfitrión); el invitado será el ROJO.'); eq(i.sala, 'Serás el ROJO (invitado); el anfitrión será el AZUL.');
	eq(a.colorYo !== a.colorRival, true, 'colores distintos');
	// etiquetas fijas junto al orbe: anfitrión (vista normal) e invitado (vista invertida)
	global('Game.vistaInvertida = false');
	eq(global('Game.RedUI.etiquetaLado(Game.PLAYER).texto'), 'Tú · AZUL'); eq(global('Game.RedUI.etiquetaLado(Game.OPPONENT).texto'), 'Rival · ROJO');
	eq(global('Game.RedUI.etiquetaLado(Game.PLAYER).color'), global('Game.RedUI.COLOR.AZUL')); eq(global('Game.RedUI.etiquetaLado(Game.OPPONENT).color'), global('Game.RedUI.COLOR.ROJO'));
	global('Game.vistaInvertida = true');
	eq(global('Game.RedUI.etiquetaLado(Game.PLAYER).texto'), 'Rival · AZUL'); eq(global('Game.RedUI.etiquetaLado(Game.OPPONENT).texto'), 'Tú · ROJO');
	global('Game.vistaInvertida = false');
	// aviso: se muestra con el texto y el color y desaparece al pasar AVISO_MS
	let t = 9000000; global('Game.Red').ahora = () => t;
	global('Game.RedUI.avisarColor(false)');
	const av = els['red-color-aviso'];
	eq(av.textContent, 'Eres el ROJO (invitado)'); eq(av.hidden, false); eq(av.style.color, i.colorYo);
	global('Game.RedUI.actualizar()'); eq(av.hidden, false, 'sigue visible');
	t += global('Game.RedUI.AVISO_MS') + 1; global('Game.RedUI.actualizar()'); eq(av.hidden, true, 'desaparece solo');
	// panel de sala: el anfitrión ve de antemano su color; el panel del título explica los dos
	eq(/AZUL/.test(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/id="red-colores"[^>]*>[^<]*<b class="azul">([^<]*)/)[0]), true, 'el panel indica el azul');
	eq(/<b class="rojo">ROJO<\/b>/.test(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')), true, 'el panel indica el rojo');
});prueba('RED (vista invertida): la geometría se gira 180 grados; sin invertir queda exactamente como antes', () => {
	const e = require('./entorno.js')(), {global} = e;
	const normal = {x: [], y: []}, girada = {x: [], y: []};
	global('Game.vistaInvertida = true');
	eq(global('Game.casillaVista(0)'), 0, 'en pantalla el tablero no se gira (14-dic-2026)'); eq(global('Game.tableroGirado()'), false);
	global('Game.ORIENTACION_POR_DUENO = true');   // orientación del juego físico: el tablero del invitado sí se gira
	global('Game.vistaInvertida = false');
	for (let p = 0; p < 16; p++) { normal.x.push(global('Game.cellX(' + p + ')')); normal.y.push(global('Game.cellY(' + p + ')')); }
	global('Game.vistaInvertida = true');
	for (let p = 0; p < 16; p++) { girada.x.push(global('Game.cellX(' + p + ')')); girada.y.push(global('Game.cellY(' + p + ')')); }
	for (let p = 0; p < 16; p++) { eq(girada.x[p], normal.x[15 - p], 'x ' + p); eq(girada.y[p], normal.y[15 - p], 'y ' + p); }
	eq(global('Game.ladoDerecho(true)'), false); eq(global('Game.ladoDerecho(false)'), true, 'en la vista invertida el rojo está a la derecha');
	eq(global('Game.casillaVista(0)'), 15); eq(global('Game.casillaVista(Game.casillaVista(6))'), 6);
	global('Game.vistaInvertida = false');
	eq(global('Game.ladoDerecho(true)'), true); eq(global('Game.ladoDerecho(false)'), false); eq(global('Game.casillaVista(6)'), 6);
	eq(global('Game.duenoLocal()'), true);
});

prueba('RED (bonos): el anfitrión manda sus bonos y variantes en la config; el invitado los recibe y los marca como ajenos (no se guardan); estados idénticos con los bonos nuevos', () => {
	const w = mundo(), G = w.t.Game;
	for (const b of ['TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL', 'RESILIENCIA', 'ULTRA']) G['BONUS_' + b] = true;
	G.RESILIENCIA_MODO = 'relativo'; G.ASEDIO_BORDES = false;
	G.bonosAjenos = false;
	const {h, g} = w.par();
	for (const c of [h, g]) {
		eq(c.config.reglas.BONUS_RACHA, true, 'bono en la config'); eq(c.config.reglas.FIRST_PLAYER_LINE_BONUS_DAMAGE, 1); eq(c.config.reglas.RESILIENCIA_MODO, 'relativo'); eq(c.config.reglas.ASEDIO_BORDES, false);
	}
	eq(G.bonosAjenos, true, 'el invitado marca las reglas como ajenas (Game.bonosAjenos)');
	w.jugarHasta(h, g);
	eq(w.resumen(h.state), w.resumen(g.state), 'estado final');
});

// ---------- victorias alternativas (16-dic-2026): Nexos y Tríada en red, protocolo 2 ----------
/** Partida de guion: mazos de 14 cartas [1,1,1,1] (nada se captura), orden fijo y el azul empieza; `triada` = marcadores ya encendidos. */
const guion = (triada) => (t, config) => {
	const U1 = [1, 1, 1, 1], mk = () => Array.from({length: 14}, (_, i) => ({id: 100 + i, name: 'g' + i, ranks: U1, element: 'NEUTRAL', level: 1}));
	return {rules: t.Game, seed: config.semilla, decks: {player: mk(), opponent: mk()}, ordenFijo: true, inicia: P, triada};
};
/** Cada posición la juega, desde su cliente, quien tiene el turno (el anfitrión el azul, el invitado el rojo). */
function jugarGuion(w, h, g, posiciones) {
	for (const pos of posiciones) {
		const c = h.state.turn === P ? h : g, r = c.sesion.accionLocal({type: 'play', index: 0, position: pos});
		if (!r.ok) throw new Error('jugada ' + pos + ' rechazada: ' + JSON.stringify(r));
		w.flush();
		if (w.Engine.isOver(h.state)) break;
	}
}
function iguales(w, h, g, motivo) {
	eq(w.Engine.isOver(h.state) && w.Engine.isOver(g.state), true, 'terminó en los dos');
	for (const c of [h, g]) { eq(c.state.loseReason, motivo, 'motivo'); eq(c.state.loser, O, 'pierde el rojo: gana el azul'); eq(w.Engine.winner(c.state) > 0, true); }
	eq(JSON.stringify(h.state.nexos), JSON.stringify(g.state.nexos), 'state.nexos');
	eq(JSON.stringify([h.state.player.triada, h.state.opponent.triada]), JSON.stringify([g.state.player.triada, g.state.opponent.triada]), 'marcadores');
	eq(w.resumen(h.state), w.resumen(g.state), 'estado final idéntico');
}
prueba('RED (victorias): una partida que acaba por NEXOS: los dos clientes ven el mismo ganador, motivo, state.nexos y marcadores; las reglas viajan en la config', () => {
	const w = mundo({partida: guion()}), G = w.t.Game; G.VICTORIA_NEXOS = true; G.VICTORIA_TRIADA = true;
	const {h, g} = w.par();
	for (const c of [h, g]) { eq(c.config.reglas.VICTORIA_NEXOS, true); eq(c.config.reglas.VICTORIA_TRIADA, true); }
	jugarGuion(w, h, g, [0, 5, 3, 6, 12, 9, 15]);
	iguales(w, h, g, 'nexos');
	eq(JSON.stringify(h.state.nexos), JSON.stringify([P, P, P, P]), 'las cuatro esquinas del azul');
	eq(JSON.stringify(g.state.history.map(a => a.type).slice(-3)), JSON.stringify(h.state.history.map(a => a.type).slice(-3)));
});
prueba('RED (victorias): una partida que acaba por TRÍADA: mismo ganador, motivo, marcadores y state.nexos en los dos clientes', () => {
	const w = mundo({partida: guion({player: {horizontal: true, vertical: true}})}), G = w.t.Game; G.VICTORIA_NEXOS = true; G.VICTORIA_TRIADA = true;
	const {h, g} = w.par();
	jugarGuion(w, h, g, [0, 3, 5, 12, 10]);
	iguales(w, h, g, 'triada');
	eq(h.state.player.triada.horizontal && h.state.player.triada.vertical && h.state.player.triada.diagonal, true, 'los tres encendidos');
});
prueba('RED (victorias): un invitado con las reglas apagadas en su navegador juega con las del anfitrión (las recibe en la config y las aplica); los dos acaban igual', () => {
	const w = mundo({partida: guion()}), G = w.t.Game; G.VICTORIA_NEXOS = true; G.VICTORIA_TRIADA = true;
	const a = w.red.extremo(), b = w.red.extremo();
	const h = w.cliente('anfitrion', a), g = w.cliente('invitado', b);
	h.sesion = w.R.crearSala(h.juego, {transporte: a, semilla: 77, codigo: 'ABCDE', aparte: true});   // la config del anfitrión lleva sus reglas
	G.VICTORIA_NEXOS = false; G.VICTORIA_TRIADA = false;   // lo que tendría el invitado guardado (el mundo de prueba comparte un solo Game: se apagan al unirse)
	g.sesion = w.R.unirse(g.juego, 'abcde', {transporte: b, aparte: true}); w.clientes = [h, g]; w.red.vaciar();
	eq(G.VICTORIA_NEXOS, true, 'el invitado adopta VICTORIA_NEXOS del anfitrión'); eq(G.VICTORIA_TRIADA, true, 'y VICTORIA_TRIADA');
	eq(g.config.reglas.VICTORIA_NEXOS, true); eq(g.state.rules.VICTORIA_NEXOS === undefined || w.Engine.rule(g.state.rules, 'VICTORIA_NEXOS'), true);
	jugarGuion(w, h, g, [0, 5, 3, 6, 12, 9, 15]);
	iguales(w, h, g, 'nexos');
	// al revés: el anfitrión las apaga y el invitado (con ellas encendidas) juega sin ellas: la misma jugada ya no termina la partida
	const w2 = mundo({partida: guion()}), G2 = w2.t.Game; G2.VICTORIA_NEXOS = false; G2.VICTORIA_TRIADA = false;
	const a2 = w2.red.extremo(), b2 = w2.red.extremo(), h2 = w2.cliente('anfitrion', a2), g2 = w2.cliente('invitado', b2);
	h2.sesion = w2.R.crearSala(h2.juego, {transporte: a2, semilla: 77, codigo: 'ABCDE', aparte: true}); G2.VICTORIA_NEXOS = true; G2.VICTORIA_TRIADA = true;
	g2.sesion = w2.R.unirse(g2.juego, 'abcde', {transporte: b2, aparte: true}); w2.clientes = [h2, g2]; w2.red.vaciar();
	eq(G2.VICTORIA_NEXOS || G2.VICTORIA_TRIADA, false, 'el invitado adopta las reglas apagadas');
	jugarGuion(w2, h2, g2, [0, 5, 3, 6, 12, 9, 15]);
	eq(w2.Engine.isOver(h2.state) || w2.Engine.isOver(g2.state), false, 'sin la regla, las cuatro esquinas no terminan la partida'); eq(w2.resumen(h2.state), w2.resumen(g2.state));
});
prueba('RED (protocolo): el protocolo es 2; con otro protocolo el anfitrión rechaza (aunque la versión coincida) y con el mismo entra', () => {
	const w = mundo({version: 'V1'}), a = w.red.extremo(), b = w.red.extremo(), c = w.red.extremo();
	eq(w.R.PROTOCOLO, 2);
	const h = w.cliente('anfitrion', a), g = w.cliente('invitado', b), g2 = w.cliente('invitado', c);
	h.sesion = w.R.crearSala(h.juego, {transporte: a, semilla: 5, codigo: 'QWERT', aparte: true});
	g.sesion = w.R.unirse(g.juego, 'QWERT', {transporte: b, aparte: true, version: 'V1', protocolo: 1});
	w.clientes = [h, g, g2]; w.red.vaciar();
	eq(g.sesion.estado, 'rechazada'); eq(h.state, undefined, 'el anfitrión no empezó la partida'); eq(g.state, undefined);
	for (const x of [h, g]) { eq(x.rechazos.length, 1); eq(x.rechazos[0].motivo, 'protocolo'); eq(x.rechazos[0].protocoloAnfitrion, 2); eq(x.rechazos[0].protocoloInvitado, 1); }
	eq(h.sesion.estado, 'esperando', 'la sala sigue abierta');
	g2.sesion = w.R.unirse(g2.juego, 'QWERT', {transporte: c, aparte: true, version: 'V1'}); w.red.vaciar();
	eq(g2.sesion.estado, 'jugando'); eq(h.sesion.estado, 'jugando'); eq(w.resumen(h.state), w.resumen(g2.state));
	// un tercero con otro protocolo con la sala ocupada: se le dice «protocolo» o «llena» pero la partida no se toca
	const antes = w.resumen(h.state), d = w.red.extremo(), g3 = w.cliente('invitado', d);
	g3.sesion = w.R.unirse(g3.juego, 'QWERT', {transporte: d, aparte: true, version: 'V1', protocolo: 9}); w.clientes.push(g3); w.red.vaciar();
	eq(g3.sesion.estado, 'rechazada'); eq(w.resumen(h.state), antes, 'la partida no se toca'); eq(h.sesion.estado, 'jugando');
});

// ---------- revancha y abandono (23-dic-2026) ----------
prueba('RED (revancha): con el sí de los dos empieza otra partida en la misma sala: semilla nueva, mismos mazos y apodos; se juega entera y se puede repetir', () => {
	for (const orden of [['h', 'g'], ['g', 'h']]) {
		const w = mundo(), p = w.par({apodoH: 'Ana', apodoG: 'Leo'}), {h, g} = p;
		eq(h.sesion.pedirRevancha(), false, 'con la partida en curso no');
		w.jugarHasta(h, g); w.flush();
		for (let vuelta = 0; vuelta < 2; vuelta++) {
			const semilla = h.config.semilla, viejo = h.state;
			eq(p[orden[0]].sesion.pedirRevancha(), true); eq(p[orden[0]].sesion.pedirRevancha(), false, 'una sola vez'); w.flush();
			eq(h.state, viejo, 'con uno solo no empieza'); eq(p[orden[0]].sesion.estadoRevancha(), 'pedida'); eq(p[orden[1]].sesion.estadoRevancha(), 'ofrecida');
			eq(p[orden[1]].sesion.pedirRevancha(), true); w.flush();
			eq(h.sesion.estado, 'jugando'); eq(g.sesion.estado, 'jugando'); eq(h.config.semilla !== semilla, true, 'semilla nueva'); eq(g.config.semilla, h.config.semilla);
			eq(JSON.stringify(g.config.apodos), JSON.stringify({player: 'Ana', opponent: 'Leo'})); eq(w.R.idPartida(h.sesion), w.R.idPartida(g.sesion));
			eq(w.resumen(h.state), w.resumen(g.state), 'inicio'); eq(h.sesion.acciones.length + g.sesion.acciones.length, 0);
			w.jugarHasta(h, g); w.flush(); eq(w.Engine.isOver(h.state), true); eq(w.resumen(h.state), w.resumen(g.state), 'final'); eq(h.sesion.estado + g.sesion.estado, 'terminadaterminada');
		}
	}
});
prueba('RED (revancha): si la pide el invitado mientras el anfitrión aún anima el final, espera; con la subasta a medias no queda ninguna oferta vieja', () => {
	const w = mundo({subasta: true}), {h, g} = w.par();
	g.sesion.ofrecer([]); w.flush(); eq(h.state.phase, 'auction');
	eq(g.sesion.accionLocal({type: 'rendirse', player: O}).ok, true, 'rendirse vale esperando la oferta del otro'); w.flush();
	eq(h.state.loser, O); eq(g.state.loser, O); eq(h.state.loseReason, 'rendicion');
	h.sesion.estado = 'jugando'; h.sesion.recibir({tipo: 'revancha'}); eq(h.sesion.revanchaRemota, true); w.flush(); eq(h.sesion.estado, 'terminada');
	g.sesion.pedirRevancha(); h.sesion.pedirRevancha(); w.flush();
	eq(h.state.phase, 'auction'); eq(h.sesion.ofertaRemota, undefined, 'sin oferta vieja'); h.sesion.ofrecer([]); w.flush(); eq(h.state.phase, 'auction', 'falta la del invitado');
	g.sesion.ofrecer([]); w.flush(); eq(h.state.phase, 'turn'); eq(w.resumen(h.state), w.resumen(g.state));
});
prueba('RED (revancha): si el otro sale o se corta se sabe; el invitado que se cortó tras pedirla vuelve solo y empieza', () => {
	let w = mundo(), {h, g, b} = w.par(); g.sesion.accionLocal({type: 'rendirse', player: O}); w.flush();
	g.sesion.cerrar(); w.red.vaciar(); eq(h.sesion.estadoRevancha(), 'salio'); eq(h.sesion.pedirRevancha(), false);
	w = mundo(); ({h, g, b} = w.par()); g.sesion.accionLocal({type: 'rendirse', player: O}); w.flush();
	w.reloj += w.R.SILENCIO_MS + 1; eq(h.sesion.estadoRevancha(), 'callado'); w.avanzar(500); w.avanzar(500); eq(h.sesion.estadoRevancha(), 'libre', 'vuelve a responder');
	g.sesion.pedirRevancha(); b.cortar(); w.red.vaciar(); eq(g.sesion.estadoRevancha(), 'volviendo'); eq(h.sesion.estadoRevancha(), 'salio');
	b.reconectar(); w.avanzarTotal(4000); eq(h.sesion.estadoRevancha(), 'ofrecida'); eq(h.sesion.pedirRevancha(), true); w.flush();
	eq(h.sesion.estado + g.sesion.estado, 'jugandojugando'); eq(w.resumen(h.state), w.resumen(g.state));
	// se corta justo al empezar: la partida nueva también se recupera
	b.cortar(); w.red.vaciar(); eq(h.sesion.estado, 'pausada'); b.reconectar(); w.avanzarTotal(4000); eq(h.sesion.estado + g.sesion.estado, 'jugandojugando');
	w.jugarHasta(h, g); eq(w.resumen(h.state), w.resumen(g.state));
});
prueba('RED (abandonar): quien abandona se rinde y el otro gana en el acto, sin cuenta atrás; el enlace se cierra después de avisar', () => {
	for (const [sale, queda, dueno] of [['g', 'h', O], ['h', 'g', P]]) {
		const w = mundo(), p = w.par(), cierres = []; w.R.despues = fn => cierres.push(fn);
		w.jugarHasta(p.h, p.g, 3); p[sale].sesion.abandonar(); w.red.vaciar();
		eq(p[sale].state.loser, dueno, 'quien sale pierde'); eq(p[queda].state.loser, dueno, 'el otro gana'); eq(p[queda].state.loseReason, 'rendicion'); eq(p[sale].sesion.estado, 'cerrada');
		w.flush(); eq(p[queda].sesion.estado, 'terminada'); eq(cierres.length, 1); cierres[0](); w.red.vaciar(); eq(p[queda].sesion.estadoRevancha(), 'salio');
	}
});
for (const rol of ['anfitrion', 'invitado'])
	prueba('RED (revancha, pantalla, ' + rol + '): recuadro final con Revancha; el clic en el tablero ya no saca de la sala; aceptada, main.js empieza otra; Abandonar avisa y vuelve al título', () => {
		const x = pantallaEnRed(rol), {e, puro, game, global, E, els} = x, w = mundo(), caja = e.sb.document.getElementById('fin-partida'); e.sb.document.getElementById('abandonar');
		const pasos = n => { for (let i = 0; i < n; i++) { game.update(); game.draw(); x.red.vaciar(); puro.sesion.tick(); } };
		caja.hidden = true; els.abandonar.hidden = true; pasos(80);
		eq(caja.hidden, false, 'recuadro final'); if (!/>Revancha</.test(caja.innerHTML) || !/data-fin="menu"/.test(caja.innerHTML)) throw new Error(caja.innerHTML);
		const viejo = game.getState(); e.ev('reiniciarOSalir()'); eq(global('Game.enMenu'), false, 'el clic no saca de la sala'); eq(global('!!Game.Red.sesion'), true);
		puro.sesion.pedirRevancha(); pasos(3); if (!/quiere la revancha/.test(caja.innerHTML) || !/Aceptar revancha/.test(caja.innerHTML)) throw new Error(caja.innerHTML);
		global("Game.FinPartida.accion('revancha')"); pasos(3);
		const s = game.getState(); eq(s !== viejo, true, 'partida nueva'); eq(E.isOver(s), false); eq(caja.hidden, true, 'recuadro cerrado'); eq(w.resumen(s), w.resumen(puro.state)); eq(s.seed !== 31, true);
		eq(global('Game.duenoLocal()'), rol === 'anfitrion', 'mismos colores');
		global("Game.Red.despues = function() {}; Game.Abandonar.abrir('menu')"); if (!/cuenta como rendirse/.test(els.abandonar.innerHTML)) throw new Error('no pregunta');
		global("Game.Abandonar.accion('si')"); x.red.vaciar(); eq(global('Game.enMenu'), true, 'al título'); eq(global('Game.Red.sesion'), null);
		eq(puro.state.loseReason, 'rendicion'); eq(puro.state.loser, rol === 'anfitrion', 'el rival gana');
		const ps = global('Game.Historial.leer().partidas'); eq(ps.length, 2, 'las dos partidas en el historial'); eq(ps[1].motivo, 'rendicion');
	});

console.log(ok + ' pruebas correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
