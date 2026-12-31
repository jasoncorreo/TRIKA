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
	cierto(B.comprar('quincy_tack', 'mapa', 'umbra/templo', v) && B.comprar('quincy_tack', 'adorno', 'tab_mapa', v) && !B.comprar('quincy_tack', 'adorno', 'bor_vientos', v), 'lo demás, otro día'); eq(v.nudos, 1e4 - 600 - 450); eq([de('quincy_tack', 'mapa'), de('quincy_tack', 'adorno')], [[], ['tab_mapa']]);
	B.encuentro({npc: 'doxy', nodo: 'umbra/templo', ganador: 1}, v); eq(de('quincy_tack', 'mapa'), [], 'en la misma visita no hay otro'); const vistas = new Set(); for (let i = 0; i < 6; i++) { v.contadores.ganadas += 20; con(0, () => M.sortear(v)); v.contadores.ganadas += 20; const x = v.mercaderes.quincy_tack; if (x.nodo) { vistas.add(x.a); con(0, () => M.sortear(v)); } } cierto(vistas.size === 2 && !vistas.has('tab_mapa'), 'trae lo que aún no tienes: ' + [...vistas]);
});

prueba('noticias: solo de lo que ya se conoce, pocas a la vez, sin repetir, y una pista de la historia hasta el final', () => {
	for (let i = 2; i < HISTORIA.length; i++) { const v = partida(HISTORIA.slice(0, i)), l = M.noticias('tik', v), h = l.filter(x => x.clase === 'historia'); eq(h.length, 1, HISTORIA[i]); const x = M.buscar(h[0].id); cierto(!G.Fichas.cumple(x.hasta, v), x.id); for (const k in D.clases) cierto(l.filter(q => q.clase === k).length <= D.clases[k].a_la_vez); }
	eq(noticias(partida(HISTORIA)).filter(x => /^ruta/.test(x)), [], 'terminada la historia, no hay más pistas de ruta');
	const v = partida(HISTORIA.slice(0, 2)); let n = 0; while (M.noticias('tik', v).length && n++ < 60) { const x = M.noticias('tik', v)[0], c = v.nudos; cierto(B.comprar('tik', 'chisme', x.id, v)); eq(v.nudos, c - x.precio); cierto(noticias(v).indexOf(x.id) < 0); } cierto(n > 1 && n < 20); eq(new Set(v.chismes).size, n); eq(B.comprar('tik', 'chisme', v.chismes[0], v), null, 'dos veces, no');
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

prueba('guardado: lo dañado se descarta; en otra travesía se van y lo comprado se queda', () => {
	const v = partida(HISTORIA.concat('umbra/pozas')); con(0, () => M.sortear(v)); v.chismes = ['chi_nell', 'sec_atajo']; eq(A.limpiar(JSON.parse(JSON.stringify(v))).mercaderes, v.mercaderes); eq(A.limpiar(JSON.parse(JSON.stringify(v))).chismes, v.chismes);
	const roto = A.limpiar({formato: 3, superados: ['umbra/molen'], chismes: ['nada', 'chi_nell', 'chi_nell', 3], mercaderes: {tik: {n: 'x', nodo: 'arena', hasta: 5}, otro: {n: 1}, quincy_tack: 7}}); eq([roto.chismes, Object.keys(roto.mercaderes), roto.mercaderes.tik.nodo, roto.mercaderes.tik.n], [['chi_nell'], ['tik'], '', 0]);
	eq(A.limpiar({formato: 3}).mercaderes, {}); cierto(A.nuevaTravesia(v)); eq([v.mercaderes.tik.nodo, v.mercaderes.quincy_tack.nodo, v.chismes.length], ['', '', 2]); cierto(!M.sortear(v).llega.length, 'antes de llegar a su capítulo, nadie');
});

prueba('la historia no los necesita, y no dan nada para el duelo', () => {
	const F = fs.readFileSync(path.join(__dirname, '../js/datos/aventura.js'), 'utf8'); cierto(!/abre: "(?:chisme|mercader)/.test(F)); for (const q of ['tik', 'tok', 'quincy_tack']) { cierto(!G.NPCS[q].rango, q + ' no combate'); cierto(G.VOZ_DE[q] && NU.RASGOS[q], q + ' sin voz o sin figura'); }
	for (const k in B.enVenta('quincy_tack', partida(HISTORIA))) cierto(/^(mapa|adorno)$/.test(B.enVenta('quincy_tack', partida(HISTORIA))[k].k)); cierto(D.clases.historia.precio <= 15, 'una pista de la historia tiene que ser barata');
});

console.log('Mercaderes de paso: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : ''));
process.exit(mal ? 1 : 0);
