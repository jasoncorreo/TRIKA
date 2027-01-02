// AVENTURA: lugares, guardado y combates (js/juego/aventura.js), escenas (js/juego/novela.js), posturas, hazañas y economía, y sus pantallas (mapa, novela,
// tienda, frases del rival). Recorre la historia entera varias veces, con respuestas distintas. Uso: node test/prueba_aventura.js   (solo resumen y fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }

const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), E = t.global('Engine'), game = t.game;
const A = G.Aventura, N = G.Novela, P = G.Postura, H = G.Hitos, U = G.MapaUI, NU = G.NovelaUI, T = G.TiendaUI, els = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], classList: {add() {}, remove() {}, toggle() {}, contains: () => false}, focus() {}});
t.sb.document.getElementById = el;
const almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const alas = (h, d) => { A.ahora = () => new Date(2026, 11, d || 29, h, 30); }; alas(12);   // de día: ninguna visita rara se cuela en las demás pruebas
const limpio = () => { for (const k in almacen) delete almacen[k]; A.salir(); G.Progreso.partida = null; };
const recorre = (l, f) => l.forEach(o => { f(o); if (o.o === 'si') { recorre(o.a, f); recorre(o.b, f); } if (o.o === 'varia') o.l.forEach(x => recorre(x, f)); });
const resumen = (nodo, npc, ganador, mas) => Object.assign({nodo, npc, ganador, motivo: 'vida', turnosPropios: 14, segundosActivos: 900, vidaFinal: 6, exhumaciones: 1}, mas);

/** Cuenta una escena hasta el final. elige(paso) → opción. Devuelve {fin, dicho, dado, S}. */
function contar(escena, sec, o, elige) {
	const S = N.crear(escena, sec, A.leer(), o), dicho = [];
	cierto(S, 'no existe ' + escena + ':' + sec);
	for (let i = 0; i < 2000; i++) {
		const p = N.avanzar(S);
		if (p.tipo === 'di') { cierto(p.t && !/undefined|\{|\}/.test(p.t), 'texto en ' + escena + ': ' + p.t); dicho.push(p.q + ': ' + p.t); }
		else if (p.tipo === 'elige') { cierto(p.l.length >= 2 && p.l.length <= 3, 'opciones'); cierto(N.elegir(S, elige ? elige(p, S) : 0), 'elegir'); }
		else if (p.tipo === 'fin') return {fin: p, dicho, S, dado: N.confirmar(S)};
	}
	throw new Error('escena sin fin: ' + escena + ':' + sec);
}
/** Un duelo que la trama pide perder no avanza si se gana: ahí se pierde siempre (test/prueba_trama.js). */
const sale = g => G.Trama.modo === 'imposible' ? -1 : g;
/** Recorre toda la temporada como lo haría una persona. */
function temporada(elige, gana, orden) {
	const dicho = [], visto = [];
	const cuenta = o => { const r = contar(o.escena, o.sec, o, elige); dicho.push(...r.dicho); visto.push(o.escena + ':' + o.sec); return r.fin; };
	const lucha = (id, npc) => {
		cierto(A.jugar(id, npc), 'no se puede jugar ' + id + ' contra ' + npc);
		const r = A.alTerminar(resumen(id, A.rival, sale(gana(id, A.rival)), {vidaFinal: 12}));
		let p, fin = null;
		while ((p = A.escenaPendiente(A.leer()))) { fin = cuenta(p); if (fin.duelo) return lucha(p.nodo, fin.duelo); }
		return r;
	};
	let p;
	while ((p = A.escenaPendiente(A.leer()))) cuenta(p);
	for (let paso = 0; paso < 400; paso++) {
		const v = A.leer(), l = A.todos().filter(id => A.estado(id, v) === 'abierto' && !A.nodo(id).region && !G.Actividades.de(id));
		if (!l.length) return {v, dicho, visto, pasos: paso};
		const id = orden(l, paso), sec = A.seccionDe(id, v);
		if (sec) { const fin = cuenta({escena: A.nodo(id).escena, sec, nodo: id, npc: A.npcDe(id, v)}); if (fin.duelo) lucha(id, fin.duelo); }
		else { cierto(A.npcDe(id, v), 'lugar abierto sin nada que hacer: ' + id); lucha(id); }
	}
	throw new Error('la historia no avanza: ' + JSON.stringify(A.todos().filter(id => A.estado(id, A.leer()) === 'abierto')));
}

/** Termina la temporada sin entrar en los destinos de pago. */
function temporadaGratis(pago) {
	const cuenta = o => contar(o.escena, o.sec, o).fin; let p;
	const lucha = (id, npc) => { cierto(A.jugar(id, npc), id); A.alTerminar(resumen(id, A.rival, sale(1))); while ((p = A.escenaPendiente(A.leer()))) { const f = cuenta(p); if (f.duelo) return lucha(p.nodo, f.duelo); } };
	while ((p = A.escenaPendiente(A.leer()))) cuenta(p);
	for (let i = 0; i < 200; i++) {
		const v = A.leer(), id = A.todos().filter(x => A.estado(x, v) === 'abierto' && !A.nodo(x).region && !G.Actividades.de(x) && pago.indexOf(x) < 0)[0]; if (!id) return v;
		if (G.Economia.viaje(id, v)) { cierto(G.Economia.viajar(id, v), 'el pasaje de la historia no alcanza con lo ganado hasta aquí: ' + v.nudos); A.guardar(v); continue; }
		const sec = A.seccionDe(id, v); if (sec) { const f = cuenta({escena: A.nodo(id).escena, sec, nodo: id, npc: A.npcDe(id, v)}); if (f.duelo) lucha(id, f.duelo); } else lucha(id);
	}
	throw new Error('no avanza');
}

prueba('datos: rutas entre lugares que existen, rivales con nivel, escenas, música, cartas y mapas que existen', () => {
	for (const g of [G.AVENTURA].concat(Object.values(G.AVENTURA_REGIONES))) {
		cierto(fs.existsSync(path.join(raiz, g.IMAGEN)), 'mapa ' + g.nombre + ': ' + g.IMAGEN);
		cierto(g.NODOS[g.INICIO] && G.MUSICA_LUGARES[g.musica], g.nombre);
		for (const r of g.RUTAS) { cierto(g.NODOS[r.de] && g.NODOS[r.a], 'ruta ' + r.de + '-' + r.a); if (r.abre && r.abre !== 'decision:mano') cierto(H.buscar(r.abre), 'ruta con hazaña ' + r.abre); }
		for (const [id, n] of Object.entries(g.NODOS)) {
			cierto(n.nombre && n.texto && n.x > 0 && n.x < g.ANCHO && n.y > 0 && n.y < g.ALTO, id);
			(n.requiere || []).forEach(x => cierto(A.nodo(x), id + ' requiere ' + x));
			if (n.region) { cierto(G.AVENTURA_REGIONES[n.region] && A.nodo(G.AVENTURA_REGIONES[n.region].fin), id); continue; }
			cierto(G.ESCENAS[n.escena], id + ' sin escena');
			[].concat(n.npc && n.npc !== 'paso_*' ? n.npc : [], n.duelos || [], n.practica || [], n.retador ? n.retador.npc : [], Object.values(n.npcSegunMano || {})).forEach(q => cierto(G.NPCS[q] && G.NIVELES_IA[G.NPCS[q].rango], id + ': rival ' + q));
			[].concat(typeof n.tienda === 'object' ? Object.values(n.tienda) : n.tienda || []).forEach(q => cierto(G.NPCS[q].tienda && G.Economia.SETS[q], id + ': tienda ' + q));
			[].concat(typeof n.musica === 'object' ? Object.values(n.musica) : n.musica || []).forEach(m => cierto(G.MUSICA_LUGARES[m], id + ': música ' + m));
			if (n.carta) cierto(G.CARTAS_HISTORIA[n.carta], id + ': carta ' + n.carta);
			if (n.abre) cierto(typeof n.abre === 'object' ? n.capitulo && n.abre.y.every(c => A.nodo(c.replace('lugar:', ''))) : /^(mapa|compra):/.test(n.abre) || H.buscar(n.abre), id + ': hazaña ' + n.abre);   // lo que abre una compra lo comprueba tools/escenas.js
		}
	}
	for (const k in G.CARTAS_HISTORIA) cierto(A.cartaHistoria(k) && G.cartaDisponible(A.cartaHistoria(k)), 'carta sin asignar o sin imagen: ' + k);
	for (const k in H.CARTAS) cierto(H.buscar(k) && G.CARTAS_HISTORIA[H.CARTAS[k]], 'carta de hazaña ' + k);
	for (const id in G.NPCS) { const m = (G.NPCS[id].tienda || {}).musica; if (m) cierto(G.MUSICA_LUGARES[m], id + ': música de la tienda ' + m); }
	eq(G.Sound.archivosMusica('partida').concat(G.Sound.archivosMusica('media'), G.Sound.archivosMusica('intensa')).filter(u => /escena/.test(u)), [], 'las pistas de escena nunca suenan en una partida');
	for (const m in G.MUSICA_LUGARES) cierto(G.Sound.archivosMusica('lugar:' + m).length === G.MUSICA_LUGARES[m].length, 'pistas de ' + m);
	eq(G.Sound.archivosMusica('lugar:nada'), G.MUSICA_ARCHIVOS.menu, 'sin pistas: la de menú');
	for (const f in G.FONDOS) cierto(!G.FONDOS[f][4] || fs.existsSync(path.join(raiz, G.FONDOS[f][4])), 'fondo ' + f);
	cierto(/height:40%;margin-bottom:var\(--sobre\)/.test(G.NovelaUI.htmlFigura('pyra', 'neutral')) && !/--sobre/.test(G.NovelaUI.htmlFigura('tesa', 'neutral')), 'los personajes bajos se posan sobre el cuadro de texto');
	for (const q in G.PERSONAJES_ARTE) for (const c of G.PERSONAJES_ARTE[q].e) cierto((G.NPCS[q] || G.VOCES[q] && !G.CARTAS_HISTORIA[q]) && fs.existsSync(path.join(raiz, G.personajeArte(q, c))), 'retrato de ' + q);   // un espíritu de carta no lleva retrato de personaje
});

prueba('escenas: todos los sonidos existen y el secreto de la saga no aparece en ningún texto', () => {
	for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => {
		if (o.o === 'sonido') cierto(G.Sound[o.v] || G.Sound[o.v + '_1'], e + ': sonido ' + o.v);
		if (o.o === 'fondo') cierto(o.v === 'lugar' || G.FONDOS[o.v], e + ': fondo ' + o.v);
		if (o.o === 'musica') cierto(G.MUSICA_LUGARES[o.v], e + ': música ' + o.v);
	});
	{ const fs = require('fs'), l = require('path').join(__dirname, '../aventura/lore/prohibidos.txt'), todo = JSON.stringify([G.ESCENAS, G.NPCS, G.HITOS]).toLowerCase(); if (fs.existsSync(l)) for (const p of fs.readFileSync(l, 'utf8').split(/\r?\n/).filter(Boolean)) cierto(todo.indexOf(p.toLowerCase()) < 0, 'palabra reservada del lore'); }
	eq(JSON.stringify([G.ESCENAS, G.NPCS]).indexOf('{guia}'), -1, 'nombre de la guía puesto');
});

prueba('inicio: solo se puede entrar en Umbra; lo secreto no se ve; un lugar cerrado dice qué falta', () => {
	limpio(); const v = A.leer();
	eq(A.todos().filter(id => A.estado(id, v) === 'abierto'), ['bosque', 'umbra/molen']);
	eq(A.todos().filter(id => A.estado(id, v) === 'oculto').sort(), A.todos().filter(id => A.nodo(id).abre).sort(), 'ocultos');
	eq(A.requisito('arena', v), 'Una barrera la cierra. Cada Nexo guarda uno de sus tres sellos.');
	eq([A.nodo('toString'), A.nodo('xyz'), A.nodo('umbra/xyz'), A.nodo('constructor/a')], [null, null, null, null]);
	cierto(!A.jugar('arena') && A.actual === null, 'cerrado: no se juega');
	eq(A.escenaPendiente(v).escena, 'prologo');
});

prueba('la temporada se puede terminar siempre, con cualquier mano y orden; las dos torres; todas las cartas de la historia llegan', () => {
	const manos = {}, textos = [], cartas = new Set();
	const pierde = n => { const x = Math.sin((n + 1) * 12.9898) * 43758.5453; return x - Math.floor(x) < 1 / 3; };   // un tercio de derrotas, sin periodo: con uno de 3 se perdía siempre en los mismos lugares
	for (const [i, orden] of [l => l[0], l => l[l.length - 1], (l, n) => l[(n * 7) % l.length]].entries()) for (const op of [0, 1, 2]) {
		limpio();
		const r = temporada((p, S) => (op === 2 ? S.historial.length : op) % p.l.length, (id, q) => (op === 2 && pierde(A.jugadas)) ? -1 : 1, orden);
		cierto(A.temporada(r.v) && A.vista('cierre_t1', 'antes', r.v), 'sin cierre: ' + i + op);
		cierto(/abierta|cerrada/.test(r.v.mano), 'mano sin decidir');
		(manos[r.v.mano] = manos[r.v.mano] || []).push(Object.keys(r.v.npcs).filter(q => /corvin_dast/.test(q) && r.v.npcs[q].v).join());
		textos.push(r.dicho.join('\n'));
		cierto(r.v.lugar && r.v.nudos > 0 && !r.v.pendiente, 'guardado');
		const a = G.Album.leer(); for (const k in G.CARTAS_HISTORIA) if (a.cartas[A.cartaHistoria(k)] && a.cartas[A.cartaHistoria(k)].e === 'o') cartas.add(k);
		for (const x of A.todos().filter(id => A.estado(id, r.v) === 'cerrado')) throw new Error('se queda cerrado: ' + x);
	}
	eq(Object.keys(manos).sort(), ['abierta', 'cerrada']);
	eq(new Set(textos).size, textos.length, 'historias distintas');
	const faltan = Object.keys(G.CARTAS_HISTORIA).filter(k => !cartas.has(k) && k !== 'chispa' && !/novato|coleccion|tejados|quemado|claro|galeria|isla/.test(k)); eq(faltan, [], 'cartas que no llegan');   // las exceptuadas piden una hazaña o una colección; la chispa sirve a Tesa
});

