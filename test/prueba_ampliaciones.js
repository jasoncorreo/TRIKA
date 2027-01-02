// Álbum que se amplía con coronas (funciones, páginas, huecos de mazo, familias, acabados) y libros de personajes y de Mentores (js/juego/{album,bazar,fichas}.js).
// Uso: node test/prueba_ampliaciones.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), A = G.Aventura, B = G.Bazar, L = G.Album, U = G.AlbumUI, F = G.Fichas, M = G.Mazos, D = G.BAZAR.album, W = G.Adornos, els = {}, almacen = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const limpio = () => { for (const k in almacen) delete almacen[k]; U.cerrar(); G.MapaUI.cerrar(true); A.salir(); W.cargar(); };
const TODO = A.todos().filter(id => !A.nodo(id).region && !A.nodo(id).abre);
const partida = (sup, cr) => { const v = A.vacio(); v.superados = (sup || []).slice(); v.nudos = cr === undefined ? 1e5 : cr; v.contadores.jugadas = v.contadores.ganadas = 9; G.Atlas.revisar(v); return v; };
const vende = (q, v) => B.enVenta(q, v).filter(x => /^(funcion|paginas|huecos)$/.test(x.k)).map(x => x.id);
const libres = G.CARTAS.filter(c => G.cartaDisponible(c.id) && !G.Economia.soloSeGana(c.id) && L.estado(c.id) !== 'obtenida').map(c => c.id);
const llenar = n => { for (let i = 0; i < n; i++) L.obtener(libres[i], 1000 + i, 'prueba'); };

prueba('empieza sencillo: lo que hace falta para jugar se ve siempre; crónica, leyendas y familias, solo con su función', () => {
	limpio(); const id = Object.keys(L.leer().cartas)[0], ver = f => { const v = partida(TODO); v.album.f = f; A.guardar(v); U.abrir(); const h = U.htmlDetalle(U.fichaDe(+id)), p = U.htmlPantalla(); U.cerrar(); return [h, p]; };
	let [h, p] = ver([]); for (const x of ['Coste de maná', 'al-cruz', 'al-estrellas', 'al-elem']) cierto(h.indexOf(x) > 0, 'falta ' + x);
	cierto(!/Crónica<\/h3>|Afinidad|Veces jugada|Obtenida<|al-lore/.test(h), 'se ve de más'); cierto(!/ampliar|Crónica|leyendas|[Ff]amilia/.test(h + p) && !/Más usadas|data-f="familia"|al-modo/.test(p) && /queda sitio para 30 cartas/.test(p), p.slice(0, 900));
	[h] = ver(['cronica']); cierto(/Crónica<\/h3>/.test(h) && /Veces jugada/.test(h) && !/al-lore|Obtenida</.test(h));
	[h] = ver(['leyendas']); cierto(/al-lore/.test(h) && /Obtenida</.test(h) && !/Veces jugada/.test(h));
	[h, p] = ver(['cronica', 'leyendas', 'familias', 'personajes', 'mentores']); cierto(/Veces jugada/.test(h) && /al-lore/.test(h) && !/al-ampliar/.test(h + p) && /data-f="familia"/.test(p) && /al-modo/.test(p) && /Más usadas/.test(p));
	U.abrir({todo: true}); cierto(U.tiene('cronica') && !/al-sitio|al-ampliar/.test(U.htmlPantalla()), 'la vista de pruebas lo enseña todo'); U.cerrar();
});

