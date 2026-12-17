// GUARDADO CENTRAL (js/juego/central.js) contra el código real del servidor (tools/servidor/Codigo.gs) con hojas simuladas, y las medidas de
// equilibrio comparadas con la partida repetida por el motor. Uso: node test/prueba_central.js
'use strict';
const assert = require('assert'), path = require('path'), crear = require('./servidor_central.js');
let ok = 0, mal = 0;
const prueba = async (n, f) => { try { await f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } };
const s = crear(), red = {caida: false, peticiones: []}, J = x => JSON.parse(JSON.stringify(x));

/** Un navegador con el juego entero, su propio almacenamiento y los temporizadores a mano (`reloj`). */
function navegador() {
	const n = require('./entorno.js')(path.join(__dirname, '..')), caja = {}, reloj = [];
	n.sb.window.localStorage = {getItem: k => k in caja ? caja[k] : null, setItem: (k, v) => { caja[k] = String(v); }, removeItem: k => { delete caja[k]; }};
	n.sb.fetch = (url, op) => {
		red.peticiones.push(JSON.parse(op.body));
		return red.caida ? Promise.reject(new Error('sin red')) : Promise.resolve({json: () => Promise.resolve().then(() => JSON.parse(red.html || s.post(op.body)))});
	};
	n.sb.Promise = Promise;
	n.sb.__g = n.game;
	n.global('Game.instance = __g; Game.VERSION = "161226.0000"; Game.settings.OPPONENT_AI = true; Game.START_AUCTION = true; Game.Central.URL = "https://hoja"');
	n.sb.setTimeout = (f, ms) => { if (ms < 30000 || /enviar/.test(f)) reloj.push({f, ms}); return reloj.length; };
	n.jugar = (semilla, f1) => {
		n.global('Game.settings.SEED = ' + semilla); n.ev('restart(true)');
		for (let i = 0; i < 60000 && !n.global('Engine.isOver(Game.instance.getState())'); i++) {
			n.game.update();
			if (n.game.getState().phase === 'auction') { n.game.resolveAuction([], [0]); continue; }
			if (i % 5 === 0 && n.ev('canAct()')) n.ev(f1 ? 'keyAuto()' : '(function() { var a = state.turn ? playerAI : opponentAI; aiUpdate(a, state.turn); if (a.nextCard) playCard(turnHand().indexOf(a.nextCard), a.nextPosition); })()');
		}
	};
	n.leer = () => J(n.global('Game.Historial.leer()'));
	n.caja = caja; n.reloj = reloj;
	n.enviar = async () => { n.global('Game.Central.enviar()'); for (let i = 0; i < 12; i++) await null; await new Promise(r => setImmediate(r)); };
	n.descargar = async clave => { n.sb.__c = clave; return J(await n.global('Game.Central.leer(__c)')); };
	return n;
}
const filas = () => s.hojas.TRIKA.filas.length - 1;

