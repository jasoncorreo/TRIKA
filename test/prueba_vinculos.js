// Vínculos carta -> criatura -> habilidad (js/motor/vinculos.js, js/datos/vinculos.js, criaturas.js y habilidades.js).
// Uso: node test/prueba_vinculos.js   (solo imprime el resumen y los fallos). No necesita la base de datos.
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../js/motor/vinculos.js'), T = require('../tools/creadores/traer_base.js'), cargar = require('./entorno.js');
const raiz = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }

/** Datos mínimos válidos: dos cartas, dos criaturas y dos habilidades. */
function datos() {
	return {
		cartas: [{id: 10, name: 'Carta 10', ranks: [1, 2, 3, 4], element: 'VIENTO', level: 3, hability: '', activa: 0, turnos: 0},
			{id: 20, name: 'Carta 20', ranks: [2, 2, 3, 4], element: 'NEUTRAL', level: 1, hability: '', activa: 0, turnos: 0}],
		criaturas: [{id: 2, nombre: 'Pirata', descrip: '', tipo: 9, elemento: 6, nivel: 3}, {id: 3, nombre: 'Aasimar', descrip: '', tipo: 9, elemento: 0, nivel: 1}],
		habilidades: [{id: 7, tipo: 4, activa: 1, turnos: 0, detalle: 'roba una carta.'}, {id: 8, tipo: 1, activa: 4, turnos: 3, detalle: 'ganas 1 de vida.'}],
		vinculos: [{carta: 10, criatura: 2, habilidad: 7}, {carta: 20, criatura: 3, habilidad: 8}]
	};
}
/** Un solo cambio en los datos válidos debe dejar un único error con ese texto. */
function rechaza(cambio, texto) {
	const d = datos(); cambio(d);
	const r = V.validar(d);
	eq(r.errores.length, 1, texto + ': número de errores'); if (r.errores[0].indexOf(texto) < 0) throw new Error('esperado «' + texto + '», obtenido «' + r.errores[0] + '»');
	eq(r.validos.length, d.vinculos.length - 1, 'los demás siguen válidos');
}

