// Perfil (js/juego/perfil.js, 30-dic-2026): se deduce de las respuestas ya dadas, sin guardar nada ni salir en pantalla. Uso: node test/prueba_perfil.js
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..');
const t = require('./entorno.js')(RAIZ), G = t.global('Game'), P = G.Perfil, A = G.Aventura;
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const elecciones = {};
const recorrer = l => l.forEach(o => { if (o.o === 'elige') elecciones[o.id] = o.l; if (o.o === 'si') { recorrer(o.a); recorrer(o.b); } if (o.o === 'varia') o.l.forEach(recorrer); });
Object.keys(G.ESCENAS).forEach(e => Object.keys(G.ESCENAS[e].s).forEach(k => recorrer(G.ESCENAS[e].s[k])));
const con = r => { const v = A.vacio(); Object.assign(v.elecciones, r); return v; };

prueba('cada señal es de una elección que existe, con una fila por opción y valores conocidos', () => {
	Object.keys(P.SENALES).forEach(id => {
		cierto(elecciones[id], 'no hay ninguna elección «' + id + '»');
		eq(P.SENALES[id].length, elecciones[id].length, id + ': opciones');
		P.SENALES[id].forEach(l => { cierto(l.length, id + ': una opción sin señal'); l.forEach(s => { const c = s.split(':'); cierto(P.EJES[c[0]] && P.EJES[c[0]].indexOf(c[1]) >= 0, id + ': ' + s); }); });
	});
});
prueba('sin respuestas no se sabe nada, y con una sola tampoco se adivina', () => {
	Object.keys(P.EJES).forEach(e => { eq(P.de(e, con({})), '', e); });
	eq(P.de('trato', con({c4_bram_reto: 0})), '', 'una sola respuesta');
	eq(P.de('no_existe', con({})), '');
});
prueba('a cada valor se llega contestando siempre en esa línea', () => {
	Object.keys(P.EJES).forEach(e => P.EJES[e].forEach(x => {
		const r = {};
		Object.keys(P.SENALES).forEach(id => { const i = P.SENALES[id].findIndex(l => l.some(s => s.indexOf(e + ':' + x) === 0)); if (i >= 0) r[id] = i; });
		eq(P.de(e, con(r)), x, e);
	}));
});
prueba('solo con los capítulos de Umbra ya se distinguen personas distintas', () => {
	const calma = con({c1_fia_oido: 0, c1_motivo: 0, t1_oso_ayuda: 1, c2_tam_sospecha: 0, c2_farol_bosteza: 0, c3_greta_espera: 0, c4_bram_reto: 0, c4_bram_hollund: 0});
	const reto = con({c1_fia_oido: 1, c1_motivo: 1, t1_oso_ayuda: 0, c2_tam_sospecha: 1, c2_farol_bosteza: 1, c3_greta_espera: 1, c4_bram_reto: 1, c4_bram_hollund: 1});
	eq([P.de('motivo', reto), P.de('trato', reto)], ['medirse', 'directo']);
	eq([P.de('trato', calma), P.de('perdida', calma)], ['escuchar', 'acompanar']);
});
prueba('leer el perfil no cambia la partida guardada, y una respuesta rara no rompe nada', () => {
	const v = con({c1_motivo: 1, c4_bram_reto: 7, trato_mano: 0}), antes = JSON.stringify(v);
	P.documento(v);
	eq(JSON.stringify(v), antes);
});
prueba('una escena puede elegir una línea según el perfil, y sin perfil usa la de siempre', () => {
	const S = r => ({v: con(r)}), c = ['perfil', 'trato', ['escuchar', 'bromear']];
	eq(G.Novela.condicion(c, S({})), false);
	eq(G.Novela.condicion(c, S({c1_fia_oido: 0, c2_tam_sospecha: 0, c4_bram_hollund: 0})), true);
	eq(G.Novela.condicion(c, S({c1_fia_oido: 1, c2_tam_sospecha: 1, c3_greta_espera: 1})), false);
});
prueba('es invisible: ninguna pantalla lo nombra y no sale del navegador', () => {
	const mira = d => fs.readdirSync(path.join(RAIZ, d)).filter(f => /\.js$/.test(f)).forEach(f => cierto(!/Game\.Perfil|G\.Perfil/.test(fs.readFileSync(path.join(RAIZ, d, f), 'utf8')), d + '/' + f + ' usa el perfil'));
	mira('js/interfaz'); mira('js/grafica'); mira('js/red');
	['js/juego/central.js', 'js/juego/historial.js', 'js/juego/estadisticas.js'].forEach(f => cierto(!/Perfil/.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')), f));
});
prueba('no toca el juego de cartas: motor, IA y economía no lo conocen', () => {
	['js/motor/engine.js', 'js/motor/ai.js', 'js/motor/ia_niveles.js', 'js/juego/economia.js', 'js/juego/bazar.js', 'js/juego/main.js'].forEach(f => cierto(!/Perfil/.test(fs.readFileSync(path.join(RAIZ, f), 'utf8')), f));
});
console.log('Perfil: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : ''));
process.exit(mal ? 1 : 0);
