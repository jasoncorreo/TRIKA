// MAZOS DE LOS RIVALES DE LA AVENTURA (Yei, 31-dic-2026: «Cada NPC jugador debe tener su propio mazo, no importa si aún no tiene imagen»): rehace aventura/mazos.json.
//   node tools/mazos_npc.js            arma los mazos de quienes no tienen (los demás no se tocan) | --rehacer milo,tam   solo esos | --rehacer todos
//   node tools/mazos_npc.js --comprobar   no escribe nada
// Cada mazo parte del patrón del rival (Game.Aventura.mazoDe sin mazo fijo: mismo maná, nivel, elemento y gustos) y cambia las cartas por otras parecidas, para que nadie
// lleve el mismo. Solo cartas con criatura; se prefieren las que ya tienen ilustración. Cada carta la llevan como mucho dos rivales y dos rivales comparten como mucho COMUNES.
// Mazos legales (Engine.validateDeck: sin repetidas, 33 cartas o más y 300 de maná como mucho) y sin cartas de acceso limitado: hasta Infrecuente (Yei, 31-dic-2026).
// Lleva siempre las cartas que guarda como premio (aventura/reparto.json). aventura/mazos.json se puede retocar a mano: de cada carta solo cuenta el número. Después, npm run escenas.
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..'), F = path.join(RAIZ, 'aventura/mazos.json'), USOS = 2, COMUNES = 12, RAREZA = 3;
const num = x => parseInt(x, 10);

/** Errores de aventura/mazos.json. */
function comprobar(D, G, E) {
	const err = [], usos = {}, por = {}, con = new Set(G.CRIATURAS.filter(k => k.carta).map(k => k.carta)), quienes = Object.keys(D.mazos);
	Object.keys(G.NPCS).forEach(q => { if (G.NPCS[q].rango && !D.mazos[q]) err.push(q + ' juega y no tiene mazo propio (npm run mazos-npc)'); });
	quienes.forEach(q => {
		const l = por[q] = D.mazos[q].map(num), v = E.mazoDeIds(l, G.CARTAS, G);
		if (!G.NPCS[q] || !G.NPCS[q].rango) err.push(q + ' no juega');
		if (!v.valid) err.push(q + ': mazo ilegal');
		l.forEach(id => { if (!con.has(id)) err.push(q + ': la carta ' + id + ' no tiene criatura'); else if (G.CARTAS[id - 1].rarity > RAREZA) err.push(q + ': la carta ' + id + ' es de acceso limitado'); usos[id] = (usos[id] || 0) + 1; });
	});
	Object.keys(usos).forEach(id => { if (usos[id] > USOS) err.push('la carta ' + id + ' la llevan ' + usos[id] + ' rivales (máximo ' + USOS + ')'); });
	quienes.forEach((a, i) => quienes.slice(i + 1).forEach(b => { const n = por[a].filter(x => por[b].indexOf(x) >= 0).length; if (n > COMUNES) err.push(a + ' y ' + b + ' comparten ' + n + ' cartas (máximo ' + COMUNES + ')'); }));
	return err;
}

