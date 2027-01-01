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
		if (/^sounds\/escenas\/[a-z0-9-]+\.mp3$/.test(S[k][0])) {   // los de las escenas de la Historia van en mp3 (pesan diez veces menos)
			eq(b.length > 2000 && (b.toString('ascii', 0, 3) === 'ID3' || b[0] === 0xFF), true, k + ' es MP3'); continue;
		}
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
	for (const f of ['js/juego/main.js', 'js/juego/tutorial.js', 'js/grafica/fx.js', 'js/grafica/victorias.js', 'js/interfaz/viewer.js', 'js/interfaz/titulo.js', 'js/interfaz/mazos.js', 'js/red/red_ui.js']) {
		const src = fs.readFileSync(path.join(root, f), 'utf8');
		for (const m of src.matchAll(/Game\.Sound\.(?:play|later)\("([A-Z_]+)"/g)) pedidos.add(m[1]);
		for (const m of src.matchAll(/Game\.Sound\.([A-Z_]+)\.play\(/g)) pedidos.add(m[1]);
		for (const m of src.matchAll(/(?:^|[^.\w])sound\("([A-Z_]+)"\)/g)) pedidos.add(m[1]);
	}
	for (const k of vm.runInContext('SOUND_ELEMENT_KEYS', sb)) if (k) pedidos.add(k);
	const variantes = vm.runInContext('SONIDO_VARIANTES', sb);
	for (const k of Object.keys(variantes)) { pedidos.delete(k); for (let i = 1; i <= variantes[k]; i++) pedidos.add(k + '_' + i); }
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
prueba('elegir y colocar alternan sus variantes: nunca la misma dos veces seguidas y salen todas', () => {
	const guarda = {}, oidos = [];
	for (const i of [1, 2, 3]) { guarda[i] = S['PLACE_' + i]; S['PLACE_' + i] = {play: () => oidos.push(i)}; }
	try { for (let i = 0; i < 60; i++) S.play('PLACE'); } finally { for (const i of [1, 2, 3]) S['PLACE_' + i] = guarda[i]; }
	eq(oidos.length, 60, 'siempre suena algo');
	eq(oidos.some((v, i) => i && v === oidos[i - 1]), false, 'sin repetir seguidas');
	eq(new Set(oidos).size, 3, 'salen las tres');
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
	RETORNO: ['RETORNO', 900, 2600], EXHUMAR: ['EXHUMAR', 500, 2100], OFRENDA: ['BONUS_OFRENDA', 500, 1000],
	PLUS: ['PLUS', 400, 800], SUPER: ['SUPER', 500, 1000], PRISMA: ['BONUS_PRISMA', 450, 900], AFINIDAD: ['BONUS_AFINIDAD', 600, 1100],
	ELEMENTAL: ['ELEMENTAL', 600, 1200], DOMINIO: ['BONUS_DOMINIO', 600, 1100],
	ULTRA: ['ULTRA', 900, 1500], TRIADA: ['TRIADA', 400, 1600], PRIMER_GOLPE: ['PRIMER_GOLPE', 400, 1600], ASEDIO: ['ASEDIO', 400, 1600],
	RACHA: ['RACHA_1', 400, 1600], RESILIENCIA: ['RESILIENCIA', 400, 1600], HUMILLACION: ['BONUS_HUMILLACION', 700, 1300], COMBO: ['COMBO', 900, 1500]
};
/** Claves reales de un sonido: sus variantes (CLAVE_1, CLAVE_2...) o él mismo. */
const variantesDe = k => { const n = vm.runInContext('SONIDO_VARIANTES', sb)[k]; return n ? Array.from({length: n}, (_, i) => k + '_' + (i + 1)) : [k]; };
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
		const [base, min, max] = BONOS[tipo];
		eq(G.BONUS_SOUND[tipo], base, 'Game.BONUS_SOUND[' + tipo + ']');
		for (const clave of variantesDe(base)) {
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
	}
});
prueba('RACHA tiene un sonido por nivel (2 a 6 o más turnos) y el multiplicador el suyo: existen, con copia en muestras/ y sin repetir contenido', () => {
	eq([undefined, 2, 3, 4, 5, 6, 9].map(n => S.bonusSoundKey({tipo: 'RACHA', nivel: n})).join(), 'RACHA_1,RACHA_1,RACHA_2,RACHA_3,RACHA_4,RACHA_5,RACHA_5');
	const vistos = new Set();
	for (const k of ['RACHA_1', 'RACHA_2', 'RACHA_3', 'RACHA_4', 'RACHA_5'].concat(variantesDe('MULTIPLICA'))) {
		const w = infoWav(k); eq(w.silencio, false, k); eq(w.ms >= 400 && w.ms <= 1600, true, k + ' dura ' + w.ms);
		vistos.add(crypto.createHash('sha256').update(w.b).digest('hex'));
		eq(fs.existsSync(path.join(root, 'tools/sonido/muestras', path.basename(rutas[k]))), true, k + ' en muestras/');
	}
	eq(vistos.size, 7, 'todos distintos');
});
prueba('no hay dos bonos con el mismo archivo (ni el mismo contenido), todos los bonos del motor tienen sonido', () => {
	const archivos = {}, huellas = {};
	for (const tipo of Object.keys(BONOS)) {
		for (const clave of variantesDe(BONOS[tipo][0])) {
		const f = rutas[clave];
		if (archivos[f]) throw new Error(tipo + ' y ' + archivos[f] + ' comparten ' + f);
		archivos[f] = tipo;
		const h = crypto.createHash('sha256').update(infoWav(clave).b).digest('hex');
		if (huellas[h]) throw new Error(tipo + ' y ' + huellas[h] + ' tienen el mismo contenido');
		huellas[h] = tipo;
		}
	}
	eq(Object.keys(archivos).length, 28, 'archivos distintos (14 tipos con uno, 5 con dos variantes y EXHUMAR con cuatro)');
	// todos los tipos que el motor emite (y los niveles de ELEMENTAL) están en el mapa
	const motor = fs.readFileSync(path.join(root, 'js/motor/engine.js'), 'utf8');
	const emitidos = new Set([...motor.matchAll(/(?:add\(|grantBonus\(state, events, )"([A-Z]+)"/g)].map(m => m[1]));
	// VÍNCULO y UMBRAL comparten un sonido existente
	const SIN_SONIDO_PROPIO = ['VINCULO', 'UMBRAL'];
	for (const t of SIN_SONIDO_PROPIO) {
		if (!emitidos.has(t)) throw new Error('el motor ya no emite ' + t + ': actualiza SIN_SONIDO_PROPIO');
		const k = S.bonusSoundKey({tipo: t}); if (!claves.includes(k)) throw new Error(t + ': el sonido de reserva ' + k + ' no existe');
	}
	for (const t of emitidos) if (!BONOS[t] && SIN_SONIDO_PROPIO.indexOf(t) < 0) throw new Error('el motor emite el bono ' + t + ' y la prueba no lo conoce');
	for (const t of Object.keys(BONOS)) if (!sb.Game.BONUS_SOUND_OWN[t]) throw new Error(t + ' no está en Game.BONUS_SOUND_OWN');
});
prueba('NEW_BONUS_SOUNDS: false vuelve al mapa anterior (varios bonos comparten sonido) y todo sigue existiendo; true vuelve a los propios', () => {
	const G = sb.Game, antes = {NEXO: 'MANA_GAIN', TEMPLANZA: 'MANA_GAIN', FURIA: 'MANA_GAIN', EXHUMAR: 'GRAVEYARD', OFRENDA: 'BANISH',
		PLUS: 'PLUS', DOMINIO: 'PLUS', SUPER: 'SUPER', ELEMENTAL: 'ELEMENTAL', ULTRA: 'COMBO', HUMILLACION: 'COMBO', COMBO: 'COMBO',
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
		eq(S.bonusSoundKey({tipo: 'ELEMENTAL', nivel: 3}), 'ELEMENTAL'); eq(S.bonusSoundKey({tipo: 'ULTRA'}), 'ULTRA');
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
		eq(JSON.stringify(musicaTool.listar(path.join(dir, 'no_existe'))), '{"partida":[],"calma":[],"menu":[],"intensa":[],"victoria":[],"derrota":[],"escena":[]}', 'carpeta inexistente');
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
	for (const u of L.partida.concat(L.menu, L.intensa, L.victoria, L.derrota, L.escena)) {
		if (!/^sounds\/musica\/(bgm|calma|menu|intensa|victoria|derrota|escena)\d+\.(wav|mp3|ogg)$/i.test(u)) throw new Error('nombre inesperado: ' + u);
		if (!fs.existsSync(path.join(root, u))) throw new Error('falta ' + u);
	}
	for (const f of ['index.html', 'test/entorno.js']) {
		const src = fs.readFileSync(path.join(root, f), 'utf8');
		eq(src.indexOf('js/datos/musica.js') > 0 && src.indexOf('js/datos/musica.js') < src.indexOf('js/sonido/sound.js'), true, f);
	}
});

/** Sandbox de sound.js con reloj y temporizadores falsos y un Audio de mentira: sirve para ver qué pista suena y cuándo. */
function sandboxMusica(listas, o) {
	o = o || {};
	const reloj = {t: 1000, timers: []}, nodos = [];
	function Audio() {
		const a = this, ev = {}; a.paused = true; a.ended = false; a.volume = 1; a.plays = 0; let src = '';
		Object.defineProperty(a, 'src', {get: () => src, set: v => { src = v; a.ended = false; }});   // como el navegador: cargar otra pista borra «ended»
		 nodos.push(a);
		a.addEventListener = (n, f) => { ev[n] = f; };
		a.acaba = () => { a.paused = true; a.ended = true; ev.ended(); };
		a.play = () => { if (o.bloqueado) return Promise.reject(new Error('bloqueado')); a.plays++; a.paused = false; a.ended = false; return Promise.resolve(); };
		a.pause = () => { a.paused = true; };
		a.removeAttribute = () => { a.src = ''; };
		a.error = () => { a.paused = true; ev.error(); };
	}
	const s = {Game: {settings: {SOUND: 0.8, MUSIC: 0.6}, isMuted: !!o.silencio, MUSICA_ARCHIVOS: listas},
		Date: {now: () => reloj.t}, Math, Array, Audio, Howl: function() {}, Howler: {mute() {}, unmute() {}}, window: {addEventListener() {}},
		setTimeout: (fn, ms) => { reloj.timers.push({t: reloj.t + (ms || 0), fn}); },
		document: {getElementById: () => ({addEventListener() {}, textContent: '', setAttribute() {}})}};
	vm.createContext(s);
	vm.runInContext(fs.readFileSync(path.join(root, 'js/sonido/sound.js'), 'utf8'), s);
	s.Game.Sound.updateIcon = () => {};
	return {S: s.Game.Sound, G: s.Game, nodos, o,
		get n() { return nodos[0]; },
		suena() { return nodos.length && !nodos[0].paused ? nodos[0].src : ''; },
		avanzar(ms) {
			const fin = reloj.t + ms;
			for (;;) {
				const sig = reloj.timers.filter(x => x.t <= fin).sort((a, b) => a.t - b.t)[0];
				if (!sig) break;
				reloj.timers.splice(reloj.timers.indexOf(sig), 1); reloj.t = Math.max(reloj.t, sig.t); sig.fn();
			}
			reloj.t = fin;
		}};
}
const mus = (n, k) => Array.from({length: k}, (_, i) => 'sounds/musica/' + n + (i + 1) + '.mp3');
const LISTAS = {partida: mus('bgm', 7), menu: mus('menu', 1), intensa: mus('intensa', 3), victoria: mus('victoria', 2), derrota: mus('derrota', 2)};
prueba('música: un solo reproductor aunque se entre y salga de partidas, con clics y vueltas de por medio (antes sonaban dos a la vez)', () => {
	const M = sandboxMusica(LISTAS);
	for (let i = 0; i < 12; i++) {
		M.S.musica('menu'); M.S.startBgm(); M.avanzar(i % 3 ? 900 : 100);
		M.S.musica('partida'); M.S.startBgm(); M.avanzar(i % 2 ? 900 : 200); M.S.startBgm();
	}
	M.avanzar(1000);
	eq(M.nodos.length, 1, 'un solo <audio>'); eq(/bgm/.test(M.suena()), true, 'suena la última pedida'); eq(M.n.volume, 0.6, 'a su volumen');
	eq(M.n.loop, false, 'con varias pistas no hay bucle: al acabar entra otra');
	const antes = M.n.plays; M.S.startBgm(); M.S.startBgm(); eq(M.n.plays, antes, 'startBgm repetido no hace nada');
	M.S.musica('menu'); M.avanzar(900); const p = M.n.plays; M.S.musica('menu'); M.avanzar(900);
	eq(M.n.plays === p && /menu1/.test(M.suena()), true, 'la de menú sigue sin reiniciarse');
});
prueba('música: cada partida nueva empieza con otra pista de inicio; la anterior se funde antes de cambiar', () => {
	const M = sandboxMusica(LISTAS), vistas = [];
	for (let i = 0; i < 9; i++) { M.S.musica('partida'); M.avanzar(700); vistas.push(M.suena()); }
	for (let i = 1; i < 9; i++) eq(vistas[i] !== vistas[i - 1], true, 'repite la anterior en ' + i);
	for (let v = 0; v < 3; v++) eq(vistas.slice(3 * v, 3 * v + 3).sort().join().replace(/\D+/g, ' ').trim(), '2 3 3 3 7 3', 'vuelta ' + v + ': bgm2, 3 y 7');
	const a = M.suena(); M.S.musica('partida'); M.avanzar(300);
	eq(M.suena(), a, 'a mitad del fundido sigue la anterior'); eq(M.n.volume < 0.6 && M.n.volume > 0, true, 'bajando');
	M.avanzar(400); eq(M.suena() !== a && M.n.volume === 0.6, true, 'entra la nueva');
});
prueba('música dinámica: sube de nivel con la fase de la tensión (0 inicio, 1 media, 2 intensa), no baja, cambia de pista solo al acabar la que suena y no actúa en el menú ni al final', () => {
	const M = sandboxMusica(LISTAS), S = M.S;
	S.musica('menu'); M.avanzar(200000); S.pulsoMusica(2); eq(S.tipoMusica(), 'menu');
	S.musica('partida'); S.pulsoMusica(2); eq(S.tipoMusica(), 'partida', 'espera a que acabe el cambio en curso'); M.avanzar(700);
	S.pulsoMusica(0); eq(S.tipoMusica(), 'partida', 'inicio'); S.pulsoMusica('x'); eq(S.tipoMusica(), 'partida', 'valor raro = inicio');
	const a = M.suena(); M.avanzar(30000); M.n.acaba(); eq(M.suena(), a, 'corta (30 s): suena dos veces'); M.avanzar(30000); S.pulsoMusica(0); eq(M.suena(), a, 'nunca se corta a la mitad');
	M.n.acaba(); eq(/bgm/.test(M.suena()) && M.suena() !== a && M.n.volume < 0.2, true, 'al acabar entra otra subiendo'); M.avanzar(1600); eq(M.n.volume, 0.6);
	S.pulsoMusica(1); M.avanzar(1900); eq(S.tipoMusica(), 'media'); M.avanzar(2100); eq(S.tipoMusica() + ' ' + /bgm[1456]\./.test(M.suena()), 'media true');
	S.pulsoMusica(0); eq(S.tipoMusica(), 'media', 'no baja');
	S.pulsoMusica(2); M.avanzar(4000); eq(S.tipoMusica() + ' ' + /intensa/.test(M.suena()), 'intensa true');
	S.musica('victoria'); M.avanzar(700); eq(/victoria/.test(M.suena()) && M.n.loop === false, true, 'final: una vez, sin bucle');
	S.pulsoMusica(2); eq(S.tipoMusica(), 'victoria');
	M.n.paused = true; M.n.ended = true; const p = M.n.plays; S.startBgm(); eq(M.n.plays, p, 'terminada: un clic no la repite');
	M.n.ended = false; S.musica('partida'); M.avanzar(100); eq(/bgm[237]\./.test(M.suena()), true, 'partida nueva: vuelve a empezar');
	const K = sandboxMusica(Object.assign({calma: mus('calma', 2)}, LISTAS)); K.S.musica('partida'); eq(/calma/.test(K.suena()), true, 'con calmaN empieza tranquila');
	eq(K.S.archivosMusica('media').length, 7, 'y todas las bgmN son moderadas');
	const P = sandboxMusica({partida: LISTAS.partida.slice(0, 1)});   // sin listas de nivel: usa la que haya
	P.S.musica('partida'); eq(P.n.loop, true, 'una sola pista: en bucle'); P.avanzar(400000); const q = P.n.plays; P.S.pulsoMusica(0); P.avanzar(3000); eq(P.n.plays, q, 'una sola pista: no rota');
});
prueba('música: apagada no suena hasta encenderla; bloqueada por el navegador entra con el clic; sin pistas, silencio; archivo roto, prueba otra', () => {
	const M = sandboxMusica(LISTAS, {silencio: true});
	M.S.musica('partida'); M.avanzar(700); eq(M.suena(), '', 'apagado');
	M.S.toggle(); eq(/bgm/.test(M.suena()), true, 'al encender suena'); M.S.toggle(); eq(M.suena(), '', 'al apagar se para');
	const B = sandboxMusica(LISTAS, {bloqueado: true});
	B.S.musica('menu'); eq(B.suena(), '', 'bloqueada'); B.o.bloqueado = false; B.S.startBgm(); eq(/menu1/.test(B.suena()), true, 'tras el clic');
	const V = sandboxMusica({}); V.S.musica('menu'); V.S.musica('partida'); V.S.startBgm(); V.avanzar(900); eq(V.suena(), '', 'sin pistas');
	const F = sandboxMusica(LISTAS); F.S.musica('partida'); const x = F.suena();
	for (let i = 0; i <= F.S.bgmRetries; i++) { F.n.error(); F.avanzar(2100); }
	eq(F.suena() !== x && /bgm/.test(F.suena()), true, 'prueba la otra pista'); eq(F.nodos.length, 1);
});
console.log(ok + ' pruebas correctas, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
