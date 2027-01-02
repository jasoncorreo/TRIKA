// Mercaderes de paso (js/juego/mercaderes.js, 30-dic-2026): Tik y Tok, y Quincy Tack. Aparecen, venden y se van; lo que cuentan es verdad y no revela nada antes de tiempo. Uso: node test/prueba_mercaderes.js
'use strict';
const fs = require('fs'), path = require('path');
const t = require('./entorno.js')(path.join(__dirname, '..')), G = t.global('Game'), A = G.Aventura, M = G.Mercaderes, B = G.Bazar, T = G.TiendaUI, U = G.MapaUI, NU = G.NovelaUI, D = G.CHISMES, R = G.AVENTURA_MERCADERES;
let ok = 0, mal = 0;
const prueba = (n, f) => { try { f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
const almacen = {}, els = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const HISTORIA = ['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'agua', 'ferrum/plaza', 'ferrum/sotano', 'ferrum/talleres', 'ferrum/torre', 'nexoO', 'nexoN', 'nexoE', 'arena', 'veneno'];
const partida = (sup, cr) => { for (const k in almacen) delete almacen[k]; U.cerrar(true); const v = A.vacio(); v.superados = sup.slice(); v.nudos = cr === undefined ? 1e4 : cr; v.contadores.jugadas = v.contadores.ganadas = 20; v.lugar = 'umbra/molen'; Object.keys(G.ESCENAS).forEach(e => { if (!/^visita/.test(e)) v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; }); G.Atlas.revisar(v); return v; };
const noticias = v => M.noticias('tik', v).map(x => x.id), azar = A.azar, con = (n, f) => { A.azar = () => n; try { return f(); } finally { A.azar = azar; } };
const sigue = () => { for (let i = 0; i < 400 && NU.abierta(); i++) if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); };

prueba('aparecen: la primera vez, seguro; en un lugar superado y libre; se quedan unas victorias, se van y vuelven', () => {
	let v = partida(['umbra/molen']); eq(con(0, () => M.sortear(v)), {cambia: false, llega: [], van: []}, 'antes de su capítulo');
	v = partida(HISTORIA.slice(0, 2)); eq(con(0.999, () => M.sortear(v)).llega, ['tik'], 'la primera vez no depende de la suerte'); eq(v.mercaderes.tik.nodo, 'umbra/faroles', 'Greenland ya tiene tienda');
	eq(M.sortear(v), {cambia: false, llega: [], van: []}, 'sigue ahí'); v.contadores.ganadas += R.tik.queda; eq(M.sortear(v).van, ['tik']); eq(M.en('umbra/faroles', v), ''); eq(con(0, () => M.sortear(v)).llega, [], 'acaba de irse');
	v.contadores.ganadas += R.tik.cada; eq(con(0.999, () => M.sortear(v)).llega, []); eq(con(0, () => M.sortear(v)).llega, [], 'un sorteo por victoria'); let n = 0; con(0.98, () => { while (!v.mercaderes.tik.nodo && n++ < 20) { v.contadores.ganadas++; M.sortear(v); } }); cierto(n < 8, 'tarde o temprano vuelven: ' + n);
	for (let i = 0; i < 40; i++) { v = partida(HISTORIA.concat('umbra/pozas', 'ferrum/canales', 'agua')); M.sortear(v); const l = M.ids().map(id => v.mercaderes[id].nodo); cierto(l[0] && l[1] && l[0] !== l[1], 'dos en el mismo sitio'); l.forEach(q => cierto(A.hecho(q, v) && !A.nodo(q).tienda && !G.Actividades.de(q) && A.nodo(q).tipo !== 'tesoro', q)); }
});

prueba('Quincy: solo aparece si tiene un mapa que vender; es el único que los vende; un mapa y una pieza por visita', () => {
	let v = partida(HISTORIA.slice(0, 4)); con(0, () => M.sortear(v)); cierto(!v.mercaderes.quincy_tack, 'todavía no hay mapa'); v = partida(HISTORIA.slice(0, 4).concat('umbra/pozas')); con(0, () => M.sortear(v)); cierto(v.mercaderes.quincy_tack.nodo);
	const de = (q, k) => B.enVenta(q, v).filter(x => x.k === k).map(x => x.id); for (const q in G.NPCS) if (q !== 'quincy_tack') eq(de(q, 'mapa'), [], q); eq(de('quincy_tack', 'mapa'), ['umbra/templo']); const pieza = de('quincy_tack', 'adorno'); eq(pieza, ['tab_mapa']);
	cierto(B.comprar('quincy_tack', 'mapa', 'umbra/templo', v) && B.comprar('quincy_tack', 'adorno', 'tab_mapa', v) && !B.comprar('quincy_tack', 'adorno', 'bor_vientos', v), 'lo demás, otro día'); eq(v.nudos, 1e4 - 600 - G.BAZAR.adornos.find(a => a.id === 'tab_mapa').precio); eq([de('quincy_tack', 'mapa'), de('quincy_tack', 'adorno')], [[], ['tab_mapa']]);
	B.encuentro({npc: 'doxy', nodo: 'umbra/templo', ganador: 1}, v); eq(de('quincy_tack', 'mapa'), [], 'en la misma visita no hay otro'); const vistas = new Set(); for (let i = 0; i < 6; i++) { v.contadores.ganadas += 20; con(0, () => M.sortear(v)); v.contadores.ganadas += 20; const x = v.mercaderes.quincy_tack; if (x.nodo) { vistas.add(x.a); con(0, () => M.sortear(v)); } } eq([...vistas].sort(), G.BAZAR.adornos.filter(x => (x.tiendas || []).indexOf('quincy_tack') >= 0 && x.id !== 'tab_mapa').map(x => x.id).sort(), 'trae, una a una, todo lo que aún no tienes');
});

prueba('noticias: solo de lo que ya se conoce, pocas a la vez, sin repetir, y una pista de la historia hasta el final', () => {
	for (let i = 2; i < HISTORIA.length; i++) { const v = partida(HISTORIA.slice(0, i)), l = M.noticias('tik', v), h = l.filter(x => x.clase === 'historia'); eq(h.length, 1, HISTORIA[i]); const x = M.buscar(h[0].id); cierto(!G.Fichas.cumple(x.hasta, v), x.id); for (const k in D.clases) cierto(l.filter(q => q.clase === k).length <= (D.clases[k].a_la_vez || 1)); }
	eq(noticias(partida(HISTORIA)).filter(x => /^ruta/.test(x)), [], 'terminada la historia, no hay más pistas de ruta');
	const v = partida(HISTORIA.slice(0, 2)); let n = 0; while (M.noticias('tik', v).some(x => x.id[0] !== '*') && n++ < 60) { const x = M.noticias('tik', v).filter(x => x.id[0] !== '*')[0], c = v.nudos; cierto(B.comprar('tik', 'chisme', x.id, v)); eq(v.nudos, c - x.precio); cierto(noticias(v).indexOf(x.id) < 0); } cierto(n > 1 && n < 20); eq(new Set(v.chismes).size, n); eq(B.comprar('tik', 'chisme', v.chismes[0], v), null, 'dos veces, no');
	const p = partida(HISTORIA.slice(0, 2), 9); eq(B.comprar('tik', 'chisme', noticias(p)[0], p), null, 'sin coronas'); cierto(M.noticias('nell', p).length === 0);
});

prueba('los secretos dicen la condición exacta de su hazaña, dejan de venderse al lograrla y la guía ya no los cobra', () => {
	const T_ = {tam_contrarreloj: /diez turnos/, greta_nexos: /cuatro esquinas.*diez de vida/, pozas_tres: /tres duelos/, mano_limpia: /diez duelos sin exhumar/, otto_maestria: /once de vida o más, o con una Tríada/, tesa_contrarreloj: /doce turnos.*seis minutos/, canales_cinco: /cinco duelos/, viento_tres: /tres duelos/, isla_revelada: /sin exhumar/, ceniza_helada: /hielo.*fuego/};
	for (const x of D.lista.filter(q => q.hito)) {
		const h = G.Hitos.buscar(x.hito), c = h.condicion; cierto(T_[x.hito] && T_[x.hito].test(x.texto), x.id);
		const n = {tam_contrarreloj: [c.turnos_propios_max, 10], pozas_tres: [c.n, 3], mano_limpia: [c.n, 10], tesa_contrarreloj: [c.turnos_propios_max + c.o_minutos_max, 18], canales_cinco: [c.n, 5], viento_tres: [c.n, 3], otto_maestria: [c.cualquiera && c.cualquiera[0].vida_min, 11], greta_nexos: [t.global('Engine').DEFAULT_RULES.NEXOS_VIDA_CIERRE, 10]}[x.hito]; if (n) eq(n[0], n[1], x.id + ': cambió la hazaña y no su secreto');
	}
	const v = partida(HISTORIA.slice(0, 2)); cierto(noticias(v).indexOf('sec_quemado') >= 0); eq(G.Hitos.siguientePista(Object.assign(v, {npcs: {tam: {visto: 1}}})).id, 'tam_contrarreloj'); B.comprar('tik', 'chisme', 'sec_quemado', v); eq(v.pistas, ['tam_contrarreloj']); eq(G.Hitos.siguientePista(v), null);
	const w = partida(HISTORIA.slice(0, 2)); w.hitos.push('tam_contrarreloj'); cierto(noticias(w).indexOf('sec_quemado') < 0);
	const todo = JSON.stringify(D); cierto(!/undefined|\{guia|silueta|mano (abierta|cerrada)|\bnudos\b/i.test(todo), 'palabra que no va'); cierto(!/\d+ (secretos|lugares|cartas) en total|de los \d+/.test(todo));
});

prueba('en pantalla: aviso, marca en el mapa, presentación la primera vez, dos voces, y lo comprado se relee en el Diario', () => {
	const v = partida(HISTORIA.slice(0, 2)); A.guardar(v); con(0, () => U.abrir('umbra/faroles')); cierto(/cintas doradas/.test(U.saludo), U.saludo); cierto(/ mercader"/.test(U.htmlMapa('umbra', U.v, '')) && /un mercader de paso/.test(U.htmlMapa('umbra', U.v, '')));
	let a = U.acciones('umbra/faroles', U.v); eq([a[0].k, a[0].npc, a[0].oro, a.filter(x => x.oro).length], ['mercader', 'tik', true, 1]); U.accion('mercader', 'tik'); eq([NU.S.escena, NU.S.sec], ['visita_gemelas', 'antes']); NU.saltar(); eq([NU.paso.tipo, NU.foco], ['elige', 'tik'], 'al saltar, en el celular se ve a quien dijo la última frase'); sigue(); cierto(T.abierta() && T.npc === 'tik', 'la escena acaba en la tienda');
	let h = els.tienda.innerHTML; cierto(/<h1>Tik y Tok<\/h1>/.test(h) && (h.match(/class="ti-figura"/g) || []).length === 2 && /<b>Tik:<\/b>.*<b>Tok:<\/b>/.test(h) && !/data-ti="comprar"|ti-estantes|undefined| \| /.test(h), h.slice(0, 600));
	const id = noticias(T.v)[0], x = M.buscar(id); cierto(h.indexOf(x.titulo) > 0 && h.indexOf(x.texto.split(' | ')[0]) < 0, 'se ve qué es, no lo que dice'); T.accion('bazar', 'chisme|' + id); h = els.tienda.innerHTML; cierto(h.indexOf(x.texto.split(' | ')[0].slice(0, 30)) > 0 && h.indexOf(x.texto.split(' | ')[1].slice(0, 30)) > 0, 'lo cuentan a dos voces'); T.cerrar();
	eq(A.leer().chismes, [id]); eq([A.leer().npcs.tik.visto, A.leer().npcs.tok.visto], [1, 1]); cierto(U.htmlDiario(U.v).indexOf(x.titulo) > 0 && /Lo que cuentan Tik y Tok/.test(U.htmlDiario(U.v)));
	a = U.acciones('umbra/faroles', U.v); cierto(a[0].k !== 'mercader' && a.some(q => q.k === 'mercader' && q.t === 'Tienda: Tik y Tok')); U.accion('mercader', 'tik'); cierto(T.abierta() && !NU.abierta(), 'la segunda vez, directo'); T.cerrar();
	const w = A.leer(); w.contadores.ganadas += R.tik.queda; A.guardar(w); U.cerrar(true); U.abrir(''); cierto(/se fueron detrás de otra noticia/.test(U.noticias.join(' ')), 'se dice que ya no están'); U.cerrar(true);
	const q = partida(HISTORIA.slice(0, 4).concat('umbra/pozas')); A.guardar(q); con(0, () => U.abrir('umbra/cruce')); const donde = U.v.mercaderes.quincy_tack.nodo; U.ver(donde); U.accion('mercader', 'quincy_tack'); eq(NU.S.escena, 'visita_buhonero'); cierto(JSON.stringify(G.ESCENAS.visita_buhonero).indexOf('"prisa"') > 0 && /nv-retrato ancha/.test(NU.htmlFigura('prisa')) && fs.existsSync(path.join(__dirname, '..', G.FIGURAS.prisa[1])) && !G.NPCS.prisa, 'Prisa sale, pero no es un personaje: no habla'); sigue(); h = els.tienda.innerHTML; cierto(T.npc === 'quincy_tack' && /Mapa del templo dormido/.test(h) && /Un mapa sirve para un duelo/.test(h) && !/undefined/.test(h)); T.accion('estante', 'adornos'); cierto(/Tablero del mapa viejo/.test(els.tienda.innerHTML)); T.cerrar(); U.cerrar(true);
});

prueba('chisme de Tok: sale al azar, a veces es un secreto de verdad y a veces mentira, y nadie avisa', () => {
	const v = partida(HISTORIA), falsos = D.lista.filter(x => x.falso), id = '*chisme'; con(0, () => M.sortear(v)); cierto(falsos.length >= 5 && falsos.every(x => x.clase === 'chisme' && !x.hito)); cierto(noticias(v).indexOf(id) >= 0);
	let x = con(0, () => B.comprar('tik', 'chisme', id, v)); eq(M.buscar(v.chismes[0]).clase, 'secreto', 'con suerte, uno útil'); eq(x.dice, M.buscar(v.chismes[0]).texto); eq(v.nudos, 1e4 - D.clases.chisme.precio);
	x = con(0.99, () => B.comprar('tik', 'chisme', id, v)); eq(M.buscar(v.chismes[1]).clase, 'chisme'); let n = 0; while (noticias(v).indexOf(id) >= 0 && n++ < 90) con(0.99, () => B.comprar('tik', 'chisme', id, v)); cierto(M.rumores(v).length === 0 && falsos.filter(q => G.Fichas.cumple(q.si, v)).every(q => v.chismes.indexOf(q.id) >= 0), 'salen todos');
	const h = M.html(v); cierto(!/falso|Secreto<|Chisme<|inventad/i.test(h.replace(/<br>.*?<\/li>/g, '')), 'el Diario no dice cuáles eran ciertos');
});

prueba('paradero: caro, uno por visita, y quien nombra está donde dice', () => {
	for (const [suerte, quien] of [[0, 'doxy'], [0.99, 'quincy_tack']]) {
		const v = partida(HISTORIA.concat('umbra/pozas')); con(0, () => M.sortear(v)); v.mercaderes.quincy_tack.nodo = ''; v.visita = null; eq(M.errantes('tik', v), ['doxy', 'quincy_tack']); cierto(D.clases.paradero.precio >= 200);
		const x = con(suerte, () => B.comprar('tik', 'chisme', '*paradero', v)), nodo = quien === 'doxy' ? v.visita && v.visita.nodo : v.mercaderes.quincy_tack.nodo; cierto(nodo && x.dice.indexOf(A.nodo(nodo).nombre) > 0 && x.dice.indexOf('{') < 0, quien); cierto(noticias(v).indexOf('*paradero') < 0, 'uno por visita');
		const w = A.limpiar(JSON.parse(JSON.stringify(v))); eq([w.visita, w.mercaderes.tik, w.mercaderes.quincy_tack.nodo, noticias(w).indexOf('*paradero')], [v.visita, v.mercaderes.tik, v.mercaderes.quincy_tack.nodo, -1], 'se guarda');
	}
	const v = partida(HISTORIA); con(0, () => M.sortear(v)); v.nudos = 100; eq(B.comprar('tik', 'chisme', '*paradero', v), null, 'sin coronas, nada'); cierto(!v.mercaderes.tik.p);
});

prueba('regateo con Nell, platos de Lotte y simetría de Lorne', () => {
	const E = G.Economia, v = partida(HISTORIA), no = () => false, s = q => E.surtido(q, v, G.CARTAS, no), antes = s('nell').map(x => x.precio), ad = B.enVenta('nell', v).filter(x => x.k === 'adorno')[0];
	cierto(!E.puedeRegatear('edda_krell', v) && E.puedeRegatear('nell', v)); eq(con(0.99, () => E.regatear('nell', v)), false); cierto(!E.puedeRegatear('nell', v), 'un intento por victoria'); eq(s('nell').map(x => x.precio), antes); v.contadores.ganadas++;
	eq(con(0, () => E.regatear('nell', v)), true); cierto(B.enVenta('nell', v).filter(x => x.id === ad.id)[0].precio === Math.round(ad.precio * 0.8)); eq(A.limpiar(JSON.parse(JSON.stringify(v))).tiendas.nell.d, 1); B.comprar('nell', 'adorno', ad.id, v); eq(v.nudos, 1e4 - Math.round(ad.precio * 0.8)); eq(v.tiendas.nell.d, 0, 'vale para una compra');
	eq(B.plato('nell', v), ''); const p = G.BAZAR.platos, vio = new Set(); for (let i = 0; i < 60; i++) vio.add(B.plato('lotte_brenn', v)); cierto(vio.size > 20); v.contadores.racha = 2; const z = B.plato('lotte_brenn', v); cierto(p.remates.perdiendo.some(x => z.indexOf(x) > 0), 'el remate depende de cómo te va');
	const l = s('lorne_vey'); eq(E.comprar('lorne_vey', l[l.length - 1].id, v, G.CARTAS, no), ''); eq(con(0.5, () => E.simetria('lorne_vey', v, G.CARTAS, no)), 0); const g = con(0, () => E.simetria('lorne_vey', v, G.CARTAS, no)), c = v.nudos; cierto(g && g !== l[l.length - 1].id && s('lorne_vey').filter(x => x.id === g)[0].vendida); eq(v.nudos, c, 'es un regalo'); eq(con(0, () => E.simetria('nell', v, G.CARTAS, no)), 0);
	for (const q of ['nell', 'lotte_brenn', 'lorne_vey']) { A.guardar(partida(HISTORIA)); con(0, () => T.abrir(q)); cierto(els.tienda.innerHTML.indexOf(G.NPCS[q].tienda.presenta[0].slice(0, 9)) > 0, q + ' se presenta al entrar'); T.cerrar(); con(0, () => T.abrir(q)); const h = els.tienda.innerHTML; cierto(/data-ti="regatear"/.test(h) === (q === 'nell') && /Hoy hay sopa de/.test(h) === (q === 'lotte_brenn') && !/undefined/.test(h), q); if (q === 'nell') { con(0, () => T.accion('regatear')); cierto(!/data-ti="regatear"/.test(els.tienda.innerHTML) && /corazón|emperador/.test(T.dice)); } T.cerrar(); }
});

prueba('guardado: lo dañado se descarta; en otra travesía se van y lo comprado se queda', () => {
	const v = partida(HISTORIA.concat('umbra/pozas')); con(0, () => M.sortear(v)); v.chismes = ['chi_nell', 'sec_atajo']; eq(A.limpiar(JSON.parse(JSON.stringify(v))).mercaderes, v.mercaderes); eq(A.limpiar(JSON.parse(JSON.stringify(v))).chismes, v.chismes);
	const roto = A.limpiar({formato: 3, superados: ['umbra/molen'], chismes: ['nada', 'chi_nell', 'chi_nell', 3], mercaderes: {tik: {n: 'x', nodo: 'arena', hasta: 5}, otro: {n: 1}, quincy_tack: 7}}); eq([roto.chismes, Object.keys(roto.mercaderes), roto.mercaderes.tik.nodo, roto.mercaderes.tik.n], [['chi_nell'], ['tik'], '', 0]);
	eq(A.limpiar({formato: 3}).mercaderes, {}); cierto(A.nuevaTravesia(v)); eq([v.mercaderes.tik.nodo, v.mercaderes.quincy_tack.nodo, v.chismes.length], ['', '', 2]); cierto(!M.sortear(v).llega.length, 'antes de llegar a su capítulo, nadie');
});

prueba('la historia no los necesita, y no dan nada para el duelo', () => {
	const F = fs.readFileSync(path.join(__dirname, '../js/datos/aventura.js'), 'utf8'); cierto(!/abre: "(?:chisme|mercader)/.test(F)); for (const q of ['tik', 'tok', 'quincy_tack']) { cierto(!G.NPCS[q].rango, q + ' no combate'); cierto(G.VOZ_DE[q] && NU.RASGOS[q], q + ' sin voz o sin figura'); }
	for (const k in B.enVenta('quincy_tack', partida(HISTORIA))) cierto(/^(mapa|adorno)$/.test(B.enVenta('quincy_tack', partida(HISTORIA))[k].k)); cierto(D.clases.historia.precio <= 15, 'una pista de la historia tiene que ser barata');
});

prueba('Celia: la primera lectura es la de la dama del conejo y se cuenta en su mesa; las demás, al azar y sin repetir; se pagan y no dan nada más', () => {
	const L = G.LECTURAS, sin = HISTORIA.slice(0, 2), con3 = HISTORIA.slice(0, 3); cierto(L.lista.length >= 20 && /grandes retos/.test(L.destino) && /balanza/.test(L.destino) && /en tus manos/.test(L.destino) && /dama del conejo/.test(L.destino));
	let v = partida(sin); con(0, () => M.sortear(v)); cierto(!v.mercaderes.celia, 'antes de su capítulo'); v = partida(con3); cierto(con(0, () => M.sortear(v)).llega.indexOf('celia') < 0 || v.mercaderes.celia.nodo !== v.mercaderes.tik.nodo, 'dos en el mismo sitio');
	v = partida(HISTORIA.slice(0, 4).concat('umbra/pozas'), 1000); M.poner('celia', v, 'umbra/cruce'); eq(B.enVenta('celia', v).map(x => [x.k, x.precio]), [['lectura', L.precio]]); eq(B.enVenta('tik', v).filter(x => x.k === 'lectura'), []);
	const antes = JSON.stringify(Object.assign(JSON.parse(JSON.stringify(v)), {nudos: 0, lecturas: 0})); let x = B.comprar('celia', 'lectura', 'lectura', v); eq([x.escena, x.dice, v.lecturas, v.nudos], ['lectura', L.destino, ['destino'], 1000 - L.precio]);
	const vistas = L.lista.map(() => { const q = B.comprar('celia', 'lectura', 'lectura', v); cierto(!q.escena); return q.dice; }); eq(new Set(vistas).size, L.lista.length, 'repetidas'); eq(vistas.slice().sort(), L.lista.map(q => q.t).sort());
	x = con(0.999, () => B.comprar('celia', 'lectura', 'lectura', v)); cierto(x.dice !== vistas[vistas.length - 1] && !x.escena, 'dos veces seguidas la misma'); eq(v.lecturas.length, 2); eq(JSON.stringify(Object.assign(JSON.parse(JSON.stringify(v)), {nudos: 0, lecturas: 0})), antes, 'solo cambia el dinero');
	v.nudos = L.precio - 1; eq(B.comprar('celia', 'lectura', 'lectura', v), null, 'sin coronas'); A.guardar(v); eq(A.leer().lecturas, v.lecturas); A.guardar(Object.assign(v, {lecturas: ['nada', 'vaca', 7]})); eq(A.leer().lecturas, ['destino', 'vaca'], 'un guardado raro no rompe nada');
	cierto(!/undefined|\{guia|silueta|liebre|\bsueñ|batería/i.test(JSON.stringify(L) + JSON.stringify(G.ESCENAS.visita_celia)), 'palabra que no va');
});

prueba('Celia en pantalla: se presenta, la primera lectura abre su escena y vuelve a la mesa, y todo se relee en el Diario', () => {
	const v = partida(HISTORIA.slice(0, 4), 100); v.contadores.ganadas = 20; M.poner('celia', v, 'umbra/cruce'); v.mercaderes.tik = {g: 20, s: 20, n: 1, nodo: '', hasta: 0, v: 0, a: ''}; A.guardar(v); U.abrir('umbra/cruce'); U.ver('umbra/cruce');
	let a = U.acciones('umbra/cruce', U.v); eq([a[0].npc, a[0].t], ['celia', 'Acercarse a la mesa']); U.accion('mercader', 'celia'); eq([NU.S.escena, NU.S.sec], ['visita_celia', 'antes']); sigue(); cierto(T.abierta() && T.npc === 'celia'); let h = els.tienda.innerHTML; cierto(/<h1>Celia<\/h1>/.test(h) && /Pedir una por 15\u00a0Cr/.test(h) && !/ti-estantes|undefined|data-ti="comprar"/.test(h), h.slice(-900));
	T.accion('bazar', 'lectura|lectura'); eq([NU.S.escena, NU.S.sec, T.abierta()], ['visita_celia', 'lectura', false]); sigue(); cierto(T.abierta() && T.npc === 'celia', 'vuelve a la mesa'); eq([A.leer().lecturas, A.leer().nudos], [['destino'], 85]);
	T.accion('bazar', 'lectura|lectura'); cierto(T.abierta() && !NU.abierta()); eq(A.leer().lecturas.length, 2); const q = M.lectura(A.leer().lecturas[1]).t; cierto(els.tienda.innerHTML.indexOf(G.Tutorial.esc(q)) > 0); T.cerrar();
	a = U.acciones('umbra/cruce', U.v); cierto(a.some(z => z.k === 'mercader' && z.t === 'Que Celia lea las cartas')); h = U.htmlDiario(U.v); cierto(/Lo que leyó Celia/.test(h) && /dama del conejo/.test(h) && h.indexOf(G.Tutorial.esc(q)) > 0); cierto(!/Lo que leyó/.test(U.htmlDiario(partida(HISTORIA)))); U.cerrar(true);
});

console.log('Mercaderes de paso: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : ''));
process.exit(mal ? 1 : 0);
