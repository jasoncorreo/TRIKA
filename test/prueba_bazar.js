// Bazar de la Aventura: mapas del tesoro, llaves, billetes, adornos, vitrina, Mochila y guardado (js/juego/bazar.js, js/grafica/adornos.js, js/interfaz/mochila.js y tienda.js).
// Uso: node test/prueba_bazar.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), A = G.Aventura, B = G.Bazar, D = G.BAZAR, U = G.MapaUI, T = G.TiendaUI, NU = G.NovelaUI, W = G.Adornos, els = {}, almacen = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const limpio = () => { for (const k in almacen) delete almacen[k]; U.cerrar(true); A.salir(); W.cargar(); };
const TODO = A.todos().filter(id => !A.nodo(id).region && !A.nodo(id).abre);
const rico = (sup, cr) => { limpio(); const v = A.vacio(); v.superados = (sup || TODO).slice(); v.nudos = cr === undefined ? 1e5 : cr; v.contadores.jugadas = v.contadores.ganadas = 30; v.lugar = 'umbra/cruce'; G.Atlas.revisar(v); return v; };
const hay = (npc, v, k) => B.enVenta(npc, v).filter(x => x.k === k).map(x => x.id), nada = () => false;
const sigue = () => { for (let i = 0; i < 500 && NU.abierta(); i++) if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); };
const TIENDAS = Object.keys(G.NPCS).filter(q => G.NPCS[q].tienda);

prueba('datos: cada adorno tiene dibujo y dueño; los exclusivos no se venden; la vitrina es lo más caro; nada de premio al azar', () => {
	for (const a of D.adornos) { cierto(W.existe(a) && W.TIPOS.indexOf(a.tipo) >= 0, a.id + ' sin dibujo'); cierto(a.tiendas ? a.precio > 0 : D.moxy.adornos.indexOf(a.id) >= 0 || JSON.stringify(G.ESCENAS).indexOf('"' + a.id + '"') > 0, a.id + ' no se puede conseguir'); }
	for (const a of D.adornos) if (a.tipo === 'ulu') { const h = /href="([^"]+)"/.exec(W.ulu(a.id)); cierto(h && fs.existsSync(path.join(raiz, h[1])), a.id + ': falta su imagen'); }
	for (const k of W.TIPOS) cierto(D.adornos.some(a => a.tipo === k && a.tiendas) && W.NOMBRE[k], 'sin nada de ' + k);
	const v = rico(), precios = TIENDAS.reduce((l, q) => l.concat(B.enVenta(q, v).map(x => x.precio)), []); cierto(precios.every(p => p > 0 && p < D.vitrina.precio), 'algo cuesta más que la carta única'); cierto(D.mapa.precio >= 400, 'los mapas son caros');
	cierto(!/undefined|\{guia\}/.test(JSON.stringify(D)));
});

/** El buhonero de los mapas, de paso por el molino (js/juego/mercaderes.js). */
const conQuincy = v => { v.mercaderes.quincy_tack = {g: 0, s: v.contadores.ganadas, n: 1, nodo: 'umbra/molino_greta', hasta: v.contadores.ganadas + 4, v: 0, a: 'tab_mapa'}; return v; };

prueba('mapas del tesoro: no salen al principio; uno a la vez; cada uno abre su lugar para un duelo, y tras usarlo hay que esperar', () => {
	eq(TIENDAS.filter(q => hay(q, rico(['umbra/molen', 'umbra/faroles', 'umbra/molino_greta']), 'mapa').length), [], 'demasiado pronto');
	const v = rico(), vistos = [];
	for (let i = 0; i < D.mapas.length + 1; i++) {
		const q = TIENDAS.find(x => hay(x, v, 'mapa').length); cierto(q, 'nadie vende mapa: ' + i); const id = hay(q, v, 'mapa')[0]; if (i < D.mapas.length) { eq([A.estado(id, v), G.Atlas.conocimiento(id, v)], ['oculto', 'nada'], id); cierto(vistos.indexOf(id) < 0, 'repite antes de enseñarlos todos'); vistos.push(id); }
		const antes = v.nudos; cierto(B.comprar(q, 'mapa', id, v)); eq([v.nudos, v.mapa, A.estado(id, v), A.npcDe(id, v), A.seccionDe(id, v)], [antes - D.mapa.precio, id, 'abierto', 'doxy', 'antes'], id); G.Atlas.revisar(v); eq(G.Atlas.conocimiento(id, v), 'descubierto'); cierto(A.camino(v.lugar, id, v) || A.regionDe(id) !== 'umbra', 'sin camino: ' + id);
		eq(TIENDAS.filter(x => hay(x, v, 'mapa').length), [], 'solo uno a la vez');
		B.encuentro({npc: 'doxy', nodo: id, ganador: i % 2 ? -1 : 1}, v); eq([v.mapa, A.estado(id, v), A.npcDe(id, v), A.seccionDe(id, v)], ['', 'superado', '', 'repetir'], 'un duelo por mapa'); eq(TIENDAS.filter(x => hay(x, v, 'mapa').length), [], 'no hay otro enseguida'); v.contadores.ganadas += D.mapa.cada;
	}
	eq(A.limpiar(JSON.parse(JSON.stringify(v))).mapas.length, D.mapas.length);
});

