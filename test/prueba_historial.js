// HISTORIAL DE PARTIDAS (js/juego/historial.js) y su análisis (tools/historial.js). Uso: node test/prueba_historial.js
'use strict';
const assert = require('assert'), path = require('path'), H2 = require('../tools/historial.js');
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.message); } };
const {sb, game, ev, global} = require('./entorno.js')(path.join(__dirname, '..'));
const caja = {};
sb.window.localStorage = {getItem: k => k in caja ? caja[k] : null, setItem: (k, v) => { if (caja.__lleno && v.length > caja.__lleno) throw new Error('quota'); caja[k] = String(v); }, removeItem: k => { delete caja[k]; }};
const leer = () => JSON.parse(caja['trika.historial'] || '{"partidas":[]}');
const iaRival = v => global('Game.settings.OPPONENT_AI = ' + v);

/** Juega con F1 (o con la persona, jugando lo que diría la IA) hasta el final o `max` fotogramas. */
function jugar(humano, max) {
	for (let i = 0; i < max && !global('Engine.isOver(Game.instance.getState())'); i++) {
		game.update();
		if (game.getState().phase === 'auction') { game.resolveAuction([], [0]); continue; }
		if (i % 5 === 0 && ev('canAct()')) {
			if (humano) ev('(function() { var a = state.turn ? playerAI : opponentAI; aiUpdate(a, state.turn); if (a.nextCard) playCard(turnHand().indexOf(a.nextCard), a.nextPosition); })()');
			else ev('keyAuto()');
		}
	}
}
global('Game.instance = Game.instance || null');
sb.__g = game; global('Game.instance = __g');

prueba('una partida de una persona contra la CPU se guarda entera al terminar', () => {
	iaRival(true); global('Game.START_AUCTION = true; Game.settings.SEED = 11'); ev('restart(true)'); jugar(true, 60000);
	const d = leer(); assert.strictEqual(d.partidas.length, 1);
	const p = d.partidas[0];
	assert.ok(/^(azul|rojo|empate)$/.test(p.gana), 'ganador ' + p.gana); assert.ok(p.motivo && p.motivo !== 'sin terminar');
	assert.strictEqual(p.local, 'azul'); assert.strictEqual(p.semilla, 11); assert.ok(p.esquina >= 0 && p.esquina < 4);
	assert.strictEqual(JSON.stringify(p.subasta), JSON.stringify({azul: 0, rojo: 1, gana: 'rojo', empate: false})); assert.strictEqual(p.inicia, 'rojo');
	assert.strictEqual(p.jugadas.filter(x => x.a === 'coloca').length, game.getState().history.filter(a => a.type === 'play').length, 'todas las colocaciones');
	assert.ok(p.jugadas.every(x => x.por === (x.j === 'azul' ? 'humano' : 'ia')), 'quién jugó cada carta');
	assert.ok(p.jugadas.every(x => x.c > 0 && x.v.length === 2 && x.m.length === 2), 'carta, vida y maná');
	assert.ok(p.jugadas.some(x => x.cap) && p.jugadas.some(x => x.lin), 'capturas y líneas');
	assert.ok(p.azul.mano.length >= 7 && p.azul.mazo.length > 20, 'mazos');
});
prueba('F1 queda marcada y no cuenta en las victorias; una partida a medias se guarda como «sin terminar»', () => {
	global('Game.settings.SEED = 12'); ev('restart(true)'); jugar(false, 60000);
	global('Game.settings.SEED = 13'); ev('restart(true)'); jugar(true, 900); ev('restart(true)');
	const d = leer(); assert.strictEqual(d.partidas.length, 3);
	assert.ok(d.partidas[1].jugadas.some(x => x.por === 'f1')); assert.strictEqual(d.partidas[2].motivo, 'sin terminar');
	const r = H2.cargar().resumen(d.partidas);
	assert.strictEqual(r.cpu.n, 1); assert.strictEqual(r.conAyuda, 1); assert.strictEqual(r.sinTerminar, 1); assert.ok(r.jugadas > 0 && r.capturas > 0);
});
prueba('Aprender no se guarda; sin espacio se borran las más antiguas; el tope son MAX partidas', () => {
	global('Game.Historial.empezar(Game.instance.getState(), "tutorial")'); assert.strictEqual(global('Game.Historial.actual'), null);
	const d = leer(); caja.__lleno = JSON.stringify(d).length - 10; sb.__d = d; global('Game.Historial.escribir(__d)'); delete caja.__lleno;
	assert.strictEqual(leer().partidas.length, 2);
	sb.__d = {formato: 1, jugador: 'X', partidas: Array.from({length: 250}, (_, i) => ({id: i, jugadas: []}))}; global('Game.Historial.escribir(__d)');
	assert.strictEqual(leer().partidas.length, 200); assert.strictEqual(leer().partidas[199].id, 249);
	caja['trika.historial'] = '{dañado'; assert.strictEqual(global('Game.Historial.leer().partidas.length'), 0);
});
prueba('la herramienta une archivos sin repetir partidas y escribe el informe; la pantalla muestra datos y botones', () => {
	const p = (id, n) => ({id, fecha: '2026-12-14', modo: 'cpu', local: 'azul', rival: 'BALANCED', inicia: 'azul', gana: 'azul', motivo: 'vida', turnos: n, segundos: 60,
		jugadas: Array.from({length: n}, () => ({j: 'azul', a: 'coloca', c: 5, p: 3, por: 'humano', ms: 2000, v: [20, 20], m: [10, 10]}))});
	const u = H2.unir([{jugador: 'AA', partidas: [p('1', 4), p('2', 3)]}, {jugador: 'AA', partidas: [p('1', 4)]}, {jugador: 'BB', partidas: [p('1', 2)]}, null]);
	assert.strictEqual(u.partidas.length, 3); assert.strictEqual(u.jugadores, 2);
	const t = H2.informe(u.partidas, u.jugadores); assert.ok(/100\.0 % \[\d+-100\] \(3\/3\)/.test(t), t); assert.ok(!/NaN|undefined/.test(t), t);
	sb.__d = {formato: 1, jugador: 'AA', partidas: u.partidas}; global('Game.Historial.escribir(__d)');
	const h = global('Game.Historial.html()'); assert.ok(/hist-guardar/.test(h) && /100 % \(3 de 3\)/.test(h) && !/NaN|undefined/.test(h), h);
});
console.log('historial: ' + ok + ' pruebas correctas, ' + mal + ' fallidas');
process.exit(mal ? 1 : 0);
