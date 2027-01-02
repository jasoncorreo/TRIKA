// Banco de pruebas (js/juego/banco.js, js/interfaz/banco_ui.js; Yei, 1-ene-2027): los datos de prueba nunca tocan la partida de verdad, y cada herramienta deja lo que promete.
// Uso: node test/prueba_banco.js
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..'), t = require('./entorno.js')(RAIZ), G = t.global('Game'), A = G.Aventura, B = G.Banco, U = G.BancoUI;
let ok = 0, mal = 0, al = {}, tope = Infinity;
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); };
const cierto = (x, m) => { if (!x) throw new Error(m || 'falso'); };
G.__ls = {getItem: k => (k in al ? al[k] : null), setItem: (k, v) => { if (String(v).length > tope) throw new Error('lleno'); al[k] = String(v); }, removeItem: k => { delete al[k]; }};
t.global('window.localStorage = Game.__ls');
/** Cada prueba empieza en el menú, con una partida de verdad a medias. */
const DE_VERDAD = () => { const v = A.vacio(); v.nudos = 37; v.superados = ['umbra/molen']; v.contadores.ganadas = 1; A.guardar(v); al['trika.mazos'] = '[1]'; al['trika.bonos'] = '{}'; al['trika.progreso'] = JSON.stringify({victorias: {NOVATO: 2}}); };
const prueba = (n, f) => { try { al = {}; tope = Infinity; G.enMenu = true; B.auto = false; B.mesaPuesta = false; DE_VERDAD(); f(); ok++; } catch (e) { mal++; console.log('FALLA: ' + n + '\n   ' + e.stack.split('\n').slice(0, 4).join('\n   ')); } };
/** Lo guardado, sin el último modo elegido ni el orden de la música, que cambian con cualquier partida. */
const foto = () => JSON.stringify(Object.keys(al).filter(k => k !== 'trika.modo' && k !== 'trika.musica').sort().map(k => [k, al[k]]));
const sano = (n, h) => { const m = /undefined|NaN|\[object|null</.exec(h); cierto(!m, n + ': ' + (m && h.slice(Math.max(0, m.index - 60), m.index + 30))); return h; };
const TODAS = [['coronas', () => B.coronas(B.TODO_EL_DINERO)], ['album', () => B.album()], ['premios', () => B.premios()], ['conocer', () => B.conocerTodos()], ['lecciones', () => B.lecciones()], ['mapa', () => B.mapa()], ['saltar', () => B.saltar(5, 'abierta')], ['evento', () => B.evento('ronda0')], ['victorias', () => B.victorias(3)], ['historia', () => B.reiniciar(true)], ['todo', () => B.reiniciar(false)]];

prueba('datos de prueba: se hacen encima de una copia y «Volver a mi partida» lo deja todo exactamente igual', () => {
	const antes = foto(); cierto(!B.activo());
	for (const [n, f] of TODAS) {
		cierto(f(), n); cierto(B.activo(), n + ' activa los datos de prueba');
		eq([al['trika.mazos'], al['trika.bonos']], [n === 'todo' ? undefined : '[1]', '{}'], n + ': los bonos, nunca; los mazos, solo al empezar de cero');
		if (n === 'mapa') { B.volver(); eq(foto(), antes, n); cierto(!B.activo()); }
	}
	B.volver(); eq(foto(), antes); eq(A.leer().nudos, 37);
	B.coronas(5); const c = JSON.parse(al[B.CLAVE]); delete c.c['trika.mazos']; al[B.CLAVE] = JSON.stringify(c); B.volver(); eq(foto(), antes, 'una copia de antes, sin los mazos, no los borra');
});
prueba('sin sitio para la copia no se cambia nada', () => {
	const antes = foto(); tope = 300;
	for (const [n, f] of TODAS) { f(); eq(foto(), antes, n); } cierto(!B.activo());
});
prueba('dinero, victorias, niveles y reinicios', () => {
	B.coronas(100, true); eq(A.leer().nudos, 137); B.coronas(0); eq(A.leer().nudos, 0); B.coronas(B.TODO_EL_DINERO); eq(A.leer().nudos, B.TODO_EL_DINERO);
	const n = A.leer().contadores.ganadas; B.victorias(4); eq(A.leer().contadores.ganadas, n + 4);
	B.album(); B.reiniciar(true); eq([A.leer().nudos, A.leer().superados], [0, []]); cierto(Object.keys(G.Album.leer().cartas).length > 1000, 'solo la Historia: el Álbum sigue');
	B.reiniciar(false); cierto(Object.keys(G.Album.leer().cartas).length < 100, 'todo: también el Álbum'); eq(G.Progreso.desbloqueado('INICIADO', G.Progreso.leer()), false);
});
prueba('Álbum: todas las que se pueden nombrar, con sitio, y ninguna de las reservadas', () => {
	B.album(); const d = G.Album.leer(), por = {}; G.CARTAS.forEach(c => { por[c.id] = c; });
	const faltan = G.CARTAS.filter(c => G.cartaDisponible(c.id) && c.rarity <= G.RAREZA_VISIBLE && !d.cartas[c.id]); eq(faltan.length, 0);
	eq(Object.keys(d.cartas).filter(id => por[id].rarity > G.RAREZA_VISIBLE).length, 0); cierto(G.Album.espacio().libres >= 0);
});
prueba('mapa: todos los lugares se pueden pisar', () => {
	B.mapa(); const v = A.leer(); eq(A.todos().filter(id => ['abierto', 'superado'].indexOf(A.estado(id, v)) < 0), []); eq(A.todos().filter(id => G.Atlas.conocimiento(id, v) !== 'descubierto'), []);
});
prueba('saltar a cada capítulo, con las dos manos: su lugar queda abierto y sin nada pendiente', () => {
	for (const mano of ['abierta', 'cerrada']) for (const c of B.capitulos()) {
		const r = B.saltar(c.n, mano), v = A.leer(); eq(A.estado(r, v), 'abierto', c.n + ' ' + mano); cierto(c.ids ? c.ids.indexOf(r) >= 0 : r === c.id || A.nodo(r).capitulo === c.n, 'capítulo ' + c.n + ': ' + r);
		cierto(!A.escenaPendiente(v), 'escena pendiente en ' + c.n); cierto(v.nudos >= 0); if (c.n > 9) eq(v.mano, mano);
	}
	B.saltar(99, 'abierta'); cierto(A.temporada(A.leer()), 'temporada terminada');
});
prueba('eventos: cada uno deja su lugar listo para entrar, desde cero y después de otro', () => {
	const ids = [].concat(...B.eventos().map(g => g[1].map(e => e.id))); eq(ids.length, new Set(ids).size);
	for (const sigue of [false, true]) for (const id of ids) {
		if (!sigue) { B.volver(); al = {}; DE_VERDAD(); }
		const r = B.evento(id), v = A.leer(); cierto(r && A.nodo(r.nodo), id); cierto(['abierto', 'superado'].indexOf(A.estado(r.nodo, v)) >= 0, id + ': ' + A.estado(r.nodo, v)); eq(G.Atlas.conocimiento(r.nodo, v), 'descubierto', id);
	}
	for (const [id, s] of [['embaucador', 'embaucador'], ['veredicto_fuera', 'torneo_anuncio'], ['veredicto_campeon', 'torneo_anuncio'], ['cierre', 'cierre_t1']]) { B.evento(id); eq(A.escenaPendiente(A.leer()).escena, s, id); }
	eq(B.evento('no_existe'), null);
	B.evento('bienvenida'); eq(A.escenaPendiente(A.leer()).escena, 'prologo');
	B.evento('bienvenida'); for (const id of ['moxy', 'gemelas', 'quincy', 'celia', 'tabitha']) cierto(B.evento(id), id + ', con los demás visitantes ya en el mapa');
	B.evento('revision'); { const v = A.leer(), r = G.Costura.revisar(v); eq(['variedad', 'ojo', 'niveles'].filter(m => !v.medallas[m]), [], 'medallas de la revisión'); cierto(r.recuento.total > 300); }
});
prueba('lo nuevo: cada botón lleva a algo que existe', () => {
	const esc = [].concat(...B.escenas().map(g => g[1])), ev = [].concat(...B.eventos().map(g => g[1].map(e => e.id))), N = B.novedades(); U.seccion = 'arte'; U.abiertas = {}; const arte = U.htmlPantalla(A.leer());
	const ver = {evento: x => ev.indexOf(x) >= 0, escena: x => { const p = x.split('|'); return esc.indexOf(p[0]) >= 0 && !!G.ESCENAS[p[0]].s[p[1]]; }, persona: x => !!G.NPCS[x], galeria: x => arte.indexOf('data-x="a:' + x + '"') >= 0, abrir: x => ['album', 'premios', 'mapa', 'mazos'].indexOf(x) >= 0, premios: x => x === '', seccion: x => U.SECCIONES.some(s => s[0] === x),
		tienda: x => !!G.NPCS[x].tienda, vehiculo: x => !!G.BAZAR.billetes[x], sonido: x => [1, 2].every(n => typeof G.Sound[x + '_' + n] === 'object')};
	cierto(N.length); for (const g of N) for (const b of g[2]) cierto(ver[b[0]] && ver[b[0]](b[1]), g[0] + ': ' + b.slice(0, 3).join(' · '));
});
prueba('duelos: los 66 rivales se pueden jugar en el nivel elegido, sin guardar nada', () => {
	t.sb.window.confirm = () => true; const antes = foto(), l = [].concat(...B.rivales().map(g => g[1]));
	eq(l.slice().sort(), Object.keys(G.NPCS).filter(q => G.NPCS[q].rango).sort());
	for (const q of l) { cierto(A.nodo(B.lugarDe(q)), q + ' sin lugar'); cierto(A.mazoDe(G.NPCS[q]).length >= 33 || q === 'doxy', q + ' sin mazo'); }
	for (const q of ['greta', 'isaura_cobre', 'rugo', 'paso_caminante'].filter(x => G.NPCS[x])) {
		cierto(B.duelo(q, {nivel: 'NOVATO'}), q); eq([A.rival, A.nivel(), G.Trama.prueba, !!G.Historial.actual, B.enPartida()], [q, 'NOVATO', true, false, true], q); B.duelo(q); eq(A.nivel(), A.rangoEn(q, B.lugarDe(q)), q + ' en su nivel');
	}
	for (const e of B.ESPECIALES) { cierto(B.duelo(e[3], {modo: e[4]}), e[0]); eq([A.rival, G.Trama.modo], [e[3], e[4]], e[0]); }
	eq(B.duelo('ulu'), false); eq(foto(), antes, 'no guarda nada');
});
const subasta = () => t.ev('state.phase === "auction" && Engine.apply(state, {type: "auction", player: [], opponent: []})');
prueba('«Ganar ahora» y «Perder ahora» acaban el duelo; fuera de una prueba no hacen nada', () => {
	t.sb.window.confirm = () => true; const antes = foto();
	for (const gana of [true, false]) { B.duelo('greta'); subasta(); t.ev('init = true'); eq(G.instance.terminarYa(gana), true); eq([t.ev('isGameOver()'), Math.sign(t.ev('getWinner()'))], [true, gana ? 1 : -1]); eq(G.instance.terminarYa(gana), false, 'ya terminada'); }
	eq(foto(), antes); G.Trama.preparar(''); A.salir(); G.aplicarModo('cpu'); G.instance.nuevaPartida(); eq([B.enPartida(), G.instance.terminarYa(true)], [false, false], 'una partida normal');
});
prueba('la IA juega sola por la persona: el duelo avanza y nadie toca nada', () => {
	t.sb.window.confirm = () => true; B.duelo('greta', {nivel: 'NOVATO', ver: true}); G.enMenu = false; cierto(B.auto);
	let n = 0; while (n++ < 6000 && t.ev('state.phase') === 'auction') G.instance.update(50); cierto(t.ev('state.phase') !== 'auction', 'pujó');
	while (n++ < 20000 && t.ev('state.player.turns') < 3 && !t.ev('isGameOver()')) G.instance.update(50); cierto(t.ev('state.player.turns') >= 3 || t.ev('isGameOver()'), 'turnos: ' + t.ev('state.player.turns'));
});
prueba('mesa de efectos: todos se ven sobre el tablero lleno y la partida no se juega', () => {
	t.sb.window.confirm = () => true; const antes = foto(); cierto(B.mesa()); eq([B.mesaPuesta, t.ev('init'), t.ev('state.phase') === 'auction', t.ev('canAct()'), t.ev('state.board.filter(Boolean).length')], [true, true, false, false, 16]);
	const ids = [].concat(...B.efectos().map(g => g[1].map(x => x[0]))); cierto(ids.length > 25);
	for (const id of ids) { cierto(G.instance.efectoDeMesa(id), id); for (let i = 0; i < 12; i++) { G.instance.update(60); G.instance.draw(); } eq(t.ev('isGameOver()'), false, id); }
	eq(G.Trama.prueba, true); eq(foto(), antes, 'no guarda nada'); G.BancoUI.recoger(); eq([B.mesaPuesta, G.instance.efectoDeMesa('captura')], [false, false]);
});
prueba('escenas: están todas, cada una se cuenta como la primera vez y no se guarda', () => {
	const l = [].concat(...B.escenas().map(g => g[1])); eq(l.slice().sort(), Object.keys(G.ESCENAS).sort());
	for (const e of l) for (const s of Object.keys(G.ESCENAS[e].s)) for (const mano of ['abierta', 'cerrada', '']) { const v = B.guion(mano), S = G.Novela.crear(e, s, v, {escena: e, sec: s, nodo: B.lugarDeEscena(e), repaso: true, v}); cierto(S.prueba && S.repaso, e); let n = 0, p; while ((p = G.Novela.avanzar ? G.Novela.avanzar(S) : null) && p.tipo !== 'fin' && n++ < 3) ; sano(e + ':' + s, B.tituloSeccion(s)); }
	cierto(B.dondeHabla('greta').length > 1); B.dondeHabla('greta').forEach(x => cierto(G.ESCENAS[x.e].s[x.s], x.e));
});
prueba('pantalla: todas las secciones y fichas, sin huecos ni nombres reservados', () => {
	G.Clave.abierta = true; let todo = '';
	for (const con of [false, true]) { if (con) { B.premios(); B.album(); } for (const [id] of U.SECCIONES) { U.seccion = id; U.quien = ''; U.abiertas = {}; const h = U.htmlPantalla(A.leer()); (h.match(/data-bp="lista" data-x="([^"]+)"/g) || []).forEach(m => { U.abiertas[m.match(/data-x="([^"]+)"/)[1]] = true; }); todo += sano(id, U.htmlPantalla(A.leer())); } }
	U.seccion = 'personajes'; for (const q in G.NPCS) { U.quien = q; todo += sano(q, U.htmlPantalla(A.leer())); } U.quien = '';
	cierto(!/h[ií]per ?rar|legendari/i.test(todo), 'rarezas reservadas');
	const faltan = Array.from(new Set(todo.match(/(src|data-x)="(img|sounds)\/[^"]+/g).map(x => decodeURIComponent(x.replace(/^.*?="/, ''))))).filter(r => !fs.existsSync(path.join(RAIZ, r))); eq(faltan, [], 'archivos');
});
prueba('sin la contraseña no se abre', () => {
	const ids = {}, base = t.sb.document.getElementById; t.sb.document.getElementById = id => ids[id] || (ids[id] = Object.assign(base(id) || {}, {hidden: true, focus() {}, select() {}, value: '', textContent: '', setAttribute() {}, getAttribute: () => null}));
	B.abierto = false; G.Clave.abierta = false; eq([U.abrir(), G.Clave.visible(), U.abierto()], [false, true, false]); eq(G.Clave.probar('0000'), false); cierto(!U.abierto()); G.Clave.probar('1983'); cierto(U.abierto(), 'con ella, sí'); U.cerrar(); cierto(!U.abierto()); t.sb.document.getElementById = base;
});
console.log('Banco de pruebas: ' + ok + ' OK' + (mal ? ', ' + mal + ' FALLAS' : '')); process.exit(mal ? 1 : 0);