(async () => {
	const a = navegador(), b = navegador();
	await prueba('una partida terminada se programa sola, llega a la hoja sin apodos y aparece en las Estadísticas de otro navegador', async () => {
		a.reloj.length = 0; a.jugar(11);
		assert.ok(a.reloj.some(x => x.ms === 1500 && /enviar/.test(x.f)), 'se programa al terminar');
		const d = a.leer(); d.partidas[0].apodo = 'Persona Real'; d.partidas[0].apodoRival = 'Otra Persona'; a.caja['trika.historial'] = JSON.stringify(d);
		await a.enviar();
		assert.strictEqual(filas(), 1, s.estado.registro.join()); assert.ok(!/Persona/.test(JSON.stringify(s.hojas.TRIKA.filas) + JSON.stringify(red.peticiones)), 'sin apodos');
		assert.strictEqual(a.leer().partidas[0].sub, 1);
		const q = await b.descargar(s.clave), p = a.leer().partidas[0];
		assert.strictEqual(q.partidas.length, 1); assert.strictEqual(q.partidas[0].jugador, a.leer().jugador); assert.deepStrictEqual(q.partidas[0].jugadas, p.jugadas);
		b.sb.__p = q.partidas[0]; b.sb.__r = q.reglas; assert.strictEqual(b.global('Game.Historial.ganador(Game.Historial.reproducir(__p, __r, {catalog: Game.CARTAS}))'), p.gana, 'se puede repetir');
		b.global('Game.Central.leer("' + s.clave + '").then(function(d) { Game.EstadisticasUI.central = d; Game.EstadisticasUI.fuente = "central"; Game.EstadisticasUI.filtro.modo = ""; })');
		await new Promise(r => setImmediate(r));
		const h = b.global('Game.EstadisticasUI.html()');
		assert.ok(/Datos de todos los jugadores/.test(h) && /Descargar todo/.test(h) && !/data-es="borrar"/.test(h) && /Medidas de equilibrio/.test(h)); assert.strictEqual((h.match(/.{60}(NaN|undefined)/) || [''])[0], '');
	});
	await prueba('no se repite: ni al volver a enviar, ni si se perdió la respuesta', async () => {
		const n = red.peticiones.length; await a.enviar(); assert.strictEqual(red.peticiones.length, n, 'nada pendiente, nada que enviar');
		const d = a.leer(); delete d.partidas[0].sub; a.caja['trika.historial'] = JSON.stringify(d); await a.enviar();
		assert.strictEqual(filas(), 1); assert.strictEqual(a.leer().partidas[0].sub, 1);
	});
	await prueba('sin conexión queda en cola, se reintenta cada vez más tarde y se envía al volver; una respuesta que no es JSON cuenta como fallo', async () => {
		a.jugar(12); red.caida = true; a.reloj.length = 0; await a.enviar();
		assert.strictEqual(filas(), 1); assert.ok(!a.leer().partidas[1].sub); assert.strictEqual(a.reloj.pop().ms, 60000);
		red.caida = false; red.html = '<html>'; await a.enviar(); assert.strictEqual(a.reloj.pop().ms, 120000);
		red.html = null; s.estado.ocupado = true; await a.enviar(); s.estado.ocupado = false; assert.ok(!a.leer().partidas[1].sub);
		await a.enviar(); assert.strictEqual(filas(), 2); assert.strictEqual(a.leer().partidas[1].sub, 1); assert.strictEqual(a.global('Game.Central.fallos'), 0);
	});
	await prueba('las antiguas se suben en lotes; la copia del rival en red y las que no valen no se envían', async () => {
		const d = b.leer(), m = a.leer(), base = m.partidas[0]; delete base.sub; delete base.apodo; delete base.apodoRival;
		d.reglas = m.reglas; d.jugador = 'VIEJO';
		d.partidas = Array.from({length: 45}, (_, i) => Object.assign({}, base, {id: 'v' + i}));
		d.partidas.push(Object.assign({}, base, {id: 'r1', modo: 'red', rival: 'red', local: 'rojo', jugador: 'RIVAL'}), Object.assign({}, base, {id: 'mala', hist: undefined}));
		b.caja['trika.historial'] = JSON.stringify(d); red.peticiones.length = 0;
		for (let i = 0; i < 4; i++) await b.enviar();
		assert.deepStrictEqual(red.peticiones.map(x => x.partidas.length), [20, 20, 5]); assert.strictEqual(filas(), 47);
		const q = b.leer().partidas; assert.strictEqual(q.find(x => x.id === 'mala').sub, 2); assert.strictEqual(q.find(x => x.id === 'r1').sub, undefined);
		assert.strictEqual(s.hojas.TRIKA_REGLAS.filas.length - 1, 1, 'las reglas, una vez');
	});
	await prueba('en red llegan las dos copias y cuentan como una partida, cada jugador con sus tiempos', async () => {
		const g = require('../tools/historial.js').cargar().Estadisticas, base = a.leer().partidas[0], m = a.leer().reglas;
		const envia = (jugador, local) => JSON.parse(s.post(JSON.stringify({accion: 'guardar', reglas: m, partidas: [Object.assign({}, base, {id: 'red-ABCDE-1', modo: 'red', rival: 'red', local, jugador})]})));
		assert.strictEqual(envia('AA', 'azul').guardadas.length, 1); assert.strictEqual(envia('BB', 'rojo').guardadas.length, 1); assert.strictEqual(envia('BB', 'rojo').repetidas.length, 1);
		const u = g.unir((await a.descargar(s.clave)).partidas.filter(p => p.modo === 'red')); assert.strictEqual(u.length, 1); assert.strictEqual(u[0].medidos.join(), 'azul,rojo');
	});
	await prueba('la descarga va por páginas y exige la clave', async () => {
		const n = filas(); a.global('Game.Central.__p = Game.Central.pedir; Game.Central.pedir = function(d) { d.cuantas = 10; return Game.Central.__p(d); }');
		const q = await a.descargar(s.clave); a.global('Game.Central.pedir = Game.Central.__p'); assert.strictEqual(q.partidas.length, n);
		for (const c of ['', '1234', undefined]) await assert.rejects(Promise.resolve(a.descargar(c)), /clave/);
		a.sb.__t = [JSON.stringify(q)]; a.caja['trika.historial'] = ''; assert.ok(new RegExp('añadidas: ' + n).test(a.global('Game.EstadisticasUI.sumar(__t)')), 'lo descargado se puede abrir con «Añadir archivos»');
	});
	await prueba('el servidor rechaza lo que no cuadra: tamaño, formato, fórmulas, lotes grandes y demasiadas al día', async () => {
		const n = filas(), q = await a.descargar(s.clave), base = Object.assign({}, q.partidas[0], {id: 'x1'}), pide = (p, mas) => JSON.parse(s.post(JSON.stringify(Object.assign({accion: 'guardar', reglas: q.reglas, partidas: p}, mas))));
		for (const t of ['', '{', 'null', '[]', '{"accion":"borrar"}', '{"accion":"guardar"}', 'x'.repeat(600001)]) assert.strictEqual(JSON.parse(s.post(t)).ok, false, t.substring(0, 30));
		for (const m of [{version: '=1+1'}, {rival: '=HYPERLINK'}, {id: '<b>'}, {jugador: undefined}, {motivo: 'abandono'}, {gana: undefined}, {turnos: 'a'}, {jugadas: []}, {rg: 'otra'}, {azul: 'x'.repeat(46000)}])
			assert.strictEqual(pide([Object.assign({}, base, m)]).rechazadas.length, 1, JSON.stringify(m).substring(0, 40));
		assert.strictEqual(pide([null, 5]).rechazadas.length, 2); assert.strictEqual(pide(Array(21).fill(base)).ok, false);
		s.props.DIA = new Date().toISOString().substring(0, 10) + ' 5000'; assert.strictEqual(pide([base]).error, 'lleno'); s.props.DIA = '';
		assert.strictEqual(filas(), n, 'no se guardó nada');
		pide([Object.assign({}, base, {apodo: 'Ana', otro: 'cosa'})]); const ult = s.hojas.TRIKA.filas[n + 1]; assert.ok(!/Ana|cosa/.test(JSON.stringify(ult)), 'solo los campos conocidos');
	});
	await prueba('preparar no pisa una hoja que ya tiene otros datos', async () => {
		const x = crear(); x.hojas.TRIKA.filas.length = 0; x.hojas.TRIKA.filas.push(['mis', 'datos']);
		assert.throws(() => x.sb.preparar(), /otros datos/); assert.strictEqual(x.hojas.TRIKA.filas.join(), 'mis,datos');
	});
	await prueba('sin dirección, desde localhost o sin fetch no se envía nada y la pantalla no lo menciona', async () => {
		const n = red.peticiones.length;
		a.global('window.location = {hostname: "localhost"}'); assert.strictEqual(a.global('Game.Central.activo()'), false); a.global('Game.Central.forzar = true'); assert.strictEqual(a.global('Game.Central.activo()'), true);
		a.global('Game.Central.forzar = false; window.location = {hostname: "jasoncorreo.github.io"}'); assert.strictEqual(a.global('Game.Central.activo()'), true);
		a.global('Game.Central.URL = ""'); await a.enviar(); assert.strictEqual(red.peticiones.length, n); assert.ok(!/es-clave|de este equipo<\/span>/.test(a.global('Game.EstadisticasUI.fuente = "equipo"; Game.EstadisticasUI.html()')));
	});
	await prueba('medidas de equilibrio: salen igual de las jugadas anotadas que de repetir la partida con el motor', async () => {
		a.caja['trika.historial'] = ''; for (let x = 31; x < 45; x++) a.jugar(x, true);   // F1 también sacrifica y exhuma
		const d = a.leer(), E = require('../tools/historial.js').cargar().Estadisticas; d.partidas.forEach(p => p.jugadas.forEach(x => { if (x.por === 'f1') x.por = 'humano'; })); a.sb.__d = d;
		const m = J(a.global(`(function() {
			var r = {mana: [], sac: 0, exh: 0, max: 0, turnos: 0, seguidas: 0, res: 0};
			__d.partidas.forEach(function(p) {
				var s = Engine.createGame({rules: __d.reglas[p.rg], seed: p.semilla, catalog: Game.CARTAS, mazosIds: p.mazosIds}), sac = false, exh = false, racha = 0, res = false;
				Game.Historial.decodificar(p.hist).forEach(function(a) {
					var mio = s.phase !== "auction" && s.turn === Engine.PLAYER, r2 = Engine.apply(s, a), suma = 0, lin = false;
					if (r2.state) s = r2.state;
					if (!mio) return;
					if (a.type === "sacrifice") sac = true;
					if (a.type === "exhume") exh = true;
					if (a.type === "play") { r.turnos++; r.sac += sac ? 1 : 0; r.exh += exh ? 1 : 0; sac = exh = false; if (Engine.isOver(s)) r.mana.push(s.player.mana); }
					if (a.type === "resolve") {
						r2.events.forEach(function(e) { if (e.type === "bonus" && e.jugador === true) suma += e.cantidad; if (e.type === "multiplicador") { suma += e.extra; if (e.tipos.indexOf("RESILIENCIA") >= 0) res = true; } if (e.type === "lines") lin = true; });
						r.max = Math.max(r.max, suma); racha = lin ? racha + 1 : 0; if (racha > 1) r.seguidas++;
						r.mana.push(s.player.mana);
					}
				});
				if (res) r.res++;
			});
			return r;
		})()`));
		const r = E.calcular(d.partidas, () => null);
		assert.deepStrictEqual([r.turnosPersona, r.conSacrificio, r.conExhumar, r.mejor.valor, r.seguidas, r.resiliencia[1]], [m.turnos, m.sac, m.exh, m.max, m.seguidas, m.res]);
		assert.deepStrictEqual(r.manaFin.join(), m.mana.join()); assert.ok(m.turnos > 20 && m.sac > 0 && m.exh > 0 && m.max > 1 && m.res > 0, JSON.stringify(m));
		assert.strictEqual(r.modos.pruebas.minutos.length, 14); assert.strictEqual(Object.values(r.rachas).reduce((x, y) => x + y, 0), r.lados);
	});
	await prueba('medidas a mano: remontadas, líneas seguidas y maná por turno, solo de la persona', async () => {
		const E = require('../tools/historial.js').cargar().Estadisticas, j = (q, v, m, mas) => Object.assign({j: q, a: 'coloca', c: 1, p: 0, por: 'humano', ms: 1, v, m}, mas);
		const p = (gana, jugadas) => ({id: gana, modo: 'cpu', rival: 'X', local: 'azul', inicia: 'azul', gana, motivo: 'life', turnos: 4, segundos: 60, jugadas});
		const r = E.calcular([p('azul', [j('azul', [20, 20], [10, 1], {lin: 1}), j('rojo', [14, 19], [10, 1], {lin: 1}), {j: 'azul', a: 'sacrifica', c: 2, ms: 1, v: [14, 19], m: [15, 1]}, j('azul', [14, 10], [12, 1], {lin: 2, bon: {SUPER: 2, RESILIENCIA: 2, PRIMER_GOLPE: 9}})]),
			p('rojo', [j('azul', [20, 14], [4, 9]), j('rojo', [16, 14], [4, 50], {bon: {SUPER: 40}})])], () => null);
		assert.deepStrictEqual([r.turnosPersona, r.conSacrificio, r.manaFin.join(), r.manaTurno.map(x => x.join()).join('|'), r.mejor.valor, r.seguidas], [3, 1, '10,12,4', '10,4|12', 4, 1]);
		assert.deepStrictEqual([r.resiliencia, r.detras, r.rachaGana, r.rachas].map(x => JSON.stringify(x)), ['[1,1]', '[1,1]', '[1,1]', '{"0":1,"2":1}']);
	});
	console.log('central: ' + ok + ' pruebas correctas, ' + mal + ' fallidas');
	process.exit(mal ? 1 : 0);
})();
