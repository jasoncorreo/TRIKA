// Sonido de los lugares y gestos de voz (js/sonido/ambiente_sonoro.js). Uso: node test/prueba_mundo.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const raiz = path.join(__dirname, '..'), leer = r => fs.readFileSync(path.join(raiz, r), 'utf8');
let ok = 0;
const fallos = [];
function prueba(nombre, f) { try { f(); ok++; } catch (e) { fallos.push(nombre + ': ' + e.message); } }

/** Mundo mínimo: reloj y temporizadores a mano, <audio> de mentira y una lista de archivos inventada. */
function mundo() {
	const audios = [], pend = [], pref = {ambiente: true, voces: true};
	let ahora = 1e6, n = 0;
	const sb = {Math, isFinite, Date: {now: () => ahora}, console,
		setTimeout: (f, ms) => { pend.push({id: ++n, f, t: ahora + (ms || 0)}); return n; }, clearTimeout: id => { const i = pend.findIndex(p => p.id === id); if (i >= 0) pend.splice(i, 1); },
		Audio: function(src) { const o = {}; Object.assign(this, {src: src || '', volume: 1, currentTime: 0, duration: 66, paused: true, on: o, addEventListener: (k, f) => { o[k] = f; },
			play() { this.paused = false; this.tocado = true; }, pause() { this.paused = true; }, removeAttribute() { this.src = ''; }}); audios.push(this); },
		Game: {isMuted: false, settings: {AMBIENT: 0.4, VOICES: 0.6, FX: {}}, Sound: {unlocked: true, ambienteActivo: () => pref.ambiente, vocesActivas: () => pref.voces}}};
	vm.createContext(sb);
	vm.runInContext(leer('js/grafica/ambiente.js'), sb);
	vm.runInContext(leer('js/sonido/ambiente_sonoro.js'), sb);
	const G = sb.Game, amb = {}, voces = {};
	[...Object.values(G.SONIDO_DE_FONDO), ...Object.values(G.SONIDO_DE_LUGAR)].forEach(k => { if (k) amb[k] = k + '.mp3'; });
	['hombre', 'mujer', 'nino', 'ulu'].forEach(t => ['risa', 'enojo', 'sorpresa', 'duda', 'suspiro'].forEach(g => { voces[t + '-' + g] = [t + g + 1, t + g + 2]; }));
	G.SONIDO_LUGARES = {ambiente: amb, voces};
	const pasa = ms => { const fin = ahora + ms; for (;;) { pend.sort((a, b) => a.t - b.t); if (!pend.length || pend[0].t > fin) break; const p = pend.shift(); ahora = Math.max(ahora, p.t); p.f(); } ahora = fin; };
	return {G, S: G.Sonoro, V: G.Gestos, audios, pref, pasa, sonando: () => audios.filter(a => !a.paused)};
}
const datos = (() => { const sb = {Game: {conGuia() {}}}; vm.createContext(sb); ['js/datos/npcs.js', 'js/datos/aventura.js', 'js/datos/sonido_lugares.js'].forEach(f => vm.runInContext(leer(f), sb)); return sb.Game; })();

