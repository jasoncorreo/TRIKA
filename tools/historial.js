// Estadísticas de cómo juega una persona, desde los archivos que guarda la pantalla «Historial» del juego.
// Uso: npm run historial            (lee todos los .json de historial/; las partidas repetidas cuentan una vez)
//      npm run historial -- ruta.json [otra.json...] [--modo cpu]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.join(__dirname, '..');

/** Une archivos exportados sin repetir partidas (mismo id: la copia con más jugadas). */
function unir(archivos) {
	const m = new Map(), jugadores = new Set(), reglas = {};
	for (const d of archivos) {
		if (!d || !Array.isArray(d.partidas)) continue;
		Object.assign(reglas, d.reglas);
		for (const p of d.partidas) {
			const j = p.jugador || d.jugador, k = j + '/' + p.id + '/' + p.local, v = m.get(k);   // en red el archivo del anfitrión trae también la del invitado
			jugadores.add(j);
			if (!v || p.jugadas.length >= v.jugadas.length) m.set(k, p);
		}
	}
	return {partidas: [...m.values()].sort((a, b) => a.fecha < b.fecha ? -1 : 1), jugadores: jugadores.size, reglas};
}

/** Game.Historial del juego, para usar el mismo resumen. */
function cargar() {
	const s = {Game: {}, Engine: {}};
	vm.createContext(s);
	vm.runInContext(fs.readFileSync(path.join(raiz, 'js/juego/historial.js'), 'utf8'), s);
	return s.Game.Historial;
}

function informe(partidas, jugadores) {
	const r = cargar().resumen(partidas), c = r.cpu, f = (a, n) => n ? (a / n).toFixed(2) : '—', l = [];
	const pct = (a, n) => {   // con intervalo de Wilson al 95 %
		if (!n) return '—';
		const p = a / n, z = 1.96, q = 1 + z * z / n, m = (p + z * z / (2 * n)) / q, d = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / q;
		return (100 * p).toFixed(1) + ' % [' + (100 * (m - d)).toFixed(0) + '-' + (100 * (m + d)).toFixed(0) + '] (' + a + '/' + n + ')';
	};
	const cuadro = a => [0, 1, 2, 3].map(i => '  ' + a.slice(4 * i, 4 * i + 4).map(v => String(v).padStart(5)).join('')).join('\n');
	l.push('Partidas: ' + r.partidas + ' de ' + jugadores + ' jugador(es) · sin terminar ' + r.sinTerminar + ' · con ayuda F1 ' + r.conAyuda + ' (no cuentan en las victorias)');
	l.push('Victorias contra la CPU: ' + pct(c.gana, c.n) + ' · empezando ' + pct(c.iniciando[0], c.iniciando[1]) + ' · respondiendo ' + pct(c.respondiendo[0], c.respondiendo[1]));
	for (const k in c.porRival) l.push('  contra ' + k + ': ' + pct(c.porRival[k][0], c.porRival[k][1]));
	l.push('Finales: ' + (Object.keys(c.motivos).map(k => k + ' ' + c.motivos[k]).join(' · ') || '—'));
	l.push('Por partida: ' + f(r.turnos, r.terminadas) + ' turnos (los dos) · ' + f(r.segundos / 60, r.terminadas) + ' min · ' + f(r.sacrificios, r.partidas) + ' sacrificios · ' + f(r.exhumados, r.partidas) + ' exhumaciones');
	l.push('Por jugada humana (' + r.jugadas + '): ' + (r.msJugada / 1000).toFixed(1) + ' s (mediana) · ' + f(r.capturas, r.jugadas) + ' capturas · ' + f(r.lineas, r.jugadas) + ' líneas · ' + f(r.danio, r.jugadas) + ' de daño');
	l.push('Oferta media en la subasta: ' + f(r.oferta, r.ofertas));
	l.push('Bonos (veces): ' + (Object.keys(r.bonos).sort((a, b) => r.bonos[b] - r.bonos[a]).map(k => k + ' ' + r.bonos[k]).join(' · ') || '—'));
	l.push('Casillas usadas:\n' + cuadro(r.casillas), 'Casilla de la primera carta:\n' + cuadro(r.primera));
	return l.join('\n');
}

module.exports = {unir, informe, cargar};

if (require.main === module) {
	const args = process.argv.slice(2), im = args.indexOf('--modo'), modo = im >= 0 ? args.splice(im, 2)[1] : null, dir = path.join(raiz, 'historial');
	const rutas = args.length ? args : (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json$/i.test(f)).map(f => path.join(dir, f)) : []);
	if (!rutas.length) { console.log('No hay archivos: copia en historial/ los que guarda la pantalla «Historial» del juego.'); process.exit(0); }
	const datos = rutas.map(r => { try { return JSON.parse(fs.readFileSync(r, 'utf8')); } catch (e) { console.error('No se pudo leer ' + r + ': ' + e.message); return null; } });
	const u = unir(datos);
	console.log(informe(modo ? u.partidas.filter(p => p.modo === modo) : u.partidas, u.jugadores));
}
