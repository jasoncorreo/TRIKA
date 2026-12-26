// MEDICIÓN DE LOS RIVALES DE LA AVENTURA: cada uno, con su nivel, su manera de jugar (n.ia) y su mazo (Game.Aventura.mazoDe), contra una IA de su mismo nivel y sin
// estilo que lleva el mazo inicial. Cada semilla se juega dos veces con los colores cambiados y con subasta. Un estilo es justo si gana entre el 35 y el 65 %.
// Uso: node test/medir_rivales.js [--rivales milo,tam] [--partidas 200] [--sin-estilo] [--mazo-base] [--semilla 1] [--hilos 6]
//   --sin-estilo: solo su mazo; --mazo-base: el mazo de su set sin cambiar a su elemento. Los de nivel Leyenda se miden como Hechicero (su límite es de 3 s por jugada).
'use strict';
const {Worker, isMainThread, parentPort, workerData} = require('worker_threads'), path = require('path');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1] || '').indexOf('--') === 0 || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };

function carga() {
	const e = require('./entorno.js')(path.join(__dirname, '..')), G = e.global('Game'), M = require('./motor.js')(), E = M.Engine, crear = M.createAI;   // G: datos de la Aventura; M: motor solo, para jugar
	return {G, E, t: {Engine: E, Game: M.Game, createAI: (estilo, a, b, c) => { const p = String(estilo).split(':'), ia = crear(p[0], a, b, c); return p[1] ? G.Aventura.darEstilo(ia, G.NPCS[p[1]]) : ia; }}};
}
if (!isMainThread) {
	const {G, E, t} = carga(), {jugarPartida} = require('./partida_ia.js'), o = workerData;
	Object.keys(E.DEFAULT_RULES).forEach(k => { t.Game[k] = JSON.parse(JSON.stringify(E.DEFAULT_RULES[k])); });
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	parentPort.on('message', m => {
		if (!m) process.exit(0);
		const n = G.NPCS[m.npc], nivel = n.rango === 'LEYENDA' ? 'HECHICERO' : n.rango, suyo = o.mazoBase ? E.mazoHecho(G.CARTAS, n.mazo).map(c => c.id) : G.Aventura.mazoDe(n), mio = E.mazoHecho(G.CARTAS, G.ALBUM.INICIALES[0]).map(c => c.id);
		const r = {npc: m.npc, g: 0, p: 0, e: 0, turnos: 0, exh: 0, sac: 0};
		for (let lado = 0; lado < 2; lado++) {
			const s = E.createGame({rules: t.Game, seed: m.semilla, catalog: G.CARTAS, mazosIds: lado ? {player: suyo, opponent: mio} : {player: mio, opponent: suyo}}), yo = nivel + (o.sinEstilo ? '' : ':' + m.npc);
			const f = jugarPartida(t, s, lado ? yo : nivel, lado ? nivel : yo, {registro: true}), w = E.winner(f);   // > 0 gana el azul, < 0 el rojo; con lado 1 el rival es el azul
			if (w === 0) r.e++; else if ((w > 0) === (lado === 1)) r.g++; else r.p++;
			r.turnos += f.history ? f.history.filter(a => a.type === 'play').length / 2 : 0;
			r.exh += f.reg.exhumaciones[lado ? 0 : 1]; r.sac += f.reg.sacrificios[lado ? 0 : 1];
		}
		parentPort.postMessage(r);
	});
} else {
	const {G} = carga(), partidas = +arg('partidas', 200), sem = +arg('semilla', 1), lista = arg('rivales', '') ? String(arg('rivales')).split(',') : Object.keys(G.NPCS).filter(k => G.NPCS[k].mazo), cola = [], R = {}, t0 = Date.now();
	lista.forEach(k => { R[k] = {g: 0, p: 0, e: 0, turnos: 0, exh: 0, sac: 0}; for (let i = 0; i < partidas / 2; i++) cola.push({npc: k, semilla: sem + i}); });
	let vivos = 0;
	for (let h = 0; h < +arg('hilos', 6); h++) {
		const w = new Worker(__filename, {workerData: {sinEstilo: !!arg('sin-estilo', false), mazoBase: !!arg('mazo-base', false)}}), sigue = () => w.postMessage(cola.shift() || null); vivos++;
		w.on('message', r => { for (const k in r) if (k !== 'npc') R[r.npc][k] += r[k]; sigue(); });
		w.on('error', e => { console.log('FALLO', e.message); process.exitCode = 1; });
		w.on('exit', () => { if (--vivos) return; Object.keys(R).forEach(k => { const x = R[k], n = x.g + x.p + x.e, q = x.g / n, ic = 196 * Math.sqrt(q * (1 - q) / n); console.log(k.padEnd(22), G.NPCS[k].rango.padEnd(10), 'gana', (100 * q).toFixed(1).padStart(5) + ' % ±' + ic.toFixed(0), ' turnos', (x.turnos / n).toFixed(1), ' exhuma', (x.exh / n).toFixed(1), ' refina', (x.sac / n).toFixed(1)); }); console.log(partidas + ' partidas por rival, ' + Math.round((Date.now() - t0) / 1000) + ' s'); });
		sigue();
	}
}