function armar(G, E, viejos, rehacer) {
	const A = G.Aventura, nombre = {}, usos = {}, quien = {}, out = {}, cat = G.CARTAS.filter(c => { const k = G.CRIATURA_DE[c.id]; if (k) nombre[c.id] = k.nombre; return !!k && c.rarity <= RAREZA; });
	const mana = c => Math.floor((c.ranks[0] + c.ranks[1] + c.ranks[2] + c.ranks[3]) / 4), el = c => A.elementoDe(c), alto = c => Math.max.apply(null, c.ranks), carta = id => G.CARTAS[id - 1];
	const historia = new Set(cat.filter(c => G.Economia.soloSeGana(c.id)).map(c => c.id)), rivales = Object.keys(G.NPCS).filter(q => G.NPCS[q].rango), comun = {};
	const usar = (q, c) => { (quien[c.id] || []).forEach(o => { const k = [q, o].sort().join(); comun[k] = (comun[k] || 0) + 1; }); (quien[c.id] = quien[c.id] || []).push(q); usos[c.id] = (usos[c.id] || 0) + 1; out[q].push(c.id); };
	const ruido = (q, id) => G.Bazar.hash(q + ':' + id) % 1000 / 1000;
	rivales.forEach(q => { out[q] = []; if (viejos[q] && !rehacer(q)) viejos[q].forEach(x => usar(q, carta(num(x)))); });
	const nuevos = rivales.filter(q => !out[q].length), huecos = {};
	nuevos.forEach(q => {   // 1. lo que guarda, en lugar de lo más parecido de su patrón
		const n = G.NPCS[q], g = n.gusta || {};
		const es = c => (!!el(c) && (el(c) === n.elemento || el(c) === n.elemento2)) || (!!g.cartas && g.cartas.indexOf(c.id) >= 0) || (!!g.lado && alto(c) >= g.lado);
		huecos[q] = A.mazoDe(Object.assign({}, n, {cartas: null})).map(id => { const c = carta(id); return {m: mana(c), l: c.level, e: el(c), p: es(c)}; });
		((G.REPARTO.rivales[q] || []).map(x => carta(x[1]))).filter(c => G.CRIATURA_DE[c.id] && c.rarity <= RAREZA && !historia.has(c.id) && (usos[c.id] || 0) < USOS).forEach(c => {
			let k = -1, nota = 1e9;
			huecos[q].forEach((h, i) => { const x = Math.abs(h.m - mana(c)) * 4 + Math.abs(h.l - c.level) + (h.p === es(c) ? 0 : 3); if (x < nota) { nota = x; k = i; } });
			huecos[q].splice(k, 1); usar(q, c);
		});
		huecos[q].es = es;
	});
	// 2. por turnos, primero lo propio de cada uno: así nadie se queda con las sobras
	const especial = q => !!(G.NPCS[q].gusta || {}).cartas;   // quien pide cartas concretas elige antes que nadie
	[[true, true], [false, true], [true, false], [false, false]].forEach(([propio, antes]) => {
		for (let sigue = true; sigue;) {
			sigue = false;
			nuevos.filter(q => especial(q) === antes).forEach(q => {
				const h = huecos[q]; let i = -1; h.forEach((x, k) => { if (x.p === propio && (i < 0 || x.m < h[i].m)) i = k; }); if (i < 0) return;   // las baratas escasean: van primero
				const x = h.splice(i, 1)[0], n = G.NPCS[q], fija = (n.gusta || {}).cartas; let mejor = null, nota = 1e9, margen = 1; sigue = true;
				const resto = h.reduce((s, y) => s + y.m, 0), total = out[q].reduce((s, id) => s + mana(carta(id)), 0);
				let deuda = 0; const tope = n.mana || 300;   // n.mana: el mazo flojo a propósito de Lord Gideon
				const busca = () => cat.forEach(c => {
					const u = usos[c.id] || 0, d = mana(c) - x.m, favorita = !!fija && fija.indexOf(c.id) >= 0;
					if (u >= USOS || historia.has(c.id) || Math.abs(d) > margen || h.es(c) !== propio || out[q].indexOf(c.id) >= 0 || total + mana(c) + resto - deuda > tope) return;
					if (u && (quien[c.id] || []).some(o => (comun[[q, o].sort().join()] || 0) >= COMUNES)) return;
					const y = Math.abs(d) * 5 + Math.abs(c.level - x.l) * 2 + (el(c) === x.e || (propio && el(c) && !favorita) ? 0 : x.e ? 9 : 4) + u * 1.5 + (G.cartaDisponible(c.id) ? 0 : 5) + ruido(q, c.id);
					if (y < nota) { nota = y; mejor = c; }
				});
				for (busca(); !mejor && margen < 4; margen++) busca();   // las de su elemento escasean: antes que repetir de más, una de otro coste
				if (!mejor && resto) { deuda = Math.min(3, h.filter(y => y.m > 3).length); for (margen = 1; !mejor && margen < 4; margen++) busca(); }   // no caben más caras: se abaratan los huecos más caros que quedan
				if (!mejor && propio) { h.push({m: x.m, l: x.l, e: 0, p: false}); return; }   // y si no queda ninguna, una cualquiera
				if (!mejor) throw new Error(q + ': no hay carta para ' + JSON.stringify(x));
				for (let sobra = total + mana(mejor) + resto - tope; sobra > 0; sobra--) h.reduce((a, y) => y.m > a.m ? y : a, {m: -1}).m--;
				usar(q, mejor);
			});
		}
	});
	const r = {}; rivales.forEach(q => { r[q] = out[q].slice().sort((a, b) => mana(carta(b)) - mana(carta(a)) || a - b).map(id => id + ' ' + nombre[id]); });
	return r;
}

module.exports = {comprobar};
if (require.main === module) {
	const t = require('../test/entorno.js')(RAIZ), G = t.global('Game'), E = t.global('Engine'), D = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {mazos: {}}, i = process.argv.indexOf('--rehacer'), lista = i < 0 ? [] : String(process.argv[i + 1] || '').split(',');
	if (process.argv.indexOf('--comprobar') < 0) {
		D.nota = 'El mazo de cada rival de la Aventura. De cada carta solo cuenta el número. Lo arma tools/mazos_npc.js (npm run mazos-npc) y se puede retocar a mano; después, npm run escenas.';
		D.mazos = armar(G, E, D.mazos, q => lista.indexOf(q) >= 0 || lista[0] === 'todos');
		fs.writeFileSync(F, JSON.stringify({nota: D.nota, mazos: D.mazos}, null, 1) + '\n');
	}
	const err = comprobar(D, G, E), Q = Object.keys(D.mazos), ids = q => D.mazos[q].map(num); err.slice(0, 20).forEach(e => console.log('MAL: ' + e));
	let max = 0; Q.forEach((a, k) => Q.slice(k + 1).forEach(b => { const s = new Set(ids(a)); max = Math.max(max, ids(b).filter(x => s.has(x)).length); }));
	const dib = Q.map(q => ids(q).filter(G.cartaDisponible).length / ids(q).length);
	console.log('Mazos de rivales: ' + Q.length + (err.length ? ', ' + err.length + ' errores' : ' correctos') + '; cartas distintas ' + new Set([].concat.apply([], Q.map(ids))).size + '; dos rivales comparten como mucho ' + max + '; con ilustración, entre el ' + Math.round(100 * Math.min.apply(null, dib)) + ' y el ' + Math.round(100 * Math.max.apply(null, dib)) + ' %');
	process.exit(err.length ? 1 : 0);
}
