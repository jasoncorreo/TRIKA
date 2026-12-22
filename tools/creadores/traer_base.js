// Sincroniza el juego con la base TRIKA (SOLO LECTURA: únicamente SELECT). La base es la única fuente de las criaturas, sus
// vínculos (carta y habilidad), y los mazos hechos. Escribe:
//   js/datos/criaturas.js            todas las criaturas de CAR_Criaturas, con su carta y su habilidad (0 = sin asignar)
//   js/datos/habilidades.js          las habilidades asignadas a alguna criatura
//   js/datos/cartas.js               solo la marca de los mazos hechos (traer_mazos.js)
//   tools/creadores/criaturas.js     copia de trabajo del creador de criaturas (si no tiene cambios propios sin pasar a la base)
// Si algo no cuadra (nivel, elemento, repetidos, los dos campos del vínculo...), explica qué es y no escribe nada.
// Uso: npm run base            (servidor .\SQLEXPRESS, autenticación de Windows; requiere sqlcmd; también lo corre npm run compilar)
//      npm run base -- --creador     reemplaza también la copia del creador aunque tenga cambios propios
// Salida: 0 bien; 1 datos no válidos; 2 no se pudo leer la base.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), crypto = require('crypto'), {spawnSync} = require('child_process');
const V = require('../../js/motor/vinculos.js'), K = require('./creador_criaturas.js');
const RAIZ = path.join(__dirname, '../..'), DATOS = path.join(RAIZ, 'js/datos');
const SERVIDOR = process.env.TRIKA_SQL || '.\\SQLEXPRESS';
const CREADOR = path.join(__dirname, 'criaturas.js');

/** Datos `Game.X` de un archivo de js/datos. */
function leer(archivo) {
	const sb = {Game: {}};
	vm.runInNewContext(fs.readFileSync(archivo, 'utf8'), sb, {filename: archivo});
	return sb.Game;
}

/** Filas de un SELECT, por JSON. La salida va a un archivo UTF-16 (-u): por la consola sqlcmd parte el texto y daña tildes sueltas. */
function consultar(select) {
	const tmp = path.join(os.tmpdir(), 'trika_base_' + process.pid + '.txt');
	const r = spawnSync('sqlcmd', ['-S', SERVIDOR, '-E', '-C', '-l', '10', '-K', 'ReadOnly', '-d', 'TRIKA', '-b', '-u', '-o', tmp, '-y', '0', '-Q',
		'SET NOCOUNT ON; ' + select + ' FOR JSON PATH, INCLUDE_NULL_VALUES;'], {encoding: 'utf8', maxBuffer: 1 << 28});
	const salida = fs.existsSync(tmp) ? fs.readFileSync(tmp, 'utf16le').replace(/^\uFEFF/, '') : '';
	fs.rmSync(tmp, {force: true});
	if (r.error || r.status !== 0) throw Object.assign(new Error('No se pudo leer la base: ' + (r.error ? r.error.message : (r.stderr || salida).trim())), {sinBase: true});
	const texto = salida.replace(/[\r\n]+/g, '').trim();
	if (texto.indexOf('\uFFFD') >= 0) throw new Error('La base devolvió caracteres dañados; no se escribió nada.');
	return texto ? JSON.parse(texto) : [];
}

/** Lo que el juego necesita de la base, tal como está en las tablas. */
function leerBase() {
	return {
		criaturas: consultar('SELECT idCriatura AS id, Nombre AS nombre, Descrip AS descrip, TipoCriatura AS tipo, Elemento AS elemento, Lvl AS nivel, ' +
			'ISNULL(IDCarta, 0) AS carta, ISNULL(IDHabilidad, 0) AS habilidad FROM dbo.CAR_Criaturas ORDER BY idCriatura'),
		habilidades: consultar('SELECT ID AS id, Tipo AS tipo, Activa AS activa, Turnos AS turnos, LTRIM(RTRIM(Detalle)) AS detalle FROM dbo.CAR_Habilidad ' +
			'WHERE ID IN (SELECT IDHabilidad FROM dbo.CAR_Criaturas) ORDER BY ID'),
		cartas: consultar('SELECT ID AS id, ValA AS a, ValB AS b, ValC AS c, ValD AS d, Elemento AS elemento, Lvl AS nivel, NoSet AS [set], Rareza AS rareza, ' +
			'ISNULL(Criatura, 0) AS criatura FROM dbo.CAR_Deck ORDER BY ID'),
		mazos: consultar('SELECT ID AS id, Mazo AS mazo FROM dbo.TEMP_CAR_Deck ORDER BY ID')
	};
}