prueba('guardado: del formato antiguo se conserva lo ganado; lo dañado se ignora; borrar progreso lo borra', () => {
	limpio(); almacen['trika.aventura'] = JSON.stringify({vencidos: ['bosque', 'nexoO', 'agua', 'rayo'], lugar: 'agua', respuestas: {brann: [0, 1]}, cierre: true});
	let v = A.leer(); eq([v.formato, v.superados, v.previos, v.lugar, v.travesia], [3, ['nexoO', 'agua'], ['bosque', 'rayo'], 'agua', 1]);
	eq([A.estado('umbra/molen', v), A.estado('ferrum/plaza', v), v.npcs.brann.c, v.npcs.maren.v], ['abierto', 'abierto', 2, 1]);
	cierto(!A.temporada(v) && A.camino('bosque', 'agua', v), 'puede volver a Umbra y moverse');
	almacen['trika.aventura'] = '{mal'; eq(A.leer(), A.vacio());
	almacen['trika.aventura'] = JSON.stringify({formato: 2, superados: ['umbra/molen', 'zz', 4, 'umbra/molen'], nudos: -4, lugar: 'arena', npcs: {tam: {c: 1e9, v: 2, x: 3}, zz: {v: 1}}, hitos: ['nada', 'isla_revelada'], contadores: {ganadas: 'x', porNodo: {zz: 1}}, vistas: {a: 1.5}, travesia: 0, mano: 'rota', tiendas: {nell: {s: 1, ids: [1, 'a']}}, pendiente: {nodo: 'zz', sec: 'x'}});
	v = A.leer(); eq([v.superados, v.nudos, v.lugar, v.npcs, v.hitos, v.contadores.ganadas, v.contadores.porNodo, v.vistas, v.travesia, v.mano, v.tiendas.nell.ids, v.pendiente],
		[['umbra/molen'], 0, 'bosque', {tam: {v: 2}}, ['isla_revelada'], 0, {}, {}, 1, '', [1], null]);
	eq(A.limpiar(JSON.parse(JSON.stringify(v))), v, 'limpiar no cambia lo que ya es válido');
	G.Progreso.borrar(); cierto(!('trika.aventura' in almacen));
});

prueba('los espíritus de las cartas no juegan: ninguno es rival, tendero ni práctica, y todo rival es un invocador', () => {
	const esp = Object.keys(G.CARTAS_HISTORIA).filter(k => G.CARTAS_HISTORIA[k][1]), mapas = [G.AVENTURA].concat(Object.values(G.AVENTURA_REGIONES)); let n = 0;
	eq(esp.filter(k => G.NPCS[k]), [], 'un espíritu en la lista de invocadores');
	mapas.forEach(g => Object.values(g.NODOS).forEach(o => [o.npc, o.practica, o.retador && o.retador.npc].concat(o.duelos || [], Object.values(o.npcSegunMano || {}), typeof o.tienda === 'object' ? Object.values(o.tienda || {}) : o.tienda).filter(Boolean).forEach(q => { n++; cierto(q === 'paso_*' || G.NPCS[q], q + ' no es un invocador'); })));
	cierto(n > 20, 'lugares revisados'); cierto(/nv-espiritu/.test(G.NovelaUI.htmlFigura('molen', 'neutral')) && !/nv-candado/.test(G.NovelaUI.htmlFigura('molen', 'neutral')) && /nv-candado/.test(G.NovelaUI.htmlFigura('candado', 'candado')), 'una carta se ve como carta, y con candado se nota');
});

prueba('las cartas no tienen nombre propio: en la historia, el Álbum y la mano se llaman como su criatura en la base', () => {
	const gen = require('../tools/escenas.js'), C = gen.contexto(), d = JSON.parse(JSON.stringify(G.Album.leer())), todo = JSON.stringify([G.ESCENAS, G.NPCS, G.HITOS]);
	Object.keys(G.CARTAS_HISTORIA).forEach(k => {
		const x = G.CARTAS_HISTORIA[k], cr = G.CRIATURAS.find(c => c.id === x[0]); eq(x.length, 1, k + ': solo el número de su criatura');
		cierto(cr && cr.nombre && A.nombreCarta(k) === cr.nombre && (d.cartas[A.cartaHistoria(k)] = {e: 'o', c: 0, u: 0, o: ''}) && G.Album.ficha(A.cartaHistoria(k), d).nombre === cr.nombre, k + ' se llama ' + A.nombreCarta(k));
		cierto(new RegExp('<h2>' + cr.nombre + '</h2>').test(G.NovelaUI.htmlCarta({id: A.cartaHistoria(k)}, false)), k + ': su nombre al ganarla');
	});
	const sello = NU.htmlSellado({id: A.cartaHistoria('hielo'), nombre: 'x'}); cierto(sello.indexOf('src="' + NU.DORSO + '"') > 0 && fs.existsSync(path.join(raiz, NU.DORSO)) && /<canvas/.test(sello), 'la carta vacía es el dorso de la Aventura y la que se gana sigue cuadrada');
	{ const c1 = JSON.stringify(G.ESCENAS.t1_c1_convocatoria); eq(G.NPCS.milo.nombre, 'Mili'); cierto(!/\bMilo\b/i.test(JSON.stringify(G.ESCENAS).replace(/"milo"/g, '')) && /ojo de botón/.test(c1) && /oso/.test(c1), 'Mili y su oso'); }
	eq(A.nombreCarta('caldera'), 'Water Elemental'); cierto(!/\{(?!guia|GUIA)[a-z_]+\}/.test(todo), 'ninguna marca sin cambiar'); cierto(/Water Elemental|Spark/.test(todo), 'las escenas dicen el nombre real');
	const e = t => { const err = []; gen.compilar('[título: x]\n=== antes\n' + t + '\n', 'x', C, err, {}); return err.join(' '); };
	cierto(/no puede salir/.test(e('Ebul despierta.')) && /no existe la carta/.test(e('Una luz: {inventada}.')) && !e('Una luz: {caldera}.'), 'el generador rechaza un nombre inventado');
});
prueba('antes del duelo, la guía dice cómo juega el rival; no lo repite cuando ya le ganaste ni en un repaso', () => {
	const rivales = Object.keys(G.NPCS).filter(k => G.NPCS[k].rango); rivales.forEach(k => cierto(G.NPCS[k].aviso && G.NPCS[k].aviso.length <= 90, k)); rivales.forEach(k => cierto(G.NPCS[k].corto && G.NPCS[k].corto.length <= 12, 'nombre corto del marcador: ' + k)); eq(new Set(rivales.map(k => G.NPCS[k].aviso)).size, rivales.length, 'uno distinto para cada rival');
	const previo = (npcs, mas) => { const v = A.limpiar({}); v.npcs = npcs; const S = G.Novela.crear('t1_c1_convocatoria', 'antes', v, Object.assign({nodo: 'umbra/molen', npc: 'milo'}, mas)); let p, u = null, n = 0; while ((p = G.Novela.avanzar(S)).tipo !== 'fin' && n++ < 200) { u = p; if (p.tipo === 'elige') G.Novela.elegir(S, 0); } return [u.q, u.t, p.duelo]; };
	eq(previo({}), ['ulu', G.NPCS.milo.aviso, 'milo']); eq(previo({milo: {v: 0, d: 2, u: -1}})[1], G.NPCS.milo.aviso, 'tras una derrota lo recuerda');
	cierto(previo({milo: {v: 1}})[1] !== G.NPCS.milo.aviso, 'ya le ganaste'); cierto(previo({}, {repaso: true})[1] !== G.NPCS.milo.aviso, 'en un repaso no hay duelo');
	const S = {npc: '', nodo: 'umbra/pozas', v: A.limpiar({})}; cierto(/^(No tiene|Calcula|Se cubre)/.test(G.Novela.aviso(S, 'paso_*')), 'invocador de paso');
});
prueba('las cartas no hablan: ninguna línea de diálogo es de un espíritu, no tienen voz ni retrato, y el generador rechaza la que se escriba', () => {
	const gen = require('../tools/escenas.js'), esp = Object.keys(G.CARTAS_HISTORIA); let visto = 0;
	eq(esp.filter(k => G.VOCES[k] || G.PERSONAJES_ARTE[k]), []); eq(esp.filter(k => !G.CARTAS_HISTORIA[k]), []);
	for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => {
		if (o.t && o.q) cierto(!G.CARTAS_HISTORIA[o.q], e + ': habla la carta ' + o.q); else if (G.CARTAS_HISTORIA[o.q]) visto++;
		if (o.t) cierto(!/\b(oyes?|oír|escuchas?) a (los|las) (espíritus|cartas)\b/i.test(o.t), e + ': ' + o.t);
	});
	cierto(visto > 8, 'cartas en escena: ' + visto);
	const err = []; gen.compilar('# t1_c1_convocatoria\n=== antes\n{molen}: Hola.\n', 't1_c1_convocatoria', gen.contexto(), err, {}); cierto(err.some(x => /las cartas no hablan/.test(x)), JSON.stringify(err));
});

prueba('rivales: cada uno lleva su propio mazo, legal y con su elemento, con las cartas que guarda, y su manera de jugar no cambia el nivel de los demás', () => {
	const antes = JSON.stringify(G.NIVELES_IA); let con = 0;
	for (const q in G.NPCS) {
		const n = G.NPCS[q]; if (!n.mazo || !n.rango) continue;
		const l = A.mazoDe(n), base = A.mazoDe(Object.assign({}, n, {cartas: null})); cierto(n.cartas && E.mazoDeIds(l, G.CARTAS, G).valid, q + ': mazo ilegal'); cierto(l.every(id => G.CRIATURA_DE[id]) && new Set(l).size === l.length, q + ': carta sin criatura o repetida'); eq(l.length, base.length, q);
		(G.REPARTO.rivales[q] || []).filter(x => !G.Economia.soloSeGana(x[1])).forEach(x => cierto(l.indexOf(x[1]) >= 0, q + ' no lleva una carta que guarda: ' + x[1])); eq(A.mazoDe(n), l, q + ': siempre el mismo');
		if (n.elemento) { con++; cierto(l.filter(id => [n.elemento, n.elemento2].indexOf(A.elementoDe(G.Album.carta(id))) >= 0).length >= Math.round(l.length * 0.42), q + ': no se nota su elemento'); }
		const ia = {nivel: G.NIVELES_IA[n.rango]}; A.darEstilo(ia, n);
		if (n.ia && !n.ia.copia) cierto(ia.nivel !== G.NIVELES_IA[n.rango] && Object.keys(n.ia.pesos || {}).every(k => ia.nivel.pesos[k] >= 0), q + ': sin estilo'); else cierto(ia.nivel === G.NIVELES_IA[n.rango], q);
	}
	const M = require('../tools/mazos_npc.js'), D = JSON.parse(fs.readFileSync(path.join(raiz, 'aventura/mazos.json'), 'utf8')); eq(M.comprobar(D, G, E), [], 'aventura/mazos.json');
	for (const q in D.mazos) eq(G.NPCS[q].cartas, D.mazos[q].map(x => parseInt(x, 10)), q + ': falta npm run escenas');
	cierto(M.comprobar({mazos: Object.assign({}, D.mazos, {milo: D.mazos.tam})}, G, E).length > 0, 'dos mazos iguales no valen');
	cierto(con >= 18, 'con elemento: ' + con); eq(JSON.stringify(G.NIVELES_IA), antes, 'los niveles no se tocan'); eq(A.darEstilo({}, G.NPCS.tam), {}, 'una IA sin nivel queda igual');
});

prueba('escena a medias: nada se guarda hasta el final; el repaso no cambia nada; lo ya contestado no se vuelve a preguntar', () => {
	limpio(); const suyas = v => Object.keys(v.elecciones).filter(k => !/^pr_/.test(k)).map(k => v.elecciones[k]); contar('prologo', 'antes');   // pr_: las del prólogo, ya guardadas
	const S = N.crear('t1_c1_convocatoria', 'antes', A.leer(), {nodo: 'umbra/molen', npc: 'milo'}); let p; do p = N.avanzar(S); while (p.tipo !== 'elige');
	eq(N.avanzar(S).tipo, 'elige', 'espera la respuesta'); cierto(!N.elegir(S, 9)); N.elegir(S, 1); eq(suyas(A.leer()), [], 'sin guardar');
	const r = contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', npc: 'milo'}, () => 1), v = A.leer(); eq([suyas(v), r.fin.duelo], [[1], 'milo']);
	const antes = almacen['trika.aventura'], rep = contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', repaso: true}, () => { throw new Error('volvió a preguntar'); });
	eq([almacen['trika.aventura'] === antes, rep.fin.duelo], [true, ''], 'repaso'); cierto(rep.dicho.some(x => /^tu: /.test(x)), 'enseña lo que se contestó');
});

