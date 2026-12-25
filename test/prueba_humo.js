// Prueba de humo de la CAPA GRÁFICA: partidas completas con el bucle real de main.js (update/draw con stubs
// de canvas y sonido), el jugador en automático (F1) contra la IA. Comprueba que la pantalla sigue los eventos
// del motor sin errores. Uso: node test/prueba_humo.js [partidas]. No sustituye probar en un navegador real.
// (Las reglas se prueban en prueba_reglas.js y el equilibrio en simular_inicio.js, los dos sobre el motor puro.)
const cargar = require('./entorno.js');
const Engine = require('../js/motor/engine.js');
const N = +process.argv[2] || 5;
const {game, handlers, global, ev: evalJuego} = cargar();
// SUBASTA DE INICIO (activa por defecto): las secciones de abajo empiezan por sorteo; pruebaSubasta la recorre aparte
global('Game.START_AUCTION = false'); handlers.f5();
const fasesTension = [];
let partidas = 0, ticks = 0, res = {jugador: 0, oponente: 0, empate: 0}, llenos = 0, porMana = 0, porCartas = 0, anomalias = 0, bloqueosIA = 0;
const semillas = [];
// Registro de fallos: toda línea que empiece por ANOMALÍA/ERROR se guarda para el resumen final y para test/resultados/humo_fallo.json
// (así el motivo y la semilla no se pierden aunque la salida se filtre o se corte).
const fallos = [], logOriginal = console.log;
console.log = (...a) => {
	const t = a.map(x => typeof x === 'string' ? x : (x && x.stack) || JSON.stringify(x)).join(' ');
	if (/^(ANOMAL|ERROR)/.test(t)) fallos.push(t.slice(0, 500));
	logOriginal(...a);
};