/**
 * Criaturas con su carta ya resuelta. El vínculo está en dos campos (CAR_Criaturas.IDCarta y CAR_Deck.Criatura) y deben coincidir.
 * IDCarta = 1 es también el relleno antiguo de «sin asignar»: solo cuenta si la carta 1 señala a esa criatura.
 * @return {{criaturas: Array, errores: string[]}}
 */
function resolverCartas(base) {
	const errores = [], criaturaDe = {}, porId = {};
	for (const c of base.cartas) if (c.criatura) criaturaDe[c.id] = c.criatura;
	const criaturas = base.criaturas.map(k => Object.assign({}, k, {carta: (k.carta === 1 && criaturaDe[1] !== k.id) ? 0 : k.carta}));
	for (const k of criaturas) {
		porId[k.id] = k;
		if (k.carta && criaturaDe[k.carta] !== k.id) errores.push('criatura ' + k.id + ' «' + k.nombre + '»: su IDCarta es ' + k.carta + ', pero en CAR_Deck la carta ' +
			k.carta + ' tiene ' + (criaturaDe[k.carta] ? 'la criatura ' + criaturaDe[k.carta] : 'Criatura = 0'));
	}
	for (const id in criaturaDe) {
		const k = porId[criaturaDe[id]];
		if (!k) errores.push('carta ' + id + ': su criatura ' + criaturaDe[id] + ' no existe');
		else if (k.carta !== Number(id)) errores.push('carta ' + id + ': en CAR_Deck tiene la criatura ' + k.id + ' «' + k.nombre + '», cuyo IDCarta es ' + k.carta);
	}
	return {criaturas, errores};
}

/** Cartas del juego que no son iguales a las de la base (valores, elemento, nivel, set o rareza). */
function compararCartas(delJuego, deLaBase) {
	const clave = (id, r, e, n, s, z) => [id, r.join('-'), e, n, s, z].join('|');
	const en = new Set(deLaBase.map(c => clave(c.id, [c.a, c.b, c.c, c.d], V.ELEMENTOS[c.elemento], c.nivel, c.set, c.rareza)));
	const mal = delJuego.filter(c => !en.has(clave(c.id, c.ranks, c.element, c.level, c.set, c.rarity))).map(c => c.id);
	const errores = [];
	if (delJuego.length !== deLaBase.length) errores.push('la base tiene ' + deLaBase.length + ' cartas y el juego ' + delJuego.length);
	if (mal.length) errores.push(mal.length + ' cartas del juego no son iguales a las de la base (valores, elemento, nivel, set o rareza): ' + mal.slice(0, 10).join(', ') + (mal.length > 10 ? '...' : ''));
	return errores;
}

function archivoJs(nombre, comentario, filas) {
	return '"use strict";\n\n/* GENERADO por tools/creadores/traer_base.js (npm run base) desde la base TRIKA: no editar a mano.\n' + comentario + ' */\n' +
		'Game.' + nombre + ' = [' + filas.map(f => '\n\t' + JSON.stringify(f)).join(',') + '\n];\n';
}

function generar(criaturas, habilidades) {
	return {
		'criaturas.js': archivoJs('CRIATURAS', ' * CRIATURA (CAR_Criaturas): id (número de su imagen img/cards/<id>-<Nombre>.png), nombre, descrip, tipo 1-15, elemento 0-8, nivel 1-5,\n' +
			' * carta (id de su carta) y habilidad (id de su habilidad). 0 = sin asignar todavía. Reglas: js/motor/vinculos.js.', criaturas),
		'habilidades.js': archivoJs('HABILIDADES', ' * HABILIDAD (CAR_Habilidad) de alguna criatura: id, tipo 1-11, activa = activador 1-8, turnos (0 = no depende de turnos) y detalle\n' +
			' * (el efecto; el texto en pantalla es «activador; detalle», Vinculos.textoHabilidad).', habilidades)
	};
}

