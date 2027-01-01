// Duelo imposible de ganar (js/juego/imposible.js; Yei, 31-dic-2026): la derrota programada de la Aventura. Uso: node test/prueba_imposible.js
'use strict';
const path = require('path'), RAIZ = path.join(__dirname, '..'), t = require('./entorno.js')(RAIZ), G = t.global('Game'), E = t.global('Engine'), A = G.Aventura, I = G.Imposible, {jugarPartida} = require('./partida_ia.js');
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const inicial = G.Mazos.mazoInicial(), rival = G.NPCS.ivo_sarn, juega = {Engine: E, Game: G, createAI: t.global('createAI')};
const partida = (semilla, trucada) => {
	let o = {rules: G, catalog: G.CARTAS, seed: semilla, mazosIds: {player: inicial, opponent: A.mazoDe(rival)}};
	if (trucada) o = I.opciones(o);
	return E.createGame(o);
};
/** Da la partida por terminada con ese ganador. */
const final = (g, motivo) => { const s = partida(7, true); if (motivo) { s.loser = g > 0 ? E.OPPONENT : E.PLAYER; s.loseReason = motivo; } else if (g > 0) s.player.damage = 25; else if (g < 0) s.opponent.damage = 25; else s.player.damage = s.opponent.damage = 25; return s; };

