// Personajes pintados de la Aventura: índice al día y seis expresiones con el mismo lienzo. Uso: node test/prueba_personajes_arte.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), P = require('../tools/personajes_arte.js');
let ok = 0, mal = 0; const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + ' · ' + e.message); } };
const afirma = (c, m) => { if (!c) throw new Error(m); };
/** Ancho y alto de un WebP (VP8X, VP8L o VP8) sin decodificarlo. */
function medida(f) {
	const b = fs.readFileSync(f), t = b.toString('latin1', 12, 16);
	if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3), !!(b[20] & 16)];
	if (t === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 16383), 1 + (n >> 14 & 16383), !!(n >> 28 & 1)]; }
	return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383, false];
}
const { datos, malos } = P.indice(), caja = {}; vm.runInNewContext(fs.readFileSync(P.SALIDA, 'utf8'), caja);
const npcs = JSON.parse(fs.readFileSync(path.join(__dirname, '../aventura/npcs.json'), 'utf8')), ids = (Array.isArray(npcs) ? npcs : npcs.npcs || Object.keys(npcs).map(id => ({ id }))).map(n => n.id).concat('pyra');
prueba('el índice está al día (npm run personajes)', () => afirma(fs.readFileSync(P.SALIDA, 'utf8') === P.texto(datos), 'js/datos/personajes_arte.js no coincide con la carpeta'));
prueba('nombres de archivo válidos', () => afirma(!malos.length, malos.join(', ')));
prueba('cada imagen es de un NPC que existe', () => { const s = Object.keys(datos).filter(i => ids.indexOf(i) < 0); afirma(!s.length, s.join(', ')); });
// Los inscritos en el torneo solo salen en sus duelos: tres caras, la de siempre, la de ganar y la de perder (1-ene-2027); Sparky tiene además la sorpresa, y el anunciador, la duda y la emoción (1-ene-2027; la emoción lleva la clave «tristeza» y no es triste). Cualquier otro personaje lleva las seis.
const inscritos = Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '../aventura/economia.json'), 'utf8')).actividades).reduce((l, a) => l.concat(a.torneo ? a.torneo.inscritos.concat(a.torneo.anunciador || []) : []), []);
/** Los entrenadores del mundo: cinco caras, todas menos el enojo. */
const entrenadores = JSON.parse(fs.readFileSync(path.join(__dirname, '../aventura/npcs.json'), 'utf8')).npcs.filter(n => n.rol === 'entrenador').map(n => n.id), CINCO = 'neutral,alegre,sorpresa,tristeza,duda';
/** Quien sale en pocas escenas lleva solo las caras que usa el guion: {id: [nombre en el guion, expresiones]}. */
const POCAS = {anunciador: ['Felix Clarion', 'neutral,alegre,tristeza,duda'], sparky: ['Sparky', 'neutral,alegre,sorpresa,tristeza'], tabitha: ['Tabitha', 'neutral,alegre,sorpresa,duda'], celia: ['Celia', 'neutral,alegre,sorpresa,duda'], encapuchado: ['encapuchado', 'neutral,enojo,duda'], penny_fairweather: ['Penny', 'neutral,alegre,duda'], monty_flick: ['Monty', 'neutral,alegre,sorpresa,tristeza,duda']};
prueba('las seis expresiones (cinco en los entrenadores; tres en los inscritos del torneo; las del guion en quien sale poco), transparentes y con el mismo lienzo', () => {
	const m = []; Object.keys(datos).forEach(id => { if (POCAS[id] ? datos[id].e.join() !== POCAS[id][1] : entrenadores.indexOf(id) >= 0 ? datos[id].e.join() !== CINCO : inscritos.indexOf(id) >= 0 ? datos[id].e.join() !== 'neutral,alegre,tristeza' : datos[id].e.length !== 6) { m.push(id + ' tiene ' + datos[id].e.length); return; }
		const t = datos[id].e.map(e => medida(path.join(P.DIR, id + '_' + e + '.webp'))); if (t.some(x => x[0] !== t[0][0] || x[1] !== t[0][1] || !x[2])) m.push(id + ' con lienzos distintos o sin transparencia'); });
	Object.keys(datos).forEach(id => Object.keys(datos[id].v || {}).forEach(o => datos[id].v[o].forEach(e => { const a = medida(path.join(P.DIR, id + '_neutral.webp')), b = medida(path.join(P.DIR, id + '-' + o + '_' + e + '.webp')); const h = (datos[id].h || {})[o]; if (h ? b[1] !== Math.round(a[1] * h) || b[0] > a[0] * 1.02 : a[0] !== b[0] || a[1] !== b[1] || !b[2]) m.push(id + '-' + o + ' no encaja con su retrato de siempre'); })));
	afirma(!m.length, m.join('; '));
});
prueba('quien sale poco tiene todas las caras que pide el guion', () => {
	const dir = path.join(__dirname, '../aventura/escenas'), txt = fs.readdirSync(dir).filter(f => /\.txt$/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
	Object.keys(POCAS).filter(id => datos[id]).forEach(id => { const u = txt.match(new RegExp('\\b' + POCAS[id][0] + ' \\(([a-z]+)\\)', 'g')) || []; afirma(u.length, id + ' no sale'); u.forEach(x => { const e = /\(([a-z]+)\)/.exec(x)[1]; afirma(datos[id].e.indexOf(e) >= 0, id + ' no tiene ' + e); }); });
});
prueba('si falta una expresión se usa la neutral; sin imágenes, nada', () => {
	const G = caja.Game; G.PERSONAJES_ARTE = { x: { alto: 1, e: ['neutral', 'alegre'] } };
	afirma(/x_alegre\.webp$/.test(G.personajeArte('x', 'alegre')) && /x_neutral\.webp$/.test(G.personajeArte('x', 'duda')) && G.personajeArte('nadie', 'neutral') === '', 'respaldo incorrecto');
});
console.log('Personajes (arte): ' + ok + ' OK, ' + mal + ' fallidas'); process.exit(mal ? 1 : 0);