prueba('combate: premio en nudos, escena de victoria una sola vez y con su carta; perder no quita el lugar; una victoria sin ver no se pierde', () => {
	limpio(); contar('prologo', 'antes'); contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', npc: 'milo'});
	cierto(A.jugar('umbra/molen')); eq([A.actual, A.rival, G.modo, G.settings.AI_OPPONENT], ['umbra/molen', 'milo', 'cpu', 'NOVATO']);
	let r = A.alTerminar(resumen('umbra/molen', 'milo', -1)); eq([r.premio.total, r.escena, r.primera, A.leer().superados], [0, true, false, []], 'sin coronas no se debe nada');
	contar('t1_c1_convocatoria', 'derrota', {nodo: 'umbra/molen', npc: 'milo'}); eq(A.escenaPendiente(A.leer()), null);
	r = A.alTerminar(resumen('umbra/molen', 'milo', 1, {exhumaciones: 0, vidaFinal: 15})); eq([r.primera, r.escena, r.premio.total], [true, true, 20 * 3 + 10]); cierto(r.abre.indexOf('umbra/faroles') >= 0, 'abre Faroles');
	A.alTerminar(resumen('umbra/molen', 'milo', -1)); eq(A.escenaPendiente(A.leer()).sec, 'victoria', 'la victoria sigue pendiente');
	const c = contar('t1_c1_convocatoria', 'victoria', {nodo: 'umbra/molen', npc: 'milo'}); eq(c.dado.cartas.map(x => [x.clave, x.repetida]), [['molen', 0]]);
	const a = G.Album.leer().cartas[A.cartaHistoria('molen')]; eq([a.e, a.o], ['o', 'Greenland'], 'en el Álbum, con su origen'); eq(G.Album.ficha(A.cartaHistoria('molen')).origen, 'Greenland');
	const nudos = A.leer().nudos, otra = A.leer(); eq([A.darCarta('molen', otra, 'x').repetida, otra.nudos], [30, nudos + 30], 'repetida: nudos');
	eq(A.alTerminar(resumen('umbra/molen', 'milo', 1)).escena, false, 'ya vista'); eq(A.alTerminar(resumen('umbra/molen', 'milo', 0)).premio.total, G.ECONOMIA.empate, 'empate');
	eq(A.alTerminar(resumen('umbra/molen', 'milo', -1, {motivo: 'rendicion'})).premio.total, -5, 'rendirse cuesta lo mismo que perder');
	r = A.alTerminar(resumen('umbra/molen', 'novato_del_torneo', 1)); eq([r.primera, A.leer().contadores.porNodo['umbra/molen']], [false, 2], 'la práctica no cuenta para el lugar');
	eq(A.alTerminar({nodo: 'zz', npc: 'milo', ganador: 1}), null);
});

prueba('hazañas: abren su camino una sola vez, con las condiciones justas', () => {
	limpio(); let v = A.leer(); v.superados = ['umbra/molen']; A.guardar(v);
	const h = (q, nodo, mas, g) => { const r = A.alTerminar(resumen(nodo, q, g === undefined ? 1 : g, mas)); return r.hazanas.map(x => x.id); };
	eq(h('tam', 'umbra/faroles', {turnosPropios: 10}), ['tam_contrarreloj']); eq(A.estado('umbra/quemado', A.leer()), 'abierto'); eq(h('tam', 'umbra/faroles', {turnosPropios: 5}), []);
	eq(h('greta', 'umbra/molino_greta', {}), []); eq(h('greta', 'umbra/molino_greta', {motivo: 'nexos'}, -1), [], 'perder no cuenta'); eq(h('greta', 'umbra/molino_greta', {motivo: 'nexos'}), ['greta_nexos']);
	eq([h('paso_curioso', 'umbra/pozas'), h('paso_curioso', 'umbra/pozas'), h('paso_curioso', 'umbra/pozas')], [[], [], ['pozas_tres']]); eq(A.estado('umbra/atajo_rio', A.leer()), 'abierto');
	contar('t1_atajo_rio', 'antes', {nodo: 'umbra/atajo_rio'}); v = A.leer(); eq([A.estado('nexoO', v), A.estado('rayo', v)], ['abierto', 'cerrado'], 'el atajo lleva al Nexo, no a Ferrum');
	v.superados.push('nexoO'); eq([A.estado('rayo', v), A.requisito('rayo', v)], ['cerrado', 'Supera antes Bosque, ' + G.Atlas.nombre('agua', v) + '.']);
	v = A.vacio(); eq(A.rivales('ferrum/plaza', v), ['tesa']); v.superados = ['ferrum/plaza']; eq(A.rivales('ferrum/plaza', v), ['tesa', 'otto'], 'superada: se puede retar a los dos');
});

prueba('posturas: cambian con respuestas, mano, duelos y fama; siempre con un porqué', () => {
	const v = A.vacio(), pon = (g, p) => { v.contadores.ganadas = g; v.contadores.perdidas = p; };
	eq(P.fama(v), 'novel'); pon(7, 4); eq(P.fama(v), 'promesa'); pon(20, 3); eq(P.fama(v), 'temible'); pon(4, 20); eq(P.fama(v), 'novel');
	pon(0, 0); eq(P.de('brann', v) === 'aliado', false); v.npcs.brann = {c: 3}; eq(P.de('brann', v), 'aliado'); v.npcs.brann = {c: -3}; eq(P.de('brann', v), 'enemigo');
	const orgullo = Object.keys(G.NPCS).filter(q => G.NPCS[q].rasgos.orgullo >= 60 && G.NPCS[q].rango)[0]; pon(20, 2); v.npcs[orgullo] = {v: 3}; eq(P.de(orgullo, v), 'amenaza', orgullo); cierto(P.porque(orgullo, v).length, 'porqué');
	for (const q in G.NPCS) { cierto(P.NOMBRE[P.de(q, v)], q); if (G.NPCS[q].rango) for (const m of ['antes_del_duelo', 'al_capturar', 'al_dominar_zona', 'al_recibir_dano', 'al_ganar', 'al_perder']) cierto(A.frase(q, m, 5), q + ' ' + m); }
});

prueba('tienda: cinco cartas a precio fijo de sus colecciones, sin las que da la historia; la compra va al Álbum; no se vende lo que ya se tiene', () => {
	limpio(); const v = A.leer(); v.nudos = 400; A.guardar(v); cierto(T.abrir('nell')); const l = T.surtido();
	eq(l.length, 5); for (const x of l) { const c = G.Album.carta(x.id); cierto(G.Economia.SETS.nell.indexOf(c.set) >= 0 && !G.Economia.soloSeGana(x.id) && x.precio === G.ECONOMIA.precio_por_rareza[c.rarity] && !T.tengo(x.id), 'carta ' + x.id); }
	eq(T.surtido(), l, 'siempre el mismo'); T.elegir(l[0].id); const h = els.tienda.innerHTML; cierto(new RegExp('Comprar por ' + l[0].precio + '.Cr').test(h) && !/undefined|NaN/.test(h), h.slice(-400));
	T.comprar(); eq([A.leer().nudos, G.Album.estado(l[0].id), G.Album.leer().cartas[l[0].id].o], [400 - l[0].precio, 'obtenida', 'Tienda de Nell la buhonera']);
	cierto(T.surtido().filter(x => x.id === l[0].id)[0].vendida, 'queda como vendida'); T.elegir(l[0].id); T.comprar(); eq(A.leer().nudos, 400 - l[0].precio, 'no se cobra dos veces');
	T.v.nudos = 3; T.elegir(l[1].id); T.comprar(); eq([T.v.nudos, G.Album.estado(l[1].id) === 'obtenida'], [3, false]); cierto(/Te faltan/.test(els.tienda.innerHTML), 'avisa');
	eq([G.Economia.cr(12500), G.Economia.cr(1400), G.Economia.cr(25)].map(x => x.replace(/\u00a0/g, ' ')), ['12 500 Cr', '1 400 Cr', '25 Cr']); T.v.nudos = 25; T.accion('renovar'); eq(T.v.nudos, 5); cierto(JSON.stringify(T.surtido().map(x => x.id)) !== JSON.stringify(l.map(x => x.id)), 'otras cartas'); T.cerrar(); cierto(!T.abierta());
});

prueba('la tienda vende hasta Rara: ni con precio ni en ningún surtido hay nada más', () => {
	const l = G.CARTAS.filter(c => c.rarity === 7); cierto(l.length); cierto(l.every(c => !G.Economia.precio(c.rarity)), 'rareza 7 con precio'); cierto(!('7' in G.ECONOMIA.precio_por_rareza));
	cierto([5, 6, 7].every(r => !G.Economia.precio(r)), 'se vende hasta Rara');
	limpio(); const v = A.leer(); v.nudos = 9999; A.guardar(v); for (const q in G.Economia.SETS) { cierto(T.abrir(q)); for (let i = 0; i < 12; i++) { cierto(T.surtido().every(x => G.Album.carta(x.id).rarity <= 4 && x.precio > 0 && !Object.keys(G.CARTAS_HISTORIA).some(k => A.cartaHistoria(k) === x.id)), q); T.accion('renovar'); } T.cerrar(); }
});

prueba('reparto: cada carta con su origen y ninguna demasiado rara; las que da la historia, tampoco salvo en capítulos, jefes y finales', () => {
	const Rp = require('../tools/reparto.js'), K = Rp.catalogo(), R = Rp.leer(); eq(Rp.revisar(R, K), []); eq(JSON.stringify(Rp.paraJuego(R)), JSON.stringify(G.REPARTO), 'npm run escenas sin pasar');
	const roto = JSON.parse(JSON.stringify(R)); roto.rivales.milo[1][1] = roto.rivales.milo[0][1]; roto.rivales.tam[0][0] = 'vida'; roto.sets[6].tienda.push('10000 x'); eq(Rp.revisar(roto, K).length >= 3, true, 'detecta los fallos');
	for (const q in G.REPARTO.rivales) { cierto(G.REPARTO.rivales[q].length === 5, q); for (const x of G.REPARTO.rivales[q]) cierto(A.RETOS[x[0]] && !G.Economia.seVende(G.CARTAS[x[1] - 1]), q + ' ' + x); }
	const da = {}; for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) require('../tools/escenas.js').recorrer(G.ESCENAS[e].s[s], o => { if (o.o === 'carta') (da[o.v] = da[o.v] || []).push(e); });
	const nodos = A.todos().map(id => A.nodo(id)); for (const k in G.CARTAS_HISTORIA) { const c = G.CARTAS[A.cartaHistoria(k) - 1], n = nodos.filter(x => x.carta === k || (da[k] || []).indexOf(x.escena) >= 0);
		cierto(c.rarity <= 4 || (c.rarity === 5 && n.length && n.every(x => x.capitulo || x === A.nodo('arena') || x === A.nodo('veneno') || /^(jefe|final)$/.test(x.tipo))), k + ' (rareza ' + c.rarity + ') en ' + n.map(x => x.nombre + '/' + x.tipo)); }
});

prueba('cartas de los rivales: la primera al vencerlo, las demás por retos, de una en una y en su orden; perder no da nada; las hazañas dan la suya', () => {
	limpio(); const l = G.REPARTO.rivales.milo, tengo = i => G.Album.estado(l[i][1]) === 'obtenida', gana = (g, mas) => A.alTerminar(resumen('umbra/molen', 'milo', g, mas)), suya = r => r.cartas.filter(x => x.rival);
	cierto(!/Su carta|Mili/.test(G.MapaUI.htmlRival('umbra/molen', A.leer())), 'antes de conocerla, no'); { const w = A.leer(); w.npcs.milo = {visto: 1}; A.guardar(w); }
	cierto(/Su carta/.test(G.MapaUI.htmlRival('umbra/molen', A.leer())) && /una de sus cartas/.test(G.MapaUI.htmlRival('umbra/molen', A.leer())), 'la ficha lo dice');
	eq(suya(gana(-1)).length, 0); let r = gana(1, {vidaFinal: 20, exhumaciones: 0, motivo: 'nexos', turnosPropios: 4}); eq([suya(r).map(x => x.id), tengo(0), tengo(1)], [[l[0][1]], true, false], 'una por duelo');
	cierto(/Siguiente reto/.test(G.FinPartida.htmlAventura(r)) && /te confía una carta/.test(G.FinPartida.htmlAventura(r)), 'pantalla final'); eq(G.Album.leer().cartas[l[0][1]].o, 'Duelo: ' + G.NPCS.milo.nombre);
	eq(suya(gana(1, {vidaFinal: 10})).length, 0, 'con 10 de vida no llega'); eq(suya(gana(1, {vidaFinal: 11, exhumaciones: 3}))[0].id, l[1][1]); eq(suya(gana(1, {exhumaciones: 1})).length, 0); eq(suya(gana(1, {exhumaciones: 0}))[0].id, l[2][1]);
	eq(suya(gana(1, {turnosPropios: 11})).length, 0); eq(suya(gana(1, {turnosPropios: 10}))[0].id, l[3][1]); eq(suya(gana(1, {motivo: 'life'})).length, 0); r = gana(1, {motivo: 'triada'}); eq([suya(r)[0].id, r.reto], [l[4][1], '']); eq([A.retoDe('milo'), suya(gana(1, {motivo: 'triada'})).length], [null, 0], 'ya no guarda más');
	limpio(); const v = A.leer(); v.hitos = ['tam_contrarreloj']; eq([A.cartasDeHazanas(v).map(x => x.id), A.cartasDeHazanas(v).length], [[G.REPARTO.hazanas.tam_contrarreloj], 0], 'también las hechas antes; una sola vez');
});

prueba('rarezas: ninguna pantalla pasa de Game.RAREZA_VISIBLE', () => {
	const altas = G.CARTAS.filter(c => c.rarity === 7), seis = G.CARTAS.filter(c => c.rarity === 6 && G.cartaDisponible(c.id))[0]; cierto(altas.every(c => !G.cartaDisponible(c.id))); eq([5, 6, 7].map(G.rarezaVisible), [5, 5, 5]);
	limpio(); G.Album.obtener(seis.id, 1); const f = G.Album.ficha(seis.id); eq([f.rareza, G.AlbumUI.rarezaNombre(f.rareza)], [5, 'Muy rara']); eq(G.ALBUM.RAREZAS.length, 6); eq(G.Mazos.RAREZAS.length, 6);
	const fs = require('fs'); for (const q of ['js/juego/album.js', 'js/interfaz/album_ui.js', 'js/interfaz/mazos.js', 'js/interfaz/tienda.js', 'js/interfaz/novela_ui.js', 'js/ajustes/settings.js', 'js/datos/npcs.js', 'js/datos/escenas.js', 'js/interfaz/ayuda_reglas.js', 'js/datos/tutorial.js'])
		cierto(!/"[^"]*(per ?rara|endaria)[^"]*"/i.test(fs.readFileSync(require('path').join(__dirname, '..', q), 'utf8')), 'texto con una rareza que no se enseña en ' + q);
});

