// Pruebas de la lógica del creador de mazos (js/motor/mazos_logica.js; la página tools/creadores/creador_mazos.html solo la dibuja):
// validación de repetidas y del tope de 300 de maná, relleno al azar (<= 300, sin repetidas, desde un mazo parcial), exportación
// (el JS generado lo carga el juego con Engine.resolveDeck), importación del formato actual (deck1.js real, lista de ids, objetos),
// filtros/orden y estadísticas. Uso: node test/prueba_creador.js   (también forma parte de npm test; ~0,3 s)
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const Engine = require(path.join(root, 'js/motor/engine.js'));
const CreadorMazos = require(path.join(root, 'js/motor/mazos_logica.js'));
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg || 'condición falsa'); }

function cargarJs(archivo, extra) {
	const Game = {};
	const sb = Object.assign({Game, console}, extra || {});
	vm.createContext(sb);
	vm.runInContext(fs.readFileSync(archivo, 'utf8'), sb, {filename: archivo});
	return Game;
}
const G = cargarJs(path.join(root, 'js/datos/cartas.js'));
const catalogo = G.CARTAS;
const C = CreadorMazos.crear(Engine, catalogo);
const MAX = Engine.DEFAULT_RULES.MAX_DECK_MANA;

prueba('el catálogo tiene 10.000 cartas y el maná coincide con Engine.manaCost (floor(suma/4))', () => {
	eq(C.cartas.length, 10000); eq(MAX, 300); eq(C.maxMana, 300);
	for (const c of C.cartas) if (c.mana !== Math.floor(c.suma / 4) || c.mana !== Engine.manaCost(c.v)) throw new Error('maná mal en ' + c.id);
	eq(C.manaDe(1), 1); eq(C.manaDe(10000), 10);
});

prueba('validar: repetidas, exceso de 300 y desconocidas', () => {
	let v = C.validar([1, 2, 3]);
	cierto(v.valido && v.mana === 3 && v.restante === 297, 'mazo corto');
	v = C.validar([5000, 5000]);
	eq(v.repetidas, [5000]); cierto(!v.valido && v.mensajes.length === 1, 'repetida');
	const grande = C.filtrar({manaMin: 9, manaMax: 9}).slice(0, 34).map(c => c.id);   // 34 x 9 = 306
	v = C.validar(grande);
	cierto(v.excede && v.mana === 306 && !v.valido, 'excede'); cierto(/306/.test(v.mensajes[0]) && /300/.test(v.mensajes[0]), 'mensaje de exceso');
	v = C.validar([99999]);
	eq(v.desconocidas, [99999]); cierto(!v.valido);
});

prueba('añadir: rechaza repetidas, rechaza lo que pasa de 300 y acepta lo que cabe justo', () => {
	let r = C.anadir([], 10000); cierto(r.ok); eq(r.ids, [10000]);
	r = C.anadir([10000], 10000); cierto(!r.ok && r.razon === 'repetida' && /repetidas/.test(r.mensaje));
	const dieces = C.filtrar({manaMin: 9, manaMax: 9}).slice(0, 33).map(c => c.id).concat([C.filtrar({manaMin: 3, manaMax: 3})[0].id]);   // 33 x 9 + 3 = 300
	eq(C.validar(dieces).mana, 300);
	r = C.anadir(dieces, 1); cierto(!r.ok && r.razon === 'excede', 'a 300 no cabe nada');
	r = C.anadir(dieces.slice(1), dieces[0]); cierto(r.ok, 'quitando una carta de 9 vuelve a caber');
	r = C.anadir([], 123456); cierto(!r.ok && r.razon === 'desconocida');
	eq(C.quitar([1, 2, 3], 2), [1, 3]); eq(C.quitar([1, 2], 9), [1, 2]); eq(C.quitarRepetidas([4, 5, 4, 6, 5]), [4, 5, 6]);
});

