// SIMULADOR DE LA ECONOMÍA DE LA AVENTURA. No juega partidas: sortea quién gana según el perfil y usa las funciones reales del juego
// (Game.Aventura, Game.Hitos, Game.Economia). Uso: npm run economia [-- --viajes 40 --perfil casual]   ·   Los números se ajustan en aventura/economia.json (npm run escenas).
// SUPUESTOS (no son medidas): probabilidad de ganar por nivel, minutos por partida y en qué se gasta cada perfil.
'use strict';
const path = require('path'), cargar = require('../../test/entorno.js');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? +process.argv[i + 1] : d; };
const VIAJES = arg('viajes', 40), SOLO = process.argv.indexOf('--perfil') > 0 ? process.argv[process.argv.indexOf('--perfil') + 1] : '';
const PERFILES = {
	casual: {gana: {NOVATO: 0.9, INICIADO: 0.78, APRENDIZ: 0.65, GUARDIAN: 0.5, HECHICERO: 0.35, LEYENDA: 0.2}, minutos: 9, todo: false, sigue: false},
	constante: {gana: {NOVATO: 0.97, INICIADO: 0.9, APRENDIZ: 0.8, GUARDIAN: 0.65, HECHICERO: 0.5, LEYENDA: 0.35}, minutos: 8, todo: true, sigue: false},
	completista: {gana: {NOVATO: 0.99, INICIADO: 0.96, APRENDIZ: 0.9, GUARDIAN: 0.8, HECHICERO: 0.65, LEYENDA: 0.5}, minutos: 7, todo: true, sigue: true}
};
const t = cargar(path.join(__dirname, '../..')), G = t.global('Game'), A = G.Aventura, E = G.Economia, N = G.Novela, almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
let s = 1; const azar = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const SETS = [].concat(...Object.values(E.SETS)), CATALOGO = G.CARTAS.filter(c => SETS.indexOf(c.set) >= 0 && G.cartaDisponible(c.id) && E.precio(c.rarity));
const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN, f1 = x => isNaN(x) ? '—' : x.toFixed(1);

function escena(o) {
	const S = N.crear(o.escena, o.sec, A.leer(), o);
	for (;;) { const p = N.avanzar(S); if (p.tipo === 'elige') N.elegir(S, Math.floor(azar() * p.l.length)); else if (p.tipo === 'fin') { N.confirmar(S); return p; } }
}
function viaje(P) {
	for (const k in almacen) delete almacen[k]; A.salir();
	const m = {viajes: 0, trabajos: 0, perdido: 0, partidas: 0, victorias: 0, primera: 0, trasCap2: false, compras: 0, gastado: 0, finPartidas: 0, finVictorias: 0, finNudos: 0, finCompras: 0, porRareza: {}, todo: 0, rondas: 0, logradas: {}};
	const album = G.Album.leer(), tengo = id => album.cartas[id] && album.cartas[id].e === 'o';
	const compra = () => {
		const v = A.leer(); let hecho = false;
		for (const id of A.todos()) { if (!/abierto|superado/.test(A.estado(id, v))) continue; const q = A.tiendaDe(id, v); if (!q) continue;
			for (const c of E.surtido(q, v, CATALOGO, tengo)) if (!c.vendida && v.nudos >= c.precio && !E.comprar(q, c.id, v, CATALOGO, tengo)) {
				album.cartas[c.id] = {e: 'o'}; hecho = true; m.compras++; m.gastado += c.precio; if (!m.porRareza[c.rareza]) m.porRareza[c.rareza] = m.victorias;
				if (m.compras === 1) { m.primera = m.victorias; m.trasCap2 = A.superado('umbra/faroles', v); } } }
		if (hecho) A.guardar(v);
	};
	const quedan = () => { const v = A.leer(), l = {}; A.todos().forEach(id => { const q = /abierto|superado/.test(A.estado(id, v)) && A.tiendaDe(id, v); if (q) E.SETS[q].forEach(x => { l[x] = 1; }); }); return CATALOGO.filter(c => l[c.set] && !tengo(c.id)).length; };
	const lucha = (id, npc) => {
		A.actual = id; A.rival = npc && npc !== 'paso_*' ? npc : A.npcDe(id, A.leer()); m.partidas++;
		const gana = azar() < P.gana[G.NPCS[A.rival].rango]; if (gana) m.victorias++;
		const res = A.alTerminar({nodo: id, npc: A.rival, ganador: gana ? 1 : -1, motivo: azar() < 0.03 ? 'triada' : 'vida', turnosPropios: 9 + Math.floor(azar() * 8), segundosActivos: 480, vidaFinal: gana ? 1 + Math.floor(azar() * 14) : 0, exhumaciones: azar() < 0.25 ? 0 : 2});
		if (res && res.premio.total < 0) m.perdido -= res.premio.total;
		let p, r; while ((p = A.escenaPendiente(A.leer()))) { r = escena(p); if (r.duelo && !G.Actividades.de(p.nodo)) { lucha(p.nodo, r.duelo); break; } }
		compra();
	};
	const actividad = id => { while (A.leer().actividad && m.partidas < 3000) { lucha(id, G.Actividades.rivalDe(id, A.leer())); m.rondas++; } if (G.Actividades.lograda(id, A.leer())) m.logradas[id] = 1; };
	let p; while ((p = A.escenaPendiente(A.leer()))) escena(p);
	while (m.partidas < 3000) {
		const v = A.leer(), l = A.todos().filter(id => A.estado(id, v) === 'abierto' && !A.nodo(id).region && !G.Actividades.de(id) && (P.todo || !/opcional|secreto/.test(A.nodo(id).tipo)));
		if (!m.finPartidas && A.temporada(v)) { m.finPartidas = m.partidas; m.finVictorias = m.victorias; m.finNudos = v.nudos; m.finCompras = m.compras; if (!P.sigue) break; }
		if (P.todo) { const w = A.leer(), act = Object.keys(G.ECONOMIA.actividades).find(id => w.actividad ? w.actividad.nodo === id : A.estado(id, w) === 'abierto' && G.Actividades.inscribir(id, w)); if (act) { A.guardar(w); actividad(act); continue; } }   // torneo y expediciones, en cuanto se pueden pagar
		const libre = l.filter(id => { const c = E.viaje(id, v); if (c && E.viajar(id, v)) { m.viajes += c; A.guardar(v); return true; } return !c; });
		if (P.todo) { const w = A.leer(); let n = 0; G.Atlas.regiones().forEach(q => G.Atlas.pasos(q, w).forEach(x => { if (x.listo && G.Atlas.abrirPaso(x.id, w) >= 0) n++; })); if (n) { m.pasos = (m.pasos || 0) + n; A.guardar(w); } }
		if (l.length && !libre.length) {   // solo queda lo de pago: trabajo si anda sin blanca y, si no, invocadores de paso
			const w = A.leer(); if (E.hayTrabajo('nell', w)) { m.trabajos++; w.nudos += G.ECONOMIA.recuperacion.trabajo; A.guardar(w); } else lucha('umbra/pozas'); continue;
		}
		if (libre.length) { const id = libre[0], sec = A.seccionDe(id, v); if (sec) { const r = escena({escena: A.nodo(id).escena, sec, nodo: id, npc: A.npcDe(id, v)}); if (r.duelo) lucha(id, r.duelo); } else lucha(id); continue; }
		if (!P.sigue) break;
		if (!quedan()) { m.todo = m.victorias; break; }
		const q = A.todos().filter(id => A.estado(id, v) === 'superado' && /^paso_/.test(A.npcDe(id, v) || ''));   // para reunir nudos: invocadores de paso, que no decrecen
		lucha(q.length ? q[m.partidas % q.length] : 'umbra/molen');
	}
	return m;
}

