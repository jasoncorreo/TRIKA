// Invocadores de paso por el mundo (js/juego/de_paso.js, 31-dic-2026): los tres genéricos. Uso: node test/prueba_de_paso.js   (solo resumen y fallos)
'use strict';
const path = require('path'), fs = require('fs'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), A = G.Aventura, P = G.DePaso, D = G.AVENTURA_DE_PASO, U = G.MapaUI, almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const POCO = ['umbra/molen', 'umbra/faroles'], UMBRA = POCO.concat('umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'umbra/pozas'), TODO = A.todos().filter(id => !A.nodo(id).region && A.nodo(id).tipo !== 'tesoro' && !G.Actividades.de(id));
/** Partida con esos lugares superados, sus escenas vistas, tantas victorias y esa semilla. */
const base = (sup, ganadas, paso) => {
	for (const k in almacen) delete almacen[k];
	A.salir();
	const v = Object.assign(A.vacio(), {superados: sup.slice(), hitos: sup === TODO ? ['rumbo_a_ferrum'] : [], nudos: 500, paso});
	sup.concat('prologo').forEach(x => { const n = A.nodo(x); if (!n || n.escena) v.vistas[(n ? n.escena : x) + ':antes'] = 1; });
	v.contadores.ganadas = ganadas;
	A.guardar(v);
	return A.leer();
};
const generico = q => /^paso_/.test(q);
/** Muchas ventanas de muchas partidas: [{v, l}] */
const muestras = (sup, n) => { const o = []; for (let i = 0; i < n; i++) { const v = base(sup, 40 + i % 25 * D.cada, 1 + i * 7654321 % 2147483000); o.push({v, l: P.lista(v)}); } return o; };

prueba('solo en lugares superados y a la vista; nadie repetido; tope de puestos; donde se practica siempre no se ponen', () => {
	eq(P.lista(base([], 0, 5)), []); eq(P.lista(base(UMBRA, 10, 0)), [], 'sin semilla');
	[POCO, UMBRA, TODO].forEach(s => muestras(s, 150).forEach(({v, l}) => {
		cierto(l.length <= D.maximo); eq([new Set(l.map(x => x.nodo)).size, new Set(l.map(x => x.npc)).size], [l.length, l.length]);
		l.forEach(x => { const n = A.nodo(x.nodo); cierto(A.hecho(x.nodo, v) && !n.practica && n.npc !== 'paso_*' && P.es(x.npc) && P.suelto(x.nodo, x.npc) && !G.Mercaderes.en(x.nodo, v) && !A.retador(x.nodo, v), JSON.stringify(x)); cierto(x.npc !== G.Torneo.de(D.torneo).campeona); });
	}));
});
prueba('solo salen los tres genéricos, repartidos por muchos lugares; los de la Copa solo están en la Copa', () => {
	const veces = {}, lugares = {}; let vacias = 0;
	eq(D.del_torneo, 0);
	muestras(TODO, 900).forEach(({l}) => { if (!l.length) vacias++; l.forEach(x => { veces[x.npc] = (veces[x.npc] || 0) + 1; lugares[x.nodo] = 1; }); });
	eq(Object.keys(veces).sort(), ['paso_calculista', 'paso_curioso', 'paso_veterano']);
	cierto(Object.keys(lugares).length >= 15, 'repartidos: ' + Object.keys(lugares).length); cierto(vacias > 10 && vacias < 300, 'a veces no hay nadie: ' + vacias);
});
prueba('los más fuertes esperan a la historia', () => {
	muestras(POCO, 200).forEach(({l}) => l.forEach(x => eq(G.NPCS[x.npc].rango, 'INICIADO', x.npc)));
	let gu = 0; muestras(UMBRA, 300).forEach(({l}) => l.forEach(x => { cierto(G.NPCS[x.npc].rango !== 'GUARDIAN', x.npc); if (G.NPCS[x.npc].rango === 'APRENDIZ') gu++; })); cierto(gu > 20);
});
prueba('no cambia al recargar ni al perder; sí cada pocas victorias; con una Copa en curso, los del torneo están allí', () => {
	let cambios = 0;
	for (let i = 1; i <= 60; i++) {
		const v = base(TODO, 40, i * 99991), l = P.lista(v); eq(P.lista(A.leer()), l); v.contadores.perdidas += 3; v.contadores.jugadas += 3; v.contadores.ganadas += D.cada - 1; eq(P.lista(v), l, 'misma ventana');
		v.contadores.ganadas++; if (JSON.stringify(P.lista(v)) !== JSON.stringify(l)) cambios++;
		v.actividad = {nodo: D.torneo, s: 5, e: 0}; cierto(P.lista(v).every(x => generico(x.npc)), 'Copa en curso');
	}
	cierto(cambios > 50, 'cambios ' + cambios);
});
prueba('guardado: la semilla se crea una vez y se conserva; lo dañado se ignora; una partida antigua sigue valiendo', () => {
	const v = base(UMBRA, 10, 0); eq([P.preparar(v), v.paso > 0, P.preparar(v)], [true, true, false]); A.guardar(v); eq(A.leer().paso, v.paso);
	eq([A.limpiar(Object.assign({}, v, {paso: 'x'})).paso, A.limpiar(Object.assign({}, v, {paso: -4})).paso], [0, 0]); const vieja = JSON.parse(JSON.stringify(v)); delete vieja.paso; eq(A.limpiar(vieja).superados.length, UMBRA.length);
});
prueba('duelo suelto: paga y cobra como un invocador de paso, no cuenta para el lugar ni abre sus escenas, y nunca pide garantía', () => {
	let caso; for (let i = 1; i < 400 && !caso; i++) { const v = base(TODO, 40, i * 7777), x = P.lista(v).filter(y => A.nodo(y.nodo).escena)[0]; if (x) caso = {v, x}; }
	const {x} = caso, v = caso.v, N = G.NPCS[x.npc], c = G.Economia.condiciones(x.npc, v), paga = Math.ceil(G.ECONOMIA.victoria_base[N.rango] * G.ECONOMIA.de_paso.factor); eq([c.gana, c.pierde, c.primera], [paga, G.ECONOMIA.derrota[N.rango], false]);
	cierto(A.jugar(x.nodo, x.npc)); eq([A.rival, A.nivel()], [x.npc, N.rango]);
	const fin = (g, id) => A.alTerminar({id, nodo: x.nodo, npc: x.npc, ganador: g, motivo: 'vida', turnosPropios: 12, vidaFinal: 5, exhumaciones: 1}), antes = A.leer();
	let r = fin(-1, 'p1'), d = A.leer(); eq([r.premio.total, r.escena, d.pendiente, d.vistas], [-c.pierde, false, null, antes.vistas]);
	r = fin(1, 'g1'); d = A.leer(); eq([r.premio.total, r.escena, r.primera, d.pendiente, d.contadores.porNodo, d.superados, d.npcs[x.npc].v], [paga, false, false, null, antes.contadores.porNodo, antes.superados, 1]);
	r = fin(1, 'g2'); eq(r.premio.total, paga, 'no decrece'); d = A.leer(); d.contadores.ganadas = 60; eq(G.Economia.profesional(x.npc, d), false);
	eq([P.suelto('umbra/pozas', 'paso_curioso'), P.suelto('umbra/quemado', 'paso_curioso'), P.suelto(D.torneo, 'rugo'), P.suelto('umbra/faroles', 'tam')], [false, false, false, false], 'el rival de siempre de un lugar no es suelto');
});
prueba('pantalla: su cara en el mapa, un botón para practicar que nunca es el principal, y la ficha dice que es opcional', () => {
	let n = 0; for (let i = 1; i < 60; i++) {
		const v = base(UMBRA, 40, i * 4321), l = P.lista(v), c0 = U.htmlMapa('umbra', v, 'umbra/molen'); l.forEach(x => { cierto(c0.indexOf(x.npc + '.webp') < 0 && U.acciones(x.nodo, v).some(y => y.t === 'Practicar con alguien de paso') && U.htmlRival(x.nodo, v).indexOf(G.NPCS[x.npc].nombre) < 0, 'sin conocer'); v.npcs[x.npc] = {visto: 1}; }); const h = U.htmlMapa('umbra', v, 'umbra/molen'); eq((h.match(/av-depaso/g) || []).length, l.length);
		l.forEach(x => { const b = U.acciones(x.nodo, v).filter(y => y.npc === x.npc); eq([b.length, b[0].k, !!b[0].oro, /^Practicar: /.test(b[0].t)], [1, 'combatir', false, true]); cierto(U.acciones(x.nodo, v).length > 1); const f = U.htmlRival(x.nodo, v); cierto(/De paso\./.test(f) && /No hace falta para la historia/.test(f) && f.indexOf(G.NPCS[x.npc].nombre) > 0); cierto(h.indexOf('de paso: ' + G.Nombres.quien(x.npc, v)) > 0 && !/undefined|NaN/.test(h + f)); n++; });
	}
	cierto(n > 12, 'casos ' + n); Object.keys(G.NPCS).filter(P.es).forEach(q => cierto(fs.existsSync(path.join(raiz, 'img/aventura/caras/' + q + '.webp')), 'cara de ' + q)); eq(Object.keys(G.NPCS).filter(P.es).length, 29);
});

console.log('De paso: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' fallidas' : ''));
process.exit(fallas ? 1 : 0);
