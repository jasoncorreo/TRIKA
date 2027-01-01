// Trae de la base TRIKA (SOLO LECTURA: únicamente SELECT) los 100 mazos hechos (TEMP_CAR_Deck: uno por set, 60 de sus 100 cartas) y
// los marca en el catálogo js/datos/cartas.js: "mazo": 1 = la carta está en el mazo hecho de su set. Si algún mazo no es legal, no escribe.
// Uso: npm run mazos   (servidor .\SQLEXPRESS, autenticación de Windows; requiere sqlcmd)
'use strict';
const fs = require('fs'), path = require('path');
const {consultar, leer} = require('./traer_base.js'), E = require('../../js/motor/engine.js');
const ARCHIVO = path.join(__dirname, '../../js/datos/cartas.js');

/** Texto de cartas.js con la marca puesta solo en las cartas de `filas` [{id, mazo}]. Repetirlo da el mismo resultado. */
function marcar(texto, filas) {
	const en = new Set(filas.map(f => f.id));
	return texto.replace(/^(\t\{"id": (\d+),.*?"rarity": \d+)(, "mazo": 1)?\}/gm, (_, antes, id) => antes + (en.has(+id) ? ', "mazo": 1' : '') + '}');
}

/** Problemas de los mazos: carta que no es de su set, reparto por nivel distinto de SET_DECK_LEVELS (60 cartas) o mazo no legal. */
function revisar(cartas, filas) {
	const idx = E.catalogIndex(cartas), mazos = {}, errores = [];
	for (const f of filas) {
		if (!idx[f.id] || idx[f.id].set !== f.mazo) errores.push('la carta ' + f.id + ' no es del set ' + f.mazo);
		else (mazos[f.mazo] = mazos[f.mazo] || []).push(idx[f.id]);
	}
	for (const s of E.catalogSets(cartas)) {
		const m = mazos[s] || [], v = E.validateDeck(m, E.DEFAULT_RULES), niveles = E.DEFAULT_RULES.SET_DECK_LEVELS.map((_, i) => m.filter(c => c.level === i + 1).length).join('/');
		if (niveles !== E.DEFAULT_RULES.SET_DECK_LEVELS.join('/')) errores.push('mazo del set ' + s + ': reparto por nivel ' + niveles);
		if (!v.valid) errores.push('mazo del set ' + s + ': ' + v.errors.join('; '));
	}
	return errores;
}

module.exports = {marcar, revisar};

if (require.main === module) {
	try {
		const filas = consultar('SELECT ID AS id, Mazo AS mazo FROM dbo.TEMP_CAR_Deck ORDER BY ID');
		const errores = revisar(leer(ARCHIVO).CARTAS, filas);
		if (errores.length) throw new Error('Mazos no válidos (no se escribió nada):\n  ' + errores.slice(0, 10).join('\n  '));
		const antes = fs.readFileSync(ARCHIVO, 'utf8'), texto = marcar(antes, filas);
		const n = (texto.match(/"mazo": 1/g) || []).length;
		if (n !== filas.length) throw new Error('Se esperaban ' + filas.length + ' marcas y salieron ' + n + ' (no se escribió nada).');
		if (texto !== antes) fs.writeFileSync(ARCHIVO, texto);
		console.log('Mazos hechos: ' + new Set(filas.map(f => f.mazo)).size + ' mazos, ' + n + ' cartas marcadas en js/datos/cartas.js' + (texto === antes ? ' (ya estaba al día)' : ''));
	} catch (e) { console.error(e.message); process.exit(1); }
}
