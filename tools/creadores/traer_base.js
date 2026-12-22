// Trae de la base TRIKA (SOLO LECTURA: únicamente SELECT) las criaturas y habilidades que usa js/datos/vinculos.js y escribe
// js/datos/criaturas.js y js/datos/habilidades.js. Si algún vínculo no es válido, no escribe nada.
// Uso: npm run vinculos            (servidor .\SQLEXPRESS, autenticación de Windows; requiere sqlcmd)
//      node tools/creadores/traer_base.js [--vinculos archivo.js] [--salida carpeta]   (para probar sin tocar el juego)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), {spawnSync} = require('child_process');
const V = require('../../js/motor/vinculos.js');
const RAIZ = path.join(__dirname, '../..'), DATOS = path.join(RAIZ, 'js/datos');
const SERVIDOR = process.env.TRIKA_SQL || '.\\SQLEXPRESS';

/** Datos `Game.X` de un archivo de js/datos. */
function leer(archivo) {
	const sb = {Game: {}};
	vm.runInNewContext(fs.readFileSync(archivo, 'utf8'), sb, {filename: archivo});
	return sb.Game;
}

/** Ids enteros positivos sin repetir, en orden (también evita que otra cosa llegue a la consulta). */
function ids(vinculos, campo) {
	return [...new Set(vinculos.map(v => v[campo]))].filter(n => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
}

/** Filas de un SELECT, por JSON. La salida va a un archivo UTF-16 (-u): por la consola sqlcmd parte el texto y daña tildes sueltas. */
function consultar(select) {
	const tmp = path.join(os.tmpdir(), 'trika_base_' + process.pid + '.txt');
	const r = spawnSync('sqlcmd', ['-S', SERVIDOR, '-E', '-C', '-K', 'ReadOnly', '-d', 'TRIKA', '-b', '-u', '-o', tmp, '-y', '0', '-Q',
		'SET NOCOUNT ON; ' + select + ' FOR JSON PATH, INCLUDE_NULL_VALUES;'], {encoding: 'utf8', maxBuffer: 1 << 28});
	const salida = fs.existsSync(tmp) ? fs.readFileSync(tmp, 'utf16le').replace(/^\uFEFF/, '') : '';
	fs.rmSync(tmp, {force: true});
	if (r.error || r.status !== 0) throw new Error('No se pudo leer la base: ' + (r.error ? r.error.message : (r.stderr || salida).trim()));
	const texto = salida.replace(/[\r\n]+/g, '').trim();
	if (texto.indexOf('\uFFFD') >= 0) throw new Error('La base devolvió caracteres dañados; no se escribió nada.');
	return texto ? JSON.parse(texto) : [];
}

function archivoJs(nombre, comentario, filas) {
	return '"use strict";\n\n/* GENERADO por tools/creadores/traer_base.js (npm run vinculos) desde la base TRIKA: no editar a mano.\n' + comentario + ' */\n' +
		'Game.' + nombre + ' = [' + filas.map(f => '\n\t' + JSON.stringify(f)).join(',') + '\n];\n';
}

function generar(criaturas, habilidades) {
	return {
		'criaturas.js': archivoJs('CRIATURAS', ' * Criaturas en uso (CAR_Criaturas): id (número de su imagen img/cards/<id>-<Nombre>.png), nombre, descrip, tipo 1-15,\n' +
			' * elemento 0-8 y nivel 1-5. La carta y la habilidad de cada una están en js/datos/vinculos.js.', criaturas),
		'habilidades.js': archivoJs('HABILIDADES', ' * Habilidades en uso (CAR_Habilidad): id, tipo 1-11, activa = activador 1-8, turnos (0 = no depende de turnos) y detalle\n' +
			' * (el efecto; el texto en pantalla es «activador; detalle», Vinculos.textoHabilidad).', habilidades)
	};
}

module.exports = {ids, generar, leer, consultar};

if (require.main === module) {
	const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
	const salida = path.resolve(arg('--salida') || DATOS);
	try {
		const vinculos = leer(path.resolve(arg('--vinculos') || path.join(DATOS, 'vinculos.js'))).VINCULOS || [];
		const idsC = ids(vinculos, 'criatura'), idsH = ids(vinculos, 'habilidad');
		const criaturas = idsC.length ? consultar('SELECT idCriatura AS id, Nombre AS nombre, Descrip AS descrip, TipoCriatura AS tipo, Elemento AS elemento, Lvl AS nivel ' +
			'FROM dbo.CAR_Criaturas WHERE idCriatura IN (' + idsC.join(',') + ') ORDER BY idCriatura') : [];
		const habilidades = idsH.length ? consultar('SELECT ID AS id, Tipo AS tipo, Activa AS activa, Turnos AS turnos, LTRIM(RTRIM(Detalle)) AS detalle ' +
			'FROM dbo.CAR_Habilidad WHERE ID IN (' + idsH.join(',') + ') ORDER BY ID') : [];
		const r = V.validar({cartas: leer(path.join(DATOS, 'cartas.js')).CARTAS, criaturas, habilidades, vinculos});
		if (r.errores.length) throw new Error('Vínculos no válidos (no se escribió nada):\n  ' + r.errores.join('\n  '));
		const archivos = generar(criaturas, habilidades);
		for (const n of Object.keys(archivos)) fs.writeFileSync(path.join(salida, n), archivos[n]);
		console.log('Vínculos: ' + r.validos.length + ' válidos | ' + criaturas.length + ' criaturas y ' + habilidades.length + ' habilidades escritas en ' + salida);
	} catch (e) { console.error(e.message); process.exit(1); }
}