const MARCA = '// Igual que la base TRIKA. Huella: ';
const huella = t => crypto.createHash('sha1').update(t.replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);

/** Copia de trabajo del creador, con una huella que permite saber si alguien la cambió después. */
function archivoCreador(criaturas) {
	const js = K.exportarJS(criaturas.map(k => K.nueva({id: k.id, nombre: k.nombre, descrip: k.descrip, tipo: k.tipo, elemento: k.elemento, lvl: k.nivel, idCarta: k.carta})));
	return MARCA + huella(js) + '\n' + js;
}
/** ¿La copia del creador tiene cambios propios (la guardó el editor o se tocó a mano) que no están en la base? */
function creadorEditado(texto, nuevo) {
	const t = texto.replace(/\r\n/g, '\n'), cuerpo = t.indexOf(MARCA) === 0 ? t.slice(t.indexOf('\n') + 1) : t;
	if (cuerpo === nuevo.slice(nuevo.indexOf('\n') + 1)) return false;
	return t.indexOf(MARCA) !== 0 || t.slice(MARCA.length, t.indexOf('\n')) !== huella(cuerpo);
}

/** Archivos del juego según la base, sin escribirlos: {archivos: {ruta: texto}, errores, resumen}. */
function preparar(base) {
	const M = require('./traer_mazos.js'), rutaCartas = path.join(DATOS, 'cartas.js'), cartas = leer(rutaCartas).CARTAS;
	const {criaturas, errores} = resolverCartas(base), r = V.validar({cartas, criaturas, habilidades: base.habilidades});
	const g = generar(criaturas, base.habilidades), archivos = {};
	for (const n in g) archivos['js/datos/' + n] = g[n];
	archivos['js/datos/cartas.js'] = M.marcar(fs.readFileSync(rutaCartas, 'utf8'), base.mazos);
	archivos['tools/creadores/criaturas.js'] = archivoCreador(criaturas);
	return {archivos, errores: errores.concat(r.errores, compararCartas(cartas, base.cartas), M.revisar(cartas, base.mazos)),
		resumen: criaturas.length + ' criaturas: ' + r.validos.length + ' en una carta (' + r.sinHabilidad + ' sin habilidad todavía) y ' + r.sinCarta + ' sin carta | ' +
			base.habilidades.length + ' habilidades asignadas | ' + new Set(base.mazos.map(f => f.mazo)).size + ' mazos hechos'};
}

module.exports = {generar, leer, consultar, leerBase, resolverCartas, compararCartas, archivoCreador, creadorEditado, preparar};

if (require.main === module) {
	try {
		const p = preparar(leerBase());
		if (p.errores.length) throw new Error('La base tiene ' + p.errores.length + ' datos que no cuadran (no se escribió nada):\n  ' + p.errores.slice(0, 30).join('\n  '));
		const cambiados = [];
		for (const n of Object.keys(p.archivos)) {
			const ruta = path.join(RAIZ, n), antes = fs.existsSync(ruta) ? fs.readFileSync(ruta, 'utf8') : '';
			if (antes === p.archivos[n]) continue;
			if (ruta === CREADOR && antes && !process.argv.includes('--creador') && creadorEditado(antes, p.archivos[n])) {
				console.log('AVISO: ' + n + ' tiene cambios hechos en el creador que no están en la base; no se toca. Pásalos con «Exportar SQL» o descártalos con: npm run base -- --creador');
				continue;
			}
			fs.writeFileSync(ruta, p.archivos[n]); cambiados.push(n);
		}
		console.log('Base TRIKA: ' + p.resumen + '\n' + (cambiados.length ? 'Actualizados: ' + cambiados.join(', ') : 'El juego ya estaba al día.'));
	} catch (e) { console.error(e.message); process.exit(e.sinBase ? 2 : 1); }
}