const porSet = {}; CATALOGO.forEach(c => { porSet[c.set] = porSet[c.set] || {n: 0, coste: 0}; porSet[c.set].n++; porSet[c.set].coste += E.precio(c.rarity); });
console.log('ECONOMÍA DE LA AVENTURA (' + VIAJES + ' viajes por perfil, y la décima parte del completista, que juega miles de partidas; probabilidades y minutos supuestos)\n');
console.log('perfil       1.ª compra   ¿tras cap. 2?   fin de temporada              pérdidas, viajes y trabajos (Cr)                          cartas compradas   coronas sin gastar   comprarlo todo');
for (const k in PERFILES) {
	if (SOLO && SOLO !== k) continue;
	s = 20261225; const P = PERFILES[k], r = []; for (let i = 0; i < (P.sigue ? Math.max(3, Math.round(VIAJES / 10)) : VIAJES); i++) r.push(viaje(P)); const h = n => f1(n * P.minutos / 60) + ' h', x = c => media(r.map(c));
	console.log(k.padEnd(13) + (f1(x(m => m.primera)) + ' vict.').padEnd(13) + (Math.round(100 * x(m => m.trasCap2 ? 1 : 0)) + ' %').padEnd(16) + (f1(x(m => m.finVictorias)) + ' vict., ' + f1(x(m => m.finPartidas)) + ' part., ' + h(x(m => m.finPartidas))).padEnd(33) +
		('−' + f1(x(m => m.perdido)) + ' por perder · ' + f1(x(m => m.viajes)) + ' en viajes · ' + f1(x(m => m.trabajos)) + ' trabajos · ' + f1(x(m => m.rondas)) + ' duelos de torneo o expedición').padEnd(92) +
		f1(x(m => m.finCompras)).padEnd(16) + f1(x(m => m.finNudos)).padEnd(19) + (P.sigue ? (r.some(m => !m.todo) ? 'no en 3000 partidas' : f1(x(m => m.todo)) + ' vict., ' + h(x(m => m.partidas))) : '—'));
}
console.log('\nVictorias para pagar una carta, sin bonos de estilo · con 10 nudos de estilo por victoria');
const paso = r => Math.round(G.ECONOMIA.victoria_base[r] * G.ECONOMIA.de_paso.factor), nuevo = r => G.ECONOMIA.victoria_base[r] * G.ECONOMIA.primera_victoria_multiplicador;
console.log('rareza  precio  ' + ['de paso Aprendiz', 'de paso Guardián', 'de paso Hechicero', 'rival nuevo Guardián'].map(x => x.padEnd(22)).join(''));
for (let r = 1; r <= 6; r++) { const p = E.precio(r); console.log(String(r).padEnd(8) + String(p).padEnd(8) + [paso('APRENDIZ'), paso('GUARDIAN'), paso('HECHICERO'), nuevo('GUARDIAN')].map(n => (Math.ceil(p / n) + ' · ' + Math.ceil(p / (n + 10))).padEnd(22)).join('')); }
process.exit(0);
