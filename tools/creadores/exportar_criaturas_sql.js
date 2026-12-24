// Exporta tools/creadores/criaturas.js a un script T-SQL para SQL Server (MERGE sobre CAR_Criaturas: inserta las nuevas y actualiza las
// existentes por idCriatura; no borra ni toca las cartas: el vínculo está en CAR_Deck.Criatura). Lo mismo que el botón «Exportar SQL» del
// creador de criaturas, sin navegador.
// Uso: npm run criaturas:sql [-- ruta/salida.sql]     (por defecto tools/creadores/CAR_Criaturas.sql)
'use strict';
const fs = require('fs'), path = require('path');
const K = require('./creador_criaturas.js');
const raiz = path.join(__dirname, '..', '..');
const origen = path.join(__dirname, 'criaturas.js');
const salida = path.resolve(raiz, process.argv[2] || 'tools/creadores/CAR_Criaturas.sql');

const r = K.importar(fs.readFileSync(origen, 'utf8'));
if (!r.criaturas.length) { console.error('No se pudo leer ninguna criatura de tools/creadores/criaturas.js. ' + r.avisos.join(' ')); process.exit(1); }
const v = K.validar(r.criaturas);
if (!v.valido) {
	console.error('tools/creadores/criaturas.js tiene ' + v.errores.length + ' criaturas con problemas; no se exporta:');
	v.errores.slice(0, 20).forEach(e => console.error('  ' + e.id + ' «' + e.nombre + '»: ' + e.errores.join(' ')));
	process.exit(1);
}
fs.writeFileSync(salida, '\uFEFF' + K.exportarSQL(r.criaturas));   // BOM: SQL Server Management Studio lee bien las tildes y la ñ
console.log('Exportadas ' + r.criaturas.length + ' criaturas de tools/creadores/criaturas.js a ' + path.relative(raiz, salida) + ' (MERGE sobre CAR_Criaturas).');