prueba('un tesoro de principio a fin: se compra, aparece en el mapa, Moxy está en la puerta, y deja su premio o un trasto', () => {
	for (const gana of [1, -1]) {
		let v = rico(['bosque'].concat(A.ids('umbra').filter(id => !A.nodo(id).abre))); Object.keys(G.ESCENAS).forEach(e => { if (!/^tesoro|^visita/.test(e)) v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; }); A.guardar(v);
		A.guardar(conQuincy(v)); cierto(U.abrir('umbra/cruce')); T.abrir('nell'); T.accion('estante', 'viaje'); cierto(!/Mapa del templo dormido/.test(els.tienda.innerHTML), 'solo los vende Quincy'); T.cerrar(); T.abrir('quincy_tack'); cierto(/Mapa del templo dormido/.test(els.tienda.innerHTML) && /Un mapa sirve para un duelo/.test(els.tienda.innerHTML), 'en la tienda'); T.accion('bazar', 'mapa|umbra/templo'); eq(A.leer().mapa, 'umbra/templo'); T.cerrar();
		U.cerrar(true); cierto(U.abrir('umbra/templo')); cierto(/Templo dormido/.test(U.htmlMapa('umbra', U.v, 'umbra/templo'))); { const k = U.acciones('umbra/templo', U.v)[0]; U.accion(k.k, k.npc); } eq([NU.S.escena, NU.S.sec], ['tesoro_templo', 'antes']); sigue(); eq([A.actual, A.rival], ['umbra/templo', 'doxy']);
		const r = A.alTerminar({id: 'm' + gana, nodo: 'umbra/templo', npc: 'doxy', ganador: gana, motivo: 'vida', turnosPropios: 12, vidaFinal: 5, exhumaciones: 0}), h = G.FinPartida.htmlAventura(r); v = A.leer(); cierto(!/Revancha|undefined|NaN/.test(h), h);
		eq([v.superados.indexOf('umbra/templo') >= 0, v.mapa, Object.keys(v.chatarra).length, v.adornos.length], [true, '', gana > 0 ? 0 : 1, gana > 0 ? 1 : 0]); if (gana > 0) cierto(r.cartas.length === 1 && /Adorno nuevo/.test(h));
		U.abrir(''); eq([NU.S.escena, NU.S.sec], ['tesoro_templo', gana > 0 ? 'victoria' : 'derrota']); sigue(); U.cerrar(true);
	}
});