prueba('compras: cada función una vez y a su hora; sin coronas, no; las páginas no se acaban y los huecos de mazo sí', () => {
	limpio(); eq(vende('nell', partida()), ['cronica', 'leyendas', 'paginas', 'huecos'], 'al principio, los mazos ya se pueden ampliar');
	eq([vende('nell', partida(['umbra/faroles'])).indexOf('personajes') >= 0, vende('nell', partida(['umbra/faroles'])).indexOf('mentores') >= 0, vende('nell', partida(TODO)).indexOf('mentores') >= 0], [true, false, true], 'personajes en el capítulo 2 y Mentores en el 3');
	const v = partida(TODO, 149); eq([B.comprar('nell', 'funcion', 'cronica', v), v.nudos], [null, 149]); v.nudos = 1e5;
	for (const f of D.funciones) { const n = v.nudos; cierto(B.comprar('edda_krell', 'funcion', f.id, v)); eq(v.nudos, n - f.precio); eq(B.comprar('nell', 'funcion', f.id, v), null, 'dos veces'); }
	const pago = (k, n) => { const l = []; for (let i = 0; i < n; i++) { const a = v.nudos; if (!B.comprar('nell', k, k, v)) break; l.push(a - v.nudos); } return l; };
	eq(pago('paginas', 5), [60, 90, 120, 120, 120], 'nadie se queda sin poder guardar sus cartas'); eq(pago('huecos', 9), D.huecos.precios); eq([v.album.p, v.album.c], [5, 6]); eq(M.tope(), 1); A.guardar(v); eq(M.tope(), 7, 'siete mazos como mucho'); limpio(); eq(vende('nell', v), ['paginas']);
	eq(A.limpiar(JSON.parse(JSON.stringify(v))).album, v.album); eq(A.limpiar({formato: 3, album: {f: ['cronica', 'cronica', 'x', 3], p: -2, c: 77}}).album, {f: ['cronica'], p: 0, c: 0}); eq(A.limpiar({formato: 3}).album, {f: [], p: 0, c: 0}); eq([1, 3].map(m => A.limpiar({formato: 3, album: {f: [], p: 0, m}}).album.c), [5, 6], 'quien pagó estuches de los de antes conserva su sitio');
	const top = D.funciones.map(x => x.precio); cierto(Math.min(...top) >= 150 && Math.max(...top) < G.BAZAR.vitrina.precio, 'caras, pero no más que la carta única');
});

prueba('sitio: lo que no cabe queda en depósito, no se pierde y no viaja; con páginas nuevas vuelve; las de la historia no ocupan', () => {
	limpio(); llenar(30); let e = L.espacio(); eq([e.sitio, e.libres, e.guardadas], [90, 0, 0]); llenar(33); e = L.espacio(); const ult = libres[32];
	eq([e.guardadas, L.enDeposito(ult), L.estado(ult), L.ficha(ult).deposito, !!L.utiles()[ult], !!L.utiles()[libres[0]]], [3, true, 'obtenida', true, false, true]);
	const h = Object.keys(G.CARTAS_HISTORIA).map(A.cartaHistoria).filter(id => id && L.estado(id) !== 'obtenida')[0]; L.obtener(h, 5000, 'historia'); eq([L.enDeposito(h), L.espacio().guardadas], [false, 3], 'la historia no ocupa');
	eq(M.sinObtener([ult, libres[0], h]), 1, 'el mazo de Aventura no la acepta'); A.guardar(partida(TODO)); U.abrir(); cierto(/3 cartas tuyas en depósito: Nell te las guarda/.test(els.album.innerHTML) && /en depósito/.test(U.htmlCarta(U.fichaDe(ult))) && /En depósito: Nell/.test(U.htmlDetalle(U.fichaDe(ult)))); U.cerrar();
	const x = A.entregar(libres[40], 'Duelo'); eq(x.deposito, true); G.MapaUI.anunciar({cartas: [x]}, [], false); cierto(/No cabe: Nell te la guarda/.test(G.MapaUI.noticias.join()));
	const v = A.leer(); cierto(B.comprar('nell', 'paginas', 'paginas', v)); A.guardar(v); e = L.espacio(); eq([e.sitio, e.guardadas, L.enDeposito(ult), M.sinObtener([ult])], [120, 0, false, 0]); eq(L.obtener(libres[41], 9000, ''), true);
});

