// Criaturas y su vínculo carta -> criatura (js/motor/vinculos.js) y sincronización con la base (tools/creadores/traer_base.js).
// Uso: node test/prueba_vinculos.js   (solo imprime el resumen y los fallos). No necesita la base de datos.
'use strict';
const fs = require('fs'), path = require('path');
const V = require('../js/motor/vinculos.js'), T = require('../tools/creadores/traer_base.js'), cargar = require('./entorno.js');
const raiz = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }

/** Datos mínimos válidos: dos cartas, tres criaturas (la última, sin carta). */
function datos() {
	return {
		cartas: [{id: 10, name: 'Carta 10', ranks: [1, 2, 3, 4], element: 'VIENTO', level: 3},
			{id: 20, name: 'Carta 20', ranks: [2, 2, 3, 4], element: 'NEUTRAL', level: 1}],
		criaturas: [{id: 2, nombre: 'Pirata', descrip: '', tipo: 9, elemento: 6, nivel: 3, carta: 10},
			{id: 3, nombre: 'Aasimar', descrip: '', tipo: 9, elemento: 0, nivel: 1, carta: 20},
			{id: 4, nombre: 'Lobo', descrip: '', tipo: 2, elemento: 1, nivel: 5, carta: 0}]
	};
}
/** Un solo cambio en los datos válidos debe dejar un único error con ese texto. */
function rechaza(cambio, texto) {
	const d = datos(); cambio(d);
	const r = V.validar(d);
	eq(r.errores.length, 1, texto + ': número de errores'); if (r.errores[0].indexOf(texto) < 0) throw new Error('esperado «' + texto + '», obtenido «' + r.errores[0] + '»');
}

