// Lleva al juego la propuesta «el mundo vivo» YA APROBADA por el usuario. Uso: node tools/sonido/integrar_mundo.js [--sin "The Britons, molino, mujer-risa-2"]
// Copia tools/sonido/propuesta_mundo/ a sounds/{musica,ambiente,voces}/ (la música, con los números siguientes de calmaN, bgmN e intensaN: nunca sustituye
// a ninguna), rehace las listas (tools/musica.js) y escribe las filas de CREDITOS.md para pegarlas.
'use strict';
const fs = require('fs'), path = require('path'), {spawnSync} = require('child_process');
const raiz = path.join(__dirname, '..', '..'), origen = path.join(__dirname, 'propuesta_mundo'), a = process.argv.indexOf('--sin');
const sin = new Set(a < 0 ? [] : String(process.argv[a + 1] || '').split(',').map(s => s.trim()).filter(Boolean));
const lista = JSON.parse(fs.readFileSync(path.join(origen, 'lista.js'), 'utf8').replace(/^[^=]*=/, '').replace(/;\s*$/, ''));
const nombre = s => s.tipo === 'musica' ? s.titulo : s.clave, dir = t => path.join(raiz, 'sounds', t);
const malos = [...sin].filter(n => !lista.some(s => nombre(s) === n));
if (malos.length) { console.error('No están en la propuesta: ' + malos.join(', ')); process.exit(1); }
['musica', 'ambiente', 'voces'].forEach(t => fs.mkdirSync(dir(t), {recursive: true}));
const ultimo = n => Math.max(0, ...fs.readdirSync(dir('musica')).map(f => { const m = new RegExp('^' + n + '(\\d+)\\.').exec(f); return m ? Number(m[1]) : 0; }));
const num = {calma: ultimo('calma'), bgm: ultimo('bgm'), intensa: ultimo('intensa')}, filas = [];
let copiados = 0;
for (const s of lista) {
	if (sin.has(nombre(s))) continue;
	const de = path.join(origen, s.archivo);
	let a = path.join(raiz, 'sounds', s.archivo);
	if (s.tipo === 'musica') { const n = s.nivel + (++num[s.nivel]); a = path.join(dir('musica'), n + '.mp3'); filas.push('| `' + n + '` | ' + s.titulo + ' | ' + s.autor + ' (FreePD) | CC0 |'); }
	fs.copyFileSync(de, a, s.tipo === 'musica' ? fs.constants.COPYFILE_EXCL : 0);
	copiados++;
}
spawnSync(process.execPath, [path.join(raiz, 'tools/musica.js')], {stdio: 'inherit'});
console.log(copiados + ' archivos copiados.\nFilas para CREDITOS.md:\n' + filas.join('\n'));