prueba('mazos: en la Historia solo viaja un mazo legal con cartas obtenidas; si no, el inicial, con aviso; el rival lleva el suyo; se empieza siempre con el mismo', () => {
	limpio(); A.actual = 'umbra/faroles'; A.rival = 'tam'; const sel = () => G.Mazos.seleccionPartida('cpu');
	let s = sel(); cierto(s.player && G.Mazos.estado(s.player).valido && G.Mazos.sinObtener(s.player) === 0, 'mazo inicial'); eq(s.avisos, []);
	eq(s.opponent, A.mazoDe(G.NPCS.tam), 'mazo del rival'); eq(G.ALBUM.INICIALES, [6], 'un solo mazo inicial');
	for (const q in G.NPCS) if (G.NPCS[q].mazo) { A.rival = q; cierto(A.mazoRival() && G.Mazos.estado(A.mazoRival()).total !== 0, 'mazo de ' + q); }
	const otro = G.Mazos.setsHechos().filter(x => G.ALBUM.INICIALES.indexOf(x) < 0)[0]; almacen['trika.mazoActivo'] = 'set:' + otro; s = sel(); cierto(/En la Historia solo viajan/.test(s.avisos[0]) && G.Mazos.sinObtener(s.player) === 0, JSON.stringify(s.avisos));
	A.salir(); eq(sel().avisos, [], 'Versus no cambia');
});

prueba('nueva travesía: se conserva lo ganado, la historia empieza otra vez y los personajes te recuerdan', () => {
	limpio(); const r = temporada(p => p.l.length - 1, () => 1, l => l[0]), v = A.leer(), nudos = v.nudos, hitos = v.hitos.length;
	cierto(!A.nuevaTravesia(A.vacio()), 'sin terminar la temporada no se ofrece'); cierto(A.nuevaTravesia(v)); const w = A.leer();
	eq([w.travesia, w.superados, w.nudos, w.hitos.length, w.mano, w.manoPrevia], [2, [], nudos, hitos, '', v.manoPrevia]); cierto(w.npcs.tam.v && !w.npcs.tam.c, 'recuerda el duelo, no la respuesta');
	eq([A.estado('hielo', w), A.estado('umbra/molen', w), A.estado('umbra/faroles', w)], ['abierto', 'abierto', 'cerrado'], 'el mundo sigue abierto');
	eq(A.escenaPendiente(w).sec, 'otra_travesia'); const r2 = temporada(() => 0, () => 1, l => l[l.length - 1]); cierto(A.temporada(r2.v) && r2.v.travesia === 2 && r2.dicho.join() !== r.dicho.join(), 'segunda temporada');
});

prueba('los capítulos de una región se abren en orden', () => {
	for (const q in G.AVENTURA_REGIONES) { const g = G.AVENTURA_REGIONES[q], caps = Object.keys(g.NODOS).filter(x => g.NODOS[x].capitulo).sort((x, y) => g.NODOS[x].capitulo - g.NODOS[y].capitulo);
		caps.forEach((x, i) => { const v = A.vacio(); v.superados = caps.slice(0, i); if (q === 'ferrum') v.superados = v.superados.concat(Object.keys(G.AVENTURA_REGIONES.umbra.NODOS), 'bosque'); caps.slice(i + 1).forEach(y => eq(A.estado(y, v), 'cerrado', y + ' antes que ' + x)); }); }
});

prueba('la costa es el capítulo 6: gratis, después de Rhea y antes de Ferrum; Maren juega en Aprendiz; quien ya estaba en Ferrum no se queda fuera', () => {
	const umbra = Object.keys(G.AVENTURA_REGIONES.umbra.NODOS), con = (l, mas) => Object.assign(A.vacio(), {superados: l}, mas), X = G.Economia; let v = con(['umbra/molen', 'nexoO']);
	eq([A.nodo('agua').capitulo, A.estado('agua', v), A.estado('rayo', con(umbra))], [6, 'cerrado', 'cerrado']); v = con(umbra); eq([A.estado('agua', v), X.viaje('agua', v)], ['abierto', 0]);
	eq(A.estado('rayo', con(umbra.concat('agua'), {hitos: ['rumbo_a_ferrum']})), 'abierto');
	for (const m of [{viajes: ['rayo']}, {vistas: {'t1_c6_hora_repetida:antes': 1}}]) eq([A.estado('rayo', con(umbra, Object.assign({hitos: ['rumbo_a_ferrum']}, m))), A.estado('ferrum/plaza', con(umbra, Object.assign({hitos: ['rumbo_a_ferrum']}, m)))], ['abierto', 'abierto']);
	eq(A.estado('ferrum/sotano', con(umbra.concat('ferrum/plaza'), {hitos: ['rumbo_a_ferrum']})), 'abierto'); eq(A.estado('rayo', con(umbra, {travesia: 2, viajes: ['rayo'], hitos: ['rumbo_a_ferrum']})), 'cerrado', 'otra travesía: por la costa');
	eq([A.rangoEn('maren', 'agua'), A.rangoEn('maren', 'arena'), A.rangoEn('milo', 'umbra/molen')], ['APRENDIZ', 'APRENDIZ', G.NPCS.milo.rango]); A.rival = 'maren'; A.actual = 'agua'; eq(A.nivel(), 'APRENDIZ'); A.actual = 'arena'; eq(A.nivel(), 'APRENDIZ'); A.salir();
	const cuenta = (e, w) => { const s = G.Novela.crear(e, 'antes', w, {nodo: '', npc: ''}), l = []; let p; while ((p = G.Novela.avanzar(s)).tipo !== 'fin') { if (p.tipo === 'di') l.push(p.t); if (p.tipo === 'elige') G.Novela.elegir(s, 0); } return l.join(' '); };
	for (const e of ['m_agua', 'pasaje_ferrum']) { cierto(/permiso escrito/.test(cuenta(e, con(umbra))), e + ': Mili lo alcanza'); cierto(!/permiso escrito/.test(cuenta(e, con(umbra, {banderas: {mili: 'viaja', ivo: 'viaja', maren: 'viaja'}}))), e + ': ya venía'); }
});

prueba('mapa: lugares, estados y secretos sin delatar; ficha con rival, requisito y acciones; flechas; diario', () => {
	limpio(); contar('prologo', 'antes'); let v = A.leer(), h = U.htmlMapa('', v, 'agua'); const mal = /undefined|NaN|\[object/;
	cierto(!/Isla|Claro quemado/.test(h) && /Bosque, disponible/.test(h) && /Un rumor de olas, entre nubes/.test(h) && !/Arena|Nexo|Fuego|Ferrum/.test(h) && !mal.test(h), 'mundo');
	cierto(/Entrar en Umbra/.test(U.htmlPanel('bosque', v)) && /Una barrera la cierra/.test(U.htmlPanel('arena', v)) && !/Maren/.test(U.htmlPanel('arena', v)), 'fichas');
	h = U.htmlMapa('umbra', v, 'umbra/molen'); cierto(/Greenland, capítulo 1, disponible/.test(h) && !/Claro|Atajo/.test(h) && !mal.test(h), 'región');
	eq(U.acciones('umbra/molen', v).map(a => a.k), ['historia']); contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', npc: 'milo'}); A.alTerminar(resumen('umbra/molen', 'milo', 1)); contar('t1_c1_convocatoria', 'victoria', {nodo: 'umbra/molen', npc: 'milo'}); v = A.leer();
	eq(U.acciones('umbra/molen', v).map(a => a.k + (a.npc ? ':' + a.npc : '')), ['combatir:milo', 'historia', 'tienda:nell', 'combatir:hamish_bacon', 'combatir:novato_del_torneo', 'recordar']); cierto(/1 ganado, 0 perdidos/.test(U.htmlPanel('umbra/molen', v)), 'récord');
	eq([U.haciaDonde('bosque', 37, v), U.haciaDonde('umbra/molen', 39, v) !== null, U.haciaDonde('agua', 37, v)], ['nexoO', true, null]);
	v.nudos = 90; v.npcs.tam = {visto: 1}; h = U.htmlDiario(v); cierto(/Mili/.test(h) && !/Fia/.test(h) && /Pedir una pista por 30 Cr/.test(h) && !/travesía/.test(h) && !mal.test(h), 'diario'); cierto(!/ de \d+/.test(h.replace(/<[^>]+>/g, '')), 'sin totales');
	for (const id of A.todos()) for (const w of [A.vacio(), v]) if (A.estado(id, w) !== 'oculto') cierto(!mal.test(U.htmlPanel(id, w)), id);
});

prueba('pantallas: el mapa cuenta la escena pendiente, la escena lleva al combate y el final ofrece seguir la historia', () => {
	limpio(); G.Titulo.mostrar(); cierto(U.abrir()); cierto(NU.abierta() && els.novela.hidden === false, 'prólogo'); const sigue = () => { for (let i = 0; i < 400 && NU.abierta(); i++) if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); };
	NU.cerrar(); NU.abrir({escena: 't1_c5_candado', sec: 'victoria', nodo: 'umbra/camino', npc: 'rhea_vorn'}, () => {}); while (NU.paso.tipo !== 'elige') NU.saltar(); eq(NU.texto, 'Puedes romperlo o dejarlo. Tú decides.', 'saltar deja a la vista la pregunta'); NU.cerrar(); limpio(); U.cerrar(true); G.Titulo.mostrar(); U.abrir();
	eq(NU.tecla(72), true); NU.S.historial.push({q: 'tu', t: '<b>'}); cierto(NU.htmlHistorial(NU.S.historial).indexOf('&lt;b&gt;') > 0, 'texto protegido'); sigue(); cierto(!NU.abierta() && U.abierto(), 'vuelve al mapa');
	U.accion('entrar'); eq([U.region, U.elegido, A.leer().lugar], ['umbra', 'umbra/molen', 'umbra/molen']); U.accion('historia'); cierto(NU.abierta()); sigue(); eq([A.actual, A.rival, U.abierto(), G.enMenu], ['umbra/molen', 'milo', false, false], 'al combate');
	eq(G.hudNombre(E.OPPONENT).nombre, 'MILI', 'nombre en el tablero'); const r = A.alTerminar(resumen('umbra/molen', 'milo', 1)), h = G.FinPartida.html(r, "APRENDIZ"); cierto(/Seguir la historia/.test(h) && !/Revancha/.test(h) && /Cr/.test(h) && !/undefined|NaN/.test(h), h);
	G.FinPartida.accion('mapa'); cierto(NU.abierta() && NU.S.sec === 'victoria', 'escena de victoria'); sigue(); cierto(U.abierto() && !NU.abierta()); U.volver(); eq(U.region, ''); U.volver(); cierto(!U.abierto());
	for (const q in G.NPCS) for (const e of ['neutral', 'alegre', 'enojo', 'sorpresa', 'tristeza', 'duda']) cierto(!/undefined|NaN/.test(NU.htmlFigura(q, e)), 'figura ' + q);
});

prueba('práctica: Rookie saluda antes, cada vez distinto; las respuestas no delatan su mano; el premio se desglosa', () => {
	limpio(); const o = {nodo: 'umbra/molen', npc: 'novato_del_torneo'}, a = contar('practica_novato_del_torneo', 'antes', o), b = contar('practica_novato_del_torneo', 'antes', o);
	eq([a.fin.duelo, a.dicho.join() === b.dicho.join(), A.leer().superados], ['novato_del_torneo', false, []]);
	const h = NU.htmlOpciones(['x', 'y', 'z'], [{m: 'abierta'}, {m: 'cerrada'}, {}]); eq([h.split('<button').length, /<svg|mano|abierta|cerrada|undefined/i.test(h)], [4, false]);
	const p = G.Economia.premio(resumen('x', 'milo', 1, {vidaFinal: 12, exhumaciones: 0}), 'APRENDIZ', 0, false); eq([p.detalle.length, p.detalle.reduce((s, y) => s + y[1], 0)], [3, p.total]);
	eq(G.Economia.premio(resumen('x', 'milo', 1, {motivo: 'triada', vidaFinal: 12, exhumaciones: 0}), 'APRENDIZ', 3, false).detalle.reduce((s, y) => s + y[1], 0), G.Economia.premio(resumen('x', 'milo', 1, {motivo: 'triada', vidaFinal: 12, exhumaciones: 0}), 'APRENDIZ', 3, false).total);
});

prueba('las dos manos se turnan arriba en pantalla, siempre igual, y se guarda la posición del guion', () => {
	let n = 0, abierta = 0;
	for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => {
		if (o.o !== 'elige') return;
		const orden = NU.ordenOpciones(o.id, o.l); eq(orden.slice().sort(), o.l.map((x, i) => i), o.id); eq(NU.ordenOpciones(o.id, o.l), orden);
		if (!o.l.some(x => x.m)) return eq(orden, o.l.map((x, i) => i), 'sin manos no se mueve ' + o.id);
		n++; if (o.l[orden.find(i => o.l[i].m)].m === 'abierta') abierta++;
	});
	cierto(n >= 20 && Math.abs(abierta - n / 2) <= n * 0.15, 'reparto ' + abierta + ' de ' + n);
	const op = [{m: 'abierta'}, {m: 'cerrada'}], id = ['c2_farol_somna', 'c5_candado', 't1_c6_piezas', 't1_c6_descanso'].find(i => NU.ordenOpciones(i, op)[0] === 1);
	cierto(/data-opcion="1"><i>1<\/i><span>B<.*data-opcion="0"><i>2<\/i><span>A</.test(NU.htmlOpciones(['A', 'B'], op, id)), 'el botón guarda la posición del guion');
	const antes = [NU.paso, NU.elegir]; let dada = null; NU.paso = {tipo: 'elige', id, l: ['A', 'B'], op: {l: op}}; NU.elegir = i => { dada = i; };
	try { NU.tecla(49); eq(dada, 1, 'la tecla 1 elige la de arriba'); NU.tecla(50); eq(dada, 0); } finally { NU.paso = antes[0]; NU.elegir = antes[1]; }
});

