// HISTORIAL DE PARTIDAS (js/juego/historial.js) y su análisis (tools/historial.js). Uso: node test/prueba_historial.js
'use strict';
const assert = require('assert'), path = require('path'), H2 = require('../tools/historial.js');
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.message); } };
const {sb, game, ev, global} = require('./entorno.js')(path.join(__dirname, '..'));
const caja = {};
sb.window.localStorage = {getItem: k => k in caja ? caja[k] : null, setItem: (k, v) => { if (caja.__lleno && v.length > caja.__lleno) throw new Error('quota'); caja[k] = String(v); }, removeItem: k => { delete caja[k]; }};
global('Game.VERSION = Game.VERSION || "prueba"');
const leer = () => global('Game.Historial.leer()');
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
prueba('F1 queda marcada y no entra en las estadísticas; una partida reiniciada a medias no se guarda; una rendición sí', () => {
	global('Game.settings.SEED = 12'); ev('restart(true)'); jugar(false, 60000);
	global('Game.settings.SEED = 13'); ev('restart(true)'); jugar(true, 900); ev('restart(true)');
	const d = leer(); assert.strictEqual(d.partidas.length, 2);
	assert.ok(d.partidas[1].jugadas.some(x => x.por === 'f1'));
	const r = H2.cargar().Estadisticas.calcular(d.partidas, () => null);
	assert.strictEqual(r.n, 1); assert.strictEqual(r.ayuda, 1); assert.strictEqual(r.cpu.total[1], 1); assert.ok(r.jugadas > 0 && r.capturas > 0);
	global('Game.settings.SEED = 14'); ev('restart(true)'); jugar(true, 900);
	ev('actReal({type: "rendirse", player: Game.PLAYER})');
	const x = leer().partidas[2]; assert.strictEqual(x.motivo, 'rendicion'); assert.strictEqual(x.gana, 'rojo'); assert.strictEqual(x.jugadas[x.jugadas.length - 1].a, 'se rinde');
	const v = leer(); v.partidas = v.partidas.slice(0, 2).concat([Object.assign({}, x, {id: 'a', motivo: 'sin terminar', gana: undefined}), Object.assign({}, x, {id: 'b', motivo: 'abandono'})]); caja['trika.historial'] = JSON.stringify(v);
	assert.strictEqual(leer().partidas.length, 2, 'las antiguas a medias se descartan');
});
prueba('Aprender no se guarda; sin espacio se borran las más antiguas; el tope son MAX partidas', () => {
	global('Game.Historial.empezar(Game.instance.getState(), "tutorial")'); assert.strictEqual(global('Game.Historial.actual'), null);
	const d = leer(); sb.__d = d; caja.__lleno = global('Game.Historial.texto(__d)').length - 10; global('Game.Historial.escribir(__d)'); delete caja.__lleno;
	assert.strictEqual(leer().partidas.length, 1);
	sb.__d = {formato: 1, jugador: 'X', partidas: Array.from({length: 1100}, (_, i) => ({id: i, gana: 'azul', motivo: 'vida', jugadas: [{j: 'azul', a: 'coloca', c: 1, p: 0, por: 'humano', ms: 1}]}))}; global('Game.Historial.escribir(__d)');
	assert.strictEqual(leer().partidas.length, 1000); assert.strictEqual(leer().partidas[999].id, 1099);
	caja['trika.historial'] = '{dañado'; assert.strictEqual(global('Game.Historial.leer().partidas.length'), 0);
});
prueba('la herramienta une archivos sin repetir partidas y escribe el informe; la pantalla muestra datos y botones', () => {
	const p = (id, n) => ({id, version: '1', fecha: '2026-12-14', modo: 'cpu', local: 'azul', rival: 'BALANCED', inicia: 'azul', gana: 'azul', motivo: 'vida', turnos: n, segundos: 60,
		jugadas: Array.from({length: n}, () => ({j: 'azul', a: 'coloca', c: 5, p: 3, por: 'humano', ms: 2000, v: [20, 20], m: [10, 10]}))});
	const u = H2.unir([{jugador: 'AA', partidas: [p('1', 4), p('2', 3)]}, {jugador: 'AA', partidas: [p('1', 4)]}, {jugador: 'BB', partidas: [p('1', 2)]}, null]);
	assert.strictEqual(u.partidas.length, 3); assert.strictEqual(u.jugadores, 2);
	assert.strictEqual(H2.unir([{jugador: 'CC', partidas: [Object.assign(p('9', 2), {gana: undefined})]}]).partidas.length, 0, 'sin terminar no cuenta');
	const t = H2.informe(u.partidas, u.jugadores); assert.ok(/100\.0 % \[\d+-100\] \(3\/3\)/.test(t), t); assert.ok(!/NaN|undefined/.test(t), t);
	sb.__d = {formato: 1, jugador: 'AA', partidas: u.partidas}; global('Game.Historial.escribir(__d)');
	const h = global('Game.EstadisticasUI.html()'); assert.ok(/data-es="guardar"/.test(h) && /3 de 3/.test(h) && !/NaN|undefined/.test(h), 'html');
});
prueba('una partida guardada trae versión, semilla, reglas completas (bonos y ¡PRIMER GOLPE!) y todas las acciones: Engine.replay da el mismo estado y ganador', () => {
	delete caja['trika.historial']; iaRival(true);
	for (const semilla of [21, 22, 23]) {
		const sinGolpe = semilla === 22;   // con otras reglas que las de por defecto también se repite
		global('Game.settings.SEED = ' + semilla + '; Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = ' + (sinGolpe ? 0 : 1) + '; Game.BONUS_FURIA = ' + sinGolpe); ev('restart(true)'); jugar(true, 60000);
		const d = JSON.parse(JSON.stringify(leer())), p = d.partidas[d.partidas.length - 1], r = d.reglas[p.rg], fin = game.getState();
		assert.strictEqual(p.version, global('Game.VERSION')); assert.strictEqual(p.semilla, semilla);
		assert.strictEqual(r.FIRST_PLAYER_LINE_BONUS_DAMAGE, sinGolpe ? 0 : 1); assert.strictEqual(r.BONUS_FURIA, sinGolpe);
		for (const k of Object.keys(global('Engine.DEFAULT_RULES'))) assert.ok(k in r, 'falta la regla ' + k);
		global('Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 3; Game.BONUS_TRIADA = false');   // las reglas vivas no influyen: valen las guardadas
		sb.__p = p; sb.__r = d.reglas;
		const s = global('Game.Historial.reproducir(__p, __r, {catalog: Game.CARTAS})');
		global('Game.BONUS_TRIADA = true');
		assert.ok(p.gana, 'terminada'); sb.__s = s; assert.strictEqual(global('Game.Historial.ganador(__s)'), p.gana);
		assert.strictEqual(s.loseReason, fin.loseReason); assert.strictEqual(s.rngState, fin.rngState);
		const u = p.jugadas[p.jugadas.length - 1]; assert.strictEqual([s.player.mana, s.opponent.mana].join(), u.m.join()); assert.strictEqual(s.history.length, fin.history.length);
	}
	global('Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 1; Game.BONUS_FURIA = false');
	assert.strictEqual(Object.keys(leer().reglas).length, 2, 'cada juego de reglas se guarda una sola vez');
	// cambiar una regla a mitad queda marcado
	global('Game.settings.SEED = 24'); ev('restart(true)'); jugar(true, 900); global('Game.BONUS_TRIADA = false'); jugar(true, 60000); global('Game.BONUS_TRIADA = true');
	assert.strictEqual(leer().partidas[3].reglasCambiadas, true); assert.ok(!leer().partidas[0].reglasCambiadas);
});
prueba('caben 1000 partidas reales en el límite; con poco espacio la pantalla avisa y cuenta las borradas', () => {
	const d = leer(), base = d.partidas.slice(0, 3), n = global('Game.Historial.MAX');
	d.partidas = Array.from({length: n}, (_, i) => Object.assign({}, base[i % 3], {id: 'x' + i}));
	sb.__d = d; const largo = global('Game.Historial.texto(__d)').length, limite = global('Game.Historial.LIMITE');
	if (process.argv[2] === 'medir') console.log('1000 partidas: ' + largo + ' caracteres; archivo exportado ' + JSON.stringify(d).length);
	assert.ok(largo < limite, largo + ' de ' + limite);
	global('Game.Historial.escribir(__d)'); assert.strictEqual(leer().partidas.length, n); assert.ok(/Queda poco espacio/.test(global('Game.EstadisticasUI.html()')));
	global('Game.Historial.LIMITE = ' + Math.round(largo / 2)); global('Game.Historial.escribir(__d)'); global('Game.Historial.LIMITE = ' + limite);
	const q = leer(); assert.ok(q.partidas.length < n && q.partidas.length > n / 3); assert.strictEqual(q.perdidas, n - q.partidas.length); assert.ok(/se borraron \d+ partidas/.test(global('Game.EstadisticasUI.html()')));
	q.partidas = base; delete q.perdidas; sb.__d = q; global('Game.Historial.escribir(__d)'); assert.ok(!/poco espacio|se borraron/.test(global('Game.EstadisticasUI.html()')));
	assert.ok(/^historial_[A-Z0-9]+_\d{4}-\d\d-\d\d\.json$/.test(global('Game.Historial.nombreArchivo(Game.Historial.leer())')));
});
prueba('estadísticas: quién empieza, cartas, casillas, bonos, parejas y filtros salen bien de partidas hechas a mano; en red cuenta cada lado una vez', () => {
	const E = H2.cargar().Estadisticas, j = (q, c, p, mas) => Object.assign({j: q, a: 'coloca', c, p, por: 'humano', ms: 1000}, mas);
	const base = (id, mas) => Object.assign({id, modo: 'cpu', rival: 'BALANCED', local: 'azul', version: '1', reglas: {}, inicia: 'azul', gana: 'azul', motivo: 'vida', turnos: 4, segundos: 120, subasta: {azul: 2, rojo: 1}, jugadas: []}, mas);
	const a = base('1', {jugadas: [j('azul', 7, 5, {cap: 2, lin: 1, dan: 3, bon: {SUPER: 1, NEXO: 1, COMBO: 1, PRIMER_GOLPE: 1}}), j('rojo', 8, 0, {por: 'ia', cap: 3}), {j: 'azul', a: 'exhuma', c: 7, por: 'humano', ms: 5, bon: {UMBRAL: 1}}, j('azul', 9, 6)]});
	const b = base('2', {inicia: 'rojo', gana: 'rojo', jugadas: [j('rojo', 8, 0, {por: 'ia'}), j('azul', 7, 5)]});
	const red = l => base('r', {modo: 'red', rival: 'red', local: l, jugador: l === 'rojo' ? 'ZZ' : undefined, jugadas: [j('azul', 1, 2, {ms: l === 'azul' ? 100 : 9000}), j('rojo', 2, 3, {ms: l === 'rojo' ? 300 : 9000})]});
	const todas = [a, b, red('azul'), red('rojo')], f = x => E.unir(E.filtrar(todas, Object.assign({propio: 'YO'}, x))), carta = () => ({coste: 5, elemento: 'Fuego', nivel: 2});
	let r = E.calcular(f({modo: 'cpu'}), carta);
	assert.deepStrictEqual([r.n, ...r.inicia, ...r.cpu.total, ...r.cpu.iniciando, ...r.cpu.respondiendo], [2, 2, 2, 1, 2, 1, 1, 0, 1], 'quién gana');
	assert.deepStrictEqual([r.lados, r.jugadas, r.capturas, r.lineas, r.danio, r.exhumados, r.conBono, r.manaBonos], [2, 3, 2, 1, 3, 1, 1, 4], 'solo lo de la persona; PRIMER GOLPE es daño');
	const c = r.cartas.c7; assert.deepStrictEqual([c.usos, c.lados, c.gana, c.exh, r.cartas.c8], [2, 2, 1, 1, undefined]);
	assert.deepStrictEqual([r.casillas[5], r.casillas[6], r.primera[5], r.primera[6]], [2, 1, 2, 0]);
	assert.deepStrictEqual([r.bonos.UMBRAL.veces, r.bonos.SUPER.gana, r.combos['NEXO+PRIMER_GOLPE+SUPER'], r.coste[5], r.elemento.Fuego, r.ofertas.join()], [1, 1, 1, 3, 3, '2,2']);
	r = E.calcular(f({modo: 'red'}), carta); assert.deepStrictEqual([r.n, r.lados, r.jugadas, r.ms.join(), r.cpu.total[1]], [1, 2, 2, '100,300', 0], 'cada uno con su tiempo');
	r = E.calcular(f({jugador: 'ZZ'}), carta, true); assert.deepStrictEqual([r.n, r.lados, r.jugadas, !!r.cartas.c2], [1, 1, 1, true], 'filtro por jugador: solo su lado');
	assert.deepStrictEqual([f({modo: 'personas'}).length, f({modo: 'pruebas'}).length, f({rival: 'BALANCED'}).length, f({version: '2'}).length, f({reglas: 'defecto'}).length], [3, 0, 2, 0, 3]);
});
prueba('importar: suma partidas de otros archivos sin repetirlas, descarta lo que no vale y la pantalla las enseña con su detalle', () => {
	delete caja['trika.historial']; iaRival(true); global('Game.settings.SEED = 31'); ev('restart(true)'); jugar(true, 60000);
	const d = JSON.parse(JSON.stringify(leer())), p = d.partidas[0];
	const archivo = {jugador: 'OTRA', reglas: d.reglas, partidas: [p, Object.assign({}, p, {id: 'y', gana: undefined}), Object.assign({}, p, {id: 'z', modo: '<b>'}), null]};
	sb.__t = [JSON.stringify(archivo), JSON.stringify(archivo), 'no es json', '{}'];
	assert.strictEqual(global('Game.EstadisticasUI.sumar(__t)'), 'Partidas añadidas: 1 · ya estaban: 1 · sin terminar o dañadas: 6 · archivos no válidos: 2');
	const q = JSON.parse(JSON.stringify(leer())); assert.strictEqual(q.partidas.length, 2); assert.strictEqual(q.partidas.filter(x => x.jugador === 'OTRA').length, 1);
	const suya = q.partidas.find(x => x.jugador === 'OTRA'); assert.strictEqual(suya.rg, p.rg); assert.deepStrictEqual(suya.jugadas, p.jugadas);
	sb.__p = suya; sb.__r = q.reglas; assert.strictEqual(global('Game.Historial.ganador(Game.Historial.reproducir(__p, __r, {catalog: Game.CARTAS}))'), p.gana, 'se puede repetir');
	const h = global('Game.EstadisticasUI.detalleHtml(__p)') + global('Game.EstadisticasUI.html()'); assert.ok(/Partida del/.test(h) && /OTRA/.test(h)); assert.strictEqual((h.match(/.{60}(NaN|undefined)/) || [''])[0], '');
	assert.strictEqual((global('Game.EstadisticasUI.detalleHtml(__p)').match(/<tr>/g) || []).length, p.jugadas.length + 1);
});
prueba('victorias alternativas: el motivo «nexos» / «triada» se guarda, pasa la validación al importar, se cuenta, se filtra y se muestra con su nombre', () => {
	const E = H2.cargar().Estadisticas, j = (q, c, p) => ({j: q, a: 'coloca', c, p, por: 'humano', ms: 1000});
	const base = (id, mas) => Object.assign({id, modo: 'cpu', rival: 'BALANCED', local: 'azul', version: '1', reglas: {}, inicia: 'azul', gana: 'azul', motivo: 'vida', turnos: 4, segundos: 120, subasta: null, jugadas: [j('azul', 7, 5)]}, mas);
	const todas = [base('v', {}), base('n', {motivo: 'nexos'}), base('t', {motivo: 'triada', gana: 'rojo'}), base('m', {motivo: 'mana'})], f = x => E.filtrar(todas, Object.assign({propio: 'YO'}, x));
	assert.deepStrictEqual([f({motivo: 'nexos'}).length, f({motivo: 'triada'}).length, f({motivo: 'alternativa'}).length, f({motivo: 'vida'}).length, f({motivo: ''}).length], [1, 1, 2, 1, 4]);
	const r = E.calcular(E.unir(todas), () => null); assert.deepStrictEqual([r.motivos.nexos, r.motivos.triada, r.motivos.vida, r.motivos.mana], [1, 1, 1, 1], 'se cuentan');
	assert.ok(/Conquista de Nexos 1/.test(H2.informe(todas, 1)) && /Tríada perfecta 1/.test(H2.informe(todas, 1)), 'el resumen de texto usa los nombres');
	assert.strictEqual(global('Game.Historial.valida({gana: "azul", motivo: "nexos", jugadas: [1]})'), true); assert.strictEqual(global('Game.Historial.valida({gana: "rojo", motivo: "triada", jugadas: [1]})'), true);
	assert.strictEqual(global('Game.Historial.valida({gana: "rojo", motivo: "abandono", jugadas: [1]})'), false);
	// importar: una partida real marcada como Nexos / Tríada entra con su motivo
	delete caja['trika.historial']; iaRival(true); global('Game.settings.SEED = 41'); ev('restart(true)'); jugar(true, 60000);
	const d = JSON.parse(JSON.stringify(leer())), p = d.partidas[0];
	const archivo = {jugador: 'OTRA', reglas: d.reglas, partidas: [Object.assign({}, p, {id: 'n1', motivo: 'nexos'}), Object.assign({}, p, {id: 't1', motivo: 'triada'}), Object.assign({}, p, {id: 'x1', motivo: 'inventado<b>'})]};
	sb.__t = [JSON.stringify(archivo)]; global('Game.EstadisticasUI.sumar(__t)');
	const q = leer().partidas; assert.deepStrictEqual([q.some(x => x.id === 'n1' && x.motivo === 'nexos'), q.some(x => x.id === 't1' && x.motivo === 'triada')], [true, true]);
	global('Game.EstadisticasUI.filtro.modo = ""'); const h = global('Game.EstadisticasUI.html()');
	assert.ok(/Conquista de Nexos/.test(h) && /Tríada perfecta/.test(h), 'la pantalla los nombra'); assert.ok(/data-filtro="motivo"/.test(h) && /Nexos o Tríada/.test(h), 'filtro de final');
	global('Game.EstadisticasUI.filtro.motivo = "nexos"'); const hn = global('Game.EstadisticasUI.html()'); assert.ok(/Conquista de Nexos/.test(hn) && !/Tríada perfecta<\/td>/.test(hn), 'el filtro deja solo Nexos');
	global('Game.EstadisticasUI.filtro.motivo = ""; Game.EstadisticasUI.filtro.modo = "personas"');
});
prueba('se anotan los multiplicadores, ¡PRIMER GOLPE! y ¡UMBRAL! (en la exhumación, no en la colocación anterior)', () => {
	global('Game.Historial.empezar(Game.instance.getState(), "cpu")');
	global('__s = {phase: "turn", first: true, turn: true, player: {life: 20, mana: 9}, opponent: {life: 20, mana: 9}, history: []}');
	global('Engine.__o = [Engine.isOver, Engine.life]; Engine.isOver = function() { return false; }; Engine.life = function() { return 20; }');
	global('Game.Historial.anotar(__s, {type: "play", position: 3}, [{type: "primerGolpe", jugador: true, danio: 1}, {type: "bonus", tipo: "SUPER", jugador: true, cantidad: 2}, {type: "bonus", tipo: "FURIA", jugador: false, cantidad: 4}, {type: "multiplicador", jugador: true, tipos: ["RESILIENCIA", "ULTRA"], extra: 4}], {turno: true, carta: 5})');
	global('Game.Historial.anotar(__s, {type: "exhume"}, [{type: "bonus", tipo: "EXHUMAR", jugador: true, cantidad: 3}, {type: "bonus", tipo: "UMBRAL", jugador: true, cantidad: 1}], {turno: true, carta: 6})');
	const x = JSON.parse(JSON.stringify(global('Game.Historial.actual.jugadas')));
	global('Engine.isOver = Engine.__o[0]; Engine.life = Engine.__o[1]; Game.Historial.actual = null');
	assert.deepStrictEqual(x.map(y => y.bon), [{PRIMER_GOLPE: 1, SUPER: 2, RESILIENCIA: 2, ULTRA: 2}, {UMBRAL: 1}]);
});
console.log('historial: ' + ok + ' pruebas correctas, ' + mal + ' fallidas');
process.exit(mal ? 1 : 0);
