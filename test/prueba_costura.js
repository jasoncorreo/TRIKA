// Cartas rotas y Tabitha Thimble (js/juego/costura.js, aventura/costura.json).   node test/prueba_costura.js
'use strict';
const fs = require('fs'), path = require('path'), entorno = require('./entorno.js')(path.join(__dirname, '..'));
const G = entorno.global('Game'), A = G.Aventura, B = G.Bazar, C = G.Costura, M = G.Mercaderes, L = G.Album, D = G.COSTURA, N = G.Novela;
let ok = 0; const fallos = [];
const cierto = (c, m) => { if (!c) throw new Error(m || 'falso'); }, eq = (a, b, m) => cierto(JSON.stringify(a) === JSON.stringify(b), (m || '') + ' ' + JSON.stringify(a) + ' en vez de ' + JSON.stringify(b));
const almacen = {}, els = {}, ls = {clear() { for (const k in almacen) delete almacen[k]; }};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
entorno.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
entorno.global('window.localStorage = Game.__ls');
const prueba = (n, f) => { try { ls.clear(); L._cosidas = null; f(); ok++; } catch (e) { fallos.push(n + ': ' + e.message + e.stack.split('\n').filter(x => /prueba_costura/.test(x)).slice(0, 2).join('')); } };
const LUGARES = Object.keys(D.rotas), T1 = 'umbra/templo';
const partida = (lugares, nudos) => { const v = A.vacio(); v.vistas['prologo:antes'] = 1; v.nudos = nudos || 0; v.contadores.ganadas = v.contadores.jugadas = 12; v.superados = ['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino']; (lugares || []).forEach(x => { v.superados.push(x); v.mapas.push(x); }); return v; };
/** Cuenta una escena hasta el final (siempre la primera opción) y la confirma. */
const contar = (o) => { const S = N.crear(o.escena, o.sec, A.leer(), o), pasos = []; let p; while ((p = N.avanzar(S)).tipo !== 'fin') { pasos.push(p); if (p.tipo === 'elige') N.elegir(S, 0); } S.dado = N.confirmar(S); return {S, pasos, fin: p}; };
const gana = (npc, nodo) => A.alTerminar({nodo, npc, ganador: 1, motivo: 'vida', turnosPropios: 9, segundosActivos: 100, vidaFinal: 5, exhumaciones: 1});