prueba('las dos manos son invisibles: ni en los textos, ni en las respuestas, ni en el diario', () => {
	const nombra = /mano (abierta|cerrada)|dos manos|dos maneras de ser/i;
	for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => (o.o === 'di' ? [o] : o.o === 'elige' ? o.l : []).forEach(x => cierto(!nombra.test(x.t), e + ': ' + x.t)));
	['abierta', 'cerrada', ''].forEach(m => { limpio(); const v = A.leer(); v.mano = m; const h = U.htmlDiario(v); cierto(/Tu nombre/.test(h) && !/undefined/.test(h) && !/la mano|cómo tratas a los espíritus\.<\/p>/.test(h), 'diario ' + m); });
});

prueba('introducción: se ve una sola vez, cuenta el mundo y tu pueblo antes de que hable Ulu, y va centrada', () => {
	limpio(); eq(A.escenaPendiente(A.leer()), {escena: 'prologo', sec: 'antes', nodo: '', npc: ''});
	const S = N.crear('prologo', 'antes', A.leer()), intro = []; let p; do { p = N.avanzar(S); if (p.tipo === 'elige') cierto(N.elegir(S, 0)); if (p.tipo === 'di' && !p.q) { intro.push(p.t); eq(S.cuento, 1, p.t); } } while (!p.q);
	eq([p.q, S.cuento], ['ulu', 0], 'Ulu llega con la caja de siempre');
	['se llama Auren', 'magia es vida prestada', 'Gran Voluntad', 'Se cuenta que así se salvó el mundo. Se cuenta.', 'invocadores', 'cuatro luces', 'Greenland es un pueblo', 'Aquí vives tú', 'molino viejo'].forEach(x => cierto(intro.join(' ').indexOf(x) >= 0, 'falta ' + x));
	cierto(intro.length <= 26, 'corta: ' + intro.length);
	contar('prologo', 'antes'); eq(A.escenaPendiente(A.leer()), null, 'no vuelve a salir');
	const v = A.leer(); v.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(v)); eq(A.escenaPendiente(v).sec, 'otra_travesia', 'la siguiente travesía no la repite');
	const antes = [NU.S, NU.uno], caja = {className: ''}; NU.S = {cuento: 1, v, mano: ''}; NU.uno = q => q === '.nv-caja' ? caja : null;
	try { NU.decir({q: '', e: '', t: 'x'}, 0); eq(caja.className, 'nv-caja narra cuento'); NU.decir({q: 'ulu', e: 'habla', t: 'x'}, 0); eq(caja.className, 'nv-caja guia'); } finally { NU.S = antes[0]; NU.uno = antes[1]; }
});

prueba('hilos de la temporada: motivo del viaje, Bram ante el trato, dos precios en la torre y la nota de Mili', () => {
	const linea = (r, x) => r.dicho.some(d => d.indexOf(x) >= 0);
	[['por las cartas', 'Se camina'], ['hasta dónde', 'Se camina'], ['no lo sabías', 'nada']].forEach(([x], i) => {
		limpio(); const c1 = contar('t1_c1_convocatoria', 'victoria', {nodo: 'umbra/molen'}, p => p.id === 'c1_motivo' ? i : 0); eq(linea(c1, 'Se camina igual'), i === 2);
		cierto(linea(contar('t1_c4_cruce', 'victoria', {nodo: 'umbra/cruce'}), 'Tu lechuza dice'), 'Bram recuerda el motivo ' + i);
		const f = contar('cierre_t1', 'antes', {nodo: 'x'}); cierto(linea(f, x) && linea(f, '¿Y ahora?') && linea(f, '¿a quién quieres tener al lado?'), 'cierre ' + i);
	});
	limpio(); cierto(!linea(contar('cierre_t1', 'antes', {nodo: 'x'}), '¿Y ahora?'), 'una travesía ya empezada, sin motivo, no lo menciona');
	[0, 1].forEach(m => {
		limpio(); const c8 = contar('t1_c8_trato', 'victoria', {nodo: 'x'}, p => p.id === 'trato_mano' ? m : 0); eq([linea(c8, 'Bram va contigo. Pero'), linea(c8, 'Bram habría firmado')], [m === 0, m === 1]);
		const c9 = contar('t1_c9_torre', 'victoria', {nodo: 'x'}); eq([linea(c9, 'olla de avena'), linea(c9, 'Pan de mañana')], [m === 0, m === 1]); cierto(!linea(c9, 'conoces esa voz') && linea(c9, 'A ustedes') && linea(c9, 'De aquí no sale ni una'), 'lo que pasa en los dos caminos');
		const v = A.leer(); eq([A.npcDe('ferrum/torre', v), v.banderas.ivo], ['corvin_dast', 'perdido'], 'arriba siempre espera el mismo rival');
		v.pendiente = {nodo: 'ferrum/torre', sec: 'victoria:tesa', npc: 'tesa'}; eq(A.escenaPendiente(v).sec, 'victoria', 'una victoria guardada antes del cambio se sigue viendo');
	});
});

prueba('rival que espera en un lugar (campo retador, con datos de prueba): solo tras su escena; duelo, cartas, revancha y otra travesía', () => {
	limpio(); const T = 'ferrum/torre', I = 'ivo_sarn', v = A.vacio(), dice = t => ({o: 'di', q: I, e: 'neutral', t}), abre = [{o: 'fondo', v: 'plaza_reloj'}, {o: 'entra', q: I, e: 'neutral', p: 'd'}];
	A.nodo(T).retador = {npc: I, escena: 'reto_prueba', tras: 'cierre_t1', aviso: 'Hay luz en la Torre del Reloj.', acercarse: 'Acercarse a la mesa'};
	G.ESCENAS.reto_prueba = {t: 'Prueba', s: {antes: abre.concat(dice('Antes.'), {o: 'duelo', q: I}), repetir: abre.concat(dice('Otra vez.'), {o: 'duelo', q: I}), victoria: abre.concat(dice('Ganaste.')), derrota: abre.concat(dice('Perdiste.'))}};
	const suyos = v => U.acciones(T, v).filter(x => x.npc === I).map(x => x.t), sigue = () => { for (let i = 0; i < 400 && NU.abierta(); i++) if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); };
	v.nombres.push(I); A.ids('ferrum').forEach(id => { if (!/tejados|mercado|galeria/.test(id)) v.superados.push(id); }); v.superados.push('veneno', 'vuelta'); v.mano = 'abierta'; v.contadores.jugadas = 9; v.vistas['prologo:antes'] = v.vistas['t1_c9_torre:antes'] = 1;
	eq([A.retador(T, v), A.retadorNuevo(v), suyos(v)], [null, null, []], 'antes del cierre no está'); cierto(!/presentado|Ivo/.test(U.htmlPanel(T, v)), 'ni se insinúa'); A.guardar(v);
	U.abrir(T); eq(NU.S.escena, 'cierre_t1'); sigue(); cierto(/Torre del Reloj/.test(U.saludo), 'la guía avisa al acabar el cierre');
	let h = U.htmlPanel(T, U.v); cierto(/Alguien que aún no conoces/.test(h) && !/Ivo|Aprendiz/.test(h) && h.split('Si pierdes').length === 3, 'sin nombre, pero con lo que hay en juego'); eq(U.acciones(T, U.v).filter(x => x.oro).map(x => x.npc), [I]);
	eq(A.npcDe(T, U.v), 'corvin_dast', 'el duelo de siempre sigue ahí'); U.ver(T); U.accion('combatir', I); eq([NU.S.escena, NU.S.sec], ['reto_prueba', 'antes']); sigue(); eq([A.actual, A.rival, A.nivel()], [T, I, 'APRENDIZ']);
	let r = A.alTerminar(resumen(T, I, -1)); cierto(r.escena && !r.primera && r.premio.mueve <= 0); eq([A.leer().pendiente, A.escenaPendiente(A.leer()).escena], [{nodo: T, sec: 'derrota', npc: I}, 'reto_prueba']); U.abrir(T); eq([NU.S.escena, NU.S.sec], ['reto_prueba', 'derrota']); sigue(); eq(A.leer().pendiente, null);
	eq(suyos(U.v), ['Volver a combatir: Ivo Sarn']); cierto(/Ivo Sarn/.test(U.htmlPanel(T, U.v))); U.accion('combatir', I); eq(NU.S.sec, 'repetir'); sigue();
	r = A.alTerminar(resumen(T, I, 1)); eq(r.cartas.map(x => x.id), [G.CARTAS ? G.REPARTO.rivales[I][0][1] : 0], 'la primera de sus cartas'); U.abrir(T); eq([NU.S.escena, NU.S.sec], ['reto_prueba', 'victoria']); sigue(); eq(A.leer().vistas['t1_c9_torre:victoria'], undefined, 'la escena de la torre no se toca');
	eq(U.acciones(T, U.v).filter(x => x.k === 'garantia').some(x => x.npc === I), G.Economia.profesional(I, U.v)); U.accion('recordar'); const vio = []; for (let i = 0; i < 900 && NU.abierta(); i++) { if (vio.indexOf(NU.S.escena + ':' + NU.S.sec) < 0) vio.push(NU.S.escena + ':' + NU.S.sec); NU.saltar(); } eq(vio, ['t1_c9_torre:antes', 'reto_prueba:antes', 'reto_prueba:victoria']);
	const w = A.leer(); cierto(A.nuevaTravesia(w)); eq([A.retador(T, w), suyos(w), w.npcs[I].v], [null, [], 1], 'en otra travesía hay que volver a terminarla'); U.cerrar(true);
	delete A.nodo(T).retador; delete G.ESCENAS.reto_prueba;
});

prueba('Moxy errante: desde el capítulo 3, tras unas victorias y en un lugar ya superado; espera, no da victorias al lugar, premia o deja un trasto, y vuelve otro día', () => {
	const D = 'doxy', R = G.AVENTURA_VISITAS[D], azar = A.azar, suyas = v => A.todos().filter(id => U.acciones(id, v).some(x => x.npc === D)), listo = () => { limpio(); const v = A.vacio(); v.superados.push('umbra/molen', 'umbra/faroles', 'umbra/molino_greta'); v.contadores.jugadas = v.contadores.ganadas = R.cada; ['prologo', 't1_c1_convocatoria', 't1_c2_faroles', 't1_c3_molino_greta'].forEach(e => { v.vistas[e + ':antes'] = v.vistas[e + ':victoria'] = 1; }); return v; };
	const sigue = () => { for (let i = 0; i < 400 && NU.abierta(); i++) if (NU.paso.tipo === 'elige') NU.elegir(0); else NU.saltar(); };
	try {
		alas(12); A.azar = () => 0; let v = A.vacio(); v.contadores.ganadas = 50; eq(A.sortearVisita(v), false, 'antes del capítulo 3, no'); v = listo(); v.contadores.ganadas = R.cada - 1; eq(A.sortearVisita(v), false, 'pocas victorias');
		v = listo(); A.azar = () => R.dia; cierto(A.sortearVisita(v) && !v.visita && !A.sortearVisita(v), 'un sorteo por victoria'); v = listo(); alas(22); cierto(A.sortearVisita(v) && v.visita, 'de noche es más fácil'); alas(12);
		v = listo(); A.azar = () => 0.98; let n = 0; while (!v.visita && n++ < 40) { v.contadores.ganadas++; A.sortearVisita(v); } cierto(v.visita && n < 20, 'tarde o temprano sale: ' + n);
		A.azar = () => 0;
		for (const gana of [1, -1]) {
			A.guardar(listo()); U.abrir('umbra/molen'); cierto(/^En Greenland hay alguien discutiendo con un sapo/.test(U.saludo), 'la guía avisa: ' + U.saludo); eq(suyas(U.v), ['umbra/molen']); cierto(/ visita/.test(U.htmlMapa('umbra', U.v, '')), 'se ve en el mapa'); let h = U.htmlPanel('umbra/molen', U.v); cierto(/Alguien que aún no conoces/.test(h) && !/Moxy/.test(h), 'sin nombre');
			U.accion('combatir', D); eq([NU.S.escena, NU.S.sec, G.Novela.fondoDe('umbra/molen')], ['visita_doxy', 'antes', NU.S.fondo], 'en el lugar'); sigue(); eq([A.actual, A.rival], ['umbra/molen', D]); eq(A.leer().banderas.moxy, 'si', 'ya se presentó');
			let r = A.alTerminar(resumen('umbra/molen', D, 0)); eq(r.moxy, undefined, 'un empate no decide'); cierto(/Revancha/.test(G.FinPartida.htmlAventura(r)) && A.leer().visita);
			const cr = A.leer().nudos; r = A.alTerminar(resumen('umbra/molen', D, gana)); h = G.FinPartida.htmlAventura(r); v = A.leer(); cierto(!/Revancha|undefined/.test(h) && !/quitado|perdiste \d/i.test(h), h);
			if (gana > 0) { eq([r.moxy.carta && G.CARTA_DE ? 1 : 1, r.moxy.adorno.id, v.adornos], [1, G.BAZAR.moxy.adornos[0], [G.BAZAR.moxy.adornos[0]]]); eq(G.Album.ficha(r.moxy.carta.id || r.moxy.carta, G.Album.leer()).rareza, 4, 'siempre una Rara'); cierto(v.nudos >= cr); } else { eq([v.chatarra, v.adornos], [{[G.BAZAR.chatarra[0].id]: 1}, []]); cierto(/Borrador desgastado/.test(h) && /Recuerdos de Moxy/.test(G.MochilaUI.html(v))); }
			eq([v.contadores.porNodo['umbra/molen'], v.visita, v.visitas.doxy.n], [undefined, null, 1], 'no cuenta como victoria del lugar, y se fue'); U.abrir(''); eq([NU.S.escena, NU.S.sec], ['visita_doxy', gana > 0 ? 'victoria' : 'derrota']); sigue();
			v = A.leer(); eq([A.sortearVisita(v), suyas(v)], [false, []], 'hoy no vuelve'); v.contadores.ganadas += R.cada; cierto(A.sortearVisita(v) && v.visita, 'otro día, sí'); A.guardar(v); eq(A.limpiar(JSON.parse(JSON.stringify(v))), v, 'guardado');
			U.abrir('umbra/molen'); cierto(/sapo/.test(U.saludo) && /Moxy/.test(U.htmlPanel('umbra/molen', U.v)), 'ya se sabe quién es'); U.accion('combatir', D); eq(NU.S.sec, 'antes', 'cada encuentro se cuenta'); sigue(); r = A.alTerminar(resumen('umbra/molen', D, gana)); v = A.leer();
			eq(gana > 0 ? v.adornos : Object.keys(v.chatarra), gana > 0 ? G.BAZAR.moxy.adornos.slice(0, 2) : G.BAZAR.chatarra.slice(0, 2).map(x => x.id), 'otro premio, otro trasto'); U.abrir(''); eq(NU.S.sec, gana > 0 ? 'victoria' : 'derrota', 'la despedida, también cada vez'); sigue(); U.cerrar(true);
			v = A.leer(); v.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(v)); eq([v.visita, v.adornos.length, v.banderas.moxy], [null, gana > 0 ? 2 : 0, undefined], 'otra travesía: lo ganado se queda');
		}
		v = listo(); v.adornos = G.BAZAR.moxy.adornos.slice(); v.visita = {id: D, nodo: 'umbra/molen', n: 0}; const libres = G.Bazar.libres; G.Bazar.libres = () => []; try { const o = G.Bazar.encuentro({npc: D, nodo: 'umbra/molen', ganador: 1}, v); eq([o.carta, o.adorno, o.nudos], [null, null, G.BAZAR.moxy.coronas], 'sin nada nuevo que dar: coronas'); } finally { G.Bazar.libres = libres; }
	} finally { A.azar = azar; alas(12); }
});

