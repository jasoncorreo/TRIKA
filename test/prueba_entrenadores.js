// Entrenadores del mundo (Game.AVENTURA_ENTRENADORES, js/juego/de_paso.js, 31-dic-2026). Uso: node test/prueba_entrenadores.js   (solo resumen y fallos)
'use strict';
const path = require('path'), fs = require('fs'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), E = t.global('Engine'), A = G.Aventura, P = G.DePaso, U = G.MapaUI, T = G.AVENTURA_ENTRENADORES, LUGARES = Object.keys(T), almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const TODO = A.todos().filter(id => !A.nodo(id).region && A.nodo(id).tipo !== 'tesoro' && !G.Actividades.de(id));
const base = (sup, mas) => {
	for (const k in almacen) delete almacen[k];
	A.salir();
	const v = Object.assign(A.vacio(), {superados: sup.slice(), hitos: sup === TODO ? G.HITOS.map(h => h.id) : [], nudos: 500}, mas);
	sup.concat('prologo').forEach(x => { const n = A.nodo(x); if (!n || n.escena) v.vistas[(n ? n.escena : x) + ':antes'] = 1; });
	v.contadores.ganadas = 40; A.guardar(v); return A.leer();
};
const GUARDA = Object.assign({}, T);
const botones = (id, v) => U.acciones(id, v).filter(b => b.npc === T[id]);

