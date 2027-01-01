// Pruebas de reglas sobre el motor puro (js/motor/engine.js), sin navegador ni capa gráfica. Uso: node test/prueba_reglas.js
// La capa gráfica (teclas, ratón, mensajes) se prueba aparte en prueba_ui.js.
const cargar = require('./motor.js');
let ok = 0, fallas = 0;
/**
 * Reglas de bonos "antiguas": las de antes de los nuevos bonificadores (Plus, Super, Elemental de línea de un solo elemento
 * +1 y Combo de esos tres). Las pruebas escritas antes de los bonos (prueba) corren con ellas: así demuestran que con los
 * BONUS_* nuevos apagados el motor se comporta como antes. Las pruebas nuevas usan pruebaBonos (todo apagado, y cada
 * prueba enciende lo suyo con solo()) o pruebaDefecto (las reglas por defecto).
 */
const BONOS_NUEVOS = ['BONUS_ULTRA', 'BONUS_DOMINIO', 'BONUS_HUMILLACION', 'BONUS_NEXO', 'BONUS_FURIA', 'BONUS_EXHUMAR', 'BONUS_TEMPLANZA',
	'BONUS_TRIADA', 'BONUS_VINCULO', 'BONUS_ASEDIO', 'BONUS_RACHA', 'BONUS_UMBRAL', 'BONUS_RESILIENCIA'];
function reglasAntiguas(G) {
	for (const k of BONOS_NUEVOS) G[k] = false;
	G.FIRST_PLAYER_LINE_BONUS_DAMAGE = 0;   // ¡PRIMER GOLPE! (activa por defecto desde el 15-dic-2026): solo la usan pruebaDefecto y sus pruebas
	G.BONUS_PLUS = G.BONUS_SUPER = G.BONUS_ELEMENTAL = G.BONUS_COMBO = true;
	G.BONUS_ELEMENTAL_LEVELS = [0, 0, 1]; G.COMBO_COUNTS = ['PLUS', 'SUPER', 'ELEMENTAL']; G.COMBO_MAX = null;
	return G;
}
function todoApagado(G) {
	for (const k of BONOS_NUEVOS.concat(['BONUS_PLUS', 'BONUS_SUPER', 'BONUS_ELEMENTAL', 'BONUS_COMBO'])) G[k] = false;
	G.FIRST_PLAYER_LINE_BONUS_DAMAGE = 0;
	return G;
}
/** Enciende solo los bonos dados (nombres sin el prefijo BONUS_). */
function solo(t, ...bonos) { todoApagado(t.Game); for (const b of bonos) t.Game['BONUS_' + b] = true; return t; }
/** El bonificador de quien inicia (FIRST_PLAYER_CARD_BONUS) está apagado en todas las pruebas salvo en pruebaPrimero: `nuevo()` fija el turno del azul sin cambiar quién inició. */
/** Valores del sacrificio y de FURIA anteriores al experimento del 20-nov-2026 (sacrificio x2, FURIA floor(daño/2)): las pruebas los fijan salvo pruebaDefecto. */
function sacFuriaAntiguos(G) { G.SACRIFICE_MANA_MULTIPLIER = 2; G.FURIA_DAMAGE_PER_MANA = 2; G.EXHUMAR_VALUE = null; G.EXHUMAR_PER_TURN = 1; G.EXHUMAR_TRIGGERS = true; G.EMPTY_DECK_LOSS = false; G.EXHUMAR_LIFE_COST = 0; G.DOMINIO_MODE = 'attack'; }   // DOMINIO anterior al 24-nov-2026: capturar CON tu lado A   // + Exhumar sin coste de vida (antes del 24-nov-2026)   // + EXHUMAR anterior al 23-nov-2026 (coste, 1 por turno, activa el 2)
function correr(nombre, fn, preparar, conBonusPrimero, conProteccion, conDistancia, conSacrificioRezagado, conDefectos) {
	const t = cargar(); preparar(t.Game);
	if (!conDefectos) { sacFuriaAntiguos(t.Game); t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; }   // PROTECCIÓN EN SOLITARIO (20-nov-2026, activa por defecto): las pruebas anteriores la apagan; pruebaSolitario la enciende
	t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = !!conSacrificioRezagado;   // (18-nov-2026; apagada por defecto desde el 20-nov-2026) el ×2 solo para quien tiene menos vida: solo pruebaRezagado la enciende
	if (!conBonusPrimero) t.Game.FIRST_PLAYER_CARD_BONUS = 0;
	if (!conProteccion) t.Game.FIRST_CARD_PROTECTED = false;   // FIRST_CARD_PROTECTED está apagada por defecto (13-nov-2026); solo pruebaProtegida la enciende
	if (!conDistancia) t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 0;   // la regla de colocación D (manhattan 2) está activa por defecto: se apaga salvo en pruebaDefecto (y las pruebas de la opción D la fijan ellas mismas)
	try { fn(t); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
function prueba(nombre, fn) { correr(nombre, fn, reglasAntiguas); }
function pruebaBonos(nombre, fn) { correr(nombre, fn, todoApagado); }
function pruebaDefecto(nombre, fn) { correr(nombre, fn, () => {}, false, false, true, false, true); }
/** Reglas antiguas (como `prueba`) pero con SACRIFICE_DOUBLE_ONLY_TRAILING encendida (su valor por defecto). */
function pruebaRezagado(nombre, fn) { correr(nombre, fn, reglasAntiguas, false, false, false, true); }
/** Bonos apagados, FIRST_CARD_PROTECTED encendida explícitamente (palanca no usada por defecto; D apagada). */
function pruebaProtegida(nombre, fn) { correr(nombre, fn, G => { todoApagado(G); G.FIRST_CARD_PROTECTED = true; }, false, true); }
/** Reglas de bonos apagadas, pero CON el bonificador de quien inicia, que desde el 13-nov-2026 está retirado por defecto (FIRST_PLAYER_CARD_BONUS 0): aquí se ACTIVA explícitamente (+1, modo first_card, tope 10); el azul inicia. */
function pruebaPrimero(nombre, fn) {
	const t = cargar(); todoApagado(t.Game); t.Game.FIRST_CARD_PROTECTED = false; t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 0; t.Game.FIRST_PLAYER_CARD_BONUS = 1; t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = false; t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; sacFuriaAntiguos(t.Game);
	const nuevo0 = t.nuevo; t.nuevo = o => { const s = nuevo0(o); s.first = P; return s; };
	try { fn(t); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
/** Igual que pruebaPrimero pero con el modo de ayer (12-nov-2026): FIRST_PLAYER_CARD_BONUS_MODE "all_cards_attack" (todas las cartas de quien inicia, solo al atacar). */
function pruebaAyer(nombre, fn) {
	const t = cargar(); todoApagado(t.Game); t.Game.FIRST_CARD_PROTECTED = false; t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 0; t.Game.FIRST_PLAYER_CARD_BONUS = 1; t.Game.FIRST_PLAYER_CARD_BONUS_MODE = 'all_cards_attack'; t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = false; t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; sacFuriaAntiguos(t.Game);
	const nuevo0 = t.nuevo; t.nuevo = o => { const s = nuevo0(o); s.first = P; return s; };
	try { fn(t); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
/** La prueba corre en el modo nuevo ("first_card") y en el de ayer ("all_cards_attack"): vale en los dos. */
function ambos(nombre, fn) { pruebaPrimero(nombre + ' [first_card]', fn); pruebaAyer(nombre + ' [all_cards_attack]', fn); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const P = true, O = false;
const has = (ev, type) => ev.some(e => e.type === type);
const ultimo = ev => ev[ev.length - 1];
/** Termina el turno en una prueba como si el jugador ya hubiera colocado y resuelto su carta. */
const pasar = (t, s) => { if (s.phase === 'turn') s.phase = 'resolved'; return t.Engine.apply(s, {type: 'endTurn'}); };

// ---------- maná ----------
prueba('fórmula del maná: parte entera de suma/4', t => {
	eq(t.Engine.manaCost([1,1,1,1]), 1);
	eq(t.Engine.manaCost([1,2,3,4]), 2);
	eq(t.Engine.manaCost([10,5,1,7]), 5);
	eq(t.Engine.manaCost([10,10,10,10]), 10);
	eq(t.Engine.manaCost([2,1,1,1]), 1);
});
prueba('el maná del archivo del mazo se ignora: se calcula de los valores', t => {
	eq(t.Engine.makeCard({id: 1, ranks: [1,2,3,4], mana: 9, element: 'NEUTRAL'}).mana, 2);
	eq(t.decks.player.concat(t.decks.opponent).every(c => c.mana === undefined), true, 'deck1/deck2 sin "mana"');
	eq(t.decks.player.concat(t.decks.opponent).every(c => t.Engine.manaCost(c.ranks) >= 1), true, 'todas cuestan al menos 1');
});
prueba('variante cobro al final: al colocar todavía no se cobra; al resolver, maná negativo y pierde', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.mano(s, P, [4,4,4,4]); s.player.mana = 1;
	const ev = t.Engine.apply(s, {type: 'play', index: 0, position: 5}).events;
	eq(has(ev, 'place'), true); eq(s.player.mana, 1, 'no se cobra al colocar');
	const ev2 = t.Engine.apply(s, {type: 'resolve'}).events;
	eq(s.player.mana, -3); eq(s.loser, P); eq(t.Engine.winner(s), -1); eq(t.Engine.isOver(s), true); eq(has(ev2, 'gameOver'), true);
});
prueba('variante cobro al final: quedar exactamente en 0 sin ganar pierde', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.mano(s, P, [2,2,2,2]);
	t.jugar(s, P, 5, 2);
	eq(s.player.mana, 0); eq(s.loser, P);
});
prueba('variante cobro al final: con maná justo (queda en 0) y una línea que dejaría al rival en 0, PIERDE', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); s.player.damage = 19; t.mano(s, P, [3,3,3,3]);
	t.jugar(s, P, 2, 3);
	eq(s.player.mana, 0); eq(s.loser, P); eq(t.Engine.winner(s), -1, 'pierde'); eq(s.loseReason, 'mana');
});
prueba('variante cobro al final: con maná negativo nunca se gana', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); s.player.damage = 19; t.mano(s, P, [4,4,4,4]);
	t.jugar(s, P, 2, 1);
	eq(s.player.mana, -3); eq(t.Engine.winner(s), -1);
});
prueba('variante cobro al final: línea ganadora cuyo combo deja 1 de maná, GANA', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); s.player.damage = 18; t.mano(s, P, [4,4,4,4]);
	t.jugar(s, P, 2, 4);
	eq(s.player.mana, 1); eq(s.loser, undefined); eq(t.Engine.winner(s), 1);
});
prueba('variante cobro al final: el combo salva (queda en 0, el Plus da +1 y sigue)', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); t.mano(s, P, [4,4,4,4]);
	t.jugar(s, P, 2, 4);
	eq(s.player.mana, 1); eq(s.player.damage, 4); eq(s.loser, undefined); eq(t.Engine.isOver(s), false);
});
prueba('variante cobro al final: si el combo no alcanza, pierde (la línea sí hizo daño)', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); t.mano(s, P, [4,4,4,4]);
	t.jugar(s, P, 2, 2);
	eq(s.player.mana, -1); eq(s.player.damage, 4); eq(s.loser, P);
});
prueba('pagar primero: carta más cara que el maná se juega, maná negativo y pierde', t => {
	const s = t.nuevo(); t.mano(s, P, [4,4,4,4]); s.player.mana = 1;
	const ev = t.Engine.apply(s, {type: 'play', index: 0, position: 5}).events;
	eq(has(ev, 'place'), true); eq(s.player.mana, -3); eq(s.loser, P); eq(t.Engine.winner(s), -1); eq(t.Engine.isOver(s), true);
	eq(has(ev, 'gameOver'), true, 'evento de fin de partida');
});
prueba('pagar primero: quedar exactamente en 0 pierde, aunque la carta forme línea', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [3,3,3,3]);
	t.jugar(s, P, 2, 3);
	eq(s.player.mana, 0); eq(s.loser, P); eq(s.player.damage, 0, 'la línea no cuenta');
});
prueba('pagar primero: el combo no salva a quien se quedó sin maná', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); t.mano(s, P, [4,4,4,4]);
	t.jugar(s, P, 2, 4);
	eq(s.player.mana, 0); eq(s.loser, P);
});
prueba('pagar primero (regla vigente): la línea ganadora de quien se quedó sin maná no cuenta', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); s.player.damage = 19; t.mano(s, P, [4,4,4,4]);
	const r = t.jugar(s, P, 2, 3);
	eq(s.player.mana, -1); eq(s.player.damage, 19, 'no suma'); eq(s.board.filter(Boolean).length, 3); eq(t.Engine.winner(s), -1);
	eq(has(r.events, 'capture') || has(r.events, 'lines'), false, 'la jugada no se resuelve');
});
prueba('variante cobro al final: la IA cuenta el combo para no quedar en 0', t => {
	t.Game.MANA_CHARGE = 'end';
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); s.player.hand.length = 0; t.mano(s, P, [4,4,4,4]);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 4, 20, 50);
	eq(ai.nextPosition, 2);
});
prueba('con maná suficiente la línea sí cuenta', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]);
	const r = t.jugar(s, P, 2, 5);
	eq(s.player.damage, 3); eq(s.player.mana, 4); eq(s.loser, undefined); eq(has(r.events, 'lines'), true);
});

// ---------- tablero lleno ----------
// 4x4 sin líneas de 3 para ningún color (filas, columnas y diagonales): A A B B / B B A A / A A B B / B B A A
const PATRON = [P,P,O,O, O,O,P,P, P,P,O,O, O,O,P,P];
function llenar(t, s, n) { for (let i = 0; i < (n === undefined ? 16 : n); i++) t.poner(s, i, PATRON[i]); }
/** Resuelve el tablero como si se acabara de colocar la carta de la casilla `pos` (sin capturas). */
function resolverCon(t, s, pos) {
	s.lastPlay = {card: s.board[pos], position: pos, captured: []}; s.phase = 'placed'; s.pendingCost = undefined;
	return t.Engine.apply(s, {type: 'resolve'}).events;
}
prueba('el patrón de prueba no tiene líneas', t => {
	const s = t.nuevo(); llenar(t, s);
	eq(t.Engine.findLines(s.board, P, t.Game).length + t.Engine.findLines(s.board, O, t.Game).length, 0);
});
prueba('tablero lleno sin líneas: 1 punto por carta a cada uno, tablero vacío, cartas al cementerio', t => {
	const s = t.nuevo(); llenar(t, s); const antes = s.elements;   // 8 y 8: en 4x4 todo tablero lleno sin líneas es 8 a 8
	const ev = resolverCon(t, s, 0);
	eq(s.player.damage, 8); eq(s.opponent.damage, 8); eq(s.board.filter(Boolean).length, 0);
	eq(s.player.graveyard.length + s.opponent.graveyard.length, 16); eq(s.elements === antes, true, 'mismo arreglo de elementos');
	eq(s.fullBoardCount, 1); eq(t.Engine.isOver(s), false, 'la partida sigue'); eq(has(ev, 'fullBoard'), true); eq(has(ev, 'elements'), true);
});
prueba('tablero lleno: después juega el siguiente jugador normalmente', t => {
	const s = t.nuevo(); llenar(t, s, 15); t.mano(s, P, [1,1,1,1]); s.player.mana = 10;
	t.Engine.playTurn(s, 0, 15);
	eq(s.turn, O, 'turno del oponente'); eq(t.Engine.isOver(s), false); eq(s.phase, 'turn');
});
prueba('tablero lleno: si los dos llegan a 20 a la vez es empate', t => {
	const s = t.nuevo(); llenar(t, s); s.player.damage = 15; s.opponent.damage = 12;
	resolverCon(t, s, 0);
	eq(s.player.damage, 23); eq(s.opponent.damage, 20); eq(t.Engine.isOver(s), true); eq(t.Engine.winner(s), 0, 'empate aunque uno tenga más');
});
prueba('tablero lleno: si solo uno llega a 20, gana ese', t => {
	const s = t.nuevo(); llenar(t, s); s.player.damage = 12; s.opponent.damage = 11;
	resolverCon(t, s, 0);
	eq(t.Engine.isOver(s), true); eq(t.Engine.winner(s) > 0, true);
});
prueba('si el tablero se llena con una línea, solo se retira la línea', t => {
	const s = t.nuevo(); const pat = PATRON.slice(); pat[3] = P; pat[15] = P; for (let i = 0; i < 16; i++) t.poner(s, i, pat[i]);
	const lineas = t.Engine.findLines(s.board, P, t.Game).length;
	resolverCon(t, s, 3);
	eq(lineas > 0, true, 'hay línea'); eq(s.opponent.damage, 0); eq(s.fullBoardCount, 0); eq(s.board.filter(Boolean).length, 16 - s.player.damage);
});

// ---------- cementerio ----------
prueba('las cartas de una línea van al cementerio del jugador de cuya mano salieron', t => {
	const s = t.nuevo(); t.poner(s, 0, P); const c = t.poner(s, 1, P); c.deckOwner = O;   // capturada al oponente
	t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 2, 10);
	eq(s.player.graveyard.length, 2); eq(s.opponent.graveyard.length, 1); eq(t.Engine.zone(s, O, 'graveyard').length, 1);
});
prueba('robar marca de qué mano salió la carta', t => {
	const s = t.nuevo();
	eq(s.player.hand.every(c => c.deckOwner === P) && s.opponent.hand.every(c => c.deckOwner === O), true);
});

// ---------- otros ----------
prueba('carta extra: una por turno, no termina el turno, no supera el máximo de la mano (MAX_HAND 14, solo en Pruebas)', t => {
	t.Game.MAX_HAND = 14; const s = t.nuevo(); const n = s.player.hand.length, pila = s.player.deck.length;
	const a = ultimo(t.Engine.apply(s, {type: 'drawExtra'}).events).type, b = ultimo(t.Engine.apply(s, {type: 'drawExtra'}).events).type;
	eq(a, 'draw'); eq(b, 'invalid', 'la segunda se rechaza'); eq(s.player.hand.length - n, 1); eq(pila - s.player.deck.length, 1); eq(s.turn, P);
	s.extraDraws = 0; while (s.player.hand.length < t.Game.MAX_HAND) s.player.hand.push(s.player.deck.pop());
	eq(t.Engine.canDrawExtra(s), false, 'con la mano llena no');
});
prueba('IA: no llena el tablero si eso le da la victoria al rival', t => {
	// falta una casilla (15); llenarla con una carta débil le da 8 puntos al oponente, que tiene 15 -> ganaría.
	const s = t.nuevo(); llenar(t, s, 15); s.opponent.damage = 15; const c = t.mano(s, P, [1,1,1,1]);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 15, 20, 20, 50);
	const f = ai.features(c, 15);
	eq(f.oppPoints, 8); eq(f.loseNow, true);
});

// ---------- combos de maná ----------
const combo = ev => (ev.find(e => e.type === 'combo') || {combo: {plus: 0, capture: 0, elemental: 0, multiple: 0, total: 0}}).combo;
prueba('combo: línea normal de 3 no da maná', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]);
	eq(t.jugar(s, P, 2, 10).gain, 0); eq(s.player.damage, 3);
});
prueba('combo: Línea Plus (línea de 4) da +1', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); t.mano(s, P, [1,1,1,1]);
	const r = t.jugar(s, P, 2, 10);
	eq(r.gain, 1); eq(s.player.damage, 4); eq(combo(r.events).plus, 1);
});
prueba('combo: captura de 1 carta no da maná; de 2 da +1 aunque no haya línea', t => {
	const s = t.nuevo(); t.poner(s, 1, O); t.mano(s, P, [10,10,10,10]);
	eq(t.jugar(s, P, 0, 30).gain, 0);
	const s2 = t.nuevo(); t.poner(s2, 1, O); t.poner(s2, 4, O); t.mano(s2, P, [10,10,10,10]);
	const r = t.jugar(s2, P, 0, 30);
	eq(r.gain, 1); eq(s2.player.damage, 0, 'sin línea'); eq(r.events.filter(e => e.type === 'capture').length, 2);
});
prueba('combo: captura de 3 cartas da +2 (y forma una línea normal)', t => {
	const s = t.nuevo(); t.poner(s, 1, O); t.poner(s, 4, O); t.poner(s, 6, O); t.mano(s, P, [10,10,10,10]);
	eq(t.jugar(s, P, 5, 30).gain, 2); eq(s.player.damage, 3);
});
prueba('combo: línea elemental de 3 da +1', t => {
	const s = t.nuevo(); t.poner(s, 0, P, null, 'FUEGO'); t.poner(s, 1, P, null, 'FUEGO'); t.mano(s, P, [1,1,1,1], 'FUEGO');
	const r = t.jugar(s, P, 2, 10);
	eq(r.gain, 1); eq(combo(r.events).elemental, 1);
});
prueba('combo: línea con elementos distintos o neutrales no es elemental', t => {
	const s = t.nuevo(); t.poner(s, 0, P, null, 'FUEGO'); t.poner(s, 1, P, null, 'AGUA'); t.mano(s, P, [1,1,1,1], 'FUEGO');
	eq(t.jugar(s, P, 2, 10).gain, 0);
	const s2 = t.nuevo(); t.poner(s2, 0, P); t.poner(s2, 1, P); t.mano(s2, P, [1,1,1,1]);
	eq(t.jugar(s2, P, 2, 10).gain, 0);
});
prueba('combo: dos líneas que comparten una carta (5 cartas) dan Línea Plus +2', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 6, P); t.poner(s, 10, P); t.mano(s, P, [1,1,1,1]);
	const r = t.jugar(s, P, 2, 10);
	eq(r.gain, 2); eq(combo(r.events).plus, 2); eq(s.player.damage, 5, 'la carta compartida cuenta una vez');
});
prueba('combo: dos líneas, una elemental: Plus +2, Elemental +1, Combo +1', t => {
	const s = t.nuevo(); t.poner(s, 0, P, null, 'FUEGO'); t.poner(s, 1, P, null, 'FUEGO'); t.poner(s, 6, P, null, 'AGUA'); t.poner(s, 10, P, null, 'HIELO');
	t.mano(s, P, [1,1,1,1], 'FUEGO');
	const r = t.jugar(s, P, 2, 10); const c = combo(r.events);
	eq(r.gain, 4); eq(c.plus, 2); eq(c.elemental, 1); eq(c.multiple, 1);
});
prueba('combo: Línea Plus con captura múltiple: Plus +1, Captura +1, Combo +1', t => {
	// fila 0 de 4 cartas: la carta en 2 voltea a 1 (izquierda) y a 6 (abajo)
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, O); t.poner(s, 3, P); t.poner(s, 6, O); t.mano(s, P, [10,10,10,10]);
	const r = t.jugar(s, P, 2, 30); const c = combo(r.events);
	eq(r.gain, 3); eq(s.player.damage, 4); eq(c.plus, 1); eq(c.capture, 1); eq(c.multiple, 1);
});
prueba('combo: captura de 2 que forma una línea de 3 da +1 (Super!)', t => {
	const s = t.nuevo(); t.poner(s, 0, O); t.poner(s, 2, O); t.mano(s, P, [10,10,10,10]);
	const r = t.jugar(s, P, 1, 30);
	eq(r.gain, 1); eq(s.player.damage, 3); eq(combo(r.events).capture, 1); eq(has(r.events, 'lines'), true);
});
prueba('combo: una cruz de 9 cartas da Línea Plus +6', t => {
	// fila 1 (4 cartas) + columna 1 (4) + diagonal 2-5-8 (3), todas pasan por la casilla 5: 9 cartas distintas
	const r = t.Engine.comboMana([[4,5,6,7], [1,5,9,13], [2,5,8]], 0, () => t.Engine.NEUTRAL, t.Game);
	eq(r.removed, 9); eq(r.plus, 6); eq(r.multiple, 0); eq(r.total, 6);
});
prueba('combo: el maná va a quien juega (oponente)', t => {
	const s = t.nuevo(); t.poner(s, 0, O); t.poner(s, 1, O); t.poner(s, 3, O); t.mano(s, O, [1,1,1,1]); const pm = s.player.mana;
	const r = t.jugar(s, O, 2, 10);
	eq(r.gain, 1); eq(s.player.mana - pm, 0); eq(combo(r.events) && r.events.find(e => e.type === 'combo').owner, O);
});
prueba('combo: tablero lleno sin líneas no da bonus aunque haya capturas', t => {
	// otro tablero lleno sin líneas: P P O O / O O P P / P P O O / O P O P. La 9 (P) tiene dos vecinas P (8 y 13):
	// se ponen de O para que la carta de la 9 las capture (vuelven a P y sigue sin haber líneas); las otras dos empatan
	const PATRON2 = [P,P,O,O, O,O,P,P, P,P,O,O, O,P,O,P];
	const s = t.nuevo(); for (let i = 0; i < 16; i++) t.poner(s, i, PATRON2[i]);
	s.board[9].ranks = [10,10,10,10]; s.board[8].owner = O; s.board[13].owner = O;
	s.board[5].ranks = s.board[10].ranks = [10,10,10,10];
	const m = s.player.mana;
	const ev = resolverCon(t, s, 9);
	eq(ev.filter(e => e.type === 'capture').length, 2, 'hubo 2 capturas');
	eq(s.player.mana - m, 0); eq(s.fullBoardCount, 1); eq(has(ev, 'combo'), false); eq(has(ev, 'lines'), false);
});
prueba('IA: cuenta el maná de los combos', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); const c = t.mano(s, P, [1,1,1,1]);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 20, 20, 50);
	eq(ai.features(c, 2).manaGain, 1); eq(ai.nextPosition, 2);
});

// ---------- sacrificio, destierro y cementerio ----------
prueba('sacrificio del oponente: va a su destierro', t => {
	const s = t.nuevo(); s.turn = O; t.mano(s, O, [2,2,2,2]); const antes = s.opponent.mana;
	const ev = t.Engine.apply(s, {type: 'sacrifice', index: 0}).events;
	eq(s.opponent.mana - antes, 2 * t.Game.SACRIFICE_MANA_MULTIPLIER); eq(s.opponent.exile.length, 1); eq(s.player.exile.length, 0);
	eq(has(ev, 'sacrifice') && has(ev, 'exile'), true);
});
prueba('desterrar (habilidad): no da maná; desde mano, cementerio o mazo', t => {
	const s = t.nuevo(); const m0 = s.player.mana, pila = s.player.deck.length; t.mano(s, P, [3,3,3,3]);
	const mv = (from, i) => t.Engine.apply(s, {type: 'move', fromOwner: P, from: from, index: i, toOwner: P, to: 'exile'});
	mv('hand', 0); s.player.graveyard.push(t.carta([1,1,1,1])); mv('graveyard', 0); mv('deck', 0);
	eq(s.player.mana - m0, 0); eq(s.player.exile.length, 3); eq(s.player.graveyard.length, 0); eq(pila - s.player.deck.length, 1); eq(s.player.exile[0].exileReason, 'destierro');
});
prueba('desterrar la última carta de la mano en su turno: pierde por sin jugadas (no puede colocar, y el turno solo termina colocando)', t => {
	const s = t.nuevo(); s.player.hand.length = 0; t.mano(s, P, [1,1,1,1]);
	const ev = t.Engine.apply(s, {type: 'banish', index: 0}).events;
	eq(s.loser, P); eq(s.loseReason, 'moves', 'sin jugadas: sin cartas no puede colocar'); eq(t.Engine.isOver(s), true); eq(ultimo(ev).type, 'gameOver');
});
prueba('sacrificar todas las cartas de la mano: pierde en el acto por sin jugadas, no pasa el turno', t => {
	const s = t.nuevo(); s.player.hand.length = 0; t.mano(s, P, [1,1,1,1]); t.mano(s, P, [2,2,2,2]);
	t.Engine.apply(s, {type: 'sacrifice', index: 0});
	eq(s.loser, undefined, 'con una carta todavía puede jugar');
	const ev = t.Engine.apply(s, {type: 'sacrifice', index: 0}).events;
	eq(s.loser, P); eq(s.loseReason, 'moves', 'sin jugadas: sin cartas no puede colocar'); eq(t.Engine.winner(s), -1, 'gana el rival'); eq(ultimo(ev).type, 'gameOver');
	eq(s.turn, P, 'el turno no pasó al rival'); eq(s.player.mana, t.Game.START_MANA + 2 + 4, 'el maná del sacrificio sí se sumó');
	eq(ultimo(t.Engine.apply(s, {type: 'endTurn'}).events).type, 'invalid', 'ya no se puede terminar el turno');
});
prueba('el turno solo termina después de colocar una carta', t => {
	const s = t.nuevo(); s.turn = P;
	eq(ultimo(t.Engine.apply(s, {type: 'endTurn'}).events).reason, 'phase', 'sin colocar no se puede');
	eq(s.turn, P);
	t.Engine.apply(s, {type: 'play', index: 0, position: 0});
	eq(ultimo(t.Engine.apply(s, {type: 'endTurn'}).events).reason, 'phase', 'colocada pero sin resolver tampoco');
	t.Engine.apply(s, {type: 'resolve'}); t.Engine.apply(s, {type: 'endTurn'});
	eq(s.turn, O, 'colocada y resuelta: pasa al rival'); eq(t.Engine.mustPassTurn(s), false, 'ya no existe pasar el turno');
});
prueba('cementerio -> mano (habilidad), con el máximo de la mano (MAX_HAND 14)', t => {
	t.Game.MAX_HAND = 14; const s = t.nuevo(); s.player.graveyard.push(t.carta([1,1,1,1])); const n = s.player.hand.length;
	const a = ultimo(t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 0, toOwner: P, to: 'hand'}).events);
	eq(a.type !== 'invalid', true); eq(s.player.hand.length - n, 1); eq(s.player.graveyard.length, 0);
	while (s.player.hand.length < t.Game.MAX_HAND) s.player.hand.push(s.player.deck.pop()); s.player.graveyard.push(t.carta([1,1,1,1]));
	const b = ultimo(t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 0, toOwner: P, to: 'hand'}).events);
	eq(b.type, 'invalid', 'con la mano llena no'); eq(b.reason, 'full');
});
prueba('sacrificar desde el cementerio (habilidad): da su maná de sacrificio y va al destierro', t => {
	const s = t.nuevo(); s.player.graveyard.push(t.carta([6,6,6,6])); const m0 = s.player.mana;
	t.Engine.apply(s, {type: 'graveyardSacrifice', owner: P, index: 0});
	eq(s.player.mana - m0, 6 * t.Game.SACRIFICE_MANA_MULTIPLIER); eq(s.player.exile.length, 1); eq(s.player.graveyard.length, 0);
});
prueba('IA: cuenta el doble de maná al planear sacrificios', t => {
	// maná 2 y dos cartas de coste 3: sacrificando una (+6) puede jugar la otra
	const s = t.nuevo(); s.player.hand.length = 0; t.mano(s, P, [3,3,3,3]); t.mano(s, P, [3,3,3,3]);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 2, 20, 50);
	eq(ai.banish.length, 1); eq(ai.nextCard !== undefined, true);
});
prueba('reglas por defecto: mano sin límite (21-dic-2026), mínimo de mazo 33, elementos al 41 %, 20 de vida y de maná sin bonus para quien inicia, sacrificio x1 (20-nov-2026), pago al colocar', t => {
	const R = t.Engine.DEFAULT_RULES;
	eq(R.MAX_HAND, 0); eq(R.MIN_DECK_CARDS, 33); eq(R.MAX_DECK_MANA, 300); eq(R.ELEMENT_CHANCE, 0.4096); eq(R.START_LIFE, 20); eq(R.START_MANA, 20); eq(R.FIRST_PLAYER_EXTRA_MANA, 0); eq(R.FIRST_PLAYER_EXTRA_LIFE, 0); eq(R.SACRIFICE_MANA_MULTIPLIER, 1); eq(R.MANA_CHARGE, 'start'); eq(R.MANA_PER_TURN, 0);
});

// ---------- mazos, mover cartas, mano vacía ----------
prueba('cada jugador roba de su propio mazo (deck1 azul, deck2 rojo)', t => {
	const s = t.nuevo({crudo: true, decks: {player: t.decks.player, opponent: [{id: 7, name: 'Solo rojo', ranks: [2,2,2,2], element: 'NEUTRAL', level: 1}]}});
	eq(s.player.hand.every(c => c.name !== 'Solo rojo'), true, 'el azul no recibe cartas del mazo rojo'); eq(s.opponent.hand.length, 1, 'el rojo solo tenía 1 carta en su mazo');
	eq(s.opponent.hand[0].name, 'Solo rojo'); eq(s.opponent.deck.length, 0); eq(s.player.deck.length, t.decks.player.length - 7);
});
prueba('mover cartas: de la mano del rival a su cementerio y a su destierro', t => {
	const s = t.nuevo(); const o = s.opponent.hand.length, oc = s.opponent.graveyard.length;
	t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'hand', index: 'random', toOwner: O, to: 'graveyard'});
	const ev = t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'hand', index: 0, toOwner: O, to: 'exile'}).events;
	eq(o - s.opponent.hand.length, 2); eq(s.opponent.graveyard.length - oc, 1); eq(s.opponent.exile.length, 1);
	eq(ev.find(e => e.type === 'exile').reason, 'destierro'); eq(s.player.exile.length, 0);
});
prueba('mover cartas: del mazo del rival (la de arriba) a su cementerio', t => {
	const s = t.nuevo(); const arriba = s.opponent.deck[s.opponent.deck.length - 1], n = s.opponent.deck.length;
	const c = t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'deck', index: 'top', toOwner: O, to: 'graveyard'}).events.find(e => e.type === 'move').card;
	eq(c === arriba, true); eq(n - s.opponent.deck.length, 1); eq(s.opponent.graveyard[s.opponent.graveyard.length - 1] === c, true);
});
prueba('mover cartas: de la mano / cementerio / mazo del rival a tu mano: la carta pasa a ser tuya', t => {
	const s = t.nuevo(); const g = t.carta([1,1,1,1]); g.owner = g.deckOwner = g.originalOwner = O; s.opponent.graveyard.push(g);
	const n = s.player.hand.length;
	const mv = (from, i) => t.Engine.apply(s, {type: 'move', fromOwner: O, from: from, index: i, toOwner: P, to: 'hand'}).events.find(e => e.type === 'move').card;
	const cards = [mv('hand', 'random'), mv('graveyard', 'top'), mv('deck', 'top')];
	eq(s.player.hand.length - n, 3); eq(cards.every(x => x.owner === P && x.deckOwner === P), true, 'al salir del tablero irá a tu cementerio');
	eq(cards.every(x => x.originalOwner === O), true, 'recuerdan su dueño original');
});
prueba('mover cartas: tu cementerio a tu mazo (lugar al azar) y destierros propios', t => {
	const s = t.nuevo(); s.player.graveyard.push(t.carta([1,1,1,1])); const n = s.player.deck.length;
	const c = t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 'top', toOwner: P, to: 'deck'}).events.find(e => e.type === 'move').card;
	const enMazo = s.player.deck.indexOf(c) >= 0;
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'deck', index: 'top', toOwner: P, to: 'exile'});
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'hand', index: 'random', toOwner: P, to: 'graveyard'});
	eq(enMazo, true); eq(s.player.deck.length - n, 0); eq(s.player.graveyard.length, 1); eq(s.player.exile.length, 1);
});
prueba('mover cartas: el tablero no se toca, el destierro no devuelve cartas, la mano llena (MAX_HAND 14) no recibe', t => {
	t.Game.MAX_HAND = 14; const s = t.nuevo(); t.poner(s, 5, O); s.player.exile.push(t.carta([1,1,1,1]));
	const mv = (fo, from, i, to_, to) => ultimo(t.Engine.apply(s, {type: 'move', fromOwner: fo, from: from, index: i, toOwner: to_, to: to}).events).type;
	eq(mv(O, 'board', 5, P, 'hand'), 'invalid'); eq(mv(P, 'exile', 0, P, 'hand'), 'invalid'); eq(mv(P, 'hand', 0, P, 'board'), 'invalid');
	while (s.player.hand.length < t.Game.MAX_HAND) s.player.hand.push(s.player.deck.pop());
	eq(mv(O, 'hand', 0, P, 'hand'), 'invalid', 'mano llena'); eq(s.board[5] !== undefined, true);
});
prueba('mano vacía del RIVAL (una habilidad se la quitó en tu turno): no pierde; al empezar su turno roba y sigue', t => {
	const s = t.nuevo(); s.opponent.hand.length = 1; s.turn = P;
	t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'hand', index: 0, toOwner: P, to: 'hand'});
	const antes = s.loser; s.opponent.turns = 0;
	pasar(t, s);
	eq(antes, undefined, 'quitarle la última carta no lo hace perder'); eq(s.loser, undefined); eq(s.opponent.hand.length, 1, 'roba una'); eq(s.turn, O);
});
prueba('sin cartas en la mano y sin cartas en el mazo: pierde al empezar su turno', t => {
	const s = t.nuevo(); s.opponent.hand.length = 0; s.opponent.deck.length = 0; s.turn = P;
	const ev = pasar(t, s).events;
	eq(s.loser, O); eq(s.loseReason, 'moves', 'sin jugadas'); eq(t.Engine.winner(s), 1); eq(ultimo(ev).type, 'gameOver');
});
prueba('mano vacía a mitad de su turno por una habilidad: pierde (aunque le quede la carta extra en el mazo)', t => {
	const s = t.nuevo(); s.player.hand.length = 1; s.turn = P;
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'hand', index: 0, toOwner: P, to: 'graveyard'});
	eq(s.loser, P); eq(s.loseReason, 'moves', 'sin jugadas: sin cartas no puede colocar'); eq(s.turn, P, 'no pasa al rival');
	eq(t.Engine.canDrawExtra(s), false, 'la partida terminó: ya no puede tomar la carta extra');
});
prueba('carta robada: es tuya hasta el final de la partida (tu cementerio); recuerda a su dueño', t => {
	const s = t.nuevo();
	const c = t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'deck', index: 'top', toOwner: P, to: 'hand'}).events.find(e => e.type === 'move').card;
	s.player.hand.splice(s.player.hand.indexOf(c), 1); c.position = 3; s.board[3] = c;
	t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 2, 10);   // línea 0-1-2-3: la carta robada sale del tablero
	pasar(t, s); pasar(t, s);
	eq(c.originalOwner, O); eq(s.player.graveyard.indexOf(c) >= 0, true, 'sigue en tu cementerio'); eq(c.owner, P);
});
prueba('carta robada: el rival la puede recuperar con otra habilidad (de tu cementerio a su mano)', t => {
	const s = t.nuevo();
	const c = t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'deck', index: 'top', toOwner: P, to: 'graveyard'}).events.find(e => e.type === 'move').card;
	const d = t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 'top', toOwner: O, to: 'hand'}).events.find(e => e.type === 'move').card;
	eq(c === d, true); eq(d.owner, O); eq(s.opponent.hand.indexOf(d) >= 0, true);
});

// ---------- habilidades ----------
const codigos = s => s.abilityLog.map(e => e.code).join();
prueba('habilidades: 1 al colocar, 4 mientras está en el tablero, 6 para invocar', t => {
	const s = t.nuevo(); s.player.mana = 50;
	[1, 4, 6, 2].forEach(a => { t.mano(s, P, [1,1,1,1], null, {activa: a}); t.Engine.apply(s, {type: 'play', index: 0, position: a === 2 ? 15 : a}); s.phase = 'turn'; });
	eq(codigos(s), '1,4,6', 'la de activa 2 no se activa al colocarla');
});
prueba('habilidades: 3 al retirarse del tablero, 8 al llegar al cementerio, 7 al revivir', t => {
	const s = t.nuevo(); s.player.mana = 50;
	const a = t.poner(s, 0, P, null, null, {activa: 3}), b = t.poner(s, 1, P, null, null, {activa: 7}), c = t.mano(s, P, [1,1,1,1], null, {activa: 8});
	t.poner(s, 2, P); t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 3, 10);   // línea 0-1-2-3: a y b salen del tablero
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'hand', index: s.player.hand.indexOf(c), toOwner: P, to: 'graveyard'});   // c llega al cementerio
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: s.player.graveyard.indexOf(b), toOwner: P, to: 'hand'});
	s.phase = 'turn'; t.Engine.apply(s, {type: 'play', index: s.player.hand.indexOf(b), position: 5});   // b revive
	eq(codigos(s), '3,8,7', '3 (a se retira), 8 (c llega al cementerio), 7 (b revive)');
});
prueba('habilidades: 2 al sacrificar (de la mano o del cementerio)', t => {
	const s = t.nuevo(); t.mano(s, P, [1,1,1,1], null, {activa: 2}); t.Engine.apply(s, {type: 'sacrifice', index: 0});
	s.player.graveyard.push(t.carta([1,1,1,1], null, {activa: 2})); t.Engine.apply(s, {type: 'graveyardSacrifice', owner: P, index: s.player.graveyard.length - 1});
	eq(s.abilityLog.length, 2); eq(codigos(s), '2,2');
});
prueba('habilidades: 5 al llegar a la mano (por robo y por habilidad), con evento para la pantalla', t => {
	const s = t.nuevo(); s.opponent.graveyard.push(t.carta([1,1,1,1], null, {activa: 5}));
	const ev1 = t.Engine.apply(s, {type: 'move', fromOwner: O, from: 'graveyard', index: 'top', toOwner: P, to: 'hand'}).events;
	s.opponent.deck.push(t.carta([1,1,1,1], null, {activa: 5})); s.turn = P; s.opponent.turns = 1;
	const ev2 = pasar(t, s).events;
	eq(s.abilityLog.length, 2); eq(ev1.find(e => e.type === 'ability').code, 5); eq(ev2.find(e => e.type === 'ability').owner, O);
});
prueba('habilidades: la mano inicial no activa el 5', t => {
	const s = t.nuevo({crudo: true, decks: {player: [{id: 1, ranks: [1,1,1,1], activa: 5}], opponent: [{id: 2, ranks: [1,1,1,1], activa: 5}]}});
	eq(s.abilityLog.length, 0);
});

// ---------- habilidades con duración ("turnos") ----------
const fin = (t, s) => { s.phase = 'resolved'; return t.Engine.apply(s, {type: 'endTurn'}).events; };
prueba('turnos: sin el campo (o con 0) el aura no tiene límite y no hay cuenta regresiva', t => {
	const s = t.nuevo(); s.player.mana = 50;
	const c = t.mano(s, P, [1,1,1,1], null, {activa: 4});
	t.Engine.apply(s, {type: 'play', index: 0, position: 5});
	eq(c.turnos, 0); eq(t.Engine.abilityTurnsLeft(s, c), Infinity);
	for (let i = 0; i < 6; i++) fin(t, s);
	eq(t.Engine.abilityTurnsLeft(s, c), Infinity, 'sigue activa'); eq(s.timed.length, 0);
});
prueba('turnos: un aura de 3 turnos pierde uno al terminar cada turno (de cualquiera) y se apaga en 0', t => {
	const s = t.nuevo(); s.player.mana = 50; s.turn = P;
	const c = t.mano(s, P, [1,1,1,1], null, {activa: 4, turnos: 3});
	const ev = t.Engine.apply(s, {type: 'play', index: 0, position: 5}).events;
	eq(ev.find(e => e.type === 'ability').turnos, 3, 'el evento dice cuánto dura');
	eq(t.Engine.abilityTurnsLeft(s, c), 3);
	fin(t, s); eq(c.turnosLeft, 2, 'termina el turno en que se colocó');
	fin(t, s); eq(c.turnosLeft, 1, 'termina el turno del rival');
	const last = fin(t, s);
	eq(c.turnosLeft, 0); eq(t.Engine.abilityTurnsLeft(s, c), 0, 'ya no está activa');
	const end = last.filter(e => e.type === 'abilityEnd');
	eq(end.length, 1); eq(end[0].card, c); eq(s.timed.length, 0);
	eq(s.board[5], c, 'la carta sigue en el tablero');
	eq(fin(t, s).filter(e => e.type === 'abilityEnd').length, 0, 'no vuelve a avisar');
	eq(t.Engine.activeAbilities(s).length, 0);
});
prueba('turnos: el aura del tablero se corta si la carta sale del tablero antes de tiempo', t => {
	const s = t.nuevo(); s.player.mana = 50;
	const a = t.poner(s, 0, P, null, null, {activa: 4, turnos: 5});
	a.turnosLeft = 5; s.timed.push(a);
	t.poner(s, 1, P); t.poner(s, 2, P); t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 3, 10);   // línea: a sale del tablero
	eq(a.turnosLeft, 0); eq(s.timed.indexOf(a), -1); eq(t.Engine.abilityTurnsLeft(s, a), 0);
	eq(fin(t, s).filter(e => e.type === 'abilityEnd').length, 0, 'se cortó sin aviso de fin');
});
prueba('turnos: una habilidad que no es aura sigue contando aunque su carta salga del tablero', t => {
	const s = t.nuevo(); s.player.mana = 50; s.turn = P;
	const c = t.mano(s, P, [1,1,1,1], null, {activa: 1, turnos: 2});
	t.Engine.apply(s, {type: 'play', index: 0, position: 0});
	eq(t.Engine.abilityTurnsLeft(s, c), 2);
	s.board[0] = undefined; c.position = -1; s.player.graveyard.push(c);   // sale del tablero
	eq(t.Engine.abilityTurnsLeft(s, c), 2, 'el efecto no depende de dónde esté la carta');
	const act = t.Engine.activeAbilities(s);
	eq(act.length, 1); eq(act[0].turnsLeft, 2); eq(act[0].where, 'graveyard');
	fin(t, s); eq(c.turnosLeft, 1);
	eq(fin(t, s).filter(e => e.type === 'abilityEnd').length, 1);
	eq(t.Engine.activeAbilities(s).length, 0);
});
prueba('turnos: aura del cementerio (8) con duración; al salir del cementerio deja de estar activa', t => {
	const s = t.nuevo();
	const c = t.mano(s, P, [1,1,1,1], null, {activa: 8, turnos: 4});
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'hand', index: 0, toOwner: P, to: 'graveyard'});
	eq(t.Engine.abilityTurnsLeft(s, c), 4);
	fin(t, s); eq(t.Engine.abilityTurnsLeft(s, c), 3);
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: s.player.graveyard.indexOf(c), toOwner: P, to: 'hand'});
	eq(t.Engine.abilityTurnsLeft(s, c), 0, 'fuera del cementerio no está activa');
	eq(fin(t, s).filter(e => e.type === 'abilityEnd').length, 0); eq(s.timed.length, 0); eq(c.turnosLeft, 0);
	t.Engine.apply(s, {type: 'move', fromOwner: P, from: 'hand', index: s.player.hand.indexOf(c), toOwner: P, to: 'graveyard'});
	eq(t.Engine.abilityTurnsLeft(s, c), 4, 'al volver al cementerio la cuenta empieza de nuevo');
});
prueba('turnos: activeAbilities lista auras sin límite (Infinity) y con cuenta regresiva', t => {
	const s = t.nuevo(); s.player.mana = 50; s.turn = P;
	t.poner(s, 0, O, null, null, {activa: 4});
	s.opponent.graveyard.push(t.carta([1,1,1,1], null, {activa: 8}));
	t.mano(s, P, [1,1,1,1], null, {activa: 4, turnos: 2});
	t.Engine.apply(s, {type: 'play', index: 0, position: 9});
	const act = t.Engine.activeAbilities(s).map(a => a.where + ':' + a.turnsLeft).sort().join(' ');
	eq(act, 'board:2 board:Infinity graveyard:Infinity');
});
prueba('sin habilidades (decisión del usuario, 1-ene-2027): ninguna carta trae activador y una partida entera no emite ningún evento de habilidad', t => {
	for (const d of [t.decks.player, t.decks.opponent]) for (const c of d) if (c.hability || c.activa || c.turnos) throw new Error('carta ' + c.id + ' con habilidad');
	const E = t.Engine, s = t.nuevo({crudo: true, seed: 7}), tipos = {};
	const ap = a => E.apply(s, a).events.forEach(e => { tipos[e.type] = (tipos[e.type] || 0) + 1; });
	for (let k = 0; k < 200 && !E.isOver(s); k++) {
		const lado = s.turn === P ? s.player : s.opponent, prohibidas = (E.placementRestriction(s) || {forbidden: []}).forbidden;
		if (lado.graveyard.length && lado.mana < 12 && E.life(s, s.turn) > 2) ap({type: 'exhume', index: 0});
		while (lado.mana < 8 && lado.hand.length > 2) ap({type: 'sacrifice', index: lado.hand.reduce((m, c, j) => c.mana > lado.hand[m].mana ? j : m, 0)});
		const i = lado.hand.reduce((m, c, j) => c.mana < lado.hand[m].mana ? j : m, 0);
		ap({type: 'play', index: i, position: s.board.findIndex((c, p) => c === undefined && prohibidas.indexOf(p) < 0)});
		if (s.phase === 'placed') ap({type: 'resolve'}); if (s.phase === 'resolved') ap({type: 'endTurn'});
	}
	eq(E.isOver(s), true, 'la partida acaba'); eq(tipos.place > 10 && tipos.toGraveyard > 0, true, 'hubo jugadas y líneas: ' + JSON.stringify(tipos));
	eq([tipos.ability || 0, tipos.abilityEnd || 0, s.abilityLog.length, s.timed.length].join(), "0,0,0,0");
});

// ---------- inicio, vida, azar con semilla ----------
function semillaPara(t, owner) { for (let seed = 1; seed < 1000; seed++) if (t.nuevo({crudo: true, seed: seed}).turn === owner) return seed; }
prueba('experimento: +3 de maná al inicio de cada turno (quien inicia empieza con 23, el segundo recibe +3 en su turno)', t => {
	t.Game.MANA_PER_TURN = 3; t.Game.FIRST_PLAYER_EXTRA_MANA = 0;
	const s = t.nuevo({crudo: true, seed: semillaPara(t, O)});  // empieza el rojo
	eq(s.opponent.mana, 23, 'quien inicia empieza con 23'); eq(s.player.mana, 20);
	s.opponent.hand.length = 1; pasar(t, s); eq(s.player.mana, 23, 'el segundo recibe +3 en su turno'); eq(s.opponent.mana, 23);
	s.player.hand.length = 1; pasar(t, s); eq(s.opponent.mana, 26);
});
prueba('vida: 20 cada uno (más la vida extra de quien inicia); las líneas restan vida al rival', t => {
	const s = t.nuevo({crudo: true, seed: semillaPara(t, O)});  // empieza el rojo
	eq(t.Engine.life(s, P), 20); eq(t.Engine.life(s, O), 20 + t.Game.FIRST_PLAYER_EXTRA_LIFE, 'quien inicia (rojo)');
	s.turn = P; t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 2, 10);
	eq(t.Engine.life(s, O), 20 + t.Game.FIRST_PLAYER_EXTRA_LIFE - 3, 'la línea de 3 resta 3 de vida al rival'); eq(t.Engine.life(s, P), 20);
});
prueba('vida: quien llega a 0 o menos pierde; si los dos llegan en la misma jugada, empate', t => {
	const s = t.nuevo(); s.opponent.damage = 20; eq([t.Engine.isOver(s), t.Engine.winner(s) < 0].join(), 'true,true', 'el azul con 0 de vida pierde');
	s.opponent.damage = 25; s.player.damage = 21; eq([t.Engine.isOver(s), t.Engine.winner(s)].join(), 'true,0', 'los dos en 0 o menos: empate');
	s.opponent.damage = 19; s.player.damage = 5; eq(t.Engine.isOver(s), false, 'con 1 de vida sigue');
});
prueba('vida extra de quien inicia: vida actual = 20 + extra; solo pierde al llegar a 0 con esa vida; el segundo no la recibe', t => {
	t.Game.FIRST_PLAYER_EXTRA_LIFE = 3;
	const s = t.nuevo({crudo: true, seed: semillaPara(t, O)});  // empieza el rojo
	eq(t.Engine.life(s, O), 23, 'quien inicia: 23'); eq(t.Engine.life(s, P), 20, 'el segundo: 20');
	s.player.damage = 20; eq(t.Engine.isOver(s), false, 'con 20 de daño quien inicia (23) sigue vivo'); eq(t.Engine.life(s, O), 3);
	s.player.damage = 23; eq([t.Engine.isOver(s), t.Engine.winner(s)].join(), 'true,1', 'a los 23 de daño pierde (gana el azul)');
	s.player.damage = 0; s.opponent.damage = 20; eq([t.Engine.isOver(s), t.Engine.winner(s) < 0].join(), 'true,true', 'el segundo (20) pierde a los 20 de daño');
	const s2 = t.nuevo({crudo: true, seed: semillaPara(t, O)}); s2.turn = P; for (let i = 0; i < 16; i++) s2.board[i] = undefined;
	t.poner(s2, 0, P); t.poner(s2, 1, P); t.mano(s2, P, [1,1,1,1]); t.jugar(s2, P, 2, 10);
	eq(t.Engine.life(s2, O), 20, 'la línea de 3 resta 3 de 23');
});
prueba('vida extra de quien inicia: la IA la usa con coherencia (puntos = CARDS_TO_WIN - vida; gana solo si el daño llega a la vida real del rival)', t => {
	for (const [dano, gana] of [[20, true], [19, false]]) {
		const s = t.nuevo(); s.opponent.startLife = 23;   // el rojo inicia con 20 + 3
		t.poner(s, 0, P); t.poner(s, 1, P); const c = t.mano(s, P, [1,1,1,1]); s.player.damage = dano;   // vida del rojo: 23 - dano
		const ai = new t.BalancedAI(s.player.hand, s.board, s.elements);
		ai.update(t.Game.CARDS_TO_WIN - t.Engine.life(s, O), t.Game.CARDS_TO_WIN - t.Engine.life(s, P), 30, 30, 50);
		const f = ai.features(c, 2);
		eq(f.points, 3); eq(f.winNow, gana, 'daño previo ' + dano + ' (vida del rival ' + (23 - dano) + ')');
	}
});
prueba('configuración por defecto: 20 de vida y 20 de maná, SIN bonus para quien inicia; sacrificio x2; sin maná por turno', t => {
	const G = t.Game;
	eq([G.START_LIFE, G.START_MANA, G.FIRST_PLAYER_EXTRA_MANA, G.SACRIFICE_MANA_MULTIPLIER, G.MANA_PER_TURN, G.FIRST_PLAYER_EXTRA_LIFE].join(), '20,20,0,2,0,0');
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});  // empieza el azul
	eq(s.player.mana, 20); eq(s.opponent.mana, 20); eq(t.Engine.life(s, P), 20, 'quien inicia (azul): sin vida extra'); eq(t.Engine.life(s, O), 20);
	s.player.hand.length = 1; pasar(t, s); eq(s.opponent.mana, 20, 'sin maná por turno');
	const s2 = t.nuevo(); t.mano(s2, P, [4,4,4,4]); const antes = s2.player.mana; t.Engine.apply(s2, {type: 'sacrifice', index: 0});
	eq(s2.player.mana - antes, 8, 'sacrificio x2');
});
pruebaRezagado('sacrificio: el x2 solo para quien tiene MENOS vida (empate o ventaja = x1); evento con doble', t => {
	const sac = (danioAzul, danioRojo) => {   // daño recibido por cada uno; juega el azul
		const s = t.nuevo(); t.mano(s, P, [4,4,4,4]);
		s.opponent.damage = danioAzul; s.player.damage = danioRojo;
		const antes = s.player.mana, r = t.Engine.apply(s, {type: 'sacrifice', index: 0});
		return {gana: s.player.mana - antes, ev: r.events.find(e => e.type === 'sacrifice')};
	};
	let x = sac(5, 0); eq(x.gana, 8, 'azul con menos vida: x2'); eq(x.ev.doble, true, 'evento doble');
	x = sac(0, 0); eq(x.gana, 4, 'vidas iguales: x1'); eq(x.ev.doble, undefined, 'sin doble');
	x = sac(0, 5); eq(x.gana, 4, 'azul con más vida: x1'); eq(x.ev.doble, undefined, 'sin doble');
	eq(t.Engine.sacrificeMana({mana: 4}, t.Game, 10, 12), 8, 'función pura: menos vida');
	eq(t.Engine.sacrificeMana({mana: 4}, t.Game, 12, 12), 4, 'función pura: empate');
	eq(t.Engine.sacrificeMana({mana: 4}, t.Game), 8, 'sin vidas conocidas: multiplicador base');
	t.Game.SACRIFICE_DOUBLE_ONLY_TRAILING = false;
	eq(sac(0, 5).gana, 8, 'regla apagada: siempre x2');
});
pruebaDefecto('por defecto (20-nov-2026): sacrificio x1 sin límite por turno, sin la regla del rezagado, FURIA +1 por punto de daño', t => {
	const R = t.Engine.DEFAULT_RULES;
	eq(R.SACRIFICE_DOUBLE_ONLY_TRAILING, false); eq(R.SACRIFICE_MANA_MULTIPLIER, 1); eq(R.FURIA_DAMAGE_PER_MANA, 1);
	// varios sacrificios en el mismo turno: cada uno da su coste simple, sin «Maná X2» aunque se vaya por detrás
	const s = t.nuevo(); s.player.hand.length = 0; t.mano(s, P, [4,4,4,4]); t.mano(s, P, [6,6,6,6]); t.mano(s, P, [2,2,2,2]); t.mano(s, P, [1,1,1,1]);
	s.opponent.damage = 8;   // el azul va por detrás
	const m0 = s.player.mana; let doble = false, suma = 0;
	for (let i = 0; i < 3; i++) {
		const c = s.player.hand[0], r = t.Engine.apply(s, {type: 'sacrifice', index: 0}); eq(r.error, undefined, 'sacrificio ' + (i + 1));
		const e = r.events.find(x => x.type === 'sacrifice'); eq(e.mana, c.mana, 'coste simple'); suma += c.mana; doble = doble || !!e.doble;
	}
	eq(s.player.mana - m0, suma); eq(doble, false); eq(s.player.hand.length, 1);
});
pruebaDefecto('FURIA desactivada por defecto (20-nov-2026): recibir daño no da maná', t => {
	let s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10;
	let r = t.jugar(s, P, 2, 20); eq(t.Engine.life(s, O), s.first === P ? 16 : 17, '¡PRIMER GOLPE! si inició el azul'); eq(s.opponent.mana, 10); eq(r.events.some(e => e.type === 'bonus' && e.tipo === 'FURIA'), false);
	t.Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 0;
	// encendida (palanca conservada): +1 por punto de daño (FURIA_DAMAGE_PER_MANA 1); un golpe letal no da maná
	t.Game.BONUS_FURIA = true;
	s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10;
	r = t.jugar(s, P, 2, 20); eq(s.opponent.mana, 13); eq(r.events.find(e => e.type === 'bonus' && e.tipo === 'FURIA').cantidad, 3);
	s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.player.damage = 17; s.opponent.mana = 10;   // vida del rojo 3: el golpe lo mata
	r = t.jugar(s, P, 2, 20); eq(s.opponent.mana, 10); eq(r.events.some(e => e.type === 'bonus' && e.tipo === 'FURIA'), false);
});
prueba('configuración antigua (20/30, +3 de maná y +1 de vida a quien inicia) sigue disponible con las reglas', t => {
	Object.assign(t.Game, {START_MANA: 30, FIRST_PLAYER_EXTRA_MANA: 3, FIRST_PLAYER_EXTRA_LIFE: 1});
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});  // empieza el azul
	eq(s.player.mana, 33); eq(s.opponent.mana, 30); eq(t.Engine.life(s, P), 21); eq(t.Engine.life(s, O), 20);
});
prueba('opción MANA_PER_TURN: +N de maná al inicio de cada turno', t => {
	t.Game.MANA_PER_TURN = 3; t.Game.FIRST_PLAYER_EXTRA_MANA = 0;
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});
	eq(s.player.mana, 23); eq(s.opponent.mana, 20); s.player.hand.length = 1; pasar(t, s); eq(s.opponent.mana, 23);
});
prueba('opción SECOND_PLAYER_SKIPS_FIRST_DRAW: el segundo no roba en su 2.º turno', t => {
	t.Game.SECOND_PLAYER_SKIPS_FIRST_DRAW = true;
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});
	const n0 = s.opponent.hand.length;
	const pasa = () => { t.Engine.turnHand(s).length && t.Engine.turnHand(s).splice(0, 1); pasar(t, s); };  // juega una carta y pasa
	pasa(); const n1 = s.opponent.hand.length;   // 1.er turno del rojo: nadie roba en su primer turno
	pasa(); pasa(); const n2 = s.opponent.hand.length;   // 2.º turno del rojo: jugó 1 y NO roba
	pasa(); pasa(); const n3 = s.opponent.hand.length;   // 3.er turno: jugó otra y roba 1
	eq(n1, n0); eq(n2, n0 - 1, 'en su 2.º turno no roba'); eq(n3, n0 - 1, 'desde el 3.º roba de nuevo');
});
prueba('primer turno: nadie roba (se juega con las 7 iniciales); desde el 2.º se roba 1', t => {
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});
	eq(s.player.hand.length, 7); eq(s.opponent.hand.length, 7);
	s.player.hand.splice(0, 1); pasar(t, s); eq(s.opponent.hand.length, 7, 'el 1.er turno del rojo no roba');
	s.opponent.hand.splice(0, 1); pasar(t, s); eq(s.player.hand.length, 7, 'el azul jugó 1 y robó 1');
});
prueba('azar con semilla: la misma semilla da la misma partida; otra semilla, otra', t => {
	const firma = s => JSON.stringify([s.turn, s.elements, s.player.hand.map(c => c.id), s.opponent.hand.map(c => c.id), s.player.deck.map(c => c.id)]);
	eq(firma(t.nuevo({crudo: true, seed: 42})), firma(t.nuevo({crudo: true, seed: 42})));
	eq(firma(t.nuevo({crudo: true, seed: 42})) !== firma(t.nuevo({crudo: true, seed: 43})), true);
	eq(t.nuevo({crudo: true}).seed, 1, 'la semilla queda guardada en el estado');
});
prueba('repetición: Engine.replay reproduce una partida entera desde su historial', t => {
	const s = t.nuevo({crudo: true, seed: 99});
	let n = 0;
	while (!t.Engine.isOver(s) && n++ < 300) {
		const hand = t.Engine.turnHand(s), side = t.Engine.side(s, s.turn);
		let idx = 0; for (let i = 1; i < hand.length; i++) if (hand[i].mana < hand[idx].mana) idx = i;
		while (side.mana <= hand[idx].mana && hand.length > 1) { t.Engine.apply(s, {type: 'sacrifice', index: hand.length - 1}); idx = Math.min(idx, hand.length - 1); }
		t.Engine.playTurn(s, idx, s.board.findIndex(c => c === undefined));
	}
	const r = t.Engine.replay({rules: t.Game, seed: 99, decks: t.decks}, s.history).state;
	eq(t.Engine.isOver(r), true); eq(t.Engine.winner(r), t.Engine.winner(s)); eq(r.player.damage, s.player.damage); eq(r.opponent.mana, s.opponent.mana);
	eq(r.history.length, s.history.length);
});
prueba('elementos: 41 % de las casillas de media, cualquiera de los 8', t => {
	let con = 0, total = 0; const vistos = {};
	for (let seed = 1; seed <= 300; seed++) { const e = t.nuevo({crudo: true, seed: seed}).elements; e.forEach(x => { total++; if (x) { con++; vistos[x] = 1; } }); }
	const p = con / total;
	eq(p > 0.37 && p < 0.45, true, 'proporción ' + p.toFixed(3)); eq(Object.keys(vistos).length, 8);
	t.Game.ELEMENTAL = false; eq(t.nuevo({crudo: true}).elements, undefined, 'regla apagada: sin elementos');
});
prueba('acciones inválidas no cambian nada: fase, casilla ocupada, índice', t => {
	const s = t.nuevo(); t.poner(s, 5, O); const antes = JSON.stringify([s.player.hand.length, s.player.mana, s.history.length]);
	eq(ultimo(t.Engine.apply(s, {type: 'play', index: 0, position: 5}).events).reason, 'occupied');
	eq(ultimo(t.Engine.apply(s, {type: 'play', index: 99, position: 0}).events).reason, 'index');
	eq(ultimo(t.Engine.apply(s, {type: 'resolve'}).events).reason, 'phase');
	eq(ultimo(t.Engine.apply(s, {type: 'nada'}).events).reason, 'unknown');
	eq(JSON.stringify([s.player.hand.length, s.player.mana, s.history.length]), antes);
});
prueba('fases: play -> placed, resolve -> resolved, endTurn -> turn; no se puede jugar dos veces', t => {
	const s = t.nuevo(); s.player.mana = 30;
	t.Engine.apply(s, {type: 'play', index: 0, position: 0}); eq(s.phase, 'placed');
	eq(ultimo(t.Engine.apply(s, {type: 'play', index: 0, position: 1}).events).reason, 'phase');
	t.Engine.apply(s, {type: 'resolve'}); eq(s.phase, 'resolved');
	t.Engine.apply(s, {type: 'endTurn'}); eq(s.phase, 'turn'); eq(s.turn, O);
});
prueba('capturas: solo ataca la carta colocada, lados que se tocan, el empate no captura, ±1 por elemento', t => {
	const s = t.nuevo();
	t.poner(s, 1, O, [1,1,5,1]);   // arriba de la 5: su lado de abajo es 5
	t.poner(s, 4, O, [1,6,1,1]);   // izquierda de la 5: su lado derecho es 6
	t.poner(s, 6, O, [1,1,1,3]);   // derecha de la 5: su lado izquierdo es 3
	t.poner(s, 9, O, [7,1,1,1]);   // abajo de la 5: su lado de arriba es 7
	const c = t.mano(s, P, [6,4,7,6]);  // arriba 6 > 5 captura; derecha 4 > 3 captura; abajo 7 = 7 no; izquierda 6 = 6 no
	eq(t.Engine.captures(s.board, s.elements, c, 5, t.Game).map(x => x.position).sort().join(), '1,6');
	s.elements[5] = t.Engine.ELEMENTS.FUEGO; c.element = t.Engine.ELEMENTS.FUEGO;  // +1 en todos los lados: ahora 8 > 7 y 7 > 6 también capturan
	eq(t.Engine.captures(s.board, s.elements, c, 5, t.Game).length, 4);
	s.elements[5] = t.Engine.ELEMENTS.AGUA;  // -1: 5 < 5 no, 3 = 3 no
	eq(t.Engine.captures(s.board, s.elements, c, 5, t.Game).length, 0);
});

// ---------- vista previa (Engine.preview) ----------
prueba('vista previa: captura, línea, daño, combos y maná, sin cambiar el estado', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, O, [1,1,1,1]); t.poner(s, 6, O, [1,1,1,1]);
	const c = t.mano(s, P, [5,5,5,5]); s.player.mana = 10;
	const antes = JSON.stringify(s.board.map(x => x && x.owner)) + s.player.mana + s.player.hand.length;
	const v = t.Engine.preview(s, 0, 2);
	eq(antes, JSON.stringify(s.board.map(x => x && x.owner)) + s.player.mana + s.player.hand.length, 'no cambia nada');
	eq(v.valid, true); eq(v.captures.sort().join(), '3,6'); eq(v.damage, 4, 'la fila 0..3 con la capturada');
	eq(v.combo.plus, 1); eq(v.combo.capture, 1); eq(v.combo.multiple, 1); eq(v.cost, 5); eq(v.manaAfter, 10 - 5 + 3);
});
prueba('vista previa: avisa si pierdes al pagar y si la jugada gana', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [4,4,4,4]);
	s.player.mana = 4; eq(t.Engine.preview(s, 0, 2).losesByMana, true);
	s.player.mana = 9; s.player.damage = 18; const v = t.Engine.preview(s, 0, 2);
	eq(v.losesByMana, false); eq(v.damage, 3); eq(v.wins, true);
	eq(t.Engine.preview(s, 0, 0).valid, false, 'casilla ocupada');
});
prueba('vista previa = resultado real en 300 jugadas de partidas IA contra IA', t => {
	let jugadas = 0;
	for (let seed = 1; seed <= 6; seed++) {
		const s = t.Engine.createGame({rules: t.Game, seed: seed, decks: t.decks});
		const ai = {}; ai[P] = new t.BalancedAI(s.player.hand, s.board, s.elements); ai[O] = new t.BalancedAI(s.opponent.hand, s.board, s.elements);
		for (let n = 0; !t.Engine.isOver(s) && n < 200; n++) {
				const me = s.turn, side = t.Engine.side(s, me), a = ai[me];
			a.update(20 - t.Engine.life(s, !me), 20 - t.Engine.life(s, me), side.mana, t.Engine.side(s, !me).mana, side.deck.length);
			for (const c of a.banish) { const i = side.hand.indexOf(c); if (i >= 0) t.Engine.apply(s, {type: 'sacrifice', index: i}); }
			if (t.Engine.isOver(s)) break;
			if (a.nextCard === undefined) break;   // no puede pagar ninguna carta (y sacrificó la mano: perdió)
			const idx = side.hand.indexOf(a.nextCard);
			const v = t.Engine.preview(s, idx, a.nextPosition);
			const dmg0 = side.damage, mana0 = side.mana, rivalDmg0 = t.Engine.side(s, !me).damage;
			const ev = t.Engine.apply(s, {type: 'play', index: idx, position: a.nextPosition}).events.concat(t.Engine.apply(s, {type: 'resolve'}).events);
			eq(v.captures.length, ev.filter(e => e.type === 'capture').length, 'capturas (semilla ' + seed + ')');
			eq(v.damage, side.damage - dmg0, 'daño');
			eq(v.losesByMana, s.loser === me && s.loseReason === 'mana', 'pierde por maná');
			if (!v.losesByMana) eq(v.manaAfter, side.mana, 'maná después');
			if (v.fullBoard) eq(t.Engine.side(s, !me).damage - rivalDmg0, me === P ? v.fullBoard.opponent : v.fullBoard.player, 'daño recibido con tablero lleno');
			jugadas++;
			t.Engine.apply(s, {type: 'endTurn'});
		}
	}
	eq(jugadas >= 150, true, 'jugadas comprobadas: ' + jugadas);
});

// ---------- catálogo maestro (js/datos/cartas.js) y mazos por id ----------
prueba('catálogo: Game.CARTAS tiene 10.000 cartas con id único (1..10000) y fórmula de maná válida', t => {
	const C = t.Game.CARTAS;
	eq(C.length, 10000); eq(new Set(C.map(c => c.id)).size, 10000); eq(C[0].id, 1); eq(C[9999].id, 10000);
	eq(C.every(c => c.ranks.length === 4 && c.ranks.every(v => v >= 1 && v <= 10)), true, 'valores 1-10');
	eq(C.every(c => t.Engine.elementCode(c.element) !== undefined), true, 'elementos conocidos');
	eq(t.Game.MAX_DECK_MANA, 300, 'regla de mazo en Game'); eq(t.Engine.DEFAULT_RULES.MAX_DECK_MANA, 300);
});
prueba('mazos por id: deck1/deck2 son listas de números y se resuelven a las cartas del catálogo', t => {
	eq(t.Game.deck1.every(x => typeof x === 'number') && t.Game.deck2.every(x => typeof x === 'number'), true, 'solo ids');
	const r = t.Engine.resolveDeck(t.Game.deck1, t.Game.CARTAS);
	eq(r.length, t.Game.deck1.length); eq(r[0].id, t.Game.deck1[0]); eq(r[0] === t.Game.CARTAS[t.Game.deck1[0] - 1], true, 'es la carta del catálogo');
	eq(t.decks.player.length, t.Game.deck1.length); eq(t.decks.opponent.length, t.Game.deck2.length);
});
prueba('MAZO LEGAL (21-nov-2026): deck1.js y deck2.js cumplen (<= 300 de maná, sin repetidas); validateDeck detecta exceso, repetidas y mazo corto', t => {
	const E = t.Engine;
	for (const d of [t.decks.player, t.decks.opponent]) { const v = E.validateDeck(d, t.Game); eq(v.valid, true, v.errors.join('; ')); eq(v.mana <= 300, true); eq(new Set(d.map(c => c.id)).size, d.length); }
	const cat = t.Game.CARTAS;
	let v = E.validateDeck([cat[4], cat[6], cat[4], cat[1], cat[2], cat[3], cat[7], cat[8]], t.Game); eq(v.valid, false); eq(JSON.stringify(v.repeated), '[5]');
	v = E.validateDeck(cat.slice(9990), t.Game); eq(v.valid, false); eq(/solo 10 cartas \(mínimo 33\)/.test(v.errors.join()), true, 'diez cartas: ' + v.errors.join());
	v = E.validateDeck(cat.slice(9900), t.Game); eq(v.valid, false); eq(/maná total/.test(v.errors.join()), true, 'exceso: ' + v.mana);
	v = E.validateDeck(cat.slice(0, 5), t.Game); eq(v.valid, false); eq(/solo 5 cartas \(mínimo 33\)/.test(v.errors.join()), true, 'mazo corto');
	const copia = t.decks.player.slice(0, 40);   // otro mazo con las mismas cartas del azul: la regla es por mazo
	eq(E.validateDeck(copia, t.Game).valid, true, 'la misma carta puede estar en los dos mazos');
	const s = E.createGame({rules: t.Game, seed: 3, decks: {player: t.decks.player, opponent: copia}}); eq(E.side(s, false).hand.length + E.side(s, false).deck.length, 40);
});
prueba('mazos por id: repetir un id repite la carta; el orden se conserva', t => {
	const r = t.Engine.resolveDeck([5, 7, 5], t.Game.CARTAS);
	eq(r.map(c => c.id).join(), '5,7,5'); eq(r[0].ranks.join(), t.Game.CARTAS[4].ranks.join());
	const s = t.Engine.createGame({rules: t.Game, seed: 1, decks: {player: r, opponent: r}});
	eq(s.player.hand.length + s.player.deck.length, 3); eq(s.player.hand.filter(c => c.id === 5).length, 2);
});
prueba('mazos por id: un objeto completo sobrescribe al catálogo y puede mezclarse con ids', t => {
	const mio = {id: 1433, name: 'Mía', ranks: [9,9,9,9], element: 'FUEGO', level: 5, hability: 'Habilidad propia', activa: 1, turnos: 2};
	const r = t.Engine.resolveDeck([12, mio, 13], t.Game.CARTAS);
	eq(r.length, 3); eq(r[1] === mio, true, 'el objeto se usa tal cual'); eq(r[0].id, 12); eq(r[2].id, 13);
	const c = t.Engine.makeCard(r[1]);
	eq(c.name, 'Mía'); eq(c.hability, 'Habilidad propia'); eq(c.mana, 9); eq(c.turnos, 2);
	eq(t.Game.CARTAS[1432].hability === 'Habilidad propia', false, 'el catálogo no cambia');
});
prueba('mazos por id: un id inexistente da error claro y se omite; el resto sigue', t => {
	const msgs = [];
	const r = t.Engine.resolveDeck([1, 99999, 2, 0, 3.5, 'x', null, {id: 9}, 3], t.Game.CARTAS, m => msgs.push(m), 'deck9');
	eq(r.map(c => c.id).join(), '1,2,3'); eq(msgs.length, 6);
	eq(/deck9\[1\].*99999.*no existe en el cat/.test(msgs[0]), true, msgs[0]);
	eq(/entrada inválida/.test(msgs[3]), true, 'entrada no numérica'); eq(/entrada inválida/.test(msgs[5]), true, 'objeto sin ranks');
	// por defecto avisa en console.error
	const err = []; const antes = console.error; console.error = m => err.push(m);
	try { t.Engine.resolveDeck([1, 123456], t.Game.CARTAS); } finally { console.error = antes; }
	eq(err.length, 1); eq(/123456/.test(err[0]), true);
	eq(t.Engine.resolveDeck([1, 2], undefined, () => {}).length, 0, 'sin catálogo no se resuelve ningún id');
});
prueba('capa gráfica: Game.loadDecks resuelve ids, objetos e ids inexistentes (error y se omite)', t => {
	const cargarEnt = require('./entorno.js');
	const {global: g} = cargarEnt();
	eq(g('Game.CARTAS.length'), 10000, 'index.html carga cartas.js');
	eq(g('Game.playerCardData.length'), g('Game.deck1.length')); eq(g('Game.opponentCardData.length'), g('Game.deck2.length'));
	eq(g('Engine.validateDeck(Game.playerCardData, Game).valid && Engine.validateDeck(Game.opponentCardData, Game).valid'), true, 'deck1 y deck2 son legales');
	const errores = []; const antes = console.error; console.error = m => errores.push(m);
	try {
		g('Game.deck1 = [10, 99999, {"id": 20, "name": "Obj", "ranks": [3,3,3,3], "element": "NEUTRAL", "level": 1}, 30]; Game.loadDecks();');
	} finally { console.error = antes; }
	eq(g('Game.playerCardData.map(function(c){return c.id}).join()'), '10,20,30'); eq(g('Game.playerCardData[1].name'), 'Obj');
	eq(errores.length, 1); eq(/99999/.test(errores[0]), true);
});

// =====================================================================================================================
// ---------- BONOS DE MANÁ NUEVOS (12-nov-2026) ----------
// Cada bono: activo y desactivado. Las pruebas usan pruebaBonos (todo apagado) y encienden lo suyo con solo().
// =====================================================================================================================
/** Bonos de la jugada como {TIPO: cantidad}. */
const bonos = ev => { const o = {}; ev.filter(e => e.type === 'bonus').forEach(e => { o[e.tipo] = (o[e.tipo] || 0) + e.cantidad; }); const r = {}; Object.keys(o).sort().forEach(k => { r[k] = o[k]; }); return r; };   // claves en orden alfabético
const bono = (ev, tipo) => ev.find(e => e.type === 'bonus' && e.tipo === tipo);
const J = o => JSON.stringify(o);
const invalido = ev => { const u = ultimo(ev); return u.type === 'invalid' ? u.reason : undefined; };
/** Cartas del rival en las posiciones dadas (todas [1,1,1,1], nivel 1), para que la carta colocada las capture. */
const rival = (t, s, ...pos) => pos.forEach(p => t.poner(s, p, O, [1,1,1,1]));

// ---------- reglas por defecto ----------
pruebaDefecto('reglas por defecto de los bonos: activos salvo FURIA, ¡BONUS! y los bonos nuevos (desactivados), valores de la especificación', t => {
	const R = t.Engine.DEFAULT_RULES;
	eq('BONUS_OFRENDA' in R || 'OFRENDA_PER_TURN' in R, false, 'OFRENDA eliminada (27-nov-2026)'); eq(t.Engine.canOffer, undefined); eq(R.EXHUMAR_LIFE_COST, 1, 'Exhumar cuesta 1 de vida');
	for (const k of ['PLUS', 'SUPER', 'ELEMENTAL', 'HUMILLACION', 'COMBO', 'EXHUMAR', 'DOMINIO', 'TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL', 'RESILIENCIA', 'ULTRA', 'VENTAJA', 'RETORNO'])
		eq(R['BONUS_' + k], true, 'BONUS_' + k);
	eq([R.BONUS_NEXO, R.VENTAJA_MULTIPLICADOR].join(), 'true,2', '¡NEXO! activo y ¡VENTAJA! ×2 (17-dic-2026)');
	for (const k of ['FURIA', 'TEMPLANZA']) eq(R['BONUS_' + k], false, 'BONUS_' + k + ' desactivado por defecto (FURIA desde el 20-nov-2026; ¡BONUS! desde el 23-nov-2026)');
	for (const k of ['MATAGIGANTES_VALUE', 'ULTRA_VALUE', 'BONUS_MATAGIGANTES', 'BONUS_VENGANZA', 'VENGANZA_VALUE', 'BONUS_ESCALERA', 'BONUS_ESPEJO', 'ESPEJO_VALUE', 'RACHA_CONDICION']) eq(k in R, false, k + ' eliminado');
	eq([R.ASEDIO_VALUE, R.UMBRAL_VALUE, R.UMBRAL_MIN, R.ULTRA_TIPOS, R.MULTIPLICADOR_MAX, R.RACHA_MAX, R.RESILIENCIA_VIDA, R.RESILIENCIA_DIFERENCIA].join(), '2,1,7,3,3,5,5,5');
	eq(J(R.VINCULO_NIVELES), '[1,2,3]'); eq([R.RESILIENCIA_MODO, R.ASEDIO_BORDES, R.FIRST_PLAYER_LINE_BONUS_DAMAGE, R.FIRST_PLAYER_LINE_BONUS_MODE].join(), 'absoluto,true,0,first', '¡PRIMER GOLPE! apagada (17-dic-2026)');
	for (const k of ['TRAILING_MANA_LEAD', 'LOW_LIFE_SACRIFICE_LIFE', 'LOW_LIFE_EXHUME_LIFE', 'LEADER_NO_TEMPLANZA_LEAD', 'LEADER_NO_COMBO_LEAD']) eq(R[k], 0, k + ' desactivada');
	const s = t.nuevo(); s.player.graveyard.push(t.carta([5, 5, 5, 5])); eq(t.Engine.canExhume(s), true, 'EXHUMAR activo (23-nov-2026)');
	eq(R.DOMINIO_VALUE, 1, 'su valor se conserva para una regla futura');
	eq(J(R.BONUS_ELEMENTAL_LEVELS), '[1,2,3]'); eq(J(R.NEXUS_CELLS), '[0,3,12,15]'); eq(R.EXHUMAR_PER_TURN, null, 'exhumar sin límite'); eq(R.EXHUMAR_VALUE, null, 'su coste (25-nov-2026)'); eq(R.EXHUMAR_TRIGGERS, false, 'sin «Al sacrificar»'); eq(R.COMBO_MAX, null);
	eq(J(R.COMBO_COUNTS), '["PLUS","SUPER","ELEMENTAL","DOMINIO","HUMILLACION","TRIADA","VINCULO","ASEDIO","RACHA"]', 'NEXO no cuenta para Combo');
	eq([R.START_LIFE, R.START_MANA, R.FIRST_PLAYER_EXTRA_MANA, R.FIRST_PLAYER_EXTRA_LIFE].join(), '20,20,0,0');
	eq([R.DOMINIO_VALUE, R.HUMILLACION_VALUE, R.NEXO_VALUE, R.FURIA_DAMAGE_PER_MANA, R.EXHUMAR_MULTIPLIER, R.TEMPLANZA_VALUE].join(), '1,2,1,1,1,1', 'FURIA 1:1 desde el 20-nov-2026');
});
pruebaDefecto('por defecto DOMINIO da maná (activo desde el 23-nov-2026)', t => { t.Game.DOMINIO_MODE = 'attack';
	const s = t.nuevo(); s.board[1] = undefined; t.poner(s, 1, O, [1,1,1,1], null, {level: 5}); t.mano(s, P, [10,10,10,10], null, {level: 1});
	const r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true, 'captura'); eq(bono(r.events, 'DOMINIO').cantidad, 1, 'DOMINIO activo');
	t.Game.BONUS_DOMINIO = true; const s2 = t.nuevo(); t.poner(s2, 1, O, [1,1,1,1], null, {level: 5}); t.mano(s2, P, [10,10,10,10], null, {level: 1});
	const r2 = t.jugar(s2, P, 0, 20); eq(bono(r2.events, 'DOMINIO').cantidad, 1, 'activado explícitamente');
});
pruebaDefecto('un objeto de reglas sin las claves BONUS_* (el Game del navegador) usa las de DEFAULT_RULES', t => {
	const reglas = {}; for (const k of Object.keys(t.Engine.DEFAULT_RULES)) if (!/BONUS|NEXUS|COMBO_|_VALUE|FURIA_|_MULTIPLIER|OFRENDA_|^ULTRA|^(ESPEJO|VENGANZA|VINCULO|ASEDIO|RACHA|UMBRAL|RESILIENCIA|MULTIPLICADOR)_/.test(k) || k === 'SACRIFICE_MANA_MULTIPLIER') reglas[k] = t.Engine.DEFAULT_RULES[k];
	const s = t.Engine.createGame({rules: reglas, seed: 1, decks: t.decks}); if (s.phase === 'auction') t.Engine.apply(s, {type: 'auction', player: [], opponent: []});
	s.turn = P; s.elements = new Array(16).fill(0);
	for (let i = 0; i < 16; i++) s.board[i] = undefined; s.player.mana = 20; s.opponent.mana = 20; s.player.startLife = s.opponent.startLife = 20;
	t.mano(s, P, [1,1,1,1]); const ev = t.Engine.apply(s, {type: 'play', index: 0, position: 0}).events.concat(t.Engine.apply(s, {type: 'resolve'}).events);
	eq(J(bonos(ev)), '{"NEXO":1}', '¡NEXO! activo'); eq(s.player.mana, 20 - 1 + 1);
});

// ---------- NEXO ----------
pruebaBonos('NEXO activo: colocar en una esquina da +1; en el centro no', t => {
	solo(t, 'NEXO'); const s = t.nuevo(); t.mano(s, P, [1,1,1,1]); t.mano(s, P, [1,1,1,1]);
	const r = t.jugar(s, P, 0, 10); eq(r.gain, 1); const b = bono(r.events, 'NEXO');
	eq(J(b.origen), '[0]'); eq(b.jugador, P); eq(b.cantidad, 1); eq(b.mana, 10 - 1 + 1);
	const s2 = t.nuevo(); t.mano(s2, P, [1,1,1,1]); eq(t.jugar(s2, P, 5, 10).gain, 0, 'el centro no es Nexo');
	for (const pos of [3, 12, 15]) { const s3 = t.nuevo(); t.mano(s3, P, [1,1,1,1]); eq(t.jugar(s3, P, pos, 10).gain, 1, 'esquina ' + pos); }
});
pruebaBonos('NEXO desactivado: la esquina no da nada; NEXUS_CELLS configurable', t => {
	const s = t.nuevo(); t.mano(s, P, [1,1,1,1]); eq(t.jugar(s, P, 0, 10).gain, 0);
	solo(t, 'NEXO'); t.Game.NEXUS_CELLS = [5];
	const s2 = t.nuevo(); t.mano(s2, P, [1,1,1,1]); eq(t.jugar(s2, P, 0, 10).gain, 0, 'ya no es Nexo');
	const s3 = t.nuevo(); t.mano(s3, P, [1,1,1,1]); eq(t.jugar(s3, P, 5, 10).gain, 1, 'ahora el 5 sí');
	t.Game.NEXUS_CELLS = null; const s4 = t.nuevo(); t.mano(s4, P, [1,1,1,1]); eq(t.jugar(s4, P, 15, 10).gain, 1, 'null = esquinas del tablero');
});
pruebaBonos('NEXO es compatible con una casilla elemental y no cuenta para Combo (salvo que se añada a COMBO_COUNTS)', t => {
	solo(t, 'NEXO', 'SUPER', 'COMBO'); const mk = () => { const s = t.nuevo(); s.elements[0] = t.Engine.ELEMENTS.FUEGO; rival(t, s, 1, 4); t.mano(s, P, [10,10,10,10], 'FUEGO'); return s; };
	let r = t.jugar(mk(), P, 0, 30); eq(J(bonos(r.events)), '{"NEXO":1,"SUPER":1}', 'esquina elemental: Nexo y captura 2 -> Super; sin Combo'); eq(r.gain, 2);
	t.Game.COMBO_COUNTS = ['PLUS', 'SUPER', 'NEXO']; r = t.jugar(mk(), P, 0, 30); eq(r.gain, 3); eq(bono(r.events, 'COMBO').cantidad, 1);
});
pruebaBonos('NEXO no se da si el tablero se llena sin líneas (sin bonos de jugada) ni a quien pierde al pagar', t => {
	solo(t, 'NEXO'); const s = t.nuevo(); for (let i = 1; i < 16; i++) t.poner(s, i, PATRON[i]); t.mano(s, P, [1,1,1,1]);
	const m = s.player.mana; const r = t.jugar(s, P, 0, 10); eq(has(r.events, 'fullBoard'), true); eq(s.player.mana, 10 - 1, 'sin Nexo'); eq(bono(r.events, 'NEXO'), undefined);
	const s2 = t.nuevo(); t.mano(s2, P, [4,4,4,4]); const r2 = t.jugar(s2, P, 0, 4); eq(s2.loser, P); eq(has(r2.events, 'bonus'), false, 'perdió al pagar: sin bonus');
});

// ---------- BONOS NUEVOS (fase 1 de «bonos y combos»: TRIADA, VINCULO, ASEDIO, RACHA, UMBRAL) y MULTIPLICADORES ----------
/** Juega la carta 0 de la mano del azul en `pos` comprobando que la vista previa da el mismo total que la resolución. */
function jug2(t, s, pos, mana) {
	s.turn = P; s.player.mana = mana; const pv = t.Engine.preview(s, 0, pos); const r = t.jugar(s, P, pos, mana);
	eq(pv.combo.total, r.gain, 'preview = resolve'); return r;
}
/** Fila 0 con los costes dados: todas menos la última ya puestas (casillas 0..n-2) y la última en la mano (se coloca en n-1). */
function fila(t, costos) {
	const s = t.nuevo(), n = costos.length;
	for (let i = 0; i < n - 1; i++) t.poner(s, i, P).mana = costos[i];
	t.mano(s, P, [1,1,1,1]).mana = costos[n - 1];
	return s;
}
const jugFila = (t, costos) => jug2(t, fila(t, costos), costos.length - 1, 30);
pruebaBonos('TRIADA: línea con el mismo coste da +(n-2); costes distintos no', t => {
	solo(t, 'TRIADA');
	const r = jugFila(t, [3, 3, 3]); eq(J(bonos(r.events)), '{"TRIADA":1}'); eq(J(bono(r.events, 'TRIADA').origen), '[0,1,2]'); eq(r.gain, 1);
	eq(jugFila(t, [2, 2, 2, 2]).gain, 2, 'línea de 4 = +2 (una sola línea)');
	eq(jugFila(t, [3, 3, 4]).gain, 0); eq(jugFila(t, [2, 2, 2, 3]).gain, 0);
	todoApagado(t.Game); eq(jugFila(t, [3, 3, 3]).gain, 0, 'apagado');
});
pruebaBonos('VINCULO: carta elemental con 1 / 2 / 3 o más vecinas tuyas del mismo elemento da +1 / +2 / +3; neutral o elementos distintos no', t => {
	solo(t, 'VINCULO');
	const con = (vecinas, elem, resto) => { const s = t.nuevo(); vecinas.forEach(p => t.poner(s, p, P, null, 'FUEGO')); (resto || []).forEach(p => t.poner(s, p, P, null, 'AGUA')); t.mano(s, P, [1,1,1,1], elem); return jug2(t, s, 5, 30); };
	let r = con([1], 'FUEGO'); eq(bono(r.events, 'VINCULO').cantidad, 1); eq(J(bono(r.events, 'VINCULO').cartas), '[1]'); eq(J(bono(r.events, 'VINCULO').origen), '[5,1]');
	eq(con([1, 4], 'FUEGO').gain, 2); eq(con([1, 4, 6], 'FUEGO').gain, 3); eq(con([1, 4, 6, 9], 'FUEGO').gain, 3, '4 vecinas = 3');
	eq(con([1], 'NEUTRAL').gain, 0, 'carta neutral'); eq(con([], 'FUEGO', [1, 4]).gain, 0, 'vecinas de otro elemento'); eq(con([1], 'FUEGO', [4, 6]).gain, 1, 'solo cuentan las del mismo elemento');
	// una vecina rival del mismo elemento que la carta captura cuenta (se evalúa tras las capturas); una rival que no se captura, no
	let s = t.nuevo(); t.poner(s, 4, O, [1,1,1,1], 'FUEGO'); t.mano(s, P, [10,10,10,10], 'FUEGO'); r = jug2(t, s, 5, 30); eq(r.events.filter(e => e.type === 'capture').length, 1); eq(r.gain, 1, 'la capturada cuenta');
	s = t.nuevo(); t.poner(s, 4, O, [10,10,10,10], 'FUEGO'); t.mano(s, P, [1,1,1,1], 'FUEGO'); eq(jug2(t, s, 5, 30).gain, 0, 'rival no capturada');
	t.Game.VINCULO_NIVELES = [2, 4, 6]; eq(con([1, 4], 'FUEGO').gain, 4, 'VINCULO_NIVELES');
	todoApagado(t.Game); eq(con([1], 'FUEGO').gain, 0, 'apagado');
});
pruebaBonos('ASEDIO: +2 por carta capturada con sus 4 vecinas tuyas; el borde no cuenta salvo ASEDIO_BORDES', t => {
	solo(t, 'ASEDIO');
	const montar = vecinas => { const s = t.nuevo(); t.poner(s, 5, O, [1,1,1,1]); vecinas.forEach(p => t.poner(s, p, P)); t.mano(s, P, [10,10,10,10]); return s; };
	let r = jug2(t, montar([1, 4, 6]), 9, 30); eq(bono(r.events, 'ASEDIO').cantidad, 2); eq(J(bono(r.events, 'ASEDIO').cartas), '[5]'); eq(r.gain, 2);
	eq(jug2(t, montar([1, 4]), 9, 30).gain, 0, 'una vecina vacía'); let s = montar([1, 4, 6]); t.poner(s, 9, O, [10,10,10,10]); t.mano(s, P, [10,10,10,10]); eq(jug2(t, s, 10, 30).gain, 0, 'la 5 no se captura desde la 10 (no es vecina)');
	// dos cartas capturadas rodeadas suman
	s = t.nuevo(); t.poner(s, 5, O, [1,1,1,1]); t.poner(s, 6, O, [1,1,1,1]); [1, 2, 4, 9, 10].forEach(p => t.poner(s, p, P)); t.mano(s, P, [10,10,10,10]); r = jug2(t, s, 7, 30);
	eq(r.events.filter(e => e.type === 'capture').length, 1, 'solo la 6 es vecina de la 7'); eq(r.gain, 0, 'la 6 tiene vecina vacía (la 7 es la colocada: sí; la 5 es rival: no)');
	// borde: carta capturada en la casilla 0 con vecinas 1 (colocada) y 4
	const borde = () => { const s2 = t.nuevo(); t.poner(s2, 0, O, [1,1,1,1]); t.poner(s2, 4, P); t.mano(s2, P, [10,10,10,10]); return s2; };
	t.Game.ASEDIO_BORDES = false; eq(jug2(t, borde(), 1, 30).gain, 0, 'borde: nunca cuenta'); t.Game.ASEDIO_BORDES = true; eq(jug2(t, borde(), 1, 30).gain, 2, 'ASEDIO_BORDES: el borde es lado cerrado');
	t.Game.ASEDIO_VALUE = 3; eq(jug2(t, borde(), 1, 30).gain, 3);
	todoApagado(t.Game); eq(jug2(t, montar([1, 4, 6]), 9, 30).gain, 0, 'apagado');
});
/** Turnos del azul para RACHA. Cada uno devuelve los eventos de la jugada y deja el turno pasado. */
const rachaLinea = (t, s, f) => { const b = f * 4; t.poner(s, b, P); t.poner(s, b + 1, P); t.mano(s, P, [1,1,1,1]); const r = t.jugar(s, P, b + 2, 20); pasar(t, s); return r.events; };
const rachaNada = (t, s, pos) => { t.mano(s, P, [1,1,1,1]); const r = t.jugar(s, P, pos, 20); pasar(t, s); return r.events; };
const rachaEv = (ev, tipo) => ev.filter(e => e.type === tipo);
pruebaBonos('RACHA (línea): crece turno a turno (+1, +2...), con sus eventos, y se rompe con rachaRota', t => {
	solo(t, 'RACHA'); const s = t.nuevo();
	let ev = rachaLinea(t, s, 0); eq(bono(ev, 'RACHA'), undefined, '1.er turno: sin bono'); eq(J(rachaEv(ev, 'racha').map(e => [e.jugador, e.nivel])), '[[true,1]]'); eq(s.player.racha, 1);
	ev = rachaLinea(t, s, 1); eq(bono(ev, 'RACHA').cantidad, 1); eq(bono(ev, 'RACHA').nivel, 2); eq(rachaEv(ev, 'racha')[0].nivel, 2);
	ev = rachaLinea(t, s, 2); eq(bono(ev, 'RACHA').cantidad, 2); eq(s.player.racha, 3);
	ev = rachaNada(t, s, 15); eq(bono(ev, 'RACHA'), undefined); eq(rachaEv(ev, 'racha').length, 0); eq(J(rachaEv(ev, 'rachaRota').map(e => [e.jugador, e.nivel])), '[[true,3]]'); eq(s.player.racha, 0);
	ev = rachaLinea(t, s, 0); eq(bono(ev, 'RACHA'), undefined, 'vuelve a empezar'); eq(s.player.racha, 1);
	eq(s.opponent.racha, 0, 'la del rival no cambia');
});
pruebaBonos('RACHA: tope RACHA_MAX; romper una racha de 1 no emite rachaRota; con la regla apagada el contador no se mueve', t => {
	solo(t, 'RACHA'); t.Game.RACHA_MAX = 1; let s = t.nuevo();
	rachaLinea(t, s, 0); rachaLinea(t, s, 1); eq(bono(rachaLinea(t, s, 2), 'RACHA').cantidad, 1, 'tope 1'); eq(bono(rachaLinea(t, s, 0), 'RACHA').cantidad, 1);
	s = t.nuevo(); rachaLinea(t, s, 0); const ev = rachaNada(t, s, 15); eq(rachaEv(ev, 'rachaRota').length, 0, 'la racha anterior era 1'); eq(s.player.racha, 0);
	todoApagado(t.Game); s = t.nuevo(); const e2 = rachaLinea(t, s, 0); eq(s.player.racha, 0); eq(rachaEv(e2, 'racha').length, 0);
});
pruebaBonos('RACHA: con tablero lleno sin líneas no hay bonos de jugada pero el contador se actualiza', t => {
	solo(t, 'RACHA'); const s = t.nuevo(); s.player.racha = 2;
	for (let i = 1; i < 16; i++) t.poner(s, i, PATRON[i]); t.mano(s, P, [1,1,1,1]);
	const r = t.jugar(s, P, 0, 30); eq(has(r.events, 'fullBoard'), true); eq(has(r.events, 'bonus'), false, 'sin bonos de jugada');
	eq(s.player.racha, 0, 'sin línea: la racha se rompe'); eq(rachaEv(r.events, 'rachaRota')[0].nivel, 2);
});
/** Cementerio de `n` cartas del azul (coste 1 cada una) y turno del azul. */
const conCementerio = (t, n) => { const s = t.nuevo(); for (let i = 0; i < n; i++) s.player.graveyard.push(t.carta([1,1,1,1])); return s; };
pruebaBonos('UMBRAL: al exhumar con >= 7 cartas en el cementerio (antes de exhumar) +1 después de EXHUMAR; con 6 no', t => {
	solo(t, 'EXHUMAR', 'UMBRAL'); t.Game.EXHUMAR_PER_TURN = null;
	let s = conCementerio(t, 7), m0 = s.player.mana; let ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events;
	eq(ev.filter(e => e.type === 'bonus').map(e => e.tipo).join(), 'EXHUMAR,UMBRAL'); eq(bono(ev, 'UMBRAL').cantidad, 1); eq(bono(ev, 'UMBRAL').origen, 'cementerio'); eq(s.player.mana, m0 + 1 + 1); eq(bono(ev, 'UMBRAL').mana, m0 + 2);
	s = conCementerio(t, 6); ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events; eq(bono(ev, 'UMBRAL'), undefined, '6 cartas: no'); eq(has(ev, 'combo'), false, 'no es bono de jugada');
	s = conCementerio(t, 8); const m1 = s.player.mana; for (let i = 0; i < 3; i++) t.Engine.apply(s, {type: 'exhume', index: 0}); eq(s.player.mana, m1 + 3 + 2, 'ven 8 y 7 cartas (+1 cada una); la tercera ve 6');
	t.Game.UMBRAL_MIN = 5; s = conCementerio(t, 6); eq(bono(t.Engine.apply(s, {type: 'exhume', index: 0}).events, 'UMBRAL').cantidad, 1, 'UMBRAL_MIN'); t.Game.UMBRAL_MIN = 7;
	t.Game.UMBRAL_VALUE = 3; s = conCementerio(t, 7); eq(bono(t.Engine.apply(s, {type: 'exhume', index: 0}).events, 'UMBRAL').cantidad, 3);
	eq(t.Engine.umbralMana(7, t.Game), 3); eq(t.Engine.umbralMana(6, t.Game), 0); todoApagado(t.Game); t.Game.BONUS_EXHUMAR = true; s = conCementerio(t, 9); eq(bono(t.Engine.apply(s, {type: 'exhume', index: 0}).events, 'UMBRAL'), undefined, 'apagado');
});
pruebaBonos('UMBRAL cuenta en SIN JUGADAS (hasLegalPlay / legalPlayAfter)', t => {
	solo(t, 'EXHUMAR'); const mk = () => { const s = conCementerio(t, 7); s.player.hand.length = 0; s.player.mana = 4; t.mano(s, P, [1,1,1,1]).mana = 5; return s; };
	eq(t.Engine.hasLegalPlay(mk()), false, 'sin Umbral: 4 + 1 de exhumar - 5 = 0'); eq(t.Engine.legalPlayAfter(mk(), {type: 'exhume', index: 0}), false);
	t.Game.BONUS_UMBRAL = true; eq(t.Engine.hasLegalPlay(mk()), true, 'con Umbral: 4 + 1 + 1 - 5 = 1'); eq(t.Engine.legalPlayAfter(mk(), {type: 'exhume', index: 0}), true);
	const s6 = conCementerio(t, 6); s6.player.hand.length = 0; s6.player.mana = 4; t.mano(s6, P, [1,1,1,1]).mana = 5; eq(t.Engine.hasLegalPlay(s6), false, '6 cartas: sin extra');
});
/** Un NEXO (+1) en la esquina 0 con un solo bono: base 1. */
const nexo1 = (t, vidaAzul, vidaRojo) => { const s = t.nuevo(); s.opponent.damage = 20 - vidaAzul; s.player.damage = 20 - vidaRojo; t.mano(s, P, [1,1,1,1]); return s; };
pruebaBonos('RESILIENCIA (absoluta): con vida propia <= RESILIENCIA_VIDA la suma de los bonos se multiplica por 2; el evento sale antes de "combo"', t => {
	solo(t, 'NEXO', 'RESILIENCIA'); const s = nexo1(t, 5, 20); const r = jug2(t, s, 0, 30);
	eq(r.gain, 2); eq(bono(r.events, 'NEXO').cantidad, 1, 'el bono conserva su cantidad'); const m = r.events.find(e => e.type === 'multiplicador');
	eq(J(m.tipos), '["RESILIENCIA"]'); eq(m.base, 1); eq(m.multiplicador, 2); eq(m.total, 2); eq(m.extra, 1); eq(m.jugador, P); eq(m.mana, s.player.mana);
	eq(r.events.map(e => e.type).filter(x => x === 'bonus' || x === 'multiplicador' || x === 'combo').join(), 'bonus,multiplicador,combo');
	const c = r.events.find(e => e.type === 'combo').combo; eq(c.base, 1); eq(c.multiplicador, 2); eq(c.total, 2); eq(J(c.tiposMultiplicador), '["RESILIENCIA"]');
	eq(jug2(t, nexo1(t, 6, 20), 0, 30).gain, 1, 'vida 6: no'); t.Game.RESILIENCIA_VIDA = 6; eq(jug2(t, nexo1(t, 6, 20), 0, 30).gain, 2, 'RESILIENCIA_VIDA'); t.Game.RESILIENCIA_VIDA = 5;
	const sn = nexo1(t, 5, 20); t.mano(sn, P, [1,1,1,1]); const r0 = jug2(t, sn, 5, 30); eq(r0.gain, 0, 'sin bonos (base 0)'); eq(has(r0.events, 'multiplicador'), false);
	todoApagado(t.Game); t.Game.BONUS_NEXO = true; eq(jug2(t, nexo1(t, 5, 20), 0, 30).gain, 1, 'apagada');
});
pruebaBonos('RESILIENCIA (relativa): vida rival - propia >= RESILIENCIA_DIFERENCIA, con las vidas antes del daño de la jugada', t => {
	solo(t, 'NEXO', 'RESILIENCIA'); t.Game.RESILIENCIA_MODO = 'relativo';
	eq(jug2(t, nexo1(t, 15, 20), 0, 30).gain, 2, 'diferencia 5'); eq(jug2(t, nexo1(t, 16, 20), 0, 30).gain, 1, 'diferencia 4'); eq(jug2(t, nexo1(t, 5, 5), 0, 30).gain, 1, 'poca vida pero sin diferencia: no vale el modo absoluto');
	// la línea de esta jugada baja la vida del rival (20 -> 17) pero se usa la de antes: 15 contra 20 = diferencia 5
	const s = nexo1(t, 15, 20); t.poner(s, 1, P); t.poner(s, 2, P); const r = jug2(t, s, 0, 30); eq(s.player.damage, 3); eq(r.gain, 2, 'diferencia medida antes del daño');
	t.Game.RESILIENCIA_DIFERENCIA = 3; eq(jug2(t, nexo1(t, 17, 20), 0, 30).gain, 2); t.Game.RESILIENCIA_MODO = 'absoluto'; eq(jug2(t, nexo1(t, 17, 20), 0, 30).gain, 1, 'modo absoluto: vida 17 no');
});
/** Fila 0 de coste 2 (línea de 4 colocada en la esquina 3): PLUS +1, TRIADA +2, VINCULO +1 (la colocada y su vecina son de fuego). */
const linea4 = (t, vidaAzul) => { const s = fila(t, [2, 2, 2, 2]); s.board[2].element = s.player.hand[0].element = t.Engine.ELEMENTS.FUEGO; s.opponent.damage = 20 - vidaAzul; return s; };
pruebaBonos('ULTRA (nuevo): >= ULTRA_TIPOS tipos distintos de bono de jugada multiplican por 2; NEXO y COMBO no cuentan', t => {
	solo(t, 'PLUS', 'TRIADA', 'VINCULO', 'ULTRA'); let s = linea4(t, 20); let r = jug2(t, s, 3, 30);
	eq(J(bonos(r.events)), '{"PLUS":1,"TRIADA":2,"VINCULO":1}'); eq(r.gain, 8, '(1 + 2 + 1) x 2'); eq(s.player.damage, 4, 'el daño no se multiplica');
	const m = r.events.find(e => e.type === 'multiplicador'); eq(J(m.tipos), '["ULTRA"]'); eq(m.base, 4); eq(m.multiplicador, 2); eq(m.total, 8); eq(m.extra, 4);
	solo(t, 'PLUS', 'TRIADA', 'ULTRA'); r = jug2(t, linea4(t, 20), 3, 30); eq(r.gain, 3, 'solo 2 tipos: sin multiplicador'); eq(has(r.events, 'multiplicador'), false);
	solo(t, 'PLUS', 'TRIADA', 'NEXO', 'COMBO', 'ULTRA'); r = jug2(t, linea4(t, 20), 3, 30); eq(J(bonos(r.events)), '{"COMBO":1,"NEXO":1,"PLUS":1,"TRIADA":2}'); eq(r.gain, 5, 'NEXO y COMBO no cuentan como tipos: 2 tipos'); eq(has(r.events, 'multiplicador'), false);
	solo(t, 'PLUS', 'TRIADA', 'VINCULO', 'ULTRA'); t.Game.ULTRA_TIPOS = 4; eq(jug2(t, linea4(t, 20), 3, 30).gain, 4, 'ULTRA_TIPOS 4'); t.Game.ULTRA_TIPOS = 3;
	todoApagado(t.Game); t.Game.BONUS_PLUS = true; t.Game.BONUS_TRIADA = true; t.Game.BONUS_VINCULO = true; eq(jug2(t, linea4(t, 20), 3, 30).gain, 4, 'ULTRA apagado');
});
pruebaBonos('multiplicadores: x2 + x2 = x3 (suma de factores), tope MULTIPLICADOR_MAX, y no tocan el daño ni Exhumar/Umbral', t => {
	solo(t, 'PLUS', 'TRIADA', 'VINCULO', 'ULTRA', 'RESILIENCIA'); let s = linea4(t, 5); let r = jug2(t, s, 3, 30);
	eq(r.gain, 12, '4 x 3'); let m = r.events.find(e => e.type === 'multiplicador'); eq(J(m.tipos), '["RESILIENCIA","ULTRA"]'); eq(m.multiplicador, 3); eq(m.extra, 8); eq(s.player.damage, 4);
	t.Game.MULTIPLICADOR_MAX = 2; r = jug2(t, linea4(t, 5), 3, 30); eq(r.gain, 8, 'tope 2'); m = r.events.find(e => e.type === 'multiplicador'); eq(J(m.tipos), '["RESILIENCIA","ULTRA"]'); eq(m.multiplicador, 2);
	t.Game.MULTIPLICADOR_MAX = 1; eq(has(jug2(t, linea4(t, 5), 3, 30).events, 'multiplicador'), false, 'tope 1: sin multiplicador'); t.Game.MULTIPLICADOR_MAX = 3;
	// Exhumar y Umbral con RESILIENCIA activa: sin multiplicador
	solo(t, 'EXHUMAR', 'UMBRAL', 'RESILIENCIA'); t.Game.EXHUMAR_PER_TURN = null; s = conCementerio(t, 7); s.opponent.damage = 18; const m0 = s.player.mana;
	const ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events; eq(has(ev, 'multiplicador'), false); eq(s.player.mana, m0 + 2);
	// el sacrificio de la mano tampoco
	solo(t, 'RESILIENCIA'); s = nexo1(t, 5, 20); const m1 = s.player.mana; const ev2 = t.Engine.apply(s, {type: 'sacrifice', index: 0}).events; eq(has(ev2, 'multiplicador'), false); eq(s.player.mana, m1 + ev2.find(e => e.type === 'sacrifice').mana);
});
pruebaBonos('bonos nuevos: la IA (ai.simulate) da el mismo maná que la vista previa (el Umbral de la IA se prueba en prueba_ia.js)', t => {
	solo(t, 'PLUS', 'SUPER', 'COMBO', 'TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'ULTRA', 'RESILIENCIA', 'NEXO', 'EXHUMAR', 'UMBRAL');
	const E = t.Engine; let n = 0;
	for (let semilla = 1; semilla <= 6; semilla++) {
		const s = t.nuevo({seed: semilla}); const costos = [2, 2, 2, 3, 3, 4, 5, 2];
		for (let i = 0; i < 8; i++) { const c = t.poner(s, [0, 1, 4, 5, 6, 9, 10, 15][i], i % 3 ? P : O, [1 + (i % 4), 5, 1 + (i % 3), 5], i % 2 ? 'FUEGO' : 'NEUTRAL'); c.mana = costos[i]; c.uid = 100 + i; }
		s.player.racha = semilla % 4; s.opponent.damage = (semilla * 3) % 17;
		t.mano(s, P, [10, 9, 8, 7], semilla % 2 ? 'FUEGO' : 'AGUA').mana = 2 + (semilla % 3); t.mano(s, P, [3, 3, 3, 3], 'FUEGO').mana = 3; s.player.mana = 30;
		const ia = new t.BalancedAI(s.player.hand, s.board, s.elements);
		ia.update(0, 0, 30, 20, 20, {graveyard: s.player.graveyard, thisLife: E.life(s, P), thatLife: E.life(s, O), mods: E.turnModifiers(s, P)});
		for (const pos of [2, 3, 7, 8, 11, 12, 13, 14]) for (let h = 0; h < s.player.hand.length; h++) {
			const pv = E.preview(s, h, pos); if (!pv.valid || pv.fullBoard) continue;
			eq(ia.simulate(s.player.hand[h], pos).manaGain, pv.combo.total, 'simulate = preview (semilla ' + semilla + ', casilla ' + pos + ')'); n++;
		}
	}
	eq(n > 30, true, 'se compararon jugadas');
});
pruebaBonos('REPETICIÓN: una partida IA contra IA con TODOS los bonos nuevos encendidos se repite idéntica con Engine.replay', t => {
	const {jugarPartida, crearPartida} = require('./partida_ia.js');
	for (const k of ['TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL', 'RESILIENCIA', 'ULTRA', 'PLUS', 'SUPER', 'ELEMENTAL', 'COMBO', 'NEXO', 'EXHUMAR']) t.Game['BONUS_' + k] = true;
	let nuevos = 0;
	for (const semilla of [11, 12, 13]) {
		const s = crearPartida(t, semilla); jugarPartida(t, s, 'BALANCED', 'OFFENSIVE', {registro: true});
		for (const k of ['TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL']) nuevos += s.reg.bonos[k].veces[0] + s.reg.bonos[k].veces[1];
		const r = t.Engine.replay({rules: t.Game, seed: semilla, catalog: t.Game.CARTAS}, s.history).state;
		const firma = x => J([x.loser, x.loseReason, x.history.length, t.Engine.life(x, P), t.Engine.life(x, O), x.player.mana, x.opponent.mana, x.player.racha, x.opponent.racha, x.player.graveyard.length, x.opponent.graveyard.length, x.board.map(c => c ? c.uid : 0)]);
		eq(firma(r), firma(s), 'semilla ' + semilla);
	}
	eq(nuevos > 0, true, 'las partidas usaron los bonos nuevos (' + nuevos + ')');
});

// ---------- ELEMENTAL (PRISMA / AFINIDAD / ELEMENTAL) ----------
const linea3 = (t, a, b, c) => { const s = t.nuevo(); t.poner(s, 0, P, null, a); t.poner(s, 1, P, null, b); t.mano(s, P, [1,1,1,1], c); return t.jugar(s, P, 2, 10); };
pruebaBonos('ELEMENTAL nivel 3: línea de 3 de un solo elemento da +3', t => {
	solo(t, 'ELEMENTAL'); const r = linea3(t, 'FUEGO', 'FUEGO', 'FUEGO'); const b = bono(r.events, 'ELEMENTAL');
	eq(b.cantidad, 3); eq(b.nivel, 3); eq(r.gain, 3); eq(J(b.origen), '[0,1,2]');
});
pruebaBonos('ELEMENTAL nivel 2 (AFINIDAD): dos iguales y otra distinta da +2', t => {
	solo(t, 'ELEMENTAL'); for (const [a, b, c] of [['FUEGO', 'FUEGO', 'AGUA'], ['FUEGO', 'AGUA', 'FUEGO'], ['AGUA', 'FUEGO', 'FUEGO']]) {
		const bn = bono(linea3(t, a, b, c).events, 'ELEMENTAL'); eq(bn.cantidad, 2); eq(bn.nivel, 2);
	}
});
pruebaBonos('ELEMENTAL nivel 1 (PRISMA): todas elementales y distintas da +1', t => {
	solo(t, 'ELEMENTAL'); const b = bono(linea3(t, 'FUEGO', 'AGUA', 'TIERRA').events, 'ELEMENTAL'); eq(b.cantidad, 1); eq(b.nivel, 1);
});
pruebaBonos('ELEMENTAL: una carta neutral anula la línea; el elemento de la CASILLA no cuenta, el de la carta sí', t => {
	solo(t, 'ELEMENTAL'); eq(linea3(t, 'FUEGO', 'FUEGO', 'NEUTRAL').gain, 0); eq(linea3(t, 'NEUTRAL', 'NEUTRAL', 'NEUTRAL').gain, 0);
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.elements[2] = t.Engine.ELEMENTS.FUEGO;
	eq(t.jugar(s, P, 2, 10).gain, 0, 'casilla de fuego pero cartas neutrales');
});
pruebaBonos('ELEMENTAL en línea de 4: mismo criterio (AAAB = +2, ABCD = +1, AAAA = +3)', t => {
	solo(t, 'ELEMENTAL'); const mk = els => { const s = t.nuevo(); [0, 1, 3].forEach((p, i) => t.poner(s, p, P, null, els[i])); t.mano(s, P, [1,1,1,1], els[3]); return t.jugar(s, P, 2, 10).events; };
	eq(bono(mk(['FUEGO', 'FUEGO', 'AGUA', 'FUEGO']), 'ELEMENTAL').cantidad, 2); eq(bono(mk(['FUEGO', 'AGUA', 'TIERRA', 'RAYO']), 'ELEMENTAL').cantidad, 1);
	eq(bono(mk(['FUEGO', 'FUEGO', 'FUEGO', 'FUEGO']), 'ELEMENTAL').cantidad, 3); eq(bono(mk(['FUEGO', 'FUEGO', 'AGUA', 'AGUA']), 'ELEMENTAL').cantidad, 2);
});
pruebaBonos('ELEMENTAL en líneas que se cruzan: se suma por línea (la carta compartida cuenta en ambas) y el texto muestra el mejor nivel', t => {
	solo(t, 'ELEMENTAL');
	// fila 0 (0,1,2) todas FUEGO -> +3; columna 2 (2,6,10): FUEGO, AGUA, TIERRA -> +1; la carta de la casilla 2 es de FUEGO
	const s = t.nuevo(); t.poner(s, 0, P, null, 'FUEGO'); t.poner(s, 1, P, null, 'FUEGO'); t.poner(s, 6, P, null, 'AGUA'); t.poner(s, 10, P, null, 'TIERRA');
	t.mano(s, P, [1,1,1,1], 'FUEGO'); const r = t.jugar(s, P, 2, 10); const b = bono(r.events, 'ELEMENTAL');
	eq(b.cantidad, 4); eq(b.nivel, 3, 'mejor nivel'); eq(r.events.filter(e => e.type === 'bonus' && e.tipo === 'ELEMENTAL').length, 1, 'un solo evento'); eq(J(b.origen.sort((x, y) => x - y)), '[0,1,2,6,10]');
	// las dos líneas de nivel 1 y 2: +1 +2 = +3, nivel 2
	const s2 = t.nuevo(); t.poner(s2, 0, P, null, 'FUEGO'); t.poner(s2, 1, P, null, 'AGUA'); t.poner(s2, 6, P, null, 'AGUA'); t.poner(s2, 10, P, null, 'AGUA');
	t.mano(s2, P, [1,1,1,1], 'TIERRA'); const b2 = bono(t.jugar(s2, P, 2, 10).events, 'ELEMENTAL'); eq(b2.cantidad, 3, 'fila FUEGO,AGUA,TIERRA +1; columna TIERRA,AGUA,AGUA +2'); eq(b2.nivel, 2);
});
pruebaBonos('ELEMENTAL desactivado, y los niveles se pueden configurar (0 = ese nivel no da)', t => {
	const s = t.nuevo(); t.poner(s, 0, P, null, 'FUEGO'); t.poner(s, 1, P, null, 'FUEGO'); t.mano(s, P, [1,1,1,1], 'FUEGO'); eq(t.jugar(s, P, 2, 10).gain, 0);
	solo(t, 'ELEMENTAL'); t.Game.BONUS_ELEMENTAL_LEVELS = [5, 6, 7]; eq(linea3(t, 'FUEGO', 'FUEGO', 'FUEGO').gain, 7); eq(linea3(t, 'FUEGO', 'AGUA', 'TIERRA').gain, 5);
	t.Game.BONUS_ELEMENTAL_LEVELS = [0, 0, 1]; eq(linea3(t, 'FUEGO', 'AGUA', 'TIERRA').gain, 0, 'nivel 1 en 0'); eq(linea3(t, 'FUEGO', 'FUEGO', 'FUEGO').gain, 1);
});

// ---------- SUPER y DOMINIO (24-nov-2026) ----------
pruebaDefecto('SUPER (24-nov-2026): voltear 2 cartas +1, 3 cartas +2, 4 cartas +3', t => {
	for (const [vecinas, esperado] of [[[1], undefined], [[1, 4], 1], [[1, 4, 6], 2], [[1, 4, 6, 9], 3]]) {
		const s = t.nuevo(); rival(t, s, ...vecinas); t.mano(s, P, [5, 5, 5, 5]); const r = t.jugar(s, P, 5, 20);
		eq(r.events.filter(e => e.type === 'capture').length, vecinas.length, vecinas.length + ' capturas');
		const b = bono(r.events, 'SUPER'); eq(b ? b.cantidad : undefined, esperado, vecinas.length + ' cartas volteadas');
	}
});
pruebaDefecto('DOMINIO (24-nov-2026): +1 al capturar una carta por su lado A debilitado (−1 por el elemento); capturar CON un A no cuenta', t => {
	const F = t.Engine.ELEMENTS.FUEGO; eq(t.Engine.DEFAULT_RULES.DOMINIO_MODE, 'defense');
	let s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, O, [1, 1, 1, 10]); t.mano(s, P, [1, 10, 1, 1]);   // su A (izquierda) vale 9 en casilla de Fuego; mi A normal (10) lo vence
	let r = t.jugar(s, P, 0, 20); eq(s.board[1].owner, P, 'el A normal vence al A debilitado'); eq(bono(r.events, 'DOMINIO').cantidad, 1); eq(J(bono(r.events, 'DOMINIO').cartas), '[1]');
	s = t.nuevo(); t.poner(s, 1, O, [1, 1, 1, 10]); t.mano(s, P, [1, 10, 1, 1]); r = t.jugar(s, P, 0, 20);
	eq(s.board[1].owner, O, 'A contra A sin elemento: empate, no captura'); eq(bono(r.events, 'DOMINIO'), undefined);
	s = t.nuevo(); rival(t, s, 1); t.mano(s, P, [10, 10, 10, 10]); r = t.jugar(s, P, 0, 20);
	eq(s.board[1].owner, P); eq(bono(r.events, 'DOMINIO'), undefined, 'capturar CON tu A ya no da DOMINIO');
	s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, O, [1, 1, 1, 10]); t.mano(s, P, [1, 9, 1, 1]); r = t.jugar(s, P, 0, 20);
	eq(s.board[1].owner, O, 'un 9 empata con el A debilitado (9): no captura'); eq(bono(r.events, 'DOMINIO'), undefined);
	t.Game.DOMINIO_MODE = 'attack'; s = t.nuevo(); rival(t, s, 1); t.mano(s, P, [10, 10, 10, 10]); eq(bono(t.jugar(s, P, 0, 20).events, 'DOMINIO').cantidad, 1, 'modo anterior');
});
// ---------- DOMINIO (modo anterior, DOMINIO_MODE "attack") y HUMILLACIÓN (valor IMPRESO) ----------
pruebaBonos('DOMINIO activo: capturar con un lado impreso A (10) da +1 por carta; con otro lado no', t => {
	solo(t, 'DOMINIO'); let s = t.nuevo(); rival(t, s, 1); t.mano(s, P, [1,10,1,1]);   // lado derecho 10 contra la carta de la casilla 1... se coloca en 0
	let r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true); eq(r.gain - 0, 1 - 0 + 0 === 1 ? r.gain : 0); eq(J(bonos(r.events)), '{"DOMINIO":1}'); eq(J(bono(r.events, 'DOMINIO').cartas), '[1]'); eq(J(bono(r.events, 'DOMINIO').origen), '[0]');
	s = t.nuevo(); rival(t, s, 1); t.mano(s, P, [10,9,10,10]); r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true); eq(J(bonos(r.events)), '{}', 'captura con el 9: sin Dominio');
	s = t.nuevo(); rival(t, s, 1, 4); t.mano(s, P, [10,10,10,10]); eq(bono(t.jugar(s, P, 0, 20).events, 'DOMINIO').cantidad, 2, 'dos cartas capturadas con 10');
});
pruebaBonos('DOMINIO usa el valor IMPRESO: un 9 que vale 10 por el elemento de la casilla no cuenta; un 10 penalizado a 9 sí', t => {
	solo(t, 'DOMINIO'); let s = t.nuevo(); s.elements[0] = t.Engine.ELEMENTS.FUEGO; rival(t, s, 1); t.mano(s, P, [1,9,1,1], 'FUEGO');
	let r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true, 'el 9+1 captura'); eq(J(bonos(r.events)), '{}');
	s = t.nuevo(); s.elements[0] = t.Engine.ELEMENTS.FUEGO; rival(t, s, 1); t.mano(s, P, [1,10,1,1], 'AGUA');
	r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true, 'el 10-1 = 9 captura'); eq(J(bonos(r.events)), '{"DOMINIO":1}');
});
pruebaBonos('ELEMENTO DE LA CASILLA (P-20): una carta NEUTRAL también recibe −1, al atacar y al defender; la del mismo elemento +1', t => {
	const F = t.Engine.ELEMENTS.FUEGO;
	// atacar: un 6 contra un 5 (casilla 1 sin elemento)
	let s = t.nuevo(); t.poner(s, 1, O, [5,5,5,5]); t.mano(s, P, [6,6,6,6]);
	eq(has(t.jugar(s, P, 0, 20).events, 'capture'), true, 'casilla sin elemento: 6 > 5 captura');
	s = t.nuevo(); s.elements[0] = F; t.poner(s, 1, O, [5,5,5,5]); t.mano(s, P, [6,6,6,6]);
	eq(has(t.jugar(s, P, 0, 20).events, 'capture'), false, 'neutral en casilla de fuego: 6 - 1 = 5, empate, no captura');
	s = t.nuevo(); s.elements[0] = F; t.poner(s, 1, O, [5,5,5,5]); t.mano(s, P, [5,5,5,5], 'FUEGO');
	eq(has(t.jugar(s, P, 0, 20).events, 'capture'), true, 'fuego en casilla de fuego: 5 + 1 = 6 captura');
	// defender: la carta neutral del rival en casilla de fuego vale 5 - 1 = 4
	s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, O, [5,5,5,5]); t.mano(s, P, [5,5,5,5]);
	eq(has(t.jugar(s, P, 0, 20).events, 'capture'), true, 'defensora neutral en casilla de fuego: 5 > 4, captura');
	// la vista previa da el mismo −1 a la carta neutral
	s = t.nuevo(); s.elements[0] = F; t.mano(s, P, [6,6,6,6]);
	s.turn = P; s.phase = "turn"; const pv = t.Engine.preview(s, 0, 0);
	eq(pv.element && pv.element.bonus, -1, 'preview: −1 para la carta neutral');
});
pruebaBonos('DOMINIO desactivado: sin bonus', t => {
	let s = t.nuevo(); rival(t, s, 1); t.mano(s, P, [1,10,1,1]); eq(t.jugar(s, P, 0, 20).gain, 0);
});
pruebaBonos('HUMILLACIÓN es alcanzable con las reglas de elementos actuales: un 1 impreso captura un 1 en casilla elemental ajena (1-1 = 0)', t => {
	solo(t, 'HUMILLACION'); const s = t.nuevo(); s.elements[1] = t.Engine.ELEMENTS.FUEGO;   // la casilla 1 es de fuego
	t.poner(s, 1, O, [1,1,1,1]);   // carta neutral (cualquiera que no sea de fuego): su lado vale 1 - 1 = 0 en esa casilla
	t.mano(s, P, [1,1,1,1]);        // se coloca en la casilla 0 (neutral): su lado derecho vale 1 > 0
	const r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true, 'captura 1 contra 0'); const b = bono(r.events, 'HUMILLACION');
	eq(b.cantidad, 2); eq(J(b.cartas), '[1]'); eq(J(b.origen), '[0]'); eq(r.gain, 2);
	// con una carta de FUEGO en esa casilla vale 2: no se captura
	const s2 = t.nuevo(); s2.elements[1] = t.Engine.ELEMENTS.FUEGO; t.poner(s2, 1, O, [1,1,1,1], 'FUEGO'); t.mano(s2, P, [1,1,1,1]); eq(has(t.jugar(s2, P, 0, 20).events, 'capture'), false);
});
pruebaBonos('HUMILLACIÓN usa el valor impreso 1 (un 2 penalizado a 1 no cuenta) y puede sumarse a DOMINIO en la misma jugada', t => {
	solo(t, 'HUMILLACION', 'DOMINIO', 'COMBO'); let s = t.nuevo(); s.elements[1] = t.Engine.ELEMENTS.FUEGO; t.poner(s, 1, O, [1,1,1,1]); t.mano(s, P, [1,2,1,1], 'AGUA');
	// el 2 en casilla neutral vale 2 > 0: captura con valor impreso 2 -> nada
	let r = t.jugar(s, P, 0, 20); eq(has(r.events, 'capture'), true); eq(J(bonos(r.events)), '{}');
	// carta colocada en 5: arriba (1) contra una carta en 1 (casilla de fuego, vale 0) -> HUMILLACIÓN; a la izquierda (10) contra la 4 -> DOMINIO
	s = t.nuevo(); s.elements[1] = t.Engine.ELEMENTS.FUEGO; t.poner(s, 1, O, [1,1,1,1]); t.poner(s, 4, O, [1,1,1,1]); t.mano(s, P, [1,1,1,10]);
	r = t.jugar(s, P, 5, 20); eq(J(bonos(r.events)), '{"COMBO":1,"DOMINIO":1,"HUMILLACION":2}'); eq(r.gain, 4);
	eq(r.events.filter(e => e.type === 'bonus').map(e => e.tipo).join(), 'DOMINIO,HUMILLACION,COMBO', 'orden: menor a mayor, COMBO al final');
});
pruebaBonos('HUMILLACIÓN desactivada: sin bonus', t => {
	const s = t.nuevo(); s.elements[1] = t.Engine.ELEMENTS.FUEGO; t.poner(s, 1, O, [1,1,1,1]); t.mano(s, P, [1,1,1,1]); eq(t.jugar(s, P, 0, 20).gain, 0);
});

// ---------- SUPER y PLUS se pueden desactivar ----------
pruebaBonos('PLUS y SUPER: se pueden desactivar por separado', t => {
	const mkPlus = () => { const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.poner(s, 3, P); t.mano(s, P, [1,1,1,1]); return s; };
	const mkSuper = () => { const s = t.nuevo(); rival(t, s, 1, 4, 6); t.mano(s, P, [10,10,10,10]); return s; };
	eq(t.jugar(mkPlus(), P, 2, 20).gain, 0); eq(t.jugar(mkSuper(), P, 5, 20).gain, 0);
	solo(t, 'PLUS'); eq(t.jugar(mkPlus(), P, 2, 20).gain, 1); eq(t.jugar(mkSuper(), P, 5, 20).gain, 0);
	solo(t, 'SUPER'); eq(t.jugar(mkPlus(), P, 2, 20).gain, 0); eq(t.jugar(mkSuper(), P, 5, 20).gain, 2);
});

// ---------- COMBO con los tipos nuevos, tope y sin tope ----------
/** Fila 0 con P en 0 y rivales de nivel 3 en 1 y 3; se coloca un [10,10,10,10] de nivel 1 en 2: capturas (2), línea de 4. */
function jugadaCombo(t) {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, O, [1,1,1,1], 'FUEGO', {level: 3}); t.poner(s, 3, O, [1,1,1,1], null, {level: 3}); t.mano(s, P, [10,10,10,10], 'FUEGO');
	return t.jugar(s, P, 2, 30);
}
pruebaBonos('COMBO sin tope: cuenta los tipos nuevos (PLUS, SUPER, VINCULO, DOMINIO = 4 tipos -> +3)', t => {
	solo(t, 'PLUS', 'SUPER', 'VINCULO', 'DOMINIO', 'COMBO'); const r = jugadaCombo(t);
	eq(J(bonos(r.events)), '{"COMBO":3,"DOMINIO":2,"PLUS":1,"SUPER":1,"VINCULO":1}'); eq(r.gain, 8);
	eq(r.events.filter(e => e.type === 'bonus').map(e => e.tipo + e.cantidad).join(), 'SUPER1,PLUS1,VINCULO1,DOMINIO2,COMBO3', 'del menor al mayor y COMBO al final');
	const c = r.events.find(e => e.type === 'combo').combo; eq(c.total, 8); eq(c.multiple, 3); eq(c.vinculo, 1); eq(c.dominio, 2); eq(c.base, 8); eq(c.multiplicador, 1); eq(c.bonuses.length, 5);
});
pruebaBonos('COMBO con tope: COMBO_MAX = 2 recorta el bono (no los demás)', t => {
	solo(t, 'PLUS', 'SUPER', 'VINCULO', 'DOMINIO', 'COMBO'); t.Game.COMBO_MAX = 2; const r = jugadaCombo(t);
	eq(bono(r.events, 'COMBO').cantidad, 2); eq(r.gain, 7); t.Game.COMBO_MAX = 0; eq(jugadaCombo(t).gain, 5, 'tope 0: Combo nunca da'); eq(bono(jugadaCombo(t).events, 'COMBO'), undefined);
});
pruebaBonos('COMBO: COMBO_COUNTS elige los tipos que cuentan; BONUS_COMBO lo apaga', t => {
	solo(t, 'PLUS', 'SUPER', 'VINCULO', 'DOMINIO', 'COMBO'); t.Game.COMBO_COUNTS = ['PLUS', 'SUPER']; eq(bono(jugadaCombo(t).events, 'COMBO').cantidad, 1);
	t.Game.COMBO_COUNTS = []; eq(bono(jugadaCombo(t).events, 'COMBO'), undefined); t.Game.COMBO_COUNTS = ['PLUS', 'SUPER']; t.Game.BONUS_COMBO = false; eq(bono(jugadaCombo(t).events, 'COMBO'), undefined);
});
pruebaBonos('COMBO: un solo tipo de bono no da Combo (aunque sea de varias unidades)', t => {
	solo(t, 'PLUS', 'COMBO'); const s = t.nuevo(); [0, 1, 6, 10].forEach(p => t.poner(s, p, P)); t.mano(s, P, [1,1,1,1]); const r = t.jugar(s, P, 2, 20); eq(J(bonos(r.events)), '{"PLUS":2}');
});

// ---------- orden y formato del evento ----------
pruebaDefecto('formato del evento "bonus": campos, orden (menor a mayor, COMBO al final) y evento "combo" heredado después', t => {
	t.Game.BONUS_FURIA = true;   // desactivada por defecto desde el 20-nov-2026: aquí se enciende para comprobar su orden
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, O, [1,1,1,1], null, {level: 3}); t.poner(s, 3, O, [1,1,1,1], null, {level: 3}); t.mano(s, P, [10,10,10,10]);
	const m0 = 30; const r = t.jugar(s, P, 2, m0); const lista = r.events.filter(e => e.type === 'bonus' && e.tipo !== 'FURIA');   // FURIA (al rival) sale justo después del daño, antes de los bonos de jugada
	eq(r.events.find(e => e.type === 'bonus').tipo, 'FURIA'); eq(r.events.find(e => e.type === 'bonus').jugador, O);
	for (const b of lista) { eq(b.jugador, P); eq(b.cantidad > 0, true); eq(Array.isArray(b.origen), true); eq(typeof b.mana, 'number'); }
	const cant = lista.slice(0, -1).map(b => b.cantidad); eq(J(cant), J(cant.slice().sort((a, b) => a - b)), 'orden ascendente'); eq(lista[lista.length - 1].tipo, 'COMBO');
	eq(lista[lista.length - 1].mana, s.player.mana, 'el último `mana` es el maná final'); eq(r.events.indexOf(r.events.find(e => e.type === 'combo')) > r.events.indexOf(lista[lista.length - 1]), true);
	eq(r.events.find(e => e.type === 'combo').combo.total, lista.reduce((a, b) => a + b.cantidad, 0)); eq(s.player.mana, m0 - 10 + r.events.find(e => e.type === 'combo').combo.total, 'maná = pago + bonos de jugada');
});
pruebaDefecto('vista previa incluye los bonos nuevos y coincide con la jugada real', t => {
	t.Game.BONUS_FURIA = true;   // desactivada por defecto desde el 20-nov-2026
	const mk = () => { const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, O, [1,1,1,1], null, {level: 3}); t.poner(s, 3, O, [1,1,1,1], null, {level: 3}); t.mano(s, P, [10,10,10,10]); s.player.mana = 30; return s; };
	const v = t.Engine.preview(mk(), 0, 2); const s = mk(); t.Engine.apply(s, {type: 'play', index: 0, position: 2}); t.Engine.apply(s, {type: 'resolve'});
	eq(v.combo.total > 0, true); eq(v.manaAfter, s.player.mana); eq(v.combo.bonuses.length > 0, true); eq(v.furia.rival, Math.floor(v.damage / t.Engine.DEFAULT_RULES.FURIA_DAMAGE_PER_MANA));
});

// ---------- FURIA ----------
pruebaBonos('FURIA activa: quien recibe una línea de 3 gana +1 de maná, y de 4 gana +2; el evento va de vida al rival', t => {
	solo(t, 'FURIA'); let s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10;
	let r = t.jugar(s, P, 2, 20); const b = bono(r.events, 'FURIA'); eq(s.opponent.mana, 11); eq(b.jugador, O); eq(b.cantidad, 1); eq(b.origen, 'vida'); eq(b.danio, 3); eq(b.mana, 11);
	eq(s.player.mana, 20 - 1, 'quien hizo el daño no gana');
	s = t.nuevo(); [0, 1, 3].forEach(p => t.poner(s, p, P)); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10; t.jugar(s, P, 2, 20); eq(s.opponent.mana, 12);
	s = t.nuevo(); [0, 1, 6, 10].forEach(p => t.poner(s, p, P)); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10; t.jugar(s, P, 2, 20); eq(s.opponent.mana, 12, 'daño 5 -> +2 (floor(5/2))');
});
pruebaBonos('FURIA: también cuando quien juega es el oponente; el rival (azul) recibe', t => {
	solo(t, 'FURIA'); const s = t.nuevo(); t.poner(s, 0, O); t.poner(s, 1, O); t.mano(s, O, [1,1,1,1]); s.player.mana = 10; t.jugar(s, O, 2, 20); eq(s.player.mana, 11);
});
pruebaBonos('FURIA: un golpe letal no da maná (la vida del receptor queda en 0 o menos)', t => {
	solo(t, 'FURIA'); const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.player.damage = 17; s.opponent.mana = 10;   // vida del rojo 3
	const r = t.jugar(s, P, 2, 20); eq(t.Engine.life(s, O), 0); eq(s.opponent.mana, 10); eq(bono(r.events, 'FURIA'), undefined); eq(t.Engine.winner(s), 1);
	const s2 = t.nuevo(); t.poner(s2, 0, P); t.poner(s2, 1, P); t.mano(s2, P, [1,1,1,1]); s2.player.damage = 16; s2.opponent.mana = 10;   // vida 4 -> 1: sigue vivo y gana +1
	t.jugar(s2, P, 2, 20); eq(t.Engine.life(s2, O), 1); eq(s2.opponent.mana, 11);
});
pruebaBonos('FURIA desactivada: sin maná; la línea solo hace su daño', t => {
	const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10; t.jugar(s, P, 2, 20); eq(s.opponent.mana, 10);
});
pruebaBonos('FURIA con tablero lleno: ambos reciben floor(cartas del rival / 2) (8 -> +4 cada uno)', t => {
	solo(t, 'FURIA'); const s = t.nuevo(); llenar(t, s); s.player.mana = 10; s.opponent.mana = 10; const ev = resolverCon(t, s, 0);
	eq(has(ev, 'fullBoard'), true); eq(s.player.mana, 14); eq(s.opponent.mana, 14); eq(ev.filter(e => e.type === 'bonus' && e.tipo === 'FURIA').map(e => e.jugador).sort().join(), 'false,true');
	eq(has(ev, 'combo'), false, 'FURIA no es bono de jugada: no hay evento combo');
});
pruebaBonos('FURIA con tablero lleno: quien queda con vida <= 0 no la recibe, el otro sí; los dos a 0, ninguno', t => {
	solo(t, 'FURIA'); let s = t.nuevo(); llenar(t, s); s.player.mana = 10; s.opponent.mana = 10; s.opponent.damage = 12;   // vida azul 8 -> 0
	resolverCon(t, s, 0); eq(t.Engine.life(s, P), 0); eq(s.player.mana, 10, 'azul muerto: sin furia'); eq(s.opponent.mana, 14, 'rojo vivo: +4');
	s = t.nuevo(); llenar(t, s); s.player.mana = 10; s.opponent.mana = 10; s.opponent.damage = 12; s.player.damage = 12;
	resolverCon(t, s, 0); eq(t.Engine.winner(s), 0, 'empate'); eq(s.player.mana, 10); eq(s.opponent.mana, 10);
});
pruebaBonos('FURIA y derrota por maná al pagar: no se resuelve la jugada, así que no hay daño ni FURIA para el rival', t => {
	solo(t, 'FURIA', 'PLUS', 'NEXO'); const s = t.nuevo(); t.poner(s, 1, P); t.poner(s, 2, P); t.mano(s, P, [4,4,4,4]); s.opponent.mana = 10;
	const r = t.jugar(s, P, 0, 4); eq(s.loser, P); eq(s.loseReason, 'mana'); eq(s.player.damage, 0); eq(s.opponent.mana, 10); eq(has(r.events, 'bonus'), false); eq(has(r.events, 'lines'), false);
});
pruebaBonos('FURIA se aplica en el momento del daño: antes de los bonos de jugada y de cobrar al final (MANA_CHARGE = "end")', t => {
	solo(t, 'FURIA', 'PLUS'); t.Game.MANA_CHARGE = 'end'; const s = t.nuevo(); [0, 1, 3].forEach(p => t.poner(s, p, P)); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10;
	const r = t.jugar(s, P, 2, 20); const tipos = r.events.map(e => e.type === 'bonus' ? e.tipo : e.type);
	eq(tipos.indexOf('FURIA') > tipos.indexOf('lines'), true); eq(tipos.indexOf('FURIA') < tipos.indexOf('PLUS'), true); eq(tipos.indexOf('PLUS') < tipos.indexOf('pay'), true);
});

pruebaBonos('FURIA con cobro al final (variante): el rival la recibe en el momento del daño aunque quien jugó pierda después al pagar', t => {
	solo(t, 'FURIA'); t.Game.MANA_CHARGE = 'end'; const s = t.nuevo(); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [4,4,4,4]); s.opponent.mana = 10;
	t.jugar(s, P, 2, 1); eq(s.loser, P); eq(s.loseReason, 'mana'); eq(s.player.damage, 3, 'el daño ya estaba hecho'); eq(s.opponent.mana, 11);
});

// ---------- acción exhume (EXHUMAR) ----------
pruebaBonos('EXHUMAR activo: sacrificar de tu cementerio da el coste SIMPLE, la carta va al Destierro; eventos y origen "cementerio"', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); const c = t.carta([6,6,6,6]); s.player.graveyard.push(c); const m0 = s.player.mana;
	const ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events;
	eq(s.player.mana - m0, 6, 'coste simple, no x2'); eq(s.player.exile.length, 1); eq(s.player.graveyard.length, 0); eq(c.exileReason, 'sacrificio');
	const b = bono(ev, 'EXHUMAR'); eq(b.jugador, P); eq(b.cantidad, 6); eq(b.origen, 'cementerio'); eq(b.carta, c); eq(b.mana, s.player.mana);
	const sac = ev.find(e => e.type === 'sacrifice'); eq(sac.from, 'graveyard'); eq(sac.exhume, true); eq(has(ev, 'exile'), true); eq(ultimo(ev).type, 'bonus');
	eq(s.turn, P, 'no termina el turno'); eq(s.phase, 'turn');
});
pruebaBonos('EXHUMAR: máximo EXHUMAR_PER_TURN por turno (1 por defecto, error "limit"); se renueva el turno siguiente', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); t.mano(s, P, [1,1,1,1]); t.mano(s, O, [1,1,1,1]);
	for (let i = 0; i < 3; i++) s.player.graveyard.push(t.carta([2,2,2,2])); const m0 = s.player.mana;
	eq(t.Engine.canExhume(s), true); eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), undefined);
	eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), 'limit'); eq(t.Engine.canExhume(s), false, 'canExhume respeta el límite');
	eq(s.player.mana - m0, 2, 'solo la primera dio maná, coste simple'); eq(s.player.exile.length, 1); eq(s.player.graveyard.length, 2, 'la rechazada no se mueve'); eq(s.exhumes, 1);
	eq(invalido(t.Engine.apply(s, {type: 'graveyardSacrifice', owner: P, index: 0}).events), 'limit', 'el alias también respeta el límite');
	t.Engine.playTurn(s, 0, 5); t.Engine.playTurn(s, 0, 6);   // juega el azul y luego el rojo
	eq(s.turn, P); eq(s.exhumes, 0, 'contador a cero'); eq(t.Engine.canExhume(s), true); eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), undefined); eq(s.player.exile.length, 2);
	s.player.graveyard.push(t.carta([2,2,2,2])); t.Engine.apply(s, {type: 'play', index: 0, position: 7}); eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), 'phase', 'ya colocó');
	t.Game.EXHUMAR_PER_TURN = 3; const s2 = t.nuevo(); for (let i = 0; i < 4; i++) s2.player.graveyard.push(t.carta([2,2,2,2]));
	for (let i = 0; i < 3; i++) eq(invalido(t.Engine.apply(s2, {type: 'exhume', index: 0}).events), undefined); eq(invalido(t.Engine.apply(s2, {type: 'exhume', index: 0}).events), 'limit');
});
pruebaBonos('EXHUMAR: solo del PROPIO cementerio (también para el rival, en su turno); errores claros', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); s.opponent.graveyard.push(t.carta([5,5,5,5])); s.player.graveyard.push(t.carta([3,3,3,3]));
	eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0, owner: O}).events), 'owner', 'el cementerio ajeno no'); eq(s.opponent.graveyard.length, 1);
	eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 5}).events), 'index'); eq(invalido(t.Engine.apply(s, {type: 'exhume'}).events), 'index');
	s.turn = O; const m0 = s.opponent.mana; t.Engine.apply(s, {type: 'exhume', index: 0}); eq(s.opponent.mana - m0, 5); eq(s.opponent.exile.length, 1); eq(s.player.graveyard.length, 1);
});
pruebaBonos('EXHUMAR desactivado: acción inválida ("disabled"); graveyardSacrifice conserva el comportamiento antiguo (x2, cualquier cementerio)', t => {
	const s = t.nuevo(); s.player.graveyard.push(t.carta([6,6,6,6])); const m0 = s.player.mana;
	eq(invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), 'disabled'); eq(s.player.graveyard.length, 1); eq(t.Engine.canExhume(s), false);
	t.Engine.apply(s, {type: 'graveyardSacrifice', owner: P, index: 0}); eq(s.player.mana - m0, 12, 'antiguo: doble');
});
pruebaBonos('graveyardSacrifice es alias de exhume con BONUS_EXHUMAR (coste simple, solo en tu turno y fase)', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); s.player.graveyard.push(t.carta([6,6,6,6])); const m0 = s.player.mana;
	const ev = t.Engine.apply(s, {type: 'graveyardSacrifice', owner: P, index: 0}).events;
	eq(s.player.mana - m0, 6); eq(bono(ev, 'EXHUMAR').cantidad, 6); eq(s.player.exile.length, 1); eq(s.history[0].type, 'graveyardSacrifice', 'el historial conserva el nombre usado');
	s.opponent.graveyard.push(t.carta([2,2,2,2])); eq(invalido(t.Engine.apply(s, {type: 'graveyardSacrifice', owner: O, index: 0}).events), 'owner');
});
pruebaBonos('EXHUMAR dispara la habilidad de activador 2; las de otros activadores no (3 y 8 ya se dispararon al llegar al cementerio)', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); const a = t.carta([2,2,2,2], null, {activa: 2}), b = t.carta([2,2,2,2], null, {activa: 8}), c = t.carta([2,2,2,2], null, {activa: 3});
	s.player.graveyard.push(a, b, c);
	let ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events; eq(ev.filter(e => e.type === 'ability').map(e => e.code).join(), '2');
	ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events; eq(has(ev, 'ability'), false); ev = t.Engine.apply(s, {type: 'exhume', index: 0}).events; eq(has(ev, 'ability'), false);
	eq(s.abilityLog.length, 1);
});
pruebaBonos('EXHUMAR: una carta prestada (del rival) que está en tu cementerio se puede exhumar y queda en TU Destierro', t => {
	solo(t, 'EXHUMAR'); const s = t.nuevo(); const prestada = t.carta([4,4,4,4]); prestada.originalOwner = O; prestada.owner = prestada.deckOwner = P; s.player.graveyard.push(prestada);
	t.Engine.apply(s, {type: 'exhume', index: 0}); eq(s.player.exile[0], prestada); eq(s.opponent.exile.length, 0);
	// prestada de verdad: sale del tablero y va al cementerio de quien la jugó
	const s2 = t.nuevo(); t.mano(s2, P, [1,1,1,1]); const cartaO = s2.opponent.hand[0];
	t.Engine.apply(s2, {type: 'move', fromOwner: O, from: 'hand', index: 0, toOwner: P, to: 'hand'}); eq(cartaO.deckOwner, P);
	t.Engine.apply(s2, {type: 'move', fromOwner: P, from: 'hand', index: s2.player.hand.indexOf(cartaO), toOwner: P, to: 'graveyard'}); eq(s2.player.graveyard.includes(cartaO), true);
	const m0 = s2.player.mana; t.Engine.apply(s2, {type: 'exhume', index: s2.player.graveyard.indexOf(cartaO)}); eq(s2.player.mana - m0, cartaO.mana); eq(s2.player.exile.includes(cartaO), true);
});

// ---------- TEMPLANZA ----------
/** Juega un turno completo con una carta barata en la casilla `pos` (la mano ya tiene una [1,1,1,1] al principio). */
function turnoSimple(t, s, pos, antes) {
	t.mano(s, s.turn, [1,1,1,1]); if (antes) antes();
	return t.Engine.playTurn(s, 0, pos).events;
}
pruebaBonos('TEMPLANZA activa: si en tu turno anterior no hubiste acciones de maná, ganas +1 al empezar el siguiente (no en el primer turno)', t => {
	solo(t, 'TEMPLANZA'); const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); const m0 = s.opponent.mana;
	let ev = turnoSimple(t, s, 5);   // 1.er turno del azul (inicia)
	eq(s.turn, O); eq(bono(ev, 'TEMPLANZA'), undefined, 'el primer turno del rojo no la da'); eq(s.opponent.mana, m0);
	ev = turnoSimple(t, s, 6);       // 1.er turno del rojo
	const b = bono(ev, 'TEMPLANZA'); eq(s.turn, P); eq(b.jugador, P); eq(b.cantidad, 1); eq(b.origen, 'orbe'); eq(b.mana, s.player.mana);
	eq(ev.findIndex(e => e.type === 'turn') < ev.findIndex(e => e.type === 'bonus'), true, 'después del evento "turn"');
});
pruebaBonos('TEMPLANZA: la primera vez de cada jugador no la da, aunque no haya hecho nada', t => {
	solo(t, 'TEMPLANZA'); const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); eq(s.player.mana, 20);
	eq(s.player.prevManaActions, undefined); const ev = turnoSimple(t, s, 5); eq(has(ev, 'bonus'), false);
});
pruebaBonos('TEMPLANZA: sacrificar de la mano o Exhumar en el turno anterior la anulan', t => {
	solo(t, 'TEMPLANZA', 'EXHUMAR');
	for (const [nombre, accion] of [['sacrificio', {type: 'sacrifice', index: 1}], ['exhume', {type: 'exhume', index: 0}]]) {
		const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); s.player.graveyard.push(t.carta([2,2,2,2]));
		turnoSimple(t, s, 5, () => eq(invalido(t.Engine.apply(s, accion).events), undefined, nombre));   // el azul hace la acción en su 1.er turno
		const ev2 = turnoSimple(t, s, 6);   // turno del rojo (sin acciones): al volver el azul, su turno anterior tuvo acción
		eq(bono(ev2, 'TEMPLANZA'), undefined, nombre + ': sin Templanza');
		const ev3 = turnoSimple(t, s, 7); eq(bono(ev3, 'TEMPLANZA') && bono(ev3, 'TEMPLANZA').jugador, O, 'el rojo (sin acciones) sí la recibe: ' + nombre);   // turno del azul sin acciones -> el rojo gana al empezar
	}
});
pruebaBonos('TEMPLANZA: solo cuenta el turno ANTERIOR; banish y carta extra no son acciones de maná', t => {
	solo(t, 'TEMPLANZA'); const s = t.nuevo({crudo: true, seed: semillaPara(t, P)});
	turnoSimple(t, s, 5, () => { t.Engine.apply(s, {type: 'sacrifice', index: 1}); }); turnoSimple(t, s, 6);   // azul sacrificó; vuelve sin Templanza
	turnoSimple(t, s, 7); const ev = turnoSimple(t, s, 8); eq(bono(ev, 'TEMPLANZA') && bono(ev, 'TEMPLANZA').jugador, P, 'tras un turno sin acciones del azul (el 2.º) recupera');
	const s2 = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s2, 5, () => { t.Engine.apply(s2, {type: 'banish', index: 1}); t.Engine.apply(s2, {type: 'drawExtra'}); }); turnoSimple(t, s2, 6);
	eq(s2.turn, P); eq(s2.player.prevManaActions, 0, 'banish y drawExtra no cuentan');
});
pruebaBonos('TEMPLANZA desactivada, y TEMPLANZA_VALUE configurable', t => {
	const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5); const ev = turnoSimple(t, s, 6); eq(has(ev, 'bonus'), false);
	solo(t, 'TEMPLANZA'); t.Game.TEMPLANZA_VALUE = 3; const s2 = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s2, 5); const m = s2.player.mana; turnoSimple(t, s2, 6); eq(s2.player.mana - m, 3, 'el azul recibe TEMPLANZA_VALUE');
});

pruebaBonos('TEMPLANZA: quien pierde al empezar el turno (sin cartas) no la recibe', t => {
	solo(t, 'TEMPLANZA'); const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5);
	s.player.hand.length = 0; s.player.deck.length = 0; s.player.prevManaActions = 0; const m = s.player.mana;
	turnoSimple(t, s, 6); eq(s.loser, P); eq(s.loseReason, 'moves', 'sin jugadas'); eq(s.player.mana, m);
});

// ---------- con todos los bonos desactivados: coincide con el motor anterior ----------
prueba('equivalencia: con los BONUS_* nuevos apagados y los valores antiguos (30 de maná, +3, +1 de vida) el motor da exactamente lo mismo que el anterior', t => {
	const Viejo = require('./fixtures/engine_anterior.js');
	Object.assign(t.Game, {START_MANA: 30, FIRST_PLAYER_EXTRA_MANA: 3, FIRST_PLAYER_EXTRA_LIFE: 1});
	const rv = Object.assign({}, Viejo.DEFAULT_RULES); eq(rv.START_MANA, 30);
	const num = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && v.uid !== undefined && v.ranks) ? 'c' + v.uid : v);
	const resumen = (E, s) => num([s.player.mana, s.opponent.mana, s.player.damage, s.opponent.damage, s.turn, s.phase, s.loser, s.loseReason, s.rngState, s.elements, s.fullBoardCount, s.sacrificedCount,
		s.board.map(c => c && [c.uid, c.owner]), ['player', 'opponent'].map(k => ['hand', 'deck', 'graveyard', 'exile'].map(z => z === 'graveyard' ? s[k][z].map(c => c.uid).sort((p, q) => p - q) : s[k][z].map(c => c.uid))), s.abilityLog.length, s.timed.map(c => c.uid)]);
	// el orden de lectura (B2) cambia SOLO el orden en que salen las cartas retiradas (líneas y tablero lleno): se compara sin ese orden
	const ordena = a => a.slice().sort((p, q) => String(p) < String(q) ? -1 : 1);
	const evento = e => { if (e.type === 'combo') return num({type: 'combo', owner: e.owner, combo: ['removed', 'plus', 'capture', 'elemental', 'multiple', 'total'].map(k => e.combo[k])});
		if (e.type === 'lines' || e.type === 'fullBoard') { const c = Object.assign({}, e); c.cards = ordena(e.cards.map(x => x.uid)); c.positions = ordena(e.positions); return num(c); }
		if (e.type === 'toGraveyard') return 'toGraveyard';
		return num(e); };
	let acciones = 0, partidas = 0;
	for (let semilla = 1; semilla <= 60; semilla++) {
		const o = {seed: semilla, decks: t.decks};
		const a = t.Engine.createGame(Object.assign({rules: t.Game}, o)), b = Viejo.createGame(Object.assign({rules: rv}, o));
		let r = semilla * 7919 >>> 0; const azar = n => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return Math.floor(r / 4294967296 * n); };
		eq(resumen(t.Engine, a), resumen(Viejo, b), 'estado inicial, semilla ' + semilla);
		for (let paso = 0; paso < 400 && !t.Engine.isOver(a); paso++) {
			const mano = t.Engine.turnHand(a), dado = azar(100); let accs;
			const libres = []; for (let i = 0; i < 16; i++) if (a.board[i] === undefined) libres.push(i);
			if (a.phase === 'turn') {
				const gy = E => E.side(a, a.turn).graveyard;
				if (dado < 8 && mano.length > 1) accs = [{type: 'sacrifice', index: azar(mano.length)}];
				else if (dado < 14 && gy(t.Engine).length) accs = [{type: 'graveyardSacrifice', owner: a.turn, index: azar(gy(t.Engine).length)}];
				else if (dado < 18) accs = [{type: 'drawExtra'}];
				else if (dado < 21 && mano.length > 1) accs = [{type: 'banish', index: azar(mano.length)}];
				else if (dado < 24) accs = [{type: 'move', fromOwner: azar(2) === 0, from: ['hand', 'deck', 'graveyard'][azar(3)], index: 'random', toOwner: azar(2) === 0, to: ['hand', 'deck', 'graveyard', 'exile'][azar(4)]}];
				else accs = [{type: 'play', index: azar(mano.length || 1), position: libres[azar(libres.length)]}, {type: 'resolve'}, {type: 'endTurn'}];
			} else accs = [{type: 'resolve'}, {type: 'endTurn'}];
			// la vista previa también coincide
			if (a.phase === 'turn' && mano.length && libres.length) {
				const i = azar(mano.length), p = libres[azar(libres.length)], va = t.Engine.preview(a, i, p), vb = Viejo.preview(b, i, p);
				const f = v => num([v.valid, v.captures, v.lineCells, v.damage, v.cost, v.manaAfter, v.losesByMana, v.wins, v.fullBoard, v.combo && ['plus', 'capture', 'elemental', 'multiple', 'total'].map(k => v.combo[k])]);
				eq(f(va), f(vb), 'preview, semilla ' + semilla + ' paso ' + paso);
			}
			for (const acc of accs) {
				const ea = t.Engine.apply(a, acc).events.filter(e => e.type !== 'bonus'), eb = Viejo.apply(b, acc).events;
				eq(ea.map(evento).join('|'), eb.map(evento).join('|'), 'eventos, semilla ' + semilla + ' paso ' + paso + ' ' + acc.type);
				for (const st of [a, b]) for (const k of ['player', 'opponent']) st[k].graveyard.sort((p, q) => p.uid - q.uid);   // el orden de lectura cambia solo el orden de llegada al cementerio
				eq(resumen(t.Engine, a), resumen(Viejo, b), 'estado, semilla ' + semilla + ' paso ' + paso + ' ' + acc.type); acciones++;
				if (ea.length && ea[ea.length - 1].type === 'invalid') break;
			}
		}
		partidas++;
	}
	eq(partidas, 60); eq(acciones > 1500, true, 'se compararon muchas acciones: ' + acciones);
});


// ---------- bonificador de carta de quien inicia (FIRST_PLAYER_CARD_BONUS: 13-nov-2026 "first_card"; 12-nov-2026 "all_cards_attack") ----------
pruebaPrimero('bonus de quien inicia: valores por defecto de la regla (RETIRADO: FIRST_PLAYER_CARD_BONUS 0; sin bonus de maná ni de vida)', t => {
	const D = t.Engine.DEFAULT_RULES;
	eq(D.FIRST_PLAYER_CARD_BONUS, 0, 'blindaje retirado por defecto'); eq(D.FIRST_PLAYER_CARD_BONUS_MODE, 'first_card'); eq(D.FIRST_PLAYER_CARD_BONUS_KEEP_ON_CAPTURE, true); eq(D.FIRST_PLAYER_CARD_BONUS_TURNS, 0); eq(D.FIRST_PLAYER_CARD_BONUS_CAP, 10);
	eq(D.FIRST_PLAYER_EXTRA_MANA, 0); eq(D.FIRST_PLAYER_EXTRA_LIFE, 0); eq(D.START_LIFE, 20); eq(D.START_MANA, 20);
});
ambos('bonus de quien inicia: una captura que solo ocurre con el +1 (el empate pasa a captura)', t => {
	const juega = bonus => { t.Game.FIRST_PLAYER_CARD_BONUS = bonus; const s = t.nuevo(); t.poner(s, 1, O, [1,1,5,1]); t.mano(s, P, [5,1,1,1]); t.jugar(s, P, 5, 20); return s.board[1].owner; };
	eq(juega(0), O, 'sin bonus: 5 = 5, empate'); eq(juega(1), P, 'con +1: 6 > 5');
	eq(juega(2), P);
});
ambos('bonus de quien inicia: el valor impreso, el maná y el coste no cambian', t => {
	const s = t.nuevo(); t.poner(s, 1, O, [1,1,5,1]); const c = t.mano(s, P, [5,2,3,4]);
	t.jugar(s, P, 5, 20);
	eq(c.ranks.join(), '5,2,3,4'); eq(c.mana, 3); eq(s.player.mana, 20 - 3, 'se paga el coste impreso');
	eq(c.firstBonus, 1, 'la capa gráfica lo ve');
});
ambos('bonus de quien inicia: tope 10 (10+1 no genera 11) y CAP null sin tope', t => {
	const juega = (ranks, destino, cap) => { t.Game.FIRST_PLAYER_CARD_BONUS_CAP = cap; const s = t.nuevo(); t.poner(s, 1, O, [1,1,destino,1]); t.mano(s, P, ranks); t.jugar(s, P, 5, 20); return s.board[1].owner; };
	eq(juega([10,1,1,1], 10, 10), O, 'A + 1 = 10 con tope: empate con A, no captura');
	eq(juega([9,1,1,1], 10, 10), O, '9 + 1 = 10: empate con A');
	eq(juega([10,1,1,1], 10, null), P, 'sin tope: 11 > 10 captura');
	eq(juega([10,1,1,1], 9, 10), P, 'A gana a 9 con o sin bonus');
	eq(t.Engine.captureDetails(t.nuevo().board, undefined, t.carta([10,1,1,1]), 5, t.Game, 1).length, 0);
});
ambos('bonus de quien inicia: se suma al ±1 de la casilla elemental y el tope cuenta el total', t => {
	const juega = (ranks, el, cellEl, destino, cap) => {
		t.Game.FIRST_PLAYER_CARD_BONUS_CAP = cap; const s = t.nuevo(); s.elements[5] = t.Engine.ELEMENTS[cellEl];
		t.poner(s, 1, O, [1,1,destino,1]); const c = t.mano(s, P, ranks, el); t.jugar(s, P, 5, 20); return s.board[1].owner; };
	eq(juega([5,1,1,1], 'FUEGO', 'FUEGO', 7, 10), O, '5+1(elem)+1(inicia) = 7: empate');
	eq(juega([5,1,1,1], 'FUEGO', 'FUEGO', 6, 10), P, '7 > 6 (sin bonus de inicio sería 6 = 6)');
	eq(juega([5,1,1,1], 'AGUA', 'FUEGO', 5, 10), O, '5-1+1 = 5: empate');
	eq(juega([5,1,1,1], 'AGUA', 'FUEGO', 4, 10), P, '5 > 4');
	eq(juega([5,1,1,1], 'NEUTRAL', 'FUEGO', 5, 10), O, 'carta neutral: 5-1+1 = 5: empate (no 6)');
	eq(juega([5,1,1,1], 'NEUTRAL', 'FUEGO', 4, 10), P, 'neutral: 5 > 4');
	eq(juega([9,1,1,1], 'FUEGO', 'FUEGO', 10, 10), O, '9+1+1 = 11 se queda en 10: empate con A');
	eq(juega([9,1,1,1], 'FUEGO', 'FUEGO', 10, null), P, 'sin tope 11 > 10');
	eq(juega([9,1,1,1], 'FUEGO', 'FUEGO', 9, 10), P, '10 > 9');
});
ambos('bonus de quien inicia: el tope nunca baja un valor que ya lo superaba (CAP bajo)', t => {
	t.Game.FIRST_PLAYER_CARD_BONUS_CAP = 5;
	const s = t.nuevo(); t.poner(s, 1, O, [1,1,7,1]); t.mano(s, P, [8,1,1,1]); t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, P, '8 sigue ganando a 7 (el bonus no lo baja a 5)');
	const s2 = t.nuevo(); t.poner(s2, 1, O, [1,1,5,1]); t.mano(s2, P, [5,1,1,1]); t.jugar(s2, P, 5, 20);
	eq(s2.board[1].owner, O, '5 + 1 topado a 5: empate');
});
pruebaAyer('bonus de quien inicia [all_cards_attack]: BONUS_TURNS limita a los primeros N turnos propios de quien inicia', t => {
	t.Game.FIRST_PLAYER_CARD_BONUS_TURNS = 2;
	const s = t.nuevo();
	eq(s.player.turns, 1); eq(t.Engine.firstCardBonus(s), 1, 'turno 1');
	s.player.turns = 2; eq(t.Engine.firstCardBonus(s), 1, 'turno 2 (el último)');
	s.player.turns = 3; eq(t.Engine.firstCardBonus(s), 0, 'turno 3: ya no');
	t.Game.FIRST_PLAYER_CARD_BONUS_TURNS = 0; eq(t.Engine.firstCardBonus(s), 1, '0 = toda la partida');
	t.Game.FIRST_PLAYER_CARD_BONUS_TURNS = 1; s.player.turns = 2; eq(t.Engine.firstCardBonus(s), 0);
	// en una partida real el contador sube en cada turno propio
	t.Game.FIRST_PLAYER_CARD_BONUS_TURNS = 2;
	const g = t.nuevo({crudo: true}); g.first = g.turn; const ini = g.first, otro = !ini; const vistos = [];   // quien empieza de verdad (el arnés fija first = azul)
	for (let i = 0; i < 6; i++) { vistos.push([g.turn === ini, t.Engine.firstCardBonus(g)]); g.phase = 'resolved'; t.Engine.apply(g, {type: 'endTurn'}); }
	const esperado = [[true, 1], [false, 0], [true, 1], [false, 0], [true, 0], [false, 0]].map(v => v.join(':'));   // [¿es el turno de quien inicia?, bonus]
	eq(vistos.map(v => v.join(':')).join(), esperado.join(), 'solo los 2 primeros turnos de quien inicia');
	t.Game.FIRST_PLAYER_CARD_BONUS_TURNS = 0;
});
ambos('bonus de quien inicia: el segundo jugador nunca lo recibe', t => {
	const s = t.nuevo(); s.first = P; t.poner(s, 1, P, [1,1,5,1]); t.mano(s, O, [5,1,1,1]);
	eq(t.Engine.firstCardBonus(s, O), 0); eq(t.Engine.firstCardBonus(s, P), 1);
	t.jugar(s, O, 5, 20); eq(s.board[1].owner, P, 'el 5 del segundo jugador no captura un 5');
	const sv = t.nuevo(); t.mano(sv, O, [5,1,1,1]); sv.turn = O; eq(t.Engine.preview(sv, 0, 5).firstBonus, 0, 'vista previa del segundo jugador');
	// con otro jugador como primero ocurre al revés
	const s2 = t.nuevo(); s2.first = O; t.poner(s2, 1, P, [1,1,5,1]); t.mano(s2, O, [5,1,1,1]); t.jugar(s2, O, 5, 20); eq(s2.board[1].owner, O, 'el rojo inició: sí recibe el +1');
	const s3 = t.nuevo(); s3.first = O; t.poner(s3, 1, O, [1,1,5,1]); t.mano(s3, P, [5,1,1,1]); t.jugar(s3, P, 5, 20); eq(s3.board[1].owner, O, 'el azul ya no');
});
pruebaAyer('bonus de quien inicia: [all_cards_attack] no persiste (la carta colocada se defiende con su valor impreso; firstBonus se borra al acabar el turno)', t => {
	const s = t.nuevo(); const c = t.mano(s, P, [5,5,5,5]); t.jugar(s, P, 5, 20); eq(c.firstBonus, 1); pasar(t, s); eq(c.firstBonus, 0, 'no se queda en la carta');
	t.mano(s, O, [1,1,6,1]);   // 6 > 5 impreso; con el bonus persistente se defendería con 6 y empataría
	t.jugar(s, O, 1, 20); eq(s.board[5].owner, O, 'la carta del que inició no se defiende con +1');
});
ambos('bonus de quien inicia: HUMILLACIÓN y DOMINIO usan el valor impreso', t => {
	solo(t, 'HUMILLACION', 'DOMINIO'); t.Game.FIRST_PLAYER_CARD_BONUS_CAP = null;
	// impreso 1 (+1 = 2 gana a un 1): HUMILLACIÓN por el 1 impreso
	let s = t.nuevo(); t.poner(s, 1, O, [1,1,1,1]); t.mano(s, P, [1,1,1,1]); let r = t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, P, '1+1 = 2 > 1'); eq(r.events.filter(e => e.type === 'bonus' && e.tipo === 'HUMILLACION').length, 1, 'HUMILLACIÓN por el impreso 1');
	// impreso 9 (+1 = 10): captura un 9 pero NO es DOMINIO (el impreso no es A)
	s = t.nuevo(); t.poner(s, 1, O, [1,1,9,1]); t.mano(s, P, [9,1,1,1]); r = t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, P, '9+1 = 10 > 9'); eq(r.events.filter(e => e.type === 'bonus' && e.tipo === 'DOMINIO').length, 0, 'sin DOMINIO: el impreso es 9');
	// impreso A: sí es DOMINIO
	s = t.nuevo(); t.poner(s, 1, O, [1,1,9,1]); t.mano(s, P, [10,1,1,1]); r = t.jugar(s, P, 5, 20);
	eq(r.events.filter(e => e.type === 'bonus' && e.tipo === 'DOMINIO').length, 1, 'DOMINIO por el A impreso');
});
pruebaAyer('bonus de quien inicia [all_cards_attack]: captureDetails y vista previa usan el bonus', t => {
	const s = t.nuevo(); t.poner(s, 1, O, [1,1,5,1]); t.mano(s, P, [5,1,1,1]);
	eq(t.Engine.preview(s, 0, 5).captures.join(), '1'); eq(t.Engine.preview(s, 0, 5).firstBonus, 1);
	const c = s.player.hand[0]; c.owner = P;
	eq(t.Engine.captureDetails(s.board, s.elements, c, 5, t.Game, 0).length, 0);
	const d = t.Engine.captureDetails(s.board, s.elements, c, 5, t.Game, 1); eq(d.length, 1); eq(d[0].printed, 5);
	t.Game.FIRST_PLAYER_CARD_BONUS = 0; eq(t.Engine.preview(s, 0, 5).captures.length, 0);
	t.Game.FIRST_PLAYER_CARD_BONUS = 1; s.first = O; eq(t.Engine.preview(s, 0, 5).captures.length, 0, 'si el azul no inició, no hay bonus');
});
pruebaAyer('bonus de quien inicia [all_cards_attack]: preview y play+resolve coinciden con el bonus (partidas con semilla)', t => {
	const E = t.Engine; let comparadas = 0, conBonus = 0;
	for (let semilla = 1; semilla <= 40; semilla++) {
		const s = E.createGame({rules: t.Game, seed: semilla, decks: t.decks});
		for (let paso = 0; paso < 12 && !E.isOver(s); paso++) {
			const mano = E.turnHand(s), libres = []; s.board.forEach((c, i) => { if (c === undefined) libres.push(i); });
			if (!libres.length || !mano.length) break;
			const i = (semilla + paso) % mano.length, p = libres[(semilla * 7 + paso * 3) % libres.length];
			const v = E.preview(s, i, p);
			eq(v.firstBonus, s.turn === s.first ? 1 : 0, 'firstBonus de la vista previa');
			E.apply(s, {type: 'play', index: i, position: p});
			const ev = E.apply(s, {type: 'resolve'}).events;
			if (v.valid && !v.losesByMana) {
				eq(ev.filter(e => e.type === 'capture').map(e => e.position).sort().join(), v.captures.slice().sort().join(), 'capturas, semilla ' + semilla + ' paso ' + paso);
				comparadas++; if (v.firstBonus && v.captures.length) conBonus++;
			}
			E.apply(s, {type: 'endTurn'});
		}
	}
	eq(comparadas > 200, true, 'comparadas ' + comparadas); eq(conBonus > 5, true, 'con bonus y capturas: ' + conBonus);
});


// ---------- modo "first_card" (13-nov-2026): "La primera carta colocada por quien comienza recibe +1 a sus valores hasta que la carta abandone el tablero." ----------
pruebaPrimero('first_card: solo la PRIMERA carta de quien inicia recibe el +1 (la segunda y las siguientes no)', t => {
	const s = t.nuevo(); const c1 = t.mano(s, P, [1,1,1,1]); eq(s.firstCardPlaced, false);
	t.jugar(s, P, 5, 20); eq(c1.firstBonus, 1, 'la primera lleva +1'); eq(s.firstCardPlaced, true); pasar(t, s);
	eq(c1.firstBonus, 1, 'y lo conserva al acabar el turno');
	t.poner(s, 1, O, [1,1,5,1]);   // ya no se puede capturar con 5 = 5
	const c2 = t.mano(s, P, [5,1,1,1]); eq(t.Engine.firstCardBonus(s, P), 0, 'el motor ya no ofrece bonus'); eq(t.Engine.preview(s, 0, 9).firstBonus, 0, 'ni la vista previa');
	t.jugar(s, P, 9, 20); eq(c2.firstBonus, 0, 'la segunda carta no lleva bonus'); eq(s.board[1].owner, O, '5 = 5: no captura');
	// la mano del azul: preview de otra casilla tampoco
	const c3 = t.mano(s, P, [6,1,1,1]); t.jugar(s, P, 13, 20); eq(c3.firstBonus, 0);
});
pruebaPrimero('first_card: persiste y DEFIENDE (una captura que fallaría sin el +1 falla mientras la carta está en el tablero)', t => {
	const s = t.nuevo(); const c = t.mano(s, P, [5,5,5,5]); t.jugar(s, P, 5, 20); pasar(t, s);
	t.mano(s, O, [1,1,6,1]);   // arriba de la 5: su lado de abajo 6 vs el de arriba de la carta (5+1 = 6): empate
	const v = t.Engine.preview(s, 0, 1) ; eq(s.turn, O);
	eq(v.captures.length, 0, 'la vista previa cuenta el +1 de la defensa');
	t.jugar(s, O, 1, 20); eq(s.board[5].owner, P, 'la carta con +1 resiste: 6 = 6'); eq(c.firstBonus, 1);
	// control: sin bonus la captura ocurre
	const s2 = t.nuevo(); t.Game.FIRST_PLAYER_CARD_BONUS = 0; t.mano(s2, P, [5,5,5,5]); t.jugar(s2, P, 5, 20); pasar(t, s2);
	t.mano(s2, O, [1,1,6,1]); eq(t.Engine.preview(s2, 0, 1).captures.join(), '5'); t.jugar(s2, O, 1, 20); eq(s2.board[5].owner, O, 'sin bonus 6 > 5 captura');
});
pruebaPrimero('first_card: el bonus de la carta y el elemento se suman también al defender; el tope 10 se aplica al defender', t => {
	const s = t.nuevo(); s.elements[5] = t.Engine.ELEMENTS.FUEGO; const c = t.mano(s, P, [5,5,5,5], 'FUEGO'); t.jugar(s, P, 5, 20); pasar(t, s);
	t.mano(s, O, [1,1,7,1]); t.jugar(s, O, 1, 20); eq(s.board[5].owner, P, '5 +1 elemento +1 inicia = 7: empate 7 = 7');
	// tope 10: A con +1 se defiende con 10 (no 11); con CAP null con 11
	const juega = cap => { t.Game.FIRST_PLAYER_CARD_BONUS_CAP = cap; const g = t.nuevo(); t.mano(g, P, [10,10,10,10]); t.jugar(g, P, 5, 20); pasar(t, g); t.mano(g, O, [1,1,10,1]); t.jugar(g, O, 1, 20); return g.board[5].owner; };
	eq(juega(10), P, 'A defiende como 10: 10 = 10'); eq(juega(null), P, 'sin tope: 11 > 10, resiste');
	const ataque = cap => { t.Game.FIRST_PLAYER_CARD_BONUS_CAP = cap; const g = t.nuevo(); t.mano(g, P, [1,1,1,1]); t.jugar(g, P, 5, 20); pasar(t, g); t.mano(g, O, [1,1,9,1]); t.jugar(g, O, 1, 20); return g.board[5].owner; };
	eq(ataque(10), O, '1 + 1 = 2 < 9'); t.Game.FIRST_PLAYER_CARD_BONUS_CAP = 10;
});
pruebaPrimero('first_card: no cambia el valor impreso ni el maná, tampoco en el tablero (el rival se compara con el efectivo)', t => {
	const s = t.nuevo(); const c = t.mano(s, P, [4,4,4,4]); t.jugar(s, P, 5, 20); pasar(t, s);
	eq(c.ranks.join(), '4,4,4,4'); eq(c.mana, 4); eq(c.firstBonus, 1);
	t.mano(s, O, [1,1,5,1]); t.jugar(s, O, 1, 20); eq(s.board[5].owner, P, '5 vs 4+1 = 5: empate, la carta resiste');
	eq(c.ranks.join(), '4,4,4,4', 'el impreso sigue igual');
});
pruebaPrimero('first_card: termina al salir del tablero por línea y NO se recupera al volver', t => {
	const s = t.nuevo(); const c = t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 0, 20); pasar(t, s); eq(c.firstBonus, 1);
	t.mano(s, O, [1,1,1,1]); t.jugar(s, O, 15, 20); pasar(t, s);
	t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 1, 20); pasar(t, s);
	t.mano(s, O, [1,1,1,1]); t.jugar(s, O, 14, 20); pasar(t, s);
	t.mano(s, P, [1,1,1,1]); const ev = t.jugar(s, P, 2, 20).events; pasar(t, s);
	eq(has(ev, 'lines'), true, 'línea 0-1-2'); eq(s.board[0], undefined, 'la carta salió'); eq(c.firstBonus, 0, 'sin bonus fuera del tablero');
	eq(s.player.graveyard.includes(c), true);
	// vuelve (p. ej. revivida: del cementerio a la mano y a jugar otra vez): sigue sin bonus
	s.player.graveyard.splice(s.player.graveyard.indexOf(c), 1); c.position = -1; s.player.hand.unshift(c);
	t.mano(s, O, [1,1,1,1]); t.jugar(s, O, 13, 20); pasar(t, s);
	t.poner(s, 4, O, [1,1,1,1]); s.board[4].ranks = [1,1,1,1];
	t.jugar(s, P, 8, 20); eq(c.firstBonus, 0, 'al volver no recupera el bonus'); eq(t.Engine.firstCardBonus(s, P), 0);
});
pruebaPrimero('first_card: capturada y retirada en una línea del rival: sale del tablero y pierde el bonus', t => {
	const s = t.nuevo(); const d = t.mano(s, P, [5,5,5,5]); t.jugar(s, P, 5, 20); pasar(t, s); eq(d.firstBonus, 1);
	t.poner(s, 9, O, [9,9,9,9]); t.mano(s, O, [1,1,9,1]);   // captura la 5 (9 > 6) y forma la línea 1-5-9
	const ev = t.jugar(s, O, 1, 20).events;
	eq(has(ev, 'capture'), true); eq(has(ev, 'lines'), true); eq(s.board[5], undefined, 'la carta salió'); eq(d.firstBonus, 0, 'fuera del tablero: sin bonus');
});
pruebaPrimero('first_card: si la carta es capturada conserva el +1 (KEEP_ON_CAPTURE true, regla literal)', t => {
	const s = t.nuevo(); const c = t.mano(s, P, [5,5,5,5]); t.jugar(s, P, 5, 20); pasar(t, s);
	t.mano(s, O, [1,1,9,1]); t.jugar(s, O, 1, 20); eq(s.board[5].owner, O, '9 > 6: capturada'); eq(c.firstBonus, 1, 'conserva el bonus');
	pasar(t, s);
	t.mano(s, P, [1,6,1,1]);   // a la izquierda de la 5 (casilla 4): su lado derecho 6 vs el izquierdo de la carta (5+1 = 6): empate
	eq(t.Engine.preview(s, 0, 4).captures.length, 0, 'la vista previa lo cuenta'); t.jugar(s, P, 4, 20);
	eq(s.board[5].owner, O, 'ahora del rival, resiste con su +1: 6 = 6');
});
pruebaPrimero('first_card: KEEP_ON_CAPTURE false: la carta capturada pierde el +1', t => {
	t.Game.FIRST_PLAYER_CARD_BONUS_KEEP_ON_CAPTURE = false;
	const s = t.nuevo(); const c = t.mano(s, P, [5,5,5,5]); t.jugar(s, P, 5, 20); pasar(t, s);
	t.mano(s, O, [1,1,9,1]); t.jugar(s, O, 1, 20); eq(s.board[5].owner, O); eq(c.firstBonus, 0, 'pierde el bonus al cambiar de dueño');
	pasar(t, s);
	t.mano(s, P, [1,6,1,1]); eq(t.Engine.preview(s, 0, 4).captures.join(), '5', 'con 5 sin bonus, 6 > 5');
	t.jugar(s, P, 4, 20); eq(s.board[5].owner, P);
});
pruebaPrimero('first_card: el segundo jugador nunca lo recibe, ni su primera carta ni las siguientes', t => {
	const s = t.nuevo(); s.first = O; const c = t.mano(s, P, [5,5,5,5]); eq(t.Engine.firstCardBonus(s, P), 0);
	t.jugar(s, P, 5, 20); eq(c.firstBonus, 0); eq(s.firstCardPlaced, false, 'la bandera es solo de quien inicia'); pasar(t, s);
	const d = t.mano(s, O, [1,1,1,1]); t.jugar(s, O, 10, 20); eq(d.firstBonus, 1, 'el rojo inició: su primera carta lleva +1');
});
pruebaPrimero('first_card: la IA usa el bonus de las cartas del tablero al defender y atacar (igual que el motor)', t => {
	const s = t.nuevo(); s.player.hand.length = 0; s.firstCardPlaced = true; const c = t.poner(s, 5, O, [5,5,5,5]); c.firstBonus = 1;   // el atacante ya no recibe bonus
	t.mano(s, P, [1,1,6,1]);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 20, 20, 50);
	eq(ai.features(s.player.hand[0], 1).captured, 0, 'el 5+1 de la carta rival defiende: 6 = 6');
	eq(t.Engine.preview(s, 0, 1).captures.length, 0, 'el motor igual');
	c.firstBonus = 0; ai.update(0, 0, 20, 20, 50); eq(ai.features(s.player.hand[0], 1).captured, 1); eq(t.Engine.preview(s, 0, 1).captures.length, 1);
});
pruebaPrimero('first_card: preview y play+resolve coinciden (partidas con semilla; incluye defensas con bonus)', t => {
	const E = t.Engine; let comparadas = 0, conBonus = 0, defensas = 0;
	for (let semilla = 1; semilla <= 60; semilla++) {
		const s = E.createGame({rules: t.Game, seed: semilla, decks: t.decks});
		for (let paso = 0; paso < 14 && !E.isOver(s); paso++) {
			const mano = E.turnHand(s), libres = []; s.board.forEach((c, i) => { if (c === undefined) libres.push(i); });
			if (!libres.length || !mano.length) break;
			const i = (semilla + paso) % mano.length, p = libres[(semilla * 7 + paso * 3) % libres.length];
			const v = E.preview(s, i, p);
			eq(v.firstBonus, (s.turn === s.first && !s.firstCardPlaced) ? 1 : 0, 'firstBonus de la vista previa');
			if (s.board.some(c => c && c.firstBonus)) defensas++;
			E.apply(s, {type: 'play', index: i, position: p});
			const ev = E.apply(s, {type: 'resolve'}).events;
			if (v.valid && !v.losesByMana) {
				eq(ev.filter(e => e.type === 'capture').map(e => e.position).sort().join(), v.captures.slice().sort().join(), 'capturas, semilla ' + semilla + ' paso ' + paso);
				comparadas++; if (v.firstBonus && v.captures.length) conBonus++;
			}
			E.apply(s, {type: 'endTurn'});
		}
	}
	eq(comparadas > 300, true, 'comparadas ' + comparadas); eq(defensas > 100, true, 'con una carta con bonus en el tablero: ' + defensas);
});

// ---------- mazos aleatorios (Engine.randomDeck, 13-nov-2026) ----------
pruebaBonos('randomDeck: sin repetidas, maná EXACTO de 300 (muchas semillas), repetible con la semilla y distinto entre semillas', t => {
	const E = t.Engine, cat = t.Game.CARTAS;
	const firmas = new Set();
	for (let semilla = 1; semilla <= 300; semilla++) {
		const d = E.randomDeck(cat, 300, semilla);
		eq(new Set(d.map(c => c.id)).size, d.length, 'sin repetidas, semilla ' + semilla); eq(E.deckMana(d), 300, 'maná exacto, semilla ' + semilla);
		eq(d.length >= 40 && d.length <= 100, true, 'tamaño ' + d.length);
		eq(E.randomDeck(cat, 300, semilla).map(c => c.id).join(), d.map(c => c.id).join(), 'misma semilla, mismo mazo');
		firmas.add(d.map(c => c.id).sort((x, y) => x - y).join());
	}
	eq(firmas.size, 300, 'semillas distintas, mazos distintos');
	for (const m of [1, 2, 3, 10, 37, 299]) eq(E.deckMana(E.randomDeck(cat, m, 5)), m, 'maná ' + m);
	const r = {rngState: 9}, d1 = E.randomDeck(cat, 300, r), d2 = E.randomDeck(cat, 300, r);   // con un objeto de azar se avanza: dos mazos distintos
	eq(d1.map(c => c.id).join() === d2.map(c => c.id).join(), false, 'el azar avanza');
	eq(E.randomDeck(cat, 300, 4, {maxCards: 10}).length <= 10, true, 'maxCards');
	// catálogo sin ninguna carta del coste que falta: el máximo <= maná, sin repetir
	const cinco = [1, 2, 3, 4, 5, 6].map(i => ({id: i, ranks: [5, 5, 5, 5], name: 'c' + i}));
	const d = E.randomDeck(cinco, 12, 1); eq(E.deckMana(d), 10, 'solo caben 2 cartas de 5: máximo <= 12'); eq(d.length, 2);
	// cierre por intercambio: 3 cartas de coste 5 y una de coste 7, maná 12 (5+7): si salen dos de 5 (faltan 2) se cambia una de 5 por la de 7
	const mixto = [1, 2, 3, 4].map(i => ({id: i, ranks: i < 4 ? [5, 5, 5, 5] : [7, 7, 7, 7], name: 'm' + i}));
	for (let semilla = 1; semilla <= 20; semilla++) eq(E.deckMana(E.randomDeck(mixto, 12, semilla)), 12, 'cierre exacto por intercambio, semilla ' + semilla);
});
pruebaDefecto('createGame con catálogo: mazos aleatorios de 300, distintos por jugador, repetibles con la semilla; deckInfo', t => {
	const E = t.Engine, g = x => E.createGame({rules: t.Game, seed: x, catalog: t.Game.CARTAS});
	const ids = lado => lado.deck.concat(lado.hand).map(c => c.id).sort((a, b) => a - b).join();
	const s = g(11), s2 = g(11), s3 = g(12);
	eq(ids(s.player) === ids(s.opponent), false, 'azul y rojo distintos'); eq(ids(s.player), ids(s2.player), 'repetible'); eq(ids(s.opponent), ids(s2.opponent));
	eq(ids(s.player) === ids(s3.player), false, 'otra partida, otro mazo');
	for (const lado of [s.player, s.opponent]) {
		const todas = lado.deck.concat(lado.hand); eq(new Set(todas.map(c => c.id)).size, todas.length); eq(todas.reduce((a, c) => a + c.mana, 0) >= 299, true, 'maná 299-300');
	}
	for (const i of [s.deckInfo.player, s.deckInfo.opponent]) eq(i.mana === 299 || i.mana === 300, true, 'maná ' + i.mana);
	eq(s.deckInfo.player.cards, s.player.deck.length + s.player.hand.length);
	eq(t.Game.settings === undefined || t.Game.settings.RANDOM_DECKS === undefined || t.Game.settings.RANDOM_DECKS === true, true);
	const f = E.createGame({rules: t.Game, seed: 11, decks: t.decks}); eq(f.deckInfo.player.cards, t.decks.player.length, 'con decks explícitos sigue igual');
});

// ---------- mazos de un set (Engine.setDeck, 25-nov-2026: misma lógica que el script 7 de la base TRIKA) ----------
pruebaDefecto('setDeck: 60 cartas de un mismo set, 6/12/24/12/6, 8 elementos, sin triples ni perfectas, maná <= 300, repetible', t => {
	const E = t.Engine, cat = t.Game.CARTAS;
	eq(E.catalogSets(cat).length, 100, 'el catálogo trae los 100 sets del modelo SQL');
	eq(cat.every(c => c.set >= 1 && c.set <= 100 && c.rarity >= 1 && c.rarity <= 7), true, 'cada carta tiene set y rareza');
	let en300 = 0;
	for (let semilla = 1; semilla <= 200; semilla++) {
		const set = (semilla % 100) + 1, d = E.setDeck(cat, 300, semilla, {set});
		eq(d.length, 60, 'tamaño, semilla ' + semilla);
		eq([1, 2, 3, 4, 5].map(l => d.filter(c => c.level === l).length).join('/'), '6/12/24/12/6', 'reparto por nivel, semilla ' + semilla);
		eq(d.every(c => c.set === set), true, 'todas del set ' + set);
		eq(d.some(c => c.rarity === 4 || c.rarity === 7), false, 'sin triples ni perfectas');
		eq(new Set(d.map(c => E.elementCode(c.element)).filter(e => e >= 1 && e <= 8)).size, 8, 'los 8 elementos');
		eq(new Set(d.map(c => c.id)).size, 60, 'sin repetidas');
		const mana = E.deckMana(d); eq(mana <= 300 && mana >= 295, true, 'maná ' + mana); if (mana === 300) en300++;
		eq(E.setDeck(cat, 300, semilla, {set}).map(c => c.id).join(), d.map(c => c.id).join(), 'misma semilla, mismo mazo');
	}
	eq(en300 >= 190, true, 'casi siempre justo 300: ' + en300 + ' de 200');
	eq(E.catalogSets(E.setDeck(cat, 300, 3)).length, 1, 'sin set indicado elige uno al azar');
	eq(E.setDeck([{id: 1, ranks: [5, 5, 5, 5]}], 300, 1).length, 0, 'catálogo sin sets: mazo vacío');
});
pruebaDefecto('mazos hechos: 100, uno por set, de 60 cartas de su set, 6/12/24/12/6, 8 elementos, sin triples ni perfectas, legales; por defecto (DECK_MODE "mazo") cada jugador recibe uno distinto', t => {
	const E = t.Engine, cat = t.Game.CARTAS, sets = E.setsConMazo(cat), ids = m => m.map(c => c.id).sort((a, b) => a - b).join();
	eq(E.DEFAULT_RULES.DECK_MODE, 'mazo', 'por defecto'); eq(sets.length, 100);
	for (const s of sets) {
		const m = E.mazoHecho(cat, s), v = E.validateDeck(m, t.Game);
		eq(v.valid, true, 'set ' + s + ': ' + v.errors.join()); eq(m.length, 60); eq(m.every(c => c.set === s && c.rarity !== 4 && c.rarity !== 7), true, 'cartas del set ' + s);
		eq([1, 2, 3, 4, 5].map(l => m.filter(c => c.level === l).length).join('/'), '6/12/24/12/6', 'niveles, set ' + s);
		eq(new Set(m.map(c => E.elementCode(c.element)).filter(e => e > 0)).size, 8, 'elementos, set ' + s);
	}
	const salen = new Set();
	for (let seed = 1; seed <= 60; seed++) {
		const s = E.createGame({rules: t.Game, seed, catalog: cat}), a = s.deckInfo.player.set, b = s.deckInfo.opponent.set;
		eq(a > 0 && b > 0 && a !== b, true, 'sets distintos'); salen.add(a).add(b);
		eq(ids(s.player.deck.concat(s.player.hand)), ids(E.mazoHecho(cat, a)), 'el mazo hecho del azul'); eq(ids(s.opponent.deck.concat(s.opponent.hand)), ids(E.mazoHecho(cat, b)), 'el del rojo');
	}
	eq(salen.size > 50, true, 'salen muchos mazos: ' + salen.size);
	const sinMarca = cat.map(c => Object.assign({}, c, {mazo: undefined}));
	eq(E.createGame({rules: t.Game, seed: 5, catalog: sinMarca}).deckInfo.player.set > 0, true, 'catálogo sin mazos hechos: sorteado de un set');
	eq(E.mazoHecho(cat, 999).length, 0);
});
pruebaDefecto('createGame con DECK_MODE "set": un set distinto por jugador, legal y repetible; "random" y catálogos sin sets usan randomDeck', t => {
	const E = t.Engine, cat = t.Game.CARTAS;
	const g = (seed, rules) => E.createGame({rules: rules || Object.assign({}, t.Game, {DECK_MODE: 'set'}), seed, catalog: cat});
	for (const seed of [1, 2, 3, 11, 99]) {
		const s = g(seed), s2 = g(seed);
		eq(s.deckInfo.player.set > 0 && s.deckInfo.opponent.set > 0, true, 'deckInfo trae el set');
		eq(s.deckInfo.player.set === s.deckInfo.opponent.set, false, 'sets distintos');
		eq(JSON.stringify(s.deckInfo), JSON.stringify(s2.deckInfo), 'repetible con la semilla');
		for (const [lado, info] of [[s.player, s.deckInfo.player], [s.opponent, s.deckInfo.opponent]]) {
			const todas = lado.deck.concat(lado.hand);
			eq(todas.length, 60); eq(todas.every(c => cat[c.id - 1].set === info.set), true, 'todas de su set');
			eq(E.validateDeck(todas, t.Game).valid, true, 'mazo legal');
		}
	}
	const r = g(11, Object.assign({}, t.Game, {DECK_MODE: 'random'}));
	eq(r.deckInfo.player.set, undefined, 'random: sin set'); eq(r.deckInfo.player.mana, 300, 'random: 300 exactos como antes');
	const sinSets = cat.slice(0, 3000).map(c => ({id: c.id, name: c.name, ranks: c.ranks, element: c.element, level: c.level}));
	eq(E.createGame({rules: t.Game, seed: 5, catalog: sinSets}).deckInfo.player.set, undefined, 'catálogo sin sets: randomDeck');
});

// ---------- palancas de equilibrio (13-nov-2026): todas desactivadas por defecto ----------
pruebaDefecto('palancas de equilibrio: valores por defecto (ninguna activa: ¡PRIMER GOLPE! apagada desde el 17-dic-2026) y blindaje retirado', t => {
	const D = t.Engine.DEFAULT_RULES;
	eq([D.FIRST_PLAYER_CARD_BONUS, D.FIRST_PLAYER_EXTRA_MANA, D.FIRST_PLAYER_EXTRA_LIFE, D.FIRST_PLAYER_EXTRA_CARDS, D.SECOND_PLAYER_EXTRA_CARDS, D.FIRST_PLAYER_MANA_PER_TURN, D.FIRST_PLAYER_LINE_BONUS_DAMAGE].join(), '0,0,0,0,0,0,0');
	eq([D.FIRST_PLAYER_DRAWS_FIRST_TURN, D.SECOND_PLAYER_SKIPS_FIRST_DRAW, D.SECOND_PLAYER_NO_CAPTURE_FIRST_TURN, D.FIRST_PLAYER_FIRST_CARD_FREE].join(), 'false,false,false,false');
	const s = t.Engine.createGame({rules: t.Game, seed: 3, decks: t.decks});
	eq(s.player.hand.length, 7); eq(s.opponent.hand.length, 7); eq(t.Engine.life(s, true), 20); eq(t.Engine.life(s, false), 20);
	eq(Math.max(s.player.mana, s.opponent.mana), 20); eq(Math.min(s.player.mana, s.opponent.mana), 20);
	eq(t.Engine.firstCardBonus(s, s.first), 0, 'sin blindaje'); const m = t.Engine.turnModifiers(s, s.first); eq(JSON.stringify(m), '{"cardBonus":0,"noCapture":false,"lineBonus":1,"noCombo":false,"freeCard":false,"forbidden":[],"racha":0,"ventaja":false,"soloProtection":true}', 'la primera carta de quien inicia recibe la protección');
});
pruebaBonos('palanca: mano inicial (FIRST_PLAYER_EXTRA_CARDS, FIRST_PLAYER_DRAWS_FIRST_TURN, SECOND_PLAYER_EXTRA_CARDS negativo)', t => {
	const E = t.Engine, cuenta = () => { const s = E.createGame({rules: t.Game, seed: 5, decks: t.decks}); const o = E.side(s, !s.first); return [E.side(s, s.first).hand.length, o.hand.length, o.deck.length, o.hand.length + o.deck.length]; };
	const total2 = cuenta()[3];   // tamaño del mazo del 2.º jugador (deck1 o deck2 según quién empiece)
	eq(cuenta().slice(0, 3).join(), '7,7,' + (total2 - 7));
	t.Game.FIRST_PLAYER_EXTRA_CARDS = 1; eq(cuenta().slice(0, 2).join(), '8,7');
	t.Game.FIRST_PLAYER_EXTRA_CARDS = 0; t.Game.FIRST_PLAYER_DRAWS_FIRST_TURN = true; eq(cuenta().slice(0, 2).join(), '8,7', 'robar en el 1.er turno = 8 cartas');
	t.Game.FIRST_PLAYER_DRAWS_FIRST_TURN = false; t.Game.SECOND_PLAYER_EXTRA_CARDS = -1; eq(cuenta().slice(0, 3).join(), '7,6,' + (total2 - 6), 'el 2.º con 6: la carta vuelve al fondo del mazo');
	t.Game.SECOND_PLAYER_EXTRA_CARDS = 1; eq(cuenta().slice(0, 2).join(), '7,8');
});
pruebaBonos('palanca: FIRST_PLAYER_MANA_PER_TURN (+V al empezar cada uno de sus primeros N turnos; 0 = toda la partida)', t => {
	const E = t.Engine; t.Game.FIRST_PLAYER_MANA_PER_TURN = 2; t.Game.FIRST_PLAYER_MANA_PER_TURN_TURNS = 3;
	const s = E.createGame({rules: t.Game, seed: 8, decks: t.decks}), ini = s.first, otro = !ini;
	eq(E.side(s, ini).mana, 22, 'el 1.er turno cuenta'); eq(E.side(s, otro).mana, 20);
	// recuento: se pasa el turno sin pagar nada (10 medios turnos: el que inicia llega a su 6.º turno)
	const u = E.createGame({rules: t.Game, seed: 8, decks: t.decks});
	for (let i = 0; i < 10; i++) pasar(t, u);
	eq(E.side(u, ini).mana, 22 + 2 * 2, 'turnos 2 y 3 dan +2 (N = 3); del 4.º en adelante no'); eq(E.side(u, otro).mana, 20);
	t.Game.FIRST_PLAYER_MANA_PER_TURN_TURNS = 0; const w = E.createGame({rules: t.Game, seed: 8, decks: t.decks}); for (let i = 0; i < 10; i++) pasar(t, w);
	eq(E.side(w, ini).mana, 22 + 2 * 5, '0 = toda la partida (6 turnos propios: 1.º + 5)');
});
pruebaBonos('palanca: SECOND_PLAYER_NO_CAPTURE_FIRST_TURN (la primera carta del 2.º jugador no captura; la IA y la vista previa lo saben)', t => {
	const E = t.Engine; t.Game.SECOND_PLAYER_NO_CAPTURE_FIRST_TURN = true;
	const s = t.nuevo(); s.first = O; t.poner(s, 1, O, [1, 1, 3, 1]); t.mano(s, P, [5, 1, 1, 1]); t.mano(s, P, [5, 1, 1, 1]);
	eq(E.turnModifiers(s, P).noCapture, true); eq(E.preview(s, 0, 5).captures.length, 0, 'la vista previa no captura');
	const ia = new t.BalancedAI(s.player.hand, s.board, s.elements); ia.update(0, 0, 20, 20, 50, {mods: E.turnModifiers(s, P)}); eq(ia.features(s.player.hand[0], 5).captured, 0, 'la IA no cuenta la captura');
	t.jugar(s, P, 5, 20); eq(s.board[1].owner, O, 'no captura'); eq(s.secondCardPlaced, true);
	pasar(t, s); s.turn = P; t.poner(s, 8, O, [1, 1, 3, 1]);   // su 2.ª carta ya captura
	eq(E.turnModifiers(s, P).noCapture, false); t.jugar(s, P, 12, 20); eq(s.board[8].owner, P, 'la segunda sí captura');
	const q = t.nuevo(); q.first = P; t.poner(q, 1, O, [1, 1, 3, 1]); t.mano(q, P, [5, 1, 1, 1]); eq(E.turnModifiers(q, P).noCapture, false, 'quien inicia siempre captura'); t.jugar(q, P, 5, 20); eq(q.board[1].owner, P);
});
pruebaBonos('palanca: FIRST_PLAYER_LINE_BONUS_DAMAGE (daño extra de las líneas de quien inicia: "first" = solo la primera, "all" = todas)', t => {
	const E = t.Engine;
	const linea = (s, quien, fila) => { for (let c = 0; c < 2; c++) t.poner(s, fila * 4 + c, quien, [1, 1, 1, 1]); t.mano(s, quien, [1, 1, 1, 1]); pasar(t, s); return t.jugar(s, quien, fila * 4 + 2, 20); };
	for (const [modo, esperado] of [['first', [4, 3]], ['all', [4, 4]], [1, [4, 3]], [2, [4, 4]], ['2', [4, 4]]]) {
		t.Game.FIRST_PLAYER_LINE_BONUS_DAMAGE = 1; t.Game.FIRST_PLAYER_LINE_BONUS_MODE = modo;
		const s = t.nuevo(); s.first = P; eq(E.turnModifiers(s, P).lineBonus, 1);
		t.poner(s, 0, P, [1, 1, 1, 1]); t.poner(s, 1, P, [1, 1, 1, 1]); t.mano(s, P, [1, 1, 1, 1]); eq(E.preview(s, 0, 2).damage, 4, 'vista previa con el extra');
		const ia = new t.BalancedAI(s.player.hand, s.board, s.elements); ia.update(0, 0, 20, 20, 50, {mods: E.turnModifiers(s, P)}); eq(ia.features(s.player.hand[0], 2).points, 4, 'la IA cuenta el extra');
		const ev1 = t.jugar(s, P, 2, 20).events; eq(E.life(s, O), 20 - esperado[0], modo + ': 1.ª línea'); eq(s.firstLines, 1);
		const g = ev1.filter(e => e.type === 'primerGolpe'); eq(g.length, 1); eq(J([g[0].jugador, g[0].danio, g[0].posiciones]), '[true,1,[0,1,2]]', 'evento primerGolpe');
		const r = linea(s, P, 3); eq(E.life(s, O), 20 - esperado[0] - esperado[1], modo + ': 2.ª línea'); eq(has(r.events, 'primerGolpe'), esperado[1] === 4, 'evento solo si hay daño de más');
		const o = t.nuevo(); o.first = O; t.poner(o, 0, P, [1, 1, 1, 1]); t.poner(o, 1, P, [1, 1, 1, 1]); t.mano(o, P, [1, 1, 1, 1]); t.jugar(o, P, 2, 20); eq(E.life(o, O), 17, 'el 2.º jugador no recibe el extra');
	}
	// FURIA cuenta el daño real
	t.Game.BONUS_FURIA = true; t.Game.FIRST_PLAYER_LINE_BONUS_MODE = 'first';
	const f = t.nuevo(); f.first = P; t.poner(f, 0, P, [1, 1, 1, 1]); t.poner(f, 1, P, [1, 1, 1, 1]); t.mano(f, P, [1, 1, 1, 1]); const m0 = f.opponent.mana; t.jugar(f, P, 2, 20); eq(f.opponent.mana - m0, 2, 'FURIA: floor(4 / 2)');
});
pruebaBonos('palanca: FIRST_PLAYER_FIRST_CARD_FREE (la primera carta de quien inicia no cuesta maná; la IA y la vista previa lo saben)', t => {
	const E = t.Engine; t.Game.FIRST_PLAYER_FIRST_CARD_FREE = true;
	const s = t.nuevo(); s.first = P; t.mano(s, P, [5, 5, 5, 5]); t.mano(s, P, [5, 5, 5, 5]); eq(E.turnModifiers(s, P).freeCard, true); eq(E.preview(s, 0, 5).cost, 0); eq(E.preview(s, 0, 5).manaAfter, 20);
	const ia = new t.BalancedAI(s.player.hand, s.board, s.elements); ia.update(0, 0, 3, 20, 50, {mods: E.turnModifiers(s, P)}); eq(ia.payCost(s.player.hand[0]), 0);
	const r = t.jugar(s, P, 5, 20); eq(s.player.mana, 20, 'no paga'); eq(s.player.mana > 0, true);
	pasar(t, s); s.turn = P; eq(E.turnModifiers(s, P).freeCard, false); t.jugar(s, P, 6, 20); eq(s.player.mana, 15, 'la 2.ª carta sí paga (5)');
	const q = t.nuevo(); q.first = O; t.mano(q, P, [5, 5, 5, 5]); eq(E.preview(q, 0, 5).cost, 5, 'el 2.º jugador paga');
	t.Game.FIRST_PLAYER_FIRST_CARD_FREE = false; const z = t.nuevo(); z.first = P; t.mano(z, P, [5, 5, 5, 5]); eq(E.preview(z, 0, 5).cost, 5);
});

// ---------- Nexo sin elemento (13-nov-2026): las casillas Nexo nunca tienen elemento (NEXUS_NO_ELEMENT, con BONUS_NEXO) ----------
const ESQ = [0, 3, 12, 15];
pruebaDefecto('NEXUS_NO_ELEMENT: valores por defecto y las esquinas Nexo nunca llevan elemento al inicio (3000 semillas); las otras 12 conservan el 40,96 %', t => {
	const E = t.Engine, R = t.Game; eq(R.NEXUS_NO_ELEMENT, true); eq(R.BONUS_NEXO, true); eq(JSON.stringify(E.nexusCells(R)), '[0,3,12,15]');
	const N = 3000, conEl = new Array(16).fill(0); let total = 0;
	for (let semilla = 1; semilla <= N; semilla++) {
		const s = E.createGame({rules: R, seed: semilla, decks: t.decks});
		for (const c of E.nexusCells(R)) eq(s.elements[c], E.NEUTRAL, 'esquina ' + c + ' con elemento, semilla ' + semilla);
		s.elements.forEach((e, i) => { if (e !== E.NEUTRAL) { conEl[i]++; total++; eq(e >= 1 && e <= 8, true); } });
	}
	for (let i = 0; i < 16; i++) {
		if (ESQ.includes(i)) eq(conEl[i], 0, 'esquina ' + i);
		else { const f = conEl[i] / N; eq(Math.abs(f - 0.4096) < 0.04, true, 'casilla ' + i + ' frecuencia ' + f.toFixed(3)); }
	}
	const media = total / N; eq(Math.abs(media - 12 * 0.4096) < 0.15, true, 'media de casillas elementales ' + media.toFixed(2) + ' (esperado 4,9)');
});
pruebaDefecto('NEXUS_NO_ELEMENT: tras tablero lleno el re-sorteo tampoco pone elemento en las esquinas (400 semillas)', t => {
	const E = t.Engine; let conElemento = 0;
	for (let semilla = 1; semilla <= 400; semilla++) {
		const s = t.nuevo({seed: semilla}); llenar(t, s); const ev = resolverCon(t, s, 5);
		eq(has(ev, 'fullBoard'), true, 'tablero lleno'); eq(has(ev, 'elements'), true);
		for (const c of ESQ) eq(s.elements[c], E.NEUTRAL, 'esquina ' + c + ' con elemento tras tablero lleno, semilla ' + semilla);
		conElemento += s.elements.filter(e => e !== E.NEUTRAL).length;
	}
	eq(Math.abs(conElemento / 400 - 12 * 0.4096) < 0.4, true, 'media tras tablero lleno ' + (conElemento / 400).toFixed(2));
});
pruebaDefecto('NEXUS_NO_ELEMENT: con BONUS_NEXO apagado o NEXUS_NO_ELEMENT en false las esquinas SÍ pueden tener elemento; NEXUS_CELLS configurable', t => {
	const E = t.Engine, R = t.Game;
	const esquinas = () => { let n = 0; for (let semilla = 1; semilla <= 600; semilla++) { const s = E.createGame({rules: R, seed: semilla, decks: t.decks}); for (const c of ESQ) if (s.elements[c] !== E.NEUTRAL) n++; } return n / (600 * 4); };
	R.BONUS_NEXO = false; let f = esquinas(); eq(Math.abs(f - 0.4096) < 0.04, true, 'sin BONUS_NEXO: ' + f.toFixed(3));
	R.BONUS_NEXO = true; R.NEXUS_NO_ELEMENT = false; f = esquinas(); eq(Math.abs(f - 0.4096) < 0.04, true, 'sin NEXUS_NO_ELEMENT: ' + f.toFixed(3));
	R.NEXUS_NO_ELEMENT = true; R.NEXUS_CELLS = [5, 6]; let n5 = 0, n0 = 0;
	for (let semilla = 1; semilla <= 300; semilla++) { const s = E.createGame({rules: R, seed: semilla, decks: t.decks}); eq(s.elements[5], E.NEUTRAL); eq(s.elements[6], E.NEUTRAL); if (s.elements[0] !== E.NEUTRAL) n0++; }
	eq(n0 > 60, true, 'con NEXUS_CELLS [5,6] la esquina 0 vuelve a tener elementos');
	R.NEXUS_CELLS = null; for (let semilla = 1; semilla <= 100; semilla++) { const s = E.createGame({rules: R, seed: semilla, decks: t.decks}); for (const c of ESQ) eq(s.elements[c], E.NEUTRAL, 'null = esquinas del tablero'); }
	R.ELEMENTAL = false; eq(E.createGame({rules: R, seed: 1, decks: t.decks}).elements, undefined, 'ELEMENTAL apagado: sin elementos');
});
pruebaDefecto('NEXUS_NO_ELEMENT: la carta colocada en una esquina Nexo nunca recibe ±1 de elemento (captura y vista previa)', t => {
	const E = t.Engine;
	for (let semilla = 1; semilla <= 200; semilla++) {
		const s = E.createGame({rules: t.Game, seed: semilla, decks: t.decks});
		for (const c of ESQ) { const pv = (() => { s.phase = 'turn'; s.turn = P; return E.preview(s, 0, c); })(); eq(pv.element, null, 'preview de la esquina sin elemento'); }
	}
});

// ---------- Opción D (13-nov-2026): primera carta del 2.º jugador a distancia mínima de la primera de quien inicia ----------
/** Quien inicia (azul) coloca su primera carta en `pos`; queda el turno del rojo (2.º jugador) con su primera carta pendiente. */
function conPrimera(t, pos, min, metrica) {
	const G = t.Game; G.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = min; G.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = metrica;
	const s = t.nuevo(); s.first = P; for (let i = 0; i < 3; i++) { t.mano(s, P, [1, 1, 1, 1]); t.mano(s, O, [1, 1, 1, 1]); }
	eq(t.Engine.firstCardRestriction(s), null, 'quien inicia no tiene restricción');
	s.player.hand[0].uid = 777;   // las cartas de prueba no traen uid (en una partida real las crea createGame)
	eq(t.Engine.playTurn(s, 0, pos).events.some(e => e.type === 'invalid'), false); eq(s.turn, O);
	return s;
}
const lista = a => a.slice().sort((x, y) => x - y).join();
pruebaBonos('opción D (chebyshev, distancia 2): la 1.ª carta del 2.º no puede ir a una casilla adyacente (ni en diagonal); el motor lo rechaza con un error claro', t => {
	const E = t.Engine, s = conPrimera(t, 5, 2, 'chebyshev'), r = E.firstCardRestriction(s);
	eq(r.from, 5); eq(lista(r.forbidden), '0,1,2,4,6,8,9,10'); eq(lista(r.allowed), '11,12,13,14,15,3,7'.split(',').sort((a, b) => a - b).join());
	const hist = s.history.length, mano = s.opponent.hand.length;
	for (const pos of [0, 1, 2, 4, 6, 8, 9, 10]) {
		const ev = E.apply(s, {type: 'play', index: 0, position: pos}).events, u = ultimo(ev);
		eq(u.type, 'invalid', 'pos ' + pos); eq(u.reason, 'distance'); eq(typeof u.message, 'string'); eq(/distancia/.test(u.message), true, 'mensaje claro');
		eq(E.preview(s, 0, pos).valid, false); eq(E.preview(s, 0, pos).reason, 'distance');
	}
	eq(s.history.length, hist, 'una acción inválida no cambia nada'); eq(s.opponent.hand.length, mano); eq(s.phase, 'turn'); eq(s.board.filter(Boolean).length, 1); eq(s.secondCardPlaced, false);
	eq(E.preview(s, 0, 7).valid, true); eq(E.preview(s, 0, 11).valid, true);
	const ok = E.apply(s, {type: 'play', index: 0, position: 7}).events; eq(has(ok, 'invalid'), false); eq(s.board[7].owner, O); eq(s.secondCardPlaced, true);
});
pruebaBonos('opción D (manhattan, distancia 2): solo se prohíbe la adyacencia ortogonal; la diagonal vale', t => {
	const E = t.Engine, s = conPrimera(t, 5, 2, 'manhattan'), r = E.firstCardRestriction(s);
	eq(lista(r.forbidden), '1,4,6,9'); eq(r.metric, 'manhattan');
	eq(ultimo(E.apply(s, {type: 'play', index: 0, position: 6}).events).reason, 'distance'); eq(E.preview(s, 0, 10).valid, true, 'la diagonal es válida');
	eq(has(E.apply(s, {type: 'play', index: 0, position: 10}).events, 'invalid'), false);
	const c = conPrimera(t, 0, 2, 'manhattan'); eq(lista(E.firstCardRestriction(c).forbidden), '1,4', 'esquina: 2 ortogonales');
	const d = conPrimera(t, 0, 2, 'chebyshev'); eq(lista(E.firstCardRestriction(d).forbidden), '1,4,5', 'esquina: 3 en chebyshev');
	eq(E.cellDistance(0, 5, 4, 'chebyshev'), 1); eq(E.cellDistance(0, 5, 4, 'manhattan'), 2); eq(E.cellDistance(0, 15, 4, 'chebyshev'), 3); eq(E.cellDistance(0, 15, 4, 'manhattan'), 6);
});
pruebaBonos('opción D: desactivada (0) = sin ningún efecto; distancia 3 prohíbe más; solo vale para la 1.ª carta del 2.º jugador', t => {
	const E = t.Engine; eq(E.DEFAULT_RULES.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE, 0, 'desde el 23-nov-2026 la protección de la primera carta es la de solitario'); eq(E.DEFAULT_RULES.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC, 'manhattan');
	const off = conPrimera(t, 5, 0, 'chebyshev'); eq(E.firstCardRestriction(off), null); eq(JSON.stringify(E.turnModifiers(off, O).forbidden), '[]'); eq(E.preview(off, 0, 6).valid, true);
	eq(has(E.apply(off, {type: 'play', index: 0, position: 6}).events, 'invalid'), false, 'desactivada: se puede pegar');
	const cen = conPrimera(t, 5, 3, 'chebyshev'); eq(E.firstCardRestriction(cen), null, 'desde el centro todo el tablero está a menos de 3: no aplica');
	const tres = conPrimera(t, 0, 3, 'chebyshev'); eq(lista(E.firstCardRestriction(tres).forbidden), '1,2,4,5,6,8,9,10', 'distancia 3 desde la esquina'); eq(lista(E.firstCardRestriction(tres).allowed), '3,7,11,12,13,14,15');
	// ya colocó su primera carta: la siguiente no tiene restricción; la de quien inicia, tampoco
	const s = conPrimera(t, 5, 2, 'chebyshev'); E.playTurn(s, 0, 15); eq(s.turn, P);
	eq(E.firstCardRestriction(s), null, 'turno de quien inicia'); E.playTurn(s, 0, 14); eq(s.turn, O);
	eq(E.firstCardRestriction(s), null, 'su 2.ª carta ya no tiene restricción'); eq(has(E.apply(s, {type: 'play', index: 0, position: 6}).events, 'invalid'), false, 'la 2.ª carta del 2.º puede ir junto a la primera de quien inicia');
});
pruebaBonos('opción D: no aplica si la primera carta de quien inicia ya salió del tablero o fue sustituida, ni si no queda ninguna casilla válida', t => {
	const E = t.Engine;
	const a = conPrimera(t, 5, 2, 'chebyshev'); a.board[5] = undefined; eq(E.firstCardRestriction(a), null, 'la primera carta ya no está'); eq(has(E.apply(a, {type: 'play', index: 0, position: 6}).events, 'invalid'), false);
	const b = conPrimera(t, 5, 2, 'chebyshev'); b.board[5] = undefined; t.poner(b, 5, P, [1, 1, 1, 1]); eq(E.firstCardRestriction(b), null, 'otra carta ocupa la casilla (otro uid)');
	// solo quedan libres casillas prohibidas: se juega donde se pueda
	const c = conPrimera(t, 5, 2, 'chebyshev'); for (let i = 0; i < 16; i++) if (i !== 5 && i !== 6) t.poner(c, i, O, [1, 1, 1, 1]);
	eq(E.firstCardRestriction(c), null, 'sin casillas válidas la restricción no aplica'); eq(has(E.apply(c, {type: 'play', index: 0, position: 6}).events, 'invalid'), false);
	// el tablero reducido: con una casilla permitida sí se obliga a usarla
	const d = conPrimera(t, 5, 2, 'chebyshev'); for (let i = 0; i < 16; i++) if (i !== 5 && i !== 6 && i !== 15) t.poner(d, i, O, [1, 1, 1, 1]);
	eq(lista(E.firstCardRestriction(d).allowed), '15'); eq(ultimo(E.apply(d, {type: 'play', index: 0, position: 6}).events).reason, 'distance');
});
pruebaBonos('opción D: la IA (todas las IAs y la asistencia F1) solo elige casillas válidas con turnModifiers.forbidden', t => {
	const E = t.Engine; let comprobadas = 0;
	for (const [metrica, min] of [['chebyshev', 2], ['manhattan', 2], ['chebyshev', 3]]) {
		for (let pos = 0; pos < 16; pos++) {
			const s = conPrimera(t, pos, min, metrica), r = E.firstCardRestriction(s); if (!r) continue;
			const mods = E.turnModifiers(s, O); eq(lista(mods.forbidden), lista(r.forbidden));
			for (const K of [t.BalancedAI, t.OffensiveAI, t.DefensiveAI, t.RandomAI]) {
				const ia = new K(s.opponent.hand, s.board, s.elements); let n = 0; ia.random = () => ((n = (n * 1103515245 + 12345 + pos) % 2147483648) / 2147483648);
				ia.update(0, 0, 20, 20, 50, {mods}); eq(ia.nextCard !== undefined, true);
				eq(r.allowed.includes(ia.nextPosition), true, K.name + ' eligió ' + ia.nextPosition + ' con ' + metrica + ' ' + min + ' tras ' + pos); comprobadas++;
			}
		}
	}
	eq(comprobadas > 100, true);
});
pruebaBonos('opción D: partidas completas IA contra IA (4 duelos, 2 métricas): ninguna jugada inválida por distancia y la regla sí se aplicó', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js'), orig = E.apply;
	let invalidas = 0, restringidas = 0, partidas = 0;
	E.apply = function(s, a) {
		if (a.type === 'play' && E.firstCardRestriction(s)) restringidas++;
		const r = orig.call(E, s, a); if (r.events.some(e => e.type === 'invalid' && e.reason === 'distance')) invalidas++; return r;
	};
	try {
		for (const metrica of ['chebyshev', 'manhattan']) {
			t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; t.Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = metrica; t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
			for (const [az, ro] of [['BALANCED', 'BALANCED'], ['OFFENSIVE', 'DEFENSIVE'], ['DEFENSIVE', 'OFFENSIVE'], ['RANDOM', 'RANDOM']])
				for (let semilla = 1; semilla <= 8; semilla++) {
					const s = crearPartida(t, 900 + semilla); jugarPartida(t, s, az, ro); partidas++;
					eq(E.isOver(s), true, 'la partida termina');
					// la 1.ª carta del 2.º jugador respeta la distancia (se comprueba en el historial)
					const jug = s.history.filter(h => h.type === 'play'); eq(jug.length >= 2, true);
				}
		}
	} finally { E.apply = orig; }
	eq(invalidas, 0, 'jugadas inválidas por distancia'); eq(restringidas >= partidas - 2, true, 'turnos restringidos ' + restringidas + ' de ' + partidas);
});
pruebaBonos('opción D: en una partida completa la 1.ª carta del 2.º queda a la distancia pedida (se repite con Engine.replay)', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	for (const metrica of ['chebyshev', 'manhattan']) {
		t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; t.Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = metrica; t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
		for (let semilla = 1; semilla <= 12; semilla++) {
			const s = crearPartida(t, 500 + semilla); jugarPartida(t, s, 'BALANCED', 'BALANCED');
			const jug = s.history.filter(h => h.type === 'play'); eq(jug.length >= 2, true);
			eq(E.cellDistance(jug[0].position, jug[1].position, 4, metrica) >= 2, true, metrica + ' semilla ' + semilla + ': ' + jug[0].position + ' y ' + jug[1].position);
			const rep = E.replay({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS}, s.history).state; eq(E.winner(rep), E.winner(s), 'la repetición coincide');
		}
	}
});

// ---------- primera carta protegida (13-nov-2026): "la primera carta colocada en el tablero no puede ser capturada en el siguiente turno" ----------
pruebaDefecto('valores por defecto: regla de colocación D en 0 (23-nov-2026: la primera carta se protege solo con la protección en solitario); FIRST_CARD_PROTECTED y C apagadas', t => {
	const D = t.Engine.DEFAULT_RULES;
	eq(D.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE, 0); eq(D.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC, 'manhattan');
	eq(D.FIRST_CARD_PROTECTED, false); eq(D.FIRST_PLAYER_FIRST_CARD_FREE, false); eq(D.SECOND_PLAYER_NO_CAPTURE_FIRST_TURN, false);
	eq(t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE, 0); eq(t.Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC, 'manhattan'); eq(t.Game.FIRST_CARD_PROTECTED, false);
});
pruebaDefecto('regla de colocación (encendida con 2, manhattan): solo los 4 lados de la primera carta; la diagonal vale; sin FIRST_CARD_PROTECTED no hay inmunidad', t => {
	t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; const E = t.Engine, s = t.nuevo(); s.first = P; t.mano(s, P, [1, 1, 1, 1]); t.mano(s, O, [10, 10, 10, 10]); s.player.hand[0].uid = 778;
	t.Engine.playTurn(s, 0, 5); eq(!!s.board[5].protected, false, 'sin escudo: la protección está apagada');
	const r = E.firstCardRestriction(s); eq(lista(r.forbidden), '1,4,6,9'); eq(r.metric, 'manhattan');
	for (const pos of [1, 4, 6, 9]) { eq(E.preview(s, 0, pos).valid, false, 'lado ' + pos); eq(ultimo(E.apply(s, {type: 'play', index: 0, position: pos}).events).reason, 'distance'); }
	for (const pos of [0, 2, 8, 10]) eq(E.preview(s, 0, pos).valid, true, 'diagonal ' + pos);
});
for (const inicia of [P, O]) {
	const rival = !inicia, nom = inicia === P ? 'inicia el azul' : 'inicia el rojo';
	pruebaProtegida('FIRST_CARD_PROTECTED (' + nom + '): la primera carta es inmune el turno siguiente, preview == motor, y deja de serlo después', t => {
		const E = t.Engine, s = t.nuevo(); s.first = inicia;
		t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 5, 20);
		const primera = s.board[5]; eq(primera.protected, true, 'la primera carta queda protegida'); pasar(t, s);
		eq(s.turn, rival); eq(primera.protected, true, 'sigue protegida durante el turno del rival');
		// el rival coloca adyacente con valores altísimos: ni la vista previa ni el motor capturan; sí cobra su Nexo/otros bonos aparte
		t.mano(s, rival, [10, 10, 10, 10]); const hand = E.turnHand(s); const idx = 0;
		eq(hand[idx].owner, rival);
		const pv = E.preview(s, idx, 6); eq(pv.captures.length, 0, 'vista previa: no captura la protegida');
		const antesMana = E.side(s, rival).mana; t.jugar(s, rival, 6, antesMana);
		eq(s.board[5].owner, inicia, 'el motor no la captura'); eq(s.board[6].owner, rival, 'la carta del rival sí se coloca (adyacente permitido)');
		pasar(t, s); eq(primera.protected, false, 'al terminar el turno del rival ya no está protegida');
		// el turno siguiente del rival SÍ puede capturarla (después de que el que inició juegue otra carta)
		t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 14, 20); pasar(t, s);
		t.mano(s, rival, [10, 10, 10, 10]); E.side(s, rival).mana = 20; const pv2 = E.preview(s, 0, 9); eq(pv2.captures.includes(5), true, 'preview: ya capturable');
		t.jugar(s, rival, 9, 20); eq(s.board[5].owner, rival, 'el motor la captura');
	});
	pruebaProtegida('FIRST_CARD_PROTECTED (' + nom + '): es inmunidad por carta (otras cartas del tablero se capturan) y solo la primera de la partida', t => {
		const E = t.Engine, s = t.nuevo(); s.first = inicia;
		t.poner(s, 12, inicia, [1, 1, 1, 1]);   // una carta cualquiera del que inició (sin proteger)
		t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 5, 20); eq(s.board[5].protected, true); eq(!!s.board[12].protected, false); pasar(t, s);
		t.mano(s, rival, [10, 10, 10, 10]); eq(E.preview(s, 0, 8).captures.join(), '12', 'se puede capturar la carta sin proteger');
		eq(E.preview(s, 0, 6).captures.length, 0, 'y la protegida no');
		t.jugar(s, rival, 8, 20); eq(s.board[12].owner, rival, 'capturó la carta no protegida'); eq(s.board[5].owner, inicia);
		// la 2.ª carta de quien inició no queda protegida; la primera del rival tampoco
		pasar(t, s); t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 0, 20); eq(!!s.board[0].protected, false); eq(!!s.board[8].protected, false);
	});
	pruebaProtegida('FIRST_CARD_PROTECTED (' + nom + '): la IA y turnModifiers/captureDetails no cuentan la captura; desactivable', t => {
		const E = t.Engine;
		for (const IA of [t.BalancedAI, t.OffensiveAI, t.DefensiveAI]) {
			const s = t.nuevo(); s.first = inicia; t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 5, 20); pasar(t, s);
			t.mano(s, rival, [10, 10, 10, 10]); const h = E.side(s, rival).hand;
			const ia = new IA(h, s.board, s.elements); ia.update(0, 0, 20, 20, 50, {mods: E.turnModifiers(s, rival)});
			eq(ia.features(h[0], 6).captured, 0, IA.name + ': no cuenta la captura de la protegida');
			eq(E.captureDetails(s.board, s.elements, h[0], 6, t.Game).length, 0, 'captureDetails');
			t.Game.FIRST_CARD_PROTECTED = false;   // apagada a media partida: la regla se lee en vivo
			eq(E.captureDetails(s.board, s.elements, h[0], 6, t.Game).length, 1, 'regla apagada: captureDetails la captura'); eq(E.preview(s, 0, 6).captures.length, 1, 'regla apagada: preview');
			const ia2 = new IA(h, s.board, s.elements); ia2.update(0, 0, 20, 20, 50, {mods: E.turnModifiers(s, rival)}); eq(ia2.features(h[0], 6).captured, 1, 'regla apagada: la IA sí cuenta');
			t.Game.FIRST_CARD_PROTECTED = true;
		}
		t.Game.FIRST_CARD_PROTECTED = false; const s = t.nuevo(); s.first = inicia; t.mano(s, inicia, [1, 1, 1, 1]); t.jugar(s, inicia, 5, 20);
		eq(!!s.board[5].protected, false, 'apagada: la primera carta no se protege'); pasar(t, s); t.mano(s, rival, [10, 10, 10, 10]); t.jugar(s, rival, 6, 20); eq(s.board[5].owner, rival, 'apagada: se captura como antes');
	});
}
pruebaProtegida('FIRST_CARD_PROTECTED: el 2.º jugador sí coloca adyacente y cobra sus bonos (Nexo) aunque no capture', t => {
	solo(t, 'NEXO'); t.Game.BONUS_NEXO = true; const E = t.Engine, s = t.nuevo(); s.first = P;
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 1, 20); pasar(t, s);
	t.mano(s, O, [10, 10, 10, 10]); const pv = E.preview(s, 0, 0); eq(pv.captures.length, 0); eq(pv.combo.nexo, t.Game.NEXO_VALUE, 'la vista previa suma el Nexo'); eq(pv.combo.total >= t.Game.NEXO_VALUE, true);
	const r = t.jugar(s, O, 0, 20); eq(r.gain, pv.combo.total, 'el motor da lo mismo que la vista previa'); eq(s.board[1].owner, P); eq(s.board[0].owner, O);
});
// ---------- EXHUMAR (rediseño del 23-nov-2026): una o más cartas del cementerio, +1 de maná cada una, sin límite, sin «Al sacrificar» ----------
const cementerio = (t, s, n, extra) => { for (let i = 0; i < n; i++) { const c = t.carta([9, 9, 9, 9], null, extra); c.owner = c.deckOwner = c.originalOwner = P; s.player.graveyard.push(c); } };
pruebaDefecto('EXHUMAR (por defecto, 25-nov-2026): cada carta da su coste, sin límite por turno y sin activar su habilidad «Al sacrificar»', t => {
	const E = t.Engine, s = t.nuevo(); cementerio(t, s, 3, {activa: 2, hability: 'x'}); const antes = s.player.mana;
	for (let k = 0; k < 3; k++) {
		const ev = E.apply(s, {type: 'exhume', index: 0}).events, b = ev.find(e => e.type === 'bonus');
		eq(b.tipo, 'EXHUMAR'); eq(b.cantidad, 9, 'una carta de coste 9 da 9'); eq(ev.some(e => e.type === 'ability'), false, 'sin «Al sacrificar»');
	}
	eq(s.player.mana, antes + 27); eq(s.player.graveyard.length, 0); eq(s.player.exile.length, 3); eq(s.exhumes, 3); eq(s.abilityLog.length, 0);
	eq(E.canExhume(s), false, 'cementerio vacío');
});
pruebaDefecto('EXHUMAR: solo una a una (no hay «exhumar todas»); con EXHUMAR_TRIGGERS vuelve el activador 2; límite y valor configurables', t => {
	const E = t.Engine; let s = t.nuevo(); cementerio(t, s, 3);
	eq(ultimo(E.apply(s, {type: 'exhume', all: true}).events).reason, 'index', 'sin índice no se exhuma nada'); eq(s.player.graveyard.length, 3);
	t.Game.EXHUMAR_TRIGGERS = true; s = t.nuevo(); cementerio(t, s, 2, {activa: 2, hability: 'x'});
	eq(E.apply(s, {type: 'exhume', index: 0}).events.filter(e => e.type === 'ability').length, 1, 'con la regla, activa su «Al sacrificar»');
	t.Game.EXHUMAR_TRIGGERS = false; t.Game.EXHUMAR_PER_TURN = 1; s = t.nuevo(); cementerio(t, s, 3);
	E.apply(s, {type: 'exhume', index: 0}); eq(ultimo(E.apply(s, {type: 'exhume', index: 0}).events).reason, 'limit', 'con límite 1, la segunda no');
	t.Game.EXHUMAR_VALUE = null; t.Game.EXHUMAR_PER_TURN = null; s = t.nuevo(); cementerio(t, s, 1);
	eq(E.apply(s, {type: 'exhume', index: 0}).events.find(e => e.type === 'bonus').cantidad, 9, 'EXHUMAR_VALUE null = su coste');
});
pruebaDefecto('EXHUMAR (sin coste de vida): la IA exhuma (todo lo que haga falta) antes de sacrificar cartas de la mano', t => {
	t.Game.EXHUMAR_LIFE_COST = 0; const E = t.Engine, s = t.nuevo(); s.player.hand.length = 0; t.mano(s, P, [9, 9, 9, 9]); t.mano(s, P, [8, 8, 8, 8]); cementerio(t, s, 6);
	const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 4, 20, 20, {graveyard: s.player.graveyard, thisLife: 20, thatLife: 20, mods: E.turnModifiers(s, P)});
	eq(ai.exhume.length > 0, true, 'exhuma del cementerio');
	const despues = 4 + ai.exhume.reduce((a, c) => a + E.exhumeMana(c, t.Game), 0) + ai.banish.reduce((a, c) => a + E.sacrificeMana(c, t.Game), 0) - ai.nextCard.mana;
	eq(despues >= 1, true, 'el plan le deja maná para pagar: ' + despues);
});
// ---------- EXHUMAR (24-nov-2026): sin límite, +1 de maná y −1 de vida por carta, sin su habilidad ----------
pruebaDefecto('EXHUMAR (24/25-nov-2026): todas las que quieras; cada una da su coste de maná, quita 1 de vida y no activa su habilidad', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; cementerio(t, s, 3, {activa: 2, hability: 'x'}); const m0 = s.player.mana, v0 = E.life(s, P);
	let ev = [];
	for (let i = 0; i < 3; i++) ev = ev.concat(E.apply(s, {type: 'exhume', index: 0}).events);
	eq(s.player.mana - m0, 27, 'su coste por carta (9 + 9 + 9)'); eq(v0 - E.life(s, P), 3, '−1 de vida por carta'); eq(E.life(s, O), 20, 'el rival no cambia');
	eq(s.player.graveyard.length, 0); eq(s.player.exile.length, 3); eq(ev.filter(e => e.type === 'ability').length, 0, 'sin habilidad');
	eq(ev.filter(e => e.type === 'lifeLoss').map(e => e.amount + '/' + e.reason).join(), '1/exhumar,1/exhumar,1/exhumar');
	eq(E.side(s, O).damage, 0, 'no cuenta como daño del rival');
});
pruebaDefecto('EXHUMAR con 1 de vida: quien exhuma queda en 0 y pierde por vida', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; conVida(t, s, P, 1); cementerio(t, s, 1);
	E.apply(s, {type: 'exhume', index: 0}); eq(E.life(s, P), 0); eq(E.isOver(s), true); eq(E.winner(s), -1, 'gana el rival');
});
pruebaDefecto('EXHUMAR: una carta devuelta del cementerio a la mano ya no es del cementerio: se sacrifica normal (su coste, sin perder vida)', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; cementerio(t, s, 1); const v0 = E.life(s, P);
	E.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 0, toOwner: P, to: 'hand'});
	const m0 = s.player.mana, i = s.player.hand.length - 1; E.apply(s, {type: 'sacrifice', index: i});
	eq(s.player.mana - m0, 9, 'coste completo (9)'); eq(E.life(s, P), v0, 'sin coste de vida');
});
pruebaDefecto('EXHUMAR (IA, con coste de vida): no exhuma por debajo de 2 de vida y no vacía el cementerio sin necesidad', t => {
	const E = t.Engine;
	const plan = vida => { const s = t.nuevo(); s.turn = P; conVida(t, s, P, vida); s.player.hand.length = 0; t.mano(s, P, [9, 9, 9, 9]); t.mano(s, P, [8, 8, 8, 8]); t.mano(s, P, [3, 3, 3, 3]); cementerio(t, s, 10);
		const ai = new t.BalancedAI(s.player.hand, s.board, s.elements); ai.update(0, 0, 4, 20, 20, {graveyard: s.player.graveyard, thisLife: vida, thatLife: 20, mods: E.turnModifiers(s, P)}); return ai; };
	eq(plan(2).exhume.length, 0, 'vida 2: nada'); eq(plan(3).exhume.length <= 1, true, 'vida 3: como mucho 1');
	eq(plan(20).exhume.length < 10, true, 'no exhuma todo el cementerio');
});

// ---------- utilidades: mazo de n cartas para el jugador azul ----------
const mazoDe = (t, s, n, extra) => { s.player.deck.length = 0; for (let i = 0; i < n; i++) { const c = t.carta([4 + (i % 5), 4, 4, 4], null, Object.assign({id: 100 + i, name: 'm' + i}, extra)); c.owner = c.deckOwner = c.originalOwner = P; c.uid = 9000 + i; s.player.deck.push(c); } };

// ---------- DOMINIO (reactivado el 23-nov-2026): capturar con un lado de valor impreso A da +1 de maná (volátil) ----------
pruebaDefecto('DOMINIO: el A en una casilla con −1 (vale 9) captura un 8 y da ¡DOMINIO!; el A en su casilla (+1 = 11) captura otro A; el maná es volátil', t => {
	const E = t.Engine; t.Game.VOLATILE_MANA = true; t.Game.DOMINIO_MODE = 'attack';   // regla del 23-nov-2026
	let s = t.nuevo(); s.elements[5] = 1; t.poner(s, 1, O, [1, 1, 8, 1]); t.mano(s, P, [10, 1, 1, 1]);   // carta neutral en casilla de fuego: A → 9 > 8
	let r = t.jugar(s, P, 5, 20); eq(s.board[1].owner, P, 'captura con el A rebajado'); const d = bono(r.events, 'DOMINIO'); eq(d.cantidad, 1); eq(d.volatil, true, 'maná volátil');
	eq(E.volatileMana(s, P).total >= 1, true);
	s = t.nuevo(); s.elements[5] = 1; t.poner(s, 1, O, [1, 1, 10, 1]); t.mano(s, P, [10, 1, 1, 1], 'FUEGO');   // A de fuego en casilla de fuego: 11 > A
	r = t.jugar(s, P, 5, 20); eq(s.board[1].owner, P, 'el 11 gana al A'); eq(bono(r.events, 'DOMINIO').cantidad, 1);
	s = t.nuevo(); t.poner(s, 1, O, [1, 1, 10, 1]); t.mano(s, P, [10, 1, 1, 1]);   // A contra A sin elementos: empate, no captura
	r = t.jugar(s, P, 5, 20); eq(s.board[1].owner, O, 'A contra A empata'); eq(bono(r.events, 'DOMINIO'), undefined);
});

// ---------- MAZO VACÍO: pierde quien no puede hacer el robo obligatorio (16-dic-2026; antes la derrota era inmediata) ----------
/** Turno del rojo con su mazo a salvo y vuelta al azul. Devuelve los eventos del comienzo del turno del azul. */
function vueltaAzul(t, s) { pasar(t, s); s.opponent.deck.length = Math.max(s.opponent.deck.length, 5); t.mano(s, O, [1, 1, 1, 1]); t.jugar(s, O, 12, 20); return pasar(t, s).events; }
pruebaDefecto('MAZO VACÍO: robar la última carta NO hace perder; pierde al empezar el turno en que debe robar y no puede ("deck")', t => {
	const E = t.Engine; eq(E.DEFAULT_RULES.EMPTY_DECK_LOSS, true);
	const s = t.nuevo(); mazoDe(t, s, 1); t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 15, 20);
	vueltaAzul(t, s);   // el azul roba su última carta
	eq(s.player.deck.length, 0); eq(s.loser, undefined, 'con el mazo recién vaciado sigue jugando'); eq(s.phase, 'turn');
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 2, 20); eq(s.loser, undefined, 'su jugada se resuelve');
	const ev = vueltaAzul(t, s);
	eq(s.loser, P); eq(s.loseReason, 'deck'); eq(E.isOver(s), true); eq(ev.filter(e => e.type === 'gameOver').length, 1); eq(ev.find(e => e.type === 'gameOver').reason, 'deck');
});
pruebaDefecto('MAZO VACÍO: el último turno aún puede ganar la partida', t => {
	const E = t.Engine, s = t.nuevo(); mazoDe(t, s, 0); t.poner(s, 4, P, [1, 1, 1, 1]); t.poner(s, 5, P, [1, 1, 1, 1]); s.opponent.lifeLost = E.life(s, O) - 3;
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 6, 20); eq(E.winner(s) > 0, true, 'gana por vida con el mazo vacío');
});
pruebaDefecto('MAZO VACÍO: sin robo obligatorio no hay derrota (primer turno y mano llena)', t => {
	let s = t.nuevo(); s.opponent.turns = 0; s.opponent.deck.length = 0; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 15, 20); pasar(t, s);   // primer turno del rojo: no roba
	eq(s.turn, O); eq(s.loser, undefined, 'primer turno');
	t.Game.MAX_HAND = 14;   // con tope de mano (solo Pruebas) no hay robo obligatorio con la mano llena
	s = t.nuevo(); t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 15, 20); mazoDe(t, s, 0);
	while (s.player.hand.length < t.Game.MAX_HAND) s.player.hand.push(t.Engine.makeCard(t.decks.player[0], P));
	vueltaAzul(t, s); eq(s.player.hand.length, t.Game.MAX_HAND); eq(s.loser, undefined, 'mano llena: no roba, no pierde');
});
pruebaDefecto('MAZO VACÍO: una habilidad que vacía un mazo no hace perder en el acto, sino en el siguiente robo de su dueño', t => {
	const E = t.Engine, s = t.nuevo(); mazoDe(t, s, 2);
	for (let k = 0; k < 2; k++) E.apply(s, {type: 'move', fromOwner: P, from: 'deck', index: 'top', toOwner: P, to: 'graveyard'});
	eq(s.player.deck.length, 0); eq(s.loser, undefined);
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 15, 20); vueltaAzul(t, s); eq(s.loser, P); eq(s.loseReason, 'deck');
});
pruebaDefecto('MAZO VACÍO: con la regla apagada se sigue jugando; un mazo legal necesita al menos 33 cartas (reglas sin MIN_DECK_CARDS: 8, mano y primer robo)', t => {
	const E = t.Engine, antiguas = {HAND_SIZE: 7, EMPTY_DECK_LOSS: true};   // reglas guardadas de una partida antigua: sin MIN_DECK_CARDS
	eq(E.validateDeck(t.decks.player.slice(0, 32), t.Game).valid, false); eq(E.validateDeck(t.decks.player.slice(0, 33), t.Game).valid, true);
	eq(E.validateDeck(t.decks.player.slice(0, 7), antiguas).valid, false); eq(E.validateDeck(t.decks.player.slice(0, 8), antiguas).valid, true, 'antiguas: 8');
	eq(E.validateDeck(t.decks.player.slice(0, 7), {HAND_SIZE: 7, EMPTY_DECK_LOSS: false}).valid, true, 'antiguas sin robo obligatorio: 7');
	t.Game.EMPTY_DECK_LOSS = false; const s = t.nuevo(); mazoDe(t, s, 0); t.mano(s, P, [1, 1, 1, 1], [1, 1, 1, 1]); t.jugar(s, P, 15, 20); vueltaAzul(t, s);
	eq(s.loser, undefined, 'apagado: sigue jugando'); eq(E.validateDeck(t.decks.player.slice(0, 7), t.Game).valid, false, 'apagado: sigue el mínimo de 33');
});
pruebaDefecto('EXHUMAR hasta 0 de vida es derrota por vida, no por falta de jugadas', t => {
	const E = t.Engine, s = t.nuevo(); s.player.hand.length = 0; s.player.hand.push(E.makeCard(t.decks.player[0], P)); s.player.mana = 1; s.player.graveyard.push(E.makeCard(t.decks.player[1], P));
	s.player.lifeLost = E.life(s, P) - 1; const ev = E.apply(s, {type: 'exhume', index: 0}).events;
	eq(E.life(s, P), 0); eq(E.winner(s) < 0, true); eq(s.loseReason, undefined); eq(ev.find(e => e.type === 'gameOver').reason, 'life');
});

// ---------- MANÁ VOLÁTIL (23-nov-2026): el maná de los bonos de jugada caduca al final del siguiente turno de quien lo ganó ----------
function pruebaVolatil(nombre, fn) { correr(nombre, t => { t.Game.VOLATILE_MANA = true; fn(t); }, todoApagado); }
/** Azul coloca un 10-10-10-10 en la casilla 5 junto a dos cartas rojas (1 y 4): captura 2 = ¡SUPER! +1 (volátil). */
function superVolatil(t, s, mana) { t.poner(s, 1, O, [1, 1, 1, 1]); t.poner(s, 4, O, [1, 1, 1, 1]); t.mano(s, P, [10, 10, 10, 10]); return t.jugar(s, P, 5, mana); }
pruebaDefecto('MANÁ VOLÁTIL: eliminado (apagado) por defecto; con la regla encendida, volátiles PLUS, SUPER, ELEMENTAL, DOMINIO y COMBO (no HUMILLACIÓN ni NEXO)', t => {
	const D = t.Engine.DEFAULT_RULES; eq(D.VOLATILE_MANA, false, 'eliminado el 24-nov-2026: todo el maná en un solo contador');
	eq(JSON.stringify(D.VOLATILE_BONUSES), '["PLUS","SUPER","ELEMENTAL","DOMINIO","COMBO"]');
});
pruebaVolatil('MANÁ VOLÁTIL: el ¡SUPER! ganado en tu turno sigue durante el turno rival y caduca al final de tu siguiente turno si no lo gastas', t => {
	solo(t, 'SUPER'); t.Game.VOLATILE_MANA = true; const E = t.Engine, s = t.nuevo();
	const r = superVolatil(t, s, 20); eq(r.gain, 1); eq(s.player.mana, 11); eq(r.events.find(e => e.type === 'bonus').volatil, true);
	eq(JSON.stringify(E.volatileMana(s, P)), '{"total":1,"expiring":0}', 'en su turno: aún no caduca');
	let ev = pasar(t, s).events; eq(ev.some(e => e.type === 'volatile'), false); eq(s.player.mana, 11);
	eq(JSON.stringify(E.volatileMana(s, P)), '{"total":1,"expiring":1}', 'en el turno rival: caduca al final de su próximo turno');
	pasar(t, s); eq(s.turn, P); eq(s.player.mana, 11, 'puede usarlo en su siguiente turno');
	ev = pasar(t, s).events; const v = ev.find(e => e.type === 'volatile');
	eq(v.owner, P); eq(v.amount, 1); eq(v.mana, 10); eq(s.player.mana, 10, 'no lo gastó: caduca'); eq(E.volatileMana(s, P).total, 0);
});
pruebaVolatil('MANÁ VOLÁTIL: al pagar se gasta primero el volátil (y entonces ya no caduca nada)', t => {
	solo(t, 'SUPER'); t.Game.VOLATILE_MANA = true; const E = t.Engine, s = t.nuevo();
	superVolatil(t, s, 20); pasar(t, s); pasar(t, s);
	const antes = s.player.mana; t.mano(s, P, [1, 1, 1, 1]); E.apply(s, {type: 'play', index: 0, position: 15}); E.apply(s, {type: 'resolve'});
	eq(s.player.mana, antes - 1); eq(E.volatileMana(s, P).total, 0, 'el coste 1 se pagó con el volátil');
	const ev = pasar(t, s).events; eq(ev.some(e => e.type === 'volatile'), false); eq(s.player.mana, antes - 1, 'no se pierde nada más');
});
pruebaVolatil('MANÁ VOLÁTIL: NEXO y HUMILLACIÓN son permanentes; apagado, nada caduca', t => {
	solo(t, 'NEXO', 'HUMILLACION'); t.Game.VOLATILE_MANA = true; const E = t.Engine; let s = t.nuevo();
	t.mano(s, P, [1, 1, 1, 1]); const r = t.jugar(s, P, 0, 20); eq(r.gain, 1); eq(E.volatileMana(s, P).total, 0, 'NEXO permanente');
	s = t.nuevo(); s.elements[5] = 1; t.poner(s, 4, O, [1, 1, 1, 1]); t.mano(s, P, [1, 1, 1, 1], 'FUEGO');   // 1 impreso (+1 por la casilla de fuego) captura: ¡HUMILLACIÓN!
	const h = t.jugar(s, P, 5, 20); eq(h.events.some(e => e.type === 'bonus' && e.tipo === 'HUMILLACION'), true, 'hubo HUMILLACIÓN'); eq(E.volatileMana(s, P).total, 0, 'HUMILLACIÓN permanente');
	t.Game.VOLATILE_MANA = false; solo(t, 'SUPER'); s = t.nuevo(); superVolatil(t, s, 20); pasar(t, s); pasar(t, s);
	const ev = pasar(t, s).events; eq(ev.some(e => e.type === 'volatile'), false); eq(s.player.mana, 11, 'apagado: el SUPER se queda');
});
pruebaVolatil('MANÁ VOLÁTIL: partidas completas IA contra IA (reglas por defecto) terminan; caducar nunca deja el maná en 0 o menos', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	for (const k of Object.keys(E.DEFAULT_RULES)) t.Game[k] = JSON.parse(JSON.stringify(E.DEFAULT_RULES[k]));
	t.Game.START_AUCTION = true; t.Game.VOLATILE_MANA = true; t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	let caducados = 0, volatiles = 0;
	for (let seed = 1; seed <= 8; seed++) {
		const s = crearPartida(t, 800 + seed); jugarPartida(t, s, 'BALANCED', 'BALANCED'); eq(E.isOver(s), true);
		const q = E.createGame({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS});
		for (const h of s.history) for (const e of E.apply(q, h).events) if (e.type === 'bonus' && e.volatil) volatiles++; else if (e.type === 'volatile') { caducados++; eq(e.mana > 0, true, 'semilla ' + seed + ': maná tras caducar ' + e.mana); }
		eq(E.winner(q), E.winner(s));
	}
	eq(volatiles > 0, true, 'hubo bonos con maná volátil');
});

// ---------- SUBASTA DE INICIO (23-nov-2026): ofertas secretas de maná por empezar; gana la mayor y la paga; empate = sorteo ----------
function pruebaSubasta(nombre, fn) { correr(nombre, t => { t.Game.START_AUCTION = true; t.Game.AUCTION_MODE = 'mana'; fn(t); }, todoApagado); }   // subasta de MANÁ (desde el 27-nov-2026 la de cartas es la de por defecto)
const subasta = (t, seed, p, o) => { const s = t.Engine.createGame({rules: t.Game, seed: seed, decks: t.decks}); return {s, r: t.Engine.apply(s, {type: 'auction', player: p, opponent: o})}; };
pruebaDefecto('SUBASTA DE INICIO: activa por defecto (reactivada el 27-nov-2026); oferta máxima 19 (20 de maná − 1)', t => {
	eq(t.Engine.DEFAULT_RULES.START_AUCTION, true); eq(t.Engine.createGame({rules: Object.assign({}, t.Engine.DEFAULT_RULES), seed: 3, decks: t.decks}).phase, 'auction', 'la partida empieza por la subasta'); eq(t.Engine.DEFAULT_RULES.AUCTION_MAX_BID, null);
	eq(t.Engine.auctionMaxBid(t.Engine.DEFAULT_RULES), 19); eq(t.Engine.auctionMaxBid(Object.assign({}, t.Engine.DEFAULT_RULES, {START_MANA: 30})), 29);
	eq(t.Engine.auctionMaxBid(Object.assign({}, t.Engine.DEFAULT_RULES, {AUCTION_MAX_BID: 5})), 5);
});
pruebaSubasta('SUBASTA: la partida empieza en la fase "auction" (20 de maná cada uno, sin jugadas ni acciones de maná hasta pujar)', t => {
	const E = t.Engine, s = E.createGame({rules: t.Game, seed: 3, decks: t.decks});
	eq(s.phase, 'auction'); eq([s.player.mana, s.opponent.mana].join(), '20,20'); eq(E.isOver(s), false);
	for (const a of [{type: 'play', index: 0, position: 5}, {type: 'sacrifice', index: 0}, {type: 'offering'}, {type: 'endTurn'}])
		eq(ultimo(E.apply(s, a).events).type, 'invalid', a.type);
	eq(s.history.length, 0);
});
for (const [p, o, gana] of [[5, 2, P], [1, 7, O], [19, 0, P], [0, 19, O]]) {
	pruebaSubasta('SUBASTA: ofertas ' + p + ' / ' + o + ': empieza quien ofrece más y solo él paga su oferta', t => {
		const {s, r} = subasta(t, 11, p, o), ev = r.events.find(e => e.type === 'auction');
		eq(s.phase, 'turn'); eq(s.first, gana); eq(s.turn, gana); eq(ev.winner, gana); eq(ev.tie, false); eq(ev.cost, gana === P ? p : o);
		eq(JSON.stringify(ev.bids), JSON.stringify({player: p, opponent: o}));
		eq(t.Engine.side(s, gana).mana, 20 - (gana === P ? p : o)); eq(t.Engine.side(s, !gana).mana, 20);
		eq(JSON.stringify(s.auction), JSON.stringify({player: p, opponent: o, winner: gana, tie: false, cost: gana === P ? p : o}));
	});
}
pruebaSubasta('SUBASTA: empate = el sorteo de siempre (el mismo que sin subasta) y el ganador paga su oferta; 0/0 deja la partida igual que sin subasta', t => {
	const E = t.Engine;
	for (let seed = 1; seed <= 12; seed++) {
		t.Game.START_AUCTION = false; const sin = E.createGame({rules: t.Game, seed, decks: t.decks}); t.Game.START_AUCTION = true;
		const a = subasta(t, seed, 0, 0).s, b = subasta(t, seed, 4, 4);
		eq(a.first, sin.first, 'semilla ' + seed); eq([a.player.mana, a.opponent.mana].join(), [sin.player.mana, sin.opponent.mana].join());
		eq(a.player.hand.map(c => c.uid).join(), sin.player.hand.map(c => c.uid).join(), 'mismas manos'); eq(JSON.stringify(a.elements), JSON.stringify(sin.elements));
		const ev = b.r.events.find(e => e.type === 'auction'); eq(ev.tie, true); eq(b.s.first, sin.first); eq(E.side(b.s, b.s.first).mana, 16); eq(E.side(b.s, !b.s.first).mana, 20);
	}
});
pruebaSubasta('SUBASTA: ofertas no válidas (20, negativa, decimal, texto, falta) se rechazan con "bid"; no se puede pujar dos veces', t => {
	const E = t.Engine;
	for (const [p, o] of [[20, 0], [0, 25], [-1, 0], [2.5, 1], ['3', 1], [undefined, 2]]) {
		const s = E.createGame({rules: t.Game, seed: 2, decks: t.decks}), ev = ultimo(E.apply(s, {type: 'auction', player: p, opponent: o}).events);
		eq(ev.reason, 'bid', JSON.stringify([p, o])); eq(/19/.test(ev.message), true); eq(s.phase, 'auction');
	}
	const {s} = subasta(t, 2, 3, 1); eq(ultimo(E.apply(s, {type: 'auction', player: 1, opponent: 2}).events).reason, 'phase');
});
pruebaSubasta('SUBASTA: la repetición por semilla reproduce la subasta; la regla de colocación D usa a quien ganó la subasta', t => {
	const E = t.Engine; t.Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; t.Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = 'manhattan';
	const {s} = subasta(t, 7, 0, 6); eq(s.first, O);
	t.Engine.playTurn(s, 0, 0); eq(lista(E.firstCardRestriction(s).forbidden), '1,4', 'el rojo empezó: el azul no puede ir a su lado');
	const rep = E.replay({rules: t.Game, seed: 7, decks: t.decks}, s.history).state;
	eq(rep.first, O); eq(rep.opponent.mana, s.opponent.mana); eq(JSON.stringify(rep.auction), JSON.stringify(s.auction));
});
pruebaSubasta('SUBASTA: la IA puja dentro de su rango (0-19) y las partidas completas IA contra IA empiezan por la subasta y terminan', t => {
	const E = t.Engine, {jugarPartida} = require('./partida_ia.js'); t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	for (const IA of [t.BalancedAI, t.OffensiveAI, t.DefensiveAI, t.RandomAI]) {
		const ia = new IA([], [], []); let k = 0; ia.random = () => (k++ % 10) / 10;
		for (let i = 0; i < 30; i++) { const b = ia.auctionBid(19); eq(Number.isInteger(b) && b >= ia.AUCTION_RANGE[0] && b <= ia.AUCTION_RANGE[1], true, IA.name + ' ' + b); }
		eq(ia.auctionBid(0), 0, 'máximo 0');
	}
	let gananSubasta = 0;
	for (let seed = 1; seed <= 6; seed++) {
		const s = E.createGame({rules: t.Game, seed: 500 + seed, catalog: t.Game.CARTAS}); jugarPartida(t, s, 'OFFENSIVE', 'DEFENSIVE', {registro: true});
		eq(E.isOver(s), true); eq(s.history[0].type, 'auction'); eq(s.first, s.auction.winner);
		if (!s.auction.tie) gananSubasta += (s.auction.winner === (s.auction.player > s.auction.opponent ? P : O)) ? 1 : 0; else gananSubasta++;
	}
	eq(gananSubasta, 6);
});

// ---------- SUBASTA DE CARTAS (27-nov-2026; AUCTION_MODE "cartas", por defecto): 0-3 cartas de la mano en secreto; el ganador las destierra ----------
function pruebaSubastaCartas(nombre, fn) { correr(nombre, t => { t.Game.START_AUCTION = true; t.Game.AUCTION_MODE = 'cartas'; t.Game.AUCTION_MAX_CARDS = 3; fn(t); }, todoApagado); }
const subastaCartas = (t, seed, p, o) => { const s = t.Engine.createGame({rules: t.Game, seed, decks: t.decks}); return {s, r: t.Engine.apply(s, {type: 'auction', player: p, opponent: o})}; };
const uids = cs => cs.map(c => c.uid).join();
pruebaDefecto('SUBASTA DE CARTAS: es la subasta por defecto (AUCTION_MODE "cartas", AUCTION_MAX_CARDS 6); la de maná queda como opción', t => {
	const E = t.Engine, D = E.DEFAULT_RULES;
	eq(D.AUCTION_MODE, 'cartas'); eq(D.AUCTION_MAX_CARDS, 6); eq(E.auctionMode(D), 'cartas'); eq(E.auctionMode(Object.assign({}, D, {AUCTION_MODE: 'mana'})), 'mana');
	eq(E.auctionMaxCards(D), 6); eq(E.auctionMaxCards(D, 7), 6); eq(E.auctionMaxCards(D, 2), 1, 'siempre queda al menos 1 carta en la mano'); eq(E.auctionMaxCards(D, 0), 0);
});
pruebaDefecto('SUBASTA DE CARTAS: con el máximo por defecto se pueden ofrecer 6 de las 7 cartas (no las 7); el ganador juega su primer turno con 1 carta', t => {
	const E = t.Engine, reglas = Object.assign({}, E.DEFAULT_RULES);
	let s = E.createGame({rules: reglas, seed: 9, decks: t.decks});
	eq(ultimo(E.apply(s, {type: 'auction', player: [0, 1, 2, 3, 4, 5, 6], opponent: []}).events).reason, 'offer', 'las 7: no');
	s = E.createGame({rules: reglas, seed: 9, decks: t.decks}); E.apply(s, {type: 'auction', player: [0, 1, 2, 3, 4, 5], opponent: [0, 1, 2, 3, 4]});
	eq(s.first, P); eq(s.player.hand.length, 1); eq(s.player.exile.length, 6); eq(s.opponent.hand.length, 7);
	E.playTurn(s, 0, 0); eq(s.loser, undefined); eq(s.turn, O);
});
for (const [p, o, gana] of [[[0, 1], [3], P], [[], [2, 4, 6], O], [[6, 0, 3], [1, 2], P], [[5], [], P]]) {
	pruebaSubastaCartas('SUBASTA DE CARTAS: ' + p.length + ' / ' + o.length + ' cartas: inicia quien ofrece más; sus cartas al Destierro sin maná ni habilidades; el otro recupera su mano', t => {
		const E = t.Engine, s0 = E.createGame({rules: t.Game, seed: 21, decks: t.decks});
		for (const c of s0.player.hand.concat(s0.opponent.hand)) { c.activa = 2; c.turnos = 0; }   // «al sacrificar»: no debe activarse
		const antes = {[P]: s0.player.hand.slice(), [O]: s0.opponent.hand.slice()};
		const r = E.apply(s0, {type: 'auction', player: p, opponent: o}), s = s0, ev = r.events.find(e => e.type === 'auction');
		const oferta = gana === P ? p : o, gs = E.side(s, gana), ps = E.side(s, !gana);
		eq(s.phase, 'turn'); eq(s.first, gana); eq(s.turn, gana); eq(ev.mode, 'cartas'); eq(ev.winner, gana); eq(ev.tie, false); eq(ev.cost, oferta.length);
		eq(JSON.stringify(ev.bids), JSON.stringify({player: p.length, opponent: o.length}), 'solo se revelan las cantidades');
		eq(uids(gs.exile), uids(oferta.slice().sort((a, b) => a - b).map(i => antes[gana][i])), 'al Destierro, boca arriba');
		eq(gs.exile.every(c => c.exileReason === 'subasta'), true);
		eq(uids(gs.hand), uids(antes[gana].filter((c, i) => oferta.indexOf(i) < 0)), 'el resto de su mano, en orden');
		eq(uids(ps.hand), uids(antes[!gana]), 'quien pierde recupera su mano completa'); eq(ps.exile.length, 0);
		eq(gs.mana, 20 + t.Game.MANA_PER_TURN, 'sin maná por las cartas'); eq(ps.mana, 20);
		eq(r.events.some(e => e.type === 'ability' || e.type === 'sacrifice' || e.type === 'bonus'), false, 'ni habilidades ni sacrificio');
		eq(r.events.filter(e => e.type === 'exile').every(e => e.owner === gana && e.reason === 'subasta'), true, 'ningún evento de las cartas del perdedor');
		eq(gs.graveyard.length + ps.graveyard.length, 0);
		eq(JSON.stringify(s.auction), JSON.stringify({mode: 'cartas', player: p.length, opponent: o.length, winner: gana, tie: false, cost: oferta.length}));
	});
}
// ---------- ¡RETORNO! y ¡VENTAJA! (17-dic-2026) ----------
/** Partida con subasta ya resuelta y `quien` a punto de cerrar una línea horizontal de `n` cartas en la fila 1; devuelve {s, r, antes}. */
function retornoLinea(t, oferta, quien, n, antesDe) {
	t.Game.BONUS_RETORNO = true;
	const E = t.Engine, s0 = E.createGame({rules: t.Game, seed: 21, decks: t.decks}), mano = s0.player.hand.slice();
	E.apply(s0, {type: 'auction', player: oferta, opponent: []});
	const s = s0; if (antesDe) antesDe(s);
	return {s, mano, r: cerrarLinea(t, s, quien, n)};
}
function cerrarLinea(t, s, quien, n) {
	const E = t.Engine; s.turn = quien; s.phase = 'turn'; s.elements = new Array(16).fill(0);
	for (let i = 0; i < 16; i++) s.board[i] = undefined;
	for (let i = 0; i < n - 1; i++) t.poner(s, i, quien);
	t.mano(s, quien, [5, 5, 5, 5]); const side = E.side(s, quien); side.mana = 20;
	const ev = E.apply(s, {type: 'play', index: side.hand.length - 1, position: n - 1}).events.concat(E.apply(s, {type: 'resolve'}).events);
	eq(ev.some(e => e.type === 'lines'), true, 'forma la línea'); return ev.find(e => e.type === 'retorno');
}
for (const [oferta, n, vuelven] of [[[4, 0, 2], 3, [4]], [[4, 0, 2], 4, [4, 0]], [[3], 4, [3]], [[1], 3, [1]]])
	pruebaSubastaCartas('RETORNO: línea de ' + n + ' habiendo perdido ' + oferta.length + ': vuelven ' + vuelven.length + ', en el orden en que se ofrecieron', t => {
		const {s, mano, r} = retornoLinea(t, oferta, P, n);
		eq(r.jugador, P); eq(uids(r.cartas), uids(vuelven.map(i => mano[i])));
		eq(s.player.exile.length, oferta.length - vuelven.length); eq(uids(s.player.hand.slice(-vuelven.length)), uids(r.cartas)); eq(r.cartas.every(c => c.exileReason === undefined), true);
		eq(cerrarLinea(t, s, P, 4), undefined, 'solo con la primera línea');
	});
pruebaSubastaCartas('RETORNO: no hay si el rival forma antes la primera línea, si no se perdieron cartas, con la regla apagada ni con la mano llena', t => {
	const a = retornoLinea(t, [0, 1], O, 3); eq(a.r, undefined, 'línea del rival'); eq(cerrarLinea(t, a.s, P, 3), undefined, 'ocasión perdida'); eq(a.s.player.exile.length, 2);
	eq(retornoLinea(t, [], P, 4).r, undefined, 'subasta 0/0');
	eq(retornoLinea(t, [0], P, 3, s => { t.Game.MAX_HAND = 14; while (s.player.hand.length < 14) t.mano(s, P, [1, 1, 1, 1]); }).r, undefined, 'mano llena (MAX_HAND 14)');   // 14 + la que coloca
	t.Game.MAX_HAND = 0; eq(retornoLinea(t, [0], P, 3, s => { while (s.player.hand.length < 30) t.mano(s, P, [1, 1, 1, 1]); }).r.cartas.length, 1, 'sin límite de mano: vuelve aunque tenga 30');
	const c = retornoLinea(t, [0], P, 3, s => { t.Game.BONUS_RETORNO = false; s.rules.BONUS_RETORNO = false; }); eq(c.r, undefined, 'apagada'); eq(c.s.player.exile.length, 1);
});
pruebaSubastaCartas('RETORNO: la repetición de la partida da el mismo estado (la oferta guarda su orden)', t => {
	t.Game.BONUS_RETORNO = true; const E = t.Engine, {s} = subastaCartas(t, 33, [5, 1], [0]);   // replay da {state, events}
	eq(JSON.stringify(s.history[0].player), '[5,1]'); eq(JSON.stringify(s.retorno.uids), JSON.stringify(E.replay({rules: t.Game, seed: 33, decks: t.decks}, s.history).state.retorno.uids));
});
pruebaBonos('VENTAJA: ×2 a los bonos de la primera línea de quien inicia; ni en la segunda, ni el rival, ni una línea de 3 sin bonos', t => {
	const linea = (quien, n, previas) => { solo(t, 'PLUS', 'VENTAJA'); const s = t.nuevo(); s.first = P; s.firstLines = previas; for (let i = 0; i < n - 1; i++) t.poner(s, i, quien); t.mano(s, quien, [5, 5, 5, 5]); const m = t.jugar(s, quien, n - 1, 10).events.find(e => e.type === 'multiplicador'); return m ? m.tipos.join() + m.base + '>' + m.total : 'nada'; };
	eq(linea(P, 4, 0), 'VENTAJA1>2'); eq(linea(P, 3, 0), 'nada'); eq(linea(P, 4, 1), 'nada', 'segunda línea'); eq(linea(O, 4, 0), 'nada', 'el rival');
});
pruebaSubastaCartas('SUBASTA DE CARTAS: empate (también 0/0) = el sorteo de siempre; solo el ganador del sorteo destierra su oferta', t => {
	const E = t.Engine;
	for (let seed = 1; seed <= 12; seed++) {
		t.Game.START_AUCTION = false; const sin = E.createGame({rules: t.Game, seed, decks: t.decks}); t.Game.START_AUCTION = true;
		const a = subastaCartas(t, seed, [], []).s;
		eq(a.first, sin.first, 'semilla ' + seed); eq([a.player.mana, a.opponent.mana].join(), [sin.player.mana, sin.opponent.mana].join());
		eq(uids(a.player.hand), uids(sin.player.hand), '0/0: mismas manos'); eq(a.player.exile.length + a.opponent.exile.length, 0);
		const b = subastaCartas(t, seed, [0, 1], [2, 3]), ev = b.r.events.find(e => e.type === 'auction');
		eq(ev.tie, true); eq(b.s.first, sin.first); eq(E.side(b.s, b.s.first).hand.length, 5); eq(E.side(b.s, !b.s.first).hand.length, 7);
		eq(E.side(b.s, b.s.first).exile.length, 2); eq(E.side(b.s, !b.s.first).exile.length, 0);
	}
});
pruebaSubastaCartas('SUBASTA DE CARTAS: ofertas no válidas (repetida, fuera de la mano, más del máximo, carta ajena, número, texto, falta) se rechazan con "offer"', t => {
	const E = t.Engine;
	const ajena = s => [s.opponent.hand[0]];
	for (const [p, o] of [[[0, 0], []], [[7], []], [[-1], []], [[1.5], []], [[0, 1, 2, 3], []], [[], ['0']], [3, []], [undefined, []], [[], [0, 1, 2, 3, 4]], ['ajena', []]]) {
		const s = E.createGame({rules: t.Game, seed: 2, decks: t.decks}), h = uids(s.player.hand) + '|' + uids(s.opponent.hand);
		const ev = ultimo(E.apply(s, {type: 'auction', player: p === 'ajena' ? ajena(s) : p, opponent: o}).events);
		eq(ev.reason, 'offer', JSON.stringify([p, o])); eq(s.phase, 'auction'); eq(uids(s.player.hand) + '|' + uids(s.opponent.hand), h, 'las manos no cambian');
	}
	t.Game.AUCTION_MAX_CARDS = 1; const s = E.createGame({rules: t.Game, seed: 2, decks: t.decks});
	eq(ultimo(E.apply(s, {type: 'auction', player: [0, 1], opponent: []}).events).reason, 'offer', 'AUCTION_MAX_CARDS 1');
	const {s: s2} = subastaCartas(t, 2, [0], []); eq(ultimo(E.apply(s2, {type: 'auction', player: [], opponent: []}).events).reason, 'phase');
});
pruebaSubastaCartas('SUBASTA DE CARTAS: el ganador puede quedarse con 4 cartas y jugar su primer turno sin perder; la repetición reproduce la subasta', t => {
	const E = t.Engine;
	for (const [p, o, gana] of [[[0, 1, 2], [], P], [[], [4, 5, 6], O]]) {
		const {s} = subastaCartas(t, 9, p, o), gs = E.side(s, gana);
		eq(gs.hand.length, 4); E.playTurn(s, 0, 5); eq(s.loser, undefined); eq(E.isOver(s), false); eq(s.turn, !gana); eq(gs.hand.length, 3);
		const rep = E.replay({rules: t.Game, seed: 9, decks: t.decks}, s.history).state;
		eq(rep.first, gana); eq(uids(E.side(rep, gana).exile), uids(gs.exile)); eq(JSON.stringify(rep.auction), JSON.stringify(s.auction));
	}
});
// ---------- SIN JUGADAS (27-nov-2026): la mano vacía no es derrota por sí misma; pierde quien no tiene ninguna colocación legal ----------
function pruebaSinJugadas(nombre, fn) {
	correr(nombre, t => { t.Game.NO_MOVES_LOSS = true; t.Game.BONUS_EXHUMAR = true; t.Game.EXHUMAR_VALUE = null; t.Game.EXHUMAR_MULTIPLIER = 1; t.Game.EXHUMAR_LIFE_COST = 1; t.Game.EXHUMAR_PER_TURN = null;
		t.Game.SACRIFICE_MANA_MULTIPLIER = 1; fn(t); }, todoApagado);
}
const vacio = (t, s, quien) => { const x = t.Engine.side(s, quien); x.hand.length = 0; x.graveyard.length = 0; };
pruebaDefecto('SIN JUGADAS: activa por defecto (NO_MOVES_LOSS); la derrota por mano vacía ("hand") ya no existe', t => {
	eq(t.Engine.DEFAULT_RULES.NO_MOVES_LOSS, true);
	eq(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/motor/engine.js'), 'utf8').includes('state.loseReason = "moves"'), true);
});
pruebaSinJugadas('SIN JUGADAS: hay jugada si una carta deja el maná por encima de 0 contando sacrificios de la mano y Exhumar', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; vacio(t, s, P);
	t.mano(s, P, [5, 5, 5, 5]); s.player.mana = 3; eq(E.hasLegalPlay(s), false, '3 de maná, una carta de 5');
	s.player.mana = 5; eq(E.hasLegalPlay(s), false, 'pagar 5 con 5 deja 0: perdería');
	s.player.mana = 6; eq(E.hasLegalPlay(s), true);
	s.player.mana = 3; t.mano(s, P, [1, 1, 1, 1]); eq(E.hasLegalPlay(s), true, 'la carta de 1 se puede pagar');
	s.player.hand.length = 0; t.mano(s, P, [5, 5, 5, 5]); s.player.graveyard.push(t.carta([8, 8, 8, 8]));
	eq(E.hasLegalPlay(s), true, 'exhumando la de 8: 3 + 8 − 5 > 0');
	s.player.damage = 0; s.player.lifeLost = E.life(s, P) - 1; eq(E.life(s, P), 1); eq(E.hasLegalPlay(s), false, 'con 1 de vida no puede exhumar (quedaría en 0)');
	t.Game.BONUS_EXHUMAR = false; s.player.lifeLost = 0; eq(E.hasLegalPlay(s), false, 'sin Exhumar no cuenta el cementerio');
	s.player.hand.length = 0; s.player.mana = 20; eq(E.hasLegalPlay(s), false, 'sin cartas en la mano no hay colocación');
});
pruebaSinJugadas('SIN JUGADAS: al empezar su turno sin ninguna colocación legal pierde ("moves"), aunque tenga cartas en la mano', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; vacio(t, s, O);
	s.opponent.deck.length = 0; for (let i = 0; i < 3; i++) s.opponent.deck.push(t.carta([9, 9, 9, 9]));
	s.opponent.mana = 2 - t.Game.MANA_PER_TURN; s.opponent.turns = 1;
	const ev = pasar(t, s).events;
	eq(s.opponent.hand.length, 1, 'robó su carta'); eq(s.loser, O); eq(s.loseReason, 'moves'); eq(ultimo(ev).type, 'gameOver'); eq(ultimo(ev).reason, 'moves');
});
pruebaSinJugadas('SIN JUGADAS: con jugada posible no pierde; sacrificar la última carta deja sin jugadas y pierde; legalPlayAfter lo anticipa', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P; vacio(t, s, P); s.player.mana = 10;
	t.mano(s, P, [2, 2, 2, 2]); t.mano(s, P, [3, 3, 3, 3]);
	eq(E.legalPlayAfter(s, {type: 'sacrifice', index: 0}), true, 'le queda otra carta');
	E.apply(s, {type: 'sacrifice', index: 0}); eq(s.loser, undefined, 'una carta en la mano: sigue jugando');
	eq(E.legalPlayAfter(s, {type: 'sacrifice', index: 0}), false, 'aviso: te quedarías sin jugadas');
	eq(E.legalPlayAfter(s, {type: 'banish', index: 0}), false);
	E.apply(s, {type: 'sacrifice', index: 0}); eq(s.loser, P); eq(s.loseReason, 'moves'); eq(s.turn, P, 'no pasa al rival');
	const s2 = t.nuevo(); s2.turn = P; vacio(t, s2, P); s2.player.mana = 3; t.mano(s2, P, [6, 6, 6, 6]); s2.player.graveyard.push(t.carta([4, 4, 4, 4]));
	eq(E.hasLegalPlay(s2), true, '3 + 4 − 6 > 0'); s2.player.lifeLost = E.life(s2, P) - 1;
	eq(E.legalPlayAfter(s2, {type: 'exhume', index: 0}), false, 'exhumar con 1 de vida le haría perder');
});
pruebaSinJugadas('SIN JUGADAS: con NO_MOVES_LOSS false vuelve la regla anterior (mano vacía = "hand")', t => {
	t.Game.NO_MOVES_LOSS = false; const E = t.Engine, s = t.nuevo(); s.turn = P; vacio(t, s, P); s.player.mana = 10; t.mano(s, P, [2, 2, 2, 2]);
	E.apply(s, {type: 'sacrifice', index: 0}); eq(s.loseReason, 'hand');
});
pruebaSinJugadas('SIN JUGADAS: partidas IA contra IA (reglas por defecto) nunca acaban por "hand" ni con alguien atascado', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	for (const k of Object.keys(E.DEFAULT_RULES)) t.Game[k] = JSON.parse(JSON.stringify(E.DEFAULT_RULES[k]));
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	for (let semilla = 1; semilla <= 6; semilla++) {
		const s = crearPartida(t, 300 + semilla); jugarPartida(t, s, 'BALANCED', 'STRATEGIST');
		eq(E.isOver(s), true, 'semilla ' + semilla); eq(['hand', 'cards'].includes(s.loseReason), false, s.loseReason);
	}
});
pruebaSubastaCartas('SUBASTA DE CARTAS: con START_AUCTION apagada, inicio por sorteo como antes', t => {
	t.Game.START_AUCTION = false; eq(t.Engine.createGame({rules: t.Game, seed: 5, decks: t.decks}).phase, 'turn');
});

// ---------- PROTECCIÓN EN SOLITARIO (20-nov-2026): carta colocada sin vecinas en sus 4 lados: no se captura durante el turno siguiente del rival ----------
function pruebaSolitario(nombre, fn) { correr(nombre, t => { t.Game.SOLO_PROTECTION = true; t.Game.SOLO_PROTECTION_FIRST_ONLY = false; fn(t); }, todoApagado); }
pruebaDefecto('PROTECCIÓN EN SOLITARIO: activa por defecto solo para la primera carta (24-nov-2026); isAlone mira solo los 4 lados', t => {
	const E = t.Engine; eq(E.DEFAULT_RULES.SOLO_PROTECTION, true); eq(E.DEFAULT_RULES.SOLO_PROTECTION_FIRST_ONLY, true);
	let s = E.createGame({rules: t.Game, seed: 9, decks: t.decks}); E.playTurn(s, 0, 5);
	eq(s.board[5].soloProtected, true, 'la primera carta: escudo'); eq(lista(E.placementRestriction(s).forbidden), '1,4,6,9', 'bloquea sus lados al rival');
	eq(E.turnModifiers(s, s.turn).soloProtection, false, 'la primera del 2.º jugador no la recibe');
	E.playTurn(s, 0, 15); eq(!!s.board[15].soloProtected, false, 'la 2.ª carta (sola) no'); eq(s.board[5].soloProtected, false, 'la de la 1.ª ya se quitó');
	eq(E.placementRestriction(s), null, 'nada bloqueado'); E.playTurn(s, 0, 0); eq(!!s.board[0].soloProtected, false, 'después tampoco');
	const b = new Array(16).fill(undefined); eq(E.isAlone(b, 5, t.Game), true, 'tablero vacío');
	b[0] = {owner: P}; eq(E.isAlone(b, 5, t.Game), true, 'diagonal no cuenta'); eq(E.isAlone(b, 1, t.Game), false); eq(E.isAlone(b, 4, t.Game), false);
	b[3] = {owner: O}; eq(E.isAlone(b, 4, t.Game), false, 'la casilla 3 no es vecina de la 4 (otra fila), pero la 0 sí');
	const c = new Array(16).fill(undefined); c[3] = {owner: O}; eq(E.isAlone(c, 4, t.Game), true, 'borde: 3 y 4 no son vecinas'); eq(E.isAlone(c, 7, t.Game), false);
});
for (const quien of [P, O]) {
	const rival = !quien, nom = quien === P ? 'azul' : 'rojo';
	pruebaSolitario('PROTECCIÓN EN SOLITARIO (' + nom + '): la carta aislada bloquea sus 4 lados al rival en su turno (no puede colocar ni voltearla) y después sí', t => {
		const E = t.Engine, s = t.nuevo(); s.turn = quien; t.poner(s, 15, rival, [5, 5, 5, 5]);
		t.mano(s, quien, [1, 1, 1, 1]); t.jugar(s, quien, 5, 20); const carta = s.board[5];
		eq(carta.soloProtected, true, 'aislada: escudo'); pasar(t, s); eq(s.turn, rival); eq(carta.soloProtected, true, 'sigue en el turno del rival');
		eq(lista(E.placementRestriction(s).locked), '1,4,6,9', 'sus 4 lados bloqueados');
		t.mano(s, rival, [10, 10, 10, 10]); E.side(s, rival).mana = 20;
		for (const p of [1, 4, 6, 9]) eq(E.preview(s, 0, p).reason, 'locked', 'lado ' + p);
		t.jugar(s, rival, 14, 20); eq(s.board[14].owner, rival, 'lejos de sus lados sí');
		pasar(t, s); eq(carta.soloProtected, false, 'al terminar el turno del rival se quita');
		t.mano(s, quien, [1, 1, 1, 1]); t.jugar(s, quien, 0, 20); pasar(t, s);   // la carta de 0 queda sola: bloquea 1 y 4
		t.mano(s, rival, [10, 10, 10, 10]); E.side(s, rival).mana = 20; eq(E.preview(s, 0, 9).captures.includes(5), true, 'ya capturable'); t.jugar(s, rival, 9, 20); eq(s.board[5].owner, rival);
	});
}
pruebaSolitario('PROTECCIÓN EN SOLITARIO: con una carta en cualquier lado (propia o rival) no hay protección; apagada no protege', t => {
	const E = t.Engine; let s = t.nuevo(); s.turn = P; t.poner(s, 4, P, [10, 10, 10, 10]);
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); eq(s.board[5].soloProtected, false, 'vecina propia'); pasar(t, s);
	t.mano(s, O, [10, 10, 10, 10]); t.jugar(s, O, 6, 20); eq(s.board[5].owner, O, 'capturada');
	t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; s = t.nuevo(); s.turn = P; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20);
	eq(s.board[5].soloProtected, false, 'regla apagada'); pasar(t, s); t.mano(s, O, [10, 10, 10, 10]); t.jugar(s, O, 6, 20); eq(s.board[5].owner, O);
	t.Game.SOLO_PROTECTION = true; s = t.nuevo(); s.turn = P; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); pasar(t, s);
	t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; eq(E.preview(s, 0, 6).valid !== undefined, true); t.mano(s, O, [10, 10, 10, 10]);
	eq(E.captureDetails(s.board, s.elements, E.turnHand(s)[0], 6, t.Game).length, 1, 'la regla se lee en vivo');
});
pruebaSolitario('PROTECCIÓN EN SOLITARIO: la IA no cuenta la captura de una carta protegida y ve como segura una casilla aislada', t => {
	const E = t.Engine;
	for (const IA of [t.BalancedAI, t.OffensiveAI, t.DefensiveAI]) {
		const s = t.nuevo(); s.turn = P; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); pasar(t, s);
		t.mano(s, O, [10, 10, 10, 10]); const h = E.side(s, O).hand;
		const ia = new IA(h, s.board, s.elements); ia.update(0, 0, 20, 20, 50, {mods: E.turnModifiers(s, O)});
		eq(ia.features(h[0], 6).captured, 0, IA.name + ': no cuenta la captura');
		eq(ia.getRankDiff(h[0], 15), 0, IA.name + ': casilla aislada = no expuesta'); eq(ia.getRankDiff({ranks: [1, 1, 1, 1]}, 6) > 0, true, 'con vecina sí expuesta');
	}
});
// ---------- BLOQUEO EN SOLITARIO (experimento del 20-nov-2026): los 4 lados de una carta colocada en solitario quedan bloqueados para el rival un turno ----------
function pruebaBloqueo(nombre, fn) { correr(nombre, t => { t.Game.SOLO_PROTECTION = true; t.Game.SOLO_PROTECTION_FIRST_ONLY = false; t.Game.SOLO_LOCK = true; fn(t); }, todoApagado); }
pruebaDefecto('PROTECCIÓN EN SOLITARIO = una sola mecánica (23-nov-2026): en toda la partida bloquea los lados de toda carta sola, también la primera; apagada, de ninguna', t => {
	const E = t.Engine; t.Game.SOLO_PROTECTION = true; t.Game.SOLO_PROTECTION_FIRST_ONLY = false; eq(E.DEFAULT_RULES.SOLO_LOCK, undefined, 'ya no hay opción aparte');
	let s = t.nuevo(); s.turn = P; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); pasar(t, s);
	eq(lista(E.placementRestriction(s).forbidden), '1,4,6,9');
	s = E.createGame({rules: t.Game, seed: 9, decks: t.decks}); E.playTurn(s, 0, 5); eq(s.board[5].soloProtected, true, 'encendida: la primera carta también'); eq(lista(E.placementRestriction(s).forbidden), '1,4,6,9');
	t.Game.SOLO_PROTECTION = false; s = E.createGame({rules: t.Game, seed: 9, decks: t.decks}); E.playTurn(s, 0, 5);
	eq(!!s.board[5].soloProtected, false, 'apagada: la primera carta tampoco (23-nov-2026)'); eq(E.placementRestriction(s), null, 'ni casillas bloqueadas');
	E.playTurn(s, 0, 15); E.playTurn(s, 0, 0); eq(!!s.board[0].soloProtected, false, 'apagada: las demás cartas solas no'); eq(E.placementRestriction(s), null);
});
pruebaBloqueo('BLOQUEO EN SOLITARIO: el rival no puede colocar en los 4 lados (play, preview, turnModifiers), sí en la diagonal; dura un turno', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P;
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); pasar(t, s);
	const r = E.placementRestriction(s); eq(lista(r.locked), '1,4,6,9'); eq(r.lifted, false); eq(lista(E.turnModifiers(s, O).forbidden), '1,4,6,9');
	t.mano(s, O, [10, 10, 10, 10]); E.side(s, O).mana = 20;
	for (const pos of [1, 4, 6, 9]) { eq(E.preview(s, 0, pos).reason, 'locked', 'preview ' + pos); const ev = ultimo(E.apply(s, {type: 'play', index: 0, position: pos}).events); eq(ev.reason, 'locked'); }
	eq(E.preview(s, 0, 10).valid, true, 'diagonal'); t.jugar(s, O, 10, 20); eq(s.board[10].soloProtected, true, 'la del rival también va sola');
	pasar(t, s); eq(lista(E.placementRestriction(s).locked), '6,9,11,14', 'ahora el bloqueado es el azul, por la carta del rojo');
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 0, 20); pasar(t, s);
	const r2 = E.placementRestriction(s); eq(r2.locked.includes(6), false, 'el bloqueo de la casilla 5 ya se fue'); eq(lista(r2.locked), '1,4', 'solo los lados de la nueva carta sola (esquina 0)');
});
pruebaBloqueo('BLOQUEO EN SOLITARIO: si dejaría al rival sin casillas, se levanta ese turno (la carta sigue sin poder capturarse)', t => {
	const E = t.Engine, s = t.nuevo(); s.turn = P;
	const duenos = {0: O, 2: P, 3: P, 7: O, 8: O, 10: P, 11: P, 12: O, 13: P, 14: O, 15: O};   // ninguna línea de 3 (tampoco diagonal) antes ni después
	for (const i in duenos) t.poner(s, +i, duenos[i], [5, 5, 5, 5]);
	t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); eq(s.board[5].soloProtected, true); pasar(t, s);
	const r = E.placementRestriction(s); eq(r.lifted, true); eq(r.forbidden.length, 0); eq(lista(r.allowed), '1,4,6,9');
	t.mano(s, O, [1, 1, 1, 10]); E.side(s, O).mana = 20; eq(E.preview(s, 0, 6).valid, true);   // A solo hacia la izquierda (la carta sola)
	t.jugar(s, O, 6, 20); eq(s.board[6].owner, O, 'pudo colocar'); eq(s.board[5].owner, P, 'la carta sola no se captura');
});
pruebaBloqueo('PROTECCIÓN EN SOLITARIO apagada: ni bloqueo ni escudo', t => {
	t.Game.SOLO_PROTECTION = false; t.Game.SOLO_LOCK = false; const E = t.Engine, s = t.nuevo(); s.turn = P; t.mano(s, P, [1, 1, 1, 1]); t.jugar(s, P, 5, 20); pasar(t, s);
	eq(E.placementRestriction(s), null); eq(s.board[5].soloProtected, false);
});
pruebaDefecto('PROTECCIÓN EN SOLITARIO: partidas completas IA vs IA (con la opción encendida) terminan, preview == motor y una carta protegida nunca cambia de dueño', t => {
	t.Game.SOLO_PROTECTION = true; t.Game.SOLO_PROTECTION_FIRST_ONLY = false; const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE; let protegidas = 0;
	for (let semilla = 1; semilla <= 10; semilla++) {
		const s = crearPartida(t, 1300 + semilla); jugarPartida(t, s, 'BALANCED', 'BALANCED'); eq(E.isOver(s), true, 'semilla ' + semilla + ': la partida termina');
		const q = E.createGame({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS});
		for (const h of s.history) {
			if (h.type === 'play') {
				const pv = E.preview(q, h.index, h.position);
				const prot = q.board.filter(c => c && c.soloProtected).map(c => ({c, o: c.owner})); protegidas += prot.length;
				E.apply(q, h); const r = E.apply(q, {type: 'resolve'});
				for (const p of prot) eq(p.c.owner, p.o, 'semilla ' + semilla + ': la protegida no cambia de dueño');
				const caps = r.events.filter(e => e.type === 'capture').map(e => e.position).sort().join();
				eq(caps, pv.captures.slice().sort().join(), 'semilla ' + semilla + ': preview == motor');
				continue;
			}
			if (h.type !== 'resolve') E.apply(q, h);
		}
		eq(E.winner(q), E.winner(s), 'la repetición coincide');
	}
	eq(protegidas > 0, true, 'hubo cartas protegidas en el tablero');
});
pruebaProtegida('FIRST_CARD_PROTECTED: en partidas completas (IA vs IA) la primera carta nunca cambia de dueño antes de acabar el turno del rival y preview == motor', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	for (let semilla = 1; semilla <= 15; semilla++) {
		const s = crearPartida(t, 900 + semilla); jugarPartida(t, s, 'BALANCED', 'BALANCED');
		const jug = s.history.filter(h => h.type === 'play'); eq(jug.length >= 2, true);
		const rep = E.replay({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS}, s.history); eq(E.winner(rep.state), E.winner(s), 'la repetición coincide');
		// repetición paso a paso: tras la 2.ª jugada la primera carta sigue siendo de quien inició (si no ha salido del tablero)
		const q = E.createGame({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS}); let jugadas = 0, uid = null;
		for (const h of s.history) {
			if (h.type === 'play' && jugadas === 1) { const pv = E.preview(q, h.index, h.position); const antes = q.board.slice(); E.apply(q, h); E.apply(q, {type: 'resolve'}); const primera = antes.find(c => c && c.uid === q.firstCardUid); eq(primera.owner, q.first, 'semilla ' + semilla + ': sigue siendo de quien inició'); eq(pv.captures.indexOf(primera.position), -1, 'preview no la cuenta'); jugadas++; continue; }
			if (h.type === 'play') jugadas++;
			E.apply(q, h);
		}
	}
});

// ---------- REGLAS DE VIDA BAJA / DE REMONTADA (13-nov-2026; desactivadas por defecto) ----------
/** Deja a `owner` con la vida dada (el daño lo ha hecho el rival). */
function conVida(t, s, owner, v) { t.Engine.side(s, !owner).damage = t.Engine.side(s, owner).startLife - v; return s; }
pruebaDefecto('reglas de vida baja: TODAS desactivadas por defecto', t => {
	const R = t.Engine.DEFAULT_RULES;
	for (const k of ['LOW_LIFE_SACRIFICE_LIFE', 'LOW_LIFE_NO_TEMPLANZA_LIFE', 'LOW_LIFE_NO_FURIA_LIFE', 'LOW_LIFE_NO_EXHUME_LIFE', 'FURIA_TRAILING_DAMAGE_PER_MANA', 'LOW_LIFE_LINE_BONUS_LIFE', 'LOW_LIFE_EXHUME_LIFE', 'LEADER_NO_TEMPLANZA_LEAD', 'LEADER_NO_COMBO_LEAD', 'TRAILING_MANA_LEAD']) eq(R[k], 0, k);
	const s = t.nuevo(); conVida(t, s, P, 3); const m = t.Engine.turnModifiers(s, P); eq(m.lineBonus, s.first === P ? 1 : 0, 'solo ¡PRIMER GOLPE!'); eq(m.noCombo, false);
	eq(t.Engine.sacrificeMana(t.carta([4,4,4,4]), t.Game, 3), 4, 'x1 por defecto'); eq(t.Engine.exhumeLimit(t.Game, 3), Infinity, 'exhumar sin límite'); eq(t.Engine.furiaPer(t.Game, 3, 20), 1, 'FURIA 1:1 por defecto');
});
pruebaBonos('LOW_LIFE_SACRIFICE: con vida < N el sacrificio da ×1 (estricto: con vida = N sigue ×2); apagada: siempre ×2', t => {
	const sac = (vida, umbral, mult) => { t.Game.LOW_LIFE_SACRIFICE_LIFE = umbral; if (mult) t.Game.LOW_LIFE_SACRIFICE_MULTIPLIER = mult; const s = t.nuevo(); conVida(t, s, P, vida); t.mano(s, P, [4,4,4,4]); const m0 = s.player.mana; t.Engine.apply(s, {type: 'sacrifice', index: 0}); return s.player.mana - m0; };
	eq(sac(9, 0), 8, 'apagada'); eq(sac(9, 10), 4, 'vida 9 < 10: ×1'); eq(sac(10, 10), 8, 'vida 10 no es < 10'); eq(sac(7, 8), 4, 'umbral 8, vida 7'); eq(sac(8, 8), 8, 'umbral 8, vida 8');
	eq(sac(6, 7, 3), 12, '«último aliento»: ×3 con vida <= 6'); eq(sac(7, 7, 3), 8, 'vida 7: ×2');
	// también cuenta el que juega el rojo (su propia vida), y Engine.sacrificeMana sin vida conocida no cambia
	t.Game.LOW_LIFE_SACRIFICE_LIFE = 10; t.Game.LOW_LIFE_SACRIFICE_MULTIPLIER = 1; const s = t.nuevo(); s.turn = O; conVida(t, s, O, 5); conVida(t, s, P, 20); t.mano(s, O, [4,4,4,4]); const m0 = s.opponent.mana; t.Engine.apply(s, {type: 'sacrifice', index: 0}); eq(s.opponent.mana - m0, 4);
	eq(t.Engine.sacrificeMana(t.carta([4,4,4,4]), t.Game), 8, 'sin vida: el multiplicador normal');
});
pruebaBonos('LOW_LIFE_NO_TEMPLANZA: con vida < N no se recibe TEMPLANZA al empezar el turno', t => {
	solo(t, 'TEMPLANZA');
	const juega = (umbral, vida) => { t.Game.LOW_LIFE_NO_TEMPLANZA_LIFE = umbral; const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5); conVida(t, s, P, vida); return bono(turnoSimple(t, s, 6), 'TEMPLANZA'); };
	eq(juega(0, 9) !== undefined, true, 'apagada: la recibe'); eq(juega(10, 9), undefined, 'vida 9 < 10: no'); eq(juega(10, 10) !== undefined, true, 'vida 10: sí');
});
pruebaBonos('LOW_LIFE_NO_FURIA: si el golpe te deja con vida < N no ganas FURIA (preview coincide)', t => {
	solo(t, 'FURIA');
	const golpe = (umbral, vidaRojo) => { t.Game.LOW_LIFE_NO_FURIA_LIFE = umbral; const s = t.nuevo(); conVida(t, s, O, vidaRojo); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10; const pv = t.Engine.preview(s, 0, 2).furia.rival; t.jugar(s, P, 2, 20); return [s.opponent.mana - 10, pv]; };
	eq(golpe(0, 12).join(), '1,1', 'apagada: rojo 12 - 3 = 9, +1'); eq(golpe(10, 12).join(), '0,0', 'queda con 9 < 10: sin FURIA'); eq(golpe(10, 13).join(), '1,1', 'queda con 10: sí');
});
pruebaBonos('LOW_LIFE_NO_EXHUME: con vida < N no se puede Exhumar (error "life", canExhume false)', t => {
	solo(t, 'EXHUMAR');
	const prueba1 = (umbral, vida) => { t.Game.LOW_LIFE_NO_EXHUME_LIFE = umbral; const s = t.nuevo(); conVida(t, s, P, vida); s.player.graveyard.push(t.carta([2,2,2,2])); return [t.Engine.canExhume(s), invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events), s.player.graveyard.length]; };
	eq(prueba1(0, 5).join(), 'true,,0', 'apagada'); eq(prueba1(10, 9).join(), 'false,life,1', 'vida 9: no, la carta no se mueve'); eq(prueba1(10, 10).join(), 'true,,0', 'vida 10: sí');
});
pruebaBonos('LOW_LIFE_EXHUME: con vida < N se puede Exhumar LOW_LIFE_EXHUME_PER_TURN veces por turno', t => {
	solo(t, 'EXHUMAR');
	const veces = (umbral, vida) => { t.Game.LOW_LIFE_EXHUME_LIFE = umbral; const s = t.nuevo(); conVida(t, s, P, vida); for (let i = 0; i < 4; i++) s.player.graveyard.push(t.carta([2,2,2,2])); let n = 0; while (invalido(t.Engine.apply(s, {type: 'exhume', index: 0}).events) === undefined && n < 5) n++; return n; };
	eq(veces(0, 5), 1, 'apagada: 1'); eq(veces(10, 9), 2, 'vida 9: 2'); eq(veces(10, 10), 1, 'vida 10: 1'); t.Game.LOW_LIFE_EXHUME_PER_TURN = 3; eq(veces(10, 9), 3);
});
pruebaBonos('FURIA_TRAILING: si tras el golpe tienes menos vida que el rival, FURIA da +1 por daño (preview coincide)', t => {
	solo(t, 'FURIA');
	const golpe = (trailing, vidaAzul) => { t.Game.FURIA_TRAILING_DAMAGE_PER_MANA = trailing; const s = t.nuevo(); conVida(t, s, P, vidaAzul); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); s.opponent.mana = 10; const pv = t.Engine.preview(s, 0, 2).furia.rival; t.jugar(s, P, 2, 20); return [s.opponent.mana - 10, pv]; };
	// el rojo recibe 3: queda con 17; el azul tiene `vidaAzul`
	eq(golpe(0, 20).join(), '1,1', 'apagada'); eq(golpe(1, 20).join(), '3,3', 'rojo 17 < azul 20: +3'); eq(golpe(1, 15).join(), '1,1', 'rojo 17 >= azul 15: normal'); eq(golpe(1, 17).join(), '1,1', 'igualdad: normal');
	// quien va ganando no se beneficia ni con tablero lleno
	t.Game.FURIA_TRAILING_DAMAGE_PER_MANA = 1; const s = t.nuevo(); llenar(t, s); s.player.mana = s.opponent.mana = 10; conVida(t, s, P, 20); conVida(t, s, O, 12); resolverCon(t, s, 0);
	eq(s.opponent.mana > 10 && s.player.mana > 10, true);
});
pruebaBonos('LOW_LIFE_LINE_BONUS: con vida < N tus líneas hacen +1 de daño (turnModifiers, preview y motor coinciden)', t => {
	const linea = (umbral, vida) => { t.Game.LOW_LIFE_LINE_BONUS_LIFE = umbral; const s = t.nuevo(); conVida(t, s, P, vida); t.poner(s, 0, P); t.poner(s, 1, P); t.mano(s, P, [1,1,1,1]); const mod = t.Engine.turnModifiers(s, P).lineBonus, pv = t.Engine.preview(s, 0, 2).damage; const d0 = s.player.damage; t.jugar(s, P, 2, 20); return [mod, pv, s.player.damage - d0]; };
	eq(linea(0, 5).join(), '0,3,3', 'apagada'); eq(linea(10, 9).join(), '1,4,4', 'vida 9'); eq(linea(10, 10).join(), '0,3,3', 'vida 10 no'); eq(linea(7, 6).join(), '1,4,4', '«último aliento» vida 6');
	t.Game.LOW_LIFE_LINE_BONUS_DAMAGE = 2; eq(linea(10, 9).join(), '2,5,5'); eq(linea(10, 20).join(), '0,3,3');
	// sin línea no hay daño extra
	t.Game.LOW_LIFE_LINE_BONUS_LIFE = 10; const s = t.nuevo(); conVida(t, s, P, 5); t.mano(s, P, [1,1,1,1]); t.jugar(s, P, 2, 20); eq(s.player.damage, 0);
});
pruebaBonos('LEADER_NO_TEMPLANZA: con >= N de ventaja de vida no se recibe TEMPLANZA', t => {
	solo(t, 'TEMPLANZA');
	const juega = (lead, ventaja) => { t.Game.LEADER_NO_TEMPLANZA_LEAD = lead; const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5); s.player.damage = ventaja; return bono(turnoSimple(t, s, 6), 'TEMPLANZA'); };   // el azul ha dañado `ventaja`: el rojo está por debajo
	eq(juega(0, 8) !== undefined, true, 'apagada'); eq(juega(6, 6), undefined, 'ventaja 6: no'); eq(juega(6, 5) !== undefined, true, 'ventaja 5: sí'); eq(juega(6, 8), undefined);
	// el que va perdiendo la sigue recibiendo
	t.Game.LEADER_NO_TEMPLANZA_LEAD = 6; const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5); s.opponent.damage = 8; eq(bono(turnoSimple(t, s, 6), 'TEMPLANZA') !== undefined, true, 'va perdiendo');
});
pruebaBonos('LEADER_NO_COMBO: con >= N de ventaja de vida tu COMBO no da maná (preview coincide); sin ventaja, sí', t => {
	solo(t, 'PLUS', 'VINCULO', 'COMBO');
	const jug = (lead, ventaja) => { t.Game.LEADER_NO_COMBO_LEAD = lead; const s = t.nuevo(); s.player.damage = ventaja; t.poner(s, 0, P); t.poner(s, 1, P, null, 'FUEGO'); t.poner(s, 3, P); t.mano(s, P, [1,1,1,1], 'FUEGO'); const pv = t.Engine.preview(s, 0, 2).combo.multiple; const r = t.jugar(s, P, 2, 20); return [pv, bono(r.events, 'COMBO') ? bono(r.events, 'COMBO').cantidad : 0, r.gain]; };
	eq(jug(0, 10).join(), '1,1,3', 'apagada'); eq(jug(6, 6).join(), '0,0,2', 'ventaja 6: sin COMBO (PLUS y VINCULO siguen)'); eq(jug(6, 5).join(), '1,1,3', 'ventaja 5: COMBO');
	// el que va perdiendo conserva su COMBO
	t.Game.LEADER_NO_COMBO_LEAD = 6; const s = t.nuevo(); s.opponent.damage = 9; t.poner(s, 0, P); t.poner(s, 1, P, null, 'FUEGO'); t.poner(s, 3, P); t.mano(s, P, [1,1,1,1], 'FUEGO'); eq(t.jugar(s, P, 2, 20).gain, 3);
});
pruebaBonos('TRAILING_MANA: quien empieza su turno con >= N de vida menos que el rival gana maná (sin evento)', t => {
	const mana = (lead, desventaja) => { t.Game.TRAILING_MANA_LEAD = lead; const s = t.nuevo({crudo: true, seed: semillaPara(t, P)}); turnoSimple(t, s, 5); s.opponent.damage = desventaja; const m0 = s.player.mana; const ev = turnoSimple(t, s, 6); eq(has(ev, 'bonus'), false, 'sin evento de bono'); return s.player.mana - m0; };
	const base = mana(0, 4); eq(mana(4, 4) - base, 1, 'desventaja 4 con N=4: +1'); eq(mana(5, 4), base, 'desventaja 4 con N=5: nada'); eq(mana(4, 0), base, 'sin desventaja');
	t.Game.TRAILING_MANA = 2; eq(mana(4, 6) - base, 2);
});
pruebaBonos('reglas de vida baja: partidas completas IA vs IA con todas encendidas no se rompen, preview == motor y la repetición coincide', t => {
	const E = t.Engine, {jugarPartida, crearPartida} = require('./partida_ia.js');
	Object.assign(t.Game, {BONUS_FURIA: true, BONUS_EXHUMAR: true, BONUS_TEMPLANZA: true, BONUS_PLUS: true, BONUS_SUPER: true, BONUS_COMBO: true, LOW_LIFE_SACRIFICE_LIFE: 10, LOW_LIFE_NO_TEMPLANZA_LIFE: 10, LOW_LIFE_NO_FURIA_LIFE: 6,
		LOW_LIFE_NO_EXHUME_LIFE: 5, LOW_LIFE_EXHUME_LIFE: 12, FURIA_TRAILING_DAMAGE_PER_MANA: 1, LOW_LIFE_LINE_BONUS_LIFE: 7, LEADER_NO_TEMPLANZA_LEAD: 6, LEADER_NO_COMBO_LEAD: 6, TRAILING_MANA_LEAD: 4});
	t.Game.CARDS_TO_WIN = t.Game.START_LIFE;
	for (let semilla = 1; semilla <= 12; semilla++) {
		const s = crearPartida(t, 700 + semilla); jugarPartida(t, s, 'BALANCED', 'BALANCED', {registro: true}); eq(E.isOver(s), true, 'termina');
		eq(s.reg.invalidas, 0, 'la IA nunca pide una acción inválida (semilla ' + semilla + ')');
		const rep = E.replay({rules: t.Game, seed: s.seed, catalog: t.Game.CARTAS}, s.history); eq(E.winner(rep.state), E.winner(s), 'la repetición coincide'); eq(E.life(rep.state, P), E.life(s, P));
	}
	// preview == motor en jugadas reales (daño, FURIA propia/rival, COMBO)
	for (let semilla = 1; semilla <= 6; semilla++) {
		const q = crearPartida(t, 800 + semilla); const ai = {}; ai[P] = new t.BalancedAI(q.player.hand, q.board, q.elements); ai[O] = new t.BalancedAI(q.opponent.hand, q.board, q.elements);
		for (let n = 0; n < 200 && !E.isOver(q); n++) {
			const me = q.turn, side = E.side(q, me), a = ai[me];
			a.update(t.Game.CARDS_TO_WIN - E.life(q, !me), t.Game.CARDS_TO_WIN - E.life(q, me), side.mana, E.side(q, !me).mana, side.deck.length, {mods: E.turnModifiers(q, me), thisLife: E.life(q, me), thatLife: E.life(q, !me)});
			for (const c of a.banish) { const i = side.hand.indexOf(c); if (i >= 0) E.apply(q, {type: 'sacrifice', index: i}); }
			if (a.nextCard === undefined || E.isOver(q)) break;
			const idx = side.hand.indexOf(a.nextCard), pv = E.preview(q, idx, a.nextPosition), d0 = E.side(q, me).damage, mana0 = side.mana, cost = a.nextCard.mana;
			const ev = E.playTurn(q, idx, a.nextPosition).events; if (pv.losesByMana || E.isOver(q) && q.loseReason === 'mana') continue;
			const lineas = ev.filter(e => e.type === 'lines' && e.owner === me).reduce((x, e) => x + e.damage, 0);
			if (!ev.some(e => e.type === 'fullBoard')) eq(lineas, pv.damage, 'preview.damage == daño real');
			const cb = ev.find(e => e.type === 'bonus' && e.tipo === 'COMBO' && e.jugador === me); eq(cb ? cb.cantidad : 0, pv.combo.multiple, 'preview.combo == motor');
		}
	}
});

// ---------- ORIENTACIÓN FIJA POR DUEÑO (10-dic-2026): 0° para el azul, 180° para el rojo; a 180° el lado de tablero d usa ranks[(d+2)%4] ----------
function pruebaOrientacion(nombre, fn) { correr(nombre, t => { t.Game.ORIENTACION_POR_DUENO = true; t.Game.DOMINIO_MODE = 'defense'; fn(t); }, todoApagado); }
pruebaDefecto('ORIENTACIÓN: apagada por defecto (solo juego físico, 14-dic-2026); valorLado y orientacionDe', t => {
	const E = t.Engine; eq(E.DEFAULT_RULES.ORIENTACION_POR_DUENO, false); const fis = Object.assign({}, E.DEFAULT_RULES, {ORIENTACION_POR_DUENO: true});
	eq(E.orientacionDe(fis, P), 0); eq(E.orientacionDe(fis, O), 180);
	eq(E.orientacionDe(Object.assign({}, E.DEFAULT_RULES, {ORIENTACION_POR_DUENO: false}), O), 0, 'apagada: todo a 0°');
	const c = {ranks: [1, 2, 3, 4], orientacion: 180};
	eq(J([0, 1, 2, 3].map(d => E.valorLado(c, d))), '[3,4,1,2]', 'a 180°: arriba<->abajo, izquierda<->derecha');
	eq(J([0, 1, 2, 3].map(d => E.valorLado({ranks: [1, 2, 3, 4], orientacion: null}, d))), '[1,2,3,4]');
	eq(J([0, 1, 2, 3].map(d => E.valorLado({ranks: [1, 2, 3, 4], orientacion: 0}, d))), '[1,2,3,4]');
});
pruebaOrientacion('ORIENTACIÓN: la carta roja (180°) captura con su valor impreso de ABAJO a una carta azul que está arriba de ella; el azul captura como antes', t => {
	const E = t.Engine; let s = t.nuevo(); t.poner(s, 1, P, [1, 1, 5, 1]); t.mano(s, O, [1, 1, 9, 1]);   // su arriba efectivo = ranks[2] = 9 > 5 (el impreso de arriba, 1, no captura)
	s.turn = O; eq(J(E.preview(s, 0, 5).captures), '[1]', 'preview coincide');
	t.jugar(s, O, 5, 20); eq(s.board[5].orientacion, 180); eq(s.board[1].owner, O, 'capturó con el valor impreso de abajo');
	s = t.nuevo(); t.poner(s, 1, P, [1, 1, 5, 1]); t.mano(s, O, [9, 1, 1, 1]); t.jugar(s, O, 5, 20); eq(s.board[1].owner, P, 'su impreso de arriba (9) ya no ataca hacia arriba');
	// el azul no cambia: su arriba es ranks[0]; el lado de la roja que le mira es su impreso de ARRIBA (ranks[0])
	s = t.nuevo(); const r = t.poner(s, 1, O, [3, 1, 8, 1]); r.orientacion = 180; t.mano(s, P, [5, 1, 1, 1]); t.jugar(s, P, 5, 20);
	eq(s.board[5].orientacion, 0); eq(s.board[1].owner, P, '5 > 3 (el lado de la roja hacia el azul es su impreso de arriba)');
	s = t.nuevo(); const r2 = t.poner(s, 1, O, [6, 1, 2, 1]); r2.orientacion = 180; t.mano(s, P, [5, 1, 1, 1]); t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, O, '5 < 6: no captura');
});
pruebaOrientacion('ORIENTACIÓN: al capturar la carta roja conserva 180° y cambia de dueño; al salir del tablero la pierde; la colocación la vuelve a fijar', t => {
	const E = t.Engine; let s = t.nuevo(); t.mano(s, O, [1, 1, 1, 1]); s.turn = O; E.apply(s, {type: 'play', index: 0, position: 1}); eq(s.board[1].orientacion, 180, 'la fija quien coloca');
	E.apply(s, {type: 'resolve'}); s.phase = 'turn'; s.turn = P; t.mano(s, P, [9, 1, 1, 1]);
	E.apply(s, {type: 'play', index: 0, position: 5}); E.apply(s, {type: 'resolve'});
	eq(s.board[1].owner, P, 'capturada por el azul'); eq(s.board[1].orientacion, 180, 'conserva su orientación'); eq(s.board[5].orientacion, 0);
	// una línea de tres cartas rojas: salen del tablero al cementerio y pierden la orientación
	s = t.nuevo(); const a = t.poner(s, 0, O, [1, 1, 1, 1]), b = t.poner(s, 1, O, [1, 1, 1, 1]); a.orientacion = b.orientacion = 180; t.mano(s, O, [1, 1, 1, 1]);
	t.jugar(s, O, 2, 20); eq(s.opponent.graveyard.length, 3, 'línea: tres cartas al cementerio');
	eq(s.opponent.graveyard.every(c => c.orientacion === null), true, 'sin orientación fuera del tablero');
	// una carta prestada: la orientación la fija quien la coloca, no su mazo de origen
	s = t.nuevo(); const p = t.mano(s, P, [1, 1, 9, 1]); p.owner = O; p.deckOwner = O; s.opponent.hand.unshift(s.player.hand.shift()); t.poner(s, 1, P, [1, 1, 5, 1]);
	t.jugar(s, O, 5, 20); eq(s.board[5].orientacion, 180); eq(s.board[1].owner, O, 'prestada: gira según quien la coloca');
});
pruebaOrientacion('ORIENTACIÓN: DOMINIO y HUMILLACIÓN usan el lado efectivo (impreso del lado que mira al rival)', t => {
	const E = t.Engine, F = E.ELEMENTS.FUEGO; solo(t, 'HUMILLACION', 'DOMINIO'); t.Game.DOMINIO_MODE = 'defense';
	// HUMILLACIÓN: la roja ataca hacia arriba con su impreso de abajo = 1 (casilla de Fuego: la azul neutral vale 0)
	let s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, P, [1, 1, 1, 1]); t.mano(s, O, [9, 9, 1, 9]); let r = t.jugar(s, O, 5, 20);
	eq(s.board[1].owner, O); eq(bono(r.events, 'HUMILLACION').cantidad, 2, 'el 1 impreso de abajo (+2 por carta)');
	s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, P, [1, 1, 1, 1]); t.mano(s, O, [1, 9, 9, 9]); r = t.jugar(s, O, 5, 20);
	eq(s.board[1].owner, O); eq(bono(r.events, 'HUMILLACION'), undefined, 'su impreso de arriba (1) no cuenta: no ataca hacia arriba');
	// DOMINIO (modo defensa): la roja captura la carta azul por su A (10); el A azul debilitado por el Fuego vale 9
	s = t.nuevo(); s.elements[1] = F; t.poner(s, 1, P, [1, 1, 10, 1]); t.mano(s, O, [1, 1, 10, 1]); r = t.jugar(s, O, 5, 20);
	eq(s.board[1].owner, O); eq(bono(r.events, 'DOMINIO').cantidad, 1);
	// el azul captura una carta roja (180°) por su A: el lado de la roja que mira al azul es su impreso de ARRIBA
	s = t.nuevo(); s.elements[1] = F; const c = t.poner(s, 1, O, [10, 1, 1, 1]); c.orientacion = 180; t.mano(s, P, [10, 1, 1, 1]); r = t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, P); eq(bono(r.events, 'DOMINIO').cantidad, 1, 'defendió con su impreso de arriba (A)');
	s = t.nuevo(); s.elements[1] = F; const d = t.poner(s, 1, O, [1, 1, 10, 1]); d.orientacion = 180; t.mano(s, P, [10, 1, 1, 1]); r = t.jugar(s, P, 5, 20);
	eq(s.board[1].owner, P); eq(bono(r.events, 'DOMINIO'), undefined, 'su A de abajo mira hacia dentro: no es el lado defendido');
});
pruebaOrientacion('ORIENTACIÓN apagada: todas las cartas a 0° como antes (sin campo de orientación)', t => {
	t.Game.ORIENTACION_POR_DUENO = false; let s = t.nuevo(); t.poner(s, 1, P, [1, 1, 5, 1]); t.mano(s, O, [9, 1, 1, 1]); t.jugar(s, O, 5, 20);
	eq(s.board[5].orientacion, null); eq(s.board[1].owner, O, 'ataca con su impreso de arriba, como antes');
	s = t.nuevo(); t.poner(s, 1, P, [1, 1, 5, 1]); t.mano(s, O, [1, 1, 9, 1]); t.jugar(s, O, 5, 20); eq(s.board[1].owner, P);
});

// ---------- B2: orden de resolución «como leer un libro» ----------
prueba('ORDEN DE LECTURA: 0..15 con el turno del azul y 15..0 con el del rojo', t => {
	const s = t.nuevo(); s.turn = P;
	eq(t.Engine.ordenLectura(s).join(), '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15');
	s.turn = O; eq(t.Engine.ordenLectura(s).join(), '15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0');
});
prueba('ORDEN DE LECTURA: una línea retira las cartas (y sus activadores 3) en el orden del jugador activo, también las del rival', t => {
	for (const [quien, orden] of [[O, [14, 13, 12]], [P, [12, 13, 14]]]) {
		const s = t.nuevo(); const a = t.poner(s, 12, quien, null, null, {activa: 3}), b = t.poner(s, 13, quien, null, null, {activa: 3});
		const c = t.mano(s, quien, [1,1,1,1]);
		const r = t.jugar(s, quien, 14, 30);
		const nombre = x => x === a ? 'a' : x === b ? 'b' : 'c';
		const grav = r.events.filter(e => e.type === 'toGraveyard').map(e => nombre(e.card)), habs = r.events.filter(e => e.type === 'ability').map(e => nombre(e.card));
		eq(r.events.find(e => e.type === 'lines').positions.join(), orden.join(), 'posiciones de la línea, turno ' + (quien ? 'azul' : 'rojo'));
		eq(grav.join(), quien ? 'a,b,c' : 'c,b,a', 'salen al cementerio en orden de lectura');
		eq(habs.join(), quien ? 'a,b' : 'b,a', 'activadores 3 en orden de lectura');
	}
});
prueba('ESQUINA DE INICIO: sale de la semilla sin cambiar el reparto, salen las 4 y el orden es el mismo para los dos jugadores', t => {
	const E = t.Engine, vistas = {}; eq(E.DEFAULT_RULES.ESQUINA_INICIO, true);
	const sin = E.createGame({rules: t.Game, seed: 9, decks: t.decks}); eq(sin.esquina, undefined);
	t.Game.ESQUINA_INICIO = true;
	const con = E.createGame({rules: t.Game, seed: 9, decks: t.decks});
	eq(con.player.hand.map(c => c.id).join(), sin.player.hand.map(c => c.id).join(), 'mismo reparto'); eq(con.elements.join(), sin.elements.join()); eq(con.turn, sin.turn);
	for (let i = 0; i < 400; i++) { const e = E.createGame({rules: t.Game, seed: i, decks: t.decks}).esquina; vistas[e] = (vistas[e] || 0) + 1; }
	for (let e = 0; e < 4; e++) if (!(vistas[e] > 60)) throw new Error('esquina ' + e + ' sale ' + vistas[e] + ' de 400');
	const orden = ['0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15', '3,7,11,15,2,6,10,14,1,5,9,13,0,4,8,12', '15,14,13,12,11,10,9,8,7,6,5,4,3,2,1,0', '12,8,4,0,13,9,5,1,14,10,6,2,15,11,7,3'];
	for (let e = 0; e < 4; e++) for (const quien of [P, O]) { con.esquina = e; con.turn = quien; eq(E.ordenLectura(con).join(), orden[e], 'esquina ' + e); }
});
// ---------- B3: rendirse ----------
prueba('RENDIRSE: en turno propio y ajeno el jugador pierde con motivo "rendicion"; terminada la partida es inválida', t => {
	for (const quien of [P, O]) {
		const s = t.nuevo(); s.turn = P;
		const r = t.Engine.apply(s, {type: 'rendirse', player: quien});
		eq(s.loser, quien); eq(s.loseReason, 'rendicion'); eq(s.phase, 'over'); eq(t.Engine.isOver(s), true);
		eq(t.Engine.winner(s), quien === P ? -1 : 1);
		const fin = r.events.find(e => e.type === 'gameOver'); eq(fin.reason, 'rendicion'); eq(fin.loser, quien);
		const otra = t.Engine.apply(s, {type: 'rendirse', player: !quien}); const inv = otra.events.find(e => e.type === 'invalid');
		eq(inv.reason, 'over'); eq(s.loser, quien, 'no cambia el perdedor');
	}
	const s2 = t.nuevo(); eq(t.Engine.apply(s2, {type: 'rendirse', player: 'x'}).events.find(e => e.type === 'invalid').reason, 'player'); eq(s2.loser, undefined);
});
prueba('RED: "abandono" hace perder con motivo "abandono" y "anular" termina sin ganador; ambas inválidas con la partida terminada', t => {
	for (const quien of [P, O]) {
		const s = t.nuevo(); s.turn = P;
		const r = t.Engine.apply(s, {type: 'abandono', player: quien});
		eq(s.loser, quien); eq(s.loseReason, 'abandono'); eq(s.phase, 'over'); eq(t.Engine.isOver(s), true);
		eq(t.Engine.winner(s), quien === P ? -1 : 1);
		const fin = r.events.find(e => e.type === 'gameOver'); eq(fin.reason, 'abandono'); eq(fin.loser, quien);
		eq(t.Engine.apply(s, {type: 'abandono', player: !quien}).events.some(e => e.type === 'invalid'), true);
		eq(t.Engine.apply(s, {type: 'anular'}).events.some(e => e.type === 'invalid'), true);
		eq(s.anulada, undefined);
	}
	eq(t.Engine.apply(t.nuevo(), {type: 'abandono', player: 'x'}).events.find(e => e.type === 'invalid').reason, 'player');
	const a = t.nuevo(), ra = t.Engine.apply(a, {type: 'anular'});
	eq(a.anulada, true); eq(a.phase, 'over'); eq(t.Engine.isOver(a), true); eq(t.Engine.winner(a), 0); eq(a.loser, undefined);
	const fa = ra.events.find(e => e.type === 'gameOver'); eq(fa.reason, 'anulada'); eq(fa.winner, 0);
	eq(t.Engine.apply(a, {type: 'abandono', player: P}).events.some(e => e.type === 'invalid'), true);
	eq(t.Engine.apply(a, {type: 'anular'}).events.some(e => e.type === 'invalid'), true);
});
pruebaSubasta('RENDIRSE: también durante la subasta', t => {
	const s = t.Engine.createGame({rules: t.Game, seed: 3, decks: t.decks}); eq(s.phase, 'auction');
	t.Engine.apply(s, {type: 'rendirse', player: O});
	eq(s.loser, O); eq(s.loseReason, 'rendicion'); eq(s.phase, 'over'); eq(t.Engine.winner(s), 1);
	eq(t.Engine.apply(s, {type: 'auction', player: 1, opponent: 1}).events.some(e => e.type === 'invalid'), true, 'la subasta ya no vale');
});


// ---- Aprender: opciones de createGame (inicia, ordenFijo, elementos); por defecto no cambian nada
correr('createGame: ordenFijo, inicia y elementos fijan la partida (mazos sin barajar, quien empieza y el tablero); sin ellos todo sigue igual', t => {
	const E = t.Engine, ids = t.decks.player.map(c => c.id), base = {rules: t.Game, seed: 7, decks: t.decks};
	const fijo = E.createGame(Object.assign({ordenFijo: true, inicia: false, elementos: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0, 0, 0, 0]}, base));
	eq(fijo.player.hand.map(c => c.id).join(), ids.slice(0, 7).join(), 'la mano inicial son las 7 primeras de la lista, en orden');
	eq(fijo.player.deck.slice().reverse().map(c => c.id).slice(0, 3).join(), ids.slice(7, 10).join(), 'se roba en el orden de la lista');
	eq(fijo.turn, false, 'inicia: false = empieza el rojo'); eq(fijo.first, false);
	eq(E.createGame(Object.assign({inicia: true}, base)).turn, true);
	eq(fijo.elements.join(), '0,1,2,3,4,5,6,7,8,0,0,0,0,0,0,0', 'elementos fijos');
	const a = E.createGame(base), b = E.createGame(base);
	eq(a.player.hand.map(c => c.id).join(), b.player.hand.map(c => c.id).join(), 'sin las opciones: igual que siempre (misma semilla, misma partida)');
	eq(a.first, b.first); eq(a.elements.join(), b.elements.join());
	if (a.player.hand.map(c => c.id).join() === ids.slice(0, 7).join()) throw new Error('sin ordenFijo la mano debe salir barajada');
}, todoApagado);

// ---- Mazos propios (pantalla «Mazos», 11-dic-2026): createGame({mazosIds, catalog}); por defecto nada cambia
correr('createGame: mazosIds usa el mazo propio legal de cada lado, ignora el ilegal y sin la opción todo sigue igual', t => {
	const E = t.Engine, cat = t.Game.CARTAS, base = {rules: t.Game, seed: 11, catalog: cat};
	const ids = E.randomDeck(cat, 300, 5).map(c => c.id);   // mazo legal de 300 de maná
	eq(E.validateDeck(E.resolveDeck(ids, cat), t.Game).valid, true, 'el mazo de la prueba es legal');
	const todas = s => s.player.hand.concat(s.player.deck).map(c => c.id).sort((a, b) => a - b).join();
	// sin la opción (o con {null, null}): igual que siempre y sin "fuente" en deckInfo
	const a = E.createGame(base), b = E.createGame(Object.assign({mazosIds: {player: null, opponent: null}}, base));
	eq(a.player.hand.map(c => c.id).join(), b.player.hand.map(c => c.id).join(), 'mazosIds nulos: misma partida'); eq(a.deckInfo.player.fuente, undefined);
	eq(b.deckInfo.player.fuente, 'aleatorio'); eq(b.deckInfo.opponent.fuente, 'aleatorio');
	// el azul con su mazo: mismas cartas exactamente; el rojo sigue siendo el aleatorio de siempre
	const c = E.createGame(Object.assign({mazosIds: {player: ids, opponent: null}}, base));
	eq(todas(c), ids.slice().sort((x, y) => x - y).join(), 'el azul juega con las cartas de su mazo'); eq(c.deckInfo.player.fuente, 'propio'); eq(c.deckInfo.player.set, undefined);
	eq(c.deckInfo.opponent.fuente, 'aleatorio'); eq(c.opponent.hand.map(x => x.id).join(), a.opponent.hand.map(x => x.id).join(), 'el rojo no cambia');
	eq(c.deckInfo.player.cards, ids.length); eq(c.deckInfo.player.mana, E.deckMana(E.resolveDeck(ids, cat)));
	// los dos propios (mismo azar de partida: reproducible con la semilla)
	const ids2 = E.randomDeck(cat, 300, 9).map(x => x.id);
	const d = E.createGame(Object.assign({mazosIds: {player: ids, opponent: ids2}}, base)), d2 = E.createGame(Object.assign({mazosIds: {player: ids, opponent: ids2}}, base));
	eq(d.opponent.hand.concat(d.opponent.deck).map(x => x.id).sort((x, y) => x - y).join(), ids2.slice().sort((x, y) => x - y).join());
	eq(d.player.hand.map(x => x.id).join(), d2.player.hand.map(x => x.id).join(), 'determinista con la semilla');
	// ilegal (repetida, pasa de maná, pocas cartas, id inexistente): se ignora y se avisa en deckInfo
	for (const malo of [ids.concat([ids[0]]), E.randomDeck(cat, 400, 3).map(x => x.id).concat(E.randomDeck(cat, 400, 4).map(x => x.id)), [1, 2, 3], ids.concat([99999])]) {
		const e = E.createGame(Object.assign({mazosIds: {player: malo, opponent: null}}, base));
		eq(e.deckInfo.player.fuente, 'ilegal'); eq(e.deckInfo.player.errores.length > 0, true, 'motivo del motor');
		eq(todas(e), a.player.hand.concat(a.player.deck).map(x => x.id).sort((x, y) => x - y).join(), 'cae al mazo aleatorio de siempre');
	}
	eq(E.mazoDeIds('hola', cat, t.Game).valid, false); eq(E.mazoDeIds(ids, cat, t.Game).valid, true);
}, todoApagado);

// ---------- condiciones de victoria alternativas (16-dic-2026): VICTORIA_NEXOS y VICTORIA_TRIADA ----------
// pruebaBonos = bonos apagados; test/motor.js apaga las dos reglas y cada prueba enciende la suya.
function pruebaVic(nombre, nexos, triada, fn) { pruebaBonos(nombre, t => { t.Game.VICTORIA_NEXOS = nexos; t.Game.VICTORIA_TRIADA = triada; fn(t); }); }
const U1 = [1, 1, 1, 1];
const tipoEv = (ev, tipo) => ev.filter(e => e.type === tipo);
const tri = (h, v, d) => ({horizontal: h, vertical: v, diagonal: d});
const gOver = ev => ev.filter(e => e.type === 'gameOver')[0];

pruebaDefecto('victorias alternativas: activas por defecto, funciones puras y marcadores iniciales', t => {
	const E = t.Engine;
	eq(E.DEFAULT_RULES.VICTORIA_NEXOS, true); eq(E.DEFAULT_RULES.VICTORIA_TRIADA, true); eq(E.MOTIVOS_VICTORIA.join(), 'nexos,triada');
	eq(E.direccionLinea([4, 5, 6], t.Game), 'horizontal'); eq(E.direccionLinea([1, 5, 9, 13], t.Game), 'vertical');
	eq(E.direccionLinea([0, 5, 10], t.Game), 'diagonal'); eq(E.direccionLinea([3, 6, 9, 12], t.Game), 'diagonal');
	const s = t.nuevo(); t.poner(s, 0, P, U1); t.poner(s, 3, O, U1); t.poner(s, 5, P, U1);
	eq(E.nexosDe(s.board, P, t.Game), 1); eq(E.nexosDe(s.board, O, t.Game), 1);
	const m0 = tri(true, false, false), m1 = E.triadaTras(m0, [[1, 5, 9]], [], t.Game);
	eq(JSON.stringify(m1), JSON.stringify(tri(true, true, false))); eq(m1 !== m0, true, 'objeto nuevo'); eq(m0.vertical, false, 'no muta');
	eq(JSON.stringify(E.triadaTras(m1, [[0, 5, 10]], [[8, 9, 10]], t.Game)), JSON.stringify(tri(false, false, false)), 'primero se encienden y luego se apagan');
	const g = E.createGame({rules: t.Game, seed: 3, decks: t.decks, triada: {player: {horizontal: true, diagonal: true}}});
	eq(JSON.stringify(g.player.triada), JSON.stringify(tri(true, false, true))); eq(JSON.stringify(g.opponent.triada), JSON.stringify(tri(false, false, false)));
	eq(g.nexos.length, 4); eq(g.nexos.every(x => x === undefined), true);
});

pruebaVic('nexos: gana con 4 cartas propias', true, false, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.mano(s, P, U1);
	const r = t.jugar(s, P, 15, 20), v = tipoEv(r.events, 'victoria')[0];
	eq(!!v, true, 'evento victoria'); eq(v.jugador, P); eq(v.motivo, 'nexos'); eq(s.loser, O); eq(s.loseReason, 'nexos'); eq(s.phase, 'over');
	const evs = r.events.map(e => e.type); eq(evs.indexOf('victoria') < evs.indexOf('gameOver'), true, 'victoria antes de gameOver'); eq(gOver(r.events).reason, 'nexos');
	eq(t.Engine.winner(s) > 0, true); eq(s.nexos.join(), 'true,true,true,true');
	eq(tipoEv(r.events, 'nexo').length, 1, 'solo cambió la casilla 15'); eq(tipoEv(r.events, 'nexo')[0].nexos, 4);
});
pruebaVic('nexos: se cierran cuando alguien baja a NEXOS_VIDA_CIERRE (10) y ya nadie gana por ellos', true, false, t => {
	const E = t.Engine; eq(E.DEFAULT_RULES.NEXOS_VIDA_CIERRE, 10);
	const monta = (dP, dO) => { const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.mano(s, P, U1); s.opponent.damage = dP; s.player.damage = dO; return s; };
	let s = monta(9, 9), r = t.jugar(s, P, 15, 20); eq(s.loseReason, 'nexos', 'con 11 de vida los dos aún vale'); eq(tipoEv(r.events, 'nexosCerrados').length, 0);
	for (const [a, b] of [[10, 0], [0, 10], [15, 12]]) {
		s = monta(a, b); eq(E.nexosAbiertos(s), false); r = t.jugar(s, P, 15, 20);
		eq(s.loser, undefined, 'sin victoria ' + a + '/' + b); eq(tipoEv(r.events, 'nexo').length, 0); eq(tipoEv(r.events, 'nexosCerrados').length, 0, 'ya estaban cerrados');
	}
	// la línea de la jugada baja al rival de 11 a 8: se cierran una vez
	s = t.nuevo(); s.player.damage = 9; for (const c of [5, 6]) t.poner(s, c, P, U1); t.poner(s, 0, P, U1); t.mano(s, P, U1); s.nexos = [P, undefined, undefined, undefined];
	r = t.jugar(s, P, 4, 20); eq(E.life(s, O), 8); eq(tipoEv(r.events, 'nexosCerrados').length, 1); eq(tipoEv(r.events, 'nexo').length, 0); eq(s.nexos.every(x => x === undefined), true);
	// Exhumar también puede cerrarlos
	s = t.nuevo(); s.opponent.damage = 9; s.player.graveyard.push(t.poner(s, 9, P, U1)); s.board[9] = undefined; t.Game.EXHUMAR_LIFE_COST = 1; t.Game.BONUS_EXHUMAR = true;
	r = E.apply(s, {type: 'exhume', index: 0}); eq(E.life(s, P), 10); eq(tipoEv(r.events, 'nexosCerrados').length, 1);
	// partidas guardadas sin la clave: como antes; 0 = nunca
	eq(E.nexosAbiertosCon({VICTORIA_NEXOS: true}, 3, 3), true); eq(E.nexosAbiertosCon({VICTORIA_NEXOS: true, NEXOS_VIDA_CIERRE: 0}, 1, 1), true); eq(E.nexosAbiertosCon({VICTORIA_NEXOS: false, NEXOS_VIDA_CIERRE: 10}, 20, 20), false);
});
pruebaVic('nexos: cuenta el dueño actual, no quien colocó la carta', true, false, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1);
	const cap = t.poner(s, 15, P, U1); cap.originalOwner = cap.deckOwner = O;   // carta del rival capturada antes
	t.poner(s, 5, O, U1); t.mano(s, P, U1);
	s.nexos = [P, P, P, P];
	const r = t.jugar(s, P, 6, 20);
	eq(s.loseReason, 'nexos'); eq(s.loser, O);
});
pruebaVic('nexos: gana capturando la 4.ª esquina sin colocar en ella', true, false, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.poner(s, 15, O, U1); t.mano(s, P, [1, 1, 10, 1]);   // coloca en 11 y captura 15 (abajo)
	const r = t.jugar(s, P, 11, 20);
	eq(s.board[15] === undefined, false); eq(s.loseReason, 'nexos'); eq(s.loser, O);
	const ne = tipoEv(r.events, 'nexo'); eq(ne.length, 2); eq(ne[0].gana, false); eq(ne[0].jugador, O); eq(ne[0].nexos, 0); eq(ne[1].gana, true); eq(ne[1].jugador, P); eq(ne[1].nexos, 4); eq(ne[1].casilla, 15);
});
pruebaVic('nexos: la esquina se pierde por captura (evento y state.nexos)', true, false, t => {
	const s = t.nuevo(); t.poner(s, 15, P, U1); t.mano(s, O, [1, 10, 1, 1]);   // O coloca en 14 y captura 15 (derecha)
	const r = t.jugar(s, O, 14, 20), ne = tipoEv(r.events, 'nexo');
	eq(ne.length, 2); eq(ne[0].jugador + '/' + ne[0].gana, 'true/false'); eq(ne[1].jugador + '/' + ne[1].gana, 'false/true'); eq(ne[1].nexos, 1);
	eq(s.nexos.join(), ',,,false'); eq(s.nexos[3], O);
});
pruebaVic('nexos: la esquina se pierde por línea', true, false, t => {
	const s = t.nuevo(); t.poner(s, 0, P, U1); t.poner(s, 1, P, U1); t.mano(s, P, U1);
	const r = t.jugar(s, P, 2, 20), ne = tipoEv(r.events, 'nexo');
	eq(ne.length, 1); eq(ne[0].casilla, 0); eq(ne[0].gana, false); eq(ne[0].jugador, P); eq(ne[0].nexos, 0); eq(s.nexos[0], undefined);
});
pruebaVic('nexos: una jugada que deja sin una esquina por línea no gana', true, false, t => {
	const s = t.nuevo(); for (const c of [0, 4, 3, 15]) t.poner(s, c, P, U1); t.poner(s, 12, O, U1); t.mano(s, P, [1, 1, 10, 1]);   // coloca en 8, captura 12 (abajo): columna 0-4-8-12 = línea de 4
	const r = t.jugar(s, P, 8, 20);
	eq(has(r.events, 'victoria'), false); eq(s.loser, undefined); eq(has(r.events, 'lines'), true);
	eq(s.nexos[0] === undefined && s.nexos[2] === undefined && s.nexos[1] === P && s.nexos[3] === P, true); eq(tipoEv(r.events, 'nexo').filter(e => !e.gana).length, 2);
});
pruebaVic('nexos: la esquina se pierde por tablero lleno', true, false, t => {
	const s = t.nuevo(), patron = 'PPOOOOPPPPOOOOPP';   // sin líneas de 3; la 15 (P) queda libre para la última carta
	for (let i = 0; i < 15; i++) t.poner(s, i, patron[i] === 'P' ? P : O, U1);
	t.mano(s, P, U1); const r = t.jugar(s, P, 15, 20), ne = tipoEv(r.events, 'nexo');
	eq(has(r.events, 'fullBoard'), true); eq(has(r.events, 'lines'), false); eq(ne.map(e => e.casilla + '/' + e.gana).join(), '0/false,3/false,12/false');
	eq(s.nexos.every(x => x === undefined), true); eq(has(r.events, 'victoria'), false);
});
pruebaVic('nexos: el rival no gana en la jugada del otro', true, false, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12, 15]) t.poner(s, c, O, U1); t.mano(s, P, U1);
	const r = t.jugar(s, P, 5, 20);
	eq(has(r.events, 'victoria'), false); eq(s.loser, undefined); eq(s.phase, 'resolved');
});
pruebaVic('nexos: con VICTORIA_NEXOS apagada no hay eventos ni cambia el estado', false, false, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.mano(s, P, U1);
	const r = t.jugar(s, P, 15, 20), prev = s.nexos;
	eq(has(r.events, 'nexo') || has(r.events, 'victoria') || has(r.events, 'triadaMarcador'), false); eq(s.loser, undefined); eq(s.nexos, prev); eq(s.nexos.every(x => x === undefined), true);
});
pruebaVic('nexos: usa NEXUS_CELLS aunque BONUS_NEXO esté apagado', true, false, t => {
	t.Game.NEXUS_CELLS = [5, 6, 9, 10]; t.Game.BONUS_NEXO = false;
	const s = t.nuevo(); for (const c of [5, 6, 9]) t.poner(s, c, P, U1); t.mano(s, P, U1);
	t.jugar(s, P, 10, 20); eq(s.loseReason, 'nexos');
});

pruebaVic('tríada: una jugada en cruz enciende dos marcadores', false, true, t => {
	const s = t.nuevo(); for (const c of [4, 6, 1, 9]) t.poner(s, c, P, U1); t.mano(s, P, U1);
	const antes = s.player.triada, r = t.jugar(s, P, 5, 20), me = tipoEv(r.events, 'triadaMarcador');
	eq(me.map(e => e.direccion + '/' + e.enciende + '/' + e.jugador).join(), 'horizontal/true/true,vertical/true/true');
	eq(JSON.stringify(s.player.triada), JSON.stringify(tri(true, true, false))); eq(s.player.triada !== antes, true, 'objeto nuevo'); eq(antes.horizontal, false, 'el anterior no se muta');
	eq(has(r.events, 'victoria'), false); eq(s.loser, undefined);
});
pruebaVic('tríada: la línea del rival apaga todos los marcadores', false, true, t => {
	const s = t.nuevo(); s.player.triada = tri(true, true, false); t.poner(s, 4, O, U1); t.poner(s, 5, O, U1); t.mano(s, O, U1);
	const r = t.jugar(s, O, 6, 20), me = tipoEv(r.events, 'triadaMarcador');
	eq(me.map(e => e.jugador + '/' + e.direccion + '/' + e.enciende).join(), 'false/horizontal/true,true/horizontal/false,true/vertical/false');
	eq(JSON.stringify(s.player.triada), JSON.stringify(tri(false, false, false))); eq(JSON.stringify(s.opponent.triada), JSON.stringify(tri(true, false, false)));
});
pruebaVic('tríada: gana al encender el 3.º marcador', false, true, t => {
	const s = t.nuevo(); s.player.triada = tri(true, true, false); t.poner(s, 0, P, U1); t.poner(s, 5, P, U1); t.mano(s, P, U1);
	const r = t.jugar(s, P, 10, 20), v = tipoEv(r.events, 'victoria')[0];
	eq(v.motivo, 'triada'); eq(v.jugador, P); eq(s.loser, O); eq(s.loseReason, 'triada'); eq(gOver(r.events).reason, 'triada');
	eq(r.events.map(e => e.type).indexOf('triadaMarcador') < r.events.map(e => e.type).indexOf('victoria'), true);
});
pruebaVic('tríada: la diagonal vale en los dos sentidos', false, true, t => {
	let s = t.nuevo(); t.poner(s, 0, P, U1); t.poner(s, 5, P, U1); t.mano(s, P, U1); t.jugar(s, P, 10, 20); eq(s.player.triada.diagonal, true);
	s = t.nuevo(); t.poner(s, 3, P, U1); t.poner(s, 6, P, U1); t.mano(s, P, U1); const r = t.jugar(s, P, 9, 20);
	eq(s.player.triada.diagonal, true); eq(tipoEv(r.events, 'triadaMarcador').length, 1);
	t.mano(s, P, U1); t.poner(s, 0, P, U1); t.poner(s, 5, P, U1); const r2 = t.jugar(s, P, 10, 20);   // ya encendido: sin evento
	eq(tipoEv(r2.events, 'triadaMarcador').length, 0);
});
pruebaVic('tríada: con VICTORIA_TRIADA apagada no hay marcadores ni eventos', false, false, t => {
	const s = t.nuevo(); s.player.triada = tri(true, true, false); t.poner(s, 0, P, U1); t.poner(s, 5, P, U1); t.mano(s, P, U1);
	const prev = s.player.triada, r = t.jugar(s, P, 10, 20);
	eq(has(r.events, 'triadaMarcador') || has(r.events, 'victoria'), false); eq(s.player.triada, prev); eq(s.loser, undefined);
});

// prioridades
function casiTriada(t, vidaRival) {
	const s = t.nuevo(); s.player.triada = tri(true, true, false); t.poner(s, 0, P, U1); t.poner(s, 5, P, U1); t.mano(s, P, U1);
	if (vidaRival !== undefined) s.player.damage = s.opponent.startLife - vidaRival; return s;
}
pruebaVic('prioridades: victoria con daño no letal gana por la condición', true, true, t => {
	const s = casiTriada(t, 10); t.jugar(s, P, 10, 20);
	eq(s.loseReason, 'triada'); eq(t.Engine.life(s, O), 7);
});
pruebaVic('prioridades: si el daño de la jugada mata al rival, manda la vida', true, true, t => {
	const s = casiTriada(t, 3); const r = t.jugar(s, P, 10, 20);
	eq(has(r.events, 'victoria'), false); eq(s.loser, undefined); eq(s.loseReason, undefined); eq(gOver(r.events).reason, 'life'); eq(t.Engine.winner(s) > 0, true);
});
pruebaVic('prioridades: los dos a 0 de vida es empate aunque tenga los Nexos/Tríada', true, true, t => {
	const E = t.Engine, s = casiTriada(t, 3); s.turn = P; s.player.mana = 20;
	E.apply(s, {type: 'play', index: 0, position: 10});
	s.opponent.damage = s.player.startLife;   // el azul queda a 0 antes de resolver (caso artificial: el daño del azul a sí mismo llegaría por Exhumar)
	const ev = E.apply(s, {type: 'resolve'}).events;
	eq(E.life(s, P), 0); eq(E.life(s, O), 0); eq(has(ev, 'victoria'), false); eq(s.loser, undefined); eq(E.winner(s), 0); eq(gOver(ev).winner, 0);
});
pruebaVic('prioridades: Tríada y Nexos a la vez gana por tríada', true, true, t => {
	const montar = () => { const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.poner(s, 6, P, U1); t.poner(s, 10, P, U1); t.poner(s, 15, O, U1); t.mano(s, P, [1, 10, 1, 1]); return s; };
	let s = montar(); s.player.triada = tri(true, false, true); let r = t.jugar(s, P, 14, 20);   // línea vertical 6-10-14 y captura de la 15
	eq(tipoEv(r.events, 'victoria').length, 1); eq(s.loseReason, 'triada'); eq(E_nex(t, s), 4, 'también tenía las 4 esquinas');
	s = montar(); r = t.jugar(s, P, 14, 20); eq(s.loseReason, 'nexos', 'sin marcadores previos solo los Nexos');
});
function E_nex(t, s) { return t.Engine.nexosDe(s.board, P, t.Game); }
pruebaVic('prioridades: quien pierde por maná al pagar pierde aunque cumpla la condición', true, true, t => {
	const s = t.nuevo(); for (const c of [0, 3, 12]) t.poner(s, c, P, U1); t.mano(s, P, [10, 10, 10, 10]);
	const r = t.jugar(s, P, 15, 10);
	eq(s.loser, P); eq(s.loseReason, 'mana'); eq(has(r.events, 'victoria'), false);
});

// repetición y equivalencia
function partidaGuion(t, opciones, guion) {   // guion: posiciones jugadas por turnos alternos (la primera carta de la mano, todas [1,1,1,1])
	const E = t.Engine, mk = () => Array.from({length: 14}, (_, i) => ({id: 100 + i, name: 'g' + i, ranks: U1, element: 'NEUTRAL', level: 1}));
	const op = Object.assign({rules: t.Game, seed: 7, decks: {player: mk(), opponent: mk()}, ordenFijo: true, inicia: P}, opciones);
	const s = E.createGame(op);
	for (const pos of guion) {
		eq(E.apply(s, {type: 'play', index: 0, position: pos}).events.some(e => e.type === 'invalid'), false, 'jugada ' + pos);
		E.apply(s, {type: 'resolve'}); if (E.isOver(s)) break; E.apply(s, {type: 'endTurn'});
	}
	return {op, s};
}
function igualReplay(t, op, s) {
	const E = t.Engine, r = E.replay(op, s.history).state;
	eq(r.loser, s.loser); eq(r.loseReason, s.loseReason); eq(JSON.stringify(r.nexos), JSON.stringify(s.nexos)); eq(JSON.stringify(r.player.triada), JSON.stringify(s.player.triada));
	eq(JSON.stringify(r.opponent.triada), JSON.stringify(s.opponent.triada)); eq(r.history.length, s.history.length);
}
pruebaVic('replay: una partida que acaba por Nexos se repite idéntica', true, false, t => {
	const {op, s} = partidaGuion(t, {}, [0, 5, 3, 6, 12, 9, 15]);
	eq(s.loseReason, 'nexos'); eq(s.loser, O); igualReplay(t, op, s);
});
pruebaVic('replay: una partida que acaba por Tríada se repite idéntica', false, true, t => {
	const {op, s} = partidaGuion(t, {triada: {player: {horizontal: true, vertical: true}}}, [0, 3, 5, 12, 10]);
	eq(s.loseReason, 'triada'); eq(s.loser, O); eq(s.player.triada.diagonal || s.player.triada.horizontal === false, true); igualReplay(t, op, s);
});
pruebaVic('reglas apagadas: ninguna partida emite eventos nuevos ni cambia sus marcadores; encendidas, state.nexos y los marcadores cuadran con el tablero', false, false, t => {
	const E = t.Engine, nuevos = {nexo: 1, triadaMarcador: 1, victoria: 1};
	for (const encendida of [false, true]) {
		t.Game.VICTORIA_NEXOS = t.Game.VICTORIA_TRIADA = encendida; let vistos = 0, victorias = 0;
		for (let seed = 1; seed <= 25; seed++) {
			const s = E.createGame({rules: t.Game, seed, decks: t.decks}); let az = seed * 7919 + 13;
			for (let turno = 0; turno < 80 && !E.isOver(s); turno++) {
				const libres = []; for (let i = 0; i < 16; i++) if (s.board[i] === undefined) libres.push(i);
				az = (az * 1103515245 + 12345) >>> 0; if (!libres.length || !E.turnHand(s).length) break;
				let ev = E.apply(s, {type: 'play', index: 0, position: libres[az % libres.length]}).events;
				if (has(ev, 'invalid')) break;
				ev = ev.concat(E.apply(s, {type: 'resolve'}).events);
				if (ev.some(e => nuevos[e.type])) vistos++;
				if (has(ev, 'victoria')) victorias++;
				if (!encendida) eq(s.nexos.every(x => x === undefined) && JSON.stringify(s.player.triada) === JSON.stringify(tri(false, false, false)), true, 'estado intacto');
				else if (s.loseReason !== 'mana') eq(JSON.stringify(s.nexos), JSON.stringify(E.nexusCells(s.rules).map(c => s.board[c] === undefined ? undefined : s.board[c].owner)), 'state.nexos = tablero');
				if (!E.isOver(s)) E.apply(s, {type: 'endTurn'});
			}
		}
		if (!encendida) eq(vistos, 0, 'sin eventos con las reglas apagadas');
	}
});

// ---------- MAZO LEGAL: >= 33 cartas y <= 300 de maná (21-dic-2026) y MANO SIN LÍMITE ----------
/** Mazo de cartas distintas del catálogo con esos costes de maná (uno por carta). */
function mazoCostes(t, costes) {
	const E = t.Engine, usados = new Set(), out = [];
	for (const c of costes) { const carta = t.Game.CARTAS.find(x => !usados.has(x.id) && E.manaCost(x.ranks) === c); usados.add(carta.id); out.push(carta); }
	return out;
}
const repetir = (n, c) => new Array(n).fill(c);
pruebaDefecto('MAZO LEGAL (21-dic-2026): 33 cartas con 298 de maná, 299 de maná y 60 cartas con 300 son legales; 32 cartas, 301 de maná y repetidas fallan con su motivo', t => {
	const E = t.Engine, val = d => E.validateDeck(d, t.Game);
	for (const [costes, mana, n] of [[repetir(32, 9).concat([10]), 298, 33], [repetir(25, 9).concat(repetir(8, 8), [10]), 299, 34], [repetir(60, 5), 300, 60]]) {
		const v = val(mazoCostes(t, costes)); eq(v.mana, mana); eq(v.cards, n); eq(v.valid, true, mana + ' de maná y ' + n + ' cartas: ' + v.errors.join('; '));
	}
	let v = val(mazoCostes(t, repetir(32, 9))); eq(v.valid, false); eq(v.errors.join('|'), 'solo 32 cartas (mínimo 33)');
	v = val(mazoCostes(t, repetir(27, 9).concat(repetir(6, 8), [10]))); eq(v.mana, 301); eq(v.valid, false); eq(v.errors.join('|'), 'maná total 301 > 300');
	const d = mazoCostes(t, repetir(33, 9)); d[5] = d[2]; v = val(d); eq(v.valid, false); eq(v.errors.join('|'), 'cartas repetidas: ' + d[2].id);
	eq(val(mazoCostes(t, repetir(33, 3))).valid, true, 'muy por debajo de 300: legal');
	t.Game.MIN_DECK_CARDS = 8; eq(val(mazoCostes(t, repetir(8, 9))).valid, true, 'Pruebas: el mínimo se puede bajar'); eq(/mínimo 8/.test(val(mazoCostes(t, repetir(7, 9))).errors.join()), true);
});
pruebaDefecto('randomDeck y setDeck nunca dan menos de 33 cartas ni más de 300 de maná (300 semillas)', t => {
	const E = t.Engine, cat = t.Game.CARTAS; let minimo = 999;
	for (let semilla = 1; semilla <= 300; semilla++) {
		for (const d of [E.randomDeck(cat, 300, semilla), E.setDeck(cat, 300, semilla, {set: (semilla % 100) + 1})]) {
			minimo = Math.min(minimo, d.length); eq(d.length >= 33, true, 'semilla ' + semilla + ': ' + d.length + ' cartas'); eq(E.deckMana(d) <= 300, true); eq(E.validateDeck(d, t.Game).valid, true, 'semilla ' + semilla + ': ' + E.validateDeck(d, t.Game).errors.join('; '));
		}
	}
});
pruebaDefecto('MANO SIN LÍMITE: con más de 30 cartas en la mano se roba todos los turnos sin tope, sin errores; con el mazo vacío el robo sigue siendo derrota', t => {
	const E = t.Engine, mazo = t.Game.CARTAS.slice(0, 160);
	eq(E.DEFAULT_RULES.MAX_HAND, 0); eq(E.handLimit(t.Game), Infinity); eq(E.handFull(t.Game, 1000), false);
	const s = t.nuevo({decks: {player: mazo, opponent: mazo}});
	while (s.player.hand.length < 31) s.player.hand.push(s.player.deck.pop());
	while (s.opponent.hand.length < 35) s.opponent.hand.push(s.opponent.deck.pop());
	let roba = 0, minMano = 999;
	for (let ronda = 0; ronda < 25; ronda++) {
		for (const quien of [P, O]) {
			for (let i = 0; i < 16; i++) s.board[i] = undefined;
			const otro = E.side(s, !quien), antes = otro.hand.length;
			const jug = t.jugar(s, quien, 0, 20); eq(jug.events.some(e => e.type === 'invalid'), false, 'jugada válida');
			const ev = pasar(t, s).events; eq(ev.some(e => e.type === 'invalid'), false);
			if (ev.some(e => e.type === 'draw')) roba++;
			eq(otro.hand.length, antes + 1, 'roba cada turno, también con ' + antes + ' cartas'); minMano = Math.min(minMano, otro.hand.length);
		}
	}
	eq(roba, 50, 'robó en los 50 turnos'); eq(minMano > 30, true, 'siempre más de 30 cartas: ' + minMano); eq(s.loser, undefined, 'termina sin derrota ni errores');
	// la carta extra tampoco tiene tope y mover cartas a la mano no da "full"
	s.extraDraws = 0; s.turn = P; s.phase = 'turn'; eq(E.canDrawExtra(s), true, 'carta extra con 30+ cartas');
	s.player.graveyard.push(t.carta([1, 1, 1, 1])); eq(ultimo(E.apply(s, {type: 'move', fromOwner: P, from: 'graveyard', index: 0, toOwner: P, to: 'hand'}).events).type !== 'invalid', true, 'mover a una mano grande');
	// mazo vacío con la mano grande: el robo obligatorio sigue siendo derrota
	s.opponent.deck.length = 0; s.player.deck.length = Math.max(s.player.deck.length, 1); t.jugar(s, P, 1, 20); pasar(t, s);
	eq(s.loser, O); eq(s.loseReason, 'deck');
});
pruebaDefecto('MAZO LEGAL: las reglas guardadas de partidas antiguas (sin MIN_DECK_CARDS, con MAX_HAND 14) se siguen validando y repitiendo como antes', t => {
	const E = t.Engine, antiguas = Object.assign({}, E.DEFAULT_RULES, {MAX_HAND: 14}); delete antiguas.MIN_DECK_CARDS;
	eq(E.validateDeck(t.decks.player.slice(0, 8), antiguas).valid, true); eq(E.validateDeck(t.decks.player.slice(0, 7), antiguas).valid, false);
	eq(E.handLimit(antiguas), 14); eq(E.handFull(antiguas, 14), true); eq(E.handFull(antiguas, 13), false);
	const ids = t.decks.player.slice(0, 12).map(c => c.id), r = E.mazoDeIds(ids, t.Game.CARTAS, antiguas);
	eq(r.valid, true, 'mazo propio de 12 cartas con reglas antiguas: ' + r.errors.join('; '));
	const s = E.createGame({rules: antiguas, seed: 5, catalog: t.Game.CARTAS, mazosIds: {player: ids, opponent: null}}); eq(s.deckInfo.player.fuente, 'propio'); eq(s.player.hand.length + s.player.deck.length, 12);
});

console.log(ok + ' pruebas correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
