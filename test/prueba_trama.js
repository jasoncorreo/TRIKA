// Duelos de la trama (js/juego/trama.js, ia_trama.js y espejo.js; Yei, 31-dic-2026 y 1-ene-2027): el que siempre se pierde, el que siempre se gana y el espejo de Moxy.
// Uso: node test/prueba_trama.js
'use strict';
const path = require('path'), RAIZ = path.join(__dirname, '..'), t = require('./entorno.js')(RAIZ), G = t.global('Game'), E = t.global('Engine'), A = G.Aventura, I = G.Trama, IT = G.IATrama, S = G.Espejo, {jugarPartida} = require('./partida_ia.js');
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const inicial = G.Mazos.mazoInicial(), rival = G.NPCS.ivo_sarn, crear = t.global('createAI');
/** Como createAI, con las dos IA de la trama: GANA y PIERDE. */
const juega = {Engine: E, Game: G, createAI: (k, h, b, e) => k === 'GANA' ? IT.crear(1, h, b, e) : k === 'PIERDE' ? IT.crear(-1, h, b, e) : crear(k, h, b, e)};
const opciones = semilla => ({rules: G, catalog: G.CARTAS, seed: semilla, mazosIds: {player: inicial, opponent: A.mazoDe(rival)}}), partida = semilla => E.createGame(opciones(semilla));
/** Da la partida por terminada con ese ganador. */
const final = (g, motivo) => { const s = partida(7); if (motivo) { s.loser = g > 0 ? E.OPPONENT : E.PLAYER; s.loseReason = motivo; } else if (g > 0) s.player.damage = 25; else if (g < 0) s.opponent.damage = 25; else s.player.damage = s.opponent.damage = 25; return s; };

/** Una partida empezada: la persona ya colocó una carta y le toca al rojo. */
const conTurno = semilla => { const s = partida(semilla); E.apply(s, {type: 'auction', player: [0], opponent: []}); E.playTurn(s, 0, 5); eq(s.turn, E.OPPONENT); return s; };
const pensar = (s, quiere) => { const m = E.side(s, s.turn), f = E.side(s, !s.turn), a = IT.crear(quiere, m.hand, s.board, s.elements); a.update(G.CARDS_TO_WIN - E.life(s, !s.turn), G.CARDS_TO_WIN - E.life(s, s.turn), m.mana, f.mana, m.deck.length, {graveyard: m.graveyard, exhumes: s.exhumes, mods: E.turnModifiers(s, s.turn), thisLife: E.life(s, s.turn), thatLife: E.life(s, !s.turn), state: s}); return a; };

