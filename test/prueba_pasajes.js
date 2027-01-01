// Pasajes, taquilla de Penny, venta de adornos y trastos, y el embaucador (31-dic-2026): la historia pide un pasaje y nadie se queda atascado por dinero. Uso: node test/prueba_pasajes.js
'use strict';
const path = require('path'), t = require('./entorno.js')(path.join(__dirname, '..')), G = t.global('Game'), A = G.Aventura, X = G.Economia, B = G.Bazar, U = G.MapaUI, NU = G.NovelaUI, T = G.TiendaUI, P = G.ECONOMIA.pasajes.rayo, W = G.Adornos;
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const almacen = {}, els = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const UMBRA = ['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'agua'];
/** Recién vencida Maren (capítulo 6): Umbra y la costa contadas, el pasaje sin pagar. */
const partida = (cr, mas) => {
	for (const k in almacen) delete almacen[k]; NU.cerrar(); U.cerrar(true); W.cargar();
	const v = A.vacio(); v.superados = UMBRA.slice(); v.hitos = ['rumbo_a_ferrum']; v.nudos = cr; v.contadores.jugadas = v.contadores.ganadas = 6; v.lugar = 'umbra/molen';
	Object.keys(G.ESCENAS).forEach(e => { if (/^(prologo|t1_c[1-5]|m_agua)/.test(e)) v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; });
	return Object.assign(v, mas || {});
};
const claves = (id, v) => U.acciones(id, v).map(a => a.k + (a.npc ? ':' + a.npc : '') + (a.no ? '!' : ''));
/** Recorre la escena abierta contestando lo que diga f(id, opciones). @return {textos} */
const contar = (escena, sec, v, f) => { const S = G.Novela.crear(escena, sec, v, {nodo: '', npc: ''}), l = []; let p, n = 0; while ((p = G.Novela.avanzar(S)).tipo !== 'fin' && n++ < 300) { if (p.tipo === 'di') l.push(p.t); if (p.tipo === 'elige') G.Novela.elegir(S, f ? f(p.id, p.l) : 0); } G.Novela.confirmar(S); return l; };

prueba('el pasaje: lo pide Ferrum entero, se paga una vez en cualquiera de los dos asientos, y volver es gratis', () => {
	const v = partida(P.precio); eq([X.viaje('rayo', v), X.viaje('ferrum/plaza', v), X.viaje('bosque', v), X.pasajePendiente(v).id], [15, 15, 0, 'rayo']); A.guardar(v); cierto(!A.jugar('ferrum/plaza'), 'sin pasaje no se juega allí');
	eq(claves('rayo', v), ['taquilla'], 'primero se conoce a Penny'); v.vistas['pasaje_ferrum:antes'] = 1; eq(claves('rayo', v), ['pasaje:carruaje', 'pasaje:tren', 'taquilla']); cierto(/una sola vez/.test(U.htmlPanel('rayo', v)));
	for (const a of P.asientos) { const w = partida(20); w.vistas['pasaje_ferrum:antes'] = 1; A.guardar(w); const q = G.settings.REDUCED_FX; G.settings.REDUCED_FX = true; try { U.abrir('rayo'); U.accion('pasaje', 'barco'); eq(A.leer().nudos, 20, 'ese asiento no lleva a Ferrum'); U.accion('pasaje', a); } finally { G.settings.REDUCED_FX = q; } const r = A.leer(); eq([r.nudos, r.viajes, r.lugar, X.viaje('rayo', r), X.viaje('ferrum/torre', r), X.pasajePendiente(r)], [5, ['rayo'], 'ferrum/plaza', 0, 0, null], a); NU.cerrar(); U.cerrar(true); eq(claves('rayo', r), ['entrar']); }
	const n = partida(14, {vistas: Object.assign(partida(0).vistas, {'pasaje_ferrum:antes': 1})}); eq(claves('rayo', n), ['pasaje:carruaje!', 'pasaje:tren!', 'taquilla']); cierto(/Te faltan 1.Cr/.test(U.htmlPanel('rayo', n)) && !X.viajar('rayo', n));
});

prueba('no se salta nada: el pasaje sale después de la costa, y quien ya estuvo en Ferrum no paga', () => {
	const antes = partida(100); antes.superados = UMBRA.slice(0, 5); antes.hitos = []; eq([X.pasajePendiente(antes), A.estado('rayo', antes) === 'abierto'], [null, false], 'antes de la costa');
	for (const c of [{superados: UMBRA.concat('ferrum/plaza')}, {previos: ['rayo'], superados: []}, {vistas: {'t1_c6_hora_repetida:antes': 1}}]) eq(X.viaje('rayo', Object.assign(partida(0), c)), 0);
	const r = A.limpiar(JSON.parse(JSON.stringify(Object.assign(partida(3), {lugar: 'ferrum/plaza'})))); eq([r.lugar, r.viajes, r.nudos], ['ferrum/plaza', ['rayo'], 3], 'guardado de antes, a medio camino');
	const f = partida(0, {billetes: {tren: 1}}); f.descubiertos = ['rayo', 'ferrum/plaza']; if (B.destinos('tren', f).indexOf('ferrum/plaza') >= 0) { cierto(B.viajar('tren', 'ferrum/plaza', f)); eq([f.viajes, X.viaje('rayo', f)], [['rayo'], 0], 'con un billete, el pasaje va incluido'); }
});

prueba('Penny: se encuentra desde el camino, dice si alcanza, y después vende los cuatro billetes en sus tres estaciones', () => {
	const v = partida(0); for (const id of ['umbra/camino', 'agua']) eq(claves(id, v)[0], 'estacion:rayo', id); eq(claves('umbra/molen', v)[0], 'estacion:rayo');
	const sin = contar('pasaje_ferrum', 'antes', partida(0)), con = contar('pasaje_ferrum', 'antes', partida(15)); cierto(sin.some(x => /Te faltan unas pocas/.test(x)) && !con.some(x => /Te faltan/.test(x)) && con.some(x => /Se paga una vez/.test(x)));
	cierto(contar('pasaje_ferrum', 'repetir', partida(0)).length && contar('pasaje_ferrum', 'repetir', partida(99)).length);
	const w = partida(500, {viajes: ['rayo']}); w.superados.push('ferrum/plaza'); w.vistas['t1_c6_hora_repetida:antes'] = 1; for (const id of ['umbra/molen', 'umbra/camino', 'ferrum/plaza']) cierto(claves(id, w).indexOf('tienda:penny_fairweather') >= 0, id);
	const antes = partida(50); antes.superados = UMBRA.slice(0, 2); cierto(!claves('umbra/molen', antes).some(x => /penny/.test(x)), 'todavía no');
	A.guardar(w); U.abrir('umbra/molen'); cierto(T.abrir('penny_fairweather')); eq(T.estante, 'viaje'); for (const b of ['carruaje', 'tren', 'barco', 'barco volador']) cierto(els.tienda.innerHTML.indexOf('Billete de ' + b) > 0, b); cierto(!/data-objeto="vender"/.test(els.tienda.innerHTML), 'ella no compra nada'); T.accion('bazar', 'billete|carruaje'); eq(A.leer().billetes, {carruaje: 1}); T.cerrar(); U.cerrar(true);
});

prueba('vender: adornos de tienda a mitad de precio y trastos; con confirmación; nada esencial ni ganado como premio', () => {
	const v = partida(0, {adornos: ['fun_trigo', 'fun_lana', 'ulu_sombrero'], chatarra: {banana: 2}, billetes: {tren: 1}, mapas: ['cala'], mapa: 'cala', compras: ['relojeria'], objetos: ['boton']});
	eq(B.vendibles(v).map(x => [x.k, x.id, x.precio, x.hay]), [['trasto', 'banana', 6, 2], ['adorno', 'fun_trigo', 30, 1]]); for (const x of G.BAZAR.moxy.adornos) cierto(!B.vender('adorno', x, v), x);
	for (const q of [['carta', '1'], ['billete', 'tren'], ['mapa', 'cala'], ['llave', 'relojeria'], ['objeto', 'boton'], ['adorno', 'bor_oro'], ['trasto', 'lana']]) eq(B.vender(q[0], q[1], v), null, q.join());
	G.BAZAR.adornos.filter(a => a.precio).forEach(a => cierto(Math.floor(a.precio * G.BAZAR.venta.factor) < a.precio, 'comprar y vender nunca da dinero: ' + a.id));
	A.guardar(v); W.poner('fun_trigo', v.adornos); U.abrir('umbra/molen'); T.abrir('nell'); T.accion('estante', 'vender'); cierto(/Lo llevas puesto/.test(els.tienda.innerHTML)); T.accion('vender', 'adorno|fun_trigo'); eq(A.leer().nudos, 0, 'el primer toque solo pregunta'); cierto(/Sí, vender por 30.Cr/.test(els.tienda.innerHTML));
	T.accion('vender', 'trasto|banana'); eq(A.leer().nudos, 0, 'cambiar de objeto vuelve a preguntar'); T.accion('vender', 'trasto|banana'); T.accion('vender', 'adorno|fun_trigo'); T.accion('vender', 'adorno|fun_trigo'); const r = A.leer(); eq([r.nudos, r.adornos, r.chatarra, W.elegido('funda')], [36, ['fun_lana', 'ulu_sombrero'], {banana: 1}, ''], 'se lo quita al venderlo');
	T.accion('vender', 'trasto|banana'); T.accion('vender', 'trasto|banana'); cierto(!/data-objeto="vender"/.test(els.tienda.innerHTML) && T.estante === 'cartas', 'sin nada que vender no hay estante'); T.cerrar(); U.cerrar(true);
});

prueba('Monty: solo si el pasaje no alcanza tras dos derrotas seguidas; una sola vez en la vida', () => {
	const pon = (cr, racha, mas) => { const v = partida(cr, mas); v.vistas['pasaje_ferrum:antes'] = 1; v.contadores.racha = racha; return v; }, sale = v => (A.escenaPendiente(v) || {}).escena === 'embaucador';
	eq([[14, 2], [0, 5], [14, 1], [15, 4]].map(x => sale(pon(x[0], x[1]))), [true, true, false, false]); const v = pon(0, 3); delete v.vistas['pasaje_ferrum:antes']; cierto(!sale(v), 'primero, Penny'); cierto(!sale(pon(0, 3, {viajes: ['rayo']})), 'ya pagado');
	const antes = pon(0, 9); antes.superados = UMBRA.slice(0, 5); antes.hitos = []; cierto(!sale(antes), 'todavía no hace falta');
	const w = pon(2, 2); contar('embaucador', 'antes', w); const r = A.leer(); eq([r.bolsa, r.nudos, sale(r)], [P.precio, 2, false]); r.nudos = 0; r.bolsa = 0; r.contadores.racha = 9; cierto(!sale(r), 'no vuelve aunque se siga perdiendo');
});

prueba('Monty: los dos primeros intentos fallan y el tercero se gana, se conteste lo que se conteste', () => {
	const ids = {};
	for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) { const v = partida(0), l = contar('embaucador', 'antes', v, id => (ids[id] = 1, {embaucador_uno: a, embaucador_dos: b, embaucador_tres: c}[id])); eq(A.leer().bolsa, P.precio); eq([l.filter(x => /El (Imp|Copycat)\./.test(x)).length, l.filter(x => /Es el Kitsune\./.test(x)).length], [2, 1]); }
	eq(Object.keys(ids).length, 3); const h = NU.htmlTrile(['La de la izquierda', 'La del medio', 'La de la derecha'], [283, 263]); eq(['data-opcion=', '>Kitsune<', '>Imp<', '283-Kitsune', 'class="sale"'].map(t => h.split(t).length - 1), [3, 1, 3, 1, 3]); cierto(!/3419|4137/.test(h), 'sin número de carta');
	eq([].concat.apply([], G.ESCENAS.embaucador.s.antes.filter(o => o.j).map(o => o.j)), [283, 263, 283, 110]); const w0 = partida(0), ve = () => [3419, 4137, 6012].map(n => G.Album.estado(n)), antes = ve(); contar('embaucador', 'antes', w0, () => 0); eq(ve(), antes, 'solo son de atrezo: el Álbum no cambia'); cierto(antes.every(e => e !== 'obtenida' && e !== 'vista'), antes.join());
	const q = G.settings.REDUCED_FX; G.settings.REDUCED_FX = false; try { const w = partida(0); w.vistas['pasaje_ferrum:antes'] = 1; w.contadores.racha = 2; A.guardar(w); U.abrir('umbra/molen'); NU.saltar(); eq(NU.paso.id, 'embaucador_uno'); NU.elegir(1); eq(NU.paso.id, 'embaucador_uno', 'mientras se mueven no se elige'); NU.baraja -= NU.BARAJA_MS; NU.elegir(1); cierto(NU.paso.id !== 'embaucador_uno'); } finally { G.settings.REDUCED_FX = q; NU.cerrar(); U.cerrar(true); }
	const js = JSON.stringify(G.ESCENAS.embaucador); cierto(!/"nudos"/.test(js), 'no da coronas sueltas');
});

