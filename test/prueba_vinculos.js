// Criaturas y sus vínculos carta -> criatura -> habilidad (js/motor/vinculos.js) y sincronización con la base (tools/creadores/traer_base.js).
// Uso: node test/prueba_vinculos.js   (solo imprime el resumen y los fallos). No necesita la base de datos.
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../js/motor/vinculos.js'), T = require('../tools/creadores/traer_base.js'), cargar = require('./entorno.js');
const raiz = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }

/** Datos mínimos válidos: dos cartas, tres criaturas (completa, sin habilidad y sin carta) y dos habilidades. */
function datos() {
	return {
		cartas: [{id: 10, name: 'Carta 10', ranks: [1, 2, 3, 4], element: 'VIENTO', level: 3, hability: '', activa: 0, turnos: 0},
			{id: 20, name: 'Carta 20', ranks: [2, 2, 3, 4], element: 'NEUTRAL', level: 1, hability: '', activa: 0, turnos: 0}],
		criaturas: [{id: 2, nombre: 'Pirata', descrip: '', tipo: 9, elemento: 6, nivel: 3, carta: 10, habilidad: 8},
			{id: 3, nombre: 'Aasimar', descrip: '', tipo: 9, elemento: 0, nivel: 1, carta: 20, habilidad: 0},
			{id: 4, nombre: 'Lobo', descrip: '', tipo: 2, elemento: 1, nivel: 5, carta: 0, habilidad: 0}],
		habilidades: [{id: 7, tipo: 4, activa: 1, turnos: 0, detalle: 'roba una carta.'}, {id: 8, tipo: 1, activa: 4, turnos: 3, detalle: 'ganas 1 de vida.'}]
	};
}
/** Un solo cambio en los datos válidos debe dejar un único error con ese texto. */
function rechaza(cambio, texto) {
	const d = datos(); cambio(d);
	const r = V.validar(d);
	eq(r.errores.length, 1, texto + ': número de errores'); if (r.errores[0].indexOf(texto) < 0) throw new Error('esperado «' + texto + '», obtenido «' + r.errores[0] + '»');
}

