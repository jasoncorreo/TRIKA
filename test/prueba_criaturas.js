// Creador de criaturas (tools/creadores/creador_criaturas.js + .html): reglas, estadísticas, importación y exportación (SQL y criaturas.js).
// Uso: node test/prueba_criaturas.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const K = require('../tools/creadores/creador_criaturas.js');
const root = path.join(__dirname, '..');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(v, msg) { if (!v) throw new Error(msg || 'falso'); }
const c = d => K.nueva(Object.assign({id: 1, nombre: 'Uno', tipo: 2, elemento: 1, lvl: 2}, d));

prueba('tablas: 15 tipos, 9 elementos (0 NEUTRAL), cuotas de 10.000 por elemento y por nivel', () => {
	eq(Object.keys(K.TIPOS).length, 15); eq(K.TIPOS[15], 'Otro'); eq(K.TIPOS[7], 'Féérico'); eq(K.ELEMENTOS[0], 'NEUTRAL'); eq(K.ELEMENTOS[8], 'BOSQUE');
	const suma = o => Object.values(o).reduce((a, b) => a + b, 0);
	eq(suma(K.CUOTA_ELEMENTO), 10000); eq(K.CUOTA_ELEMENTO[0], 5904); eq(K.CUOTA_ELEMENTO[5], 512);
	eq(suma(K.CUOTA_NIVEL), 10000); eq(K.CUOTA_NIVEL[3], 4000);
});
prueba('validar: id 1-10000, nombre obligatorio, tipo 1-15, elemento 0-8, nivel 1-5, IDCarta >= 0', () => {
	eq(K.erroresDe(c(), []), []);
	for (const [d, txt] of [[{id: 0}, 'id'], [{id: 10001}, 'id'], [{nombre: '  '}, 'nombre'], [{tipo: 16}, 'Tipo'], [{elemento: 9}, 'Elemento'], [{lvl: 6}, 'Nivel'], [{idCarta: -1}, 'IDCarta']])
		cierto(K.erroresDe(c(d), []).join().indexOf(txt) >= 0, JSON.stringify(d));
	eq(c({nombre: '  Lobo   gris '}).nombre, 'Lobo gris', 'nombre limpio');
	eq(K.nueva({id: 5, nombre: 'x'}), {id: 5, nombre: 'x', descrip: '', tipo: 15, elemento: 0, lvl: 3, idCarta: 0}, 'valores por defecto');
});
prueba('la criatura no se repite: id y nombre únicos (sin distinguir mayúsculas, tildes ni espacios)', () => {
	const lista = [c({id: 1, nombre: 'Dragón Rojo'}), c({id: 2, nombre: 'Lobo'})];
	cierto(/ya es de/.test(K.erroresDe(c({id: 2, nombre: 'Otro'}), lista).join()), 'id repetido');
	cierto(/ya lo tiene la criatura 1/.test(K.erroresDe(c({id: 3, nombre: '  dragon   ROJO '}), lista).join()), 'nombre repetido');
	eq(K.erroresDe(c({id: 1, nombre: 'Dragón Rojo', lvl: 5}), lista, 1), [], 'editarse a sí misma no es repetición');
	const v = K.validar(lista.concat([c({id: 2, nombre: 'Gato'}), c({id: 9, nombre: 'LOBO'})]));
	cierto(!v.valido); eq(v.idsRepetidos, [2]); eq(v.nombresRepetidos, [[2, 9]]);
	cierto(K.validar(lista).valido);
});
prueba('estadísticas: por nivel y por elemento frente a la cuota (faltan/sobran/porcentaje) y por tipo', () => {
	const lista = [c({id: 1, nombre: 'a', lvl: 1, elemento: 0}), c({id: 2, nombre: 'b', lvl: 3, elemento: 1, tipo: 15}), c({id: 3, nombre: 'c', lvl: 3, elemento: 1})];
	const s = K.estadisticas(lista);
	eq(s.total, 3); eq(s.porNivel[3].cantidad, 2); eq(s.porNivel[3].diferencia, -3998); eq(s.porNivel[3].estado, 'faltan');
	eq(Math.round(s.porNivel[3].porcentaje), 67); eq(s.porElemento[1].cantidad, 2); eq(s.porElemento[0].cuota, 5904); eq(s.porTipo[15].cantidad, 1);
	const muchos = []; for (let i = 1; i <= 513; i++) muchos.push(c({id: i, nombre: 'n' + i, elemento: 4}));
	const e = K.estadisticas(muchos).porElemento[4]; eq([e.diferencia, e.estado], [1, 'sobran']);
	eq(K.validar(lista).sinClasificar, [2]);
});
prueba('imágenes: ####-Nombre.png da id y nombre; desdeImagenes solo crea las que faltan; siguienteId', () => {
	const archivos = ['0.png', '0000-Defecto.png', '7-Lobo gris .png', '0012-Ziphius.png', '13-x.jpg', 'notas.txt', '10001-Fuera.png'];
	eq(K.indiceImagenes(archivos), {7: '7-Lobo gris .png', 12: '0012-Ziphius.png'});
	const n = K.desdeImagenes(archivos, [c({id: 12, nombre: 'Ya existe'})]);
	eq(n.map(x => [x.id, x.nombre, x.tipo]), [[7, 'Lobo gris', 15]]);
	eq(K.siguienteId([c({id: 1}), c({id: 2, nombre: 'b'}), c({id: 4, nombre: 'd'})]), 3);
});
prueba('exportar SQL: MERGE sobre CAR_Criaturas, N\'...\' con comillas escapadas, bloques de 1000, sin tocar la carta', () => {
	const sql = K.exportarSQL([c({id: 2, nombre: "O'Neil", descrip: 'Dice "hola"'}), c({id: 1, nombre: 'Ñandú', idCarta: 57})]);
	cierto(/MERGE CAR_Criaturas AS t/.test(sql) && /BEGIN TRANSACTION;/.test(sql) && /COMMIT TRANSACTION;/.test(sql));
	cierto(sql.indexOf("(1, N'Ñandú', N'', 2, 1, 2)") > 0 && sql.indexOf("(2, N'O''Neil', N'Dice \"hola\"', 2, 1, 2)") > 0, 'filas');
	cierto(sql.indexOf('(1, ') < sql.indexOf('(2, '), 'ordenadas por id');
	cierto(/AS s \(idCriatura, Nombre, Descrip, TipoCriatura, Elemento, Lvl\)/.test(sql) && !/IDCarta/i.test(sql), 'sin IDCarta: ya no existe en la tabla');
	cierto(!/DELETE/i.test(sql), 'no borra');
	const mil = []; for (let i = 1; i <= 2500; i++) mil.push(c({id: i, nombre: 'n' + i}));
	eq((K.exportarSQL(mil).match(/^MERGE /gm) || []).length, 3, '2500 filas = 3 bloques');
});
prueba('criaturas.js: exportar e importar de ida y vuelta; importar filas de SSMS (tabulaciones, títulos, NULL) y CSV; combinar', () => {
	const lista = [c({id: 3, nombre: 'Tres', descrip: 'línea "x"'}), c({id: 1, nombre: 'Uno'})];
	const js = K.exportarJS(lista), sb = {module: {exports: {}}}; vm.runInNewContext(js, sb);
	eq(sb.module.exports.map(x => x.id), [1, 3]); eq(K.importar(js).criaturas, lista.slice().sort((a, b) => a.id - b.id));
	const tsv = 'idCriatura\tNombre\tDescrip\tTipoCriatura\tElemento\tLvl\tidCarta\r\n5\tGrifo\tNULL\t2\t6\t4\t0\r\n6\tLimo verde\tUn limo\t11\t7\t1\t12\r\n';
	const r = K.importar(tsv); eq(r.criaturas, [K.nueva({id: 5, nombre: 'Grifo', descrip: '', tipo: 2, elemento: 6, lvl: 4, idCarta: 0}), K.nueva({id: 6, nombre: 'Limo verde', descrip: 'Un limo', tipo: 11, elemento: 7, lvl: 1, idCarta: 12})]);
	eq(K.importar('7\tSin títulos\t\t3\t0\t5\t44').criaturas[0], K.nueva({id: 7, nombre: 'Sin títulos', tipo: 3, elemento: 0, lvl: 5}), 'sin títulos: orden de la tabla');
	eq(K.importar('id;nombre;tipo;elemento;lvl\n8;"Ogro; grande";8;3;2').criaturas[0].nombre, 'Ogro; grande', 'CSV con comillas');
	const m = K.combinar(lista, [c({id: 3, nombre: 'Tres bis'}), c({id: 9, nombre: 'Nueve'})]);
	eq([m.nuevas, m.cambiadas, m.lista.map(x => x.id).join()], [1, 1, '1,3,9']);
});
prueba('tools/creadores/criaturas.js: se carga, cada criatura tiene datos válidos y las imágenes de img/cards tienen criatura', () => {
	const datos = require('../tools/creadores/criaturas.js');
	cierto(Array.isArray(datos) && datos.length > 0, 'lista');
	for (const x of datos) { const e = K.erroresDe(K.nueva(x), []); if (e.length) throw new Error('criatura ' + x.id + ': ' + e.join(' ')); }
	const sinCriatura = K.desdeImagenes(fs.readdirSync(path.join(root, 'img/cards')), datos.map(K.nueva));
	if (sinCriatura.length) console.log('aviso: ' + sinCriatura.length + ' imágenes de img/cards sin criatura en tools/creadores/criaturas.js (créalas con el creador)');
});
prueba('creador_criaturas.html: carga sus scripts y su código compila', () => {
	const html = fs.readFileSync(path.join(root, 'tools/creadores/creador_criaturas.html'), 'utf8');
	for (const s of ['../../js/datos/imagenes_cartas.js', 'criaturas.js', 'creador_criaturas.js']) cierto(html.indexOf('src="' + s + '"') > 0, s);
	const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
	cierto(scripts.length >= 2); for (const s of scripts) new vm.Script(s.replace(/^<script>|<\/script>$/g, ''));
	for (const id of (html.match(/\$\("([\w-]+)"\)/g) || []).map(x => x.slice(3, -2))) cierto(html.indexOf('id="' + id + '"') > 0, 'falta el elemento #' + id);
});