prueba('novela: en el celular, al narrar se ve a la figura que acaba de entrar sola; si entran dos, todo sigue igual', () => {
	const viejo = {S: NU.S, foco: NU.foco, uno: NU.uno}, quien = {i: '', c: 'milo', d: 'encapuchado'};
	NU.uno = s => { const p = (/^\.nv-fig\.(\w)$/.exec(s) || [])[1]; return p ? {getAttribute: k => k === 'data-quien' ? quien[p] : '', setAttribute: () => {}, innerHTML: '', className: '', querySelector: () => null, querySelectorAll: () => []} : null; };
	try {
		NU.foco = 'milo'; NU.S = {figuras: {i: {q: 'grulla_negra', e: 'neutral'}, c: {q: 'milo', e: 'alegre'}, d: {q: 'encapuchado', e: 'neutral'}}};
		NU.figuras(''); eq(NU.foco, 'grulla_negra'); quien.i = 'grulla_negra'; NU.figuras('milo'); eq(NU.foco, 'milo', 'quien habla manda'); NU.figuras(''); eq(NU.foco, 'milo', 'después sigue el último que habló');
		quien.i = quien.c = quien.d = ''; NU.foco = ''; NU.S = {figuras: {i: {q: 'liebre_blanca', e: 'neutral'}, c: null, d: {q: 'mujer_liebre', e: 'neutral'}}}; NU.figuras(''); eq(NU.foco, 'mujer_liebre');
	} finally { NU.S = viejo.S; NU.foco = viejo.foco; NU.uno = viejo.uno; }
});
prueba('novela: el NPC cambia de cara con un fundido y la escena pide antes los retratos de su reparto', () => {
	const antes = G.PERSONAJES_ARTE, creada = ruta => { const n = {className: 'nv-retrato', src: ruta, getAttribute: () => n.src, setAttribute: (k, v) => { n.src = v; }, cloneNode: () => creada(n.src)}; return n; };
	const d = {hijos: [creada('img/aventura/personajes/tesa_neutral.webp')], querySelectorAll: () => d.hijos, appendChild: n => { n.parentNode = d; d.hijos.push(n); }, removeChild: n => { d.hijos = d.hijos.filter(x => x !== n); }}; d.hijos[0].parentNode = d;
	const reducido = G.settings.REDUCED_FX; try {
		G.settings.REDUCED_FX = false; G.PERSONAJES_ARTE = {tesa: {alto: 1, e: ['neutral', 'enojo']}};
		if (!NU.quieto()) { cierto(NU.cambiarCara(d, 'tesa', 'enojo')); eq(d.hijos.map(x => x.src.slice(-11)), ['eutral.webp', '_enojo.webp'], 'la nueva encima'); eq(d.hijos[1].className, 'nv-retrato encima', 'invisible hasta cargar'); d.hijos[1].onload(); eq(d.hijos[1].className, 'nv-retrato encima ver', 'aparece'); cierto(NU.cambiarCara(d, 'tesa', 'enojo') && d.hijos.length === 2, 'la misma cara no se repite'); }
		eq(NU.cambiarCara(d, 'milo', 'alegre'), false, 'sin ilustración se dibuja la figura'); G.settings.REDUCED_FX = true; eq(NU.cambiarCara(d, 'tesa', 'neutral'), false, 'con efectos reducidos, sin fundido');
	} finally { G.PERSONAJES_ARTE = antes; G.settings.REDUCED_FX = reducido; }
	const r = NU.reparto(G.ESCENAS.t1_c4_cruce.s.antes); cierto(r.indexOf('bram_kessel') >= 0 && r.length === new Set(r).size, 'reparto: ' + r);
});

prueba('novela: el Mentor que habla sale sobre el cuadro, en el sitio de Ulu, y escucha a su invocador', () => {
	const viejo = [NU.S, NU.uno, NU.paso, NU.mentor], caja = {className: ''}, g = {innerHTML: '', className: ''}, F = {i: null, c: null, d: {q: 'doxy', e: 'duda'}};
	const di = (q, t) => { NU.paso = {q}; NU.decir({q, e: 'neutral', t}, -1); return (/mentores\/(\w+)\.webp/.exec(g.innerHTML) || [0, 'ulu'])[1] + (/ guia/.test(caja.className) ? '!' : ''); };
	NU.S = {figuras: F, v: A.leer(), mano: ''}; Object.assign(NU.S.v.vistas, {'visita_doxy:antes': 1, 't1_c4_cruce:antes': 1}); NU.uno = q => q === '.nv-caja' ? caja : q === '.nv-guia' ? g : null; NU.mentor = '';
	try {
		eq([di('doxy', '¿Quién anda ahí?'), di('doxy', 'Oye, Matamoscas, ¿qué hora es?'), di('matamoscas', 'Tarde.'), di('doxy', '¡Qué bien!'), di('', 'Moxy aplaude.'), di('ulu', 'Ejem.'), di('doxy', 'Hola.')], ['matamoscas', 'matamoscas', 'matamoscas!', 'matamoscas', 'matamoscas', 'ulu!', 'matamoscas']);
		di('matamoscas', 'Vámonos.'); F.d = null; eq(di('', 'Se van los dos.'), 'ulu', 'sin su invocador en escena, vuelve Ulu');
		F.d = {q: 'varek', e: 'duda'}; eq(di('sibila', 'Mentiroso.'), 'sibila_voz!');
		F.c = {q: 'pyra', e: 'alegre'}; F.d = {q: 'bram_kessel', e: 'duda'}; eq([di('bram_kessel', 'Pyra, ven.'), di('pyra', 'Voy.')], ['ulu', 'ulu'], 'quien ya está en escena no se repite'); F.c = null; eq([di('bram_kessel', '¿Pyra?'), di('pyra', 'Aquí.')], ['pyra', 'pyra!']);
		NU.S.sinMentor = {bram_kessel: 1}; eq(di('bram_kessel', 'Solo.'), 'ulu', 'el guion dice que no está'); F.d = {q: 'ivo_sarn', e: 'neutral'}; eq(di('ivo_sarn', 'Zenit está entrenando.'), 'ulu', 'Zenit vuela siempre más arriba');
	} finally { NU.S = viejo[0]; NU.uno = viejo[1]; NU.paso = viejo[2]; NU.mentor = viejo[3]; }
	const fs = require('fs'), habla = new Set(); for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => { if (o.o === 'di' && G.VOCES[o.q]) habla.add(o.q); });
	habla.delete('sombra'); habla.delete('voluntad'); cierto(habla.size >= 4); habla.forEach(q => cierto(NU.MENTORES[q], 'sin dibujo en el diálogo: ' + q));
	Object.keys(NU.MENTORES).forEach(q => cierto(fs.existsSync(NU.rutaMentor(q)), NU.rutaMentor(q))); cierto(NU.reparto(G.ESCENAS.visita_doxy.s.antes).indexOf('matamoscas') >= 0, 'su dibujo se pide al abrir la escena');
});