prueba('cada fondo de escena, fondo de batalla y lugar del mapa tiene su sonido decidido', () => {
	const {G, S} = mundo(), falta = [];
	Object.keys(datos.FONDOS).concat(G.Ambiente.BATALLA, G.Ambiente.OTROS).forEach(id => { if (G.SONIDO_DE_FONDO[id] === undefined) falta.push(id); });
	Object.keys(G.Ambiente.LUGARES).forEach(id => { if (!S.deLugar(id)) falta.push(id); });
	assert.deepStrictEqual(falta, []);
});
prueba('la correspondencia que pidió el usuario: molino, bosque, volcán y mar', () => {
	const {G, S} = mundo();
	assert.deepStrictEqual([S.deLugar('umbra/molino_greta'), S.deLugar('bosque'), S.deLugar('fuego'), S.deLugar('agua'), G.SONIDO_DE_FONDO.costa, G.SONIDO_DE_FONDO.crater], ['molino', 'bosque', 'volcan', 'mar', 'mar', 'volcan']);
});
prueba('todos los personajes tienen voz, y no hay voces de personajes que no existen', () => {
	const {G} = mundo();
	assert.deepStrictEqual(Object.keys(datos.NPCS).filter(k => !G.VOZ_DE[k] && !/^\(/.test(datos.NPCS[k].f.al_ganar[0])), []);   // quien solo hace gestos no lleva voz
	assert.deepStrictEqual(Object.keys(G.VOZ_DE).filter(k => !datos.NPCS[k]), []);
});
prueba('los archivos de la lista existen y, si hay alguno, están todos los lugares y voces', () => {
	const {G} = mundo(), L = datos.SONIDO_LUGARES, falta = Object.values(L.ambiente).concat(...Object.values(L.voces)).filter(r => !fs.existsSync(path.join(raiz, r)));
	assert.deepStrictEqual(falta, []);
	if (Object.keys(L.ambiente).length) Object.keys(L.ambiente).forEach(k => assert(G.SONIDO_LUGARES.ambiente[k], 'nadie usa ' + k));
});
prueba('el mismo lugar no corta el sonido; otro lo funde y nunca quedan dos', () => {
	const m = mundo();
	m.S.fondo('molino_greta'); m.S.lugar('umbra/molino_greta');
	assert.strictEqual(m.audios.length, 1);
	m.S.fondo('costa'); m.pasa(3000);
	assert.deepStrictEqual(m.sonando().map(a => a.src), ['mar.mp3']);
	m.S.callar(); m.pasa(3000);
	assert.strictEqual(m.sonando().length, 0);
});
prueba('la vuelta siguiente entra encima del final de la anterior', () => {
	const m = mundo();
	m.S.poner('bosque');
	const a = m.audios[0];
	a.currentTime = 30; a.on.timeupdate(); m.pasa(5000);
	assert.strictEqual(m.audios.length, 1);
	a.currentTime = 62.5; a.on.timeupdate(); a.on.timeupdate(); m.pasa(499);
	assert.strictEqual(m.audios.length, 1);
	m.pasa(2);
	assert.strictEqual(m.sonando().length, 2);
	a.paused = true; a.on.ended();
	assert.strictEqual(m.audios.length, 2, 'el final de la vuelta vieja no abre otra');
});
prueba('silencio (M) y la opción «Ambiente» lo callan y lo devuelven', () => {
	const m = mundo();
	m.S.poner('mar'); m.G.isMuted = true; m.S.aplicar();
	assert.strictEqual(m.sonando().length, 0);
	m.S.poner('hielo'); assert.strictEqual(m.sonando().length, 0);
	m.G.isMuted = false; m.S.aplicar();
	assert.deepStrictEqual(m.sonando().map(a => a.src), ['hielo.mp3']);
	m.pref.ambiente = false; m.S.aplicar(); assert.strictEqual(m.sonando().length, 0);
});
prueba('no suena antes del primer gesto, y sin archivos no falla nada', () => {
	const m = mundo();
	m.G.Sound.unlocked = false; m.S.poner('mar'); assert.strictEqual(m.audios.length, 0);
	m.G.Sound.unlocked = true; m.S.aplicar(); assert.strictEqual(m.audios.length, 1);
	const v = mundo(); v.G.SONIDO_LUGARES = {ambiente: {}, voces: {}};
	v.S.poner('mar'); assert.strictEqual(v.V.hacer('greta', 'risa'), false); assert.strictEqual(v.audios.length, 0);
});
prueba('en la partida baja con la tensión y vuelve al empezar otra', () => {
	const m = mundo();
	m.S.partida('bosque', null); const v = m.audios[0].volume;
	m.S.fase(2); assert(m.audios[0].volume < v);
	m.S.partida('bosque', null); assert.strictEqual(m.audios[0].volume, v);
	m.S.partida('bosque', 'umbra/molen'); assert.strictEqual(m.S.actual(), 'noche');
});
prueba('gestos: al cambiar la cara, con pausa entre ellos y nunca con cara neutral', () => {
	const m = mundo(), V = m.V;
	V.escena();
	assert.strictEqual(V.habla('greta', 'neutral'), false);
	assert.strictEqual(V.habla('greta', 'alegre'), true);
	assert.strictEqual(V.habla('greta', 'enojo'), false, 'demasiado pronto');
	m.pasa(V.PAUSA);
	assert.strictEqual(V.habla('greta', 'enojo'), false, 'misma cara');
	assert.strictEqual(V.habla('tam', 'sorpresa'), true);
	m.pasa(V.PAUSA);
	assert.strictEqual(V.habla('tu', 'alegre'), false);
	assert.strictEqual(V.habla('', undefined), false);
	m.pref.voces = false; assert.strictEqual(V.hacer('greta', 'risa'), false);
});
prueba('gestos: cada personaje con su tono y sin repetir la misma toma seguida', () => {
	const m = mundo(), l = [];
	for (let i = 0; i < 12; i++) { m.pasa(m.V.PAUSA); assert(m.V.duelo('brann', 'al_capturar')); l.push(m.audios[m.audios.length - 1]); }
	assert(l.every((a, i) => !i || a.src !== l[i - 1].src));
	assert(l[0].playbackRate < 1 && l[0].preservesPitch === false && /^hombrerisa/.test(l[0].src));
	assert.strictEqual(m.V.duelo('brann', 'antes_del_duelo'), false);
});
prueba('la escena y el juego llaman a los dos', () => {
	const pide = {'js/interfaz/novela_ui.js': ['Sonoro.fondo', 'Gestos.habla', 'Gestos.escena'], 'js/interfaz/mapa.js': ['Sonoro.lugar', 'Sonoro.callar'], 'js/interfaz/globos.js': ['Gestos.duelo'],
		'js/interfaz/titulo.js': ['Sonoro.callar'], 'js/grafica/ambiente.js': ['Sonoro.partida', 'Sonoro.fase', 'Sonoro.callar'], 'js/sonido/sound.js': ['Sonoro.aplicar']};
	for (const f in pide) pide[f].forEach(k => assert(leer(f).includes('Game.' + k + '('), f + ' sin ' + k));
});

if (fallos.length) { console.log('FALLAS (mundo):\n  ' + fallos.join('\n  ')); process.exit(1); }
console.log('Sonido de los lugares y voces: ' + ok + ' pruebas OK');
