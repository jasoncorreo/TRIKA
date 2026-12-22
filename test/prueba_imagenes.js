// Ilustraciones de las cartas: formato img/cards/####-Nombre.png, índice js/datos/imagenes_cartas.js y Game.getCardImageFile.
// Uso: node test/prueba_imagenes.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path');
const {indexar, generar} = require('../tools/imagenes_cartas.js');
const cargar = require('./entorno.js');
const raiz = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }

prueba('indexar: ####-Nombre.png, ceros a la izquierda, mayúsculas, rango 0-10000, repetidos e ignorados', () => {
	const r = indexar(['0057-Dragón rojo.png', '57-Otro.png', '0000-Defecto.PNG', '10000-As.png', '10001-Fuera.png', '12.png',
		'0.png', '5-.png', 'notas.txt', '0003-Gato.jpg', '00042-Lobo.png']);
	eq(r.mapa, {0: '0000-Defecto.PNG', 42: '00042-Lobo.png', 57: '0057-Dragón rojo.png', 10000: '10000-As.png'});
	eq(r.repetidos.length, 1, 'id 57 repetido'); eq(r.ignorados.sort(), ['0003-Gato.jpg', '10001-Fuera.png', '12.png', '5-.png', 'notas.txt'].sort());
});
prueba('js/datos/imagenes_cartas.js está al día con img/cards (npm run imagenes)', () => {
	const dir = path.join(raiz, 'img/cards');
	const nombres = fs.existsSync(dir) ? fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isFile()) : [];
	eq(fs.readFileSync(path.join(raiz, 'js/datos/imagenes_cartas.js'), 'utf8'), generar(indexar(nombres).mapa));
	if (!/src="js\/datos\/imagenes_cartas\.js"/.test(fs.readFileSync(path.join(raiz, 'index.html'), 'utf8'))) throw new Error('index.html no carga js/datos/imagenes_cartas.js');
});
prueba('Game.getCardImageFile usa el índice; sin imagen o id fuera de rango, la imagen por defecto (0000-*.png o 0.png)', () => {
	const t = cargar(), G = t.global('Game');
	const antes = G.CARD_IMAGES, criaturaDe = G.CRIATURA_DE;
	G.CRIATURA_DE = {700: {id: 57}, 58: {id: 58}};   // la imagen es la de la criatura de la carta (js/datos/criaturas.js)
	G.CARD_IMAGES = {57: "0057-Dragón 'rojo'.png", 0: '0000-Defecto.png'}; G.updateDefaultCardImage();
	eq(G.DEFAULT_CARD_IMAGE, 'img/cards/0000-Defecto.png');
	eq(G.getCardImageFile(700), 'img/cards/0057-Drag%C3%B3n%20%27rojo%27.png'); eq(G.getCardImageFile('700'), G.getCardImageFile(700));
	for (const id of [57, 58, 0, -1, 10001, 1.5, null, '', true, 'x']) eq(G.getCardImageFile(id), G.DEFAULT_CARD_IMAGE, 'id ' + JSON.stringify(id));
	G.CARD_IMAGES = {}; G.updateDefaultCardImage(); eq(G.DEFAULT_CARD_IMAGE, 'img/cards/0.png', 'sin 0000-*.png: 0.png'); eq(G.getCardImageFile(700), 'img/cards/0.png');
	G.CARD_IMAGES = antes; G.CRIATURA_DE = criaturaDe; G.updateDefaultCardImage();
});

prueba('ilustraciones bajo demanda: al empezar una partida solo se piden las de los dos mazos (no toda la carpeta)', () => {
	const t = cargar(), G = t.global('Game');
	for (const id in G.CARD_IMAGES) if (id > 0) G.CRIATURA_DE[id] = {id: Number(id)};   // como si cada imagen tuviera su carta vinculada
	G.Image.artCache = {}; t.ev('restart()'); const s = t.game.getState();
	const enJuego = new Set(s.player.hand.concat(s.player.deck, s.opponent.hand, s.opponent.deck).map(c => G.getCardImageFile(c.id)).filter(f => f !== G.DEFAULT_CARD_IMAGE));
	const pedidas = Object.keys(G.Image.artCache);
	eq(pedidas.filter(f => !enJuego.has(f)), [], 'solo archivos de cartas de los mazos'); eq(pedidas.length, enJuego.size, 'todas las de los mazos');
	if (Object.keys(G.CARD_IMAGES).length > 60 && pedidas.length >= Object.keys(G.CARD_IMAGES).length - 1) throw new Error('se pidieron todas las ilustraciones');
	const primera = Object.keys(G.CARD_IMAGES).find(k => Number(k) >= 1), f = primera ? G.cardImagePath(G.CARD_IMAGES[primera]) : null;
	if (f) { G.Image.artCache = {}; eq(G.Image.cardArt(f), null, 'aún no cargada: imagen por defecto'); G.Image.artCache[f].img.onload(); eq(G.Image.cardArt(f) === G.Image.artCache[f].img, true, 'cargada: se usa'); }
	eq(G.Image.cardArt(G.DEFAULT_CARD_IMAGE), null, 'la imagen por defecto no se pide aparte');
});

console.log('imágenes: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