prueba('un final que la historia no quiere no vale: ni gana ni pierde nadie y se repite; el que pide, se queda', () => {
	for (const [modo, malos, buenos] of [['imposible', [[1], [1, 'nexos'], [1, 'triada'], [1, 'mana'], [0]], [[-1], [-1, 'rendicion'], [-1, 'mana']]], ['ganado', [[-1], [-1, 'rendicion'], [-1, 'moves'], [0]], [[1], [1, 'mana'], [1, 'nexos']]]]) {
		I.preparar(modo);
		malos.forEach(([g, m], i) => { I.repite = false; const s = final(g, m), ev = I.revisar(s, [{type: 'victoria', jugador: E.PLAYER}, {type: 'gameOver', winner: g}]); cierto(E.isOver(s)); eq([E.winner(s), I.repite, I.veces, ev.map(e => e.type + e.winner + e.reason)], [0, true, i + 1, ['gameOver0repite']], modo + (m || g)); });
		for (const [g, m] of buenos) { I.preparar(modo); const s = final(g, m), ev = []; cierto(I.revisar(s, ev) === ev && !I.repite && !s.anulada, modo + m); eq(Math.sign(E.winner(s)), g); }
	}
	for (const modo of ['', 'espejo']) { I.preparar(modo); const s = final(1); I.revisar(s, []); eq(Math.sign(E.winner(s)), 1, 'un duelo normal no se toca'); }
	I.preparar('');
});
prueba('mazos: los de siempre; solo al repetir un duelo imposible te llegan primero tus cartas más débiles', () => {
	const ids = l => l.hand.concat(l.deck).map(c => +c.id).sort((a, b) => a - b), media = l => l.reduce((a, c) => a + I.suma(c), 0) / l.length;
	I.preparar('imposible'); let o = opciones(3); eq(I.opciones(o) === o && !!o.mazosIds, true, 'la primera vez, barajado como cualquiera'); I.veces = 1; const s = E.createGame(I.opciones(opciones(3)));
	eq(ids(s.player), inicial.slice().sort((a, b) => a - b)); eq(ids(s.opponent), A.mazoDe(rival).sort((a, b) => a - b)); cierto(media(s.player.hand) < media(s.player.deck) - 3, 'mano floja');
	I.preparar('ganado'); I.veces = 2; o = opciones(3); cierto(I.opciones(o) === o && o.mazosIds); I.preparar('');
});
prueba('la trampa: una carta de su mano se convierte en la que le conviene, del catálogo entero; no toca lo demás ni repite una ya vista', () => {
	let fuera = 0;
	for (const q of [1, -1]) for (let i = 1; i <= 4; i++) {
		const s = conTurno(40 + i); if (q < 0) s.opponent.damage = 9;   // ya sin pelear
		const mano = s.opponent.hand.map(c => [c.uid, c.id]), suyas = new Set(mano.map(x => x[1]).concat(s.opponent.deck.map(c => c.id))), tuya = JSON.stringify([s.player.hand, s.player.deck, s.opponent.deck, s.board]), a = pensar(s, q), c = a.nextCard;
		cierto(!a.pensando && s.opponent.hand.indexOf(c) >= 0 && c.owner === E.OPPONENT && c.position === -1); eq(s.opponent.hand.map(x => x.uid), mano.map(x => x[0]), 'las mismas fichas'); cierto(s.opponent.hand.filter((x, k) => x.id !== mano[k][1]).length <= 1, 'cambia una, como mucho');
		eq(JSON.stringify([s.player.hand, s.player.deck, s.opponent.deck, s.board]), tuya, 'lo demás no se toca'); const x = E.catalogIndex(G.CARTAS)[c.id]; eq([c.ranks, c.mana, c.element], [x.ranks, E.manaCost(x.ranks), E.elementCode(x.element)], 'es esa carta entera'); if (!suyas.has(c.id)) fuera++;
		cierto(E.apply(s, {type: 'play', index: s.opponent.hand.indexOf(c), position: a.nextPosition}).events.every(e => e.type !== 'invalid'));
	}
	cierto(fuera >= 6, 'de fuera de su mazo: ' + fuera + ' de 8');
	const u = {}; let b = IT.buscar([6, 1, 1, 7], -1, u); cierto(b.ranks[0] >= 6 && b.ranks[3] >= 7 && I.suma(b) <= 19, 'la justa: ' + b.ranks); u[b.id] = true; cierto(IT.buscar([6, 1, 1, 7], -1, u).id !== b.id); eq(IT.buscar([10, 10, 10, 10], 1, {}), null, 'si no existe, nada');
	b = IT.buscar([2, 8, 8, 3], -1, {}, [2, 6, 5, 2]); cierto(b.ranks[0] <= 2 && b.ranks[3] <= 3); cierto(E.manaCost(IT.cara(7, {}).ranks) >= 7);
	for (let i = 0; i < 30; i++) cierto(IT.buscar([1 + i % 7, 1 + i % 5, 1, 1 + i % 9], -1, {}).rarity < 4, 'a igual resultado, la más corriente');
});
prueba('IA imposible: gana siempre, también a la que mira varias jugadas por delante', () => {
	for (const [n, q, s0] of [[4, 'BALANCED', 500], [4, 'GUARDIAN', 600], [2, 'HECHICERO', 700]]) for (let i = 1; i <= n; i++) { const s = jugarPartida(juega, partida(s0 + i), q, 'GANA'); cierto(E.isOver(s) && E.winner(s) < 0, q + ' ' + (s0 + i) + ': ' + (s.loseReason || 'vida')); }
});
prueba('IA que pierde: pierde siempre, pero antes pelea; no hace falta saber jugar para ganarle', () => {
	let dano = 0, n = 0, turnos = 0;
	for (const [k, q, s0] of [[4, 'NOVATO', 800], [4, 'INICIADO', 900], [4, 'BALANCED', 1000]]) for (let i = 1; i <= k; i++) { const s = jugarPartida(juega, partida(s0 + i), q, 'PIERDE'); cierto(E.isOver(s) && E.winner(s) > 0, q + ' ' + (s0 + i) + ': ' + (s.loseReason || 'vida')); dano += 20 - E.life(s, E.PLAYER); turnos += s.history.filter(a => a.type === 'play').length / 2; n++; }
	cierto(dano / n >= 3, 'hace algo de daño: ' + (dano / n).toFixed(1)); cierto(turnos / n >= 7, 'dura: ' + (turnos / n).toFixed(1) + ' turnos');
	const s = conTurno(50); s.opponent.damage = 16; s.opponent.mana = 6; const a = pensar(s, -1); cierto(a.nextCard.mana >= 6, 'con la persona en peligro, paga de más'); E.playTurn(s, s.opponent.hand.indexOf(a.nextCard), a.nextPosition); eq([E.winner(s) > 0, s.loseReason], [true, 'mana']);
});
prueba('la búsqueda va por partes y se corta a tiempo; la copia no cambia la partida', () => {
	const s = conTurno(60), m = s.opponent, a = IT.crear(1, m.hand, s.board, s.elements), antes = JSON.stringify([s.player, s.board, s.history]), lim = IT.LIMITE;
	a.update(0, 0, m.mana, s.player.mana, m.deck.length, {graveyard: m.graveyard, mods: E.turnModifiers(s, s.turn), thisLife: 20, thatLife: 20, state: s, incremental: true});
	cierto(a.pensando); let n = 0; while (!a.paso(1)) n++; cierto(n > 3, 'partes: ' + n); cierto(a.nextCard && !a.pensando); eq(JSON.stringify([s.player, s.board, s.history]), antes);
	IT.LIMITE = 0; try { const b = IT.crear(1, m.hand, s.board, s.elements); b.update(0, 0, m.mana, s.player.mana, m.deck.length, {graveyard: m.graveyard, mods: E.turnModifiers(s, s.turn), thisLife: 20, thatLife: 20, state: s}); cierto(b.nextCard && b.cortada, 'sin tiempo, al menos una respuesta a cada una'); } finally { IT.LIMITE = lim; }
});
const jugada = (j, p, x) => Object.assign({j, a: 'coloca', c: 1, p, por: j === 'azul' ? 'humano' : 'ia', ms: 1}, x);
const duelo = (gana, nivel, x) => Object.assign({modo: 'cpu', local: 'azul', rival: nivel, gana, subasta: {azul: 3, rojo: 0}, jugadas: [].concat(...[0, 3, 12, 15, 0].map(p => [jugada('azul', p, {cap: 2}), jugada('rojo', 5)]))}, x);
prueba('espejo: lleva tu mismo mazo, legal, y tu nivel; los demás rivales siguen con el suyo', () => {
	const s = () => G.Mazos.seleccionPartida('cpu'); A.actual = 'umbra/molen'; A.rival = 'doxy'; eq([S.es('doxy'), S.es('milo'), S.es('ivo_sarn')], [true, false, false]);
	eq(s().opponent, s().player); const o = G.Mazos.hecho('set:11').ids.slice(); o.forEach(id => G.Album.obtener(id)); almacen['trika.mazoActivo'] = 'set:11'; G.Album.utiles && cierto(E.mazoDeIds(s().opponent, G.CARTAS, G).valid); eq(s().opponent, s().player, 'cambias de mazo y ella también');
	A.rival = 'milo'; cierto(JSON.stringify(s().opponent) !== JSON.stringify(s().player)); delete almacen['trika.mazoActivo']; A.salir();
	eq(S.nivelDe([]), 'APRENDIZ', 'sin datos, el suyo'); eq(S.nivelDe([1, 2, 3, 4].map(() => duelo('azul', 'GUARDIAN'))), 'GUARDIAN'); eq(S.nivelDe([duelo('azul', 'LEYENDA'), duelo('rojo', 'LEYENDA'), duelo('azul', 'APRENDIZ'), duelo('azul', 'APRENDIZ')]), 'APRENDIZ', 'una sola vez no basta');
	eq(S.nivelDe([1, 2, 3].map(() => duelo('rojo', 'APRENDIZ'))), 'INICIADO', 'a quien pierde se lo pone fácil'); eq(S.nivelDe([1, 2, 3].map(() => duelo('azul', 'NOVATO'))), 'INICIADO', 'siempre con elementos');
	cierto(!G.reglasDeNivel('INICIADO'));
});
prueba('espejo: copia tu manera de jugar (casillas, capturas, subasta) y en la partida te imita; con pocos duelos, solo imita', () => {
	eq(S.estilo([duelo('azul', 'GUARDIAN')]), null); eq(S.estilo([1, 2, 3].map(() => duelo('azul', 'GUARDIAN', {modo: 'red'}))), null, 'solo contra la CPU');
	const e = S.estilo([1, 2, 3].map(() => duelo('azul', 'GUARDIAN'))); eq([e.captura, e.oferta, e.casillas[0], e.casillas[6]], [1.8, 3, 1, -1]); cierto(e.lineas < 1);
	const s = conTurno(70), m = s.opponent, hacer = est => { const ia = S.vestir(crear('APRENDIZ', m.hand, s.board, s.elements), est); ia.random = () => 0.5; ia.update(0, 0, m.mana, 20, m.deck.length, {graveyard: [], mods: E.turnModifiers(s, s.turn), thisLife: 20, thatLife: 20, state: s}); return ia; };
	const nota = (ia, p, c) => ia.candidatas().find(x => x.position === p && x.card === (c || m.hand[0])).value, normal = crear('APRENDIZ', m.hand, s.board, s.elements); normal.random = () => 0.5; normal.update(0, 0, m.mana, 20, m.deck.length, {graveyard: [], mods: E.turnModifiers(s, s.turn), thisLife: 20, thatLife: 20, state: s});
	const pos = s.history.filter(a => a.type === 'play').pop().position; const solo = hacer(null); cierto(Math.abs(nota(solo, 15 - pos) - nota(normal, 15 - pos) - S.REFLEJO) < 0.01, 'la casilla de enfrente'); const otra = [0, 3, 12, 15].find(p => p !== pos && p !== 15 - pos); cierto(Math.abs(nota(solo, otra) - nota(normal, otra)) < 0.01);
	const ia = hacer(e); eq([ia.AUCTION_CARDS, ia.auctionOffer(6).length], [[3, 3], 3]); cierto(ia.nivel.pesos.capture === 1.8 && G.NIVELES_IA.APRENDIZ.pesos.capture === undefined, 'el nivel de los demás no cambia');
	m.hand[1].id = s.board[pos].id; cierto(nota(hacer(null), otra, m.hand[1]) - nota(normal, otra, m.hand[1]) > S.GEMELA - 0.1, 'la misma carta que tú');
	eq(S.ultima(s, E.OPPONENT).position, pos); for (let i = 0; i < 2; i++) { const g = E.createGame({rules: G, catalog: G.CARTAS, seed: 90 + i, mazosIds: {player: inicial, opponent: inicial}}); jugarPartida({Engine: E, Game: G, createAI: (k, h, b, el) => k === 'ESPEJO' ? S.vestir(crear('APRENDIZ', h, b, el), e) : crear(k, h, b, el)}, g, 'APRENDIZ', 'ESPEJO'); cierto(E.isOver(g)); }
});
prueba('ficha y final: su nivel no se sabe hasta jugar con ella', () => {
	const v = A.vacio(); eq(S.textoNivel('doxy', v), 'Nadie lo sabe'); v.npcs.doxy = {d: 1}; eq(S.textoNivel('doxy', v), 'Juega como tú');
});
prueba('historia: el lugar queda superado, sin coronas ni fama ni racha; después el duelo es normal; en Pruebas no se guarda nada', () => {
	const id = 'umbra/molino_greta', n = A.nodo(id), esc = G.ESCENAS[n.escena], guardada = esc.s, npc = n.npc;
	try {
		esc.s = Object.assign({}, guardada, {antes: [{o: 'si', c: [], a: [{o: 'duelo', q: npc, f: 1}], b: []}], 'derrota:vuelco': [{o: 'pausa'}]});
		const empezar = () => { const v = A.vacio(); v.superados = ['umbra/molen', 'umbra/faroles']; v.nudos = 40; A.guardar(v); return A.leer(); };
		for (const volcado of [false, true]) {
			const v0 = empezar(); eq([I.pide(id, npc, v0), I.de(id, npc, v0)], [1, 'imposible']); I.preparar('imposible'); I.veces = volcado ? 1 : 0; eq(A.actual, null);
			const r = A.alTerminar({id: 'x' + volcado, nodo: id, npc, ganador: -1, turnosPropios: 5, segundosActivos: 60}), v = A.leer();
			cierto(r.trama === 'imposible' && r.ganador < 0 && r.escena && !r.premio); eq(v.nudos, 40); eq([v.contadores.perdidas, v.contadores.racha, v.contadores.ganadas], [0, 0, 0]); cierto(A.hecho(id, v)); cierto(r.abre.length, 'abre camino');
			eq(v.pendiente.sec, volcado ? 'derrota:vuelco' : 'derrota'); eq(A.escenaPendiente(v).sec, v.pendiente.sec); eq(I.de(id, npc, v), '', 'la revancha es normal');
			const h = G.FinPartida.htmlAventura(r); cierto(/Seguir la historia/.test(h) && !/revancha/.test(h));
		}
		empezar(); const antes = JSON.stringify(almacen);
		for (const m of ['imposible', 'ganado', 'espejo']) for (const g of [1, -1]) { I.preparar(m, true); const r = A.alTerminar({id: 'p' + m + g, nodo: id, npc, ganador: g}); cierto(!r.escena && r.prueba); cierto((m === 'imposible' && g > 0 ? /Volver a empezar/ : /no se guarda nada/).test(G.FinPartida.htmlAventura(r)), m + g); }
		for (const m of ['imposible', 'ganado']) { I.preparar(m); I.repite = true; const r = A.alTerminar({id: 'r' + m, nodo: id, npc, ganador: 0}), h = G.FinPartida.htmlAventura(r); cierto(r.repite && /Volver a empezar/.test(h) && /data-fin="revancha"/.test(h) && !/Cr\b|Revancha/.test(h), h); }
		eq(JSON.stringify(almacen), antes, 'ni las pruebas ni las partidas que se repiten guardan nada');
		esc.s = Object.assign({}, guardada, {antes: [{o: 'duelo', q: npc, f: 2}]}); const w = empezar(); eq(I.de(id, npc, w), 'ganado'); cierto(A.jugar(id, npc)); eq([I.modo, A.nivel()], ['ganado', A.rangoEn(npc, id)]); const r = A.alTerminar({id: 'g', nodo: id, npc, ganador: 1, turnosPropios: 9, segundosActivos: 90, vidaFinal: 9, exhumaciones: 1}); cierto(r.premio.total > 0 && r.primera && A.hecho(id, A.leer()), 'ganar vale como siempre'); A.salir();
	} finally { esc.s = guardada; I.preparar(''); }
	eq(Object.keys(G.ESCENAS).filter(e => /"f":1/.test(JSON.stringify(G.ESCENAS[e]))), ['t1_c11_camino'], 'solo donde lo pidió Yei');
});
prueba('el camino de vuelta (capítulo 11): aparece tras la torre y la zona muerta, se pierde siempre, no se repite y la temporada no se cierra sin él', () => {
	const id = 'vuelta', q = 'encapuchado', esc = 't1_c11_camino', v = A.vacio(), falta = x => { const w = A.limpiar(JSON.parse(JSON.stringify(v))); w.superados = ['ferrum/torre', 'veneno'].filter(y => y !== x); return A.estado(id, w); };
	eq([falta('veneno'), falta('ferrum/torre'), falta('')], ['oculto', 'oculto', 'abierto']); v.superados = ['ferrum/torre', 'veneno']; v.nudos = 40; v.vistas['prologo:antes'] = 1; cierto(!A.temporada(v) && !A.escenaPendiente(v), 'el cierre espera');
	const fv = G.MapaUI.htmlPanel(id, v), hay = s => (/<dt>Si ganas<\/dt>(.*?)<\/dl>/.exec(s) || [])[1]; eq(hay(fv), '<dd>???</dd><dt>Si pierdes</dt><dd>???</dd>', 'la ficha no promete ni amenaza'); cierto(!/imposible|no se puede ganar|primera victoria/i.test(fv), 'ni lo cuenta');
	cierto(!G.MapaUI.acciones(id, v).some(a => a.k === 'garantia')); cierto(/Cr/.test(hay(G.MapaUI.htmlPanel('umbra/molen', v))), 'los demás duelos siguen diciendo sus coronas');
	eq(I.de(id, q, v), 'imposible'); A.guardar(v); cierto(A.jugar(id, q)); eq([I.modo, A.nivel()], ['imposible', 'LEYENDA']); I.veces = 1; const r = A.alTerminar({id: 'camino', nodo: id, npc: q, ganador: -1, turnosPropios: 9, segundosActivos: 90}), w = A.leer();
	cierto(r.trama === 'imposible' && !r.premio); eq([w.nudos, w.contadores.perdidas, w.pendiente.sec], [40, 0, 'derrota:vuelco']); w.pendiente = null; cierto(A.temporada(w)); eq(A.escenaPendiente(w).escena, 'cierre_t1');
	eq(A.rivales(id, w), [], 'sin revancha'); cierto(!G.MapaUI.acciones(id, w).some(a => a.k === 'combatir' && a.npc === q)); A.salir(); A.guardar(w); cierto(!A.jugar(id, q)); A.salir();
	eq(G.NPCS[q].nombre, '???'); const t = JSON.stringify(G.ESCENAS[esc]); cierto(/¿Creíste que eras especial\?/.test(t) && /Ese es el problema de todos: creen que tienen algo especial\./.test(t) && /Una decepción, como los otros\./.test(t)); cierto(!G.ESCENAS[esc].s.victoria);
	cierto(G.ESCENAS[esc].s.derrota.concat(G.ESCENAS[esc].s['derrota:vuelco'], G.ESCENAS[esc].s.antes).filter(o => o.q === 'ulu').every(o => /^…$/.test(o.t)), 'Ulu se queda callada');
});
prueba('camino de vuelta: lo que dice él es diálogo, con sus tres caras y «???» como nombre; su clave nunca sale escrita', () => {
	const s = G.ESCENAS.t1_c11_camino.s, todas = [].concat(...Object.values(s)), suyas = todas.filter(o => o.o === 'di' && o.q === 'encapuchado');
	eq(Array.from(new Set(suyas.map(o => o.e))).sort(), ['duda', 'enojo', 'neutral']); cierto(suyas.length >= 11, 'frases: ' + suyas.length); eq(A.nombreDe('encapuchado'), '???');
	for (const k in G.ESCENAS) for (const x in G.ESCENAS[k].s) G.ESCENAS[k].s[x].forEach(o => cierto(!/^[a-z_]+( \([a-zñ]+\))?: /.test(o.t || ''), k + ': una clave a la vista: ' + o.t));
	eq(G.PERSONAJES_ARTE.encapuchado.e, ['neutral', 'enojo', 'duda']);
});
prueba('escenas: [duelo imposible: x], [duelo ganado: x] y === derrota: vuelco se entienden', () => {
	const gen = require('../tools/escenas.js'), err = [], esc = gen.compilar('[título: x]\n=== antes\n[duelo imposible: greta]\n=== derrota: vuelco\n[pausa]\n', 'x', gen.contexto(), err, {});
	eq(err, []); eq(esc.s.antes, [{o: 'duelo', q: 'greta', f: 1}]); cierto(esc.s['derrota:vuelco']);
	eq(gen.compilar('[título: x]\n=== antes\n[duelo ganado: greta]\n', 'y', gen.contexto(), err, {}).s.antes, [{o: 'duelo', q: 'greta', f: 2}]); eq(err, []);
});
prueba('salir apaga el duelo de la trama; el rival vuelve a su nivel', () => {
	A.rival = 'milo'; I.preparar('imposible'); eq(A.nivel(), I.NIVEL); A.salir(); eq(I.modo, ''); A.rival = 'milo'; eq(A.nivel(), G.NPCS.milo.rango); A.salir();
});
prueba('partida real: el duelo entero en pantalla; ganar lo imposible no da nada y vuelve a empezar', () => {
	t.sb.window.confirm = () => true; I.probar({npc: 'ivo_sarn', modo: 'imposible', nodo: 'umbra/molino_greta'}); eq([G.modo, I.modo, I.prueba], ['cpu', 'imposible', true]); cierto(t.ev('opponentAI.quiere') === 1 && !G.Historial.actual);
	t.ev('state.phase === "auction" && Engine.apply(state, {type: "auction", player: [], opponent: []})'); t.ev('state.player.damage = 25; actReal({type: "endTurn"})'); eq([t.ev('isGameOver()'), t.ev('getWinner()'), t.ev('seRepite()'), I.veces], [true, 0, true, 1]);
	cierto(G.Progreso.partida.resultado.repite); G.FinPartida.accion('revancha'); eq([t.ev('isGameOver()'), t.ev('seRepite()'), I.modo, I.veces], [false, false, 'imposible', 1]);
	I.probar({npc: 'greta', modo: 'ganado', nodo: 'umbra/molino_greta'}); eq(t.ev('opponentAI.quiere'), -1); I.probar({npc: 'doxy', modo: 'espejo', nodo: 'umbra/molino_greta'}); eq([t.ev('opponentAI.quiere'), A.rival], [undefined, 'doxy']); eq(t.ev('state.player.hand.concat(state.player.deck).map(c => c.id).sort().join()'), t.ev('state.opponent.hand.concat(state.opponent.deck).map(c => c.id).sort().join()')); A.salir();
});
console.log('Duelos de la trama: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