// Bonos de maná en pantalla (js/grafica/fx.js): la cola con eventos "bonus" sintéticos de todos los tipos, sin errores, y el orbe de maná
// (maná del motor menos Game.FX.pendingMana) acaba mostrando el valor real cuando llegan todas las partículas.
const FX = global('Game.FX');
(function pruebaBonos() {
	for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
	const st = game.getState();
	const tipos = ['NEXO', 'SUPER', 'PLUS', 'DOMINIO', 'TRIADA', 'ELEMENTAL', 'ELEMENTAL', 'RACHA', 'HUMILLACION', 'COMBO'];   // TRIADA y RACHA: bonos nuevos sin texto/sonido propios (la capa gráfica usa el de reserva)
	const ev = tipos.map((t, i) => ({type: 'bonus', tipo: t, jugador: true, cantidad: 1 + i % 3, origen: [0, 5, 10], cartas: [0, 5, 10],
		nivel: t === 'ELEMENTAL' ? (i === 5 ? 1 : 3) : undefined, mana: 30}));
	ev.push({type: 'bonus', tipo: 'FURIA', jugador: false, cantidad: 2, origen: 'vida', danio: 4, mana: 22},
		{type: 'bonus', tipo: 'EXHUMAR', jugador: true, cantidad: 3, origen: 'cementerio', carta: st.player.hand[0], mana: 33},
		{type: 'bonus', tipo: 'EXHUMAR', jugador: true, cantidad: 2, origen: 'cementerio', carta: st.player.hand[1], mana: 35},
		{type: 'bonus', tipo: 'TEMPLANZA', jugador: true, cantidad: 1, origen: 'orbe', mana: 36});
	const esperado = {true: 0, false: 0};
	ev.forEach(e => esperado[e.jugador] += e.cantidad);
	// La partida real sigue corriendo mientras se drena la cola (el rival IA puede jugar y ganar un bono real, p. ej. NEXO en una esquina):
	// esos bonos llegan por FX.onEvents y SUBEN legítimamente el maná pendiente. Se anotan (solo los que no son los sintéticos) para que
	// el tope permitido los incluya; sin entradas ajenas el pendiente nunca puede subir ni ser negativo.
	const alOriginal = FX.onEvents;
	let previo = {true: 0, false: 0}, ajenos = 0;
	FX.onEvents = function(evs) {
		for (const e of evs) if (e.type === 'bonus' && !ev.includes(e)) { previo[e.jugador] += e.cantidad; esperado[e.jugador] += e.cantidad; ajenos++; }
		return alOriginal.apply(this, arguments);
	};
	try {
		FX.onEvents(ev, st);
		previo = {true: FX.pendingMana(true), false: FX.pendingMana(false)};
		if (previo[true] !== esperado[true] || previo[false] !== esperado[false]) { anomalias++; console.log('ANOMALÍA: maná pendiente inicial', previo, esperado); }
		const plan = FX.bonusPlan();
		if (!plan || plan.span <= 0) { anomalias++; console.log('ANOMALÍA: sin plan de bonos', plan); }
		let subidas = 0, mayorBajada = 0;
		// suma estilo Balatro: los bonos del jugador azul (sin TEMPLANZA) llegan al orbe TODOS JUNTOS al final de la suma
		const suma = ev.filter(e => e.jugador === true && e.tipo !== 'TEMPLANZA').reduce((a, e) => a + e.cantidad, 0);
		for (let i = 0; i < 2000; i++) {
			game.update(); if (i % 5 === 0) game.draw();
			for (const o of [true, false]) {
				const p = FX.pendingMana(o);
				if (p < 0 || p > previo[o]) { anomalias++; console.log('ANOMALÍA: maná pendiente fuera de rango', o, p); i = 2000; }
				if (p < previo[o]) { subidas++; if (o === true) mayorBajada = Math.max(mayorBajada, previo[o] - p); }
				previo[o] = p;
			}
			if (!FX.pendingMana(true) && !FX.pendingMana(false)) break;
		}
		if (FX.pendingMana(true) || FX.pendingMana(false) || subidas < 3) { anomalias++; console.log('ANOMALÍA: la cola de bonos no terminó', subidas); }
		else if (mayorBajada < suma) { anomalias++; console.log('ANOMALÍA: la suma no llegó al orbe de una vez', mayorBajada, suma); }
		else console.log('bonos en pantalla OK: ' + ev.length + ' eventos (+' + ajenos + ' reales durante la cola), el orbe subió en ' + subidas + ' llegadas (la suma de ' + suma + ' de una vez)');
	} catch (e) { anomalias++; console.log('ERROR en los bonos:', e.stack); }
	FX.onEvents = alOriginal;
	handlers.f5();
})();
// Escalada tipo Candy Crush (js/grafica/fx.js, Game.Sound.chainParams): cadenas de 1, 3, 5 y 8 bonos seguidos del mismo jugador. Comprueba que el tono
// y el volumen de cada bono suben con el nivel de cadena (sin pasar del tope), que el maná pendiente se vacía, que las partículas vivas no pasan
// de MAX_PARTICLES, que el contador acumulado suma, que un cambio de turno abre una cadena nueva y que REDUCED_FX no rompe nada.
(function pruebaCadenas() {
	const TIPOS = ['NEXO', 'SUPER', 'PLUS', 'TRIADA', 'ELEMENTAL', 'HUMILLACION', 'FURIA', 'COMBO'];
	const hechos = [];
	try {
		for (const reducido of [false, true]) {
			for (const largo of [1, 3, 5, 8]) {
				handlers.f5();
				for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
				global('Game.settings.REDUCED_FX = ' + reducido + '; Game.settings.OPPONENT_AI = false');   // sin IA: ningún bono real se mezcla con los de la prueba
				// se espía el sonido (Game.Sound.play real recibe tecla, volumen y tono) y se cuentan los sonidos lanzados
				global('var _regSonidos = []; var _playOrig = Game.Sound.play; Game.Sound.play = function(k, s, r) { _regSonidos.push([k, s, r]); }; var _laterOrig = Game.Sound.later; Game.Sound.later = function(k, ms, s, r) { _regSonidos.push([k, s, r, ms]); };');
				const st = game.getState();
				const ev = [];
				for (let i = 0; i < largo; i++)
					ev.push({type: 'bonus', tipo: TIPOS[i], jugador: true, cantidad: 1 + i % 3, origen: [0, 5, 10, 15], cartas: [0, 5, 10, 15], nivel: 3, mana: 30});
				const total = ev.reduce((a, e) => a + e.cantidad, 0);
				FX.onEvents(ev, st);
				const dbg0 = FX.debug();
				if (dbg0.chain.count !== largo || dbg0.chain.total !== total) { anomalias++; console.log('ANOMALÍA: cadena', largo, dbg0.chain); }
				let maxViva = 0, maxContador = 0, maxRayos = 0;
				const fases = new Set();
				for (let i = 0; i < 6000; i++) {
					game.update(); if (i % 4 === 0) game.draw();
					const d = FX.debug();
					maxViva = Math.max(maxViva, d.fxParticles); maxRayos = Math.max(maxRayos, d.bolts);
					if (d.counter) { maxContador = Math.max(maxContador, d.counter.shown); fases.add(d.counter.phase); }
					if (d.fxParticles > d.maxParticles) { anomalias++; console.log('ANOMALÍA: partículas vivas sobre el tope', d); break; }
					if (!d.pending[true] && !d.pending[false] && d.banners === 0 && !d.counter && d.fxParticles === 0 && d.bolts === 0) break;
				}
				const fin = FX.debug();
				if (fin.pending[true] || fin.pending[false]) { anomalias++; console.log('ANOMALÍA: maná pendiente colgado tras la cadena de', largo, fin.pending); }
				if (fin.fxParticles !== 0) { anomalias++; console.log('ANOMALÍA: partículas de efecto sin morir', fin.fxParticles); }
				if (largo >= 2 && maxContador !== total) { anomalias++; console.log('ANOMALÍA: contador acumulado', maxContador, 'esperado', total); }
				if (!reducido && largo >= 3 && maxRayos === 0) { anomalias++; console.log('ANOMALÍA: sin rayos en una cadena de', largo); }
				if (reducido && maxRayos > 0) { anomalias++; console.log('ANOMALÍA: rayos con REDUCED_FX'); }
				// el sonido de cada bono: el tono sube con el nivel (y no pasa del tope) y el volumen no baja; las capas aparecen en niveles altos
				const reg = global('_regSonidos');
				const base = reg.filter(r => r[3] === undefined && r[2] !== undefined && !/^(COUNTER_TICK|CHAIN_FINALE)/.test(r[0]));   // solo los sonidos de bonos llevan tono (los ticks del contador varían su tono a propósito y el remate CHAIN_FINALE suena siempre a su tono)
				const tonos = base.map(r => r[2]);
				const remates = reg.filter(r => r[3] === undefined && r[0] === 'CHAIN_FINALE').length;   // un bono de remate suena con CHAIN_FINALE
				if (tonos.length + remates < largo) { anomalias++; console.log('ANOMALÍA: faltan sonidos de bonos', tonos.length + remates, largo); }
				for (let i = 1; i < tonos.length; i++) if (tonos[i] + 1e-9 < tonos[i - 1]) { anomalias++; console.log('ANOMALÍA: el tono baja en la cadena', tonos); break; }
				const tope = global('Math.pow(2, Game.settings.FX.PITCH_MAX / 12)');
				if (tonos.some(r => r > tope + 1e-9)) { anomalias++; console.log('ANOMALÍA: el tono pasa del tope', tonos); }
				// suma estilo Balatro (2+ bonos): textos sin "+N", el contador suma paso a paso con tono que sube (TALLY_1 -> TALLY_8),
				// golpea (TALLY_TOTAL) y vuela al orbe (MANA_FLY); sin los ticks del contador de un solo bono
				if (largo >= 2) {
					const claves = reg.map(r => r[0]);
					if (!fases.has('sum') || !fases.has('hit') || !fases.has('fly')) { anomalias++; console.log('ANOMALÍA: la suma no sumó, no golpeó o no voló', largo, [...fases]); }
					for (const k of ['TALLY_1', 'TALLY_TOTAL', 'MANA_FLY']) if (!claves.includes(k)) { anomalias++; console.log('ANOMALÍA: falta', k, 'en una cadena de', largo); }
					if (total >= 8 && !claves.includes('TALLY_8')) { anomalias++; console.log('ANOMALÍA: la suma no llegó a la nota más alta', largo); }
					const tally = claves.filter(k => /^TALLY_\d$/.test(k)).map(k => +k.slice(6));
					for (let i = 1; i < tally.length; i++) if (tally[i] < tally[i - 1]) { anomalias++; console.log('ANOMALÍA: el tono de la suma baja', tally); break; }
					if (claves.some(k => /^COUNTER_TICK/.test(k))) { anomalias++; console.log('ANOMALÍA: ticks del contador en una suma', largo); }
				}
				const conCapas = reg.filter(r => r[3] !== undefined).length;
				if (largo >= 5 && conCapas === 0) { anomalias++; console.log('ANOMALÍA: sin capas de sonido en una cadena de', largo); }
				global('Game.Sound.play = _playOrig; Game.Sound.later = _laterOrig;');
				hechos.push((reducido ? 'R' : '') + largo + ':' + Math.max(...tonos).toFixed(2) + 'x/' + maxViva + 'p/' + maxRayos + 'r');
			}
		}
		global('Game.settings.REDUCED_FX = false; Game.settings.OPPONENT_AI = true');
		// parámetros puros del sonido: 1, 3, 5, 8 y más allá del tope
		const cp = n => global('Game.Sound.chainParams(' + n + ')');
		const p1 = cp(1), p8 = cp(8), p20 = cp(20);
		if (p1.rate !== 1 || p1.layers.length !== 0 || !(p8.rate > cp(5).rate && cp(5).rate > cp(3).rate && cp(3).rate > p1.rate) || p20.rate !== p8.rate || p8.layers.length < 2)
			{ anomalias++; console.log('ANOMALÍA: chainParams', p1, p8, p20); }
		// un cambio de turno entre bonos abre una cadena nueva (y TEMPLANZA, que abre el turno, no sube el nivel)
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		const st2 = game.getState();
		FX.onEvents([{type: 'bonus', tipo: 'PLUS', jugador: true, cantidad: 1, origen: [0], mana: 1}, {type: 'bonus', tipo: 'SUPER', jugador: true, cantidad: 1, origen: [0], mana: 2},
			{type: 'turn', owner: false}, {type: 'bonus', tipo: 'TEMPLANZA', jugador: false, cantidad: 1, origen: 'orbe', mana: 3},
			{type: 'bonus', tipo: 'NEXO', jugador: false, cantidad: 1, origen: [0], mana: 4}], st2);
		const dc = FX.debug().chain;
		if (dc.count !== 1 || dc.owner !== false || dc.total !== 1) { anomalias++; console.log('ANOMALÍA: la cadena no se reinició con el turno', dc); }
		for (let i = 0; i < 6000 && (FX.pendingMana(true) || FX.pendingMana(false)); i++) game.update();
		if (FX.pendingMana(true) || FX.pendingMana(false)) { anomalias++; console.log('ANOMALÍA: maná pendiente tras el cambio de turno'); }
		console.log('cadenas OK (tono máx / partículas máx / rayos máx):', hechos.join('  '));
	} catch (e) { anomalias++; console.log('ERROR en las cadenas:', e.stack); }
	global('Game.settings.REDUCED_FX = false; Game.settings.OPPONENT_AI = true');
	handlers.f5();
})();
// Adrenalina (js/grafica/fx.js): hit-stop y cámara lenta en FX.step, aplastamiento al caer (FX.squash), temblor del orbe y SCREEN_SHAKE.
(function pruebaAdrenalina() {
	try {
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		FX.hitStop(100);
		const congelado = [FX.step(16), FX.step(16), FX.step(16)];
		let sigue = 0; for (let i = 0; i < 10 && FX.step(16) === 0; i++) sigue++;
		if (congelado.some(d => d !== 0) || sigue > 5 || FX.step(16) !== 16) { anomalias++; console.log('ANOMALÍA: hit-stop', congelado, sigue); }
		FX.slowMotion(0.5, 50);
		if (FX.step(20) !== 10) { anomalias++; console.log('ANOMALÍA: cámara lenta'); }
		for (let i = 0; i < 5; i++) FX.step(20);
		const st = game.getState();
		FX.landing(5, st.player.hand[0], 0);
		if (FX.squash(5) === null || FX.squash(6) !== null) { anomalias++; console.log('ANOMALÍA: squash'); }
		for (let i = 0; i < 40; i++) game.update();
		if (FX.squash(5) !== null) { anomalias++; console.log('ANOMALÍA: el squash no termina'); }
		const o = FX.orbShake(true);
		if (typeof o.x !== 'number' || typeof o.y !== 'number') { anomalias++; console.log('ANOMALÍA: orbShake'); }
		global('Game.settings.SCREEN_SHAKE = false');
		FX.shake(1); FX.punch(0.03, 300); game.update();
		if (global('jaws.canvas && jaws.canvas.style ? jaws.canvas.style.transform || "" : ""') !== '') { anomalias++; console.log('ANOMALÍA: tiembla con SCREEN_SHAKE = false'); }
		global('Game.settings.SCREEN_SHAKE = true');
		console.log('adrenalina OK: hit-stop, cámara lenta, squash, temblor del orbe, SCREEN_SHAKE');
	} catch (e) { anomalias++; console.log('ERROR en la adrenalina:', e.stack); }
	handlers.f5();
})();
// BONOS RAROS (24-nov-2026): clasificación (Game.bonusRarity), preludio más largo que un bono normal, dibujo sin errores y apagado con RARE_BONUS_FX
(function pruebaRaros() {
	try {
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		const G = global('Game'), st = game.getState();
		const r = b => G.bonusRarity(Object.assign({type: 'bonus', jugador: true, cantidad: 1, origen: [0]}, b));
		const clas = [r({tipo: 'NEXO'}), r({tipo: 'SUPER', cantidad: 3}), r({tipo: 'DOMINIO'}), r({tipo: 'HUMILLACION', cantidad: 2}), r({tipo: 'PLUS', cantidad: 2}),
			r({tipo: 'PLUS', cantidad: 3}), r({tipo: 'ELEMENTAL', nivel: 2}), r({tipo: 'ELEMENTAL', nivel: 3}), r({tipo: 'COMBO', cantidad: 2}), r({tipo: 'ULTRA'})].join();
		if (clas !== '0,0,1,1,1,2,0,2,2,2') { anomalias++; console.log('ANOMALÍA: rareza de los bonos', clas); }
		const duracion = (tipo, nivel) => {
			FX.clear(); FX.onEvents([{type: 'bonus', tipo, nivel, jugador: true, cantidad: 2, origen: [0, 5, 10], cartas: [0, 5, 10], mana: 22}], st);
			const span = FX.bonusPlan().span;
			for (let i = 0; i < 600 && (FX.active() || FX.pendingMana(true)); i++) { game.update(); if (i % 3 === 0) game.draw(); }
			if (FX.pendingMana(true)) { anomalias++; console.log('ANOMALÍA: el bono raro dejó maná pendiente', tipo); }
			return span;
		};
		// el dibujo de los bonos (normal y raro) deja el canvas como estaba: tantos restore como save
		const J = global('jaws'), cx = J.context; let nivel = 0, saves = 0;
		J.context = new Proxy(cx, {get: (t, k) => k === 'save' ? () => { nivel++; saves++; } : k === 'restore' ? () => { nivel--; } : t[k]});
		duracion('SUPER'); duracion('DOMINIO');
		J.context = cx;
		if (nivel !== 0 || !saves) { anomalias++; console.log('ANOMALÍA: save/restore del canvas descompensados', nivel, saves); }
		const normal = duracion('SUPER'), raro = duracion('DOMINIO'), leg = duracion('ELEMENTAL', 3);
		global('Game.settings.FX.RARE_BONUS_FX = false'); const apagado = duracion('DOMINIO'); global('Game.settings.FX.RARE_BONUS_FX = true');
		if (!(raro > normal + 400 && leg > raro && apagado < raro)) { anomalias++; console.log('ANOMALÍA: duración de los bonos raros', {normal, raro, leg, apagado}); }
		else console.log('bonos raros OK: normal ' + normal + ' ms, raro ' + raro + ' ms, legendario ' + leg + ' ms (apagado ' + apagado + ' ms)');
	} catch (e) { anomalias++; console.log('ERROR en los bonos raros:', e.stack); }
	handlers.f5();
})();
// Las hojas img/bonus-text.png e img/bonus-num.png deben medir lo que dice Game.BONUS_ATLAS (si cambias settings.js, corre tools/arte/textos_bonos.py)
(function pruebaAtlas() {
	try {
		const fs = require('fs'), path = require('path');
		const dim = f => { const b = fs.readFileSync(path.join(__dirname, '..', f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
		const A = global('Game.BONUS_ATLAS');
		const t = dim(A.textFile), n = dim(A.numFile);
		if (t[0] !== A.textFrame[0] || t[1] !== A.textFrame[1] * A.textOrder.length) { anomalias++; console.log('ANOMALÍA: bonus-text.png no coincide con Game.BONUS_ATLAS', t); }
		if (n[0] !== A.numCell[0] * A.numGlyphs.length || n[1] !== A.numCell[1] * A.levelColors.length) { anomalias++; console.log('ANOMALÍA: bonus-num.png no coincide con Game.BONUS_ATLAS', n); }
		for (const tipo of ['PLUS', 'SUPER', 'ULTRA', 'DOMINIO', 'HUMILLACION', 'NEXO', 'COMBO', 'FURIA', 'EXHUMAR', 'TEMPLANZA'])
			if (A.textOrder.indexOf(global('Game.bonusKey({tipo: "' + tipo + '"})')) < 0) { anomalias++; console.log('ANOMALÍA: sin imagen de texto para', tipo); }
		for (const nivel of [1, 2, 3])
			if (A.textOrder.indexOf(global('Game.bonusKey({tipo: "ELEMENTAL", nivel: ' + nivel + '})')) < 0) { anomalias++; console.log('ANOMALÍA: sin imagen de ELEMENTAL nivel', nivel); }
	} catch (e) { anomalias++; console.log('ERROR en la prueba del atlas:', e.stack); }
})();
// Ayuda "Bonos de maná" y botón Exhumar de la lista del cementerio (HTML generado por js/interfaz/viewer.js)
(function pruebaAyuda() {
	try {
		const ayuda = global('Game.Viewer.bonusHelp()');
		for (const t of ['¡PLUS!', '¡SUPER!', '¡PRISMA!', '¡AFINIDAD!', '¡ELEMENTAL!', '¡DOMINIO!', '¡HUMILLACIÓN!', '¡NEXO!',
			'¡COMBO!', '¡FURIA!', '¡EXHUMAR!', '¡BONUS!'])
			if (ayuda.indexOf(t) < 0) { anomalias++; console.log('ANOMALÍA: la ayuda de bonos no tiene', t); }
		const tile = global('Game.Viewer.kind = "graveyard"; Game.Viewer.owner = true; Game.Viewer.tile(Game.playerCardData[0], 0, true)');
		global('Game.Viewer.kind = undefined; Game.Viewer.owner = undefined');   // (en Node isOpen() es siempre verdadero: no dejar la lista "abierta")
		if (tile.indexOf('data-act="exhume"') < 0 || tile.indexOf('Exhumar (+') < 0 || tile.indexOf('data-act="sacrifice"') >= 0) { anomalias++; console.log('ANOMALÍA: botón Exhumar del cementerio'); }
	} catch (e) { anomalias++; console.log('ERROR en la ayuda de bonos:', e.stack); }
})();
// FOIL de rareza (solo estético): Card.draw no lanza con rarezas 1-7, dibuja el foil desde la 2 (Poco común; y no en las pilas ni con FX.FOIL false),
// con REDUCED_FX sigue dibujándolo (estático) y la vista previa de «Mazos» usa el mismo dibujo. Card.foilDibujos cuenta los dibujos del foil.
(function pruebaFoil() {
	try {
		const r = global(`(function() {
			var out = {malos: []}, d = Engine.resolveDeck([4112], Game.CARTAS)[0], fx = Game.settings.FX;
			// el stub del canvas acepta cualquier color: aquí se exige que cada color del foil sea válido (la Legendaria daba "undefined")
			var base = jaws.context, grad = function() { return {addColorStop: function(o, col) { if (!isFinite(o) || /undefined|NaN/.test(String(col))) out.malos.push(String(col)); }}; };
			jaws.context = new Proxy({}, {get: function(t, k) { return (k === 'createLinearGradient' || k === 'createRadialGradient') ? grad : base[k]; }, set: function() { return true; }});
			var dibujar = function(rz, fijo) { var c = new Card(d); c.rareza = rz; c.position = -1; c.owner = Game.PLAYER; var n = Card.foilDibujos; if (fijo) c.draw(10, 10, 0.8); else c.draw(10, 10); return Card.foilDibujos - n; };
			out.porRareza = [1, 2, 3, 4, 5, 6, 7].map(function(rz) { return dibujar(rz, false); });
			out.pila = dibujar(7, true);
			fx.FOIL = false; out.apagado = [2, 7].map(function(rz) { return dibujar(rz, false); }); fx.FOIL = true;
			Game.settings.REDUCED_FX = true; out.reducido = [2, 7].map(function(rz) { return dibujar(rz, false); }); Game.settings.REDUCED_FX = false;
			var n = Card.foilDibujos; Card.dibujarVistaPrevia(jaws.context, Engine.resolveDeck([4112], Game.CARTAS)[0], 200, 16); out.vista = Card.foilDibujos - n; out.previo = Card._vistaPrevia;
			// ILUSTRACIONES (23-dic-2026): apagadas, Card.draw no pide ni dibuja la ilustración y no se precargan
			var pide = Game.Image.cardArt, pedidas = 0; Game.Image.cardArt = function(f) { pedidas++; return pide(f); };
			dibujar(1, false); out.arteSi = pedidas; fx.ILUSTRACIONES = false; pedidas = 0; dibujar(1, false); out.arteNo = pedidas;
			var cache = Game.Image.artCache; Game.Image.artCache = {}; out.precargaNo = Game.Image.preloadCardArt([d]); fx.ILUSTRACIONES = true; Game.Image.artCache = cache; Game.Image.cardArt = pide;
			jaws.context = base;
			out.rareza = new Card(d).rareza; return out;
		})()`);
		if (JSON.stringify(r.porRareza) !== '[0,1,1,1,1,1,1]') { anomalias++; console.log('ANOMALÍA: foil por rareza', JSON.stringify(r.porRareza)); }
		if (r.malos.length) { anomalias++; console.log('ANOMALÍA: color de foil inválido', r.malos.slice(0, 3).join(' | ')); }
		if (r.arteSi !== 1 || r.arteNo !== 0 || r.precargaNo !== 0) { anomalias++; console.log('ANOMALÍA: opción «Ilustraciones»', r.arteSi, r.arteNo, r.precargaNo); }
		if (r.pila !== 0) { anomalias++; console.log('ANOMALÍA: una carta de pila (escala fija) dibujó foil'); }
		if (JSON.stringify(r.apagado) !== '[0,0]') { anomalias++; console.log('ANOMALÍA: FX.FOIL false dibujó foil'); }
		if (JSON.stringify(r.reducido) !== '[1,1]') { anomalias++; console.log('ANOMALÍA: con REDUCED_FX el foil debe dibujarse estático'); }
		if (r.vista !== 1 || r.previo !== false || r.rareza !== 4) { anomalias++; console.log('ANOMALÍA: vista previa del foil', JSON.stringify(r)); }
	} catch (e) { anomalias++; console.log('ERROR en el foil:', e.stack); }
})();
// Cuadro de habilidad (abajo a la izquierda): muestra la HABILIDAD de la carta, nunca su nombre. Una carta sin habilidad dice "Sin habilidad"
// (el nombre solo va como título). La habilidad sobrevive a la resolución de ids del catálogo (Engine.resolveDeck) y llega a la carta del juego.
(function pruebaCuadroHabilidad() {
	try {
		// 1) el catálogo -> mazo -> Card conserva la habilidad (1433, 3232 y 4112 la tienen; la 1 no)
		const res = global('Engine.resolveDeck([1433, 3232, 4112, 1], Game.CARTAS)');
		const hab = res.map(c => c.hability);
		if (!hab[0] || !hab[1] || !hab[2] || hab[3] !== '') { anomalias++; console.log('ANOMALÍA: resolveDeck perdió la habilidad', hab); }
		const textos = global('[1433, 1].map(function(id) { var d = Engine.resolveDeck([id], Game.CARTAS)[0]; var c = new Card(d); return [c.hability, Game.abilityText(c), c.name]; })');
		if (textos[0][1] !== textos[0][0] || !textos[0][0]) { anomalias++; console.log('ANOMALÍA: abilityText de una carta con habilidad', textos[0]); }
		if (textos[1][1] !== 'Sin habilidad' || textos[1][1] === textos[1][2]) { anomalias++; console.log('ANOMALÍA: abilityText de una carta sin habilidad', textos[1]); }
		// 2) lo que dibuja el cuadro: se espía drawInfoBox con la carta seleccionada de la mano en turno
		handlers.f5();
		global('Game.settings.OPPONENT_AI = false');
		for (let i = 0; i < 3000 && !evalJuego('init && isHumanTurn() && anim === undefined'); i++) game.update();
		const visto = evalJuego(`var _self = this; (function() {
			var out = [], orig = drawInfoBox, c = turnHand()[selectedCard], old = c.hability;
			drawInfoBox = function(text, notice, extra) { out.push([text, extra && extra.head, extra && extra.dim]); };
			c.hability = ""; _self.draw();
			c.hability = "Roba una carta."; _self.draw();
			drawInfoBox = orig; c.hability = old;
			return {out: out, name: c.name};
		})()`);
		const o = visto.out.slice(-2);
		if (!o[0] || o[0][0] !== 'Sin habilidad' || o[0][0] === visto.name || o[0][1] !== visto.name || o[0][2] !== true) { anomalias++; console.log('ANOMALÍA: cuadro de una carta sin habilidad', o[0], visto.name); }
		if (!o[1] || o[1][0] !== 'Roba una carta.' || o[1][2] !== false) { anomalias++; console.log('ANOMALÍA: cuadro de una carta con habilidad', o[1]); }
	} catch (e) { anomalias++; console.log('ERROR en el cuadro de habilidad:', e.stack); }
	global('Game.settings.OPPONENT_AI = true');
	handlers.f5();
})();
// Botón "A la mano del rival" del cementerio (js/interfaz/viewer.js, acción "move" del motor): existe junto a "A la mano" y "Desterrar"; desde el cementerio
// propio regala la carta a la mano del rival (pasa a ser suya) y desde el del rival la lleva a la mano del rival; con la mano del rival llena avisa.
(function pruebaCementerioRival() {
	try {
		handlers.f5();
		global('Game.settings.OPPONENT_AI = false; Game.settings.GRAVEYARD_ACTIONS = true');
		for (let i = 0; i < 3000 && !evalJuego('init && isHumanTurn() && anim === undefined'); i++) game.update();
		const turno = game.humanTurnOwner(), rival = !turno, st = game.getState();
		const tile = global('Game.Viewer.kind = "graveyard"; Game.Viewer.owner = ' + turno + '; Game.Viewer.tile(Game.playerCardData[0], 0, true)');
		if (tile.indexOf('data-act="rivalhand"') < 0 || tile.indexOf('A la mano del rival') < 0 || tile.indexOf('data-act="hand"') < 0 || tile.indexOf('data-act="exile"') < 0) { anomalias++; console.log('ANOMALÍA: botones del cementerio', tile); }
		const habilitado = t => !/data-act="rivalhand"[^>]*disabled/.test(t);
		if (!habilitado(tile)) { anomalias++; console.log('ANOMALÍA: "A la mano del rival" desactivado con GRAVEYARD_ACTIONS en el turno de una persona'); }
		const tileRival = global('Game.Viewer.owner = ' + rival + '; Game.Viewer.tile(Game.playerCardData[0], 0, true)');
		if (!habilitado(tileRival)) { anomalias++; console.log('ANOMALÍA: "A la mano del rival" desactivado en el cementerio del rival'); }
		global('Game.settings.GRAVEYARD_ACTIONS = false');
		if (habilitado(global('Game.Viewer.owner = ' + turno + '; Game.Viewer.tile(Game.playerCardData[0], 0, true)'))) { anomalias++; console.log('ANOMALÍA: "A la mano del rival" activo sin GRAVEYARD_ACTIONS'); }
		global('Game.settings.GRAVEYARD_ACTIONS = true');
		global('Game.Viewer._render = Game.Viewer.render; Game.Viewer.render = function() {}');   // en Node no hay DOM de la lista
		const pulsa = (dueno, i) => { global('Game.Viewer.kind = "graveyard"; Game.Viewer.owner = ' + dueno);
			global('Game.Viewer.onAction({currentTarget: {getAttribute: function(k) { return k === "data-act" ? "rivalhand" : "' + i + '"; }}})'); return global('Game.Viewer.notice'); };
		// del cementerio propio a la mano del rival (regalo)
		game.moveCard(turno, 'hand', 0, turno, 'graveyard');
		const mio = game.getGraveyard(turno), manoR = () => game.getState()[rival ? 'player' : 'opponent'].hand;
		const n0 = manoR().length, carta = mio[mio.length - 1];
		pulsa(turno, mio.length - 1);
		if (manoR().length !== n0 + 1 || manoR()[manoR().length - 1] !== carta || carta.owner !== rival || mio.indexOf(carta) >= 0) { anomalias++; console.log('ANOMALÍA: del cementerio propio a la mano del rival'); }
		// del cementerio del rival a la mano del rival
		game.moveCard(rival, 'hand', 0, rival, 'graveyard');
		const suyo = game.getGraveyard(rival), c2 = suyo[suyo.length - 1], n1 = manoR().length;
		pulsa(rival, suyo.length - 1);
		if (manoR().length !== n1 + 1 || manoR()[manoR().length - 1] !== c2 || c2.owner !== rival || suyo.indexOf(c2) >= 0) { anomalias++; console.log('ANOMALÍA: del cementerio del rival a la mano del rival'); }
		// mano del rival llena: no mueve y avisa (con tope de mano: sin límite por defecto desde el 21-dic-2026)
		global('Game.MAX_HAND = 14');
		for (let k = 0; k < 30 && manoR().length < global('Game.MAX_HAND'); k++) game.moveCard(turno, 'deck', 'top', rival, 'hand');
		game.moveCard(turno, 'hand', 0, turno, 'graveyard');
		const gl = game.getGraveyard(turno).length;
		const aviso = pulsa(turno, gl - 1);
		if (game.getGraveyard(turno).length !== gl || manoR().length !== global('Game.MAX_HAND') || aviso.indexOf('llena') < 0) { anomalias++; console.log('ANOMALÍA: mano del rival llena', aviso); }
		global('Game.MAX_HAND = 0');
	} catch (e) { anomalias++; console.log('ERROR en "A la mano del rival":', e.stack); }
	global('if (Game.Viewer._render) Game.Viewer.render = Game.Viewer._render; Game.Viewer.kind = undefined; Game.Viewer.owner = undefined; Game.settings.GRAVEYARD_ACTIONS = false; Game.settings.OPPONENT_AI = true');
	handlers.f5();
})();
// SIN JUGADAS (27-nov-2026): antes de sacrificar la última carta main.js avisa «te quedarías sin jugadas» (window.confirm); si se cancela no
// pasa nada; si se acepta, el jugador pierde con motivo "moves" y el motivo se dibuja sin errores.
(function pruebaSinJugadas() {
	try {
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		const s = game.getState(); s.turn = true; s.phase = 'turn'; s.player.hand.length = 1; s.player.graveyard.length = 0;
		global('window.confirm = function(m) { window._aviso = m; return window._acepta; }; window._acepta = false; window._aviso = ""');
		evalJuego('sacrificeCard(0)');
		if (s.player.hand.length !== 1 || s.loser !== undefined || !/sin jugadas/.test(global('window._aviso'))) { anomalias++; console.log('ANOMALÍA: sin jugadas, no avisa o sacrifica al cancelar', global('window._aviso')); }
		global('window._acepta = true'); evalJuego('sacrificeCard(0)');
		if (s.loseReason !== 'moves' || s.loser !== true) { anomalias++; console.log('ANOMALÍA: sin jugadas, al aceptar no pierde por "moves"', s.loseReason); }
		for (let i = 0; i < 30; i++) { game.update(); game.draw(); }
		console.log('sin jugadas OK: avisa antes de sacrificar la última carta; si acepta, pierde ("moves")');
	} catch (e) { anomalias++; console.log('ERROR en sin jugadas:', e.stack); }
	global('delete window.confirm; delete window._aviso; delete window._acepta');
	handlers.f5();
})();
// NIVELES DE IA: una partida contra el nivel HECHICERO (búsqueda por partes en los fotogramas, ia.paso); termina sin anomalías
(function pruebaNiveles() {
	try {
		global("Game.settings.AI_OPPONENT = 'HECHICERO'");   // en pruebas el menú recorre perfiles y niveles; F1 juega por el azul
		handlers.f5();
		const ia = evalJuego('opponentAI');
		if (!ia || ia.idNivel !== 'HECHICERO') { anomalias++; console.log('ANOMALÍA: el rival no es el nivel HECHICERO', ia && ia.idNivel); }
		let fin = false, buscas = 0;
		for (let i = 0; i < 60000 && !fin; i++) {
			const s = game.getState();
			if (!evalJuego('init')) { game.update(); continue; }
			if (s.turn === true && !Engine.isOver(s) && i % 3 === 0 && handlers.f1) { try { handlers.f1(); } catch (e) { /* F1 no existe fuera de pruebas */ } }
			if (evalJuego('aiPensando')) buscas++;
			game.update(); if (i % 7 === 0) game.draw();
			fin = Engine.isOver(s);
		}
		const s = game.getState();
		if (!Engine.isOver(s) && s.turn === false) { anomalias++; console.log('ANOMALÍA: la IA de nivel no terminó la partida'); }
		else console.log('niveles OK: partida contra el nivel HECHICERO (' + s.history.length + ' acciones, búsqueda por partes en ' + buscas + ' fotogramas)');
	} catch (e) { anomalias++; console.log('ERROR en niveles:', e.stack); }
	global("Game.settings.AI_OPPONENT = 'BALANCED'");
	handlers.f5();
})();
// RENDIRSE (B3; la pregunta previa, en prueba_menu.js): el jugador azul pierde con motivo "rendicion"
// (contra la IA) y el motivo se dibuja sin errores. También: la carta bajo el cursor se amplía en el panel de detalle (LECTURA AMPLIADA) sin errores.
(function pruebaRendirse() {
	try {
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		const s = game.getState();
		// lectura ampliada: el cursor sobre una carta del tablero y de la mano
		for (let i = 0; i < 20000 && !evalJuego('canAct()'); i++) game.update();
		for (let i = 0; i < 20; i++) { game.update(); game.draw(); }
		global('Game.settings.FX.INDICADOR_LECTURA = true');
		const cx = global('jaws.width / 2'), cy = global('jaws.height / 2');
		evalJuego('hoverX = ' + cx + '; hoverY = ' + cy);   // sobre el tablero (puede estar vacío) y luego sobre una carta de la mano
		for (let i = 0; i < 5; i++) { game.update(); game.draw(); }
		const hx = global('jaws.width / 2 + Game.CARD_LENGTH * Game.handOffset(false)'), hy = global('Game.handY(0, ' + s.player.hand.length + ')');
		evalJuego('hoverX = ' + hx + '; hoverY = ' + hy);
		for (let i = 0; i < 5; i++) { game.update(); game.draw(); }
		if (!evalJuego('getHoverCard()') && s.player.hand.length > 0 && global('Game.isHandVisible(Game.PLAYER)')) { anomalias++; console.log('ANOMALÍA: lectura ampliada, no encuentra la carta de la mano bajo el cursor'); }
		evalJuego('hoverX = -1; hoverY = -1');
		evalJuego('rendirse()');
		if (s.loser !== true || s.loseReason !== 'rendicion' || !evalJuego('isGameOver()')) { anomalias++; console.log('ANOMALÍA: rendirse, no pierde por "rendicion"', s.loser, s.loseReason); }
		for (let i = 0; i < 40; i++) { game.update(); game.draw(); }   // el motivo " se rindió" se dibuja
		console.log('rendirse OK: termina la partida ("rendicion")');
	} catch (e) { anomalias++; console.log('ERROR en rendirse:', e.stack); }
	handlers.f5();
})();
// OPCIÓN D en la capa gráfica (13-nov-2026, SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE): con dos personas (sin IA rival) y la regla en 2 (chebyshev y manhattan):
// en el primer turno del 2.º jugador main.js atenúa las casillas prohibidas (restrictedCells), el clic (playCard) y soltar la carta (getDropTarget) las
// rechazan, dibujar no falla, y la jugada que hace la asistencia F1 respeta la distancia; fuera de ese turno no hay casillas atenuadas.
(function pruebaOpcionD() {
	const Game = global('Game');
	try {
		for (const metrica of ['chebyshev', 'manhattan']) {
			for (let rep = 0; rep < 3; rep++) {
				global('Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = "' + metrica + '"; Game.settings.OPPONENT_AI = false; Game.settings.SEED = ' + (700 + rep));
				handlers.f5();
				for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
				const listo = () => { for (let i = 0; i < 20000 && !evalJuego('canAct()'); i++) game.update(); return evalJuego('canAct()'); };
				if (!listo()) { anomalias++; console.log('ANOMALÍA: opción D, el juego no queda listo'); continue; }
				const s = game.getState();
				if (evalJuego('restrictedCells()').length !== 0) { anomalias++; console.log('ANOMALÍA: opción D, casillas atenuadas en el turno de quien inicia'); }
				if (handlers.f1) handlers.f1();   // la asistencia juega la 1.ª carta de quien inicia
				if (!listo()) { anomalias++; console.log('ANOMALÍA: opción D, no llega el turno del 2.º jugador'); continue; }
				if (s.board.some(c => c && c.protected)) { anomalias++; console.log('ANOMALÍA: opción D, aparece el indicador de carta protegida con FIRST_CARD_PROTECTED apagada'); }
				const r = Engine.firstCardRestriction(s), prohibidas = evalJuego('restrictedCells()');
				if (!r || prohibidas.join() !== r.forbidden.join() || prohibidas.length === 0) { anomalias++; console.log('ANOMALÍA: opción D, casillas atenuadas incorrectas', prohibidas, r && r.forbidden); continue; }
				game.draw();   // dibuja el velo sin errores
				const x = p => global('Game.cellX(' + p + ')'), y = p => global('Game.cellY(' + p + ')');
				const mal = prohibidas.find(p => evalJuego('getDropTarget(' + x(p) + ', ' + y(p) + ')') !== undefined || evalJuego('playCard(0, ' + p + ')') !== false);
				if (mal !== undefined) { anomalias++; console.log('ANOMALÍA: opción D, la interfaz acepta la casilla prohibida', mal); continue; }
				const libre = r.allowed[0], blanco = evalJuego('getDropTarget(' + x(libre) + ', ' + y(libre) + ')');
				if (!blanco || blanco.kind !== 'cell' || blanco.position !== libre) { anomalias++; console.log('ANOMALÍA: opción D, la casilla permitida no es destino de la carta', libre); continue; }
				const antes = s.history.length; handlers.f1();   // F1 elige solo casillas válidas
				const jug = s.history.filter(h => h.type === 'play');
				if (s.history.length === antes || jug.length !== 2 || Engine.cellDistance(jug[0].position, jug[1].position, 4, metrica) < 2) { anomalias++; console.log('ANOMALÍA: opción D, F1 jugó una casilla no válida', jug); continue; }
				// después de la jugada D ya no aplica; solo puede quedar el escudo de BLOQUEO EN SOLITARIO (la 1.ª carta del 2.º suele ir sola)
				const pr = Engine.placementRestriction(s), quedan = evalJuego('restrictedCells()');
				if (!listo() || Engine.firstCardRestriction(s) !== null || quedan.some(p => !pr || pr.forbidden.indexOf(p) < 0) || (pr && pr.distance.length)) { anomalias++; console.log('ANOMALÍA: opción D, las casillas siguen atenuadas después de la jugada', quedan, pr); }
			}
		}
		console.log('opción D en pantalla OK: casillas atenuadas, clic y arrastre rechazados, F1 respeta la distancia (chebyshev y manhattan)');
	} catch (e) { anomalias++; console.log('ERROR en la opción D:', e.stack); }
	global('Game.SECOND_PLAYER_FIRST_CARD_MIN_DISTANCE = 2; Game.SECOND_PLAYER_FIRST_CARD_DISTANCE_METRIC = "manhattan"; Game.settings.OPPONENT_AI = true; Game.settings.SEED = undefined');
	handlers.f5();
})();
// «Maná X2» (18-nov-2026): el evento sacrifice con doble muestra el texto sin errores
try { FX.sacrificeDouble(); for (let i = 0; i < 5; i++) { game.update(); game.draw(); } }
catch (e) { anomalias++; console.log('ERROR en «Maná X2»:', e.stack); }
// SUBASTA DE INICIO (Game.Auction en viewer.js): tras repartir se abre el recuadro de ofertas, nadie puede jugar, F1 hace la oferta del azul
// con la IA (la IA rival puja), el motor cobra al ganador y la animación termina sola; también con dos personas (azul, pasa, rojo).
(function pruebaSubasta() {
	try {
		for (const [modo, conIA] of [['cartas', true], ['cartas', false], ['mana', true], ['mana', false]]) {
			const cartas = modo === 'cartas';
			global('Game.START_AUCTION = true; Game.AUCTION_MODE = "' + modo + '"; Game.settings.OPPONENT_AI = ' + conIA); handlers.f5();
			for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
			for (let i = 0; i < 5; i++) game.update();
			if (game.getState().phase !== 'auction' || global('Game.Auction.stage') !== 'azul') { anomalias++; console.log('ANOMALÍA: subasta, no se abre el recuadro', game.getState().phase, global('Game.Auction.stage')); continue; }
			if (evalJuego('canAct()')) { anomalias++; console.log('ANOMALÍA: subasta, se puede jugar antes de pujar'); }
			// se puja después de ver la mano: el recuadro muestra la mano inicial de quien puja (y no la del otro)
			for (const [quien, side] of [['Game.PLAYER', 'player'], ['Game.OPPONENT', 'opponent']]) {
				const n = (String(global('Game.Auction.handHtml(' + quien + ')')).match(/class="mini/g) || []).length;
				if (n !== game.getState()[side].hand.length || n === 0) { anomalias++; console.log('ANOMALÍA: subasta, la mano no se muestra', quien, n); }
			}
			game.draw();
			if (cartas) {   // SUBASTA DE CARTAS: se marcan como mucho 6 cartas (boca abajo; la 7.ª no); la oferta de la IA rival sigue oculta hasta revelar
				global('for (var q = 0; q < 7; q++) Game.Auction.toggleCard(q);');
				if (global('Game.Auction.sel.length') !== 6) { anomalias++; console.log('ANOMALÍA: subasta de cartas, máximo 6', global('Game.Auction.sel.join()')); }
				global('for (var q = 2; q < 6; q++) Game.Auction.toggleCard(q);');
				if (global('Game.Auction.sel.join()') !== '0,1') { anomalias++; console.log('ANOMALÍA: subasta de cartas, selección', global('Game.Auction.sel.join()')); }
				if ((String(global('Game.Auction.handHtml(Game.PLAYER)')).match(/mini[^"]*\bsel\b/g) || []).length !== 2) { anomalias++; console.log('ANOMALÍA: subasta de cartas, las marcadas no se ven boca abajo'); }
				if (global('Game.Auction.bids.opponent') !== undefined) { anomalias++; console.log('ANOMALÍA: subasta de cartas, la oferta rival se conoce antes'); }
			}
			const manos0 = [game.getState().player.hand.length, game.getState().opponent.hand.length];
			if (conIA) { if (cartas) global('Game.Auction.submit(false)'); else handlers.f1(); }
			else {
				global('Game.Auction.submit(' + !cartas + ')');
				if (global('Game.Auction.stage') !== 'pasa') { anomalias++; console.log('ANOMALÍA: subasta con dos personas, no pasa al rojo'); continue; }
				global('Game.Auction.stage = "rojo"; Game.Auction.submit(true)');
			}
			const s = game.getState(), a = s.auction;
			if (global('Game.Auction.stage') !== 'revela' || s.phase !== 'turn' || !a) { anomalias++; console.log('ANOMALÍA: subasta, no se resolvió', global('Game.Auction.stage'), s.phase); continue; }
			if (cartas) {
				const g = Engine.side(s, a.winner), p = Engine.side(s, !a.winner);
				if (a.mode !== 'cartas' || a.player !== 2 || g.exile.length !== a.cost || p.exile.length !== 0 ||
					g.hand.length !== manos0[a.winner === Engine.PLAYER ? 0 : 1] - a.cost || p.hand.length !== manos0[a.winner === Engine.PLAYER ? 1 : 0] || g.mana !== 20 || p.mana !== 20 || s.first !== a.winner)
					{ anomalias++; console.log('ANOMALÍA: subasta de cartas, destierro, manos o maná incorrectos', a); }
			} else if (Engine.side(s, a.winner).mana !== 20 - a.cost || Engine.side(s, !a.winner).mana !== 20 || s.first !== a.winner || s.history[0].type !== 'auction') { anomalias++; console.log('ANOMALÍA: subasta, maná o inicio incorrectos', a); }
			for (let i = 0; i < 3000 && global('Game.Auction.isBusy()'); i++) { game.update(); if (i % 5 === 0) game.draw(); }
			if (global('Game.Auction.isBusy()')) { anomalias++; console.log('ANOMALÍA: subasta, la animación no termina'); continue; }
			if (s.turn === true && !evalJuego('canAct()')) { anomalias++; console.log('ANOMALÍA: subasta, el azul ganó y no puede jugar'); }
		}
		console.log('subasta de inicio OK (cartas y maná): contra la IA y entre dos personas; el ganador destierra o paga y la animación termina');
	} catch (e) { anomalias++; console.log('ERROR en la subasta:', e.stack); }
	global('Game.START_AUCTION = false; Game.AUCTION_MODE = "cartas"; Game.settings.OPPONENT_AI = true'); handlers.f5();
})();
// ¡RETORNO!: el texto sale y las cartas vuelan del Destierro a la mano sin errores; la oferta numera las cartas marcadas.
(function pruebaRetorno() {
	try {
		const s = game.getState(), c = s.player.hand[0], ev = {type: 'retorno', jugador: true, cartas: [c]};
		global('Game.FX').onEvents([ev], s);
		if (!global('Game.FX.blocking()')) { anomalias++; console.log('ANOMALÍA: retorno, no entra en la cola de efectos'); }
		for (let i = 0; i < 400; i++) { game.update(); if (i % 5 === 0) game.draw(); }
		const g = global('Game.Auction.miniHtml({ranks: [1, 2, 3, 4], mana: 2, element: 0}, "sel", "", 2)');
		if (g.indexOf('<span class="n">2</span>') < 0) { anomalias++; console.log('ANOMALÍA: retorno, la oferta no muestra el orden'); }
		console.log('retorno OK: texto y vuelo del Destierro a la mano; orden visible en la oferta');
	} catch (e) { anomalias++; console.log('ERROR en retorno:', e.stack); }
	handlers.f5();
})();
// PANTALLA VERTICAL (celular de pie): se elige sola; nada se solapa ni se sale, cada carta de la mano se encuentra bajo su punto y se dibuja sin errores.
(function pruebaVertical() {
	const W = global("window.innerWidth"), H = global("window.innerHeight"); let malos = 0;
	const falla = m => { anomalias++; malos++; console.log("ANOMALÍA: pantalla vertical, " + m); };
	try {
		for (const [w, h] of [[390, 700], [360, 640], [375, 553], [412, 860], [768, 1024]]) {
			global("window.innerWidth = " + w + "; window.innerHeight = " + h); evalJuego("resize()");
			const t = w + "x" + h + ": ", L = global("Game.CARD_LENGTH"), m = L * global("Game.HAND_CARD_SCALE") / 2;
			if (!global("Game.vertical")) { falla(t + "no se eligió"); continue; }
			const pila = s => L * s.pileScale / 2;
			for (const abajo of [true, false]) {
				const s = JSON.parse(evalJuego("JSON.stringify(getSideArea(" + abajo + "))")), u = s.hud, d = global("Game.ladoDerecho(Game.PLAYER)") === abajo ? "Game.PLAYER" : "Game.OPPONENT";
				if (u.x < 0 || u.y < 0 || u.y + u.h > h + 1) falla(t + "la placa se sale");
				if (s.deckX - pila(s) < u.x + u.w || s.pileX - pila(s) < s.deckX + pila(s)) falla(t + "las pilas se solapan");
				for (const n of [1, 7, 14]) for (const i of [0, n - 1]) {
					const p = JSON.parse(global("JSON.stringify(Game.handPos(" + d + ", " + i + ", " + n + ", false))"));
					if (p.x - m < 0 || p.x + m > w) falla(t + "la mano de " + n + " se sale");
					if (abajo ? (p.y - m < h / 2 + 2 * L || p.y + m > u.y + 1) : (p.y + m > h / 2 - 2 * L || p.y - m < u.y + u.h - 1)) falla(t + "la mano pisa el tablero o la placa");
				}
			}
			const z = JSON.parse(evalJuego("JSON.stringify(getSacrificeArea())")), sl = JSON.parse(evalJuego("JSON.stringify(getSideArea(true))"));
			if (z.x < sl.pileX + pila(sl) || z.x + z.w > w || z.y + z.h > h + 1) falla(t + "el portal se solapa o se sale");
			const n = game.getState().player.hand.length;
			for (let i = 0; i < n; i++) {
				const p = JSON.parse(global("JSON.stringify(Game.handPos(Game.PLAYER, " + i + ", " + n + ", false))"));
				const j = evalJuego("cartaEnMano(Game.PLAYER, " + (p.x - m * 0.9) + ", " + (p.y + m * 0.5) + ")");
				if (j !== i && j !== evalJuego("selectedCard")) falla(t + "bajo la carta " + i + " sale la " + j);
			}
			for (let i = 0; i < 5; i++) { game.update(); game.draw(); }
		}
	} catch (e) { anomalias++; malos++; console.log("ERROR en pantalla vertical:", e.stack); }
	global("window.innerWidth = " + W + "; window.innerHeight = " + H); evalJuego("resize()");
	if (global("Game.vertical")) falla("no vuelve a horizontal");
	if (!malos) console.log("pantalla vertical OK: 5 tamaños (manos de 1 a 14, pilas, portal, toque sobre cada carta)");
})();

// HUD «Frente a frente» (11-dic-2026): el jugador local abajo a la derecha, el rival arriba a la izquierda, el portal de Sacrificios arriba a la
// derecha sin tocar el HUD local, y el nombre de cada cinta según el modo (cpu, local, tutorial, red anfitrión e invitado, pruebas).
(function pruebaHud() {
	let n = 0, malos = 0;
	const falla = (m) => { anomalias++; malos++; console.log("ANOMALÍA: HUD, " + m); };
	const guardado = global("JSON.stringify({m: Game.modo, v: Game.vistaInvertida, ia: Game.settings.OPPONENT_AI})");
	try {
		const W = global("jaws.width"), H = global("jaws.height");
		const casos = [
			// modo, vistaInvertida, IA, nombre del azul, nombre del rojo
			["cpu", false, true, "TÚ·AZUL", "CPU·ROJO"],
			["local", false, false, "AZUL·", "ROJO·"],
			["tutorial", false, true, "TÚ·AZUL", "RIVAL·ROJO"],
			["red", false, false, "TÚ·AZUL", "ROJO·"],
			["red", true, false, "AZUL·", "TÚ·ROJO"],
			["pruebas", false, true, "TÚ·AZUL", "CPU·ROJO"],
			["pruebas", false, false, "AZUL·", "ROJO·"]
		];
		casos.forEach(c => {
			global("Game.modo = \"" + c[0] + "\"; Game.vistaInvertida = " + c[1] + "; Game.settings.OPPONENT_AI = " + c[2]);
			const azul = JSON.parse(global("JSON.stringify(Game.hudNombre(Game.PLAYER))")), rojo = JSON.parse(global("JSON.stringify(Game.hudNombre(Game.OPPONENT))"));
			if (azul.nombre + "·" + azul.letra !== c[3] || rojo.nombre + "·" + rojo.letra !== c[4]) falla(c[0] + (c[1] ? " invitado" : "") + ": cinta \"" + azul.nombre + "·" + azul.letra + "\" / \"" + rojo.nombre + "·" + rojo.letra + "\"");
			// el local (el que ve esta pantalla) va abajo a la derecha: su columna es la de la derecha (ladoDerecho)
			const hl = JSON.parse(evalJuego("JSON.stringify(getSideArea(Game.ladoDerecho(Game.duenoLocal())).hud)"));
			const hr = JSON.parse(evalJuego("JSON.stringify(getSideArea(Game.ladoDerecho(!Game.duenoLocal())).hud)"));
			const zona = JSON.parse(evalJuego("JSON.stringify(getSacrificeArea())"));
			if (!(hl.local && hl.x > W / 2 && hl.y > H / 2 && hl.x + hl.w <= W && hl.y + hl.h <= H)) falla(c[0] + ": el HUD local no está abajo a la derecha");
			if (!(!hr.local && hr.x + hr.w < W / 2 && hr.y < H / 2 && hr.x >= 0 && hr.y >= 0)) falla(c[0] + ": el HUD del rival no está arriba a la izquierda");
			if (!(zona.x > W / 2 && zona.y < H / 2 && zona.x + zona.w <= W && zona.y + zona.h < hl.y && zona.x >= hl.x - 1)) falla(c[0] + ": el portal no está arriba a la derecha sin solaparse con el HUD local");
			const sl = JSON.parse(evalJuego("JSON.stringify(getSideArea(Game.ladoDerecho(Game.duenoLocal())))")), sr = JSON.parse(evalJuego("JSON.stringify(getSideArea(Game.ladoDerecho(!Game.duenoLocal())))"));
			const L = global("Game.CARD_LENGTH"), k = L / 266;
			if (!(sl.vpX > hl.x && sl.manaX < hl.x + hl.w && sl.counterY > hl.placaY && sl.counterY < hl.placaY + hl.placaH)) falla(c[0] + ": los orbes no están dentro de la placa");
			if (!(sl.gaugeR >= 49 * k && sl.gaugeR <= 52 * k && sl.manaX - sl.gaugeR >= sl.vpX + sl.gaugeR - 2 * k)) falla(c[0] + ": radio de orbe " + sl.gaugeR + " (esperado ~50 px a 1080) o orbes superpuestos");
			// cada placa centrada en su columna lateral (entre la mano y el borde de la pantalla)
			const hand = (global("Game.handOffset(false)") + global("Game.HAND_CARD_SCALE") / 2) * L;
			if (Math.abs(hl.cx - (W / 2 + hand + L * 0.06 + W - L * 0.06) / 2) > 1.5 || Math.abs(hr.cx - (L * 0.06 + W / 2 - hand - L * 0.06) / 2) > 1.5) falla(c[0] + ": la placa no está centrada en su columna");
			if (!(hl.x >= W / 2 + hand && hr.x + hr.w <= W / 2 - hand)) falla(c[0] + ": una placa invade la mano");
			// pilas: las del local JUSTO ENCIMA de su placa (y del hueco del alma), las del rival JUSTO DEBAJO; sin solaparse entre sí ni con la placa
			const alto = (s) => L * s.pileScale / 2, bajo = (s) => L * s.pileScale * 0.46 + L * 0.075 + L * 0.04;
			if (!(sl.pileY + bajo(sl) <= hl.placaY - 2 && sl.pileY + bajo(sl) >= hl.almaTop - 8 * k)) falla(c[0] + ": las pilas del local no están justo encima de la placa (" + (sl.pileY + bajo(sl)) + " vs " + hl.placaY + ")");
			if (!(sr.deckY - alto(sr) >= hr.placaY + hr.placaH && sr.deckY - alto(sr) <= hr.placaY + hr.placaH + 16 * k)) falla(c[0] + ": las pilas del rival no están justo debajo de su placa");
			[sl, sr].forEach(s => { if (!((Math.abs(s.deckX - s.pileX) >= L * s.pileScale || s.pileY - alto(s) >= s.deckY + bajo(s) - 1) && Math.min(s.deckX, s.pileX) - alto(s) >= s.hud.x && Math.max(s.deckX, s.pileX) + alto(s) <= s.hud.x + s.hud.w)) falla(c[0] + ": las dos pilas se solapan o salen de la placa"); });
			if (c[0] !== "tutorial" && !(sl.pileScale >= 0.5 && sr.pileScale >= 0.5)) falla(c[0] + ": pilas pequeñas");
			if (!(sl.deckY - alto(sl) > zona.y + zona.h)) falla(c[0] + ": el portal se solapa con las pilas del local");
			if (!(Math.abs(zona.x + zona.w / 2 - hl.cx) < 1.5 && zona.portal >= 185 * k && zona.portal <= 192 * k)) falla(c[0] + ": portal descentrado o de tamaño " + zona.portal);
			const caja = JSON.parse(evalJuego("JSON.stringify(getInfoBoxArea())"));
			if (!(caja.top >= sr.pileBottom && sr.hud.almaTop >= 0)) falla(c[0] + ": el recuadro de información se solapa con las pilas o la placa del rival, o el alma se sale por arriba");
			// el Destierro (HTML, arriba a la derecha) no cae sobre el portal ni sobre el HUD
			const ex = JSON.parse(evalJuego("JSON.stringify(getExileArea())"));
			if (!(ex.left > W / 2 && ex.top + ex.h <= zona.y + 1)) falla(c[0] + ": el Destierro no está arriba a la derecha sobre el portal");
			n++;
		});
	} catch (e) { anomalias++; console.log("ERROR en el HUD:", e.stack); }
	const g = JSON.parse(guardado);
	global("Game.modo = " + JSON.stringify(g.m) + "; Game.vistaInvertida = " + g.v + "; Game.settings.OPPONENT_AI = " + g.ia);
	if (!malos) console.log("HUD Frente a frente OK: " + n + " casos (cpu, local, tutorial, red anfitrión e invitado, pruebas): posiciones y cinta");
})();
// HUD fase 2 (11-dic-2026, solo gráfico): sin Game.Orb; texto del rótulo por modo y turno; lado del borde encendido; mano oscurecida = la de quien espera
// (nunca en la subasta); alma de turno (solo sobre la placa de quien juega, ambos lados, quieta con REDUCED_FX); el rótulo dura 1,2 s y no cambia canAct.
(function pruebaHudTurno() {
	let malos = 0;
	const falla = (m) => { anomalias++; malos++; console.log("ANOMALÍA: HUD turno, " + m); };
	const guardado = global("JSON.stringify({m: Game.modo, v: Game.vistaInvertida, ia: Game.settings.OPPONENT_AI})");
	try {
		if (global("typeof Game.Orb") !== "undefined") falla("Game.Orb sigue existiendo");
		// 1) texto del rótulo y lado del borde: modo, vista invertida, IA, [azul, rojo], lado del borde del azul
		[["cpu", false, true, "TU TURNO", "TURNO DEL RIVAL"], ["local", false, false, "TURNO DE AZUL", "TURNO DE ROJO"],
		 ["tutorial", false, true, "TU TURNO", "TURNO DEL RIVAL"], ["red", false, false, "TU TURNO", "TURNO DEL RIVAL"],
		 ["red", true, false, "TURNO DEL RIVAL", "TU TURNO"], ["pruebas", false, true, "TU TURNO", "TURNO DEL RIVAL"],
		 ["pruebas", false, false, "TURNO DE AZUL", "TURNO DE ROJO"]].forEach(c => {
			global("Game.modo = \"" + c[0] + "\"; Game.vistaInvertida = " + c[1] + "; Game.settings.OPPONENT_AI = " + c[2]);
			const t = [global("Game.textoTurno(Game.PLAYER)"), global("Game.textoTurno(Game.OPPONENT)")];
			if (t[0] !== c[3] || t[1] !== c[4]) falla(c[0] + (c[1] ? " invitado" : "") + ": rótulo \"" + t.join("\" / \"") + "\"");
			const local = global("Game.duenoLocal()"), lado = [global("Game.Hud.ladoBorde(" + local + ")"), global("Game.Hud.ladoBorde(" + !local + ")")];
			if (lado[0] !== "derecha" || lado[1] !== "izquierda") falla(c[0] + (c[1] ? " invitado" : "") + ": borde " + lado.join("/") + " (tu turno = derecha)");
			// 2) el medallón de luz de inicio se eliminó (12-dic-2026): ni la función ni su opción
			if (global("typeof Game.FX.medallonEsquina") !== "undefined" || global("typeof Game.FX.drawIndicadorLectura") !== "undefined" || global("'LUZ_INICIO' in Game.settings.FX")) falla("el medallón de luz de inicio sigue existiendo");
		});
		// 3) rótulo y mano oscurecida con una partida real: mismo PC, sin IA, hasta el primer turno
		global("Game.modo = \"pruebas\"; Game.vistaInvertida = false; Game.settings.OPPONENT_AI = false; Game.settings.REDUCED_FX = false");
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego("init"); i++) game.update();
		if (!evalJuego("turnoActivo()")) falla("no hay turno activo tras el reparto");
		game.update();
		let est = game.estadoTurnoHud(), turno = game.getState().turn;
		if (!est.rotulo || est.rotulo.texto !== (turno ? "TURNO DE AZUL" : "TURNO DE ROJO") || est.rotulo.owner !== turno) falla("no sale el rótulo del primer turno");
		// dura 1,2 s: aparece (0,2 s), se mantiene y se va; y no cambia canAct
		const a = evalJuego("canAct()"), tick = global("jaws.game_loop.tick_duration") || 16;
		let ms = tick;
		while (game.estadoTurnoHud().rotulo && ms < 3000) { if (evalJuego("canAct()") !== a) { falla("el rótulo cambió canAct"); break; } game.update(); ms += tick; }
		if (Math.abs(ms - 1200) > 2 * tick) falla("el rótulo duró " + ms + " ms (esperado 1200)");
		const al = [0, 100, 500, 1050, 1200].map(t => global("Game.Hud.rotuloAlfa(" + t + ")"));
		if (JSON.stringify(al) !== "[0,0.5,1,0.5,0]") falla("curva del rótulo " + JSON.stringify(al));
		// la mano oscurecida es la del que espera, tras la transición de 250 ms
		for (let i = 0; i < 40; i++) game.update();
		est = game.estadoTurnoHud();
		const quien = turno ? "o" : "p", otro = turno ? "p" : "o";
		if (!(est.oscuro[quien] > 0.5 && est.oscuro[otro] === 0)) falla("mano oscurecida " + JSON.stringify(est.oscuro) + " en el turno " + (turno ? "azul" : "rojo"));
		// en la subasta ninguna; terminada la partida tampoco
		const fase = evalJuego("state.phase");
		evalJuego("state.phase = 'auction'");
		if (evalJuego("oscuroObjetivo(true) + oscuroObjetivo(false)") !== 0 || evalJuego("turnoActivo()")) falla("hay mano oscurecida o turno activo durante la subasta");
		evalJuego("state.phase = " + JSON.stringify(fase));
		// 4) alma de turno: solo sobre la placa de quien juega (en ambos turnos), centrada y por encima del bloque de la placa; se funde entre placas
		const dueno = (t) => t ? "Game.PLAYER" : "Game.OPPONENT";
		[turno, !turno].forEach(t => {
			evalJuego("state.turn = " + t);
			for (let i = 0; i < 40; i++) game.update();
			const e = game.estadoTurnoHud();
			if (!(e.alma[t ? "p" : "o"] === 1 && e.alma[t ? "o" : "p"] === 0)) falla("alma " + JSON.stringify(e.alma) + " en el turno " + (t ? "azul" : "rojo"));
			global("Game.Hud.almaDibujos = 0");
			game.draw();
			const hud = JSON.parse(evalJuego("JSON.stringify(getSideArea(Game.ladoDerecho(" + dueno(t) + ")).hud)")), u = JSON.parse(global("JSON.stringify(Game.Hud.almaUltima)"));
			const arriba = hud.local ? hud.placaY : hud.cintaY;   // local: encima de su placa; rival: entre su cinta (borde exterior) y el borde de la pantalla
			if (global("Game.Hud.almaDibujos") !== 1) falla("se dibujaron " + global("Game.Hud.almaDibujos") + " almas en el turno " + (t ? "azul" : "rojo") + " (esperada 1)");
			else if (!(Math.abs(u.x - hud.cx) < 1.5 && u.y < arriba && u.y > arriba - 62 * hud.k && u.y - 40 * hud.k >= 0 && u.alfa === 1)) falla("alma mal situada " + JSON.stringify(u) + " para " + JSON.stringify({cx: hud.cx, arriba: arriba}));
		});
		evalJuego("state.turn = " + turno);   // el alma estaba en la placa del otro: a los ~100 ms ambas se ven a medias
		for (let i = 0; i < Math.max(1, Math.round(100 / tick)); i++) game.update();
		const mid = game.estadoTurnoHud().alma;
		if (!(mid.p > 0 && mid.p < 1 && mid.o > 0 && mid.o < 1)) falla("el alma no se desvanece entre placas: " + JSON.stringify(mid));
		evalJuego("state.turn = " + turno);
		for (let i = 0; i < 40; i++) game.update();
		// con REDUCED_FX la forma queda quieta; sin él se mueve
		global("Game.settings.REDUCED_FX = true");
		if (JSON.stringify(global("Game.Hud.almaForma(0.1)")) !== JSON.stringify(global("Game.Hud.almaForma(0.9)")) || global("Game.Hud.almaForma(0.9).dy") !== 0) falla("el alma se mueve con REDUCED_FX");
		global("Game.settings.REDUCED_FX = false");
		if (JSON.stringify(global("Game.Hud.almaForma(0.1)")) === JSON.stringify(global("Game.Hud.almaForma(0.9)"))) falla("el alma está quieta sin REDUCED_FX");
		// REDUCED_FX: brillo fijo, sin pulso
		global("Game.settings.REDUCED_FX = true");
		if (global("Game.Hud.pulso()") !== 0.6) falla("con REDUCED_FX el brillo debe ser fijo");
		global("Game.settings.REDUCED_FX = false");
		const p = global("Game.Hud.pulso()");
		if (!(p >= 0.35 && p <= 0.85)) falla("pulso fuera de 0,35-0,85: " + p);
		game.update(); game.draw();   // el dibujo completo con la luz, el borde, la mano oscurecida y el rótulo no lanza
		game.depurarRotulo(true, 500); game.draw(); game.depurarRotulo();
	} catch (e) { anomalias++; malos++; console.log("ERROR en el HUD de turno:", e.stack); }
	const g = JSON.parse(guardado);
	global("Game.modo = " + JSON.stringify(g.m) + "; Game.vistaInvertida = " + g.v + "; Game.settings.OPPONENT_AI = " + g.ia + "; Game.settings.REDUCED_FX = false");
	handlers.f5();
	if (!malos) console.log("HUD turno OK: sin Game.Orb ni medallón, rótulo por modo/turno (1,2 s, sin tocar canAct), borde, mano oscurecida, alma de turno (una, sobre la placa de quien juega, con fundido; quieta con REDUCED_FX)");
})();
// AVISO DE MANÁ (12-dic-2026): una persona que coloca una carta que la deja sin maná recibe el aviso; solo repetir la jugada la hace
(function pruebaAvisoMana() {
	let malos = 0;
	const falla = (m) => { anomalias++; malos++; console.log("ANOMALÍA: aviso de maná, " + m); };
	const guardado = global("JSON.stringify({m: Game.modo, ia: Game.settings.OPPONENT_AI})");
	const reparte = () => { handlers.f5(); for (let i = 0; i < 3000 && !evalJuego("canAct()"); i++) game.update(); };
	const pasa = (ms) => { const tick = global("jaws.game_loop.tick_duration") || 16; for (let t = 0; t < ms; t += tick) game.update(); };
	const cartas = () => evalJuego("state.board.filter(function(c) { return c !== undefined; }).length");
	const jugar = () => evalJuego("jugarCarta(0, restrictedCells().indexOf(5) < 0 ? 5 : 10)");
	const pobre = () => evalJuego("selectedCard = 0, side(state.turn).mana = turnHand()[0].mana");
	try {
		if (global("Game.settings.HELP_MANA && Game.settings.HELP_MANA_AVISO && Game.helpNames.HELP_MANA_AVISO !== undefined") !== true) falla("las ayudas de maná no vienen encendidas o no están en el menú");
		global("Game.modo = \"pruebas\"; Game.settings.OPPONENT_AI = false");
		reparte(); pobre();
		if (jugar() !== false || cartas() !== 0 || !evalJuego("avisoManaVigente()")) falla("la primera vez debía avisar sin jugar");
		game.draw();
		if (jugar() !== false || cartas() !== 0) falla("un doble clic inmediato no debe confirmar");
		pasa(600); evalJuego("selectedCard = 1"); pasa(50);
		if (evalJuego("avisoMana") !== undefined) falla("elegir otra carta debía quitar el aviso");
		evalJuego("selectedCard = 0"); jugar(); pasa(6200);
		if (evalJuego("avisoMana") !== undefined) falla("el aviso debía irse solo");
		jugar(); pasa(600);
		if (jugar() !== true || evalJuego("isGameOver()") !== true) falla("repetir la jugada debía hacerla (y perder)");
		reparte();   // con maná de sobra no hay aviso; con la ayuda apagada tampoco
		if (jugar() !== true || evalJuego("avisoMana") !== undefined) falla("avisó con maná de sobra");
		global("Game.settings.HELP_MANA_AVISO = false");
		reparte(); pobre();
		if (jugar() !== true) falla("con HELP_MANA_AVISO apagada no debía avisar");
	} catch (e) { anomalias++; malos++; console.log("ERROR en el aviso de maná:", e.stack); }
	global("Game.settings.HELP_MANA_AVISO = true");
	const g = JSON.parse(guardado);
	global("Game.modo = " + JSON.stringify(g.m) + "; Game.settings.OPPONENT_AI = " + g.ia);
	handlers.f5();
	if (!malos) console.log("Aviso de maná OK: avisa antes de perder, repetir confirma, se quita solo");
})();
// FASE 2 DE «BONOS Y COMBOS» (15-dic-2026, solo gráfico): textos nuevos (forja e imagen, ancho en horizontal y vertical), multiplicador ×2 / ×3 en la suma
// (con 1 y varios bonos, maná final exacto, sonido grave, REDUCED_FX fijo), aura y contador de RACHA, brillo de RESILIENCIA y una partida completa con todo encendido.
(function pruebaFase2() {
	let malos = 0;
	const falla = m => { anomalias++; malos++; console.log('ANOMALÍA: fase 2 de bonos, ' + m); };
	const J = global('jaws'), cxOriginal = J.context, G = global('Game');
	const W0 = global('window.innerWidth'), H0 = global('window.innerHeight');
	// contexto de grabación: anota cada texto dibujado (con su fuente y el desplazamiento acumulado de translate); measureText = 0,62 de la altura por letra
	const grabar = () => {
		const reg = {font: '', textos: []}; let tx = 0, ty = 0; const pila = [];
		const tam = () => { const m = /(\d+(?:\.\d+)?)px/.exec(reg.font); return m ? +m[1] : 10; };
		const cx = new Proxy(cxOriginal, {
			get(t, k) {
				if (k === 'measureText') return s => ({width: String(s).length * tam() * 0.62});
				if (k === 'fillText' || k === 'strokeText') return (s, x, y) => { reg.textos.push({s: String(s), x: x + tx, y: y + ty, tam: tam()}); };
				if (k === 'save') return () => { pila.push([tx, ty]); };
				if (k === 'restore') return () => { const p = pila.pop(); if (p) { tx = p[0]; ty = p[1]; } };
				if (k === 'translate') return (x, y) => { tx += x; ty += y; };
				if (k === 'font') return reg.font;
				return t[k];
			},
			set(t, k, v) { if (k === 'font') reg.font = v; return true; }
		});
		return {reg, cx};
	};
	const esperado = {PRIMER_GOLPE: '¡PRIMER GOLPE!', TRIADA: '¡TRÍADA!', VINCULO: '¡VÍNCULO!', ASEDIO: '¡ASEDIO!',
		RACHA: '¡RACHA!', UMBRAL: '¡UMBRAL!', RESILIENCIA: '¡RESILIENCIA!', ULTRA: '¡ULTRA!'};
	const palabra = t => t.replace(/[¡!]/g, '').toUpperCase();
	const sonidos = () => { global('var _reg2 = []; var _p2 = Game.Sound.play, _l2 = Game.Sound.later; Game.Sound.play = function(k, s, r) { _reg2.push([k, s, r]); }; Game.Sound.later = function(k, ms, s, r) { _reg2.push([k, s, r, ms]); };'); };
	const sonidosFin = () => { const r = global('_reg2'); global('Game.Sound.play = _p2; Game.Sound.later = _l2;'); return r; };
	const guardado = global('JSON.stringify({ia: Game.settings.OPPONENT_AI, st: Game.settings.FX.TEXT_STYLE})');
	try {
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		global('Game.settings.OPPONENT_AI = false; Game.settings.REDUCED_FX = false');
		const st = game.getState();
		// 1) textos, colores, intensidad y sonido propios (sin el de reserva MANA_GAIN); colores distintos entre sí y de los bonos anteriores
		const nuevos = Object.keys(esperado), colores = [];
		for (const t of nuevos) {
			const b = {tipo: t}, c = G.BONUS_COLOR[t], clave = G.Sound.bonusSoundKey(b);
			if (G.bonusText(b) !== esperado[t]) falla('texto de ' + t + ': ' + G.bonusText(b));
			if (!/^\d+,\d+,\d+$/.test(c || '') || !(G.bonusTier(b) >= 1 && G.bonusTier(b) <= 3)) falla('color o intensidad de ' + t);
			if (!clave || clave === 'MANA_GAIN') falla('sin sonido existente asignado a ' + t);
			colores.push(c);
		}
		const viejos = ['PLUS', 'SUPER', 'COMBO', 'DOMINIO', 'HUMILLACION', 'NEXO', 'FURIA', 'EXHUMAR', 'OFRENDA', 'TEMPLANZA', 'ELEMENTAL'].map(t => G.BONUS_COLOR[t]);
		if (new Set(colores).size !== colores.length || colores.some(c => viejos.includes(c))) falla('colores repetidos entre bonos');
		if (G.bonusRarity({tipo: 'TRIADA', cantidad: 1}) !== 0 || G.bonusRarity({tipo: 'TRIADA', cantidad: 2}) !== 1 || G.bonusRarity({tipo: 'ASEDIO', cantidad: 2}) !== 1 || G.bonusRarity({tipo: 'RACHA', nivel: 2, cantidad: 1}) !== 0)
			falla('rareza de los bonos nuevos');
		// 2) cada texto se dibuja (forja e imagen) sin pasar del ancho del tablero (3,9 largos de carta) y la cola termina; también en pantalla vertical
		const anchos = [];
		for (const [w, h] of [[W0, H0], [390, 700]]) {
			global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			const L = global('Game.CARD_LENGTH'), tope = Math.min(L * 3.9, global('Game.vertical') ? global('Game.anchoUtil()') : 1e9) + 0.5;
			for (const estilo of ['forja', 'imagen']) {
				global('Game.settings.FX.TEXT_STYLE = ' + JSON.stringify(estilo));
				for (const t of nuevos) {
					FX.clear();
					const g = grabar(); J.context = g.cx;
					FX.onEvents([{type: 'bonus', tipo: t, jugador: true, cantidad: 2, origen: [0, 5, 10], cartas: [0, 5, 10], nivel: 3, mana: 30}], st);
					let visto = 0, ancho = 0;
					for (let i = 0; i < 700 && (FX.pendingMana(true) || FX.debug().banners); i++) {
						game.update(); g.reg.textos.length = 0; game.draw();
						for (const x of g.reg.textos) if (x.s === (estilo === 'forja' ? palabra(esperado[t]) : esperado[t])) { visto++; ancho = Math.max(ancho, x.s.length * x.tam * 0.62); }
					}
					J.context = cxOriginal;
					if (!visto && !(estilo === 'imagen' && t === 'ULTRA')) falla(t + ' no se dibujó (' + estilo + ')');
					if (ancho > tope) falla(t + ' se sale del ancho (' + estilo + '): ' + ancho.toFixed(0) + ' > ' + tope.toFixed(0) + (global('Game.vertical') ? ' (vertical)' : ''));
					if (FX.pendingMana(true)) falla('maná pendiente colgado con ' + t);
					if (t === 'RESILIENCIA') anchos.push(estilo + (global('Game.vertical') ? '-vertical' : '') + ' ' + Math.round(ancho) + '/' + Math.round(tope));
				}
			}
		}
		global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		global('Game.settings.FX.TEXT_STYLE = ' + JSON.stringify(JSON.parse(guardado).st));
		// 2b) ¡PRIMER GOLPE! (daño, no maná): su texto sale una vez, con su sonido y antes que los bonos de maná, nunca dos textos a la vez
		FX.clear(); sonidos();
		{
			const g = grabar(), vistos = []; J.context = g.cx;
			FX.onEvents([{type: 'primerGolpe', jugador: true, danio: 1, posiciones: [0, 5, 10]}, {type: 'bonus', tipo: 'PLUS', jugador: true, cantidad: 1, origen: [0, 5, 10], cartas: [0, 5, 10], mana: 30}], st);
			for (let i = 0; i < 900 && (i < 120 || FX.pendingMana(true) || FX.debug().banners); i++) {
				game.update(); g.reg.textos.length = 0; game.draw();
				const hay = ['PRIMER GOLPE', 'PLUS'].filter(p => g.reg.textos.some(x => x.s === p));
				if (hay.length > 1) falla('¡PRIMER GOLPE! y ¡PLUS! a la vez');
				if (hay.length && vistos[vistos.length - 1] !== hay[0]) vistos.push(hay[0]);
			}
			J.context = cxOriginal;
			if (vistos.join() !== 'PRIMER GOLPE,PLUS') falla('¡PRIMER GOLPE!: textos ' + vistos.join('>'));
			if (sonidosFin().filter(r => r[0] === 'PRIMER_GOLPE').length !== 1) falla('¡PRIMER GOLPE! sin su sonido');
		}
		// 3) multiplicador: ×2 con un solo bono y ×3 con varios; el maná del orbe sube EXACTAMENTE el total, de una vez y después del «×N»
		const bon = (tipo, cantidad) => ({type: 'bonus', tipo, jugador: true, cantidad, origen: [0, 5, 10], cartas: [0, 5, 10], mana: 20});
		const casos = [
			{nombre: '1 bono ×2', evs: [bon('PLUS', 2), {type: 'multiplicador', jugador: true, tipos: ['RESILIENCIA'], base: 2, multiplicador: 2, total: 4, extra: 2, mana: 24}],
				base: 2, total: 4, factor: 2, textos: ['RESILIENCIA']},
			{nombre: '3 bonos ×3', evs: [bon('SUPER', 1), bon('NEXO', 1), bon('PLUS', 2), {type: 'multiplicador', jugador: true, tipos: ['RESILIENCIA', 'ULTRA'], base: 4, multiplicador: 3, total: 12, extra: 8, mana: 30}],
				base: 4, total: 12, factor: 3, textos: ['RESILIENCIA', 'ULTRA']},
			{nombre: '2 bonos ×2 ULTRA', evs: [bon('TRIADA', 1), bon('VINCULO', 1), {type: 'multiplicador', jugador: true, tipos: ['ULTRA'], base: 2, multiplicador: 2, total: 4, extra: 2, mana: 24}],
				base: 2, total: 4, factor: 2, textos: ['ULTRA']}];
		const notas = [];
		for (const reducido of [false, true]) for (const c of casos) {
			global('Game.settings.REDUCED_FX = ' + reducido);
			FX.clear(); sonidos();
			const g = grabar(); J.context = g.cx;
			FX.onEvents(c.evs.map(e => Object.assign({}, e)), st);
			const t0 = FX.pendingMana(true), n = c.nombre + (reducido ? ' (reducido)' : '');
			if (t0 !== c.total) falla(n + ': pendiente inicial ' + t0 + ' (esperado ' + c.total + ')');
			let prev = t0; const bajadas = [], mostrados = [], tamX = new Set(), orden = []; let frameDoble = -1, factorVisto = 0, dosTextos = 0;
			for (let i = 0; i < 9000; i++) {
				game.update(); g.reg.textos.length = 0; game.draw();
				const p = FX.pendingMana(true), d = FX.debug();
				if (p > prev) falla(n + ': el maná pendiente sube (' + prev + ' → ' + p + ')');
				if (p < prev) bajadas.push([prev - p, i]);
				prev = p;
				if (d.counter) {
					if (mostrados[mostrados.length - 1] !== d.counter.shown) mostrados.push(d.counter.shown);
					if (d.counter.mult) factorVisto = d.counter.mult;
					if (frameDoble < 0 && d.counter.mult && d.counter.shown === c.total && d.counter.total === c.total) frameDoble = i;
				}
				const pals = new Set();
				for (const x of g.reg.textos) {
					if (x.s === '×' + c.factor) tamX.add(Math.round(x.tam));
					for (const t of ['RESILIENCIA', 'ULTRA', 'TRIADA', 'VINCULO', 'SUPER', 'NEXO', 'PLUS']) if (x.s === t) { pals.add(t); if (orden[orden.length - 1] !== t) orden.push(t); }
				}
				if (pals.size > 1) dosTextos++;
				if (!p && !d.banners && !d.counter) break;
			}
			J.context = cxOriginal;
			const reg = sonidosFin();
			if (prev !== 0) falla(n + ': el maná pendiente no termina (' + prev + ')');
			if (bajadas.length !== 1 || bajadas[0][0] !== c.total) falla(n + ': el orbe debía subir ' + c.total + ' de una vez: ' + JSON.stringify(bajadas));
			if (frameDoble < 0 || (bajadas[0] && bajadas[0][1] < frameDoble)) falla(n + ': el orbe subió antes de que el número se doblara');
			if (mostrados.indexOf(c.base) < 0 || mostrados[mostrados.length - 1] !== c.total || mostrados.some(v => v > c.base && v < c.total)) falla(n + ': el contador no pasa de la base al total: ' + mostrados.join('>'));
			if (factorVisto !== c.factor || !tamX.size) falla(n + ': el «×' + c.factor + '» no se vio (factor ' + factorVisto + ')');
			if (reducido && tamX.size !== 1) falla(n + ': el «×N» no está fijo con REDUCED_FX (' + [...tamX].join() + ')');
			if (!reducido && tamX.size < 2) falla(n + ': el «×N» no golpea (tamaño fijo)');
			if (dosTextos) falla(n + ': dos textos de bono a la vez en ' + dosTextos + ' cuadros');
			const idx = c.textos.map(t => orden.indexOf(t));
			if (idx.some((v, k) => v < 0 || (k && v <= idx[k - 1]))) falla(n + ': textos del multiplicador ' + orden.join('>'));
			const claves = reg.map(r => r[0].replace(/_[12]$/, '')), dobla = claves.indexOf('MULTIPLICA');
			if (dobla < claves.indexOf('TALLY_TOTAL') || claves.indexOf('TALLY_TOTAL') < 0 || claves.lastIndexOf('MANA_FLY') < dobla) falla(n + ': falta el sonido grave del número que se dobla antes de volar');
			notas.push(c.factor + '/' + c.total);
		}
		global('Game.settings.REDUCED_FX = false');
		// 4) HUD: aura y contador de RACHA, destello al romperse; brillo de RESILIENCIA en los orbes (horizontal y vertical)
		const Hud = global('Game.Hud'), Ga = global('Game.Gauge');
		for (const [w, h] of [[W0, H0], [390, 700]]) {
			global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			const W = global('window.innerWidth'), H = global('window.innerHeight');
			for (const local of [true, false]) {
				const a = Hud.area(local), banda = [a.cintaY + 0.2 * a.cintaH, a.cintaY + 0.8 * a.cintaH];
				for (const reducido of [false, true]) {
					global('Game.settings.REDUCED_FX = ' + reducido);
					for (const nivel of [2, 5]) {
						const g = grabar(); J.context = g.cx;
						Hud.rachaDibujos = 0; Hud.dibujarRacha(a, nivel, null); J.context = cxOriginal;
						const u = Hud.rachaUltima, car = g.reg.textos.filter(x => x.s.length === 1 && x.y > a.y - 40 * a.k);
						if (Hud.rachaDibujos !== 1 || u.nivel !== nivel || !u.contador || !(u.alfa > 0.3)) falla('aura de racha nivel ' + nivel + ' ' + JSON.stringify(u));
						const xs = car.map(x => x.x), ys = car.map(x => x.y);
						if (car.length < 8 || Math.min(...xs) < a.x || Math.max(...xs) > a.x + a.w || Math.min(...ys) < 0 || Math.max(...ys) > H || Math.max(...xs) > W) falla('contador de racha fuera del HUD o de la pantalla (' + (global('Game.vertical') ? 'vertical' : 'horizontal') + ', ' + (local ? 'local' : 'rival') + ')');
						if (ys.length && ys[0] > banda[0] && ys[0] < banda[1]) falla('el contador de racha tapa el nombre');
					}
					if (reducido) {   // fijo: sin pulso ni destello aunque se acabe de romper
						Hud.dibujarRacha(a, 4, {t: 0, nivel: 4}); const u1 = Hud.rachaUltima.alfa; Hud.dibujarRacha(a, 4, null);
						if (Hud.rachaUltima.destello !== 0 || Hud.rachaUltima.alfa !== u1) falla('racha con REDUCED_FX no está fija');
						Hud.rachaDibujos = 0; Hud.dibujarRacha(a, 0, {t: 100, nivel: 4}); if (Hud.rachaDibujos !== 0) falla('destello de racha rota con REDUCED_FX');
					}
				}
				global('Game.settings.REDUCED_FX = false');
				Hud.rachaDibujos = 0; Hud.dibujarRacha(a, 0, {t: 100, nivel: 4});
				if (Hud.rachaDibujos !== 1 || !(Hud.rachaUltima.destello > 0.5) || Hud.rachaUltima.contador) falla('destello al romperse la racha');
				Hud.rachaDibujos = 0; Hud.dibujarRacha(a, 0, {t: 700, nivel: 4}); Hud.dibujarRacha(a, 1, null); Hud.dibujarRacha(a, 0, null);
				if (Hud.rachaDibujos !== 0) falla('el aura no se apaga');
			}
		}
		global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		// RESILIENCIA: brillo en los dos orbes del jugador que la tiene (y no en los del otro); por debajo del latido de vida baja; fijo con REDUCED_FX
		handlers.f5();
		for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		global('Game.BONUS_RESILIENCIA = true; Game.BONUS_RACHA = true; Game.settings.OPPONENT_AI = false');
		evalJuego('state.opponent.damage = 16');   // vida del azul = 4 (<= 5)
		evalJuego('state.player.racha = 3');
		Ga.resilienciaDibujos = 0; Hud.rachaDibujos = 0;
		game.update(); game.draw();
		if (Ga.resilienciaDibujos !== 2 || !/^p-/.test(Ga.resilienciaUltima.key) && !/^o-/.test(Ga.resilienciaUltima.key)) falla('brillo de resiliencia: ' + Ga.resilienciaDibujos + ' orbes (esperados 2, los del azul)');
		if (Hud.rachaDibujos !== 1 || Hud.rachaUltima.nivel !== 3) falla('aura de racha en el dibujo completo: ' + Hud.rachaDibujos);
		evalJuego('handleEvents([{type: "rachaRota", jugador: true, nivel: 3}]); state.player.racha = 0');
		Hud.rachaDibujos = 0; game.draw();
		if (Hud.rachaDibujos !== 1 || Hud.rachaUltima.contador || !(Hud.rachaUltima.destello > 0)) falla('el destello de racha rota no sale en el dibujo completo');
		global('Game.settings.REDUCED_FX = true');
		Ga.draw('t-life', 100, 100, 50, 3, 0.15, 'life', 'Vida', {resiliencia: true}); const a1 = Ga.resilienciaUltima.alfa;
		Ga.draw('t-life', 100, 100, 50, 3, 0.15, 'life', 'Vida', {resiliencia: true});
		if (Ga.resilienciaUltima.alfa !== a1) falla('el brillo de resiliencia no es fijo con REDUCED_FX');
		global('Game.settings.REDUCED_FX = false');
		const n0 = Ga.resilienciaDibujos; Ga.draw('t-mana', 100, 100, 50, 10, 0.5, 'mana', 'Maná', {heartbeat: false}); if (Ga.resilienciaDibujos !== n0) falla('brillo de resiliencia sin pedirlo');
		global('Game.BONUS_RESILIENCIA = undefined; Game.BONUS_RACHA = undefined'); global('delete Game.BONUS_RESILIENCIA; delete Game.BONUS_RACHA');
		console.log('fase 2 bonos OK (textos ' + nuevos.length + ' en forja e imagen, RESILIENCIA ' + anchos.join(', ') + '; multiplicador ' + notas.join(' ') + ' de ×factor/total; aura de racha, brillo de resiliencia)');
	} catch (e) { anomalias++; malos++; console.log('ERROR en la fase 2 de bonos:', e.stack); }
	J.context = cxOriginal;
	global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
	const gd = JSON.parse(guardado);
	global('Game.settings.OPPONENT_AI = ' + gd.ia + '; Game.settings.REDUCED_FX = false; Game.settings.FX.TEXT_STYLE = ' + JSON.stringify(gd.st));
	handlers.f5();
})();
// Partida completa con TODOS los bonos nuevos encendidos (el multiplicador y la racha salen a menudo con umbrales bajos): por cada acción, el maná que la capa gráfica
// deja pendiente de llegar al orbe es EXACTAMENTE el de sus bonos (+ el extra del multiplicador); al final no queda nada pendiente y ninguna jugada lanza.
(function pruebaTodosLosBonosNuevos() {
	const falla = m => { anomalias++; console.log('ANOMALÍA: partida con los bonos nuevos, ' + m); };
	const nuevos = ['TRIADA', 'VINCULO', 'ASEDIO', 'RACHA', 'UMBRAL', 'RESILIENCIA', 'ULTRA'];
	const extra = {ASEDIO_BORDES: true, RESILIENCIA_MODO: '"relativo"', RESILIENCIA_DIFERENCIA: 1, ULTRA_TIPOS: 2, UMBRAL_MIN: 2};
	const onOriginal = FX.onEvents, cuenta = {};
	try {
		global(nuevos.map(n => 'Game.BONUS_' + n + ' = true').join('; ') + '; ' + Object.keys(extra).map(k => 'Game.' + k + ' = ' + extra[k]).join('; ') + '; Game.settings.OPPONENT_AI = true');
		FX.onEvents = function(ev) {
			const antes = {true: FX.pendingMana(true), false: FX.pendingMana(false)}, esp = {true: 0, false: 0};
			for (const e of ev) {
				if (e.type === 'bonus') { esp[e.jugador] += e.cantidad; cuenta[e.tipo] = (cuenta[e.tipo] || 0) + 1; }
				else if (e.type === 'multiplicador') {
					esp[e.jugador] += e.extra; cuenta.multiplicador = (cuenta.multiplicador || 0) + 1;
					if (e.total !== e.base * e.multiplicador || e.extra !== e.total - e.base) falla('multiplicador incoherente ' + JSON.stringify(e));
				} else if (e.type === 'racha' || e.type === 'rachaRota') cuenta[e.type] = (cuenta[e.type] || 0) + 1;
			}
			const r = onOriginal.apply(this, arguments);
			for (const o of [true, false]) if (FX.pendingMana(o) - antes[o] !== esp[o]) falla('pendiente +' + (FX.pendingMana(o) - antes[o]) + ' en vez de +' + esp[o] + ' (' + o + ')');
			return r;
		};
		handlers.f5();
		let ticks = 0;
		for (; ticks < 600000; ticks++) {
			game.update();
			if (ticks % 5 === 0) game.draw();
			const s = game.getState();
			if (ticks % 3 === 0 && s.turn === true && handlers.f1) handlers.f1();
			if (s.phase === 'over') break;
		}
		for (let q = 0; q < 3000 && (q < 400 || FX.pendingMana(true) || FX.pendingMana(false)); q++) game.update();
		if (game.getState().phase !== 'over') falla('la partida no terminó');
		if (FX.pendingMana(true) || FX.pendingMana(false)) falla('maná pendiente al terminar');
		console.log('partida con todos los bonos nuevos OK (' + ticks + ' ticks): ' + Object.keys(cuenta).sort().map(k => k + ' ' + cuenta[k]).join(', '));
	} catch (e) { anomalias++; console.log('ERROR en la partida con los bonos nuevos:', e.stack); }
	FX.onEvents = onOriginal;
	global(nuevos.map(n => 'delete Game.BONUS_' + n).join('; ') + '; ' + Object.keys(extra).map(k => 'delete Game.' + k).join('; '));
	handlers.f5();
})();
let bonosVistos = 0, exhumaciones = 0;
// Acciones de maná de la IA RIVAL (js/juego/main.js, camino real de su turno: el jugador usa F1 solo en su turno): eventos "bonus" EXHUMAR del rival.
const rival = {exhumaciones: 0};
const onEventsOriginal = FX.onEvents;
FX.onEvents = function(ev) {
	for (const e of ev) if (e.type === 'bonus') {
		bonosVistos++;
		if (e.jugador === false && e.tipo === 'EXHUMAR') rival.exhumaciones++;
	}
	return onEventsOriginal.apply(this, arguments);
};
// MAZOS ALEATORIOS (13-nov-2026, Game.settings.RANDOM_DECKS = true por defecto): al empezar cada partida (también con F5) cada jugador recibe un mazo
// distinto del catálogo, sin cartas repetidas y con exactamente MAX_DECK_MANA (300) de maná; con la misma semilla salen los mismos mazos.
(function pruebaMazosAleatorios() {
	const Game = global('Game'), mazos = [];
	if (Game.settings.RANDOM_DECKS !== true) { anomalias++; console.log('ANOMALÍA: RANDOM_DECKS no está activo por defecto'); return; }
	const firma = (lado) => lado.deck.concat(lado.hand).map(c => c.id);
	for (let i = 0; i < 8; i++) {
		handlers.f5();
		const st = game.getState(), azul = firma(st.player), rojo = firma(st.opponent);
		for (const [nombre, ids, lado, info] of [['azul', azul, st.player, st.deckInfo.player], ['rojo', rojo, st.opponent, st.deckInfo.opponent]]) {
			const mana = lado.deck.concat(lado.hand).reduce((a, c) => a + c.mana, 0);
			if (new Set(ids).size !== ids.length) { anomalias++; console.log('ANOMALÍA: mazo ' + nombre + ' con cartas repetidas'); }
			if (mana > Game.MAX_DECK_MANA || info.mana !== mana || info.cards !== ids.length) { anomalias++; console.log('ANOMALÍA: mazo ' + nombre + ' suma ' + mana + ' de maná (info ' + JSON.stringify(info) + ')'); }
			if (ids.length < 40 || ids.length > 100) { anomalias++; console.log('ANOMALÍA: tamaño raro del mazo ' + nombre + ': ' + ids.length); }
		}
		if (azul.slice().sort().join() === rojo.slice().sort().join()) { anomalias++; console.log('ANOMALÍA: los dos jugadores tienen el mismo mazo'); }
		mazos.push({seed: st.seed, azul: azul.slice().sort((a, b) => a - b).join(), rojo: rojo.slice().sort((a, b) => a - b).join(), cartas: [azul.length, rojo.length], mana: [st.deckInfo.player.mana, st.deckInfo.opponent.mana]});
	}
	// salen de los 100 mazos hechos: alguno puede coincidir entre partidas, pero no la mayoría
	if (new Set(mazos.map(m => m.azul)).size <= mazos.length / 2 || new Set(mazos.map(m => m.rojo)).size <= mazos.length / 2) { anomalias++; console.log('ANOMALÍA: mazos repetidos entre partidas'); }
	// misma semilla = mismos mazos
	Game.settings.SEED = mazos[0].seed; handlers.f5();
	const again = game.getState();
	if (firma(again.player).slice().sort((a, b) => a - b).join() !== mazos[0].azul || firma(again.opponent).slice().sort((a, b) => a - b).join() !== mazos[0].rojo) { anomalias++; console.log('ANOMALÍA: con la misma semilla los mazos no se repiten'); }
	Game.settings.SEED = undefined; handlers.f5();
	console.log('mazos aleatorios OK: ' + mazos.length + ' partidas, tamaños azul/rojo ' + mazos.map(m => m.cartas.join('/')).join(' '), '| maná ' + mazos.map(m => m.mana.join('/')).join(' '));
})();
// TENSIÓN DE LA PARTIDA (17-dic-2026, js/juego/tension.js): fases por vida, diferencia, Nexos y Tríada; solo sube; suave; ritmo y fuerza en sus márgenes
// y en 1 con REDUCED_FX; la música sigue la fase; partida nueva = calma.
(function pruebaTension() {
	let malos = 0;
	const falla = m => { anomalias++; malos++; console.log('ANOMALÍA: tensión, ' + m); };
	const r = global(`(function() {
		var T = Game.Tension, R = Engine.DEFAULT_RULES;
		function estado(va, vr, extra) {
			var s = {seed: 7, history: [], rules: Object.assign({}, R, {VICTORIA_NEXOS: true, VICTORIA_TRIADA: true}), board: [],
				player: {startLife: 20, damage: 0, lifeLost: 0, triada: {}}, opponent: {startLife: 20, damage: 0, lifeLost: 0, triada: {}}};
			s.opponent.damage = 20 - va; s.player.damage = 20 - vr;
			if (extra) extra(s);
			return s;
		}
		var nexos = function(n) { return function(s) { [0, 3, 12, 15].slice(0, n).forEach(function(c) { s.board[c] = {owner: true}; }); }; };
		var tri = function(n) { return function(s) { var d = ['horizontal', 'vertical', 'diagonal']; for (var i = 0; i < n; i++) s.opponent.triada[d[i]] = true; }; };
		var f = function(s) { return T.medir(s).fase; };
		var o = {calma: f(estado(20, 20)), primeraLinea: f(estado(16, 20)), medio1: f(estado(12, 12)), medio2: f(estado(14, 20)), fin1: f(estado(5, 9)), fin2: f(estado(10, 20)),
			fin3: f(estado(8, 16)), nexos2: f(estado(20, 20, nexos(2))), nexos3: f(estado(20, 20, nexos(3))), tri1: f(estado(20, 20, tri(1))), tri2: f(estado(20, 20, tri(2)))};
		T.reiniciar(); var s = estado(10, 20); T.actualizar(s, 16); o.suaveAlEmpezar = T.intensidad();
		for (var i = 0; i < 400; i++) T.actualizar(s, 16);
		o.suaveFinal = T.intensidad(); o.faseFinal = T.fase(); o.tempo = T.tempo(); o.fuerza = T.fuerza(); o.ritmo = T.ritmoElementos();
		var vuelta = estado(20, 20); vuelta.seed = 7; vuelta.history = [1, 2, 3]; T.actualizar(vuelta, 16); o.noBaja = T.fase();
		Game.settings.REDUCED_FX = true; o.reducido = [T.tempo(), T.fuerza(), T.ritmoElementos()]; Game.settings.REDUCED_FX = false;
		var otra = estado(20, 20); otra.seed = 8; T.actualizar(otra, 16); o.nueva = [T.fase(), T.intensidad()];
		T.reiniciar(); o.calmaTempo = T.tempo();
		return o;
	})()`);
	const esp = {calma: 0, primeraLinea: 0, medio1: 1, medio2: 1, fin1: 2, fin2: 2, fin3: 2, nexos2: 1, nexos3: 2, tri1: 0, tri2: 1, faseFinal: 2, noBaja: 2};
	for (const k in esp) if (r[k] !== esp[k]) falla(k + ': fase ' + r[k] + ', se esperaba ' + esp[k]);
	if (!(r.suaveAlEmpezar < 0.1 && Math.abs(r.suaveFinal - 0.75) < 0.01)) falla('la intensidad no sube suave: ' + r.suaveAlEmpezar + ' -> ' + r.suaveFinal);
	if (!(r.calmaTempo > 0.9 && r.calmaTempo < 1 && r.tempo > 1.1 && r.tempo <= 1.2 && r.fuerza > 1.1 && r.ritmo > 1.1)) falla('márgenes: ' + JSON.stringify(r));
	if (r.reducido.join() !== '1,1,1') falla('con REDUCED_FX el ritmo debe ser 1: ' + r.reducido);
	if (r.nueva.join() !== '0,0') falla('partida nueva no vuelve a la calma: ' + r.nueva);
	if (!malos) console.log('tensión OK (fases inicio/medio/desenlace, solo sube, suave, tempo ' + r.calmaTempo.toFixed(2) + '-' + r.tempo.toFixed(2) + ', fuerza hasta ' + r.fuerza.toFixed(2) + ', elementos hasta ' + r.ritmo.toFixed(2) + ', REDUCED_FX = 1)');
})();
// VICTORIAS ALTERNATIVAS (16-dic-2026, solo gráfico): auras de Nexos (latido por cantidad, destello al perder, fijas con REDUCED_FX), aviso «¡3 Nexos!» solo a
// personas, símbolos de la Tríada (caben en la placa sin tapar orbes ni rótulos, en horizontal y vertical), cada marcador espera a que se vea su línea,
// sonidos, pantalla final de los dos motivos, limpieza al reiniciar y nada dibujado con la regla apagada.
(function pruebaVictorias() {
	let malos = 0; const VMEDIDAS = [];
	const falla = m => { anomalias++; malos++; console.log('ANOMALÍA: victorias alternativas, ' + m); };
	const J = global('jaws'), cxOriginal = J.context, G = global('Game'), V = global('Game.Victorias'), Hud = global('Game.Hud');
	const W0 = global('window.innerWidth'), H0 = global('window.innerHeight');
	const grabar = () => {   // anota textos, trazos (moveTo/lineTo) y cuántas veces se hace stroke
		const reg = {font: '', textos: [], puntos: [], strokes: 0}; let tx = 0, ty = 0; const pila = [];
		const tam = () => { const m = /(\d+(?:\.\d+)?)px/.exec(reg.font); return m ? +m[1] : 10; };
		const cx = new Proxy(cxOriginal, {
			get(t, k) {
				if (k === 'measureText') return s => ({width: String(s).length * tam() * 0.62});
				if (k === 'fillText' || k === 'strokeText') return (s, x, y) => { reg.textos.push({s: String(s), x: x + tx, y: y + ty, tam: tam()}); };
				if (k === 'moveTo' || k === 'lineTo') return (x, y) => { reg.puntos.push([x + tx, y + ty]); };
				if (k === 'stroke') return () => { reg.strokes++; };
				if (k === 'save') return () => { pila.push([tx, ty]); };
				if (k === 'restore') return () => { const p = pila.pop(); if (p) { tx = p[0]; ty = p[1]; } };
				if (k === 'translate') return (x, y) => { tx += x; ty += y; };
				if (k === 'font') return reg.font;
				return t[k];
			},
			set(t, k, v) { if (k === 'font') reg.font = v; return true; }
		});
		return {reg, cx};
	};
	const sonidos = () => { global('var _regV = []; var _pV = Game.Sound.play, _lV = Game.Sound.later; Game.Sound.play = function(k) { _regV.push(k); }; Game.Sound.later = function(k) { _regV.push(k); };'); };
	const sonidosFin = () => { const r = global('_regV'); global('Game.Sound.play = _pV; Game.Sound.later = _lV;'); return r; };
	const esperar = (cond, max) => { for (let i = 0; i < max; i++) { if (cond()) return i; game.update(); } return -1; };
	const nuevaPartida = () => { handlers.f5(); for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update(); global('Game.settings.OPPONENT_AI = false; Game.settings.REDUCED_FX = false; Game.VICTORIA_NEXOS = true; Game.VICTORIA_TRIADA = true'); };
	const nexo = (c, quien, gana, n) => evalJuego('handleEvents([{type: "nexo", casilla: ' + c + ', jugador: ' + quien + ', gana: ' + gana + ', nexos: ' + n + '}])');
	const guardado = global('JSON.stringify({ia: Game.settings.OPPONENT_AI, red: Game.settings.REDUCED_FX})');
	try {
		nuevaPartida();
		const dibuja = () => { game.draw(); };
		// 1) AURAS: una por esquina con carta; el latido se acelera y se refuerza con 1, 2 y 3; aparece cuando le toca
		nexo(0, 'true', 'true', 1);
		if (esperar(() => V.estado().nexos[0], 60) < 0) falla('el aura de la esquina no aparece');
		dibuja(); const n1 = V.ultimo.nexos.find(x => x.casilla === 0);
		nexo(3, 'true', 'true', 2); esperar(() => V.estado().nexos[3], 60);
		dibuja(); const n2 = V.ultimo.nexos.find(x => x.casilla === 3);
		if (V.avisoActivo(false)) falla('aviso con solo 2 Nexos');
		nexo(12, 'true', 'true', 3); esperar(() => V.estado().nexos[12], 60);
		dibuja(); const n3 = V.ultimo.nexos.find(x => x.casilla === 12);
		if (!(n1 && n2 && n3 && n1.nexos === 1 && n2.nexos === 2 && n3.nexos === 3 && n1.periodo > n2.periodo && n2.periodo > n3.periodo)) falla('el latido no se acelera con 1, 2 y 3 Nexos ' + JSON.stringify([n1, n2, n3]));
		// área especial (23-dic-2026): rayos de luz más largos con más Nexos del dueño, dibujados también detrás de las cartas, e hilos por los bordes entre esquinas del mismo lado (0-3 arriba, 0-12 a la izquierda)
		if (!(n1.rayos > 1 && n3.rayos > n1.rayos && V.dibujos.rayos > 0 && V.ultimo.enlaces === 2)) falla('rayos o hilos de los Nexos: ' + JSON.stringify({r1: n1.rayos, r3: n3.rayos, hilos: V.ultimo.enlaces}));
		// el color es el del dueño: azul (79,141,255) y rojo (224,72,74)
		let colores = [];
		{ const g = grabar(); const sc = []; const prox = new Proxy(g.cx, {set(t, k, v) { if (k === 'strokeStyle') sc.push(String(v)); return Reflect.set(t, k, v); }, get(t, k) { return t[k]; }});
		  J.context = prox; V.dibujarNexos(game.getState().rules); J.context = cxOriginal; colores = sc; }
		if (colores.filter(c => c.indexOf('79,141,255') >= 0).length < 3) falla('el aura no usa el color del dueño: ' + colores.join('|'));
		// aviso: «¡3 Nexos! Protege la cuarta esquina» al RIVAL (aquí dos personas: sí se muestra)
		if (V.TEXTO_AVISO !== '¡3 Nexos! Protege la cuarta esquina') falla('texto del aviso: ' + V.TEXTO_AVISO);
		if (!V.avisoActivo(false) || V.avisoActivo(true)) falla('el aviso debe ser para el rival de quien tiene 3 Nexos');
		// 2) el aviso cabe en la cinta de quien lo ve, en horizontal y vertical, sin salirse
		const medidas = [];
		for (const [w, h] of [[W0, H0], [390, 700]]) {
			global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			const a = Hud.area(false), g = grabar(), vert = !!global('Game.vertical'); J.context = g.cx; V.dibujarAviso(a, false, game.getState().rules); J.context = cxOriginal;
			const ts = g.reg.textos.filter(x => V.TEXTO_AVISO.indexOf(x.s) >= 0 && x.s.length > 1), c = V.ultimo.aviso && V.ultimo.aviso.caja, modoV = vert ? "vertical" : "horizontal";
			if (!c || ts.map(x => x.s).join(" ") !== V.TEXTO_AVISO || ts.length !== (vert ? 1 : 2)) { falla("el aviso no se dibuja entero (" + modoV + ")"); continue; }
			for (const t of ts) {
				const ancho = t.s.length * t.tam * 0.5;
				if (ancho > c.w + 0.5 || t.y < c.y || t.y > c.y + c.h || t.tam < 9 || c.x < 0 || c.x + c.w > global("window.innerWidth") + 0.5 || c.y < 0 || c.y + c.h > global("window.innerHeight") + 0.5) falla("aviso fuera de la pantalla o ilegible (" + modoV + "): ancho " + ancho.toFixed(0) + "/" + c.w.toFixed(0) + " tam " + t.tam.toFixed(1));
			}
			medidas.push(modoV + " aviso " + V.ultimo.aviso.tam.toFixed(1) + " px");
			if (V.dibujarAviso(Hud.area(true), true, game.getState().rules) !== undefined) falla('el aviso se dibuja al que no es');
		}
		global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		// el aviso no se dirige a la CPU: contra la CPU (rojo) con 3 Nexos del azul no sale; si los tiene el rojo, sale para el azul
		global('Game.settings.OPPONENT_AI = true');
		if (V.esPersona(false) || !V.esPersona(true)) falla('esPersona contra la CPU');
		global('var _dl = Game.duenoLocal, _mo = Game.modo; Game.modo = "red"; Game.duenoLocal = function() { return false; }');
		if (!V.esPersona(false) || V.esPersona(true)) falla('en red el aviso es solo para el jugador de esta pantalla');
		global('Game.modo = _mo; Game.duenoLocal = _dl; Game.settings.OPPONENT_AI = false');
		// 3) perder una esquina: el aura se apaga con un destello y el aviso desaparece (ya no tiene 3)
		nexo(12, 'true', 'false', 2); esperar(() => !V.estado().nexos[12], 60);
		if (V.estado().nexos[12] || V.avisoActivo(false)) falla('la esquina perdida no apaga el aura o el aviso');
		dibuja(); if (!V.ultimo.nexos.some(x => x.casilla === 12 && x.destello > 0)) falla('sin destello al perder la esquina');
		// REDUCED_FX: aura fija (mismo brillo en dos instantes), sin destello al perder
		global('Game.settings.REDUCED_FX = true');
		const t0 = V.reloj; let t = Date.now() + 5000; V.reloj = () => t;
		dibuja(); const f1 = V.ultimo.nexos.find(x => x.casilla === 0).alfa; t += 777; dibuja(); const f2 = V.ultimo.nexos.find(x => x.casilla === 0).alfa;
		if (f1 !== f2) falla('aura con REDUCED_FX no es fija: ' + f1 + ' ' + f2);
		nexo(3, 'true', 'false', 1); esperar(() => !V.estado().nexos[3], 60); dibuja();
		if (V.ultimo.nexos.some(x => x.destello)) falla('destello con REDUCED_FX');
		global('Game.settings.REDUCED_FX = false');
		t += 1000; const a1 = (dibuja(), V.ultimo.nexos.find(x => x.casilla === 0).alfa); t += 700; const a2 = (dibuja(), V.ultimo.nexos.find(x => x.casilla === 0).alfa);
		if (a1 === a2) falla('el aura no late sin REDUCED_FX');
		V.reloj = t0;

		// 3b) CIERRE DE LOS NEXOS (24-dic-2026): se apagan todas las esquinas y su aviso; sale «¡Nexos apagados!» entero, en horizontal y vertical, y se va solo
		nexo(0, 'true', 'true', 1); nexo(3, 'true', 'true', 2); nexo(12, 'true', 'true', 3); esperar(() => V.estado().nexos[12], 60);
		evalJuego('handleEvents([{type: "nexosCerrados", vida: 10}])'); esperar(() => !V.estado().nexos[0], 60);
		if (Object.keys(V.estado().nexos).length || V.avisoActivo(false)) falla('al cerrarse los Nexos sigue el brillo o el aviso de peligro');
		for (const [w, h] of [[W0, H0], [390, 700]]) {
			global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			const g = grabar(); J.context = g.cx; V.dibujarAviso(Hud.area(true), true, game.getState().rules); J.context = cxOriginal;
			if (g.reg.textos.map(x => x.s).join(' ') !== V.TEXTO_CERRADOS) falla('aviso de Nexos apagados: ' + g.reg.textos.map(x => x.s).join('|'));
		}
		global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		{ const r0 = V.reloj, fin = Date.now() + 9000; V.reloj = () => fin; const g = grabar(); J.context = g.cx; V.dibujarAviso(Hud.area(true), true, game.getState().rules); J.context = cxOriginal; V.reloj = r0;
		  if (g.reg.textos.length) falla('el aviso de Nexos apagados no se va'); }

		// 4) TRÍADA: cada marcador espera a que se vea su línea (brillo de ~520 ms) y suena al encender y al apagar
		nuevaPartida();
		sonidos();
		evalJuego('handleEvents([{type: "lines", owner: true, lines: [[0, 1, 2]], positions: [0, 1, 2], cards: [state.player.hand[0], state.player.hand[1], state.player.hand[2]], damage: 3}, {type: "triadaMarcador", jugador: true, direccion: "horizontal", enciende: true}])');
		if (V.estado().triada.p.horizontal) falla('el marcador se enciende al instante, antes de ver su línea');
		for (let i = 0; i < 15; i++) game.update();   // ~240 ms: la línea aún brilla
		if (V.estado().triada.p.horizontal) falla('el marcador se enciende antes de que termine el brillo de su línea');
		if (esperar(() => V.estado().triada.p.horizontal, 400) < 0) falla('el marcador nunca se enciende');
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "horizontal", enciende: false}])');
		esperar(() => !V.estado().triada.p.horizontal, 200);
		const oidos = sonidosFin();
		if (oidos.indexOf('TRIADA_ENCIENDE') < 0 || oidos.indexOf('TRIADA_APAGA') < 0 || oidos.indexOf('TRIADA_ENCIENDE') > oidos.indexOf('TRIADA_APAGA')) falla('sonidos de la Tríada: ' + oidos.join());
		// a un paso (dos encendidos): los dos en dorado y aviso a su dueño con la dirección que falta; al apagarse uno, todo vuelve
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "horizontal", enciende: true}])'); esperar(() => V.estado().triada.p.horizontal, 200); dibuja();
		if (V.avisoTriadaActivo(true)) falla('aviso de Tríada con un solo marcador');
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "diagonal", enciende: true}])'); esperar(() => V.estado().triada.p.diagonal, 200);
		V.dibujarTriada(Hud.area(true), true, game.getState().rules);
		if (V.ultimo.triada.marcadores.filter(x => x.oro).map(x => x.dir).join() !== 'horizontal,diagonal') falla('dos marcadores no brillan en dorado');
		if (!V.avisoTriadaActivo(true) || V.avisoTriadaActivo(false)) falla('el aviso de Tríada debe ser para su dueño');
		V.dibujarAviso(Hud.area(true), true, game.getState().rules); if (V.ultimo.aviso.texto !== '¡Tríada a un paso! Te falta una línea vertical') falla('texto del aviso de Tríada: ' + V.ultimo.aviso.texto);
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "diagonal", enciende: false}, {type: "triadaMarcador", jugador: true, direccion: "horizontal", enciende: false}])'); esperar(() => !V.estado().triada.p.horizontal, 200);
		V.dibujarTriada(Hud.area(true), true, game.getState().rules);
		if (V.avisoTriadaActivo(true) || V.ultimo.triada.marcadores.some(x => x.oro)) falla('la Tríada sigue en dorado tras apagarse');
		// símbolos: caben en la placa, no tapan orbes ni rótulos Vida/Maná, dentro de la pantalla; horizontal y vertical, local y rival, con y sin REDUCED_FX
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "vertical", enciende: true}, {type: "triadaMarcador", jugador: false, direccion: "diagonal", enciende: true}])');
		esperar(() => V.estado().triada.p.vertical && V.estado().triada.o.diagonal, 400);
		const cajas = [];
		for (const [w, h] of [[W0, H0], [390, 700]]) {
			global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
			const W = global('window.innerWidth'), H = global('window.innerHeight'), vert = !!global('Game.vertical'), L = global('Game.CARD_LENGTH');
			for (const local of [true, false]) {
				const a = Hud.area(local), g = V.geometria(a), cs = Math.max(L * 0.052, 8);
				if (!g) { falla('sin geometría de los símbolos (franja de la placa)'); continue; }
				for (const reducido of [false, true]) {
					global('Game.settings.REDUCED_FX = ' + reducido);
					const gr = grabar(); J.context = gr.cx; V.dibujos.triada = 0; V.dibujarTriada(a, local, game.getState().rules); J.context = cxOriginal;
					const u = V.ultimo.triada;
					if (V.dibujos.triada !== 1 || gr.reg.strokes !== 6 || u.marcadores.length !== 3) falla('se esperaban 3 símbolos ' + (vert ? 'vertical' : 'horizontal') + ' ' + (local ? 'local' : 'rival'));
					const pts = gr.reg.puntos, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
					if (pts.length < 6 || Math.min(...xs) < a.x || Math.max(...xs) > a.x + a.w || Math.min(...ys) < a.placaY || Math.max(...ys) > a.placaY + a.placaH || Math.min(...xs) < 0 || Math.max(...xs) > W || Math.max(...ys) > H || Math.min(...ys) < 0)
						falla('símbolos fuera de la placa o de la pantalla (' + (vert ? 'vertical' : 'horizontal') + ', ' + (local ? 'local' : 'rival') + ') x ' + Math.min(...xs).toFixed(0) + '-' + Math.max(...xs).toFixed(0) + ' placa ' + a.x.toFixed(0) + '-' + (a.x + a.w).toFixed(0) + ' y ' + Math.min(...ys).toFixed(0) + '-' + Math.max(...ys).toFixed(0) + ' placa ' + a.placaY.toFixed(0) + '-' + (a.placaY + a.placaH).toFixed(0) + ' pantalla ' + W + 'x' + H);
					// no tapan los orbes (círculo de radio r) ni el rótulo bajo cada orbe (~2,8 cs de ancho, bajo el orbe)
					for (const ox of [a.vpX, a.manaX]) {
						const dx = Math.max(Math.min(...xs), Math.min(ox, Math.max(...xs))) - ox, dy = Math.max(Math.min(...ys), Math.min(a.orbY, Math.max(...ys))) - a.orbY;
						if (Math.hypot(dx, dy) < a.r) falla('un símbolo toca un orbe (' + (vert ? 'vertical' : 'horizontal') + ')');
						if (Math.max(...xs) > ox - 1.4 * cs && Math.min(...xs) < ox + 1.4 * cs && Math.max(...ys) > a.orbY + a.r && Math.min(...ys) < a.orbY + a.r + 1.45 * cs - 0.03 * a.placaH) falla('un símbolo tapa el rótulo de un orbe (' + (vert ? 'vertical' : 'horizontal') + ')');
					}
					if (!reducido && local) cajas.push((vert ? 'vertical' : 'horizontal') + ' ' + g.w.toFixed(0) + 'x' + g.h.toFixed(0) + ' px (cada símbolo ' + g.cajas[0].w.toFixed(0) + 'x' + g.cajas[0].h.toFixed(0) + ', placa ' + a.w.toFixed(0) + ')');
				}
			}
			// encendidos y apagados: el local tiene el vertical encendido y el rival el diagonal
			const loc = V.estado().triada.p, riv = V.estado().triada.o;
			if (loc.horizontal || !loc.vertical || loc.diagonal || riv.horizontal || riv.vertical || !riv.diagonal) falla('estado de los marcadores ' + JSON.stringify([loc, riv]));
		}
		global('Game.settings.REDUCED_FX = false; window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		cajas.forEach(c => medidas.push(c));
		VMEDIDAS.push(...medidas);
		// con la regla apagada la placa recupera su altura y no hay franja
		global('Game.VICTORIA_TRIADA = false');
		{ const a = Hud.area(true); if (a.triadaY !== null || Math.abs(a.placaH - 134 * a.k) > 0.01) falla('con VICTORIA_TRIADA apagada la placa debe medir 134k y sin franja'); }
		global('Game.VICTORIA_TRIADA = true');
		{ const a = Hud.area(true); if (!(Math.abs(a.placaH - (134 + Hud.EXTRA_TRIADA) * a.k) < 0.01 && a.triadaY !== null)) falla('con VICTORIA_TRIADA la placa debe crecer ' + Hud.EXTRA_TRIADA + 'k'); }

		// 5) VICTORIA: sonido propio tras ver lo último y pausa antes de la pantalla final; la pantalla dice el motivo de quien GANA
		for (const [motivo, titulo, clave, quien, perdedor, quienTxt] of [['nexos', '¡CONQUISTA DE NEXOS!', 'VICTORIA_NEXOS', 'true', 'false', 'El azul'], ['triada', '¡TRÍADA PERFECTA!', 'VICTORIA_TRIADA', 'false', 'true', 'El rojo']]) {
			nuevaPartida();
			sonidos();
			evalJuego('handleEvents([{type: "victoria", jugador: ' + quien + ', motivo: "' + motivo + '"}])');
			if (!global('Game.FX.blocking()')) falla(motivo + ': sin pausa antes de la pantalla final');
			if (esperar(() => V.estado().final, 200) < 0) falla(motivo + ': la victoria no se anuncia');
			if (esperar(() => !global('Game.FX.blocking()'), 400) < 0) falla(motivo + ': la pausa no termina');
			const oy = sonidosFin();
			if (oy.indexOf(clave) < 0) falla(motivo + ': sin su sonido ' + clave + ' (' + oy.join() + ')');
			evalJuego('state.loser = ' + perdedor + '; state.loseReason = "' + motivo + '"; textAlpha = 1; anim = undefined; message = undefined; messageQueue = [];');
			for (const [w, h] of [[W0, H0], [390, 700]]) {
				global('window.innerWidth = ' + w + '; window.innerHeight = ' + h); evalJuego('resize()');
				const gr = grabar(); J.context = gr.cx; game.draw(); J.context = cxOriginal;
				const tt = gr.reg.textos.map(x => x.s), vert = global('Game.vertical') ? 'vertical' : 'horizontal';
				if (tt.indexOf(titulo) < 0) falla(motivo + ' (' + vert + '): falta «' + titulo + '» en la pantalla final: ' + tt.slice(-4).join(' | '));
				const det = tt.find(x => x.indexOf(quienTxt + ' ') === 0 && /gana/.test(x));
				if (!det || /se quedó|empezó su turno|se rindió|abandonó/.test(tt.join('|'))) falla(motivo + ' (' + vert + '): detalle de victoria ausente o texto de derrota raro: ' + tt.slice(-4).join(' | '));
				const tg = gr.reg.textos.find(x => x.s === titulo);
				if (tg && (tg.y > J.height || tg.tam < 10)) falla(motivo + ' (' + vert + '): título fuera de la pantalla');
			}
			global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		}
		const tx = V.textoFinal('rendicion', true); if (tx !== null) falla('textoFinal inventa un motivo');

		// 6) LIMPIEZA: nueva partida y salir al título borran auras, marcadores, aviso y lo que estaba por pasar
		nuevaPartida();
		nexo(0, 'true', 'true', 1); nexo(3, 'true', 'true', 2); nexo(12, 'true', 'true', 3);
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "diagonal", enciende: true}, {type: "victoria", jugador: true, motivo: "triada"}])');
		esperar(() => V.estado().nexos[12], 60);
		handlers.f5(); for (let i = 0; i < 3000 && !evalJuego('init'); i++) game.update();
		for (let i = 0; i < 300; i++) game.update();
		const e0 = V.estado();
		if (Object.keys(e0.nexos).length || e0.triada.p.diagonal || e0.aviso || e0.final) falla('la partida nueva conserva lo de la anterior ' + JSON.stringify(e0));
		global('Game.settings.OPPONENT_AI = false');
		nexo(0, 'true', 'true', 1); nexo(3, 'true', 'true', 2); nexo(12, 'true', 'true', 3); esperar(() => V.estado().aviso, 60);
		evalJuego('handleEvents([{type: "triadaMarcador", jugador: false, direccion: "horizontal", enciende: true}])'); esperar(() => V.estado().triada.o.horizontal, 400);
		evalJuego('handleEvents([{type: "nexo", casilla: 15, jugador: true, gana: true, nexos: 4}])');   // queda por ver cuando se vuelve al título
		try { global('Game.Titulo.mostrar()'); } catch (e) { falla('salir al título falla: ' + e.message); }
		for (let i = 0; i < 100; i++) game.update();
		const e1 = V.estado();
		if (Object.keys(e1.nexos).length || e1.triada.o.horizontal || e1.aviso || e1.final) falla('salir al título no limpia ' + JSON.stringify(e1));
		global('Game.enMenu = false');

		// 7) con la regla apagada no se dibuja nada suyo
		nuevaPartida();
		nexo(0, 'true', 'true', 1); evalJuego('handleEvents([{type: "triadaMarcador", jugador: true, direccion: "horizontal", enciende: true}])'); esperar(() => V.estado().nexos[0] && V.estado().triada.p.horizontal, 400);
		global('Game.VICTORIA_NEXOS = false; Game.VICTORIA_TRIADA = false');
		V.dibujos = {nexos: 0, triada: 0, aviso: 0}; game.draw();
		if (V.dibujos.nexos || V.dibujos.rayos || V.dibujos.triada || V.dibujos.aviso) falla('con las reglas apagadas se dibuja algo: ' + JSON.stringify(V.dibujos));
		global('Game.VICTORIA_NEXOS = true; Game.VICTORIA_TRIADA = true'); game.draw();
		if (!V.dibujos.nexos || V.dibujos.triada !== 2) falla('con las reglas encendidas no se dibuja (' + JSON.stringify(V.dibujos) + ')');
	} catch (e) { anomalias++; malos++; console.log('ERROR en las victorias alternativas:', e.stack); }
	finally {
		J.context = cxOriginal; V.reloj = () => Date.now();
		const g0 = JSON.parse(guardado); global('Game.settings.OPPONENT_AI = ' + g0.ia + '; Game.settings.REDUCED_FX = ' + g0.red + '; Game.VICTORIA_NEXOS = true; Game.VICTORIA_TRIADA = true; Game.enMenu = false');
		global('window.innerWidth = ' + W0 + '; window.innerHeight = ' + H0); evalJuego('resize()');
		handlers.f5();
	}
	if (!malos) console.log('victorias alternativas OK (auras 1/2/3, aviso solo a personas, sonidos, pantalla final, limpieza, REDUCED_FX, regla apagada). Medidas: ' + VMEDIDAS.join('; '));
})();
// Las exhumaciones del rival dependen de que su cementerio se llene: si en las N partidas no hubo ninguna se juegan más (hasta MAX_PARTIDAS)
const MAX_PARTIDAS = Math.max(N, 12);
const conExhumar = !!global('Engine.rule(Game, "BONUS_EXHUMAR")');   // desactivado por defecto desde el 21-nov-2026
for (; (partidas < N || (conExhumar && rival.exhumaciones === 0 && partidas < MAX_PARTIDAS)) && ticks < 4e6; ticks++) {
	game.update();
	if (ticks % 7 === 0) try { game.draw(); } catch (e) { console.log('ERROR en draw:', e.message); anomalias++; }
	const s = game.getState();
	// BLOQUEO EN SOLITARIO: las casillas bloqueadas se dibujan en todos los turnos, también cuando responde la IA (rojo)
	if (ticks % 11 === 0 && s.phase === 'turn' && s.turn === false) {
		const pr = Engine.placementRestriction(s), vis = evalJuego('shownRestrictedCells()');
		if (vis.join() !== (pr ? pr.forbidden : []).join()) { anomalias++; console.log('ANOMALÍA: casillas bloqueadas no visibles en el turno de la IA', vis, pr); }
		else if (vis.length) bloqueosIA++;
	}
	// Exhumar (botón del cementerio): se usa de vez en cuando; el resto lo juega la asistencia de la IA (F1)
	if (ticks % 41 === 0 && game.canExhume(s.turn) && game.exhume(s.turn, 0)) exhumaciones++;
	if (ticks % 3 === 0 && s.turn === true && handlers.f1) handlers.f1();   // F1 solo para el jugador: el rival juega con su propia IA (main.js)
	if (s.phase === 'over') {
		fasesTension.push(global('Game.Tension.fase()'));   // tensión alcanzada al terminar (js/juego/tension.js)
		// se vacía la cola de bonos: una cadena larga al final (suma, cámara lenta) puede pasar de 400 ticks; un cuelgue real sigue sin vaciarse en 3000
		for (let q = 0; q < 3000 && (q < 400 || FX.pendingMana(true) || FX.pendingMana(false)); q++) game.update();
		if (FX.pendingMana(true) || FX.pendingMana(false)) { anomalias++; console.log('ANOMALÍA: maná pendiente al terminar la partida'); }
		const st = {semilla: s.seed, pm: s.player.mana, om: s.opponent.mana, vidaAzul: Engine.life(s, true), vidaRojo: Engine.life(s, false),
			ph: s.player.hand.length, oh: s.opponent.hand.length, llenos: s.fullBoardCount, razon: s.loseReason || 'vida',
			w: Engine.winner(s), cem: s.player.graveyard.length + s.opponent.graveyard.length, acciones: s.history.length};
		if (st.ph > 14 || st.oh > 14) { anomalias++; console.log('ANOMALÍA mano > 14', st); }
		// la partida se puede repetir exactamente con su semilla y su historial de acciones
		const rep = Engine.replay(global('Game.settings.RANDOM_DECKS') ? {rules: s.rules, seed: s.seed, catalog: global('Game.CARTAS')} : {rules: s.rules, seed: s.seed, decks: {player: s.rules.playerCardData, opponent: s.rules.opponentCardData}}, s.history).state;
		if (Engine.winner(rep) !== st.w || rep.player.mana !== st.pm) { anomalias++; console.log('ANOMALÍA: la repetición no coincide', st); }
		res[st.w > 0 ? 'jugador' : st.w < 0 ? 'oponente' : 'empate']++;
		llenos += st.llenos; if (st.razon === 'mana') porMana++; if (st.razon === 'cards' || st.razon === 'moves') porCartas++;
		semillas.push(st.semilla);
		if (partidas < 3) console.log('fin', JSON.stringify(st));
		partidas++;
		handlers.f5();
	}
}
if (conExhumar && rival.exhumaciones === 0) { anomalias++; console.log(`ANOMALÍA: la IA rival no exhumó ninguna vez en ${partidas} partidas`); }
console.log(`bonos procesados ${bonosVistos}, Exhumar ${exhumaciones} | IA rival: Exhumar ${rival.exhumaciones} | casillas bloqueadas visibles en turno de la IA: ${bloqueosIA}`);
if (fasesTension.length && Math.max.apply(null, fasesTension) < 1) { anomalias++; console.log('ANOMALÍA: la tensión no sube en ninguna partida', fasesTension); }
console.log(`partidas ${partidas} (${ticks} ticks) | resultados ${JSON.stringify(res)} | tableros llenos ${llenos} | ` +
	`derrotas por maná ${porMana}, sin jugadas ${porCartas} | fases de tensión al final ${fasesTension.join(",")} | anomalías ${anomalias} | semillas ${semillas.join(' ')}`);
if (anomalias || partidas < N) {
	const enCurso = game.getState().seed;
	if (partidas < N) fallos.push(`límite de ticks: solo ${partidas} de ${N} partidas terminaron (semilla en curso ${enCurso})`);
	logOriginal('FALLO humo: ' + fallos.length + ' motivo(s) | semilla en curso ' + enCurso + ' | semillas terminadas ' + (semillas.join(' ') || '-'));
	fallos.slice(0, 10).forEach(f => logOriginal('  - ' + f));
	if (fallos.length > 10) logOriginal('  ... y ' + (fallos.length - 10) + ' más');
	logOriginal('  Repetir en el navegador: index.html?seed=<semilla>. Detalle en test/resultados/humo_fallo.json');
	try {
		const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'resultados');
		fs.mkdirSync(dir, {recursive: true});
		fs.writeFileSync(path.join(dir, 'humo_fallo.json'), JSON.stringify({fecha: new Date().toISOString(), partidas, pedidas: N, ticks, anomalias,
			semillaEnCurso: enCurso, semillas, rival, fallos}, null, 1));
	} catch (e) { logOriginal('  (no se pudo escribir humo_fallo.json: ' + e.message + ')'); }
}
process.exit(anomalias || partidas < N ? 1 : 0);

