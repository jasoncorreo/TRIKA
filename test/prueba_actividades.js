// Torneo, expediciones, tablón, acertijos y Códice de la Aventura (js/juego/actividades.js, js/interfaz/codice_ui.js, js/datos/acertijos.js).
// Uso: node test/prueba_actividades.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), E = t.global('Engine'), els = {}, almacen = {};
const A = G.Aventura, X = G.Actividades, C = G.Codice, T = G.Tablon, U = G.MapaUI, TL = G.TutorialLogica, eco = G.ECONOMIA;
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const COPA = 'ferrum/coliseo', VIVERO = 'umbra/vivero', BARCO = 'ferrum/astillero';
/** Guardado con la historia avanzada hasta tener abierto todo lo opcional. */
const base = mas => { for (const k in almacen) delete almacen[k]; A.salir(); const v = Object.assign(A.vacio(), {superados: ['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'ferrum/plaza', 'ferrum/sotano', 'ferrum/canales'], hitos: ['rumbo_a_ferrum'], nudos: 200}, mas); v.superados.concat('prologo').forEach(x => { const n = A.nodo(x); v.vistas[(n ? n.escena : x) + ':antes'] = 1; }); v.contadores.ganadas = 10; C.revisar(v); A.guardar(v); return A.leer(); };
const res = (nodo, npc, ganador, mas) => Object.assign({nodo, npc, ganador, motivo: 'vida', turnosPropios: 14, vidaFinal: 6, exhumaciones: 1}, mas);
let serie = 0;
const ronda = (id, gana) => { cierto(A.jugar(id), 'jugar ' + id); return A.alTerminar(res(id, A.rival, gana, {id: 'r' + (++serie)})); };
const abona = (id, pat) => { const v = A.leer(), si = X.inscribir(id, v, pat); A.guardar(v); return si; };

prueba('datos: textos, imágenes y orígenes; nada dice cuántas piezas hay', () => {
	eq(new Set(G.CODICE.map(p => p.id)).size, G.CODICE.length);
	for (const p of G.CODICE) { cierto(p.nombre && p.texto.length <= 190 && p.pista.length <= 110, p.id); cierto(fs.existsSync(path.join(raiz, G.CodiceUI.imagen(p))), 'imagen ' + p.id); }
	for (const id in eco.actividades) { const a = X.de(id); cierto(X.pieza(id) && a.precio > 0 && a.repetir < a.premio && a.repetir > a.precio, id); A.nodo(id).duelos.forEach(q => cierto(G.NPCS[q].rango, q)); }
	const v = base(), h = G.CodiceUI.html(v, 'astilla') + G.CodiceUI.html(v, 'mapa') + G.CodiceUI.html(A.vacio(), '') + G.CodiceUI.htmlTablon(v);
	cierto(!/undefined|NaN|\d+ ?(de|\/) ?\d+|faltan? \d/.test(h), 'totales'); cierto((h.match(/\?\?\?/g) || []).length <= 3 * G.CodiceUI.SOMBRAS, 'siluetas');
});

// La Copa del Coliseo (cuadro de 16, rondas al mejor de tres) se prueba en prueba_torneo.js.
prueba('perder termina la actividad sin más coste; cancelar antes de empezar devuelve todo; se puede seguir otro día', () => {
	base(); abona(BARCO); let v = A.leer(); cierto(X.cancelar(v)); eq([v.nudos, v.actividad], [200, null]); eq(X.cancelar(v), false);
	base(); abona(BARCO); ronda(BARCO, 1); v = A.leer(); eq(X.cancelar(v), false, 'ya empezada'); eq(U.acciones(BARCO, v).map(a => a.k)[0], 'ronda'); eq(A.limpiar(JSON.parse(JSON.stringify(v))).actividad, v.actividad, 'se guarda');
	cierto(/Antes termina/.test(X.falta(VIVERO, v)) && !X.inscribir(VIVERO, v)); const r = ronda(BARCO, -1); eq([r.premio.total, r.actividad.perdida, A.leer().nudos, A.leer().actividad], [0, true, 130, null]); cierto(/No debes nada/.test(G.FinPartida.html(r, '')));
	base({nudos: 10}); eq(abona(VIVERO), false, 'sin fondos'); cierto(/Te faltan 30.Cr/.test(U.htmlActividad(VIVERO, A.leer())));
	const roto = A.vacio(); eq(A.limpiar(Object.assign(roto, {actividad: {nodo: COPA, e: 9}, codice: ['nada', 'copa', 'copa'], acertijos: [3], encargos: -1})), Object.assign(A.vacio(), {codice: ['copa']}));
});

prueba('patrocinio: sin coronas se juega igual, media bolsa, ninguna deuda y el mérito es de quien juega; la fama abre, el dinero no', () => {
	base({nudos: 0}); cierto(abona(COPA, true)); let r; for (let i = 0; i < 8; i++) r = ronda(COPA, 1); eq([r.actividad.total, A.leer().nudos, r.piezas.length, r.actividad.titulo], [300, 300, 1, 'Campana de oro']);
	base({nudos: 0}); abona(COPA, true); ronda(COPA, -1); ronda(COPA, -1); eq(A.leer().nudos, 0); let v = A.leer(); X.inscribir(COPA, v, true); X.cancelar(v); eq(v.nudos, 0, 'cancelar no regala');
	v = base({nudos: 9999}); v.contadores.ganadas = 1; eq([X.inscribir(COPA, v), X.inscribir(COPA, v, true)], [false, false]); cierto(/nombre conocido/.test(U.htmlActividad(COPA, v)));
	eq(X.inscribir(VIVERO, base(), true), false, 'las expediciones no tienen patrocinador');
});

prueba('expediciones: escenas, piezas y premio; las escenas enlazan un duelo con el siguiente', () => {
	for (const [id, pieza] of [[VIVERO, 'farol'], [BARCO, 'mascaron']]) {
		base(); abona(id); const n = A.nodo(id), S = G.ESCENAS[n.escena].s, fin = l => l.filter(o => o.o === 'duelo').map(o => o.q);
		eq(fin(S.antes), [n.duelos[0]]); eq(fin(S.repetir), [n.duelos[0]]); n.duelos.forEach((q, i) => eq(fin(S['victoria:' + q]), n.duelos[i + 1] ? [n.duelos[i + 1]] : [], id + q));
		let r; n.duelos.forEach(() => { r = ronda(id, 1); const p = A.escenaPendiente(A.leer()); cierto(p && /^victoria:/.test(p.sec), 'escena'); const v = A.leer(); v.vistas[p.escena + ':' + p.sec] = 1; v.pendiente = null; A.guardar(v); }); eq(r.piezas.map(p => p.id), [pieza]);
	}
});

prueba('Códice: la historia lo llena sola, también a quien ya la jugó; comprar a la vista y una vez; se conserva en otra travesía', () => {
	const v = base({codice: []}); eq(v.codice, ['astilla', 'mecha', 'grano', 'candado', 'engranaje']); eq(C.revisar(v), []); eq([C.estado(C.buscar('copa'), v), C.estado(C.buscar('llave'), v), C.estado(C.buscar('mapa'), v), C.estado(C.buscar('insignia'), v)], ['vista', 'oculta', 'oculta', 'vista']);
	v.npcs.nell = {visto: 1}; eq(C.estado(C.buscar('mapa'), v), 'vista'); eq(C.enVenta('nell', v).id, 'mapa'); v.nudos = 119; eq(C.comprar('nell', v), null); v.nudos = 120; eq([C.comprar('nell', v).id, v.nudos, C.enVenta('nell', v), C.comprar('nell', v)], ['mapa', 0, null, null]);
	v.vistas['cierre_t1:antes'] = 1; v.actividad = {nodo: COPA, e: 0, pago: 60, pat: 0, jug: 0}; cierto(A.nuevaTravesia(v)); eq([v.codice.length, v.nudos, v.actividad], [6, 60, null]);
	const h = G.CodiceUI.html(v, 'copa'); cierto(!h.includes('Copa de la Campana'), 'una pieza sin conseguir no dice su nombre');
});

prueba('tablón: encargo a la vista que se cobra solo una vez por victoria y va cambiando; ni práctica ni torneos', () => {
	base(); const n = eco.tablon.encargo, antes = A.leer().nudos; cierto(U.acciones('umbra/molen', A.leer()).concat(U.acciones('ferrum/plaza', A.leer())).filter(a => a.k === 'tablon').length >= 1);
	let r = A.alTerminar(res('umbra/molen', 'milo', 1, {vidaFinal: 5, id: 'e1'})); eq(r.encargo, 0); r = A.alTerminar(res('umbra/molen', 'milo', 1, {vidaFinal: 15, id: 'e2'})); eq([r.encargo, A.leer().encargos], [n, 1]); cierto(A.leer().nudos > antes && /encargo del tablón/.test(G.FinPartida.html(r, '')));
	r = A.alTerminar(res('umbra/molen', 'novato_del_torneo', 1, {exhumaciones: 0, vidaFinal: 15, id: 'e3'})); eq(r.encargo, 0, 'practicar');
	const v = A.vacio(); eq(T.cobrar(res('umbra/molen', 'milo', 1, {vidaFinal: 15}), v), 0, 'tablón cerrado'); for (let i = 0; i < 9; i++) { v.encargos = i; cierto(T.encargo(v).t && T.encargo(v).c); }
});

prueba('acertijos: la solución funciona y es la única; paga una vez; con todos, la insignia; no tocan Aprende', () => {
	const val = {}; G.CARTAS.forEach(c => { val[c.id] = c; });
	for (const lec of G.ACERTIJOS) {
		const esc = lec.escenas[0]; cierto(esc.pasos.every(p => p.texto.length <= 90) && lec.pista.length <= 90 && lec.titulo && lec.logro, lec.id);
		const nueva = () => { TL.aplicarReglas(lec, esc, G); const s = E.createGame(TL.opcionesPartida(lec, esc, G.CARTAS)); cierto(TL.montar(s, esc), 'montar ' + lec.id); return s; };
		const sirve = plan => { const s = nueva(), seg = TL.crearSeguimiento(lec, T.BASE); let ev; for (const p of plan) { const id = p.sacrificar || p.jugar, i = s.player.hand.findIndex(c => c.id === id); if (i < 0) return false; ev = p.sacrificar ? E.apply(s, {type: 'sacrifice', index: i}).events : E.playTurn(s, i, p.casilla - 1).events; TL.observar(seg, ev, s); } return seg.superada; };
		cierto(sirve(esc.solucion), 'solución de ' + lec.id); const buenas = new Set();
		for (const sac of [0].concat(esc.mano)) for (const id of esc.mano) if (id !== sac) for (let c = 1; c <= 16; c++) if (!esc.tablero[c] && sirve((sac ? [{sacrificar: sac}] : []).concat({jugar: id, casilla: c}))) buenas.add(c);
		eq([...buenas], [esc.solucion.slice(-1)[0].casilla], 'otra casilla en ' + lec.id);
	}
	base(); const v = A.leer(), n = v.nudos; let o = T.resolver('campanazo', v); eq([o.total, v.nudos], [25, n + 25]); eq(T.resolver('campanazo', v).total, 0); T.resolver('cuarta_esquina', v); o = T.resolver('ultimo_hilo', v); eq(o.pieza.id, 'insignia'); eq(T.resolver('nada', v).total, 0);
	const hechas = JSON.stringify(G.Tutorial.progreso()); G.Titulo.mostrar(); G.Tutorial.iniciar(T.BASE); eq(G.modo, 'tutorial'); cierto(!/Saltar|900/.test(G.Tutorial.panelHtml()) && /Volver al tablón/.test(G.Tutorial.panelHtml()));
	G.Tutorial.seg.superada = true; G.Tutorial.completar(); cierto(/\+25 Cr/.test(G.Tutorial.panelHtml()) && !/900/.test(G.Tutorial.panelHtml()), 'premio'); eq(JSON.stringify(G.Tutorial.progreso()), hechas); G.Tutorial.salir(); eq([G.Tutorial.actual, U.abierto(), U.hoja, T.resuelto('campanazo', A.leer())], [0, true, 'tablon', true]); U.cerrar(true);
});

prueba('objetos clave: el encargo de Remiendo se abre, se compra en tres tiendas con las dos manos, se entrega y no vuelve a cobrar', () => {
	const O = G.Objetos, N = G.Novela, TI = G.TiendaUI, MOLEN = 'umbra/molen', TIENDAS = ['nell', 'edda_krell', 'lorne_vey', 'lotte_brenn'];
	const habla = op => { const S = N.crear('t1_c1_convocatoria', 'repetir', A.leer(), {nodo: MOLEN, npc: 'milo'}), d = []; for (let i = 0; i < 200; i++) { const p = N.avanzar(S); if (p.tipo === 'di') d.push(p.t); else if (p.tipo === 'elige') N.elegir(S, op); else if (p.tipo === 'fin') { N.confirmar(S); return {t: d.join('\n'), duelo: p.duelo}; } } throw new Error('sin fin'); };
	const datos = G.ENCARGOS.reduce((l, e) => l.concat(e.objetos), []); eq(new Set(datos.map(o => o.id)).size, datos.length, 'ids repetidos');
	datos.forEach(o => { cierto(/^<img/.test(G.MochilaUI.icono(o.id)), 'dibujo de ' + o.id); Object.keys(o.tiendas).forEach(q => cierto(G.NPCS[q].tienda && o.tiendas[q].length <= 120, o.id + ' ' + q)); });
	for (const op of [0, 1]) {
		// quien solo ha pasado el capítulo 1 todavía no lo conoce, y sin encargo nadie vende nada
		base({superados: [MOLEN], banderas: {}}); let r = habla(op); cierto(!/Remiendo|ruge/.test(r.t) && r.duelo === 'milo'); eq([O.porEmpezar('milo', A.leer()), U.acciones(MOLEN, A.leer()).some(a => a.t === 'Buscar a Mili')], [null, false]); TIENDAS.forEach(q => eq(O.enVenta(q, A.leer()), []));
		base({nudos: 44, banderas: {}, elecciones: {}}); eq([O.porEmpezar('', A.leer()).id, O.porEmpezar('nell', A.leer()), U.acciones(MOLEN, A.leer())[0].t], ['oso', null, 'Buscar a Mili']);
		r = habla(op); cierto(/Después, ruge/.test(r.t) && r.t.indexOf('Después, ruge') < r.t.indexOf('vuelve a ser de trapo'), 'primero crece en el bosque'); eq(O.porEmpezar('', A.leer()), null); cierto(/Yo le digo Remiendo, porque está roto/.test(r.t), r.t); eq([A.leer().banderas.oso, r.duelo], ['busca', 'milo']);
		cierto(!/Yo le digo Remiendo/.test(habla(op).t), 'no se repite el encargo'); let v = A.leer(), d = U.htmlDiario(v);
		cierto(/El ojo de Remiendo/.test(d) && /Nell lleva botones/.test(d) && !/Lo tienes/.test(d), 'diario'); eq(TIENDAS.map(q => O.enVenta(q, v).map(o => o.id)), [['boton'], ['hilo'], ['aguja'], ['aguja']]);
		TI.npc = 'nell'; TI.v = v; TI.datos = G.Album.leer(); TI.elegida = 0; cierto(/data-objeto="boton"/.test(TI.html(TI.surtido())) && !/undefined/.test(TI.html([])));
		eq(O.comprar('edda_krell', 'boton', v), null, 'otra tienda'); eq([O.comprar('nell', 'boton', v).id, O.comprar('nell', 'boton', v), v.nudos], ['boton', null, 34]); eq(O.comprar('edda_krell', 'hilo', v).id, 'hilo');
		eq([O.comprar('lorne_vey', 'aguja', v), v.nudos, O.porEntregar('milo', v)], [null, 19, null], 'sin coronas no hay aguja'); v.nudos = 20; eq(O.comprar(op ? 'lorne_vey' : 'lotte_brenn', 'aguja', v).id, 'aguja'); A.guardar(v);
		v = A.leer(); eq([v.nudos, v.objetos, O.porEntregar('milo', v).id], [0, ['boton', 'hilo', 'aguja'], 'oso']); cierto(/Mili te espera en Greenland/.test(U.htmlDiario(v)));
		const ac = U.acciones(MOLEN, v); eq([ac[0].t, ac.filter(a => a.oro).length], ['Arreglar a Remiendo', 1]);
		const antes = v.npcs.milo && v.npcs.milo.c || 0; r = habla(op); v = A.leer(); cierto(/Te dio la pata/.test(r.t)); eq([v.banderas.oso, v.npcs.milo.c - antes], ['listo', 3]);
		TIENDAS.forEach(q => eq(O.enVenta(q, v), [])); cierto(!/El ojo de Remiendo/.test(U.htmlDiario(v))); eq(U.acciones(MOLEN, v)[0].t === 'Arreglar a Remiendo', false);
		const t2 = Array.from({length: 6}, () => habla(op).t).join('\n'); cierto(/los dos ojos bien puestos/.test(t2) && !/cuelga|Te dio la pata/.test(t2), 'después ya está arreglado');
	}
	eq(A.limpiar(Object.assign(A.vacio(), {objetos: ['boton', 'boton', 'xx', 3]})).objetos, ['boton']); const viejo = A.vacio(); delete viejo.objetos; eq(A.limpiar(viejo).objetos, []);
	const w = base({objetos: ['boton'], banderas: {oso: 'busca'}}); w.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(w)); eq([w.objetos, w.banderas], [[], {}]);
});

prueba('Remiendo gigante: una sola imagen, entra solo en el bosque de Umbra y nunca habla', () => {
	const F = G.FIGURAS.remiendo, h = G.NovelaUI.htmlFigura('remiendo', 'neutral'); cierto(fs.existsSync(path.join(__dirname, '..', F[1])) && h.indexOf(F[1]) > 0 && /nv-retrato/.test(h));
	const R = require('../tools/escenas.js'), C = R.contexto(), mal = l => { const e = []; R.compilar('[título: x]\n=== antes\n' + l, 'x', C, e, {}); return e.join(); };
	cierto(/no habla/.test(mal('Remiendo (neutral): Hola.')) && /sin expresiones/.test(mal('[entra: Remiendo (enojo) centro]'))); eq(mal('[entra: Remiendo centro]\nRemiendo gruñe.'), '');
	let fondo = ''; R.recorrer(G.ESCENAS.t1_c1_convocatoria.s.repetir, o => { if (o.o === 'fondo') fondo = o.v; if (o.o === 'entra' && o.q === 'remiendo') eq(fondo, 'sendero_faroles'); });
});

prueba('economía: ningún torneo ni expedición da ganancia segura a quien pierde a menudo, y todo cabe en el saldo', () => {
	const seg = v => v.nudos >= 0 && v.nudos === Math.floor(v.nudos); let x = 9; const az = () => (x = (x * 16807) % 2147483647) / 2147483647;
	base({nudos: 60}); for (let i = 0; i < 400; i++) { const v = A.leer(), id = [COPA, VIVERO, BARCO][i % 3], cual = v.actividad ? v.actividad.nodo : id; if (!v.actividad) { if (!X.inscribir(id, v) && !X.inscribir(id, v, true)) continue; A.guardar(v); } ronda(cual, az() < 0.5 ? 1 : -1); cierto(seg(A.leer()), 'saldo'); }
	for (const id in eco.actividades) { const a = X.de(id), p = a.torneo ? 0.6 * 0.6 * (3 - 2 * 0.6) : 0.6, n = X.rondas(id); cierto(a.repetir * Math.pow(p, n) < a.precio, id + ': renta segura al repetir'); }
});

console.log('Actividades: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