prueba('la carta recibe el nombre y el id de su criatura; repetirlo no cambia nada', () => {
	const d = datos(), r = V.aplicar(d);
	eq(r.errores, []); eq([r.validos.length, r.sinCarta], [2, 1]); eq([r.criaturaDe[10].id, r.criaturaDe[20].id], [2, 3]);
	const [a, b] = d.cartas;
	eq([a.name, a.criatura, b.name, b.criatura], ['Pirata', 2, 'Aasimar', 3]); eq(Object.keys(a), ['id', 'name', 'ranks', 'element', 'level', 'criatura'], 'ni un campo más');
	eq([a.ranks, a.element, a.level], [[1, 2, 3, 4], 'VIENTO', 3], 'valores, elemento y nivel no cambian');
	const antes = JSON.stringify(d.cartas); V.aplicar(d); eq(JSON.stringify(d.cartas), antes);
});
prueba('se rechazan: nivel, elemento o tipo inválidos e ids que no existen; la carta descartada no cambia', () => {
	rechaza(d => { d.criaturas[0].nivel = 4; }, 'nivel distinto');
	rechaza(d => { d.criaturas[0].elemento = 1; }, 'elemento distinto');
	rechaza(d => { d.criaturas[2].tipo = 16; }, 'tipo');
	rechaza(d => { d.criaturas[2].nombre = ' '; }, 'no tiene nombre');
	rechaza(d => { d.criaturas[0].carta = 99; }, 'la carta 99 no existe');
	const d = datos(); d.criaturas[0].nivel = 5; V.aplicar(d); eq([d.cartas[0].name, d.cartas[0].criatura], ['Carta 10', undefined]);
});
prueba('nada se repite: ni id, ni carta, ni nombre de criatura', () => {
	rechaza(d => { d.criaturas[2].nombre = 'PIRATA'; }, 'ya lo tiene la criatura 2');
	rechaza(d => { d.criaturas[2].id = 2; }, 'el id se repite');
	rechaza(d => { Object.assign(d.criaturas[2], {carta: 10, elemento: 6, nivel: 3}); }, 'la carta 10 ya la tiene la criatura 2');
});
prueba('datos del juego: criaturas y vínculos válidos, y sin lista de vínculos a mano', () => {
	const G = {}; for (const f of ['cartas', 'criaturas']) Object.assign(G, T.leer(path.join(raiz, 'js/datos/' + f + '.js')));
	const r = V.validar({cartas: G.CARTAS, criaturas: G.CRIATURAS});
	eq(r.errores, []); if (!G.CRIATURAS.length) throw new Error('sin criaturas');
	const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
	for (const f of ['datos/criaturas', 'motor/vinculos']) if (html.indexOf('src="js/' + f + '.js"') < 0) throw new Error('index.html no carga js/' + f + '.js');
	if (fs.existsSync(path.join(raiz, 'js/datos/vinculos.js')) || html.indexOf('datos/vinculos') > 0) throw new Error('js/datos/vinculos.js no debe volver: la fuente es la base');
});
prueba('en el juego: nombre, imagen y ficha de la criatura; sin criatura, «Carta N» e imagen por defecto; la carta en juego lleva el id', () => {
	const t = cargar(), G = t.global('Game'), M = G.Mazos, libre = G.CARTAS.find(c => c.id >= 500), a = libre.id;
	const img = Object.keys(G.CARD_IMAGES).map(Number).find(n => n > 0 && n !== a), otra = a + 1;
	const k = {id: img, nombre: 'Prueba', descrip: 'Una prueba.', tipo: 5, elemento: V.ELEMENTOS.indexOf(libre.element), nivel: libre.level, carta: a};
	G.CRIATURAS = [k]; G.loadDecks();
	const enJuego = () => t.global('(function() { var c = new Card(Engine.resolveDeck([' + a + '], Game.CARTAS)[0]); return [c.name, Game.resumenCarta(c)]; })()');
	eq(G.getCardImageFile(a), G.cardImagePath(G.CARD_IMAGES[img])); eq(G.getCardImageFile(otra), G.DEFAULT_CARD_IMAGE, 'sin criatura');
	eq(enJuego(), ['Prueba', 'Coste ' + t.global('Engine').manaCost(libre.ranks) + ' · Nivel ' + libre.level + ' · ' + M.ELEM_NOMBRE[libre.element]]);
	const d = M.datosVistaPrevia(libre); eq([d.nombre, d.criatura, d.descripcion], ['Prueba', 'Dragón', 'Una prueba.']);
	eq(M.datosVistaPrevia(G.CARTAS[otra - 1]).criatura, '');
	eq(t.global('(function() { var c = Engine.makeCard(Engine.resolveDeck([' + a + '], Game.CARTAS)[0]); return c.criatura; })()'), img);
});
prueba('traer_base: la carta de cada criatura sale de CAR_Deck.Criatura; una criatura, una carta; no usa IDCarta', () => {
	const base = (cr, ca) => T.resolverCartas({criaturas: cr.map(id => ({id, nombre: 'n' + id})), cartas: ca.map(([id, criatura]) => ({id, criatura}))});
	const r = base([1, 2, 3], [[1, 2], [5, 0], [20, 3]]); eq(r.errores, []); eq(r.criaturas.map(k => k.carta), [0, 1, 20]);
	eq(Object.keys(r.criaturas[0]), ['id', 'nombre', 'carta'], 'orden de los campos');
	eq(base([3], [[20, 3], [21, 3]]).errores.length, 1, 'en dos cartas'); eq(base([], [[20, 3]]).errores.length, 1, 'criatura inexistente');
	if (/ISNULL\(IDCarta/.test(fs.readFileSync(path.join(raiz, 'tools/creadores/traer_base.js'), 'utf8'))) throw new Error('IDCarta ya no existe en CAR_Criaturas');
});
prueba('traer_base: detecta cartas distintas de la base; los archivos generados se leen; la consulta es de solo lectura', () => {
	const j = [{id: 1, ranks: [1, 1, 1, 1], element: 'FUEGO', level: 2, set: 3, rarity: 7}], b = {id: 1, a: 1, b: 1, c: 1, d: 1, elemento: 1, nivel: 2, set: 3, rareza: 7};
	eq(T.compararCartas(j, [b]), []); eq(T.compararCartas(j, [Object.assign({}, b, {nivel: 4})]).length, 1);
	const d = datos(), g = T.generar(d.criaturas), G = {}; new Function('Game', g['criaturas.js'])(G); eq(Object.keys(g), ['criaturas.js']);
	eq(G.CRIATURAS, d.criaturas);
	for (const f of ['traer_base', 'traer_mazos', 'comprobar_base']) if (/\b(INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|TRUNCATE)\s+(INTO|FROM|TABLE|dbo|CAR_)/i.test(fs.readFileSync(path.join(raiz, 'tools/creadores/' + f + '.js'), 'utf8'))) throw new Error('la base es de solo lectura: ' + f);
});
prueba('copia del creador de criaturas: se renueva sola, salvo que tenga cambios propios que no están en la base', () => {
	const d = datos(), uno = T.archivoCreador(d.criaturas); d.criaturas[0].nombre = 'Corsario'; const dos = T.archivoCreador(d.criaturas);
	eq(T.creadorEditado(uno, dos), false, 'intacta'); eq(T.creadorEditado(uno.replace(/\n/g, '\r\n'), dos), false, 'CRLF');
	eq(T.creadorEditado(uno.replace('Lobo', 'Loba'), dos), true, 'tocada a mano'); eq(T.creadorEditado(uno.slice(uno.indexOf('\n') + 1), dos), true, 'guardada por el editor');
	eq(T.creadorEditado(dos.slice(dos.indexOf('\n') + 1), dos), false, 'guardada por el editor y ya pasada a la base');
	eq(require('../tools/creadores/creador_criaturas.js').importar(uno).criaturas.length, 3, 'el creador la lee');
});

prueba('sin habilidades (decisión del usuario, 1-ene-2027): ni en los datos, ni en ningún texto del juego, ni en las consultas a la base', () => {
	const C = T.leer(path.join(raiz, 'js/datos/cartas.js')).CARTAS, K = T.leer(path.join(raiz, 'js/datos/criaturas.js')).CRIATURAS;
	eq([...new Set([].concat(...C.map(Object.keys)))].sort(), ['element', 'id', 'level', 'mazo', 'name', 'ranks', 'rarity', 'set'], 'campos de las cartas');
	eq([...new Set([].concat(...K.map(Object.keys)))].sort(), ['carta', 'descrip', 'elemento', 'id', 'nivel', 'nombre', 'tipo'], 'campos de las criaturas');
	const sin = f => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'])\/\/.*$/gm, '$1');   // sin comentarios
	const mira = d => fs.readdirSync(d, {withFileTypes: true}).forEach(x => {
		const f = path.join(d, x.name);
		if (x.isDirectory()) { if (x.name !== 'lib' && x.name !== 'img') mira(f); return; }
		if (!/\.(js|html|css)$/.test(x.name) || /(motor.engine|datos.criaturas)\.js$/.test(f)) return;   // el motor conserva el mecanismo, apagado; una criatura lleva la palabra en su descripción
		if (/habilidad|hability/i.test(sin(f))) throw new Error(path.relative(raiz, f) + ' habla de habilidades');
	});
	['js', 'basico'].forEach(d => mira(path.join(raiz, d)));
	['index.html', 'revision/index.html'].forEach(f => { if (/habilidad/i.test(fs.readFileSync(path.join(raiz, f), 'utf8'))) throw new Error(f + ' habla de habilidades'); });
	if (fs.existsSync(path.join(raiz, 'js/datos/habilidades.js'))) throw new Error('js/datos/habilidades.js no debe volver');
	if (/IDHabilidad|CAR_Habilidad/.test(sin(path.join(raiz, 'tools/creadores/traer_base.js')))) throw new Error('traer_base lee habilidades');
});

console.log('vínculos: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