prueba('relleno con mínimo de cartas (33; 21-dic-2026): desde parciales caros llega a >= 33 sin pasar de 300; con un mínimo alto cierra con cartas baratas; si no cabe lo dice', () => {
	for (let semilla = 1; semilla <= 40; semilla++) {
		const base = C.filtrar({manaMin: 8, manaMax: 9}).filter((_, i) => i % 97 === semilla % 97).slice(0, 10).map(c => c.id);
		const r = C.rellenarAlAzar(base, semilla), v = C.validar(r.ids);
		cierto(v.valido && r.ids.length >= 33 && v.mana <= 300, 'semilla ' + semilla + ': ' + r.ids.length + ' cartas, ' + v.mana + ' de maná');
	}
	const reglas60 = {MIN_DECK_CARDS: 60};
	for (let semilla = 1; semilla <= 20; semilla++) {
		const r = C.rellenarAlAzar([], semilla, reglas60), v = C.validar(r.ids);
		cierto(r.ids.length >= 60 && v.mana <= 300 && v.valido, 'mínimo 60, semilla ' + semilla + ': ' + r.ids.length + ' cartas, ' + v.mana);
		cierto(C.legalidad(r.ids, Object.assign({}, require('../js/motor/engine.js').DEFAULT_RULES, reglas60)).valido, 'legal con las reglas');
	}
	const caro = C.filtrar({manaMin: 9, manaMax: 9}).slice(0, 33).map(c => c.id), f = C.rellenarAlAzar(caro, 1, reglas60);
	eq(f.anadidas, 0); cierto(/No caben 60 cartas dentro de 300 de maná/.test(f.mensaje) && f.mensaje.indexOf(String(caro[0])) >= 0 || /\(\d+ \(9\)/.test(f.mensaje), 'avisa qué cartas caras cambiar: ' + f.mensaje);
	const hl = C.hacerLegal(C.filtrar({manaMin: 9, manaMax: 9}).slice(0, 36).map(c => c.id), 4);
	cierto(C.legalidad(hl.ids).valido && hl.ids.length >= 33, 'hacer legal: de 36 cartas de coste 9 queda en 33'); eq(C.validar([1, 2, 3]).faltan, 30); eq(C.validar([1]).minimo, 33);
});
prueba('relleno al azar: llega a <= 300 (exacto), sin repetidas y conserva lo que ya había (muchas semillas y mazos parciales)', () => {
	let exactos = 0;
	for (let semilla = 1; semilla <= 40; semilla++) {
		const base = (semilla % 4 === 0) ? [] : C.filtrar({manaMin: 5, manaMax: 7}).filter((_, i) => i % 211 === semilla).slice(0, 12).map(c => c.id);
		const r = C.rellenarAlAzar(base, semilla);
		const v = C.validar(r.ids);
		cierto(v.valido, 'semilla ' + semilla + ': ' + v.mensajes.join(' '));
		cierto(v.mana <= 300, 'maná ' + v.mana);
		eq(new Set(r.ids).size, r.ids.length, 'repetidas');
		eq(r.ids.slice(0, base.length), base, 'conserva lo previo');
		eq(r.mana, v.mana);
		if (v.mana === 300) exactos++;
	}
	cierto(exactos >= 38, 'debería cerrar en 300 exacto casi siempre: ' + exactos + '/40');
	// determinista por semilla y distinto entre semillas
	eq(C.rellenarAlAzar([], 7).ids, C.rellenarAlAzar([], 7).ids); cierto(JSON.stringify(C.rellenarAlAzar([], 7).ids) !== JSON.stringify(C.rellenarAlAzar([], 8).ids));
	// mazo completo: no cambia; mazo inválido: no toca
	const lleno = C.rellenarAlAzar([], 3).ids; eq(C.rellenarAlAzar(lleno, 4).anadidas, 0);
	eq(C.rellenarAlAzar([5, 5], 1).anadidas, 0);
});

prueba('estadísticas: cartas, maná total y medio, niveles, elementos, habilidades y curva', () => {
	const ids = C.rellenarAlAzar([], 11).ids, s = C.estadisticas(ids);
	eq(s.cartas, ids.length); eq(s.mana, C.validar(ids).mana); cierto(Math.abs(s.manaMedio - s.mana / s.cartas) < 1e-9);
	const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
	eq(sum(s.porNivel), s.cartas); eq(sum(s.porElemento), s.cartas); eq(sum(s.curva), s.cartas); eq(s.conHabilidad, ids.filter(i => [1433, 3232, 4112].indexOf(i) >= 0).length); eq(C.estadisticas([1433, 3232, 1]).conHabilidad, 2);
	eq(Object.keys(s.porElemento).length, 9);
});

prueba('filtros y orden: id, texto, valores por lado, suma, maná, nivel, elemento, habilidad, excluir', () => {
	eq(C.filtrar({texto: '10000'}).map(c => c.id), [10000]);
	eq(C.filtrar({idMin: 5, idMax: 8}).map(c => c.id), [5, 6, 7, 8]);
	eq(C.filtrar({lado: [{min: 10}, {min: 10}, {min: 10}, {min: 10}]}).length, 1);
	eq(C.filtrar({lado: [{max: 1}, {max: 1}, {max: 1}, {max: 1}]}).map(c => c.id), [1]);
	cierto(C.filtrar({sumaMin: 40}).length === 1 && C.filtrar({sumaMax: 4}).length === 1);
	cierto(C.filtrar({manaMin: 9, manaMax: 9}).every(c => c.mana === 9));
	cierto(C.filtrar({niveles: [5]}).length === 1000 && C.filtrar({niveles: [1, 2]}).length === 3000);
	cierto(C.filtrar({elemento: 'FUEGO'}).every(c => c.elemento === 'FUEGO') && C.filtrar({elemento: 'NEUTRAL'}).length === 5904);
	eq(C.filtrar({habilidad: 'con'}).map(c => c.id), [1433, 3232, 4112], 'las 3 cartas con habilidad del catálogo'); eq(C.filtrar({habilidad: 'sin'}).length, 9997);
	eq(C.filtrar({idMin: 1, idMax: 3, excluir: {2: true}}).map(c => c.id), [1, 3]);
	const m = C.filtrar({orden: 'mana', dir: -1}); cierto(m[0].mana === 10 && m[9999].mana === 1);
	const l = C.filtrar({orden: 'nivel', dir: 1}); cierto(l[0].nivel === 1 && l[9999].nivel === 5);
	eq(C.filtrar({orden: 'id', dir: -1})[0].id, 10000);
	const t0 = Date.now(); for (let i = 0; i < 20; i++) C.filtrar({orden: 'mana', lado: [{min: 3}], texto: '7'}); cierto(Date.now() - t0 < 1500, 'filtrar debe ser rápido');
});

prueba('exportar: genera un JS con la cabecera del proyecto que el juego carga con Engine.resolveDeck', () => {
	const ids = C.rellenarAlAzar([], 21).ids;
	for (const n of [1, 2]) {
		const texto = C.exportar(ids, n);
		cierto(/^"use strict";/.test(texto) && texto.indexOf('Game.deck' + n + ' = [') > 0 && /Regla de mazo \(Game\.MAX_DECK_MANA\)/.test(texto), 'cabecera');
		cierto(texto.indexOf(n === 1 ? 'Mazo 1: jugador AZUL' : 'Mazo 2: jugador ROJO') > 0);
		const Game = {}; vm.runInNewContext(texto, {Game});
		const lista = Game['deck' + n];
		eq(lista, ids.slice().sort((a, b) => a - b), 'la lista exportada son los mismos ids');
		const errores = [];
		const mazo = Engine.resolveDeck(lista, catalogo, m => errores.push(m), 'deck' + n);
		eq(errores, []); eq(mazo.length, ids.length); eq(Engine.deckMana(mazo), C.validar(ids).mana);
	}
	// el formato coincide con el de js/datos/deck1.js real: misma cabecera (salvo la línea de «Generado con») y misma estructura
	const real = fs.readFileSync(path.join(root, 'js/datos/deck1.js'), 'utf8').split('\n').filter(l => l.indexOf('Generado con') < 0);
	const mio = C.exportar([500, 604], 1).split('\n').filter(l => l.indexOf('Generado con') < 0);
	eq(mio.slice(0, 13), real.slice(0, 13).map(l => l.replace(/\r$/, '')), 'cabecera igual que js/datos/deck1.js');
	cierto(/^Game\.deck1 = \[$/.test(mio[13]) && /^\t500, 604,$/.test(mio[14]) && mio[15] === '];');
});

prueba('exportar/importar como JSON {nombre, ids}: ida y vuelta, nombre con corchetes y números, sin cartas', () => {
	const t = C.exportar([604, 7, 500], {nombre: 'Mazo [2] "x" // 99'}), r = C.importar(t);
	eq(JSON.parse(t), {nombre: 'Mazo [2] "x" // 99', ids: [7, 500, 604]});
	eq([r.ids, r.nombre, r.avisos.length], [[7, 500, 604], 'Mazo [2] "x" // 99', 0]);
	eq(C.importar('\ufeff' + t).ids, [7, 500, 604]); eq(JSON.parse(C.exportar([], {})).ids, []); eq(C.importar('[1, 2]').nombre, null);
});

prueba('importar: deck1.js y deck2.js reales, lista de ids, objetos, texto libre y ids inexistentes', () => {
	for (const n of [1, 2]) {
		const texto = fs.readFileSync(path.join(root, 'js/datos/deck' + n + '.js'), 'utf8');
		const real = cargarJs(path.join(root, 'js/datos/deck' + n + '.js'))['deck' + n];
		const r = C.importar(texto);
		eq(r.ids, real, 'mismos ids que al cargarlo el juego'); eq(r.numero, n); eq(r.avisos, []);
	}
	// ida y vuelta: exportar -> importar
	const ids = C.rellenarAlAzar([], 31).ids, vuelta = C.importar(C.exportar(ids, 2));
	eq(vuelta.ids, ids.slice().sort((a, b) => a - b)); eq(vuelta.numero, 2);
	eq(C.importar('[1, 2, 3,]').ids, [1, 2, 3]);
	eq(C.importar('1, 2\n3 4').ids, [1, 2, 3, 4]);
	const o = C.importar('Game.deck1 = [7, {"id": 8, "name": "x", "ranks": [1,2,3,4]}, 99999, "hola"];');
	eq(o.ids, [7, 8]); cierto(o.avisos.length === 3, 'avisos: objeto, inexistente y no válida: ' + o.avisos.length);
	eq(C.importar('// solo un comentario: 5 6\n').ids, [], 'los números de los comentarios no cuentan');
	eq(C.importar('Game.deck1 = [3, 3, 4];').ids, [3, 3, 4], 'las repetidas se conservan para poder avisar');
	eq(C.validar(C.importar('[3, 3]').ids).repetidas, [3]);
});

prueba('mazo legal: legalizar quita desconocidas, repetidas y el exceso de maná (las últimas); js/datos/deck1.js y deck2.js son legales; la cabecera ya no invita a repetir', () => {
	const altas = C.filtrar({manaMin: 9, manaMax: 9}).slice(0, 34).map(c => c.id);   // 306 de maná
	let r = C.legalizar(altas.concat([altas[0], 99999]));
	cierto(C.validar(r.ids).valido, 'legal'); eq(r.ids.length, 33); eq(r.ids, altas.slice(0, 33)); eq(r.quitadas, 3);
	r = C.legalizar([1, 2, 3]); eq(r.ids, [1, 2, 3]); eq(r.quitadas, 0);
	for (const n of [1, 2]) {
		const ids = cargarJs(path.join(root, 'js/datos/deck' + n + '.js'))['deck' + n], v = C.validar(ids);
		cierto(v.valido && ids.length >= 33, 'deck' + n + ': ' + v.mensajes.join(' '));
	}
	const txt = C.exportar([1, 2], 1);
	cierto(!/para tener 2 copias/.test(txt) && /MAZO LEGAL/.test(txt), 'cabecera');
});

console.log(fallas ? fallas + ' FALLA(S), ' + ok + ' OK' : 'Creador de mazos: ' + ok + ' pruebas OK');
process.exit(fallas ? 1 : 0);