prueba('mazos: las mismas cartas, legales, en otro orden; al que juega le llegan las más débiles y al rival las suyas buenas', () => {
	I.preparar(true);
	const s = partida(3, true), ids = l => l.hand.concat(l.deck).map(c => +c.id).sort((a, b) => a - b), suma = c => c.ranks.reduce((a, b) => a + b, 0), media = l => l.reduce((a, c) => a + suma(c), 0) / l.length;
	eq(ids(s.player), inicial.slice().sort((a, b) => a - b)); eq(ids(s.opponent), A.mazoDe(rival).sort((a, b) => a - b));
	cierto(media(s.player.hand) < media(s.player.deck) - 3, 'mano floja'); cierto(media(s.opponent.hand) > media(s.player.hand) + 5, 'mano del rival');
	for (const l of [inicial, A.mazoDe(rival)]) cierto(E.mazoDeIds(l, G.CARTAS, G).valid);
	I.preparar(false); const o = {mazosIds: {player: inicial, opponent: inicial}}; eq(I.opciones(o), o, 'apagado no cambia nada');
});
prueba('último recurso: ganar por vida, por Nexos o por Tríada y empatar acaban en derrota; con la derrota de siempre no hace falta', () => {
	for (const [g, m] of [[1], [1, 'nexos'], [1, 'triada'], [1, 'mana'], [1, 'deck'], [0]]) {
		I.preparar(true); const s = final(g, m), ev = I.vuelco(s, [{type: 'victoria', jugador: E.PLAYER}, {type: 'gameOver', winner: 1}]);
		cierto(E.isOver(s)); eq(E.winner(s), -1, m || g); eq(E.life(s, E.PLAYER), 0); cierto(E.life(s, E.OPPONENT) >= 1); eq(ev.map(e => e.type + (e.winner || '')), ['gameOver-1']); cierto(I.volcado);
	}
	I.preparar(true); let s = final(-1, 'rendicion'); const ev = []; cierto(I.vuelco(s, ev) === ev && !I.volcado); eq(s.loseReason, 'rendicion');
	I.preparar(false); s = final(1); I.vuelco(s, []); eq(E.winner(s), 1, 'un duelo normal no se toca');
});
prueba('partidas completas: con la vuelta, 20 de 20 acaban en derrota', () => {
	let solas = 0;
	for (let i = 1; i <= 20; i++) { I.preparar(true); const s = jugarPartida(juega, partida(500 + i, true), 'BALANCED', 'BALANCED'); if (E.winner(s) < 0) solas++; I.vuelco(s, []); eq(E.winner(s), -1, 'semilla ' + (500 + i)); }
	cierto(solas >= 14, 'el orden de los mazos casi siempre basta: ' + solas + ' de 20');
});
prueba('historia: el lugar queda superado, sin coronas ni fama ni racha; después el duelo es normal; en Pruebas no se guarda nada', () => {
	const id = 'umbra/molino_greta', n = A.nodo(id), esc = G.ESCENAS[n.escena], guardada = esc.s, npc = n.npc;
	try {
		esc.s = Object.assign({}, guardada, {antes: [{o: 'si', c: [], a: [{o: 'duelo', q: npc, f: 1}], b: []}], 'derrota:vuelco': [{o: 'pausa'}]});
		const empezar = () => { const v = A.vacio(); v.superados = ['umbra/molen', 'umbra/faroles']; v.nudos = 40; A.guardar(v); return A.leer(); };
		for (const volcado of [false, true]) {
			const v0 = empezar(); cierto(I.toca(id, npc, v0)); I.preparar(true); I.volcado = volcado; eq(A.actual, null);
			const r = A.alTerminar({id: 'x' + volcado, nodo: id, npc, ganador: -1, turnosPropios: 5, segundosActivos: 60}), v = A.leer();
			cierto(r.imposible && r.escena && !r.premio); eq(v.nudos, 40); eq([v.contadores.perdidas, v.contadores.racha, v.contadores.ganadas], [0, 0, 0]); cierto(A.hecho(id, v)); cierto(r.abre.length, 'abre camino');
			eq(v.pendiente.sec, volcado ? 'derrota:vuelco' : 'derrota'); eq(A.escenaPendiente(v).sec, v.pendiente.sec); cierto(!I.toca(id, npc, v), 'la revancha es normal');
			const h = G.FinPartida.htmlAventura(r); cierto(/Seguir la historia/.test(h) && !/revancha/.test(h));
		}
		empezar(); const antes = JSON.stringify(almacen); I.preparar(true, true); cierto(!A.alTerminar({id: 'p', nodo: id, npc, ganador: -1}).escena); eq(JSON.stringify(almacen), antes);
	} finally { esc.s = guardada; I.preparar(false); }
	eq(Object.keys(G.ESCENAS).filter(e => /"f":1/.test(JSON.stringify(G.ESCENAS[e]))), ['t1_c11_camino'], 'solo donde lo pidió Yei');
});
prueba('el camino de vuelta (capítulo 11): aparece tras la torre y la zona muerta, se pierde siempre, no se repite y la temporada no se cierra sin él', () => {
	const id = 'vuelta', q = 'encapuchado', esc = 't1_c11_camino', v = A.vacio(), falta = x => { const w = A.limpiar(JSON.parse(JSON.stringify(v))); w.superados = ['ferrum/torre', 'veneno'].filter(y => y !== x); return A.estado(id, w); };
	eq([falta('veneno'), falta('ferrum/torre'), falta('')], ['oculto', 'oculto', 'abierto']); v.superados = ['ferrum/torre', 'veneno']; v.nudos = 40; v.vistas['prologo:antes'] = 1; cierto(!A.temporada(v) && !A.escenaPendiente(v), 'el cierre espera');
	const fv = G.MapaUI.htmlPanel(id, v), hay = s => (/<dt>Si ganas<\/dt>(.*?)<\/dl>/.exec(s) || [])[1]; eq(hay(fv), '<dd>???</dd><dt>Si pierdes</dt><dd>???</dd>', 'la ficha no promete ni amenaza'); cierto(!/imposible|no se puede ganar|primera victoria/i.test(fv), 'ni lo cuenta');
	cierto(!G.MapaUI.acciones(id, v).some(a => a.k === 'garantia')); cierto(/Cr/.test(hay(G.MapaUI.htmlPanel('umbra/molen', v))), 'los demás duelos siguen diciendo sus coronas');
	cierto(I.toca(id, q, v)); A.guardar(v); cierto(A.jugar(id, q)); cierto(I.activo); eq(A.nivel(), 'LEYENDA'); I.volcado = true; const r = A.alTerminar({id: 'camino', nodo: id, npc: q, ganador: -1, turnosPropios: 9, segundosActivos: 90}), w = A.leer();
	cierto(r.imposible && !r.premio); eq([w.nudos, w.contadores.perdidas, w.pendiente.sec], [40, 0, 'derrota:vuelco']); w.pendiente = null; cierto(A.temporada(w)); eq(A.escenaPendiente(w).escena, 'cierre_t1');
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
prueba('escenas: [duelo imposible: x] y === derrota: vuelco se entienden', () => {
	const gen = require('../tools/escenas.js'), err = [], esc = gen.compilar('[título: x]\n=== antes\n[duelo imposible: greta]\n=== derrota: vuelco\n[pausa]\n', 'x', gen.contexto(), err, {});
	eq(err, []); eq(esc.s.antes, [{o: 'duelo', q: 'greta', f: 1}]); cierto(esc.s['derrota:vuelco']);
});
prueba('nivel: el rival sube al más alto solo en ese duelo, y salir lo apaga', () => {
	A.rival = 'milo'; I.preparar(true); eq(A.nivel(), I.NIVEL); A.salir(); cierto(!I.activo); A.rival = 'milo'; eq(A.nivel(), G.NPCS.milo.rango); A.salir();
});
console.log('Duelo imposible: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
