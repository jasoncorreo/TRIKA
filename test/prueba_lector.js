// TRIKA Lector por Bluetooth: js/nfc/lector.js (conexión y mensajes) y js/interfaz/lector_ui.js (mazo y partida), con un teléfono simulado.
// Uso: node test/prueba_lector.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
const casos = [];
const prueba = (nombre, fn) => casos.push([nombre, fn]);
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
async function asentar() { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); }

const t = cargar(), G = t.global('Game'), L = G.Lector, U = G.LectorUI, R = L.R;
G.instance = t.game;
G.settings.SOLO_CARTAS_CON_CRIATURA = false;   // aquí se leen cartas cualesquiera; el límite tiene su caso
const els = {};
function nodo() {
	const e = {style: {}, hidden: false, innerHTML: '', className: '', textContent: '', oyentes: {}, classList: {add() {}, remove() {}, toggle() {}, contains: () => false},
		addEventListener(n, f) { e.oyentes[n] = f; }, querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null, contains: () => false, getContext: () => null};
	return e;
}
const el = id => els[id] || (els[id] = nodo());
const btnTitulo = nodo();
el('titulo-principal').querySelector = s => (s === 'button[data-lector]' ? btnTitulo : null);
el('lector').hidden = true;
el('chips').hidden = true;
t.sb.document.getElementById = el;
let esperas = [];
L.esperar = (fn, ms) => { const e = {fn, ms}; esperas.push(e); return e; };
L.cancelarEspera = e => { esperas = esperas.filter(x => x !== e); };
const vencer = () => { const e = esperas.shift(); e.fn(); return e.ms; };

/** Teléfono simulado: el servidor GATT de la APP. */
function telefono(opc) {
	const P = Object.assign({escritos: [], conexiones: 0, cortes: 0, escribiendo: 0, solapes: 0, falla: false, suscrito: false}, opc || {});
	const emisor = () => { const o = {}; return {o, addEventListener: (n, f) => { (o[n] = o[n] || []).push(f); }, removeEventListener: (n, f) => { o[n] = (o[n] || []).filter(x => x !== f); }}; };
	const lectura = Object.assign(emisor(), {startNotifications() { P.suscrito = true; return Promise.resolve(lectura); }});
	const respuesta = {writeValueWithResponse(b) {
		if (P.escribiendo) P.solapes++;
		P.escribiendo++;
		return new Promise(r => setImmediate(r)).then(() => { P.escribiendo--; if (P.sinEscribir) throw new Error('x'); P.escritos.push(Array.from(b)); });
	}};
	const servicio = {getCharacteristic: u => Promise.resolve(u === L.LECTURA ? lectura : respuesta)};
	const disp = P.disp = Object.assign(emisor(), {gatt: {
		connect() { P.conexiones++; if (P.cuelga) return new Promise(() => {}); return P.falla ? Promise.reject(new Error('red')) : Promise.resolve({getPrimaryService: () => P.ajeno ? Promise.reject({name: 'NotFoundError'}) : Promise.resolve(servicio)}); },
		disconnect() { P.cortes++; }}});
	P.lectura = lectura;
	P.caer = () => (disp.o.gattserverdisconnected || []).slice().forEach(f => f());
	P.enviar = bytes => { lectura.value = {byteLength: bytes.length, getUint8: i => bytes[i]}; (lectura.o.characteristicvaluechanged || []).slice().forEach(f => f({target: lectura})); };
	P.carta = (id, sec, chip) => P.enviar([1, 1, sec || 0, id >> 8, id & 255, (chip || []).length].concat(chip || []));
	return P;
}
function instalar(P, opc) {
	L.desconectar(); esperas = [];
	const bt = Object.assign({pedidos: [], requestDevice(o) { bt.pedidos.push(o); return bt.error ? Promise.reject(bt.error) : Promise.resolve(P.disp); }}, opc || {});
	t.sb.window.navigator = P ? {bluetooth: bt} : {};
	return bt;
}
async function unir(opc) { const P = telefono(opc); instalar(P); U.setup(); L.conectar(); await asentar(); return P; }

/** Partida nueva contra la CPU, sin subasta, en el turno de la persona. */
function partida() {
	t.global('Game.START_AUCTION = false; Game.settings.SEED = 7; Game.settings.OPPONENT_AI = true; Game.enMenu = false');
	t.ev('restart(true)');
	for (let i = 0; i < 20000 && !(t.game.isPlayerTurn() && t.ev('!animacionEnCurso()')); i++) t.game.update();
}

