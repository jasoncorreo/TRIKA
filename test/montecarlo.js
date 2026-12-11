// IA MONTECARLO (27-nov-2026): registro de sus primeras jugadas y tiempo por jugada. Juega N partidas MONTECARLO contra BALANCED
// (alterna quién es azul), comprueba que la repetición por semilla no da ninguna acción inválida y escribe el registro
// (las LOG_MOVES primeras jugadas de la IA en cada partida: candidatas, media de sus simulaciones, elegida, ms) en
// test/resultados/montecarlo_log.json. El % de victorias con IC se mide con palancas: `npm run palancas -- --config BASE --ia MONTECARLO,BALANCED`.
// Uso: node test/montecarlo.js [N=2] [semilla=500]
'use strict';
const fs = require('fs'), path = require('path');
const t = require('./motor.js')();
const {jugarPartida, crearPartida} = require('./partida_ia.js');
const E = t.Engine, MC = t.AI_STYLES.MONTECARLO;
const n = +process.argv[2] || 2, semilla = +process.argv[3] || 500, partidas = [];
let gana = 0, ms = [];
for (let g = 1; g <= n; g++) {
	const s = crearPartida(t, semilla + g), azul = g % 2 ? 'MONTECARLO' : 'BALANCED', inst = [];
	t.AI_STYLES.MONTECARLO = function(h, b, e) { const a = new MC(h, b, e); inst.push(a); return a; };
	jugarPartida(t, s, azul, azul === 'MONTECARLO' ? 'BALANCED' : 'MONTECARLO');
	t.AI_STYLES.MONTECARLO = MC;
	const w = E.winner(s), mcAzul = azul === 'MONTECARLO';
	if (w !== 0 && (w > 0) === mcAzul) gana++;
	const q = E.createGame({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS});
	for (const h of s.history) if (E.apply(q, h).events.some(e => e.type === 'invalid')) { console.log('FALLA: acción inválida en la partida ' + g); process.exit(1); }
	const log = inst[0].log; ms.push(...log.map(l => l.ms));
	partidas.push({semilla: s.seed, montecarloEs: mcAzul ? 'azul' : 'rojo', inicia: (s.first === E.PLAYER) === mcAzul, gana: w !== 0 && (w > 0) === mcAzul, jugadas: log});
}
const media = ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length);
console.log(`MONTECARLO (K ${MC.prototype.K}, R ${MC.prototype.R}, profundidad ${MC.prototype.DEPTH}) contra BALANCED: ${n} partidas, gana ${gana}; ${media.toFixed(0)} ms por jugada de media (${ms.length} jugadas registradas)`);
const dir = path.join(__dirname, 'resultados'); fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 'montecarlo_log.json'), JSON.stringify({K: MC.prototype.K, R: MC.prototype.R, profundidad: MC.prototype.DEPTH, msMedio: media, partidas}, null, 1));
console.log('JSON: test/resultados/montecarlo_log.json');