prueba('cuatro puertas con una carta fija: Rara, con elemento, con dibujo y sin otra salida', () => {
	const ids = LUGARES.map(k => D.rotas[k].carta); eq(new Set(ids).size, LUGARES.length);
	eq(LUGARES.slice().sort(), A.todos().filter(x => A.nodo(x).tipo === 'tesoro').sort(), 'una por lugar del tesoro');
	ids.forEach(id => { const c = L.carta(id); eq([c.rarity, L.disponible(id)], [4, true], String(id)); cierto(C.elementoDe(id) > 0 && C.nombre(id), 'elemento'); cierto(!G.Economia.seVende(c) && B.libres(4).indexOf(id) < 0, 'no se vende ni se regala'); cierto(!L.iniciales()[id], 'no es del mazo inicial'); });
	const R = G.REPARTO; for (const k in R.rivales) R.rivales[k].forEach(x => cierto(!C.reservada(x[1]), k)); for (const k in R.entrenadores) cierto(!C.reservada(R.entrenadores[k]), k);
	const e = ids.map(C.elementoDe); eq(new Set(e).size, 4, 'un elemento distinto cada una');
	e.forEach(x => cierto(Object.values(G.AVENTURA_ENTRENADORES).some(q => G.NPCS[q].elemento === x), 'hay quien entrena con ese elemento, siempre en su sitio'));
});
prueba('se encuentra tras el duelo, se gane o se pierda, y una sola vez por lugar', () => {
	for (const g of [1, -1]) {
		ls.clear(); const v = partida(); v.mapas = [T1]; v.mapa = T1; v.lugar = T1; A.guardar(v); eq(C.porHallar(A.leer(), T1), '', 'antes del duelo no');
		A.alTerminar({nodo: T1, npc: 'doxy', ganador: g, motivo: 'vida', turnosPropios: 9, segundosActivos: 100, vidaFinal: 5, exhumaciones: 0});
		let p = A.escenaPendiente(A.leer()); eq([p.escena, p.sec], ['tesoro_templo', g > 0 ? 'victoria' : 'derrota'], 'primero, Moxy'); contar(p);
		p = A.escenaPendiente(A.leer()); eq([p.escena, p.sec, p.nodo], ['carta_rota', 'antes', T1]); const r = contar(p), x = r.pasos.filter(q => q.rota)[0]; eq([x.id, x.rota], [D.rotas[T1].carta, 'rota']);
		cierto(r.pasos.some(q => /más pequeña/.test(q.t)) && !r.pasos.some(q => /marea|pozo|reloj/.test(q.t || '')), 'la entrada de ese lugar'); cierto(r.pasos.some(q => /alguien que cosa/.test(q.t || '')), 'aún no conocen a Tabitha');
		eq(A.leer().rotas, {[T1]: {c: D.rotas[T1].carta, e: 1}}); eq(L.estado(D.rotas[T1].carta), 'rota'); eq(A.escenaPendiente(A.leer()), null, 'una vez');
	}
	const v = partida(['cala']); A.guardar(v); eq(A.escenaPendiente(v), null, 'hay que estar allí'); cierto(G.MapaUI.acciones('cala', v).some(a => a.k === 'rota'), 'quien ya había ido tiene un botón'); v.nombres = ['tabitha']; A.guardar(v);
	const r = contar({escena: 'carta_rota', sec: 'antes', nodo: 'cala'}); cierto(r.pasos.some(q => /dice que cose/.test(q.t || ''))); cierto(!G.MapaUI.acciones('cala', A.leer()).some(a => a.k === 'rota'));
	const z = A.leer(); z.rotas[T1] = {c: D.rotas[T1].carta, e: 3}; z.superados.push('ferrum/desvan'); z.mapas.push('ferrum/desvan'); A.guardar(z); const y = contar({escena: 'carta_rota', sec: 'antes', nodo: 'ferrum/desvan'}).pasos; cierto(y.some(q => /Ya sabemos quién cose/.test(q.t || '')) && !y.some(q => /dice que cose/.test(q.t || '')), 'si ya cosió una, Ulu no lo duda');
	const s = A.leer(); s.superados.push('pozo'); s.mapas.push('pozo'); A.guardar(s); cierto(!contar({escena: 'carta_rota', sec: 'antes', nodo: 'pozo'}).pasos.some(q => q.tipo === 'elige'), 'las siguientes, más cortas');
});
prueba('sus mitades se ven en el Álbum, pero no van a un mazo ni cuentan como obtenidas', () => {
	const id = D.rotas[T1].carta, antes = L.resumen().obtenidas; cierto(L.hallar(id, 5, 'Templo')); eq(L.hallar(id), false); eq(L.obtener(id), false, 'no se completa sola');
	const f = L.ficha(id); eq([f.estado, f.cosida, !!f.nombre], ['rota', false, true]); eq([L.resumen().obtenidas, L.resumen().rotas], [antes, 1]); cierto(!L.utiles()[id] && !L.cosidas()[id]);
	const U = G.AlbumUI, v = partida(); v.rotas[T1] = {c: id, e: 1}; A.guardar(v); U.compras = {f: [], p: 0, c: 0}; cierto(/rota-mitades/.test(U.htmlCarta(f)) && /Rota/.test(U.htmlCarta(f))); const h = U.htmlDetalle(f); cierto(/rota-mitades/.test(h) && /hebra de Rayo/.test(h) && /no puede ir en un mazo/.test(h));
	cierto(L.coser(id, 9)); eq(L.coser(id), false); eq([L.estado(id), L.ficha(id).cosida, !!L.utiles()[id], L.cosidas()[id]], ['obtenida', true, true, true]); cierto(/al-costura/.test(U.htmlCarta(L.ficha(id))) && !/rota-mitades/.test(U.htmlCarta(L.ficha(id))));
	const copia = L.exportar(); ls.clear(); L.importar(copia); cierto(L.ficha(id).cosida && L.estado(id) === 'obtenida', 'la copia la conserva');
});
prueba('quien ya tenía esa carta encuentra otra Rara con elemento que le falta', () => {
	L.obtener(D.rotas[T1].carta); const v = partida([T1]); const id = C.carta(T1, v); cierto(id && id !== D.rotas[T1].carta && L.carta(id).rarity === 4 && C.elementoDe(id) > 0 && L.estado(id) !== 'obtenida' && !C.reservada(id));
	const l = B.libres; B.libres = () => []; try { eq(C.porHallar(Object.assign(v, {lugar: T1})), '', 'sin ninguna, no hay escena'); } finally { B.libres = l; }
});
prueba('la hebra sale de un rival de ese elemento, una por victoria', () => {
	const v = partida(LUGARES); v.rotas = {[T1]: {c: D.rotas[T1].carta, e: 1}, cala: {c: D.rotas.cala.carta, e: 1}}; A.guardar(v);
	eq(gana('greta', 'umbra/molino_greta').hebra, null, 'Tierra no la esperan'); eq(A.leer().rotas[T1].e, 1);
	const q = Object.keys(G.AVENTURA_ENTRENADORES).filter(k => G.NPCS[G.AVENTURA_ENTRENADORES[k]].elemento === 2)[0], x = A.leer(); x.superados.push(q); A.guardar(x); const r = gana(G.AVENTURA_ENTRENADORES[q], q); eq([r.hebra.elemento, r.hebra.id], ['Agua', D.rotas.cala.carta]); eq([A.leer().rotas.cala.e, A.leer().rotas[T1].e], [2, 1]);
	cierto(/hebra de Agua/.test(G.FinPartida.htmlAventura(r)), 'se anuncia'); eq(gana(G.AVENTURA_ENTRENADORES[q], q).hebra, null, 'ya la tiene');
	A.guardar(Object.assign(A.leer(), {rotas: {[T1]: {c: D.rotas[T1].carta, e: 1}}})); eq(A.alTerminar({nodo: 'ferrum/talleres', npc: 'tesa', ganador: -1, motivo: 'vida', turnosPropios: 9, segundosActivos: 100, vidaFinal: 0, exhumaciones: 0}).hebra, null, 'perdiendo, no'); cierto(/Le falta una hebra de Rayo/.test(G.MochilaUI.html(A.leer())));
});
prueba('Tabitha cose con la hebra y las coronas; sin una de las dos, no', () => {
	const id = D.rotas[T1].carta, v = partida([T1], 500), de = k => B.enVenta('tabitha', v).filter(x => x.k === k); eq(de('coser'), []);
	v.rotas[T1] = {c: id, e: 1}; L.hallar(id); cierto(de('coser')[0].no && /Le falta/.test(de('coser')[0].texto) && B.comprar('tabitha', 'coser', T1, v) === null, 'sin hebra'); v.rotas[T1].e = 2; v.nudos = D.rotas[T1].precio - 1; eq(B.comprar('tabitha', 'coser', T1, v), null, 'sin coronas');
	v.nudos = 100; const x = B.comprar('tabitha', 'coser', T1, v); eq([x.escena, v.nudos, v.rotas[T1].e, v.medallas.costura], ['coser', 100 - D.rotas[T1].precio, 3, 1]); eq(x.medallas.map(m => m.id).indexOf('costura') >= 0, true); eq(de('coser'), []); eq(C.pendientes(v), []);
	for (const q in G.NPCS) if (q !== 'tabitha') cierto(!B.enVenta(q, v).some(y => /^(coser|revision)$/.test(y.k)), q);
});
prueba('la revisión cuenta bien, cobra solo si algo cambió y nunca dice totales', () => {
	const v = partida([], 100), P = D.revision.precio; let x = B.comprar('tabitha', 'revision', 'revision', v); eq(v.nudos, 100 - P); const o = x.recuento, r = L.resumen(); eq([o.total, o.elementos.reduce((a, b) => a + b), o.niveles.reduce((a, b) => a + b), o.e, o.r, o.n], [r.obtenidas, r.obtenidas, r.obtenidas, 0, 0, 0], 'el mazo inicial no da medallas'); eq(x.medallas.filter(m => /variedad|ojo|niveles/.test(m.id)), []);
	eq(B.enVenta('tabitha', v).filter(y => y.k === 'revision')[0].precio, 0); x = B.comprar('tabitha', 'revision', 'revision', v); eq([v.nudos, x.dice], [100 - P, D.frases.igual], 'sin cambios no cobra'); const h = C.htmlRecuento(o); cierto(!/de \d+ |faltan|en total/i.test(h.replace(/<[^>]*>/g, ' ')) && !/Legendaria|H[ií]per/i.test(h));
	const ini = L.iniciales(), por = {}; G.CARTAS.forEach(c => { const e = A.elementoDe(c); if (e && !ini[c.id] && L.disponible(c.id) && !por[e]) { por[e] = c.id; L.obtener(c.id); } }); x = B.comprar('tabitha', 'revision', 'revision', v); eq([v.nudos, v.medallas.variedad, x.recuento.e], [100 - 2 * P, 1, 1]); cierto(x.dice.indexOf(D.frases.variedad) > 0 && x.dice.indexOf(D.frases.medalla) > 0);
	const f = [0, 9, 6, 5, 5, 1, 5, 5, 5]; eq(C.frase({elementos: f}), 'Nueve de Fuego. Seis de Agua. De Hielo, una sola. Ponla en medio, que pasa frío.', 'la frase aprobada');
	for (let i = 0; i < 30; i++) { const l = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => (i * 7 + k * 5) % 19); cierto(!/undefined|NaN/.test(C.frase({elementos: l}))); }
});
prueba('visita: primero sin nombre, y cada costura se cuenta y vuelve a la tienda', () => {
	const U = G.MapaUI, NU = G.NovelaUI, T = G.TiendaUI, id = D.rotas[T1].carta, v = partida([T1], 300); v.rotas[T1] = {c: id, e: 2}; L.hallar(id); v.vistas[A.nodo('umbra/cruce').escena + ':antes'] = 1; M.poner('tabitha', v, 'umbra/cruce'); A.guardar(v); U.abrir('umbra/cruce'); U.ver('umbra/cruce');
	const sigue = () => { let n = 0; while (NU.abierta() && n++ < 200) { if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); } }; const a = U.acciones('umbra/cruce', U.v)[0]; eq([a.npc, a.t], ['tabitha', 'Ver quién cose']); U.accion('mercader', 'tabitha'); eq([NU.S.escena, NU.S.sec], ['visita_tabitha', 'antes']); cierto(!G.Nombres.sabe('tabitha', A.leer())); sigue();
	cierto(T.abierta() && T.npc === 'tabitha' && G.Nombres.sabe('tabitha', A.leer())); eq(T.estante, 'taller'); T.accion('bazar', 'coser|' + T1); eq([NU.S.escena, NU.S.sec, T.abierta()], ['visita_tabitha', 'coser', false]); eq(L.estado(id), 'obtenida'); sigue(); cierto(T.abierta() && T.npc === 'tabitha', 'vuelve'); eq(T.dice, D.frases.medalla); eq(T.dado.medallas.map(m => m.id).indexOf('costura') >= 0, true);
	T.accion('bazar', 'revision|revision'); cierto(/ti-recuento/.test(T.html([]))); T.cerrar(); cierto(U.noticias.some(x => /Hilo y paciencia/.test(x)), 'la medalla se anuncia al volver'); U.cerrar();
});
prueba('guardado: se conserva en otra travesía, se limpia lo dañado y «Borrar» lo borra', () => {
	const id = D.rotas.cala.carta, v = partida(['cala']); v.rotas.cala = {c: id, e: 2}; v.revision = {f: '60:0', e: 1, n: 0, r: 2}; A.guardar(v); eq([A.leer().rotas, A.leer().revision], [v.rotas, v.revision]); eq(A.limpiar({formato: 3, rotas: {cala: {c: 99999999, e: 1}, pozo: {c: id, e: 7}, nada: {c: id, e: 1}}, revision: {f: 'x'}}).rotas, {}); eq(A.limpiar({formato: 3, revision: {f: '<b>'}}).revision, null);
	v.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(v)); eq([v.rotas.cala.e, v.revision.r], [2, 2]); eq(A.limpiar({formato: 3}).rotas, {});
});
prueba('textos: cose el papel, nunca el sello; nadie dice quién la partió', () => {
	const t = JSON.stringify([D, G.ESCENAS.carta_rota, G.ESCENAS.visita_tabitha, G.NPCS.tabitha, G.FICHAS.personajes.filter(x => x.id === 'tabitha')]); cierto(!/\b(re)?sella|rehac|devolv|resucit/i.test(t), 'palabra que no va'); cierto(!/la (rompi|parti)[óo]|se vende una medalla/i.test(t)); eq([G.NPCS.tabitha.guia, G.NPCS.tabitha.rango], ['Céfiro', null], 'invocadora, pero no es rival');
	cierto(G.BAZAR.adornos.filter(a => a.tipo === 'caja' && a.tiendas).every(a => a.tiendas.join() === 'tabitha') && ['nell', 'edda_krell', 'tabitha'].every(q => G.BAZAR.album.huecos.tiendas.indexOf(q) >= 0), 'las cajas pintadas son suyas; la sencilla, también de Nell y Edda');
});
prueba('el dibujo y los estilos usan la misma línea', () => {
	const css = fs.readFileSync(path.join(__dirname, '../styles.css'), 'utf8'), p = C.LINEA.map(x => x.map(n => n ? n + '%' : '0').join(' ')).join(', '); cierto(css.indexOf('polygon(0 0, ' + p) > 0, p);
});
prueba('Tabitha: tímida y actriz, con Céfiro; nadie los nombra antes de tiempo', () => {
	const S = G.ESCENAS.visita_tabitha.s, di = l => l.filter(o => o.o === 'di'), a = di(S.antes), c = di(S.coser), v = partida(['cala']), nombra = q => a.findIndex(o => (o.p || []).indexOf(q) >= 0);
	eq([G.NPCS.tabitha.anonimo, G.VOCES.cefiro, G.VOCES_ANONIMAS.cefiro], ['Mujer del abanico', 'Céfiro', 'Colibrí de colores']);
	cierto(/reina de las cartas/.test(a[nombra('tabitha')].t) && nombra('cefiro') < 0, 'él no dice cómo se llama'); cierto(a.slice(0, nombra('tabitha')).concat(a.filter(o => !o.q)).every(o => !/Tabitha|Céfiro/.test(o.t)));
	cierto(c.some(o => o.q === 'tabitha' && (o.p || []).indexOf('cefiro') >= 0), 'lo nombra ella al coser'); eq(a.filter(o => o.q === 'cefiro').length, 2);
	const F = () => G.Fichas.de('personajes', 'tabitha', v); v.npcs.tabitha = {visto: 1}; v.nombres = ['tabitha']; eq([F().paginas.length, F().mas], [1, true]); cierto(!/Céfiro|colibrí/i.test(JSON.stringify(F()))); eq(G.Fichas.de('mentores', 'cefiro', v), null); v.banderas.cefiro = 'si'; v.nombres.push('cefiro'); eq([F().paginas.length, F().datos.find(d => d[0] === 'Mentor')[1], G.Fichas.de('mentores', 'cefiro', v).nombre], [2, 'Céfiro', 'Céfiro']);
	cierto(!/content|apretad|feli|mejor/i.test(JSON.stringify(G.NPCS.tabitha.mano)), 'sus dos frases no premian ni regañan');
	cierto(!/lado rojo|lado azul/i.test(JSON.stringify(S)), 'Felix Clarion solo hay uno'); cierto(fs.existsSync(path.join(__dirname, '..', G.NovelaUI.rutaMentor('cefiro'))));
});

console.log('Cartas rotas: ' + ok + ' OK, ' + fallos.length + ' fallos'); fallos.forEach(f => console.log('FALLO ' + f)); process.exit(fallos.length ? 1 : 0);