prueba('un vínculo válido pone en la carta el nombre, el id de criatura y la habilidad «activador; detalle»; repetirlo no cambia nada', () => {
	const d = datos(), r = V.aplicar(d);
	eq(r.errores, []); eq(r.criaturaDe, {10: 2, 20: 3});
	const c = d.cartas[1]; eq([c.name, c.criatura, c.hability, c.activa, c.turnos], ['Aasimar', 3, 'Mientras esta carta esté en el tablero; ganas 1 de vida.', 4, 3]);
	eq([c.ranks, c.element, c.level], [[2, 2, 3, 4], 'NEUTRAL', 1], 'valores, elemento y nivel no cambian');
	const antes = JSON.stringify(d.cartas); V.aplicar(d); eq(JSON.stringify(d.cartas), antes);
});
prueba('se rechazan: nivel o elemento distintos, sin habilidad, activador inválido e ids que no existen', () => {
	rechaza(d => { d.criaturas[0].nivel = 4; }, 'nivel distinto');
	rechaza(d => { d.criaturas[0].elemento = 1; }, 'elemento distinto');
	rechaza(d => { d.vinculos[0].habilidad = 0; }, 'no tiene habilidad');
	rechaza(d => { d.habilidades[0].activa = 0; }, 'activador');
	rechaza(d => { d.vinculos[0].carta = 99; }, 'la carta 99 no existe');
	rechaza(d => { d.vinculos[0].criatura = 99; }, 'criatura 99');
	rechaza(d => { d.vinculos[0].habilidad = 99; }, 'habilidad 99');
});
prueba('nada se repite: ni carta, ni criatura, ni habilidad, ni nombre de criatura; una carta descartada no cambia', () => {
	rechaza(d => { d.vinculos[1].habilidad = 7; }, 'la habilidad 7 ya se usa');
	rechaza(d => { d.criaturas[1].nombre = 'PIRATA'; }, 'el nombre');
	rechaza(d => { d.vinculos.push({carta: 10, criatura: 2, habilidad: 7}); }, 'la carta 10 ya se usa');
	const d = datos(); d.criaturas[0].nivel = 5; V.aplicar(d); eq([d.cartas[0].name, d.cartas[0].criatura], ['Carta 10', undefined]);
});
prueba('datos del juego: todos los vínculos son válidos, sin criaturas ni habilidades de sobra (npm run vinculos)', () => {
	const G = {}; for (const f of ['cartas', 'vinculos', 'criaturas', 'habilidades']) Object.assign(G, T.leer(path.join(raiz, 'js/datos/' + f + '.js')));
	const r = V.validar({cartas: G.CARTAS, criaturas: G.CRIATURAS, habilidades: G.HABILIDADES, vinculos: G.VINCULOS});
	eq(r.errores, []); eq(r.validos.length, G.VINCULOS.length);
	eq(G.CRIATURAS.map(c => c.id), T.ids(G.VINCULOS, 'criatura')); eq(G.HABILIDADES.map(h => h.id), T.ids(G.VINCULOS, 'habilidad'));
	const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
	for (const f of ['datos/vinculos', 'datos/criaturas', 'datos/habilidades', 'motor/vinculos']) if (html.indexOf('src="js/' + f + '.js"') < 0) throw new Error('index.html no carga js/' + f + '.js');
});
prueba('en el juego: la carta vinculada muestra nombre, habilidad e imagen de su criatura; sin criatura, la imagen por defecto', () => {
	const t = cargar(), G = t.global('Game'), libre = n => { for (let i = n; ; i++) if (!G.CRIATURA_DE[i] && !G.CARTAS[i - 1].hability) return i; };
	const a = libre(500), carta = G.CARTAS[a - 1], EL = V.ELEMENTOS.indexOf(carta.element), img = Object.keys(G.CARD_IMAGES).map(Number).find(n => n > 0 && n !== a);
	eq(G.getCardImageFile(img === 500 ? 501 : a), G.DEFAULT_CARD_IMAGE, 'sin criatura');
	G.VINCULOS = [{carta: a, criatura: img, habilidad: 7}]; G.CRIATURAS = [{id: img, nombre: 'Prueba', descrip: '', tipo: 1, elemento: EL, nivel: carta.level}];
	G.HABILIDADES = [{id: 7, tipo: 4, activa: 1, turnos: 0, detalle: 'roba una carta.'}]; G.loadDecks();
	eq(G.getCardImageFile(a), G.cardImagePath(G.CARD_IMAGES[img]));
	eq(t.global('(function() { var c = new Card(Engine.resolveDeck([' + a + '], Game.CARTAS)[0]); return [c.name, Game.abilityText(c)]; })()'), ['Prueba', 'Al colocar esta carta en el tablero; roba una carta.']);
});
prueba('traer_base: solo ids enteros positivos llegan a la consulta; los archivos generados se pueden leer', () => {
	eq(T.ids([{criatura: 5}, {criatura: 2}, {criatura: 5}, {criatura: '1); DROP'}, {criatura: -1}, {criatura: 1.5}], 'criatura'), [2, 5]);
	const d = datos(), g = T.generar(d.criaturas, d.habilidades), G = {}; new Function('Game', g['criaturas.js'] + g['habilidades.js'])(G);
	eq(G.CRIATURAS, d.criaturas); eq(G.HABILIDADES, d.habilidades);
	const codigo = fs.readFileSync(path.join(raiz, 'tools/creadores/traer_base.js'), 'utf8');
	if (/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|TRUNCATE)\s+(INTO|FROM|TABLE|dbo|CAR_)/i.test(codigo)) throw new Error('la base es de solo lectura');
});

console.log('vínculos: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
