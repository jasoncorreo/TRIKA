// Pruebas del sistema de sonido (sin navegador). Uso: node test/prueba_sonidos.js
//  - cada clave de Game.Sound tiene su archivo en sounds/ y es WAV mono, 44,1 kHz, 16 bits;
//  - setup() crea todas las claves (la lista "effects");
//  - cada sonido que el juego pide (Game.Sound.play / later / X.play en js/) existe;
//  - nada del juego referencia material de FF8 (sounds/bgm.mp3, sound-*.wav, _original_ff8, iconos) ni las pistas por su nombre original;
//  - MÚSICA POR PISTAS (11-dic-2026): tools/musica.js (lista ordenada), menú vs partida, sin repetir la anterior y nunca dos pistas a la vez;
//  - sonido propio de cada bono de maná (existe, dura lo razonable, no se repite entre bonos) y la opción NEW_BONUS_SOUNDS;
//  - sonidos de la cadena de bonos (shimmer por nivel, remate, tick del contador, rayos): existen, duración y pico razonables,
//    y la opción NEW_CHAIN_SOUNDS (true: sonidos nuevos; false: el comportamiento anterior).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) {
	try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }

// carga js/sonido/sound.js con lo mínimo
const creados = [];
const sb = {Game: {settings: {SOUND: 0.8, MUSIC: 0.6}, isMuted: false}, setTimeout, clearTimeout, Date,
	Howl: function(o) { creados.push(o); this.play = () => {}; this.volume = () => {}; },
	Howler: {mute() {}, unmute() {}}, window: {addEventListener() {}},
	document: {getElementById: () => ({addEventListener() {}, src: '', textContent: '', setAttribute() {}})}};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(root, 'js/datos/musica.js'), 'utf8'), sb);
vm.runInContext(fs.readFileSync(path.join(root, 'js/sonido/sound.js'), 'utf8'), sb);
const S = sb.Game.Sound;
const claves = Object.keys(S).filter(k => Array.isArray(S[k]));
const rutas = {}; for (const k of claves) rutas[k] = S[k][0];   // setup() reemplaza las listas por sonidos

