/**
 * REPARTO DE LAS CARTAS DE CADA MAZO (forma aprobada por Yei, 26-dic-2026): de las 100 de una colección, 60 van con su mazo; de las otras 40, 10 salen en eventos
 * (cartas de la historia, reservadas para jefes y cierres, y las más raras), 15 las guardan los rivales y 15 se venden.
 *   node tools/reparto.js            comprueba aventura/reparto.json
 *   node tools/reparto.js --rehacer  lo escribe de nuevo desde cero (borra lo que se haya ajustado a mano)
 * aventura/reparto.json se edita a mano: de cada carta solo cuenta el número; el nombre es para leerlo. Después, npm run escenas.
 */
'use strict';
const fs = require('fs'), path = require('path'), RAIZ = path.join(__dirname, '..'), ARCHIVO = path.join(RAIZ, 'aventura/reparto.json');
const RETOS = ['vencer', 'vida', 'exhumar', 'rapido', 'figura'];
/** Quién guarda las 15 de cada colección: sus tres rivales. */
const GUARDAN = {6: ['milo', 'novato_del_torneo', 'paso_veterano'], 84: ['tam', 'ivo_sarn', 'varek'], 8: ['greta', 'encadenador', 'maren'], 1: ['bram_kessel', 'oren', 'invocador_desierto'], 47: ['rhea_vorn', 'hob_calder', 'vesna'],
	64: ['tesa', 'paso_calculista', 'invocador_viento'], 100: ['otto', 'corvin_dast', 'invocadora_tormentas'], 70: ['paso_curioso', 'brann', 'cirel']};
/** Hazañas que dan una carta, de la más fácil a la más difícil: completan la colección del mazo inicial. */
const HAZANAS = ['rumbo_a_ferrum', 'pozas_tres', 'tam_contrarreloj', 'greta_nexos', 'canales_cinco', 'viento_tres', 'isla_revelada', 'tesa_contrarreloj', 'otto_maestria', 'ceniza_helada', 'mano_limpia'];
const PREMIO_MAX = 4;
const num = x => parseInt(x, 10);