prueba('quien ya jugaba no pierde nada: ni sitio para sus cartas, ni mazos', () => {
	limpio(); llenar(75); const d = JSON.parse(almacen['trika.album']); delete d.sitio; almacen['trika.album'] = JSON.stringify(d); let e = L.espacio(); cierto(e.guardadas === 0 && e.libres > 0 && e.sitio === 150, JSON.stringify([e.sitio, e.libres, e.guardadas]));
	eq(JSON.parse(almacen['trika.album']).sitio, 150, 'queda anotado una vez'); llenar(95); cierto(L.espacio().guardadas === 5 && L.leer().sitio === 150, 'y no crece solo');
	const ids = M.mazoInicial(); cierto(M.guardar('M0', ids).ok); const no = M.guardar('otro', ids); cierto(!no.ok && /Solo tienes una caja/.test(no.mensaje), no.mensaje);
	const v = partida(); B.comprar('nell', 'huecos', 'huecos', v); A.guardar(v); eq([M.tope(), M.guardar('otro', ids).ok, M.guardar('más', ids).ok], [2, true, false]); almacen['trika.mazos'] = JSON.stringify(Array.from({length: 12}, (_, i) => ({nombre: 'V' + i, ids}))); eq(M.listar().length, 12);
});

prueba('los mazos salen del Álbum: el editor, el relleno, «Hacer legal», copiar e importar solo usan cartas propias; una carta vale en varios mazos', () => {
	limpio(); const mias = L.utiles(), tuya = +Object.keys(mias)[0], ajena = libres.filter(id => !mias[id])[0], todas = l => l.every(id => mias[id]); const v0 = partida(); v0.album.c = 6; A.guardar(v0);
	M.vista = 'editor'; M.nuevo(); cierto(new RegExp('· ' + Object.keys(mias).length + ' cartas').test(M.htmlCatalogo()), 'el catálogo es el Álbum'); eq([M.anadirCarta(ajena).razon, M.anadirCarta(tuya).ok, M.anadirCarta(tuya).razon], ['album', true, 'repetida']); cierto(/no está en tu Álbum|ya está en el mazo/.test(M.ed.msg));
	M.rellenar(3); cierto(todas(M.ed.ids) && M.estado(M.ed.ids).valido && new Set(M.ed.ids).size === M.ed.ids.length, 'relleno'); cierto(M.guardarEditor(false).ok && M.duplicar(M.ed.nombre).ok, 'la misma carta en dos mazos'); const dos = M.listar(); eq(dos[0].ids, dos[1].ids);
	const viejo = M.setsHechos().map(s => M.hecho('set:' + s)).filter(x => !todas(x.ids))[0]; cierto(M.copiarHecho(viejo.nombre) && todas(M.ed.ids) && /Álbum/.test(M.ed.msg), M.ed.msg); eq(M.hecho(viejo.nombre).ids.length, viejo.ids.length);
	eq(M.importarTexto(JSON.stringify([ajena])).ok, false); const r = M.importarTexto(JSON.stringify([ajena, tuya])); cierto(r.ok && /fuera 1 que no/.test(r.mensaje), r.mensaje); eq(M.buscar(r.nombre).ids, [tuya]);
	cierto(M.guardar('De antes', viejo.ids).ok && M.usar('De antes').ok, 'un mazo de antes se conserva y se usa'); M.editar('De antes'); cierto(/no están? en tu Álbum/.test(M.htmlMazo())); M.hacerLegal(2); cierto(todas(M.ed.ids) && M.estado(M.ed.ids).valido, 'Hacer legal lo pasa a cartas propias'); M.cerrar();
});