prueba('novela: cada Mentor acompaña a su invocador solo desde que la historia lo enseña, y falta donde el guion dice que falta', () => {
	const viejo = [NU.S, NU.mentor], D = NU.MENTOR_DE, todas = {}; for (const q in G.MENTORES_VISTOS) { cierto(D[q], 'sin dibujo: ' + q); G.MENTORES_VISTOS[q].forEach(k => { todas[k] = 1; }); }
	const marcas = new Set(Object.keys(G.MENTORES_VISTOS)); for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => { if (o.o === 'mentor') { cierto(D[o.q], e + ': ' + o.q); if (o.n !== 1) marcas.add(o.q); } });
	eq(Object.keys(D).filter(q => !marcas.has(q)), [], 'ninguna escena lo enseña');
	const ramas = (l, r, dentro) => { l.forEach(o => { if (o.o === 'mentor' && o.n === 0 && dentro) r.push(o.q); if (o.o === 'si') { ramas(o.a, r, 1); ramas(o.b, r, 1); } if (o.o === 'varia') o.l.forEach(x => ramas(x, r, 1)); }); return r; }; for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) eq(ramas(G.ESCENAS[e].s[s], [], 0), [], '[con mentor] en una rama que quizá no se vio (usa [mentor aquí]): ' + e + ':' + s); cierto(Object.keys(D).every(q => G.NPCS[q].guia && NU.MENTORES[D[q]]));
	// nunca: los que la historia no ha enseñado, los encubiertos y los de la Copa
	const nunca = ['ivo_sarn', 'cirel', 'isaura_cobre', 'invocadora_tormentas', 'encadenador', 'encapuchado', 'mujer_liebre', 'maestra_odila'].concat(G.Torneo.de('ferrum/coliseo').inscritos); eq(nunca.filter(q => D[q]), []);
	/** Recorre una sección y devuelve, frase a frase, [texto, Mentor sobre el cuadro]. */
	const mira = (esc, sec, vistas, ele, mas) => { const v = A.limpiar({}); Object.assign(v, mas); v.vistas = Object.assign({}, vistas); const S = N.crear(esc, sec, v, {nodo: 'umbra/molen'}), r = []; let p, n = 0; NU.S = S; NU.mentor = ''; while (!S.fin && n++ < 900 && (p = N.avanzar(S))) { if (p.tipo === 'elige') { N.elegir(S, Math.min(ele, p.l.length - 1)); continue; } if (p.tipo === 'di') { NU.mentor = NU.mentorDe(p); cierto(NU.mentor !== 'remiendo' || !['i', 'c', 'd'].some(k => S.figuras[k] && S.figuras[k].q === 'remiendo'), 'Remiendo, gigante y pequeño a la vez: ' + p.t); r.push([p.t, NU.mentor, p.q, NU.mentor && NU.rutaMentor(NU.mentor).split('/').pop(), S.dibujo.ivo_sarn || '', ((['i', 'c', 'd'].map(k => S.figuras[k]).filter(f => f && f.q === 'ivo_sarn')[0]) || {}).e]); } } return r; };
	try {
		const DESDE = {remiendo: ['t1_c1_convocatoria', /^Luego sienta al oso de cara a ti/], corax: ['t1_c6_hora_repetida', /Es el hombre del cuervo/, 'victoria: otto'], cerilla: ['t1_c2_faroles', /polilla de papel/], jengi: ['t1_c3_molino_greta', /galleta de jengibre/], tic: ['t1_c6_hora_repetida', /grillo de bronce/], coco: ['m_agua', /Coco le pone la pelusa/], ascua: ['m_fuego', /Ascua lo celebraba/], cefiro: ['visita_tabitha', /colibrí de todos los colores/]};
		for (const m in DESDE) { const r = mira(DESDE[m][0], (DESDE[m][2] || 'antes').replace(': ', ':'), {}, 0), i = r.findIndex(x => DESDE[m][1].test(x[0])), k = r.findIndex(x => x[1] === m); cierto(i >= 0 && k >= i && k <= i + 6, m + ' sale antes de tiempo o muy tarde: ' + i + ', ' + k); }
		let vistos = new Set(); for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) for (let ele = 0; ele < 3; ele++) for (const vis of [{}, todas]) { const r = mira(e, s, vis, ele, ele ? {superados: ['umbra/molen', 'ferrum/talleres', 'ferrum/torre', 'hielo', 'fuego'], banderas: {ivo: ele > 1 ? 'con_maren' : 'perdido', carta_viento: 'si'}} : {}); r.forEach(x => { if (x[1]) vistos.add(x[1]); if (x[2] === 'ulu') eq(x[1], '', 'habla Ulu'); });
			const hay = m => r.some(x => x[1] === m), tras = (re, m) => { const i = r.findIndex(x => re.test(x[0])); return i >= 0 && r.slice(i).some(x => x[1] === m); };
			cierto(!hay('zenit'), e + ':' + s); cierto(e === 't1_c9_torre' && s === 'victoria' || r.every(x => !x[5] || x[4] === (e === 'cierre_t1' ? 'pluma' : '')), 'Ivo con la pluma, solo en la torre y en el cierre; con Zenit en la mano, solo en la torre: ' + e); if (/El cuervo.*candado/.test(r.map(x => x[0]).join(' ')) && e !== 't1_c9_torre') cierto(!r.some(x => x[3] === 'corax_sin_candado.webp'), 'el texto habla de su candado: ' + e + ':' + s); if (e === 't1_c6_hora_repetida') cierto(!hay('big_ben'), 'Big Ben llega tarde'); if (e === 't1_c8_trato' || e === 't1_c9_torre') cierto(!hay('trufa'), 'Trufa sale en el cierre'); if (e !== 't1_c5_candado' || s !== 'victoria') cierto(!hay('rastro'), 'Rastro, solo al soltarlo: ' + e + ':' + s);
			cierto(!tras(/Vamos, Rastro/, 'rastro') || r.find(x => /Vamos, Rastro/.test(x[0]))[1] === 'rastro' && !r.slice(r.findIndex(x => /Vamos, Rastro/.test(x[0])) + 1).some(x => x[1] === 'rastro')); cierto(!tras(/guante se le apaga de golpe/, 'pyra') && !tras(/se mete en el guante hasta la cola/, 'pyra') && !(e === 't1_c11_camino' && s !== 'antes' && hay('pyra')), 'Pyra, apagada: ' + e + ':' + s); cierto(!tras(/^Maren se sienta a su lado, en el suelo/, 'coco'), 'sin chiste no hay mono');
			if (e === 't1_c9_torre') { const baja = r.findIndex(x => /^Mili se ha bajado del oso/.test(x[0])), sube = s === 'victoria' ? 0 : r.findIndex(x => /a hombros de Remiendo/.test(x[0])); if (sube >= 0) cierto(!r.slice(sube, baja < 0 ? r.length : baja).some(x => x[1] === 'remiendo'), 'en la torre es gigante'); } }
		{ const r = mira('t1_c1_convocatoria', 'repetir', todas, 0, {superados: ['umbra/molen', 'umbra/faroles']}), i = r.findIndex(x => /^El oso se le cae/.test(x[0])), k = r.findIndex(x => /vuelve a ser de trapo/.test(x[0])); cierto(i > 0 && k > i && !r.slice(i, k).some(x => x[1] === 'remiendo'), 'en la transformación no sale el pequeño'); eq(r[k][1], 'remiendo'); }
		// en la torre: Corax suelta el candado en la frase que lo dice, y el retrato de Ivo solo lleva a Zenit mientras baja a su mano
		[[], ['ferrum/torre']].forEach(hechos => [0, 1].forEach(ele => { const r = mira('t1_c9_torre', 'victoria', todas, ele, {superados: ['umbra/molen'].concat(hechos), banderas: {ivo: 'equipo'}}), i = r.findIndex(x => /^Corax abre el pico/.test(x[0])), a = r.findIndex(x => /^El halcón da una vuelta/.test(x[0])), z = r.findIndex(x => /^Primero se apaga la cola/.test(x[0])); cierto(i > 0 && a > i && z > a, 'frases de la torre'); eq(r[i][3], 'corax_sin_candado.webp'); cierto(!r.slice(0, i).some(x => x[3] === 'corax_sin_candado.webp') && !r.slice(i).some(x => x[3] === 'corax.webp'), 'el candado'); const b = r.findIndex(x => /^Hacía mucho que no se posaba/.test(x[0])), pl = r.findIndex(x => /^En la mano de Ivo queda una pluma/.test(x[0])); cierto(b === a + 1 && pl > z, 'Zenit baja, se apaga y queda la pluma'); eq(r.map(x => x[5] ? x[4] : '-').slice(a), r.map((x, k) => !x[5] ? '-' : k >= b && k < z ? 'mano' : k >= pl ? 'pluma' : '').slice(a), 'retrato de Ivo'); cierto(!r.slice(0, a).some(x => x[4]), 'antes, el de siempre'); cierto(r.slice(z, pl).every(x => !x[5] && !x[1]), 'mientras Zenit se apaga no se ve a nadie'); cierto(!r.slice(r.findIndex(x => /^Esto es por mí/.test(x[0]))).some(x => x[5] === 'neutral' || x[5] === 'alegre'), 'no sonríe mientras confiesa ni mientras pierde a Zenit'); eq(r.find(x => /^Se va por la calle más oscura/.test(x[0]))[3], 'corax_sin_candado.webp'); }));
		const copa = h => mira('torneo_anuncio', 'ronda3', todas, 0, {superados: ['umbra/molen'].concat(h), banderas: {corvin: 'viaja'}}).map(x => x[3]).filter(x => /^corax/.test(x))[0]; cierto([undefined, 'corax_sin_candado.webp'].indexOf(copa(['ferrum/torre'])) >= 0 && copa([]) !== 'corax_sin_candado.webp', 'en otros lugares manda la partida');
		for (const e in G.ESCENAS) for (const s in G.ESCENAS[e].s) recorre(G.ESCENAS[e].s[s], o => { if (o.o === 'dibujo' && o.v) cierto((NU.MENTOR_DIBUJOS[o.q] || {})[o.v] || ((G.PERSONAJES_ARTE[o.q] || {}).v || {})[o.v], 'no existe ese dibujo: ' + o.q + ', ' + o.v); });
		for (const q in NU.MENTOR_DIBUJOS) for (const d in NU.MENTOR_DIBUJOS[q]) cierto(fs.existsSync('img/aventura/mentores/' + NU.MENTOR_DIBUJOS[q][d] + '.webp'), q + ' ' + d);
		{ const h = (e, d) => NU.htmlFigura('ivo_sarn', e, d), R = NU.reparto(G.ESCENAS.t1_c9_torre.s.victoria); cierto(/ivo_sarn-pluma_duda\.webp/.test(h('duda', 'pluma')) && /ivo_sarn-pluma_neutral\.webp/.test(h('enojo', 'pluma')) && /ivo_sarn_neutral\.webp/.test(h('neutral')) && /ivo_sarn-mano_tristeza\.webp" style="height:114%;max-width:102%;max-height:var\(--tope\)/.test(h('sorpresa', 'mano')), 'otros retratos'); cierto(['ivo_sarn-mano', 'ivo_sarn-pluma'].every(x => R.indexOf(x) >= 0), 'se cargan antes'); }
		// el ojo de Remiendo: colgando hasta que se lo cosen, sin verse mientras tanto
		const cose = ele => { const v = A.limpiar({}), O = []; v.superados = ['umbra/faroles']; v.banderas = {oso: 'busca'}; v.objetos = ['boton', 'hilo', 'aguja']; v.vistas = Object.assign({}, todas); const S = N.crear('t1_c1_convocatoria', 'repetir', v, {nodo: 'umbra/molen'}); let p, n = 0; NU.S = S; NU.mentor = ''; while (!S.fin && n++ < 99 && (p = N.avanzar(S))) { if (p.tipo === 'elige') { N.elegir(S, ele); continue; } if (p.tipo === 'di') { NU.mentor = NU.mentorDe(p); O.push([p.t, NU.mentor && NU.rutaMentor(NU.mentor).split('/').pop()]); } } return O; };
		[0, 1].forEach(ele => { const O = cose(ele), de = t => O.find(x => x[0].indexOf(t) === 0)[1]; eq([de('¡El botón!'), de(ele ? '¡Quedó chuecoso!' : 'No le duele.'), de('Remiendo mira a'), de('¿Jugamos? Remiendo')], ['remiendo.webp', '', 'remiendo_cosido.webp', 'remiendo_cosido.webp']); });
		const R = 'practica_novato_del_torneo', b = mira(R, 'antes', {[R + ':antes']: 5}, 0); cierto(b.some(x => x[1] === 'brizna')); vistos.add('brizna'); for (let k = 0; k < 5; k++) cierto(!mira(R, 'antes', {[R + ':antes']: k}, 0).some(x => x[1]), 'Brizna, sin salir de la olla');
		eq(Object.keys(D).map(q => D[q]).filter(m => !vistos.has(m)), [], 'nunca se ven');
	} finally { NU.S = viejo[0]; NU.mentor = viejo[1]; }
});

prueba('novela: el personaje aludido pone cara al oír la respuesta y nadie habla tapado por otro', () => {
	const S = {figuras: {i: {q: 'tesa', e: 'neutral'}, c: null, d: {q: 'otto', e: 'neutral'}}}, cara = (...e) => { S.figuras.i.e = 'neutral'; N.reaccion(S, {e}); return S.figuras.i.e; };
	eq([cara(['confianza', 'tesa', 1]), cara(['respeto', 'tesa', -1]), cara(['confianza', 'tesa', -2]), cara(['confianza', 'tesa', -1], ['respeto', 'tesa', 1]), cara(['bandera', 'x', 'si'])], ['alegre', 'duda', 'enojo', 'neutral', 'neutral']);
	eq(S.figuras.d.e, 'neutral', 'quien no va con él no cambia');
	const T = require('../tools/escenas.js'), op = l => T.tapados(l, {i: '', c: '', d: ''}, {}, []), entra = (q, p) => ({o: 'entra', q, p, e: 'neutral'}), di = q => ({o: 'di', q, t: 'x'});
	eq(op([entra('a', 'd'), entra('b', 'd'), di('a')]), [['a', 'b']]); eq(op([entra('a', 'd'), {o: 'sale', q: 'a'}, entra('b', 'd'), di('b')]), []); eq(op([entra('a', 'd'), entra('b', 'd'), entra('a', 'i'), di('a')]), [], 'vuelve a entrar');
	eq(T.construir(null).err, [], 'las escenas compilan');
	const di2 = [], mira = o => { if (!o || typeof o !== 'object') return; if (o.o === 'di') di2.push(o); for (const k in o) mira(o[k]); }; mira(G.ESCENAS); cierto(di2.filter(o => o.q === 'sombra').length >= 10 && di2.some(o => o.q === 'rugo'), '«???» y los nombres con comillas hablan');
	eq(di2.filter(o => !o.q && /^(\?\?\?|[^.:]{1,40} \([a-zñ]+\): )/.test(o.t)).map(o => o.t), [], 'un diálogo no sale como narración'); const mal2 = []; T.compilar('[título: x]\n=== antes\nNadie Conocido (alegre): hola\n¡Raro! (alegre): hola\n', 'x', T.contexto(), mal2, {}); cierto(mal2.length >= 2, 'el validador avisa');
});

prueba('volver al mapa tras haber jugado: la guía saluda, comenta el lugar y despide cada final, en todos los niveles', () => {
	const l = G.GUIA_LINEAS; for (const k of ['regreso', 'victoria', 'derrota', 'victoriaAprendiz', 'derrotaAprendiz']) cierto(l[k] && l[k].length >= 3 && l[k].every(x => typeof x === 'string' && x), 'faltan líneas: ' + k);
	for (const id of A.ids('')) cierto(l.lugares[id], 'sin comentario del lugar: ' + id);
	limpio(); contar('prologo', 'antes'); contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', npc: 'milo'}); A.alTerminar(resumen('umbra/molen', 'milo', 1)); contar('t1_c1_convocatoria', 'victoria', {nodo: 'umbra/molen', npc: 'milo'});
	cierto(U.abrir() && !NU.abierta() && l.regreso.indexOf(U.saludo) >= 0, 'saludo al volver'); cierto(els['av-panel'].innerHTML.indexOf('av-guia') > 0, 'se ve en la ficha'); U.cerrar(true);
	const vistos = {}; for (const q in G.NPCS) if (G.NPCS[q].rango) for (const g of [1, 0, -1]) { const h = G.FinPartida.htmlAventura(A.alTerminar(resumen('umbra/molen', q, g))); vistos[G.NPCS[q].rango] = 1; cierto(!/undefined|NaN/.test(h) && (!g || h.indexOf(G.GUIDE_NAME) > 0), q + ' ' + g); }
	eq(Object.keys(vistos).length, 6, 'todos los niveles');
});