prueba('mensajes: lectura válida, chip sin grabar y mensajes rotos', () => {
	eq(L.decodificar([1, 1, 7, 2, 133, 3, 9, 9, 9]), {tipo: 1, secuencia: 7, id: 645, chip: '090909'});
	eq(L.decodificar([1, 1, 255, 39, 16, 0]), {tipo: 1, secuencia: 255, id: 10000, chip: ''});
	eq(L.decodificar([1, 2, 1, 0, 0, 0]).tipo, 2);
	for (const x of [null, [], [1, 1, 1, 0, 1], [2, 1, 1, 0, 1, 0], [1, 1, 1, 0, 1, 4, 1], [1, 1, 1, 0, 1, 11]]) eq(L.decodificar(x), null, JSON.stringify(x));
	eq(Array.from(L.codificar(6, 200, 32)), [1, 6, 200, 32]);
	eq(Array.from(L.codificar(6, 1, 999)), [1, 6, 1, 255]);
});
prueba('sin Web Bluetooth no hay botones ni conexión', () => {
	instalar(null); U.setup();
	eq([L.disponible(), btnTitulo.hidden, el('lector-btn').hidden, L.conectar()], [false, true, true, false]);
	U.abrir(); eq(U.visible(), false);
});
prueba('conectar: pide solo TRIKA Lector, se suscribe y queda conectado; desconectar suelta todo', async () => {
	const P = telefono(), bt = instalar(P); U.setup();
	eq([btnTitulo.hidden, el('lector-btn').hidden], [false, false]);
	L.conectar(); eq([L.estado, L.conectar()], ['conectando', false]);
	await asentar();
	eq([L.estado, P.suscrito, esperas.length, bt.pedidos], ['conectado', true, 0, [{filters: [{services: [L.SERVICIO]}]}]]);
	L.desconectar();
	eq([L.estado, L.error, P.cortes, P.lectura.o.characteristicvaluechanged.length, P.disp.o.gattserverdisconnected.length], ['desconectado', '', 1, 0, 0]);
});
prueba('no se elige teléfono: cancelar no es error; apagado, bloqueado y otros sí', async () => {
	for (const [nombre, hay, esperado] of [['NotFoundError', true, ''], ['NotFoundError', false, 'apagado'], ['SecurityError', true, 'bloqueado'], ['NetworkError', true, 'fallo']]) {
		instalar(telefono(), {error: {name: nombre}, getAvailability: () => Promise.resolve(hay)});
		L.conectar(); await asentar();
		eq([L.estado, L.error], ['desconectado', esperado], nombre + ' ' + hay);
	}
});
prueba('primer intento: falla, no responde o no es TRIKA Lector', async () => {
	await unir({falla: true}); eq([L.estado, L.error], ['desconectado', 'fallo']);
	await unir({ajeno: true}); eq([L.estado, L.error], ['desconectado', 'incompatible']);
	await unir({cuelga: true}); eq(L.estado, 'conectando'); eq(vencer(), L.CONEXION_MS); eq([L.estado, L.error], ['desconectado', 'fallo']);
});
prueba('se cae la conexión: la recupera sola y sigue leyendo una sola vez cada carta', async () => {
	const P = await unir(); let n = 0; const antes = L.alLeer; L.alLeer = () => { n++; return {codigo: 7, faltan: 0}; };
	P.caer(); eq(L.estado, 'recuperando'); eq(vencer(), 1000); await asentar();
	eq([L.estado, P.conexiones], ['conectado', 2]);
	P.carta(5, 1); await asentar(); eq([n, P.escritos], [1, [[1, 7, 1, 0]]]);
	L.alLeer = antes;
});
prueba('si no vuelve tras los reintentos, avisa; y se puede cancelar mientras tanto', async () => {
	const P = await unir(); P.falla = true; P.caer();
	const ms = []; for (let i = 0; i < 3; i++) { ms.push(vencer()); await asentar(); }
	eq([ms, L.estado, L.error, esperas.length], [[1000, 3000, 6000], 'desconectado', 'perdida', 0]);
	const Q = await unir(); Q.caer(); L.desconectar(); eq([L.estado, L.error, esperas.length], ['desconectado', '', 0]);
});
prueba('varias lecturas seguidas: respuestas en orden, sin escrituras solapadas, y un fallo no atasca', async () => {
	const P = await unir(); G.enMenu = true;
	P.carta(1, 1); P.carta(2, 2); P.carta(3, 3); await asentar(); await asentar();
	eq([P.escritos.map(b => b[2]), P.solapes], [[1, 2, 3], 0]);
	P.sinEscribir = true; P.carta(4, 4); await asentar(); P.sinEscribir = false; P.carta(5, 5); await asentar();
	eq(P.escritos.map(b => b[2]), [1, 2, 3, 5]);
	G.enMenu = false;
});
prueba('mazo: añade, reconoce la repetida, respeta el maná y dice cuántas faltan', async () => {
	const P = await unir(), M = G.Mazos;
	M.abrir(); P.carta(645, 1); await asentar(); eq(P.escritos.pop(), [1, R.NO_TOCA, 1, 0], 'en la lista no hay mazo abierto');
	M.nuevo(); P.carta(645, 2, [1, 2, 3, 4, 5, 6, 7]); await asentar();
	eq([P.escritos.pop(), M.ed.ids], [[1, R.ANADIDA_AL_MAZO, 2, 32], [645]]);
	P.carta(645, 3); await asentar(); eq([P.escritos.pop(), M.ed.ids.length], [[1, R.ANADIDA_AL_MAZO, 3, 32], 1]);
	M.ed.ids = []; for (let id = 10000; M.ed.ids.length < 32; id--) if (M.logica().porId[id].mana === 9) M.ed.ids.push(id);
	const n = M.ed.ids.length; P.carta(10000, 4); await asentar(); P.carta(9999, 5); await asentar();
	eq([P.escritos.map(b => b[1]), M.ed.ids.length <= n + 1, M.logica().validar(M.ed.ids).mana <= 300], [[R.ANADIDA_AL_MAZO, M.ed.ids.indexOf(9999) >= 0 ? R.ANADIDA_AL_MAZO : R.NO_TOCA], true, true]);
	P.enviar([1, 2, 6, 0, 0, 0]); await asentar(); eq(P.escritos.pop()[1], R.CHIP_SIN_GRABAR);
	P.carta(10001, 7); await asentar(); eq(P.escritos.pop()[1], R.NO_ESTA_EN_MAZO);
	G.settings.SOLO_CARTAS_CON_CRIATURA = true; M.nuevo(); P.carta(645, 8); await asentar(); P.carta(1678, 9); await asentar(); G.settings.SOLO_CARTAS_CON_CRIATURA = false;
	eq([P.escritos.slice(-2).map(b => b[1]), M.ed.ids], [[R.NO_TOCA, R.ANADIDA_AL_MAZO], [1678]], 'una carta sin criatura no entra en el mazo');
	M.cerrar();
});
prueba('partida: elige la carta de la mano sin jugarla; mazo, usada, ajena y turno del rival', async () => {
	partida(); const P = await unir(), g = t.game, s = g.getState();
	eq(g.humanTurnOwner(), G.PLAYER, 'es el turno de la persona');
	const leer = async id => { P.carta(id, 9); await asentar(); return P.escritos.pop()[1]; }, jugadas = s.history.length, mano = s.player.hand, cartas = mano.length;
	eq(await leer(mano[4].id), R.ELEGIDA); eq([t.ev('selectedCard'), t.ev('selectedPosition'), s.history.length, mano.length], [4, -1, jugadas, cartas]);
	const libre = l => l.find(c => ![].concat(mano, s.player.deck).some(x => x.id === c.id));
	eq(await leer(s.player.deck[0].id), R.NO_TOCA, 'aún en el mazo');
	eq(await leer(libre(s.opponent.hand).id), R.NO_ESTA_EN_MAZO, 'la mano del rival no se delata');
	const usada = mano.pop(); s.player.graveyard.push(usada); eq(await leer(usada.id), R.YA_USADA);
	const suya = libre(s.opponent.deck); s.opponent.graveyard.push(suya); eq(await leer(suya.id), R.NO_ESTA_EN_MAZO, 'usada por el rival, pero no es mía');
	t.ev('state.turn = Game.OPPONENT'); eq(await leer(mano[0].id), R.NO_TOCA);
	t.ev('state.turn = Game.PLAYER'); G.enMenu = true; eq(await leer(mano[0].id), R.SIN_PARTIDA); G.enMenu = false;
	const m = G.modo; G.modo = 'tutorial'; eq(g.elegirCartaLeida(mano[0].id), 'noToca'); G.modo = m;
});
prueba('partida: con la mano en pila (20 cartas) la carta leída pasa a ser la actual', async () => {
	partida(); const P = await unir(), s = t.game.getState();
	while (s.player.hand.length < 20) s.player.hand.push(s.player.deck.pop());
	P.carta(s.player.hand[17].id, 1); await asentar();
	eq([P.escritos.pop()[1], t.ev('selectedCard'), G.PilaMano.actual(G.PLAYER)], [R.ELEGIDA, 17, 17]);
});
prueba('panel: textos y botón según el estado, y el aviso con el nombre de la carta', async () => {
	const P = await unir(); U.abrir(); eq([U.visible(), el('lector-conectar').textContent, el('lector-estado').className], [true, 'Desconectar', 'bien']);
	G.enMenu = true; P.carta(645, 1); G.enMenu = false; eq(el('lector-ultima').textContent, 'No hay una partida en curso.');
	el('lector-conectar').oyentes.click(); eq([L.estado, el('lector-conectar').textContent], ['desconectado', 'Conectar teléfono']);
	el('lector-volver').oyentes.click(); eq(U.visible(), false);
});

(async () => {
	for (const [nombre, fn] of casos) {
		try { await fn(); ok++; } catch (e) { fallas++; console.log('FALLA ' + nombre + ': ' + e.message); }
	}
	L.desconectar();
	console.log('lector: ' + ok + ' OK, ' + fallas + ' fallas');
	process.exit(fallas ? 1 : 0);
})();