prueba('la carta recibe nombre, criatura y habilidad «activador; detalle»; sin habilidad solo nombre y criatura; repetirlo no cambia nada', () => {
	const d = datos(), r = V.aplicar(d);
	eq(r.errores, []); eq([r.validos.length, r.sinHabilidad, r.sinCarta], [2, 1, 1]); eq([r.criaturaDe[10].id, r.criaturaDe[20].id], [2, 3]);
	const [a, b] = d.cartas;
	eq([a.name, a.criatura, a.habilidad, a.hability, a.activa, a.turnos], ['Pirata', 2, 8, 'Mientras esta carta esté en el tablero; ganas 1 de vida.', 4, 3]);
	eq([b.name, b.criatura, b.habilidad, b.hability, b.activa], ['Aasimar', 3, undefined, '', 0]);
	eq([a.ranks, a.element, a.level], [[1, 2, 3, 4], 'VIENTO', 3], 'valores, elemento y nivel no cambian');
	const antes = JSON.stringify(d.cartas); V.aplicar(d); eq(JSON.stringify(d.cartas), antes);
});
prueba('se rechazan: nivel, elemento o tipo inválidos, activador inválido e ids que no existen; la carta descartada no cambia', () => {
	rechaza(d => { d.criaturas[0].nivel = 4; }, 'nivel distinto');
	rechaza(d => { d.criaturas[0].elemento = 1; }, 'elemento distinto');
	rechaza(d => { d.criaturas[2].tipo = 16; }, 'tipo');
	rechaza(d => { d.criaturas[2].nombre = ' '; }, 'no tiene nombre');
	rechaza(d => { d.habilidades[1].activa = 0; }, 'activador');
	rechaza(d => { d.criaturas[0].carta = 99; }, 'la carta 99 no existe');
	rechaza(d => { d.criaturas[0].habilidad = 99; }, 'la habilidad 99 no existe');
	const d = datos(); d.criaturas[0].nivel = 5; V.aplicar(d); eq([d.cartas[0].name, d.cartas[0].criatura], ['Carta 10', undefined]);
});
prueba('nada se repite: ni id, ni carta, ni habilidad, ni nombre de criatura', () => {
	rechaza(d => { d.criaturas[2].habilidad = 8; }, 'la habilidad 8 ya la tiene la criatura 2');
	rechaza(d => { d.criaturas[2].nombre = 'PIRATA'; }, 'ya lo tiene la criatura 2');
	rechaza(d => { d.criaturas[2].id = 2; }, 'el id se repite');
	rechaza(d => { Object.assign(d.criaturas[2], {carta: 10, elemento: 6, nivel: 3}); }, 'la carta 10 ya la tiene la criatura 2');
});
prueba('datos del juego: criaturas y vínculos válidos, solo las habilidades asignadas, y sin lista de vínculos a mano', () => {
	const G = {}; for (const f of ['cartas', 'criaturas', 'habilidades']) Object.assign(G, T.leer(path.join(raiz, 'js/datos/' + f + '.js')));
	const r = V.validar({cartas: G.CARTAS, criaturas: G.CRIATURAS, habilidades: G.HABILIDADES});
	eq(r.errores, []); if (!G.CRIATURAS.length) throw new Error('sin criaturas');
	eq(G.HABILIDADES.map(h => h.id), G.CRIATURAS.map(k => k.habilidad).filter(Boolean).sort((a, b) => a - b));
	const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
	for (const f of ['datos/criaturas', 'datos/habilidades', 'motor/vinculos']) if (html.indexOf('src="js/' + f + '.js"') < 0) throw new Error('index.html no carga js/' + f + '.js');
	if (fs.existsSync(path.join(raiz, 'js/datos/vinculos.js')) || html.indexOf('datos/vinculos') > 0) throw new Error('js/datos/vinculos.js no debe volver: la fuente es la base');
});
prueba('en el juego: nombre, imagen, habilidad y ficha de la criatura; sin criatura, «Carta N» e imagen por defecto; la carta en juego lleva los ids', () => {
	const t = cargar(), G = t.global('Game'), M = G.Mazos, libre = G.CARTAS.find(c => c.id >= 500 && !c.hability), a = libre.id;
	const img = Object.keys(G.CARD_IMAGES).map(Number).find(n => n > 0 && n !== a), otra = a + 1;
	const k = {id: img, nombre: 'Prueba', descrip: 'Una prueba.', tipo: 5, elemento: V.ELEMENTOS.indexOf(libre.element), nivel: libre.level, carta: a, habilidad: 0};
	G.CRIATURAS = [k]; G.HABILIDADES = []; G.loadDecks();
	const enJuego = () => t.global('(function() { var c = new Card(Engine.resolveDeck([' + a + '], Game.CARTAS)[0]); return [c.name, Game.abilityText(c)]; })()');
	eq(G.getCardImageFile(a), G.cardImagePath(G.CARD_IMAGES[img])); eq(G.getCardImageFile(otra), G.DEFAULT_CARD_IMAGE, 'sin criatura');
	eq(enJuego()[0], 'Prueba');
	let d = M.datosVistaPrevia(libre); eq([d.nombre, d.criatura, d.descripcion, d.habilidad], ['Prueba', 'Dragón', 'Una prueba.', 'Habilidad pendiente']);
	eq([M.datosVistaPrevia(G.CARTAS[otra - 1]).criatura, M.datosVistaPrevia(G.CARTAS[otra - 1]).habilidad], ['', 'Sin habilidad']);
	k.habilidad = 7; G.HABILIDADES = [{id: 7, tipo: 4, activa: 1, turnos: 0, detalle: 'roba una carta.'}]; G.loadDecks();   // llega la habilidad: sin tocar código
	eq(enJuego(), ['Prueba', 'Al colocar esta carta en el tablero; roba una carta.']);
	eq(t.global('(function() { var c = Engine.makeCard(Engine.resolveDeck([' + a + '], Game.CARTAS)[0]); return [c.criatura, c.habilidad, c.activa]; })()'), [img, 7, 1]);
});
prueba('traer_base: la carta de cada criatura sale de CAR_Deck.Criatura; una criatura, una carta; no usa IDCarta', () => {
	const base = (cr, ca) => T.resolverCartas({criaturas: cr.map(id => ({id, nombre: 'n' + id, habilidad: 0})), cartas: ca.map(([id, criatura]) => ({id, criatura}))});
	const r = base([1, 2, 3], [[1, 2], [5, 0], [20, 3]]); eq(r.errores, []); eq(r.criaturas.map(k => k.carta), [0, 1, 20]);
	eq(Object.keys(r.criaturas[0]), ['id', 'nombre', 'carta', 'habilidad'], 'orden de los campos');
	eq(base([3], [[20, 3], [21, 3]]).errores.length, 1, 'en dos cartas'); eq(base([], [[20, 3]]).errores.length, 1, 'criatura inexistente');
	if (/ISNULL\(IDCarta/.test(fs.readFileSync(path.join(raiz, 'tools/creadores/traer_base.js'), 'utf8'))) throw new Error('IDCarta ya no existe en CAR_Criaturas');
});
prueba('traer_base: detecta cartas distintas de la base; los archivos generados se leen; la consulta es de solo lectura', () => {
	const j = [{id: 1, ranks: [1, 1, 1, 1], element: 'FUEGO', level: 2, set: 3, rarity: 7}], b = {id: 1, a: 1, b: 1, c: 1, d: 1, elemento: 1, nivel: 2, set: 3, rareza: 7};
	eq(T.compararCartas(j, [b]), []); eq(T.compararCartas(j, [Object.assign({}, b, {nivel: 4})]).length, 1);
	const d = datos(), g = T.generar(d.criaturas, d.habilidades), G = {}; new Function('Game', g['criaturas.js'] + g['habilidades.js'].replace('"use strict";', ''))(G);
	eq(G.CRIATURAS, d.criaturas); eq(G.HABILIDADES, d.habilidades);
	for (const f of ['traer_base', 'traer_mazos', 'comprobar_base']) if (/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|TRUNCATE)\s+(INTO|FROM|TABLE|dbo|CAR_)/i.test(fs.readFileSync(path.join(raiz, 'tools/creadores/' + f + '.js'), 'utf8'))) throw new Error('la base es de solo lectura: ' + f);
});
prueba('copia del creador de criaturas: se renueva sola, salvo que tenga cambios propios que no están en la base', () => {
	const d = datos(), uno = T.archivoCreador(d.criaturas); d.criaturas[0].nombre = 'Corsario'; const dos = T.archivoCreador(d.criaturas);
	eq(T.creadorEditado(uno, dos), false, 'intacta'); eq(T.creadorEditado(uno.replace(/\n/g, '\r\n'), dos), false, 'CRLF');
	eq(T.creadorEditado(uno.replace('Lobo', 'Loba'), dos), true, 'tocada a mano'); eq(T.creadorEditado(uno.slice(uno.indexOf('\n') + 1), dos), true, 'guardada por el editor');
	eq(T.creadorEditado(dos.slice(dos.indexOf('\n') + 1), dos), false, 'guardada por el editor y ya pasada a la base');
	eq(require('../tools/creadores/creador_criaturas.js').importar(uno).criaturas.length, 3, 'el creador la lee');
});

console.log('vínculos: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
