// Torneo de 16 del Coliseo (js/juego/torneo.js, js/interfaz/torneo_ui.js). Uso: node test/prueba_torneo.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), E = t.global('Engine'), almacen = {}, els = {};
const A = G.Aventura, X = G.Actividades, T = G.Torneo, U = G.MapaUI, W = G.TorneoUI, ID = 'ferrum/coliseo', cfg = T.de(ID), eco = X.de(ID);
t.sb.document.getElementById = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const base = mas => { for (const k in almacen) delete almacen[k]; A.salir(); const v = Object.assign(A.vacio(), {superados: ['umbra/molen', 'umbra/faroles', 'umbra/molino_greta', 'umbra/cruce', 'umbra/camino', 'ferrum/plaza', 'ferrum/sotano'], hitos: ['rumbo_a_ferrum'], nudos: 200}, mas); v.superados.concat('prologo').forEach(x => { const n = A.nodo(x); v.vistas[(n ? n.escena : x) + ':antes'] = 1; }); if (!mas || !mas.contadores) v.contadores.ganadas = 40; A.guardar(v); return A.leer(); };
let serie = 0;
const juega = g => { cierto(A.jugar(ID), 'jugar'); return A.alTerminar({nodo: ID, npc: A.rival, ganador: g, motivo: 'vida', turnosPropios: 14, vidaFinal: 6, exhumaciones: 1, id: 't' + (++serie)}); };
const abona = pat => { const v = A.leer(), si = X.inscribir(ID, v, pat); A.guardar(v); return si; };
const limpia = v => A.limpiar(JSON.parse(JSON.stringify(v)));
const texto = h => h.replace(/<[^>]+>/g, ' ');

prueba('cuadro: 16 distintos, quien juega el 1 y la campeona la 16; 15 duelos; solo se cruzan en la final; misma semilla, mismo cuadro', () => {
	const vistos = {}; let final = 0;
	for (let i = 1; i <= 400; i++) {
		const s = i * 5000011 % T.MAXIMO + 1, c = T.cuadro(ID, s), uno = c[0].reduce((l, d) => l.concat(d.a, d.b), []);
		eq(uno.length, 16); eq(new Set(uno).size, 16); eq([uno[0], uno[15]], [T.YO, cfg.campeona]); eq(uno.slice(1, 15).sort(), cfg.inscritos.slice().sort());
		eq(c.map(r => r.length), [8, 4, 2, 1]); eq(c.reduce((n, r) => n + r.length, 0), 15);
		eq([c[3][0].a, c[3][0].b, c[3][0].g], [T.YO, cfg.campeona, -1], 'final');
		for (let e = 0; e < 3; e++) { c[e].forEach((d, k) => { const p = d.g ? d.b : d.a, sig = c[e + 1][k >> 1]; eq(k % 2 ? sig.b : sig.a, p, 'quien gana pasa'); cierto(d.m >= 0 && d.m < cfg.gana, 'marcador'); }); eq([c[e][0].g, c[e][c[e].length - 1].g], [0, 1], 'los dos lados garantizados'); }
		eq(T.cuadro(ID, s), c); vistos[uno[1]] = (vistos[uno[1]] || 0) + 1; if (c[2][0].b === 'alistair') final++;
	}
	eq(Object.keys(vistos).length, 14, 'cualquiera puede tocar en octavos'); cierto(Math.max(...Object.values(vistos)) < 60, 'sorteo parejo: ' + JSON.stringify(vistos)); cierto(final > 20, 'los fuertes llegan más lejos: ' + final);
});