prueba('cajas de mazo: la de cartón siempre; las compradas, una por mazo; apagadas o ajenas, la de cartón; no cambian el mazo', () => {
	limpio(); const W = G.Adornos, ids = M.mazoInicial(), nodo = (n, a) => ({getAttribute: k => (k === 'data-n' ? n : k === 'data-arg' ? a : null)}); cierto(M.guardar('Uno', ids).ok); let h = M.htmlLista(); cierto(/<span class="mz-caja"><img src="img\/aventura\/cajas\/caj_cordel/.test(h), 'sin elección'); cierto(!M.ponerCaja('Uno', 'caj_gala'), 'sin comprarla, no');
	const v = partida(); v.nudos = 999; v.album.c = 1; v.adornos = ['caj_bosque', 'fun_trigo']; A.guardar(v); eq(M.cajas(), ['caj_cordel', 'caj_bosque']); cierto(M.guardar('Dos', ids).ok); M.accion('verCajas', nodo('Uno')); h = M.htmlLista(); eq((h.match(/data-acc="ponerCaja"/g) || []).length, 2); M.accion('ponerCaja', nodo('Uno', 'caj_bosque'));
	h = M.htmlLista(); cierto(/caj_bosque[^]*caj_cordel/.test(h) && !/ponerCaja/.test(h), 'cada mazo la suya'); M.guardar('Uno', ids.slice(1), 'Uno'); eq([M.buscar('Uno').caja, M.buscar('Uno').ids.length], ['caj_bosque', ids.length - 1], 'editar no la pierde'); M.guardar('Uno', ids, 'Uno');
	cierto(W.poner('caj_bosque', v.adornos)); cierto((M.htmlLista().match(/caj_bosque/g) || []).length === 2, 'puesta en la Mochila, para todos'); M.ponerCaja('Dos', 'caj_cordel'); cierto(/caj_cordel/.test(M.htmlLista())); W.alternar(); cierto(!/caj_bosque/.test(M.htmlLista()), 'adornos apagados'); W.alternar(); W.poner('caj_bosque', v.adornos); M.cerrar();
});

prueba('familias: dragones con dragones; las del agua, también aparte; una carta solo avistada no descubre qué es; sin totales', () => {
	limpio(); llenar(40); const v = partida(TODO); v.album.f = ['familias']; A.guardar(v); const vista = libres.filter(id => L.estado(id) !== 'obtenida')[50]; L.ver(vista, 1);
	const l = L.familias(); cierto(l.length > 5 && l.every(c => c.nombre && c.fichas.some(f => f.estado === 'obtenida')) && !l.some(c => c.fichas.some(f => f.id === vista && f.estado)), 'la avistada no sale');
	for (const c of l) for (const f of c.fichas) if (f.estado) { const k = G.CRIATURA_DE[f.id]; cierto(c.familia ? k.tipo === c.familia || c.familia === 15 : f.elemento === 'AGUA', c.nombre + ' ' + f.nombre); }
	U.abrir(); U.accion('agrupar', {getAttribute: () => '1'}); cierto(U.porFamilia && /Demonios|Dragones|Bestias/.test(els.album.innerHTML) && !/\d+ ?(de|\/) ?\d+/.test(els.album.innerHTML.replace(/<[^>]*>/g, ' ').replace(/\d+ de [a-z]+ de \d+/g, '')));
	const n = U.lista().map(f => f.id); eq(new Set(n).size, n.length, 'nadie sale dos veces al pasar páginas'); const fam = U.familiasMias()[0]; U.cambiarFiltro('familia', String(fam[0])); cierto(U.lista().length && U.lista().every(f => f.familias.indexOf(fam[0]) >= 0)); U.cerrar();
});

prueba('acabados: plata, oro y piedras van encima de cualquier cubierta', () => {
	limpio(); const v = partida(TODO); for (const [q, id] of [['nell', 'alb_bosque'], ['edda_krell', 'aca_plata'], ['lotte_brenn', 'aca_oro'], ['lorne_vey', 'aca_gemas']]) cierto(B.comprar(q, 'adorno', id, v), id); cierto(W.poner('alb_bosque', v.adornos) && W.poner('aca_gemas', v.adornos)); eq([W.puesto('album'), W.puesto('acabado')], ['alb_bosque', 'aca_gemas']);
	const css = fs.readFileSync(path.join(raiz, 'styles.css'), 'utf8'); for (const id in W.ACABADOS) W.esquineras(id).forEach((r, i) => { cierto(fs.existsSync(path.join(raiz, r)), r); cierto(css.indexOf('[data-acabado=' + id + '] #album .al-cantos i' + (W.ACABADOS[id][1] > 1 ? ':nth-child(' + (i + 1) + ')' : '') + ' { background-image: url("' + r + '")') > 0, 'la misma esquina en el Álbum y en la tienda: ' + r); }); for (const a of G.BAZAR.adornos) if (/^(album|acabado)$/.test(a.tipo)) cierto(css.indexOf('[data-' + a.tipo + '=' + a.id + '] #album') > 0 && W.existe(a), a.id + ' sin estilo'); cierto(/al-cantos/.test(U.htmlPantalla.toString()));
});

prueba('libros de personajes y de Mentores: nadie sale antes de conocerlo, ni una página antes de vivirla, y nunca se dice cuántos faltan', () => {
	limpio(); const v = partida(); eq([F.lista('personajes', v).map(x => x.id), F.lista('mentores', v).map(x => x.id)], [['ulu'], ['ulu']]); eq([F.de('personajes', 'doxy', v), F.de('mentores', 'matamoscas', v)], [null, null], 'Moxy, sin conocerla');
	const texto = () => F.html('personajes', v, '') + F.html('mentores', v, '') + G.FICHAS.personajes.concat(G.FICHAS.mentores).map(x => F.html('personajes', v, x.id) + F.html('mentores', v, x.id)).join(''); cierto(!/Moxy|Matamoscas|Tesa|Corvin|Bardin/.test(texto()), 'se escapa un nombre');
	v.npcs.milo = {visto: 1}; v.nombres.push('milo'); let m = F.de('mentores', 'remiendo', v); eq([m.nombre, m.paginas.length, m.mas, /oso\.webp/.test(m.imagen)], ['El oso de Mili', 1, true, true]); cierto(!/Remiendo|gigante/.test(texto())); eq(F.de('personajes', 'milo', v).datos.find(d => d[0] === 'Mentor')[1], 'El oso de Mili');
	v.banderas.oso = 'busca'; m = F.de('mentores', 'remiendo', v); eq([m.nombre, m.paginas.length, /gigante/.test(m.imagen)], ['Remiendo', 2, true]); v.npcs.tesa = {visto: 1}; cierto(!/brazo/.test(F.html('personajes', v, 'tesa')) && /todavía no te ha contado/.test(F.html('personajes', v, 'tesa')));
	v.superados.push('ferrum/tejados'); cierto(/brazo/.test(F.html('personajes', v, 'tesa'))); cierto(!/\d+ ?(de|\/) ?\d+|faltan? \d/.test(texto().replace(/<[^>]*>/g, ' ')), 'dice un total'); v.npcs.rhea_vorn = {visto: 1, v: 1}; v.superados.push('umbra/camino'); cierto(/lebrel de humo/.test(texto()) && !/Rastro/.test(texto()), 'aún no se sabe su nombre');
});

prueba('libros: lo que se supo no se olvida en otra travesía; lo dañado se descarta; fichas completas y con su dibujo', () => {
	limpio(); const v = partida(A.todos().filter(id => !A.nodo(id).region)); v.vistas['cierre_t1:antes'] = 1; v.banderas = {oso: 'listo', silla_nota: 'si', carta_viento: 'si', sopa_pagada: 'si', estuche_visto: 'si', cefiro: 'si'}; v.mano = 'abierta'; v.mapas = ['cala']; for (const x of G.FICHAS.personajes) v.npcs[x.id] = {visto: 1, v: 1}; const antes = F.LIBROS && Object.keys(F.LIBROS).map(l => F.lista(l, v)); cierto(A.nuevaTravesia(v)); eq(v.banderas, {});
	const quita = l => l.map(x => [x.id, x.nombre, x.paginas.length]); eq(quita(F.lista('mentores', v)), quita(antes[1])); eq(quita(F.lista('personajes', v)), quita(antes[0])); eq(A.limpiar(JSON.parse(JSON.stringify(v))).fichas, v.fichas); eq(A.limpiar({formato: 3, fichas: ['personajes.milo', 'personajes.milo', 'nada.x', 'mentores.remiendo.nombre', 'mentores.tic.7', 4]}).fichas, ['personajes.milo', 'mentores.remiendo.nombre']);
	for (const l of antes) for (const x of l) { cierto(x.nombre && (x.imagen ? fs.existsSync(path.join(raiz, x.imagen)) : !G.personajeArte(x.id, 'neutral') && /<svg/.test(F.foto(x))), x.id + ': ' + x.imagen); cierto(!x.mas || /^(corvin_dast|tesa)$/.test(x.id), x.id + ' guarda una página imposible'); cierto(!/undefined|null|\{guia/.test(JSON.stringify(x)), x.id); }
	const final = mano => { const p = partida(['ferrum/plaza', 'ferrum/torre']); p.mano = mano; p.npcs.tesa = {visto: 1}; return F.de('personajes', 'tesa', p).paginas.join(' '); };   // cada final de la torre cuenta solo lo suyo
	cierto(/desfasado/.test(final('abierta')) && !/devolverles la luz/.test(final('abierta')) && /devolverles la luz/.test(final('cerrada')) && !/desfasado/.test(final('cerrada')), 'el final de Tesa');
	cierto(!JSON.stringify(G.FICHAS).match(/silueta|ivo_sarn/), 'quien aún no sale en la historia no tiene ficha'); cierto(G.FICHAS.mentores.every(x => x.id === 'ulu' || G.NPCS[x.de]));
});

prueba('se compran, se abren desde la Mochila y se leen en el mapa; fuera de la Aventura no existen', () => {
	limpio(); const v = partida(['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce']); v.lugar = 'umbra/molen'; v.npcs.milo = {visto: 1}; v.nombres.push('milo'); Object.keys(G.ESCENAS).forEach(e => { v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; }); A.guardar(v); G.MapaUI.abrir('umbra/molen'); G.TiendaUI.abrir('nell'); G.TiendaUI.accion('estante', 'album'); cierto(/Álbum de personajes/.test(els.tienda.innerHTML) && /350\u00a0Cr/.test(els.tienda.innerHTML) && !/undefined/.test(els.tienda.innerHTML));
	G.TiendaUI.accion('bazar', 'funcion|personajes'); eq(A.leer().album.f, ['personajes']); cierto(!/data-objeto="funcion\|personajes"/.test(els.tienda.innerHTML)); G.TiendaUI.cerrar(); const u = G.MapaUI; u.v = A.leer(); u.accion('mochila'); cierto(/data-av="personajes">Abrir el libro/.test(els['av-diario'].innerHTML) && !/data-av="mentores"/.test(els['av-diario'].innerHTML));
	u.accion('personajes'); cierto(/Álbum de personajes/.test(els['av-diario'].innerHTML) && /data-npc="milo"/.test(els['av-diario'].innerHTML)); u.accion('ficha', 'milo'); cierto(/<h3>Mili<\/h3>/.test(els['av-diario'].innerHTML) && /Volver al libro/.test(els['av-diario'].innerHTML)); u.accion('ficha', ''); cierto(/Volver al mapa/.test(els['av-diario'].innerHTML)); G.MapaUI.cerrar(true);
	U.abrir(); cierto(!/Mili|personajes/.test(els.album.innerHTML.replace(/<b>Álbum de (personajes|Mentores)<\/b>/g, ''))); U.cerrar();
});

console.log('Ampliaciones: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
