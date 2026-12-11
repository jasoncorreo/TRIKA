// Genera tools/sonido/biblioteca/lista.js (la lee tools/sonido/escuchar_biblioteca.html) a partir de los archivos descargados en
// tools/sonido/biblioteca/musica y tools/sonido/biblioteca/efectos/<grupo>. Uso: node tools/sonido/biblioteca/generar_lista.js
const fs = require('fs'), path = require('path');
const aqui = __dirname;
const FUENTES = {
	'Loop_The_Old_Tower_Inn.wav': {titulo: 'The Old Tower Inn (bucle)', autor: 'RandomMind', licencia: 'CC0', url: 'https://opengameart.org/content/medieval-the-old-tower-inn', ambiente: 'Medieval, taberna tranquila'},
	'Loop_The_Bards_Tale.wav': {titulo: "The Bard's Tale (bucle)", autor: 'RandomMind', licencia: 'CC0', url: 'https://opengameart.org/content/medieval-the-bards-tale', ambiente: 'Fantasía, juglar'},
	'determined_pursuit_loop.wav': {titulo: 'Determined Pursuit (bucle)', autor: 'Emma_MA', licencia: 'CC0', url: 'https://opengameart.org/content/determined-pursuit-epic-orchestra-loop', ambiente: 'Orquesta épica, batalla'},
	'evil_awaits.mp3': {titulo: 'Evil Awaits', autor: 'bosslevelaudio', licencia: 'CC0 (una de varias licencias ofrecidas)', url: 'https://opengameart.org/content/evil-awaits', ambiente: 'Orquesta oscura, amenazante'}
};
const GRUPOS = {
	espadas: {nombre: 'Barridos de espada', autor: 'artisticdude', licencia: 'CC0', url: 'https://opengameart.org/content/swishes-sound-pack', comparar: ['sfx-line.wav', 'sfx-plus.wav']},
	fuego: {nombre: 'Elemento Fuego (ya en el juego)', autor: 'AntumDeluge', licencia: 'CC0', url: 'https://opengameart.org/content/fire-crackling', comparar: ['sfx-elem-fire.wav']},
	agua: {nombre: 'Elemento Agua: gotas, burbujas y salpicaduras', autor: 'rubberduck', licencia: 'CC0', url: 'https://opengameart.org/content/40-cc0-water-splash-slime-sfx', comparar: ['sfx-elem-water.wav']},
	tierra: {nombre: 'Elemento Tierra: terremoto, retumbo y piedras', autor: 'mieki256 (shake), cinameng (rumble), rubberduck (stones)', licencia: 'CC0', url: 'https://opengameart.org/content/earthquake-and-open-sesame', comparar: ['sfx-elem-earth.wav']},
	rayo: {nombre: 'Elemento Rayo: truenos', autor: 'WuxiaScrub (rain-thunder: el trueno está hacia el segundo 20), rubberduck (thunder_01)', licencia: 'CC0', url: 'https://opengameart.org/content/rain-long-thunder', comparar: ['sfx-elem-thunder.wav']},
	hielo: {nombre: 'Elemento Hielo: hielo que se rompe y hechizos de hielo', autor: 'IgnasD (LedasLuzta), artisticdude (freeze), bart (coldsnap, ice)', licencia: 'CC0', url: 'https://opengameart.org/content/ice-breakingshattering', comparar: ['sfx-elem-ice.wav']},
	viento: {nombre: 'Elemento Viento', autor: 'remaxim (short wind), IgnasD (Wind), SketchMan3 (woosh loop)', licencia: 'CC0', url: 'https://opengameart.org/content/short-wind-sound', comparar: ['sfx-elem-wind.wav']},
	veneno: {nombre: 'Elemento Veneno: burbujeo y pantano (no hay ácido CC0)', autor: 'BMacZero (bubbles), LokiF (bubbling)', licencia: 'CC0', url: 'https://opengameart.org/content/bubble-sound-effects', comparar: ['sfx-elem-poison.wav']},
	bosque: {nombre: 'Elemento Bosque: árbol que cruje y cae, madera (más crujidos: creak1-3 en el grupo RPG de Kenney)', autor: 'kheetor (chop-tree-fall), rubberduck (wood)', licencia: 'CC0', url: 'https://opengameart.org/content/tree-chop-fall-thud', comparar: ['sfx-elem-forest.wav']},
	magia: {nombre: 'Hechizos', autor: 'JaggedStone', licencia: 'CC0', url: 'https://opengameart.org/content/magic-spell-sfx', comparar: ['sfx-ability.wav', 'sfx-rare-reveal.wav']},
	kenney_rpg: {nombre: 'RPG (golpes, armas, cuero, puertas…)', autor: 'Kenney', licencia: 'CC0', url: 'https://opengameart.org/content/50-rpg-sound-effects', comparar: ['sfx-capture.wav', 'sfx-place.wav', 'sfx-damage.wav']}
};
const musica = fs.readdirSync(path.join(aqui, 'musica')).filter(f => /\.(wav|mp3|ogg)$/i.test(f)).sort()
	.map(f => Object.assign({archivo: 'biblioteca/musica/' + f, mb: +(fs.statSync(path.join(aqui, 'musica', f)).size / 1048576).toFixed(1)}, FUENTES[f] || {titulo: f}));
const efectos = Object.keys(GRUPOS).filter(g => fs.existsSync(path.join(aqui, 'efectos', g))).map(g => Object.assign({id: g}, GRUPOS[g], {
	archivos: fs.readdirSync(path.join(aqui, 'efectos', g)).filter(f => /\.(wav|ogg|flac|mp3)$/i.test(f)).sort((a, b) => a.localeCompare(b, 'es', {numeric: true}))
		.map(f => 'biblioteca/efectos/' + g + '/' + f)}));
fs.writeFileSync(path.join(aqui, 'lista.js'), '// Generado por tools/sonido/biblioteca/generar_lista.js: no editar a mano.\nwindow.TRIKA_BIBLIOTECA = ' +
	JSON.stringify({musica, efectos}, null, 1) + ';\n');
console.log('música: ' + musica.length + ' | efectos: ' + efectos.map(e => e.id + ' ' + e.archivos.length).join(', '));
