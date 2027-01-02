// La bienvenida ante los murales (js/interfaz/murales.js y aventura/escenas/prologo.txt, 1-ene-2027): cámara, detalle que se toca y bolsillo. Uso: node test/prueba_murales.js
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..');
const t = require('./entorno.js')(RAIZ), G = t.global('Game'), M = G.Murales, N = G.Novela, A = G.Aventura;
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const PANTALLAS = [[1366, 768], [1024, 768], [2560, 1080], [812, 375], [375, 812], [360, 640], [768, 1024]];
const antes = G.ESCENAS.prologo.s.antes, ops = [];
const recorrer = l => l.forEach(o => { ops.push(o); if (o.o === 'si') { recorrer(o.a); recorrer(o.b); } });
recorrer(antes);
/** Cuenta la bienvenida contestando con lo que diga `elige(id)`; devuelve los pasos con su fondo y su mirada. */
const contar = (elige, v) => {
	const S = N.crear('prologo', 'antes', v || A.vacio()), r = {S, pasos: []};
	for (let i = 0; i < 200; i++) {
		const p = N.avanzar(S);
		r.pasos.push({p, fondo: S.fondo, mirada: S.mirada, cuento: S.cuento});
		if (p.tipo === 'fin') return r;
		if (p.tipo === 'elige') cierto(N.elegir(S, elige(p.id)), p.id);
	}
	throw new Error('la escena no acaba');
};

prueba('la cámara nunca deja ver el borde de la pintura, en ninguna pantalla', () => {
	const miradas = ops.filter(o => o.o === 'mirada' && o.v.length);
	cierto(miradas.length > 15);
	PANTALLAS.forEach(([w, h]) => miradas.forEach(o => [false, true].forEach(q => M.tomas(o.v, w, h, q).forEach(c => {
		cierto(c[0] <= 0.01 && c[1] <= 0.01 && c[0] + M.ANCHO * c[2] >= w - 0.01 && c[1] + M.ALTO * c[2] >= h - 0.01, w + 'x' + h + ' ' + o.v + ': ' + c);
	}))));
});
prueba('con «Reducir efectos» hay una sola toma; sin él, de pie se recorre de lado a lado', () => {
	const m = [50, 40, 1.12, 1, 12, 86];
	let c = M.tomas(m, 375, 812, true); eq(c[0], c[1]);
	c = M.tomas(m, 375, 812, false); cierto(c[0][0] > c[1][0] + 300, 'de pie se mueve');
	c = M.tomas([], 375, 812, false); eq(c[0], c[1], 'para tocar, quieta');
});
prueba('los tres detalles caben en la pantalla, se pueden tocar con el dedo y no se pisan', () => {
	const e = ops.filter(o => o.o === 'elige' && o.z);
	eq(e.map(o => o.id), ['pr_mural']); eq([e[0].l.length, e[0].z.length], [3, 3]);
	PANTALLAS.forEach(([w, h]) => {
		const r = e[0].z.map(d => M.detalle(d, w, h));
		r.forEach((x, i) => {
			const visto = [Math.min(w, x[0] + x[2]) - Math.max(0, x[0]), Math.min(h * (h > w ? 0.72 : 0.78), x[1] + x[3]) - Math.max(0, x[1])];
			cierto(visto[0] >= 48 && visto[1] >= 48, w + 'x' + h + ' detalle ' + (i + 1) + ': ' + x);
			r.slice(i + 1).forEach(y => cierto(x[0] + x[2] <= y[0] + 1 || y[0] + y[2] <= x[0] + 1 || x[1] + x[3] <= y[1] + 1 || y[1] + y[3] <= x[1] + 1, w + 'x' + h + ': se pisan ' + x + ' y ' + y));
		});
	});
});
prueba('cada pintura existe y mide lo que espera la cámara, y toda mirada va sobre una pintura', () => {
	let fondo = '', vistas = {};
	ops.forEach(o => { if (o.o === 'fondo') fondo = o.v; if (o.o === 'mirada') { cierto(/^templo_/.test(fondo), 'mirada sobre ' + fondo); vistas[fondo] = 1; } });
	eq(Object.keys(vistas).sort(), Object.keys(G.FONDOS).filter(k => /^templo_/.test(k)).sort(), 'salen todas');
	Object.keys(vistas).forEach(k => {
		const b = fs.readFileSync(path.join(RAIZ, G.FONDOS[k][4])), tipo = b.toString('latin1', 12, 16);
		const m = tipo === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : tipo === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)];
		eq(m, [M.ANCHO, M.ALTO], k);
	});
});
prueba('cada detalle trae su frase y las tres respuestas llevan al mismo sitio, sin premio ni aviso', () => {
	const r = [0, 1, 2].map(i => contar(id => id === 'pr_mural' ? i : i));
	const frases = r.map(x => x.pasos.filter(y => y.p.tipo === 'di').map(y => y.p.t));
	cierto(frases.every(f => f.length === frases[0].length), 'igual de larga');
	eq(frases[0].filter((x, i) => x !== frases[1][i] || x !== frases[2][i]).length, 1, 'solo cambia una frase');
	r.forEach((x, i) => {
		eq([x.S.v.elecciones.pr_mural, x.S.v.elecciones.pr_bolsillo], [i, i]);
		eq([x.S.v.nudos, x.S.cartas.length, x.S.v.tendencia], [A.vacio().nudos, 0, A.vacio().tendencia]);
		cierto(!x.S.historial.some(h => h.q === 'tu' && /espíritus que corren|ave de fuego|manos y la carta/i.test(h.t)), 'mirar no es hablar');
	});
});
prueba('al volver a verla sale lo que se miró la primera vez, sin volver a preguntar', () => {
	const v = A.vacio(); v.elecciones.pr_mural = 2; v.elecciones.pr_bolsillo = 1;
	const r = contar(() => { throw new Error('no debe preguntar'); }, v);
	cierto(r.pasos.some(x => /Las manos no agarran la carta/.test(x.p.t || '')) && r.pasos.some(x => x.p.q === 'tu' && /cordel/.test(x.p.t)));
});
prueba('hasta que aparece Ulu no se la ve ni se la nombra, y los murales no llevan figuras encima', () => {
	const r = contar(() => 0), n = r.pasos.findIndex(x => x.p.q === 'ulu');
	cierto(n > 20);
	r.pasos.slice(0, n).forEach(x => { eq(x.cuento, 1); cierto(!/Ulu|Mentor/.test(x.p.t || ''), x.p.t); });
	cierto(!ops.some(o => o.o === 'entra'));
});
prueba('los textos aprobados por Yei están palabra por palabra', () => {
	const t = contar(() => 0).pasos.map(x => x.p.t || '').join('\n');
	['Nuestro mundo se llama Auren. Tiene bosques que escuchan y caminos que nadie ha terminado de andar.', 'Nadie le ha visto el rostro. Quien pintó esta pared dejó el hueco.', 'Se cuenta que así se salvó el mundo. Se cuenta.',
		'Las abuelas dicen que cada carta guarda el sueño de alguien. Nadie les hace mucho caso.', 'Al fondo queda una última pared, sin pintar. El yeso está fresco.\nAlguien ha dejado los pinceles.\n'].forEach(x => cierto(t.indexOf(x) >= 0, 'falta: ' + x));
});
console.log('Murales: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : ''));
process.exit(mal ? 1 : 0);
