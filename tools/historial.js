// Resumen en texto de cómo juegan las personas, desde los archivos que guarda la pantalla «Estadísticas» del juego (que tiene mucho más detalle).
// Uso: npm run historial            (lee todos los .json de historial/; las partidas repetidas cuentan una vez)
//      npm run historial -- ruta.json [otra.json...] [--modo cpu]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const raiz = path.join(__dirname, '..');

/** Une archivos exportados: solo partidas terminadas o rendidas, sin repetirlas (mismo id: la copia con más jugadas). */
function unir(archivos) {
	const valida = cargar().Historial.valida, m = new Map(), jugadores = new Set(), reglas = {};
	for (const d of archivos) {
		if (!d || !Array.isArray(d.partidas)) continue;
		Object.assign(reglas, d.reglas);
		for (const p of d.partidas.filter(valida)) {
			const j = p.jugador || d.jugador, k = j + '/' + p.id + '/' + p.local, v = m.get(k);   // en red el archivo del anfitrión trae también la del invitado
			jugadores.add(j);
			if (!v || p.jugadas.length >= v.jugadas.length) m.set(k, p);
		}
	}
	return {partidas: [...m.values()].sort((a, b) => a.fecha < b.fecha ? -1 : 1), jugadores: jugadores.size, reglas};
}

/** Las partes puras del juego que se usan aquí: {Historial, Estadisticas}. */
function cargar() {
	const s = {Game: {}, Engine: {}};
	vm.createContext(s);
	for (const f of ['historial', 'estadisticas']) vm.runInContext(fs.readFileSync(path.join(raiz, 'js/juego/' + f + '.js'), 'utf8'), s);
	return s.Game;
}

function informe(partidas, jugadores) {
	const E = cargar().Estadisticas, r = E.calcular(E.unir(partidas), () => null), c = r.cpu, f = (a, n) => n ? (a / n).toFixed(2) : '—', l = [];
	const pct = a => a[1] ? (100 * a[0] / a[1]).toFixed(1) + ' % [' + E.intervalo(a[0], a[1]).map(v => v.toFixed(0)).join('-') + '] (' + a[0] + '/' + a[1] + ')' : '—';
	const cuadro = a => [0, 1, 2, 3].map(i => '  ' + a.slice(4 * i, 4 * i + 4).map(v => String(v).padStart(5)).join('')).join('\n');
	l.push('Partidas terminadas: ' + r.n + ' de ' + jugadores + ' jugador(es) · ' + r.ayuda + ' más con ayuda de F1 (no cuentan)');
	l.push('Gana quien empieza: ' + pct(r.inicia));
	l.push('Victorias contra la CPU: ' + pct(c.total) + ' · empezando ' + pct(c.iniciando) + ' · respondiendo ' + pct(c.respondiendo));
	for (const k in c.rival) l.push('  contra ' + k + ': ' + pct(c.rival[k]));
	const nombreFin = {nexos: 'Conquista de Nexos', triada: 'Tríada perfecta'};
	l.push('Finales: ' + (Object.keys(r.motivos).map(k => (nombreFin[k] || k) + ' ' + r.motivos[k]).join(' · ') || '—'));
	l.push('Por partida (medianas): ' + E.mediana(r.turnos) + ' turnos (los dos) · ' + E.mediana(r.minutos).toFixed(1) + ' min');
	const prc = (a, n) => n ? (100 * a / n).toFixed(1) + ' %' : '—', m = r.mejor;
	for (const k in r.modos) l.push('  ' + k + ' (' + r.modos[k].minutos.length + '): ' + E.mediana(r.modos[k].minutos).toFixed(1) + ' min de mediana, ' + E.media(r.modos[k].minutos).toFixed(1) + ' de media · gana quien empieza ' + pct(r.modos[k].inicia));
	l.push('Maná al terminar el turno: ' + E.media(r.manaFin).toFixed(1) + ' de media · por turno: ' + r.manaTurno.slice(0, 15).map(a => E.media(a || []).toFixed(1)).join(' '));
	l.push('Turnos con sacrificio: ' + prc(r.conSacrificio, r.turnosPersona) + ' · con Exhumar: ' + prc(r.conExhumar, r.turnosPersona) + ' (lo usa en algún momento el ' + prc(r.ladosExhuman, r.lados) + ' de las personas)');
	l.push('Mayor bonificación en una jugada: ' + (m ? m.valor + ' de maná' : '—') + ' · mediana de las que dan algo: ' + E.mediana(r.sumas));
	l.push('Gana tras activar Resiliencia: ' + pct(r.resiliencia) + ' · tras ir ' + E.DETRAS + ' o más de vida por detrás: ' + pct(r.detras));
	l.push('Líneas en turnos seguidos: ' + prc(r.seguidas, r.turnosPersona) + ' de los turnos · gana quien encadena 2 o más: ' + pct(r.rachaGana));
	l.push('Por persona y partida: ' + f(r.sacrificios, r.lados) + ' sacrificios · ' + f(r.exhumados, r.lados) + ' exhumaciones · ' + f(r.manaBonos, r.lados) + ' de maná de bonos');
	l.push('Por jugada (' + r.jugadas + '): ' + (E.mediana(r.ms) / 1000).toFixed(1) + ' s (mediana) · ' + f(r.capturas, r.jugadas) + ' capturas · ' + f(r.lineas, r.jugadas) + ' líneas · ' + f(r.danio, r.jugadas) + ' de daño');
	l.push('Oferta media en la subasta: ' + f(r.ofertas.reduce((a, b) => a + b, 0), r.ofertas.length));
	const por = (o, v) => Object.keys(o).sort((a, b) => v(o[b]) - v(o[a]));
	l.push('Bonos (veces): ' + (por(r.bonos, b => b.veces).map(k => k + ' ' + r.bonos[k].veces).join(' · ') || '—'));
	l.push('Cartas más usadas: ' + (por(r.cartas, x => x.usos).slice(0, 15).map(k => r.cartas[k].id + ' (' + r.cartas[k].usos + ')').join(' · ') || '—'));
	l.push('Casillas usadas:\n' + cuadro(r.casillas), 'Casilla de la primera carta:\n' + cuadro(r.primera));
	return l.join('\n');
}

module.exports = {unir, informe, cargar};

if (require.main === module) {
	const args = process.argv.slice(2), im = args.indexOf('--modo'), modo = im >= 0 ? args.splice(im, 2)[1] : null, dir = path.join(raiz, 'historial');
	const rutas = args.length ? args : (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.json$/i.test(f)).map(f => path.join(dir, f)) : []);
	if (!rutas.length) { console.log('No hay archivos: copia en historial/ los que guarda la pantalla «Estadísticas» del juego.'); process.exit(0); }
	const datos = rutas.map(r => { try { return JSON.parse(fs.readFileSync(r, 'utf8')); } catch (e) { console.error('No se pudo leer ' + r + ': ' + e.message); return null; } });
	const u = unir(datos);
	console.log(informe(modo ? u.partidas.filter(p => p.modo === modo) : u.partidas, u.jugadores));
}