prueba('la bolsa: solo paga el pasaje; no compra nada más, se gasta antes que lo tuyo y no sobrevive al viaje', () => {
	const v = partida(4, {bolsa: 15}); v.vistas['pasaje_ferrum:antes'] = 1; eq(claves('rayo', v), ['pasaje:carruaje', 'pasaje:tren', 'taquilla']); cierto(/con la bolsa/.test(U.acciones('rayo', v)[0].t) && /solo para este viaje/.test(U.htmlPanel('rayo', v)) && /Bolsa para el pasaje/.test(G.MochilaUI.html(v)));
	eq(U.acciones('ferrum/plaza', v).map(a => !!a.no), [false], 'también vista desde dentro');
	for (const q in G.NPCS) for (const x of B.enVenta(q, v)) if (x.precio > 4) eq(B.comprar(q, x.k, x.id, v), null, q + x.id); eq([X.viajar('agua', v), X.renovar('nell', v), v.nudos, v.bolsa], [false, false, 4, 15]); cierto(X.hayTrabajo('edda_krell', v));
	cierto(X.viajar('rayo', v)); eq([v.nudos, v.bolsa, v.viajes], [4, 0, ['rayo']]); eq(claves('rayo', v), ['entrar']);
	const l = o => A.limpiar(JSON.parse(JSON.stringify(Object.assign(partida(0), o)))).bolsa; eq([l({bolsa: 15}), l({bolsa: 9999}), l({bolsa: 'x'}), l({bolsa: 15, viajes: ['rayo']})], [15, 0, 0, 0], 'guardado');
});

prueba('nadie se queda atascado: sin una corona, un duelo fácil paga el pasaje (Nell ya no da trabajo; Yei, 31-dic-2026)', () => {
	const g = X.premio({ganador: 1, motivo: '', vidaFinal: 0, exhumaciones: 1}, 'APRENDIZ', 50, true).total; cierto(g >= P.precio, 'un duelo de práctica da ' + g);
	cierto(!U.acciones('umbra/molen', partida(0)).some(a => a.k === 'trabajo')); cierto(U.acciones('umbra/molen', partida(0)).some(a => a.k === 'combatir'));
});

prueba('ni Penny ni Monty son invocadores: sin Mentor, sin nivel y sin duelos', () => {
	for (const q of ['penny_fairweather', 'monty_flick']) { cierto(G.NPCS[q] && !G.NPCS[q].guia && !G.NPCS[q].rango, q); cierto(!G.FICHAS.mentores.some(m => m.de === q)); cierto(NU.htmlFigura(q, 'alegre').length > 50, 'sin retrato, su silueta'); }
	const v = partida(0); v.superados = UMBRA.slice(0, 1); cierto(!(v.npcs.penny_fairweather || {}).visto);
});

console.log('Pasajes: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