prueba('al acabar un duelo de la Copa se ve la cara del rival: la de derrota si la tiene, alegre si gana; fuera de la Copa, no', () => {
	const cara = (npc, g, mas) => { base(); const r = Object.assign({ganador: g, lugar: ID, npc, hazanas: [], cartas: [], abre: [], medallas: [], actividad: {torneo: {w: 1, l: 0, ronda: 0}, ronda: 1, rondas: 4}}, mas), h = G.FinPartida.htmlAventura(r); eq(h.split('<div').length, h.split('</div').length, 'etiquetas cerradas'); return ((/class="fin-cara"><img src="[^"]*\/([a-z_]+)\.webp"/.exec(h)) || [])[1] || ''; };
	eq([cara('sparky', 1), cara('sparky', -1), cara('sparky', 0)], ['sparky_tristeza', 'sparky_alegre', 'sparky_neutral']);
	eq([cara('rugo', 1), cara('rugo', -1), cara('isaura_cobre', 1)], ['rugo_tristeza', 'rugo_alegre', 'isaura_cobre_tristeza']);
	cfg.inscritos.concat(cfg.campeona).forEach(q => eq(cara(q, 1), q + '_tristeza', 'todos tienen cara de derrota'));
	cfg.inscritos.concat(cfg.campeona).forEach(q => [1, 0, -1].forEach(g => cierto(fs.existsSync(path.join(raiz, 'img/aventura/personajes', cara(q, g) + '.webp')), q + ' ' + g)));
	eq([cara('sparky', 1, {actividad: null}), cara('sparky', 1, {prueba: true}), cara('sparky', 1, {repite: true})], ['', '', '']);
});

prueba('rondas al mejor de tres: el marcador se guarda, el empate repite, se puede descansar y el rival no cambia', () => {
	base(); cierto(abona()); let v = A.leer(); const s = v.actividad.s, r1 = X.rivalDe(ID, v); cierto(cfg.inscritos.indexOf(r1) >= 0); eq([v.nudos, v.actividad.w, v.actividad.l], [140, 0, 0]);
	let r = juega(1); eq([r.npc, r.premio.total, r.actividad.torneo.w, r.actividad.torneo.l, r.actividad.torneo.pasa, r.actividad.perdida, r.escena], [r1, 0, 1, 0, false, false, false]); cierto(/vas 1 a 0/.test(G.FinPartida.html(r, '')) && /data-fin="siguiente"/.test(G.FinPartida.html(r, '')) && !/revancha/.test(G.FinPartida.html(r, '')));
	r = juega(0); eq([r.actividad.torneo.w, r.actividad.torneo.l], [1, 0], 'empate'); cierto(/se repite/.test(G.FinPartida.html(r, '')));
	r = juega(-1); eq([r.actividad.torneo.w, r.actividad.torneo.l, r.actividad.torneo.fuera], [1, 1, false]); v = A.leer(); eq([X.rivalDe(ID, v), v.actividad.s, v.actividad.e], [r1, s, 0]); eq(limpia(v).actividad, v.actividad, 'se guarda igual');
	r = juega(1); const r2 = T.cuadro(ID, s)[1][0].b; eq([r.actividad.torneo.pasa, r.actividad.torneo.siguiente, A.leer().actividad.e, A.leer().actividad.w, X.rivalDe(ID, A.leer())], [true, r2, 1, 0, r2]); cierto(texto(G.FinPartida.html(r, '')).indexOf(G.NPCS[r2].nombre) > 0 && !/data-fin="siguiente"/.test(G.FinPartida.html(r, '')));
});

prueba('ganar la Copa: ocho partidas, un premio, trofeo, título y la carta, una sola vez; la siguiente sortea otro cuadro y paga menos', () => {
	base(); abona(); const s = A.leer().actividad.s; let r; for (let i = 0; i < 8; i++) { r = juega(1); eq(r.actividad.fin, i === 7, 'partida ' + i); }
	eq([r.npc, r.actividad.total, A.leer().nudos, A.leer().actividad, A.leer().copa.s], [cfg.campeona, eco.premio, 140 + eco.premio, null, 0]); eq(r.piezas.map(p => p.id), ['copa']); eq(r.titulo, eco.titulo); eq(r.cartas.filter(c => c.id === cfg.carta).length, 1, 'la carta'); cierto(A.hecho(ID, A.leer())); cierto(/Ganas la Copa/.test(G.FinPartida.html(r, '')));
	const c = G.CARTAS[cfg.carta - 1]; eq([c.rarity, G.cartaDisponible(c.id), !!c.mazo, G.Economia.seVende(c), G.Bazar.libres(5).indexOf(c.id)], [5, true, false, false, -1], 'Muy rara, con dibujo y sin otra salida');
	eq(X.falta(ID, A.leer()), '', 'ganar no hace esperar'); abona(); cierto(A.leer().actividad.s !== s, 'otro sorteo'); for (let i = 0; i < 8; i++) r = juega(1); eq([r.actividad.total, r.piezas.length, r.cartas.filter(x => x.id === cfg.carta).length], [eco.repetir, 0, 0]);
});

prueba('perder una ronda deja fuera, sin más coste, y hay que ganar duelos en otro sitio y pagar otra vez', () => {
	base(); abona(); const s = A.leer().actividad.s; juega(-1); let r = juega(-1); eq([r.actividad.perdida, r.actividad.torneo.fuera, A.leer().actividad, A.leer().nudos], [true, true, null, 140]); cierto(/Quedas fuera en octavos de final/.test(G.FinPartida.html(r, '')));
	let v = A.leer(); eq(T.espera(v), cfg.espera); cierto(/ganes 5 duelos más/.test(X.falta(ID, v)) && !X.inscribir(ID, v) && !X.inscribir(ID, v, true)); eq(U.acciones(ID, v).filter(a => /inscribir|patrocinio/.test(a.k)), []);
	for (let i = 0; i < cfg.espera; i++) A.alTerminar({nodo: 'umbra/molen', npc: 'milo', ganador: 1, motivo: 'vida', turnosPropios: 14, vidaFinal: 6, exhumaciones: 1, id: 'm' + i});
	v = A.leer(); eq(X.falta(ID, v), ''); const n = v.nudos; cierto(abona()); eq(A.leer().nudos, n - eco.precio); cierto(A.leer().actividad.s !== s, 'cuadro nuevo');
});

prueba('cancelar devuelve el pase y no sirve para elegir rivales; el patrocinio paga la mitad', () => {
	base(); abona(); const s = A.leer().actividad.s, v = A.leer(); cierto(X.cancelar(v)); A.guardar(v); eq(A.leer().nudos, 200); abona(); eq(A.leer().actividad.s, s, 'mismo cuadro'); juega(1); eq(X.cancelar(A.leer()), false);
	base({nudos: 0}); cierto(abona(true)); let r; for (let i = 0; i < 8; i++) r = juega(1); eq([r.actividad.total, A.leer().nudos], [eco.premio / 2, eco.premio / 2]);
});

prueba('una Copa a medias de la versión anterior no pierde el pase; un guardado dañado no rompe nada', () => {
	const v = base(); v.actividad = {nodo: ID, e: 2, pago: 60, pat: 0, jug: 1}; v.nudos = 10; const w = limpia(v); eq([w.actividad.e, w.actividad.pago, w.actividad.jug, w.actividad.w, w.actividad.l], [0, 60, 0, 0, 0]); cierto(w.actividad.s > 0); eq(limpia(v), w, 'siempre el mismo'); eq(limpia(w), w); cierto(X.cancelar(w)); eq(w.nudos, 70, 'recupera el pase');
	for (const mal of [{s: -3}, {s: 1.5}, {s: 'x'}, {s: 9, w: 7, l: -1}, {s: 9, e: 4}, {s: 9, e: 99}, {s: 1e12}]) { const x = limpia(Object.assign({}, v, {actividad: Object.assign({nodo: ID, e: 0, pago: 60, pat: 0, jug: 0}, mal), copa: {s: 'a', hasta: 1e9}})); if (x.actividad) { cierto(G.NPCS[X.rivalDe(ID, x)]); cierto(x.actividad.w < cfg.gana && x.actividad.l < cfg.gana); W.htmlCuadro(x); } eq(x.copa.s, 0); cierto(T.espera(x) <= 50); }
	const z = base(); z.vistas['cierre_t1:antes'] = 1; X.inscribir(ID, z); cierto(A.nuevaTravesia(z)); eq([z.actividad, z.nudos], [null, 200]);
});

prueba('pantalla: ficha y cuadro sin adelantar resultados, con caras o iniciales', () => {
	let v = base(); let h = U.htmlActividad(ID, v); cierto(/al mejor|gana 2 partidas/.test(h) && /Muy rara/.test(h) && /600/.test(h) && !/undefined|NaN/.test(h)); cierto(/sorteo se hace/.test(W.htmlCuadro(v)));
	abona(); v = A.leer(); const c = T.cuadro(ID, v.actividad.s); h = W.htmlCuadro(v); cierto(!/undefined|NaN/.test(h)); eq((h.match(/tn-duelo/g) || []).length, 15); eq((h.match(/Por decidir/g) || []).length, 13, 'lo que falta, sin decidir'); eq((h.match(/ gana/g) || []).length, 0);
	eq(U.acciones(ID, v).map(a => a.k).slice(0, 3), ['ronda', 'cuadro', 'cancelar']); cierto(U.acciones(ID, v)[0].t.indexOf(G.NPCS[c[0][0].b].nombre) > 0);
	juega(1); juega(1); v = A.leer(); h = W.htmlCuadro(v); eq((h.match(/tn-lado gana/g) || []).length, 8, 'octavos resueltos'); eq((h.match(/Por decidir/g) || []).length, 5);
	h = U.htmlActividad(ID, v); cierto(/Cuartos de final/.test(h) && !/undefined|NaN/.test(h)); U.v = v; U.hoja = 'cuadro'; U.pintarDiario(''); cierto(/El cuadro/.test(els['av-diario'].innerHTML)); U.hoja = 'diario';
	for (const q of cfg.inscritos.concat(cfg.campeona, T.YO)) { const x = W.cara(q), a = G.PERSONAJES_ARTE[q]; cierto(!/undefined/.test(x), q); if (a && a.c) cierto(fs.existsSync(path.join(raiz, 'img/aventura/caras', q + '.webp')), q); }
});

prueba('rivales: cada uno con su nivel, su mazo y su manera; quien no habla solo hace gestos', () => {
	const mana = l => l.reduce((s, id) => s + Math.floor(G.CARTAS[id - 1].ranks.reduce((a, b) => a + b) / 4), 0), max = l => l.filter(id => Math.max(...G.CARTAS[id - 1].ranks) === 10).length;
	const mazo = q => A.mazoDe(G.NPCS[q]), el = (q, l) => mazo(q).filter(id => l.indexOf(A.elementoDe(G.CARTAS[id - 1])) >= 0).length / mazo(q).length;
	for (const q of cfg.inscritos) { const n = G.NPCS[q], l = mazo(q); cierto(E.mazoDeIds(l, G.CARTAS, G).valid, q); cierto(n.aviso && n.ia && G.Fichas, q); }
	cierto(mana(mazo('lord_gideon')) <= 246 && mana(mazo('alistair')) > 290, 'Lord Gideon juega con cartas flojas: ' + mana(mazo('lord_gideon'))); cierto(max(mazo('rugo')) >= 30, 'Rugo, fuerza bruta: ' + max(mazo('rugo')));
	for (const [q, l] of [['ventisca', [5]], ['billy', [7]], ['gideon_pod', [8]], ['sparky', [4]], ['ambar', [3]], ['rosalind', [8, 3]], ['rowan', [8, 3]]]) cierto(el(q, l) >= .42, q + ' ' + el(q, l));
	for (let k = 1; k <= 8; k++) cierto(mazo('lazuli').filter(id => A.elementoDe(G.CARTAS[id - 1]) === k).length >= 3, 'Cascabel trae todos los elementos: ' + k); eq(JSON.stringify(G.NPCS.rugo.ia), JSON.stringify(G.NPCS.ambar.ia), 'Ámbar juega como Rugo');
	for (const q of ['valeria']) for (const m in G.NPCS[q].f) G.NPCS[q].f[m].forEach(x => cierto(/^\(.*\)$/.test(x), q + ': ' + x));
	const estilos = new Set(), azar = A.azar; let k = 0; A.azar = () => (k++ % 4) / 4; for (let i = 0; i < 4; i++) estilos.add(JSON.stringify(A.darEstilo({nivel: G.NIVELES_IA.GUARDIAN}, G.NPCS.candy_pop).nivel.pesos)); A.azar = azar; eq(estilos.size, 4, 'al azar');
	A.rival = 'valeria'; G.Globos.mostrar('(Se quita el sombrero.)'); cierto(/<i>Se quita el sombrero\.<\/i>/.test(els['globo-rival'].innerHTML)); G.Globos.cerrar(); A.salir();
});

prueba('escenas: tras cada ronda, la de los ánimos si existe; el aviso de la guía habla del rival que toca', () => {
	base(); abona(); juega(1); let r = juega(1); const S = G.ESCENAS.copa_campana.s; eq([r.escena, A.leer().pendiente.sec], [true, 'victoria:ronda1']); let v = A.leer(); eq(G.Novela.aviso({nodo: ID, v, npc: ''}, 'paso_*'), G.NPCS[X.rivalDe(ID, v)].aviso);
	const verla = () => { const x = A.leer(); x.pendiente = null; A.guardar(x); };   // el mapa la cuenta antes de seguir
	for (const sec of ['ronda2', 'ronda3', cfg.campeona]) { verla(); juega(1); eq(A.leer().pendiente, null, 'entre partida y partida no hay escena'); r = juega(1); eq([r.escena, A.leer().pendiente.sec], [true, 'victoria:' + sec]); }
	for (const k of ['antes', 'repetir', 'victoria:ronda1', 'victoria:ronda2', 'victoria:ronda3']) { base(); abona(); const o = S[k][S[k].length - 1]; eq(o.o, 'duelo', k); cierto(A.jugar(ID, o.q)); eq(A.rival, X.rivalDe(ID, A.leer()), k + ': juega quien toca, no quien dice la escena'); A.salir(); }
});

prueba('anunciador: presenta cada ronda y a cada rival una sola vez, y después se juega', () => {
	const S = G.ESCENAS[cfg.anuncio].s, NU = G.NovelaUI; for (const q of cfg.inscritos.concat(cfg.campeona)) { const l = S['presenta:' + q], f = l[l.length - 1]; eq([f.o, f.q], ['duelo', q]); }
	cierto(!G.NPCS[cfg.anunciador].rango && G.NPCS[cfg.anunciador].nombre, 'no juega'); base(); abona(); const x = A.leer(); x.vistas['copa_campana:antes'] = 1; A.guardar(x); cierto(U.abrir(ID)); const jugar = A.jugar, van = []; A.jugar = (id, q) => { van.push([id, q]); return true; };
	const seguir = () => { const dicho = []; let n = 0; while (NU.S && n++ < 90) { const p = NU.paso; if (p.tipo === 'di') dicho.push(p); if (p.tipo === 'elige') NU.elegir(0); else NU.siguiente(); } return dicho; };
	try {
		const q = X.rivalDe(ID, U.v); U.accion('ronda', ''); eq([NU.S.escena, NU.S.sec], ['copa_campana', 'repetir']); const sale = []; let n = 0;
		while (NU.S && NU.S.escena === 'copa_campana' && n++ < 40) { if (NU.paso.tipo === 'di') sale.push(NU.paso.t); NU.siguiente(); }
		cierto(sale.indexOf(G.NPCS[q].aviso) < 0, 'el consejo de la guía, una sola vez'); eq([NU.S.escena, NU.S.sec], [cfg.anuncio, 'ronda1']); const d = seguir();
		cierto(d.some(p => p.q === cfg.anunciador && /TÚ/.test(p.t)) && d.filter(p => p.t === G.NPCS[q].aviso).length === 1, 'presenta y luego aconseja la guía'); eq(van, [[ID, q]]); eq(A.leer().actividad.p, 1); eq(limpia(A.leer()).actividad.p, 1, 'se guarda');
		cierto(A.leer().npcs[cfg.anunciador].visto === 1); U.abrir(ID); U.accion('ronda', ''); eq(van.length, 1, 'antes, la bienvenida de siempre'); seguir(); eq(van.length, 2, 'la ronda ya estaba presentada');
	} finally { A.jugar = jugar; U.cerrar(true); }
	base(); abona(); juega(1); cierto(!T.porPresentar(A.leer().actividad), 'a media ronda, no'); juega(1); cierto(T.porPresentar(A.leer().actividad), 'ronda nueva'); const m = limpia(Object.assign(A.leer(), {actividad: Object.assign(A.leer().actividad, {p: 'x'})})); cierto(!('p' in m.actividad));
});

prueba('anunciador al acabar cada partida: lo que pasó, con el nombre del rival; la guía le deja el sitio', () => {
	const F = G.CHISMES.torneo.anuncios, dice = r => texto(G.FinPartida.html(r, '')), es = (r, k) => { const N = G.NPCS[r.npc].nombre; cierto(F[k].some(f => dice(r).indexOf(f.replace('{rival}', N)) > 0) && !/[{}]|undefined/.test(dice(r)), k + ': ' + dice(r).slice(0, 300)); cierto(dice(r).indexOf(G.GUIDE_NAME + ':') < 0); };
	base(); abona(); es(juega(1), 'gana'); es(juega(0), 'empata'); es(juega(-1), 'pierde'); es(juega(1), 'pasa'); for (let i = 0; i < 5; i++) { const x = A.leer(); x.pendiente = null; A.guardar(x); juega(1); } const x = A.leer(); x.pendiente = null; A.guardar(x); es(juega(1), 'campeon'); base(); abona(); juega(-1); es(juega(-1), 'fuera');
});

prueba('Tik y Tok: comentan solo si las conoces y solo lo que ya pasó; sus informes empiezan por quien te toca y se leen en la ficha', () => {
	const C = G.CHISMES.torneo.comentarios, M = G.Mercaderes; base(); abona(); let v = A.leer(); eq(T.comentario(v.actividad, v), ''); cierto(!/grada de prensa/.test(U.htmlActividad(ID, v))); v.npcs.tik = {visto: 1};
	for (let s = 1; s < 400; s++) for (let e = 0; e < 4; e++) for (const [w, l] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
		const x = {nodo: ID, s: s * 5000011, e, w, l}, c = T.comentario(x, v); cierto(c.split(' | ').length === 2 && !/[{}]|undefined/.test(c), c); if (w || l) { cierto(C[w && l ? 'uno_uno' : w ? 'uno_cero' : 'cero_uno'].indexOf(c) >= 0); continue; }
		if (e === 1 || e === 2) { const d = T.cuadro(ID, x.s)[e - 1].slice(1).filter(p => c.indexOf(G.NPCS[p.a].nombre) >= 0 && c.indexOf(G.NPCS[p.b].nombre) >= 0); cierto(d.some(p => (d.length && p.m ? C.renida : C.paliza).some(f => f.replace('{gana}', G.NPCS[p.g ? p.b : p.a].nombre).replace('{pierde}', G.NPCS[p.g ? p.a : p.b].nombre) === c)), 'un duelo de verdad de la ronda anterior: ' + c); }
	}
	cierto(/Desde la grada de prensa/.test(U.htmlActividad(ID, v)));
	const q = X.rivalDe(ID, v), inf = () => M.noticias('tik', v).filter(x => x.clase === 'rival'); eq([inf().length, inf()[0].id], [2, 'riv_' + q]); cierto(!/Informe de rival/.test(U.htmlActividad(ID, v))); const antes = v.nudos; cierto(G.Bazar.comprar('tik', 'chisme', 'riv_' + q, v)); eq(antes - v.nudos, G.CHISMES.clases.rival.precio);
	cierto(/Informe de rival/.test(U.htmlActividad(ID, v)) && inf().every(x => x.id !== 'riv_' + q)); v.actividad = null; const otro = inf()[0].id.slice(4); v.npcs[otro] = {visto: 1, v: 1}; cierto(inf().every(x => x.id !== 'riv_' + otro), 'a quien ya venciste no hace falta estudiarlo');
	const I = G.CHISMES.lista.filter(x => x.clase === 'rival').map(x => x.npc).sort(); eq(I, cfg.inscritos.concat(cfg.campeona).sort(), 'un informe de cada uno');
	const n = A.vacio(); n.superados = ['umbra/molen', 'umbra/faroles']; eq(M.noticias('tik', n).filter(x => x.clase === 'rival').length, 0, 'sin Coliseo no hay informes'); n.npcs.honey = {visto: 1, d: 1}; eq(M.noticias('tik', n).filter(x => x.clase === 'rival').map(x => x.id), ['riv_honey'], 'salvo de quien ya conoces');
});

prueba('la jueza: habla cada vez que se acaba una Copa, detrás de la escena del Coliseo; con sus palabras y sin levantar la voz', () => {
	const S = G.ESCENAS[cfg.anuncio].s, NU = G.NovelaUI, O = 'maestra_odila', ver = sec => { const van = [], dicho = []; let n = 0; cierto(U.abrir(ID)); while (NU.S && n++ < 90) { const k = NU.S.escena + ':' + NU.S.sec; if (van[van.length - 1] !== k) van.push(k); if (NU.paso.tipo === 'di' && NU.paso.q === O) dicho.push(NU.paso.t); NU.siguiente(); } U.cerrar(true); eq(A.leer().copa.d, '', 'contado'); eq(A.escenaPendiente(A.leer()), null); return [van, dicho.join(' ')]; };
	const cae = () => { abona(); juega(-1); return juega(-1); }, gana = () => { abona(); let r; for (let i = 0; i < 8; i++) { r = juega(1); if (i < 7) { const x = A.leer(); x.pendiente = null; A.guardar(x); eq(x.copa.d, ''); } } return r; };
	base(); let r = cae(); eq([r.escena, A.leer().copa.d], [true, 'fuera']); eq(limpia(A.leer()).copa.d, 'fuera', 'se guarda'); let [van, d] = ver(); eq(van, ['copa_campana:derrota', cfg.anuncio + ':fuera']); cierto(/Aún tienes lecciones por aprender/.test(d) && /vuelve a empezar/.test(d), d);
	const v = A.leer(); v.copa.hasta = 0; A.guardar(v); r = cae(); eq(r.escena, true); const otra = ver(); eq(otra[0], [cfg.anuncio + ':fuera'], 'la segunda vez, solo el veredicto'); cierto(otra[1] !== d, 'y con otras palabras');
	base(); r = gana(); eq([r.escena, A.leer().copa.d], [true, 'campeon']); [van, d] = ver(); eq(van, ['copa_campana:victoria:' + cfg.campeona, cfg.anuncio + ':campeon']); cierto(/No dejas de sorprenderme/.test(d) && /muy interesante/.test(d), d);
	base(); cae(); const z = A.leer(); z.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(z)); eq(z.copa.d, ''); eq(limpia(Object.assign(A.leer(), {copa: {s: 0, hasta: 0, d: 'x'}})).copa.d, '');
	const mira = l => l.forEach(o => { if (o.o === 'varia') o.l.forEach(mira); if (o.o === 'di' && o.q === O) cierto(!/[¡!]/.test(o.t) && !/[A-ZÁÉÍÓÚÑ]{3}/.test(o.t), 'nunca levanta la voz: ' + o.t); }); Object.keys(S).forEach(k => mira(S[k]));
});

prueba('el anunciador y la jueza no participan: ni en el cuadro ni en el sorteo, sin nivel ni duelos', () => {
	for (const q of [cfg.anunciador, 'maestra_odila']) { cierto(cfg.inscritos.indexOf(q) < 0 && cfg.campeona !== q, q); cierto(!G.ESCENAS[cfg.anuncio].s['presenta:' + q]); for (let i = 1; i < 60; i++) cierto(JSON.stringify(T.cuadro(ID, i * 5000011)).indexOf(q) < 0); }
	cierto(!G.NPCS[cfg.anunciador].rango); eq(cfg.inscritos.length, 14);
	const S = G.ESCENAS[cfg.anuncio].s, plano = l => l.reduce((r, o) => r.concat(o.o === 'varia' ? o.l.reduce((a, x) => a.concat(plano(x)), []) : o), []);
	for (const q of cfg.inscritos.concat(cfg.campeona)) { const f = plano(S['presenta:' + q]).filter(o => o.o === 'di' && o.q === cfg.anunciador), apellido = G.NPCS[q].nombre.split(' ').pop().replace(/[«»]/g, ''); cierto(f.length >= 4 && f[0].t.toLowerCase().indexOf('lado rojo') > 0, q); cierto(f.slice(0, 3).some(o => o.t.toLowerCase().indexOf(apellido.toLowerCase()) >= 0), 'dice su nombre: ' + q); }
});

prueba('la grada: en cada momento de la historia anima quien puede estar, y el Estandarte lo da la torre', () => {
	const base = ['umbra/molen', 'umbra/cruce', 'ferrum/plaza'], tal = base.concat('ferrum/sotano', 'ferrum/talleres'), tor = tal.concat('ferrum/torre'), Q = {bram_kessel: 'B', milo: 'Mi', maren: 'Ma', ivo_sarn: 'I', tesa: 'T', corvin_dast: 'C'};
	const M = [[base, '', 0, 'B C I Ma Mi T'], [tal, '', 0, 'B I Ma Mi T'], [tal, '', 1, 'B I Ma Mi'], [tor, 'perdido', 0, 'B Ma Mi T'], [tor, 'perdido', 1, 'B Ma Mi'], [tor, 'con_maren', 0, 'B Mi T'], [tor, 'con_maren', 1, 'B Mi T']];
	for (const [sup, ivo, mano, quiere] of M) {
		const ve = {}, de = {}; for (const sec of ['ronda1', 'ronda2', 'ronda3', 'ronda4', 'fuera', 'campeon']) for (let n = 0; n < 3; n++) {
			const v = A.vacio(); v.superados = sup.slice(); if (ivo) v.banderas.ivo = ivo; if (n) v.banderas.copa_estandarte = 'si'; v.elecciones.trato_mano = mano; v.vistas[cfg.anuncio + ':' + sec] = n;
			const S = G.Novela.crear(cfg.anuncio, sec, v, {nodo: ID}); let k = 0, o; while (!S.fin && k++ < 90 && (o = G.Novela.avanzar(S))) { if (Q[o.q]) ve[Q[o.q]] = 1; de[sec + n] = (de[sec + n] || '') + ' ' + (o.t || ''); } cierto(k < 90, 'no acaba: ' + sec);
		}
		const caso = [sup.length, ivo, mano].join(); eq(Object.keys(ve).sort().join(' '), quiere, caso); const torre = sup === tor;
		cierto(/ocho en punto.*Son las siete/.test(de.campeon0) === !torre && /merecido dos veces/.test(de.campeon0) === torre && !/Estandarte/.test(de.campeon1), 'Estandarte ' + caso);
		cierto(/sitio vacío, con un trozo de pan/.test(de.ronda20) === (ivo === 'perdido') && /PES-CA-DO/.test(de.ronda20) === (ivo === 'con_maren'), 'grada ' + caso);
		cierto(/brazo de bronce/.test(de.ronda10) === (quiere.indexOf('T') < 0) && !/brazo de bronce aplaude/.test(de.campeon0), 'Tesa, lejos ' + caso);
	}
	cierto(!/[¡!]/.test(G.ESCENAS[cfg.anuncio].s.campeon.filter(o => o.q === 'maestra_odila').map(o => o.t).join('')));
});

console.log('Torneo: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