prueba('criaturas.js es la fuente: se lee aunque los comentarios tengan corchetes; el editor no guarda copias en el navegador ni crea criaturas desde las imágenes; npm run criaturas:sql', () => {
	const js = '/* nota [x] y [1, 2] */\nvar CRIATURAS = [\n\t{"id": 4, "nombre": "Cuatro", "descrip": "", "tipo": 2, "elemento": 0, "lvl": 1, "idCarta": 0}\n];';
	eq(K.importar(js).criaturas.map(x => [x.id, x.nombre]), [[4, 'Cuatro']]);
	const html = fs.readFileSync(path.join(root, 'tools/creadores/creador_criaturas.html'), 'utf8');
	cierto(!/localStorage\.setItem/.test(html), 'sin copia en localStorage'); cierto(!/desdeImagenes\(/.test(html), 'no crea criaturas desde las imágenes');
	cierto(/showOpenFilePicker/.test(html) && /createWritable/.test(html), 'guarda en el archivo conectado');
	const os = require('os'), salida = path.join(os.tmpdir(), 'trika_criaturas_prueba.sql');
	const r = require('child_process').spawnSync(process.execPath, [path.join(root, 'tools/creadores/exportar_criaturas_sql.js'), salida], {encoding: 'utf8'});
	eq(r.status, 0, r.stderr); const sql = fs.readFileSync(salida, 'utf8'); fs.unlinkSync(salida);
	cierto(sql.charCodeAt(0) === 0xFEFF && /MERGE CAR_Criaturas AS t/.test(sql), 'script con BOM y MERGE');
	eq((sql.match(/^\t\(\d+, N'/gm) || []).length, require('../tools/creadores/criaturas.js').length, 'una fila por criatura de criaturas.js');
});

console.log('creador de criaturas: ' + ok + ' pruebas correctas, ' + fallas + ' fallidas');
if (fallas) process.exit(1);
