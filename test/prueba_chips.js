// Vínculos chip NFC → carta: js/nfc/chips.js (lista) y js/interfaz/chips_ui.js (pantalla «Vincular cartas»).
// Uso: node test/prueba_chips.js   (solo imprime el resumen y los fallos)
'use strict';
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
const prueba = (n, fn) => { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA ' + n + ': ' + e.message); } };
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
const t = cargar(), G = t.global('Game'), C = G.Chips, U = G.ChipsUI, R = G.Lector.R;
G.instance = t.game;
const els = {}, nodo = () => ({style: {}, hidden: false, innerHTML: '', textContent: '', className: '', value: '', disabled: false, addEventListener() {}, getContext: () => null, querySelector: () => null, querySelectorAll: () => []});
t.sb.document.getElementById = id => els[id] || (els[id] = nodo());
const el = t.sb.document.getElementById;
let guardado = {}, lleno = false;
t.sb.window.localStorage = {getItem: k => (k in guardado ? guardado[k] : null), setItem(k, v) { if (lleno) throw new Error('lleno'); guardado[k] = String(v); }, removeItem(k) { delete guardado[k]; }};
const limpio = pub => { guardado = {}; lleno = false; G.CHIPS = pub || {}; C._cambios = null; };
const A = '04A1B2C3D4E5F6', B = '04A1B2C3D4E5F7';

prueba('ID: formatos admitidos y clases', () => {
	eq([C.normalizar('04:a1:b2:c3:d4:e5:f6'), C.normalizar(' 04 A1-B2 C3 '), C.normalizar('04A1B'), C.normalizar('xyz'), C.normalizar(null)], [A, '04A1B2C3', null, null, null]);
	eq([C.mostrar('04A1B2C3'), C.clase(A), C.clase('04A1B2C3'), C.clase('08A1B2C3')], ['04:A1:B2:C3', 'bien', 'corto', 'azar']);
});
prueba('muchos chips a una carta; cambiar, quitar y conservar al reabrir', () => {
	limpio(); C.vincular(A, 1); C.vincular(B, 1);
	eq([C.deCarta(1), C.cartaDe('04:a1:b2:c3:d4:e5:f6')], [[A, B], 1]);
	C._cambios = null; eq(C.deCarta(1), [A, B], 'guardado en el navegador');
	C.vincular(B, 7); eq([C.cartaDe(B), C.deCarta(1)], [7, [A]]);
	C.quitar(A); eq([C.cartaDe(A), C.deCarta(1)], [0, []]);
	eq([C.vincular('zz', 1).razon, C.vincular(A, 10001).razon, C.vincular('08112233', 1).razon], ['chip', 'carta', 'azar']);
});
prueba('lista publicada: se usa, se cambia y se quita sin tocarla', () => {
	limpio({[A]: 645}); eq(C.cartaDe(A), 645);
	C.quitar(A); eq([C.cartaDe(A), G.CHIPS[A]], [0, 645]);
	C.vincular(A, 645); eq([C.cartaDe(A), guardado['trika.chips']], [645, '{}']);
});
prueba('sin espacio no cambia nada', () => { limpio(); lleno = true; eq([C.vincular(A, 1).razon, C.cartaDe(A)], ['guardar', 0]); });
prueba('descargar y añadir: ida y vuelta, choques y archivos ajenos', () => {
	limpio(); C.vincular(A, 5); C.vincular(B, 3); const txt = C.textoExportar();
	eq(JSON.parse(txt), {[B]: 3, [A]: 5});
	limpio(); eq(JSON.parse(C.textoExportar()), {});
	C.vincular(A, 9); eq(C.importar(txt), {nuevos: 1, iguales: 0, choques: 1, malos: 0}); eq([C.cartaDe(A), C.cartaDe(B)], [9, 3]);
	eq([C.importar('hola'), C.importar('[1]'), C.importar('{"x":1}').malos], [null, null, 1]);
});
prueba('pantalla: elegir, apoyar el chip, guardar y avisar si ya es de otra carta', () => {
	limpio(); el('chips').hidden = true; U.abrir(); U.elegir(645);
	eq([el('chips-guardar').disabled, U.buscar('645', 8)], [true, [645]]);
	eq(G.LectorUI.alLeer({tipo: 2, id: 0, chip: A}), {codigo: R.ELEGIDA, faltan: 0});
	eq([U.chip, el('chips-guardar').disabled, C.cartaDe(A)], [A, false, 0], 'leer no guarda');
	eq([U.guardar(), C.cartaDe(A), U.chip], [true, 645, '']);
	U.elegir(1); U.alLeer({tipo: 2, id: 0, chip: A}); eq([el('chips-guardar').textContent, el('chips-ver').hidden], ['Cambiar de carta', false]);
	eq([U.alLeer({tipo: 2, id: 0, chip: '08112233'}).codigo, U.chip], [R.CHIP_SIN_GRABAR, '']);
	eq(U.alLeer({tipo: 2, id: 0, chip: ''}).codigo, R.CHIP_SIN_GRABAR);
	const n = G.Mazos.datosVistaPrevia(G.Nfc.carta(U.buscar('ar', 1)[0])).nombre.toLowerCase(); if (n.indexOf('ar') < 0) throw new Error('búsqueda por nombre');
	U.cerrar(); eq(U.visible(), false);
});
prueba('juego: el chip vinculado manda sobre el número grabado', () => {
	G.settings.SOLO_CARTAS_CON_CRIATURA = false;   // cartas cualesquiera
	limpio(); C.vincular(A, 645); const M = G.Mazos; M.abrir(); M.nuevo();
	eq([G.LectorUI.alLeer({tipo: 2, id: 0, chip: A}).codigo, M.ed.ids], [R.ANADIDA_AL_MAZO, [645]]);
	G.LectorUI.alLeer({tipo: 1, id: 2, chip: A}); eq(M.ed.ids, [645]);
	G.LectorUI.alLeer({tipo: 1, id: 2, chip: B}); eq(M.ed.ids.indexOf(2) >= 0, true, 'sin vínculo vale el número grabado');
	eq(G.LectorUI.alLeer({tipo: 2, id: 0, chip: B}).codigo, R.CHIP_SIN_GRABAR); M.cerrar();
});
console.log('chips: ' + ok + ' OK, ' + fallas + ' fallas');
process.exit(fallas ? 1 : 0);
