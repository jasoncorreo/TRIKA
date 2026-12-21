// Repeticiones guardadas (21-dic-2026): cada partida de test/fixtures/repeticiones_211226.json se grabó con el motor ANTERIOR al cambio de mazo (>= 33 cartas)
// y mano (sin límite): con las reglas que trae cada una (MAX_HAND 14, sin MIN_DECK_CARDS) Engine.replay debe dar exactamente el mismo estado final.
// Uso: node test/prueba_repeticiones.js   (también forma parte de npm test)
const fs = require('fs'), path = require('path');
const t = require('./motor.js')();
const E = t.Engine, cat = t.Game.CARTAS;
const datos = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'repeticiones_211226.json'), 'utf8'));
const resumen = s => [E.winner(s), s.loseReason, s.player.life, s.opponent.life, s.player.mana, s.opponent.mana, s.player.hand.length, s.opponent.hand.length,
	s.player.deck.length, s.opponent.deck.length, s.history.length, JSON.stringify(s.board.map(c => c ? c.id + ':' + c.owner : 0))].join('|');
let ok = 0, fallas = 0;
datos.partidas.forEach((p, i) => {
	try {
		const s = E.replay({rules: p.reglas, seed: p.semilla, catalog: cat}, p.hist).state, r = resumen(s);
		if (r !== p.final) throw new Error('esperado ' + p.final + ', obtenido ' + r);
		ok++;
	} catch (e) { fallas++; console.log('FALLA: repetición ' + i + ' (' + p.azul + ' contra ' + p.rojo + ', semilla ' + p.semilla + '): ' + e.message); }
});
console.log('Repeticiones guardadas (versión ' + datos.version + '): ' + ok + ' correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