prueba('partida real de Aventura: se mide y se apunta una sola vez; la guía y el rival hablan sin parar el juego', () => {
	limpio(); contar('prologo', 'antes'); contar('t1_c1_convocatoria', 'antes', {nodo: 'umbra/molen', npc: 'milo'}); cierto(A.jugar('umbra/molen'));
	const p = G.Progreso.partida; eq([p.lugar, p.rival], ['umbra/molen', 'milo']);
	const st = t.ev('state'); G.Progreso.alEventos([{type: 'place', owner: E.PLAYER}, {type: 'place', owner: E.OPPONENT}, {type: 'sacrifice', owner: E.PLAYER, exhume: true}], st); eq([p.turnos, p.exhumaciones], [1, 1]);
	const fin = Object.assign({}, st, {loser: E.OPPONENT, loseReason: 'triada'}); G.Progreso.alEventos([], fin); G.Progreso.alEventos([], fin); const v = A.leer(); eq([v.contadores.jugadas, v.contadores.ganadas, v.npcs.milo.v], [1, 1, 1]);
	const g = G.Globos; g.reiniciar(); g.empezada = true; eq([g.momento([{type: 'lines', owner: E.OPPONENT}]), g.momento([{type: 'lines', owner: E.PLAYER}]), g.momento([{type: 'capture', owner: E.OPPONENT}]), g.momento([{type: 'capture', owner: E.OPPONENT}, {type: 'capture', owner: E.OPPONENT}])], ['al_dominar_zona', 'al_recibir_dano', '', 'al_capturar']);
	G.enMenu = false; const viva = Object.assign({}, st, {phase: 'turn'}); g.alEventos([{type: 'lines', owner: E.OPPONENT}], viva); cierto(g.espera, 'espera'); g.tick(16, true); cierto(!g.visible, 'con animación, no'); g.tick(16, false); cierto(g.visible && /Mili/.test(els['globo-rival'].innerHTML), 'visible');
	g.alEventos([{type: 'lines', owner: E.OPPONENT}], viva); eq(g.espera, '', 'como mucho una cada dos turnos'); g.tick(5000, false); cierto(!g.visible, 'se va solo'); g.alternar(); cierto(!g.activos()); g.alternar();
});

prueba('dificultad (Yei, 31-dic-2026): la historia sube poco a poco, nadie obligatorio pasa de Guardián y un nivel más difícil nunca paga menos', () => {
	const ids = G.idsNivelesIA(), E = G.ECONOMIA, sube = t => ids.every((n, i) => t[n] > 0 && (!i || t[n] >= t[ids[i - 1]]));
	cierto(sube(E.victoria_base) && sube(E.derrota), 'pagos'); cierto(ids.slice(2).every(n => E.garantia[n] > 0) && !E.garantia.NOVATO && !E.garantia.INICIADO, 'garantías');
	const camino = [['milo', 'umbra/molen'], ['tam', 'umbra/faroles'], ['greta', 'umbra/molino_greta'], ['bram_kessel', 'umbra/cruce'], ['rhea_vorn', 'umbra/camino'], ['maren', 'agua'], ['tesa', 'ferrum/plaza'], ['cirel', 'ferrum/sotano'], ['hob_calder', 'ferrum/talleres'], ['corvin_dast', 'ferrum/torre']];
	eq(camino.map(([q, n]) => A.rangoEn(q, n)), ['NOVATO', 'INICIADO', 'INICIADO', 'INICIADO', 'APRENDIZ', 'APRENDIZ', 'APRENDIZ', 'GUARDIAN', 'APRENDIZ', 'GUARDIAN']);
	for (const q in G.NPCS) if (/HECHICERO|LEYENDA/.test(G.NPCS[q].rango)) cierto(q === 'varek' || q === 'encapuchado', q + ': solo un rival opcional y el duelo que se pierde a propósito');
});

prueba('economía: el premio baja al repetir rival y no baja con los invocadores de paso', () => {
	const X = G.Economia, r = resumen('a', 'b', 1), base = G.ECONOMIA.victoria_base.GUARDIAN; eq([0, 1, 3, 9].map(n => X.premio(r, 'GUARDIAN', n, false).total), [base * 3, base, Math.round(base * 0.5), Math.round(base * 0.25)]);
	eq(X.premio(r, 'GUARDIAN', 20, true).total, Math.round(base * 0.8)); eq(X.premio(Object.assign({}, r, {motivo: 'triada', vidaFinal: 20, exhumaciones: 0}), 'GUARDIAN', 1, false).estilo, 25, 'tope de estilo');
});

prueba('duelos: el riesgo se ve antes; la cartera nunca baja de cero; practicar no cuesta; el mismo duelo no se cobra dos veces; una mala racha no quita fama', () => {
	limpio(); let v = A.leer(); v.nudos = 12; v.npcs.brann = {v: 1}; A.guardar(v); const pena = G.ECONOMIA.derrota, X = G.Economia;
	eq([X.condiciones('milo', v).gana, X.condiciones('milo', v).primera, X.condiciones('milo', v).pierde], [60, true, pena.NOVATO]); cierto(/Si ganas/.test(U.htmlPanel('umbra/molen', v)) && /Si pierdes/.test(U.htmlPanel('umbra/molen', v)), 'ficha');
	const rico = A.vacio(); rico.nudos = 500;
	for (const q in G.NPCS) if (G.NPCS[q].rango) for (const s of [0, 3, 500]) { const w = Object.assign(A.vacio(), {nudos: s}); cierto(X.condiciones(q, w).pierde <= s, q); }
	let r = A.alTerminar(resumen('umbra/molen', 'milo', -1, {id: 'a'})); eq([r.premio.total, A.leer().nudos], [-5, 7]); eq(A.alTerminar(resumen('umbra/molen', 'milo', -1, {id: 'a'})), null); eq(A.leer().nudos, 7, 'dos veces');
	r = A.alTerminar(resumen('umbra/molen', 'novato_del_torneo', -1)); eq([r.premio.total, A.leer().nudos], [0, 7]);
	for (let i = 0; i < 30; i++) A.alTerminar(resumen('umbra/faroles', 'tam', -1)); v = A.leer(); eq(v.nudos, 0); r = A.alTerminar(resumen('umbra/faroles', 'tam', -1)); cierto(r.premio.perdonado > 0 && r.animo && /perdona/.test(G.FinPartida.html(r, '')) && /practica sin riesgo/.test(G.FinPartida.html(r, '')), 'bancarrota');
	v = A.leer(); eq(v.contadores.perdidas - v.contadores.perdonadas, 1, 'solo la primera cuenta para la fama'); eq(X.premio(resumen('a', 'b', 1), 'APRENDIZ', 99, false).total >= 1, true);
});

prueba('duelo con garantía: lo abre la fama; se aparta, se devuelve al ganar o empatar, se pierde una vez y nunca se queda en el aire', () => {
	const X = G.Economia, g = G.ECONOMIA.garantia.APRENDIZ, q = 'rhea_vorn', nodo = 'umbra/camino', base = G.ECONOMIA.victoria_base.APRENDIZ; eq(G.NPCS[q].rango, 'APRENDIZ');
	const pon = (nudos, ganadas) => { limpio(); const v = A.leer(); v.superados = ['umbra/molen', nodo]; v.vistas['prologo:antes'] = v.vistas['t1_c5_candado:antes'] = 1; v.nudos = nudos; v.contadores.ganadas = ganadas; v.npcs[q] = {v: 1}; A.guardar(v); return v; };
	let v = pon(100, 2); eq(X.profesional(q, v), false, 'sin fama'); cierto(!A.jugar(nodo, q, true) && A.leer().nudos === 100); v = pon(100, 8); eq([X.profesional(q, v), X.profesional('milo', v), X.profesional('paso_curioso', v)], [true, false, false]);
	cierto(U.acciones(nodo, v).some(a => a.k === 'garantia')); const h = U.htmlGarantia(q, v); cierto(/40.Cr apartadas/.test(h) && /Si pierdes/.test(h) && !/disabled|undefined|NaN/.test(h), h); cierto(/disabled/.test(U.htmlGarantia(q, pon(10, 8)))); eq(A.jugar(nodo, q, true), false, 'sin fondos');
	const duelo = (gana, id) => { pon(100, 8); cierto(A.jugar(nodo, q, true)); eq([A.leer().nudos, A.leer().apuesta.n], [100 - g, g]); return A.alTerminar(resumen(nodo, q, gana, {id})); };
	let r = duelo(1, 'g1'); eq([r.premio.total, A.leer().nudos, A.leer().apuesta, A.leer().npcs[q].p], [base * 2, 100 + base * 2, null, 1]); cierto(/y tu garantía/.test(G.FinPartida.html(r, '')));
	r = duelo(0, 'g2'); eq([r.premio.total, A.leer().nudos], [0, 100]); r = duelo(-1, 'g3'); eq([r.premio.total, A.leer().nudos], [-g, 100 - g]); A.alTerminar(resumen(nodo, q, -1, {id: 'g3'})); eq(A.leer().nudos, 100 - g, 'una vez');
	pon(100, 8); A.jugar(nodo, q, true); cierto(A.jugar(nodo, q, false)); eq([A.leer().nudos, A.leer().apuesta], [100, null], 'a medias: se devuelve'); A.jugar(nodo, q, true); G.Titulo.mostrar(); U.abrir(); eq(A.leer().nudos, 100); NU.cerrar(); U.cerrar(true);
	eq(A.limpiar({formato: 2, apuesta: {nodo: 'zz', npc: q, n: 5}}).apuesta, null);
});

prueba('viajes: se pagan una vez, volver es gratis y la historia principal solo pide el pasaje a Ferrum, que se paga con lo ganado hasta entonces', () => {
	limpio(); let v = A.leer(); const X = G.Economia, pago = Object.keys(G.ECONOMIA.viajes); v.superados = ['umbra/camino', 'agua']; v.vistas['prologo:antes'] = 1; v.nudos = 50; A.guardar(v);
	eq(U.acciones('viento', v).map(a => [a.k, !!a.no]), [['viajar', true]]); cierto(/Te faltan 10.Cr/.test(U.htmlPanel('viento', v)) && /una sola vez/.test(U.htmlPanel('viento', v))); eq([A.jugar('viento'), X.viajar('viento', v), v.nudos], [false, false, 50]);
	v.nudos = 70; eq([X.viajar('viento', v), v.nudos, X.viaje('viento', v), X.viajar('viento', v), v.nudos], [true, 10, 0, false, 10]); A.guardar(v); eq([A.leer().viajes, U.acciones('viento', A.leer())[0].k], [['viento'], 'historia']);
	const viejo = A.vacio(); viejo.superados = ['viento']; eq(X.viaje('viento', viejo), 0, 'quien ya había ido no paga'); viejo.superados = []; viejo.previos = ['viento']; eq(X.viaje('viento', viejo), 0, 'tampoco en una nueva travesía');
	limpio(); const fin = temporadaGratis(pago); cierto(A.temporada(fin), 'temporada con un solo pasaje'); eq(fin.viajes, ['rayo']);
});

prueba('trabajo de recuperación: solo sin blanca, paga lo suyo acertando o no, y se vuelve a preguntar', () => {
	limpio(); const X = G.Economia, n = G.ECONOMIA.recuperacion; let v = A.leer(); v.nudos = 0; cierto(X.hayTrabajo('edda_krell', v) && !X.hayTrabajo('nell', v), 'Nell ya no da trabajo (Yei, 31-dic-2026)'); v.nudos = n.con_menos_de; cierto(!X.hayTrabajo('edda_krell', v));
	for (const [q, nodo] of [['edda_krell', 'ferrum/plaza']]) for (let i = 0; i < 6; i++) { v = A.leer(); v.nudos = 0; A.guardar(v); let pregunta = 0; contar('trabajo_' + q, 'antes', {nodo, npc: q}, () => { pregunta++; return i % 2; }); eq([A.leer().nudos, pregunta], [n.trabajo, 1], q + i); cierto(!Object.keys(A.leer().elecciones).some(x => /^trabajo/.test(x))); }
});

prueba('Bardin: la nota de la silla sale una sola vez, al superar el segundo de los dos (fuego o hielo), o al volver si faltaba', () => {
	const NOTA = '«Salí a buscarte, muchacho. Esta vez me toca a mí llegar tarde».', ganados = l => { const v = A.limpiar({}); v.superados = l.slice(); return v; };
	const ver = (escena, seccion, nodo, v) => { const S = G.Novela.crear(escena, seccion, v, {nodo, npc: nodo === 'fuego' ? 'brann' : 'vesna'}); const l = []; let p, n = 0; while ((p = G.Novela.avanzar(S)).tipo !== 'fin' && n++ < 300) { if (p.tipo === 'di') l.push(p.t); if (p.tipo === 'elige') G.Novela.elegir(S, 0); } v.banderas = S.v.banderas; return l.filter(x => x === NOTA).length; };
	eq(G.NPCS.brann.nombre, 'Bardin');
	eq(ver('m_fuego', 'victoria', 'fuego', ganados([])), 0, 'sin el hielo no hay nota');
	let v = ganados(['hielo']); eq(ver('m_fuego', 'victoria', 'fuego', v), 1); eq(v.banderas.silla_nota, 'si'); v.superados.push('fuego'); eq(ver('m_fuego', 'repetir', 'fuego', v), 0, 'no se repite');
	eq(ver('m_hielo', 'victoria', 'hielo', ganados(['fuego'])), 1, 'también si el segundo es el hielo');
	v = ganados(['fuego', 'hielo']); eq(ver('m_fuego', 'repetir', 'fuego', v), 1, 'quien ya había ganado a los dos la ve al volver'); eq(ver('m_fuego', 'repetir', 'fuego', v), 0);
});

prueba('modo libre (Versus, dos jugadores, red): ni coronas, ni personajes, ni recorrido', () => {
	const modo = G.modo, terminar = vida => { const s = E.createGame(Object.assign({}, G, {catalog: G.CARTAS, seed: 5})); G.Progreso.empezar('GUARDIAN', s); s.loser = vida < 0 ? E.PLAYER : E.OPPONENT; s.loseReason = 'rendicion'; return G.Progreso.alEventos([], s); };
	limpio(); let v = A.leer(); v.nudos = 77; A.guardar(v); const antes = JSON.stringify(A.leer());
	A.salir(); eq(G.Globos.aplica(), false);
	for (const m of ['cpu', 'local', 'red']) for (const gana of [1, -1]) { G.modo = m; const r = terminar(gana); cierto(m !== 'cpu' || (r && r.ganador === gana), 'la partida libre sí termina'); eq(!!(r && (r.premio || r.lugar)), false, m); eq(JSON.stringify(A.leer()), antes, m); if (r) cierto(!/ Cr\b|corona/.test(G.FinPartida.html(r, '')), 'pantalla de fin'); }
	G.modo = modo;
});

console.log('Aventura: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