prueba('cada clave de Game.Sound tiene un archivo existente en sounds/', () => {
	eq(claves.length >= 35, true, 'claves: ' + claves.length);
	for (const k of claves) {
		const f = path.join(root, S[k][0]);
		if (!fs.existsSync(f)) throw new Error(k + ': falta ' + S[k][0]);
		const b = fs.readFileSync(f);
		eq(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12), 'RIFFWAVE', k + ' es WAV');
		eq(b.readUInt16LE(22), 1, k + ' mono'); eq(b.readUInt32LE(24), 44100, k + ' 44,1 kHz'); eq(b.readUInt16LE(34), 16, k + ' 16 bits');
	}
});
prueba('setup() crea todas las claves con buffer (HTML5 audio: funciona abriendo index.html desde el disco)', () => {
	S.setup();
	for (const k of claves) eq(typeof S[k].play, 'function', k);
	eq(creados.filter(o => o.buffer === true).length, creados.length, 'todos con buffer: true');
});
prueba('cada sonido que pide el juego existe', () => {
	const pedidos = new Set();
	for (const f of ['js/juego/main.js', 'js/grafica/fx.js', 'js/interfaz/viewer.js']) {
		const src = fs.readFileSync(path.join(root, f), 'utf8');
		for (const m of src.matchAll(/Game\.Sound\.(?:play|later)\("([A-Z_]+)"/g)) pedidos.add(m[1]);
		for (const m of src.matchAll(/Game\.Sound\.([A-Z_]+)\.play\(/g)) pedidos.add(m[1]);
		for (const m of src.matchAll(/(?:^|[^.\w])sound\("([A-Z_]+)"\)/g)) pedidos.add(m[1]);
	}
	for (const k of vm.runInContext('SOUND_ELEMENT_KEYS', sb)) if (k) pedidos.add(k);
	for (const k of pedidos) if (!claves.includes(k)) throw new Error('el juego pide "' + k + '" y no existe en Game.Sound');
	eq(pedidos.size >= 30, true, 'sonidos pedidos: ' + pedidos.size);
});
prueba('el mismo sonido dos veces en el mismo momento suena una sola vez; nada suena con el sonido apagado', () => {
	let n = 0;
	const s = S.effect(['x.wav']);
	s.howl.play = () => n++;
	S.unlocked = true;
	s.play(); s.play(); eq(n, 1, 'mismo instante');
	sb.Game.isMuted = true; const s2 = S.effect(['y.wav']); s2.howl.play = () => n++; s2.play(); eq(n, 1, 'apagado');
	sb.Game.isMuted = false;
});
prueba('sin material de FF8 (10-dic-2026): nada del juego referencia sounds/bgm.mp3, sounds/sound-*.wav ni _original_ff8, ni las pistas por su nombre original', () => {
	const archivos = ['index.html', 'styles.css'];
	const recorre = d => { for (const e of fs.readdirSync(path.join(root, d), {withFileTypes: true})) {
		const r = d + '/' + e.name;
		if (e.isDirectory()) { if (r !== 'js/lib') recorre(r); } else if (/\.(js|html|css)$/.test(e.name)) archivos.push(r); } };
	recorre('js');
	const malos = [];
	for (const f of archivos) {
		const src = fs.readFileSync(path.join(root, f), 'utf8');
		if (/sounds\/bgm\.mp3|sounds\/sound-|_original_ff8|icon-(rules|auto|draw|restart|sound-on|sound-off)\.png/.test(src)) malos.push(f);
	}
	eq(malos.join(', '), '', 'archivos con referencias a material de FF8');
	const nombres = archivos.filter(f => f !== 'js/datos/musica.js' && /determined_pursuit_loop|evil_awaits/.test(fs.readFileSync(path.join(root, f), 'utf8')));
	eq(nombres.join(', '), '', 'archivos que nombran una pista (solo vía js/datos/musica.js)');
});
// ---- sonidos nuevos de la cadena de bonos (tools/sonido/sounds.py; opción Game.settings.NEW_CHAIN_SOUNDS)
const NUEVOS = {  // clave: [mín ms, máx ms]
	CHAIN_FINALE: [1500, 3000], LIGHTNING: [150, 1500],   // trueno potente (estilo filo, 25-nov-2026)
	COUNTER_TICK_1: [30, 150], COUNTER_TICK_2: [30, 150], COUNTER_TICK_3: [30, 150]
};
for (let i = 1; i <= 8; i++) NUEVOS['CHAIN_SHIMMER_' + i] = [400, 1500];
prueba('los sonidos nuevos de cadena están registrados, existen y duran lo razonable (WAV mono 44,1 kHz 16 bits, sin saturar)', () => {
	for (const k of Object.keys(NUEVOS)) {
		if (!claves.includes(k)) throw new Error(k + ' no está en Game.Sound');
		const b = fs.readFileSync(path.join(root, rutas[k]));
		eq(b.toString('ascii', 36, 40), 'data', k + ': el chunk data va justo tras fmt');
		const datos = b.readUInt32LE(40);   // (puede haber chunks después de data, p. ej. metadatos de procedencia: no cuentan)
		const ms = 1000 * datos / 2 / 44100;
		if (ms < NUEVOS[k][0] || ms > NUEVOS[k][1]) throw new Error(k + ' dura ' + Math.round(ms) + ' ms (esperado ' + NUEVOS[k].join('–') + ')');
		let pico = 0, silencio = true;
		for (let o = 44; o + 1 < 44 + datos; o += 2) { const v = Math.abs(b.readInt16LE(o)); if (v > pico) pico = v; if (v > 30) silencio = false; }
		if (silencio) throw new Error(k + ' está en silencio');
		if (pico > 32767 * Math.pow(10, -0.9 / 20)) throw new Error(k + ' supera −1 dBFS');
		if (!/^sounds\/sfx-(chain|counter|lightning)/.test(rutas[k])) throw new Error(k + ' con nombre inesperado: ' + rutas[k]);
		if (!fs.existsSync(path.join(root, 'tools/sonido/muestras', path.basename(rutas[k])))) throw new Error(k + ': falta la copia en tools/sonido/muestras/');
	}
});
prueba('NEW_CHAIN_SOUNDS: true usa shimmer por nivel, y tick; false vuelve a MANA_GAIN/SUPER sin contador; los rayos suenan con fx.js', () => {
	const G = sb.Game;
	G.settings.FX = {CHAIN_MAX_LEVEL: 8, PITCH_STEP: 1, PITCH_MAX: 9, VOLUME_STEP: 0.04, LIGHTNING_FROM: 3,
		SOUND_LAYERS: [{from: 4, key: 'MANA_GAIN', pitch: 7, volume: 0.55, delay: 40}, {from: 7, key: 'SUPER', pitch: 3, volume: 0.5, delay: 90}]};
	const claves = lv => S.chainParams(lv).layers.map(l => l.key);
	delete G.settings.NEW_CHAIN_SOUNDS;   // por defecto: encendido
	eq(S.newChainSounds(), true, 'por defecto');
	eq(claves(1).length, 0, 'nivel 1 sin capas');
	eq(claves(3).join(), 'COUNTER_TICK_1', 'nivel 3 (el crujido de los rayos lo pone js/grafica/fx.js con cada rayo, 24-nov-2026)');
	eq(claves(5).includes('CHAIN_SHIMMER_5') && !claves(5).includes('MANA_GAIN'), true, 'nivel 5: shimmer 5 en lugar de MANA_GAIN');
	eq(S.chainParams(5).layers.find(l => l.key === 'CHAIN_SHIMMER_5').rate, 1, 'el shimmer no se transpone');
	eq(claves(20).includes('CHAIN_SHIMMER_8') && claves(20).includes('SUPER'), true, 'tope en el nivel 8; SUPER sigue');
	eq(claves(5).includes('LIGHTNING'), false, 'LIGHTNING ya no es capa de la cadena');
	G.settings.NEW_CHAIN_SOUNDS = false;
	eq(S.newChainSounds(), false);
	eq(claves(3).length, 0, 'apagado: nivel 3 sin capas (como antes)');
	eq(claves(8).join(), 'MANA_GAIN,SUPER', 'apagado: capas de antes');
	eq(S.chainParams(8).layers[0].rate > 1, true, 'apagado: MANA_GAIN acelerado como antes');
	G.settings.NEW_CHAIN_SOUNDS = true;
	// remate y tick (con espías)
	const play = S.play, later = S.later, llamadas = [];
	S.play = (k, v, r) => llamadas.push('play:' + k); S.later = (k, ms, v, r) => llamadas.push('later:' + k);
	try {
		S.finale(5); eq(llamadas[0], 'play:CHAIN_FINALE', 'remate nuevo'); eq(llamadas.some(x => /COMBO|SUPER|PLUS/.test(x)), false, 'sin COMBO+SUPER+PLUS');
		llamadas.length = 0; G.settings.NEW_CHAIN_SOUNDS = false; S.finale(5);
		eq(llamadas.join(), 'play:COMBO,later:MANA_GAIN,later:SUPER,later:PLUS', 'remate antes');
		llamadas.length = 0; S.counterTick(); eq(llamadas.length, 0, 'tick apagado');
		G.settings.NEW_CHAIN_SOUNDS = true; S.counterTick(); eq(/^play:COUNTER_TICK_[123]$/.test(llamadas[0]), true, 'tick encendido');
		eq(claves(3).includes('COUNTER_TICK_1') || claves(3).includes('COUNTER_TICK_2') || claves(3).includes('COUNTER_TICK_3'), false, 'con counterTick activo ya no hay tick de relleno');
	} finally { S.play = play; S.later = later; delete G.settings.FX; }
});
// ---- sonido propio de cada bono de maná (tools/sonido/sounds.py; opción Game.settings.NEW_BONUS_SOUNDS)
const BONOS = {  // bono (clave de Game.bonusKey) -> [clave de sonido, mín ms, máx ms]; ≈0,4–1,2 s: los pequeños más cortos, los grandes más épicos
	NEXO: ['BONUS_NEXO', 400, 1100], TEMPLANZA: ['BONUS_TEMPLANZA', 600, 1100], FURIA: ['BONUS_FURIA', 400, 900],
	EXHUMAR: ['BONUS_EXHUMAR', 500, 1000], OFRENDA: ['BONUS_OFRENDA', 500, 1000],
	PLUS: ['PLUS', 400, 800], SUPER: ['SUPER', 500, 1000], PRISMA: ['BONUS_PRISMA', 450, 900], AFINIDAD: ['BONUS_AFINIDAD', 600, 1100],
	ELEMENTAL: ['ELEMENTAL', 600, 1200], DOMINIO: ['BONUS_DOMINIO', 600, 1100], MATAGIGANTES: ['BONUS_MATAGIGANTES', 700, 1200],
	ULTRA: ['BONUS_ULTRA', 900, 1400], HUMILLACION: ['BONUS_HUMILLACION', 700, 1300], COMBO: ['COMBO', 900, 1500]
};
function infoWav(clave) {
	const b = fs.readFileSync(path.join(root, rutas[clave]));
	const datos = b.readUInt32LE(40);
	let pico = 0, silencio = true;
	for (let o = 44; o + 1 < 44 + datos; o += 2) { const v = Math.abs(b.readInt16LE(o)); if (v > pico) pico = v; if (v > 30) silencio = false; }
	return {ms: 1000 * datos / 2 / 44100, pico, silencio, b};
}
prueba('cada bono de maná tiene un sonido existente (registrado, WAV propio, duración razonable, sin saturar, con copia en tools/sonido/muestras/)', () => {
	const G = sb.Game;
	delete G.settings.NEW_BONUS_SOUNDS;
	eq(S.newBonusSounds(), true, 'por defecto: encendido');
	for (const tipo of Object.keys(BONOS)) {
		const [clave, min, max] = BONOS[tipo];
		eq(G.BONUS_SOUND[tipo], clave, 'Game.BONUS_SOUND[' + tipo + ']');
		if (!claves.includes(clave)) throw new Error(tipo + ': ' + clave + ' no está en Game.Sound');
		const f = path.join(root, rutas[clave]);
		if (!fs.existsSync(f)) throw new Error(tipo + ': falta ' + rutas[clave]);
		const w = infoWav(clave);
		if (w.ms < min || w.ms > max) throw new Error(tipo + ' (' + clave + ') dura ' + Math.round(w.ms) + ' ms (esperado ' + min + '–' + max + ')');
		if (w.silencio) throw new Error(tipo + ' está en silencio');
		if (w.pico > 32767 * Math.pow(10, -0.9 / 20)) throw new Error(tipo + ' supera −1 dBFS');
		if (clave.indexOf('BONUS_') === 0) {
			if (!/^sounds\/sfx-bonus-[a-z]+\.wav$/.test(rutas[clave])) throw new Error(clave + ' con nombre inesperado: ' + rutas[clave]);
			if (!fs.existsSync(path.join(root, 'tools/sonido/muestras', path.basename(rutas[clave])))) throw new Error(clave + ': falta la copia en tools/sonido/muestras/');
		}
	}
});
prueba('no hay dos bonos con el mismo archivo (ni el mismo contenido), todos los bonos del motor tienen sonido', () => {
	const archivos = {}, huellas = {};
	for (const tipo of Object.keys(BONOS)) {
		const clave = BONOS[tipo][0], f = rutas[clave];
		if (archivos[f]) throw new Error(tipo + ' y ' + archivos[f] + ' comparten ' + f);
		archivos[f] = tipo;
		const h = crypto.createHash('sha256').update(infoWav(clave).b).digest('hex');
		if (huellas[h]) throw new Error(tipo + ' y ' + huellas[h] + ' tienen el mismo contenido');
		huellas[h] = tipo;
	}
	eq(Object.keys(archivos).length, 15, 'bonos con sonido distinto');
	// todos los tipos que el motor emite (y los niveles de ELEMENTAL) están en el mapa
	const motor = fs.readFileSync(path.join(root, 'js/motor/engine.js'), 'utf8');
	const emitidos = new Set([...motor.matchAll(/(?:add\(|grantBonus\(state, events, )"([A-Z]+)"/g)].map(m => m[1]));
	for (const t of emitidos) if (!BONOS[t]) throw new Error('el motor emite el bono ' + t + ' y la prueba no lo conoce');
	for (const t of Object.keys(BONOS)) if (!sb.Game.BONUS_SOUND_OWN[t]) throw new Error(t + ' no está en Game.BONUS_SOUND_OWN');
});
prueba('NEW_BONUS_SOUNDS: false vuelve al mapa anterior (varios bonos comparten sonido) y todo sigue existiendo; true vuelve a los propios', () => {
	const G = sb.Game, antes = {NEXO: 'MANA_GAIN', TEMPLANZA: 'MANA_GAIN', FURIA: 'MANA_GAIN', EXHUMAR: 'GRAVEYARD', OFRENDA: 'BANISH',
		PLUS: 'PLUS', DOMINIO: 'PLUS', SUPER: 'SUPER', MATAGIGANTES: 'SUPER', ELEMENTAL: 'ELEMENTAL', ULTRA: 'COMBO', HUMILLACION: 'COMBO', COMBO: 'COMBO',
		PRISMA: 'ELEMENTAL', AFINIDAD: 'ELEMENTAL'};
	G.settings.NEW_BONUS_SOUNDS = false;
	try {
		eq(S.newBonusSounds(), false);
		for (const t of Object.keys(antes)) { eq(G.BONUS_SOUND[t], antes[t], 'apagado: ' + t); if (!claves.includes(antes[t])) throw new Error(antes[t] + ' no existe'); }
		G.settings.NEW_BONUS_SOUNDS = true;
		for (const t of Object.keys(BONOS)) eq(G.BONUS_SOUND[t], BONOS[t][0], 'encendido: ' + t);
		// bonusSoundKey: ELEMENTAL se reparte por nivel (1 PRISMA, 2 AFINIDAD, 3 ELEMENTAL); sin Game.bonusKey cae al tipo
		const llave = {ELEMENTAL: ['ELEMENTAL', 'PRISMA', 'AFINIDAD', 'ELEMENTAL']};
		G.bonusKey = b => b.tipo === 'ELEMENTAL' ? llave.ELEMENTAL[b.nivel] || 'ELEMENTAL' : b.tipo;
		eq(S.bonusSoundKey({tipo: 'ELEMENTAL', nivel: 1}), 'BONUS_PRISMA'); eq(S.bonusSoundKey({tipo: 'ELEMENTAL', nivel: 2}), 'BONUS_AFINIDAD');
		eq(S.bonusSoundKey({tipo: 'ELEMENTAL', nivel: 3}), 'ELEMENTAL'); eq(S.bonusSoundKey({tipo: 'ULTRA'}), 'BONUS_ULTRA');
		G.settings.NEW_BONUS_SOUNDS = false;
		eq(S.bonusSoundKey({tipo: 'ELEMENTAL', nivel: 1}), 'ELEMENTAL', 'apagado: PRISMA suena como antes');
		delete G.bonusKey;
		eq(S.bonusSoundKey({tipo: 'NEXO'}), 'MANA_GAIN', 'sin Game.bonusKey usa el tipo');
	} finally { G.settings.NEW_BONUS_SOUNDS = true; delete G.bonusKey; }
});
// ---- MÚSICA POR PISTAS (11-dic-2026)
const musicaTool = require(path.join(root, 'tools/musica.js'));
prueba('tools/musica.js: lista por orden numérico (bgm2 < bgm10), ignora otros nombres, carpeta inexistente = listas vacías; formato del archivo generado', () => {
	const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'trika-musica-'));
	try {
		for (const n of ['bgm10.wav', 'bgm2.mp3', 'bgm1.ogg', 'menu2.mp3', 'menu10.wav', 'menu1.wav', 'otra.wav', 'bgm.mp3', 'bgmX.wav', 'bgm3.txt', 'notas.txt', 'BGM3.WAV', 'xbgm4.wav'])
			fs.writeFileSync(path.join(dir, n), 'x');
		const l = musicaTool.listar(dir);
		eq(l.partida.join(','), ['bgm1.ogg', 'bgm2.mp3', 'BGM3.WAV', 'bgm10.wav'].map(n => 'sounds/musica/' + n).join(','), 'partida');
		eq(l.menu.join(','), ['menu1.wav', 'menu2.mp3', 'menu10.wav'].map(n => 'sounds/musica/' + n).join(','), 'menú');
		eq(JSON.stringify(musicaTool.listar(path.join(dir, 'no_existe'))), '{"partida":[],"menu":[],"intensa":[]}', 'carpeta inexistente');
		const src = musicaTool.generar(l);
		eq(src.charCodeAt(0) === 0xFEFF || src.includes('\r'), false, 'LF y sin BOM');
		eq(/^\/\/ GENERADO por tools\/musica\.js/.test(src), true, 'cabecera');
		const s2 = {Game: {}}; vm.createContext(s2); vm.runInContext(src, s2);
		eq(JSON.stringify(s2.Game.MUSICA_ARCHIVOS.partida), JSON.stringify(l.partida), 'se evalúa igual');
	} finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
prueba('js/datos/musica.js: listas con nombres bgmN/menuN que existen; se carga antes de sound.js en index.html y test/entorno.js', () => {
	const L = sb.Game.MUSICA_ARCHIVOS;
	eq(Array.isArray(L.partida) && Array.isArray(L.menu), true, 'dos listas');
	for (const u of L.partida.concat(L.menu, L.intensa || [])) {
		if (!/^sounds\/musica\/(bgm|menu|intensa)\d+\.(wav|mp3|ogg)$/i.test(u)) throw new Error('nombre inesperado: ' + u);
		if (!fs.existsSync(path.join(root, u))) throw new Error('falta ' + u);
	}
	for (const f of ['index.html', 'test/entorno.js']) {
		const src = fs.readFileSync(path.join(root, f), 'utf8');
		eq(src.indexOf('js/datos/musica.js') > 0 && src.indexOf('js/datos/musica.js') < src.indexOf('js/sonido/sound.js'), true, f);
	}
});

/** Sandbox de sound.js con reloj y temporizadores falsos y un Howl de mentira: sirve para ver qué pista suena y cuándo. */
function sandboxMusica(listas, silencio) {
	const reloj = {t: 1000, timers: []};
	const vivos = [];
	function Howl(o) {
		const h = this; h.o = o; h.url = o.urls[0]; h.sonando = false; h.descargado = false; h.fundiendo = false; h._audioNode = [{paused: true}];
		h.play = () => { h.sonando = true; h._audioNode[0].paused = false; };
		h.stop = () => { h.sonando = false; h._audioNode[0].paused = true; };
		h.unload = () => { h.stop(); h.descargado = true; };
		h.fade = () => { h.fundiendo = true; };
		h.volume = () => {};
		vivos.push(h);
	}
	const s = {Game: {settings: {SOUND: 0.8, MUSIC: 0.6}, isMuted: !!silencio, MUSICA_ARCHIVOS: listas},
		Date: {now: () => reloj.t}, Math, Array, Howl, Howler: {mute() {}, unmute() {}}, window: {addEventListener() {}},
		setTimeout: (fn, ms) => { reloj.timers.push({t: reloj.t + (ms || 0), fn}); },
		document: {getElementById: () => ({addEventListener() {}, textContent: '', setAttribute() {}})}};
	vm.createContext(s);
	vm.runInContext(fs.readFileSync(path.join(root, 'js/sonido/sound.js'), 'utf8'), s);
	const M = {
		S: s.Game.Sound, vivos, G: s.Game,
		sonando: () => vivos.filter(h => h.sonando && !h.descargado),
		cargadas: () => vivos.filter(h => !h.descargado),
		avanzar(ms) {   // ejecuta los temporizadores vencidos en orden
			const fin = reloj.t + ms;
			for (;;) {
				const sig = reloj.timers.filter(x => x.t <= fin).sort((a, b) => a.t - b.t)[0];
				if (!sig) break;
				reloj.timers.splice(reloj.timers.indexOf(sig), 1); reloj.t = Math.max(reloj.t, sig.t); sig.fn();
				if (M.sonando().length > 1) throw new Error('dos pistas sonando a la vez');
			}
			reloj.t = fin;
		},
		cargar(h) { h.o.onload(); if (M.sonando().length > 1) throw new Error('dos pistas sonando a la vez'); },
		ultimo() { return vivos[vivos.length - 1]; }
	};
	return M;
}
const LP = ['sounds/musica/bgm1.wav', 'sounds/musica/bgm2.mp3', 'sounds/musica/bgm3.ogg'], LM = ['sounds/musica/menu1.wav', 'sounds/musica/menu2.mp3'];
prueba('música: menú y partida eligen su lista; la de menú no cambia al repetirla; partida nunca repite la anterior (barajado por vueltas); siempre ≤ 1 sonando', () => {
	const M = sandboxMusica({partida: LP, menu: LM});
	M.S.musica('menu'); const m1 = M.ultimo(); M.cargar(m1);
	eq(LM.includes(m1.url), true, 'menú de la lista de menú'); eq(M.sonando().length, 1, 'suena la de menú'); eq(m1.o.loop, true, 'en bucle');
	const n = M.vivos.length; M.S.musica('menu'); eq(M.vivos.length, n, 'menú otra vez: no carga otra');
	const vistas = [];
	for (let i = 0; i < 9; i++) {
		M.S.musica('partida'); const h = M.ultimo(); M.cargar(h); M.avanzar(700);
		eq(LP.includes(h.url), true, 'partida de la lista de partida'); eq(M.sonando().length, 1, 'una sola'); eq(M.sonando()[0], h, 'es la nueva');
		vistas.push(h.url);
	}
	for (let i = 1; i < vistas.length; i++) eq(vistas[i] !== vistas[i - 1], true, 'repite la anterior en ' + i);
	for (let v = 0; v < 3; v++) eq(new Set(vistas.slice(3 * v, 3 * v + 3)).size, 3, 'la vuelta ' + v + ' agota la lista sin repetir');
	eq(M.cargadas().length, 1, 'las anteriores se descargan');
	M.S.musica('menu'); const m2 = M.ultimo(); M.cargar(m2); M.avanzar(700);
	eq(LM.includes(m2.url) && M.sonando()[0] === m2, true, 'al volver al menú suena la de menú');
	// una sola pista en la lista: se repite (no hay otra), pero no falla
	const U = sandboxMusica({partida: [LP[0]], menu: []});
	U.S.musica('partida'); U.cargar(U.ultimo()); U.S.musica('partida'); U.avanzar(700); U.cargar(U.ultimo()); U.avanzar(700); eq(U.sonando().length, 1, 'lista de una pista');
});
prueba('música dinámica: rota la pista de partida cada 3 min con transición (nunca dos), pasa a intensa con vida <= 6 una vez y no actúa en el menú', () => {
	const LI = ['sounds/musica/intensa1.ogg', 'sounds/musica/intensa2.ogg'];
	const M = sandboxMusica({partida: LP, menu: LM, intensa: LI});
	M.S.musica('menu'); M.cargar(M.ultimo()); const n0 = M.vivos.length;
	M.avanzar(200000); M.S.pulsoMusica(1); eq(M.vivos.length, n0, 'en el menú no rota ni pasa a intensa');
	M.S.musica('partida'); const a = M.ultimo(); M.cargar(a); M.avanzar(700);
	M.S.pulsoMusica(20); eq(M.vivos.length, n0 + 1, 'antes de 3 min no cambia');
	M.avanzar(180000); M.S.pulsoMusica(20); const b = M.ultimo();
	eq(b !== a && LP.includes(b.url) && b.url !== a.url, true, 'a los 3 min, otra de partida'); eq(a.fundiendo, true, 'la anterior sale con fundido');
	M.cargar(b); eq(b.sonando, false, 'la nueva espera la transición'); M.avanzar(2100); eq(b.sonando && a.descargado, true, 'entra la nueva');
	M.S.pulsoMusica(20); eq(M.ultimo(), b, 'no vuelve a cambiar enseguida');
	M.S.pulsoMusica(6); const c = M.ultimo(); eq(LI.includes(c.url) && M.S.tipoMusica() === 'intensa', true, 'vida 6: intensa');
	M.cargar(c); M.avanzar(2100); M.S.pulsoMusica(3); eq(M.ultimo(), c, 'ya intensa: no cambia por la vida');
	M.avanzar(180000); M.S.pulsoMusica(3); eq(LI.includes(M.ultimo().url) && M.ultimo() !== c, true, 'rota entre intensas');
	// sin pistas intensas: con poca vida pasa a otra de partida distinta de la que suena
	const P = sandboxMusica({partida: LP, menu: []});
	P.S.musica('partida'); const x = P.ultimo(); P.cargar(x); P.avanzar(700); P.S.pulsoMusica(2);
	eq(P.ultimo() !== x && LP.includes(P.ultimo().url) && P.ultimo().url !== x.url, true, 'sin intensas: otra de partida');
	// una sola pista: no rota
	const U = sandboxMusica({partida: [LP[0]], menu: []});
	U.S.musica('partida'); U.cargar(U.ultimo()); const k = U.vivos.length; U.avanzar(400000); U.S.pulsoMusica(20); eq(U.vivos.length, k, 'una sola pista: no rota');
});
prueba('música: el fundido deja salir a la anterior antes de que entre la nueva (nunca dos), y se descarta la carga tardía de una pista ya sustituida', () => {
	const M = sandboxMusica({partida: LP, menu: LM});
	M.S.musica('partida'); const a = M.ultimo(); M.cargar(a); eq(a.sonando, true, 'A suena');
	M.S.musica('partida'); const b = M.ultimo();
	eq(a.fundiendo, true, 'A se funde'); M.cargar(b);   // B carga durante el fundido de A
	eq(b.sonando, false, 'B espera a que acabe el fundido'); eq(M.sonando().length, 1, 'solo A');
	M.avanzar(300); eq(M.sonando().length, 1, 'a mitad del fundido sigue solo A');
	M.avanzar(500); eq(a.descargado, true, 'A descargada'); eq(b.sonando, true, 'B entra'); eq(M.sonando().length, 1, 'solo B');
	// tres peticiones seguidas sin que cargue ninguna, y luego cargan en desorden (la primera, tarde)
	M.S.musica('menu'); const c = M.ultimo(); M.S.musica('partida'); const d = M.ultimo(); M.S.musica('menu'); const e = M.ultimo();
	M.cargar(e); M.avanzar(700); M.cargar(d); M.cargar(c); M.avanzar(1500);
	eq(M.sonando().length, 1, 'tras cargas tardías, una sola'); eq(M.sonando()[0], e, 'la actual es la última pedida');
	eq(c.descargado && d.descargado, true, 'las tardías se descargan sin sonar'); eq(c.sonando || d.sonando, false);
	// la tardía llega durante el fundido pendiente de la actual
	M.S.musica('partida'); const f = M.ultimo(); M.S.musica('partida'); const g = M.ultimo();
	M.cargar(g); M.cargar(f); M.avanzar(2000);
	eq(M.sonando().length === 1 && M.sonando()[0] === g, true, 'solo la última'); eq(f.descargado, true, 'la anterior, descartada');
});
prueba('música: con el sonido apagado no suena hasta encenderlo; sin pistas queda en silencio sin fallar; una pista que no carga prueba otra', () => {
	const M = sandboxMusica({partida: LP, menu: LM}, true);
	M.S.musica('partida'); M.cargar(M.ultimo()); eq(M.sonando().length, 0, 'apagado: no suena');
	M.G.isMuted = false; M.S.startBgm(); eq(M.sonando().length, 1, 'al encender suena');
	const V = sandboxMusica({partida: [], menu: []});
	V.S.musica('menu'); V.S.musica('partida'); eq(V.vivos.length, 0, 'sin pistas no se crea nada'); V.S.startBgm(); V.S.toggle && 0;
	const sinLista = sandboxMusica({});
	sinLista.S.musica('partida'); eq(sinLista.vivos.length, 0, 'sin Game.MUSICA_ARCHIVOS');
	const F = sandboxMusica({partida: LP.slice(0, 2), menu: []});
	F.S.musica('partida'); const x = F.ultimo();
	for (let i = 0; i <= F.S.bgmRetries; i++) { F.vivos[F.vivos.length - 1].o.onloaderror(); F.avanzar(2100); }
	const otra = F.ultimo(); eq(otra.url !== x.url, true, 'prueba la otra pista'); F.cargar(otra); eq(F.sonando()[0], otra, 'suena la otra');
});console.log(ok + ' pruebas correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