function catalogo() {
	const t = require('../test/entorno.js')(RAIZ), G = t.global('Game'), historia = new Set(Object.keys(G.CARTAS_HISTORIA).map(k => G.Aventura.cartaHistoria(k)));
	return {G, historia, carta: id => G.CARTAS[id - 1], nombre: id => id + ' ' + (G.CRIATURA_DE[id] ? G.CRIATURA_DE[id].nombre : '?')};
}
function hacer(K) {
	const G = K.G, sets = {}, rivales = {}, hazanas = {};
	Object.keys(GUARDAN).map(Number).sort((a, b) => a - b).forEach(set => {
		const resto = G.CARTAS.filter(c => c.set === set && !c.mazo && G.cartaDisponible(c.id)).sort((a, b) => b.rarity - a.rarity || b.level - a.level || a.id - b.id);
		const fija = c => K.historia.has(c.id) || c.rarity > PREMIO_MAX, evento = resto.filter(fija), otras = resto.filter(c => !fija(c));
		while (evento.length < 10) evento.push(otras.shift());
		const duelo = otras.filter((c, i) => i % 2 === 0).slice(0, 15), tienda = otras.filter(c => duelo.indexOf(c) < 0);
		sets[set] = {evento: evento.map(c => K.nombre(c.id)), tienda: tienda.map(c => K.nombre(c.id))};
		// cada rival, por turnos: la de su elemento si queda; de la más común a la más rara, así el último reto da la mejor
		const quedan = duelo.slice().reverse(), suyas = {};
		GUARDAN[set].forEach(q => { suyas[q] = []; });
		for (let vuelta = 0; vuelta < 5; vuelta++) GUARDAN[set].forEach(q => {
			let i = quedan.findIndex((c, n) => n < 9 && G.NPCS[q].elemento && G.Aventura.elementoDe(c) === G.NPCS[q].elemento);
			suyas[q].push(quedan.splice(i < 0 ? 0 : i, 1)[0]);
		});
		GUARDAN[set].forEach((q, n) => {
			const medio = ['vida', 'exhumar', 'rapido'], orden = ['vencer'].concat(medio.slice(n), medio.slice(0, n), 'figura');
			suyas[q].sort((a, b) => a.rarity - b.rarity || a.level - b.level || a.id - b.id);
			rivales[q] = suyas[q].map((c, i) => [orden[i], K.nombre(c.id)]);
		});
	});
	const libres = set => sets[set].evento.map(num).filter(id => !K.historia.has(id) && K.carta(id).rarity <= PREMIO_MAX);
	const premios = libres(6).concat(libres(84).reverse()).slice(0, HAZANAS.length).sort((a, b) => K.carta(a).rarity - K.carta(b).rarity || a - b);
	HAZANAS.forEach((h, i) => { if (premios[i]) hazanas[h] = K.nombre(premios[i]); });
	return {nota: 'De cada carta solo cuenta el número. Forma y reglas en tools/reparto.js; después de tocarlo, npm run escenas.', sets, rivales, hazanas};
}
/** Problemas de un reparto: una carta por sitio, disponible, de premio (hasta Rara) y con el origen que le toca. */
function revisar(R, K) {
	const err = [], vista = {}, G = K.G, una = (x, donde) => {
		const id = num(x), c = K.carta(id);
		if (!c || !G.cartaDisponible(id)) { err.push(donde + ': la carta ' + x + ' no existe o aún no tiene criatura con imagen'); return null; }
		if (vista[id]) err.push('la carta ' + x + ' está en ' + vista[id] + ' y en ' + donde);
		vista[id] = donde;
		if (c.mazo) err.push(donde + ': ' + x + ' ya va con su mazo');
		return c;
	}, premio = (c, x, donde) => { if (c && c.rarity > PREMIO_MAX) err.push(donde + ': ' + x + ' es demasiado rara para un premio'); if (c && K.historia.has(c.id)) err.push(donde + ': ' + x + ' la da la historia'); };
	Object.keys(R.sets).forEach(s => {
		R.sets[s].evento.forEach(x => una(x, 'eventos de ' + s));
		R.sets[s].tienda.forEach(x => premio(una(x, 'tienda de ' + s), x, 'tienda de ' + s));
	});
	Object.keys(G.NPCS).forEach(q => { if (G.NPCS[q].rango && !R.rivales[q] && ['isaura_cobre', 'doxy', 'encapuchado'].indexOf(q) < 0 && !G.DePaso.lugarDe(q) && !Object.values(G.ECONOMIA.actividades).some(a => a.torneo && a.torneo.inscritos.indexOf(q) >= 0)) err.push('falta lo que guarda ' + q); });
	Object.keys(R.rivales).forEach(q => {
		if (!G.NPCS[q] || !G.NPCS[q].rango) err.push(q + ' no es un rival');
		R.rivales[q].forEach((x, i) => { if (RETOS.indexOf(x[0]) < 0 || (x[0] === 'vencer') !== (i === 0)) err.push(q + ': reto mal escrito, ' + x[0]); premio(una(x[1], q), x[1], q); });
	});
	// cada entrenador del mundo regala una, la primera vez que se le gana (lista de Yei, 31-dic-2026). Puede ir también con un mazo hecho, pero no con el inicial
	Object.keys(R.entrenadores || {}).forEach(q => {
		const x = R.entrenadores[q], id = num(x), c = K.carta(id), d = 'entrenador ' + q;
		if (!G.DePaso.lugarDe(q)) err.push(d + ' no existe');
		if (!c || !G.cartaDisponible(id) || c.rarity > 3 || K.historia.has(id) || (c.mazo && G.ALBUM.INICIALES.indexOf(c.set) >= 0)) { err.push(d + ': ' + x + ' no vale de regalo'); return; }
		if (vista[id]) err.push('la carta ' + x + ' está en ' + vista[id] + ' y en ' + d);
		vista[id] = d;
	});
	const eventos = [].concat(...Object.keys(R.sets).map(s => R.sets[s].evento.map(num))), dadas = [];
	Object.keys(R.hazanas).forEach(h => {
		const x = R.hazanas[h], id = num(x);
		if (!G.HITOS.some(y => y.id === h)) err.push('no existe la hazaña ' + h);
		if (eventos.indexOf(id) < 0) err.push('hazaña ' + h + ': ' + x + ' no está entre las de eventos');
		if (dadas.indexOf(id) >= 0) err.push('la carta ' + x + ' la dan dos hazañas');
		dadas.push(id); premio(K.carta(id), x, 'hazaña ' + h);
	});
	return err;
}
/** Lo que necesita el juego: {tienda: [ids], rivales: {quién: [[reto, id]]}, entrenadores: {quién: id}, hazanas: {hazaña: id}}. */
function paraJuego(R) {
	const o = {tienda: [].concat(...Object.keys(R.sets).map(s => R.sets[s].tienda.map(num))), rivales: {}, entrenadores: {}, hazanas: {}};
	Object.keys(R.entrenadores || {}).forEach(q => { o.entrenadores[q] = num(R.entrenadores[q]); });
	Object.keys(R.rivales).forEach(q => { o.rivales[q] = R.rivales[q].map(x => [x[0], num(x[1])]); });
	Object.keys(R.hazanas).forEach(h => { o.hazanas[h] = num(R.hazanas[h]); });
	return o;
}
module.exports = {ARCHIVO, RETOS, catalogo, hacer, revisar, paraJuego, leer: () => JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'))};

if (require.main === module) {
	const K = catalogo();
	if (process.argv.indexOf('--rehacer') >= 0) fs.writeFileSync(ARCHIVO, JSON.stringify(hacer(K), null, 1).replace(/\[\n\s+"(\w+)",\n\s+("[^"]*")\n\s+\]/g, '["$1", $2]') + '\n', 'utf8');
	const e = revisar(module.exports.leer(), K);
	if (e.length) { console.error(e.join('\n')); process.exit(1); }
	console.log('Reparto: correcto');
}