prueba('doce entrenadores, uno por lugar, en lugares que existen; el mazo de cada uno es legal, propio y sin cartas de acceso limitado', () => {
	eq([LUGARES.length, new Set(LUGARES.map(id => T[id])).size], [12, 12]); eq(LUGARES.filter(id => !A.nodo(id)), []);
	for (const id of LUGARES) {
		const q = T[id], n = G.NPCS[q], l = A.mazoDe(n); cierto(n && n.rango && n.aviso && n.cartas, q); cierto([1, 3, 5].reduce((s, i) => s + parseInt(n.color.substr(i, 2), 16) * [0, .3, 0, .59, 0, .11][i], 0) > 95, 'color legible sobre fondo oscuro: ' + q); eq(n.corto, n.nombre.split(' ')[0].toUpperCase(), 'nombre del marcador: ' + q); cierto(E.mazoDeIds(l, G.CARTAS, G).valid, q); eq(l.filter(c => G.CARTAS[c - 1].rarity > 3), [], q);
		eq([P.lugarDe(q), P.es(q), P.suelto(id, q), n.guia, n.tienda], [id, true, true, '', undefined], q); cierto((n.duelos || []).indexOf(q) < 0 && P.torneo().indexOf(q) < 0, q);
	}
});
prueba('solo salen cuando su lugar está superado; antes no hay ni rastro de ellos', () => {
	const nada = base([]); for (const id of LUGARES) { eq(P.entrenador(id, nada), '', id); eq(botones(id, nada), [], id); cierto(U.htmlRival(id, nada).indexOf(G.NPCS[T[id]].nombre) < 0, id); }
	for (const r of ['umbra', 'ferrum']) cierto(U.htmlMapa(r, nada, r + '/' + (r === 'umbra' ? 'molen' : 'plaza')).indexOf('av-entrena') < 0);
	const v = base(TODO); for (const id of LUGARES) eq(P.entrenador(id, v), T[id], id);
	eq(LUGARES.filter(id => P.entrenador(id, base(['umbra/molen']))), ['umbra/molen']);
});
prueba('no tapan nada: el lugar conserva todo lo que ya ofrecía, en el mismo orden, y entrenar nunca es la acción principal', () => {
	for (const id of LUGARES) for (const paso of [0, 77, 4321, 99991, 7654321]) {
		const v = base(TODO, {paso, npcs: {[T[id]]: {visto: 1}}, nombres: [T[id]]}), con = U.acciones(id, v); delete T[id]; const q = P.entrenador(id, v), sin = U.acciones(id, v); eq(q, ''); T[id] = GUARDA[id];
		eq(con.filter(b => b.npc !== T[id]), sin, id); const b = botones(id, v); eq([b.length, b[0].k, !!b[0].oro, /^Entrenar: /.test(b[0].t)], [1, 'combatir', false, true], id);
	}
});
prueba('duelo: paga y cobra como un invocador de paso, sin garantía, y no toca el lugar, su historia ni su rival', () => {
	for (const id of LUGARES) {
		const q = T[id], N = G.NPCS[q], v = base(TODO), rival = A.npcDe(id, v), c = G.Economia.condiciones(q, v), paga = Math.ceil(G.ECONOMIA.victoria_base[N.rango] * G.ECONOMIA.de_paso.factor);
		eq([c.gana, c.pierde, c.primera], [paga, G.ECONOMIA.derrota[N.rango], false], q); cierto(A.jugar(id, q), q); eq([A.rival, A.nivel(), A.mazoRival()], [q, N.rango, N.cartas], q);
		const fin = (g, x) => A.alTerminar({id: x, nodo: id, npc: q, ganador: g, motivo: 'vida', turnosPropios: 30, vidaFinal: 5, exhumaciones: 1}), antes = A.leer();
		let r = fin(-1, 'p'); eq([r.premio.total, r.escena], [-c.pierde, false], q); r = fin(1, 'g'); const d = A.leer();
		eq([r.premio.total, r.escena, r.primera, r.abre, d.pendiente, d.contadores.porNodo, d.superados, d.vistas, d.npcs[q].v, d.duelo], [paga, false, false, [], null, antes.contadores.porNodo, antes.superados, antes.vistas, 1, antes.duelo], q);
		eq(r.cartas.filter(x => x.rival).map(x => x.id), G.REPARTO.entrenadores[q] ? [G.REPARTO.entrenadores[q]] : [], q + ': su regalo'); eq([G.Economia.profesional(q, d), A.npcDe(id, d)], [false, rival], q);
	}
});
prueba('Belladonna copia: mira los últimos 5 duelos contra la CPU, empieza con 3 y elige ataque, defensa o líneas; sin datos, equilibrada', () => {
	const C = A.COPIA, H = G.Historial, N = C.normal;
	const duelo = (cap, lin, sufre, mas) => Object.assign({id: 'd' + Math.random(), modo: 'cpu', local: 'azul', gana: 'azul', motivo: 'vida', jugadas: [].concat(...Array.from({length: 10}, () => [{j: 'azul', a: 'coloca', por: 'humano', cap, lin}, {j: 'rojo', a: 'coloca', por: 'ia', cap: sufre}]))}, mas);
	const n = (k, x) => Array.from({length: k}, x), normal = () => duelo(N.ataque, N.lineas, N.defensa), ataca = () => duelo(1.1, N.lineas, N.defensa), defiende = () => duelo(N.ataque, N.lineas, 0.4), lineas = () => duelo(N.ataque, 0.5, N.defensa);
	eq([C.mira, C.minimo, G.NPCS.belladonna_flamel.ia, G.NPCS.belladonna_flamel.rango], [5, 3, {copia: 1}, 'APRENDIZ']);
	eq([A.copiar([]), A.copiar(n(2, ataca)), A.copiar(n(5, normal))], ['', '', ''], 'sin historial, con pocos duelos o sin nada que destaque');
	eq([A.copiar(n(3, ataca)), A.copiar(n(5, defiende)), A.copiar(n(5, lineas))], ['ataque', 'defensa', 'lineas']);
	eq([A.copiar(n(5, ataca).concat(n(5, lineas))), A.copiar(n(9, lineas).concat(n(5, normal)))], ['lineas', ''], 'solo cuentan los últimos');
	for (const mas of [{modo: 'red'}, {modo: 'local', local: 'ambos'}, {modo: 'pruebas'}]) eq(A.copiar(n(5, () => duelo(1.1, N.lineas, N.defensa, mas))), '', JSON.stringify(mas));
	eq(A.copiar(n(5, () => { const p = ataca(); p.jugadas[0].por = 'f1'; return p; })), '', 'con ayuda de F1 no cuenta'); eq(A.copiar(n(5, () => { const p = ataca(); p.jugadas = p.jugadas.slice(0, 4); return p; })), '', 'rendiciones muy cortas');
	const estilo = l => { almacen[H.CLAVE] = H.texto({formato: 1, jugador: 'X', reglas: {}, partidas: l}); const antes = almacen[H.CLAVE], ia = {nivel: {ofensivo: 0.3, pesos: {stress: 0.5}}}, r = A.darEstilo(ia, G.NPCS.belladonna_flamel).nivel; eq(almacen[H.CLAVE], antes, 'solo lee'); return r; };
	base(TODO); eq(estilo([]), {ofensivo: 0.3, pesos: {stress: 0.5}}, 'equilibrada'); eq(estilo(n(5, ataca)).ofensivo, 0.7); cierto(estilo(n(5, defiende)).pesos.threat > 1.3 && estilo(n(5, lineas)).pesos.line > 1.2); eq(estilo(n(5, lineas)).pesos.stress, 0.5, 'conserva su nivel');
	almacen[H.CLAVE] = '{roto'; eq(A.darEstilo({nivel: {ofensivo: 0.3}}, G.NPCS.belladonna_flamel).nivel, {ofensivo: 0.3}, 'historial dañado');
});
prueba('pantalla: su cara en el mapa, la ficha dice que es opcional, sin Mentor ni totales; el nombre sale de un solo sitio', () => {
	const nadie = base(TODO); for (const id of LUGARES) { const t = U.htmlMapa(id.split('/')[0], nadie, id) + U.htmlRival(id, nadie) + U.acciones(id, nadie).map(b => b.t).join(); cierto(t.indexOf(G.NPCS[T[id]].nombre) < 0 && t.indexOf(T[id] + '.webp') < 0 && t.indexOf(G.NPCS[T[id]].aviso) < 0 && /quien entrena aquí/.test(t) && /Entrena aquí\./.test(t), 'sin conocer: ' + T[id]); }
	const v = base(TODO, {npcs: Object.assign({}, ...LUGARES.map(id => ({[T[id]]: {visto: 1}}))), nombres: LUGARES.map(id => T[id])});
	for (const r of ['umbra', 'ferrum']) { const h = U.htmlMapa(r, v, r + '/' + (r === 'umbra' ? 'molen' : 'plaza')); eq((h.match(/class="av-entrena"/g) || []).length, LUGARES.filter(id => id.indexOf(r + '/') === 0).length); }
	for (const id of LUGARES) {
		const q = T[id], f = U.htmlRival(id, v), a = G.PERSONAJES_ARTE[q], nombre = G.NPCS[q].nombre; cierto(f.indexOf(G.NPCS[q].aviso) > 0 && /Entrena aquí\./.test(f) && /No hace falta para la historia/.test(f) && f.indexOf(nombre) > 0 && !/Mentor|undefined|NaN|quedan/.test(f), id);
		cierto(a && a.c && a.e.indexOf('neutral') >= 0 && a.e.indexOf('alegre') >= 0 && fs.existsSync(path.join(raiz, 'img/aventura/caras', q + '.webp')), q); cierto(G.personajeArte(q, 'enojo').indexOf(q + '_neutral') > 0, q);
		G.NPCS[q].nombre = 'Zz Prueba'; cierto(U.htmlMapa(id.split('/')[0], v, id).indexOf('Zz Prueba') > 0 && U.htmlRival(id, v).indexOf(nombre) < 0 && botones(id, v)[0].t === 'Entrenar: Zz Prueba', q); G.NPCS[q].nombre = nombre;
	}
	for (const f of ['js/juego', 'js/interfaz', 'js/datos/aventura.js']) { const d = path.join(raiz, f); (fs.statSync(d).isDirectory() ? fs.readdirSync(d).map(x => path.join(d, x)) : [d]).forEach(x => { const s = fs.readFileSync(x, 'utf8'); for (const id of LUGARES) cierto(s.indexOf(G.NPCS[T[id]].nombre) < 0, x + ': ' + T[id]); }); }
});
prueba('regalo: una carta la primera vez que se le gana, también a quien ya le había ganado; con dibujo, de su mazo, hasta Infrecuente y de nadie más', () => {
	const E_ = G.REPARTO.entrenadores, R = G.REPARTO, otras = new Set([].concat(R.tienda, ...Object.values(R.rivales).map(l => l.map(x => x[1])), Object.values(R.hazanas))); let n = 0;
	for (const q in E_) {
		const id = E_[q], c = G.CARTAS[id - 1], lugar = P.lugarDe(q); cierto(lugar && A.mazoDe(G.NPCS[q]).indexOf(id) >= 0 && G.cartaDisponible(id) && c.rarity <= 3 && !otras.has(id) && !G.Economia.soloSeGana(id) && !(c.mazo && G.ALBUM.INICIALES.indexOf(c.set) >= 0), q + ' ' + id);
		const v = base(TODO); v.npcs[q] = {visto: 1, v: 2}; A.guardar(v); G.Album.borrar && G.Album.borrar(); cierto(G.Album.estado(id) !== 'obtenida', q); cierto(/Gana el duelo y te confiará/.test(U.htmlFichaRival(lugar, q, v)), 'se anuncia: ' + q);
		const gana = (g, k) => A.alTerminar({id: q + k, nodo: lugar, npc: q, ganador: g, motivo: 'life', turnosPropios: 14, segundosActivos: 300, vidaFinal: 3, exhumaciones: 2}), antes = A.leer().nudos;
		eq(gana(-1, 'a').cartas.filter(x => x.id === id), [], 'perder no la da'); let r = gana(1, 'b'); eq(r.cartas.filter(x => x.rival).map(x => x.id), [id], q); cierto(r.premio.mueve > 0 && A.leer().nudos > antes - 60, 'las coronas, igual'); eq(G.Album.estado(id), 'obtenida');
		eq(gana(1, 'c').cartas.filter(x => x.rival), [], 'solo una vez'); cierto(!/te confiará/.test(U.htmlFichaRival(lugar, q, A.leer())), 'ya no se anuncia'); n++;
	}
	eq(n, 12); eq(Object.keys(E_).filter(q => R.rivales[q]), []);
});

console.log('Entrenadores: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' fallidas' : ''));
process.exit(fallas ? 1 : 0);