prueba('billetes: solo a lugares que ya se conocen y se pueden pisar; cada red tiene los suyos; incluyen el primer viaje de pago; se gastan', () => {
	const v = rico(); eq(B.destinos('nada', v), []); eq(B.viajar('tren', 'ferrum/plaza', v), false, 'sin billete');
	for (const q in G.NPCS) for (const x of hay(q, v, 'billete')) { eq(q, 'penny_fairweather', 'solo ella vende billetes'); cierto(B.comprar(q, 'billete', x, v)); } eq(Object.keys(v.billetes).sort(), ['barco', 'carruaje', 'tren', 'volador']);
	cierto(B.destinos('tren', v).every(id => D.billetes.tren.red.indexOf(id) >= 0) && B.destinos('tren', v).length === 3); cierto(B.destinos('barco', v).indexOf('agua') >= 0 && B.destinos('barco', v).indexOf('isla') < 0, 'la isla aún no se conoce'); cierto(B.destinos('volador', v).length > 15 && B.destinos('volador', v).every(id => !A.nodo(id).region && id !== v.lugar));
	const n = v.billetes.tren; cierto(B.viajar('tren', 'ferrum/plaza', v)); eq([v.lugar, v.billetes.tren || 0], ['ferrum/plaza', n - 1]); eq(B.viajar('volador', 'isla', v), false);
	const w = rico(['bosque', 'umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'agua']), de = A.todos().filter(id => G.Economia.viaje(id, w) && A.estado(id, w) === 'abierto' && G.Atlas.conocimiento(id, w) === 'descubierto'); cierto(de.length, 'ningún viaje de pago que probar'); w.billetes = {volador: 1}; const cr = w.nudos; cierto(B.viajar('volador', de[0], w)); eq([w.nudos, G.Economia.viaje(de[0], w), w.billetes], [cr, 0, {}], 'pagado con el billete');
	const m = rico(); m.billetes = {tren: B.MAX_BILLETES}; cierto(!B.comprar('penny_fairweather', 'billete', 'tren', m), 'tope');
});

prueba('la historia solo pide un pasaje, nunca un objeto: ningún lugar de la historia principal depende de un mapa ni de una llave', () => {
	const abre = JSON.stringify(A.todos().filter(id => A.nodo(id).capitulo).map(id => [A.nodo(id).abre, A.nodo(id).requiere])) + JSON.stringify([G.AVENTURA].concat(Object.values(G.AVENTURA_REGIONES)).map(g => g.RUTAS.map(r => [r.abre, r.corte])));
	cierto(!/mapa:|compra:/.test(abre));
});

prueba('la llave abre la relojería: Otto regala unas fundas que no se venden', () => {
	let v = rico(); v.compras = []; eq(A.estado('ferrum/relojeria', v), 'oculto'); cierto(B.comprar('edda_krell', 'llave', 'relojeria', v) && !B.comprar('edda_krell', 'llave', 'relojeria', v), 'una sola vez'); eq(A.estado('ferrum/relojeria', v), 'abierto');
	Object.keys(G.ESCENAS).forEach(e => { if (e !== 't1_relojeria') v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; }); v.lugar = 'ferrum/plaza'; A.guardar(v); U.abrir('ferrum/relojeria'); const k = U.acciones('ferrum/relojeria', U.v)[0]; U.accion(k.k, k.npc); eq(NU.S && NU.S.escena, 't1_relojeria'); sigue(); v = A.leer(); eq([v.adornos, A.superado('ferrum/relojeria', v)], [['fun_engranajes'], true]); U.cerrar(true);
});

prueba('vitrina: una sola carta Muy rara, la misma en las tres tiendas; se compra una vez y tarda en haber otra; nunca una de un jefe, una hazaña o la historia', () => {
	const v = rico(), x = B.vitrina('edda_krell', v, nada), R = G.REPARTO, dadas = Object.values(R.rivales).reduce((l, q) => l.concat(q.map(y => y[1])), []).concat(Object.values(R.hazanas));
	cierto(x && x.precio === D.vitrina.precio); eq([B.vitrina('nell', v, nada), B.vitrina('lorne_vey', v, nada)], [null, x]); const libres = B.libres(D.vitrina.rareza); cierto(libres.length > 3 && libres.every(id => G.CARTAS.find(c => c.id === id).rarity === 5 && dadas.indexOf(id) < 0 && !G.Economia.soloSeGana(id) && G.cartaDisponible(id)));
	v.nudos = D.vitrina.precio - 1; eq(B.comprarVitrina('edda_krell', v, nada), 0, 'no alcanza'); v.nudos = D.vitrina.precio; eq([B.comprarVitrina('edda_krell', v, nada), v.nudos, B.vitrina('edda_krell', v, id => id === x.id)], [x.id, 0, null]); v.contadores.ganadas += D.vitrina.cada; const y = B.vitrina('edda_krell', v, id => id === x.id); cierto(y && y.id !== x.id, 'otra distinta');
	A.guardar(rico()); U.abrir('ferrum/plaza'); T.abrir('edda_krell'); cierto(/En la vitrina/.test(els.tienda.innerHTML) && /· Muy rara</.test(els.tienda.innerHTML) && els.tienda.innerHTML.indexOf('Comprar por ' + G.Economia.cr(D.vitrina.precio)) > 0); T.elegida = T.surtido()[0].id; cierto(/· (Común|Poco común|Rara|[A-Z][a-zé ]+)<\/p>/.test(T.html(T.surtido())), 'la rareza de la elegida'); T.accion('vitrina'); cierto(G.Album.estado(x.id) === 'obtenida', 'pasa al Álbum'); cierto(!/En la vitrina/.test(els.tienda.innerHTML)); T.cerrar(); U.cerrar(true);
});

prueba('adornos: se compran, se ponen, se quitan y se apagan; valen fuera de la Aventura; no tocan reglas ni en Aprende', () => {
	limpio(); eq([W.hay(), W.puesto('tablero'), W.dorso(80)], [false, '', null], 'sin comprar nada, todo como siempre'); cierto(!G.filasAyudas().some(f => /Adornos/.test(f.texto)), 'la opción no sale sin adornos');
	A.guardar(rico()); const reglas = JSON.stringify(t.global('Engine').DEFAULT_RULES); U.abrir('umbra/cruce'); T.abrir('nell'); T.accion('estante', 'adornos'); cierto(/Borde de hiedra/.test(els.tienda.innerHTML)); T.accion('poner', 'adorno|bor_hiedra'); eq(W.elegido('borde'), '', 'no se pone lo que no se tiene'); T.accion('bazar', 'adorno|bor_hiedra'); T.accion('bazar', 'adorno|fun_trigo'); T.accion('bazar', 'adorno|ulu_bufanda'); T.accion('bazar', 'adorno|tab_musgo'); eq(A.leer().adornos, ['bor_hiedra', 'fun_trigo', 'ulu_bufanda', 'tab_musgo']); const cr = A.leer().nudos; T.accion('bazar', 'adorno|bor_hiedra'); eq(A.leer().nudos, cr, 'no se cobra dos veces');
	T.accion('poner', 'adorno|bor_hiedra'); T.accion('poner', 'adorno|fun_trigo'); T.accion('poner', 'adorno|ulu_bufanda'); T.accion('poner', 'adorno|tab_musgo'); cierto(/>Puesto</.test(els.tienda.innerHTML)); T.cerrar(); cierto(/trika-adorno/.test(U.htmlMapa('umbra', U.v, 'umbra/cruce')), 'Ulu la lleva en el mapa'); U.cerrar(true); A.salir();
	W.cargar(); eq(W.TIPOS.map(k => W.puesto(k)), ['tab_musgo', 'fun_trigo', 'bor_hiedra', '', '', '', '', '', 'ulu_bufanda'], 'al volver a abrir el juego'); const f = G.filasAyudas().find(x => /Adornos/.test(x.texto)); cierto(f && f.on); f.hacer(); eq(W.TIPOS.map(k => W.puesto(k)), W.TIPOS.map(() => ''), 'apagados'); eq(W.elegido('borde'), 'bor_hiedra', 'pero no se olvidan'); W.alternar();
	{ let pintado = 0; const modo = G.modo, ctx = {drawImage() { pintado++; }}; try { G.modo = 'tutorial'; W.tablero(ctx); eq(pintado, 0, 'Aprende, con su mesa'); } finally { G.modo = modo; } }
	cierto(W.poner('fun_trigo', A.leer().adornos)); eq(W.elegido('funda'), '', 'pulsar otra vez lo quita'); eq(JSON.stringify(t.global('Engine').DEFAULT_RULES), reglas); A.borrar(); eq([W.hay(), W.puesto('borde')], [false, ''], 'al borrar la Aventura se van');
});

prueba('objetos pintados: cada cosa que se vende o se guarda tiene su dibujo, y ninguno sobra', () => {
	const P = G.MochilaUI, B = G.BAZAR, quiero = [].concat(Object.keys(B.billetes), B.album.funciones.map(x => x.id), B.chatarra.map(x => x.id), ...G.ENCARGOS.map(e => e.objetos.map(o => o.id)), Object.keys(G.CHISMES.clases), ['mapa', 'llave', 'bolsa', 'paginas', 'huecos', 'revision', 'lectura', 'hebra']);
	quiero.forEach(k => cierto(/^<img class="objeto" src="img\/aventura\//.test(P.icono(k)), k)); eq(P.icono('nada'), '');
	P.OBJETOS.forEach(k => cierto(fs.existsSync(path.join(raiz, P.rutaObjeto(k))) && quiero.indexOf(k) >= 0, k)); eq(fs.readdirSync(path.join(raiz, 'img/aventura/objetos')).filter(f => P.OBJETOS.indexOf(f.replace('.webp', '')) < 0), []);
});

prueba('la guía conserva su accesorio al hablar, celebrar y dudar, clara y violeta', () => {
	for (const a of G.BAZAR.adornos.filter(x => x.tipo === 'ulu')) for (const m of ['abierta', 'cerrada']) for (const g of ['habla', 'celebra', 'duda']) { const h = G.Trika.svg(g, m, a.id); cierto(h.indexOf('adornos/' + a.id) > 0 && !/undefined|NaN/.test(h), [a.id, m, g].join()); eq(/clip-path/.test(h), g === 'duda' && a.id === 'ulu_bufanda'); }
	cierto(!/trika-adorno/.test(G.Trika.svg('celebra', '', '')), 'sin accesorio, nada');
});

prueba('Mochila: enseña lo que hay, viaja con un billete y pone adornos; nunca dice totales', () => {
	const v = rico(); v.billetes = {tren: 2}; v.adornos = ['fun_trigo', 'alb_bosque']; v.chatarra = {banana: 2}; v.compras = ['relojeria']; v.mapas = ['umbra/templo']; A.guardar(v); U.abrir('umbra/cruce'); cierto(/data-av="mochila"/.test(els.aventura.innerHTML), 'botón'); U.cerrarDiario && U.tecla(66); let h = G.MochilaUI.html(U.v);
	cierto(/Billete de tren<\/b> × 2/.test(h) && /Cáscara de banana<\/b> × 2/.test(h) && /Llave de la relojería/.test(h) && /Mapa del templo dormido/.test(h) && /Fundas de trigo/.test(h)); cierto(!/undefined|NaN|\d+ ?(de|\/) ?\d+|faltan? \d/.test(h.replace(/<svg.*?<\/svg>/g, '').replace(/style="[^"]*"/g, '')), 'totales');
	U.accion('adorno', 'alb_bosque'); eq(W.elegido('album'), 'alb_bosque'); const q = G.settings.REDUCED_FX; G.settings.REDUCED_FX = true; try { U.accion('billete', 'tren|ferrum/plaza'); } finally { G.settings.REDUCED_FX = q; } eq([A.leer().lugar, A.leer().billetes.tren, U.region], ['ferrum/plaza', 1, 'ferrum']); U.cerrar(true);
	h = G.MochilaUI.html(A.vacio()); cierto(!/Billetes|Adornos|Mapas|Recuerdos|undefined/.test(h) && /Tu Álbum/.test(h), 'vacía: lo que no se tiene no sale');
});

prueba('guardado: lo dañado se descarta, lo antiguo se convierte (Moxy ya no va en el equipo) y otra travesía conserva lo comprado', () => {
	limpio(); const l = o => A.limpiar(Object.assign({formato: 3}, o)), v = l({adornos: ['fun_trigo', 'fun_trigo', 'nada', 4], compras: ['relojeria', 'toString'], mapas: ['cala', 'agua'], mapa: 'agua', billetes: {tren: 3, barco: 99, constructor: 1}, chatarra: {lana: 2, x: 1}, vitrina: -4, mapasN: 1.5, visita: {id: 'doxy', nodo: 'agua', n: 0}, visitas: {doxy: {g: 5, s: 'x', n: 2}, zz: {}}, banderas: {doxy: 'equipo', candado_lira: 'roto'}});
	eq([v.adornos, v.compras, v.mapas, v.mapa, v.billetes, v.chatarra, v.vitrina, v.mapasN, v.visita, v.visitas, v.banderas], [['fun_trigo'], ['relojeria'], ['cala'], '', {tren: 3}, {lana: 2}, 0, 0, null, {doxy: {g: 5, s: 0, n: 2}}, {candado_lira: 'roto'}]);
	const w = rico(); w.adornos = ['fun_trigo']; w.billetes = {tren: 1}; w.mapas = ['umbra/templo']; w.superados.push('umbra/templo'); w.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(w)); eq([w.adornos, w.billetes, w.superados], [['fun_trigo'], {tren: 1}, ['umbra/templo']]); eq(A.limpiar(JSON.parse(JSON.stringify(w))), w, 'segunda lectura');
	for (const f of ['aventura/bazar.json', 'js/juego/bazar.js', 'js/grafica/adornos.js', 'js/interfaz/mochila.js']) cierto(fs.existsSync(path.join(raiz, f)), f);
});

console.log('Bazar: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
