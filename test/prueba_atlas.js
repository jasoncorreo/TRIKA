// Atlas bajo las nubes (Aventura): lo que se sabe del mapa, guardado formato 3, revelado y dibujo de las nubes (js/juego/atlas.js, js/grafica/nubes.js, js/interfaz/mapa.js).
// Uso: node test/prueba_atlas.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), A = G.Aventura, T = G.Atlas, U = G.MapaUI, els = {}, almacen = {};
const el = id => els[id] || (els[id] = {id, hidden: true, innerHTML: '', className: '', style: {}, textContent: '', getAttribute: () => null, setAttribute() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], focus() {}});
t.sb.document.getElementById = el;
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const limpio = () => { for (const k in almacen) delete almacen[k]; U.cerrar(true); A.salir(); };
const guardado = o => { almacen['trika.aventura'] = JSON.stringify(o); return A.leer(); };
let serie = 0; const gana = (nodo, npc, mas) => A.alTerminar(Object.assign({id: 'a' + (++serie), nodo, npc, ganador: 1, motivo: 'vida', turnosPropios: 14, vidaFinal: 5, exhumaciones: 1}, mas));
const sabe = (c, v) => A.ids('umbra').filter(id => T.conocimiento(id, v) === c).map(id => id.slice(6)).sort();
const SECRETOS = A.ids('umbra').filter(id => A.nodo(id).abre);

prueba('datos: solo Umbra tiene nubes por ahora; las zonas no tocan un secreto; nada delata nombres; la imagen existe', () => {
	eq([T.conNubes(''), T.conNubes('umbra'), T.conNubes('ferrum')], [false, true, false]); const g = G.AVENTURA_REGIONES.umbra;
	cierto(fs.existsSync(path.join(raiz, g.NUBES)), 'imagen de las nubes');
	for (const id of A.ids('umbra')) {
		const n = A.nodo(id), z = !n.zona ? [] : typeof n.zona[0] === 'number' ? [n.zona] : n.zona; cierto(!n.abre || (!n.zona && !n.silueta), id + ': un secreto no lleva zona ni silueta');
		if (n.silueta) cierto(!n.nombre.split(' ').some(p => p.length > 4 && n.silueta.toLowerCase().indexOf(p.toLowerCase()) >= 0) && !/undefined/.test(n.silueta), id + ': la silueta cuenta el nombre');
		for (const c of z.concat(n.abre ? [] : [[n.x, n.y, n.claro || T.CLARO]])) for (const s of SECRETOS) { const m = A.nodo(s), d = Math.hypot(m.x - c[0], m.y - c[1]); cierto(d > c[2] + 40, id + ' destapa ' + s + ' (' + Math.round(d - c[2]) + ')'); }
	}
});

prueba('al empezar solo se ve Molen y se adivina un lugar; ganar descubre los vecinos y deja adivinar los siguientes; el regreso no adelanta nada', () => {
	limpio(); let v = A.leer(); eq([sabe('descubierto', v), sabe('avistado', v)], [['molen'], ['faroles']]);
	let h = U.htmlMapa('umbra', v, 'umbra/molen'); cierto(/Molen/.test(h) && /Luces entre las nubes, entre nubes/.test(h) && !/farol|Greta|Cruce|Pozas|Ferrum|Claro|Atajo|Vivero/i.test(h.replace(/data-lugar="[^"]*"/g, '')), 'el mapa delata lugares');
	gana('umbra/molen', 'milo'); v = A.leer(); eq([sabe('descubierto', v), sabe('avistado', v), v.zonas], [['faroles', 'molen'], ['molino_greta'], ['umbra/molen']]);
	gana('umbra/faroles', 'tam'); gana('umbra/molino_greta', 'greta'); v = A.leer(); eq([sabe('descubierto', v), sabe('avistado', v)], [['cruce', 'faroles', 'molen', 'molino_greta', 'pozas'], ['camino', 'vivero']]);
	gana('umbra/cruce', 'bram_kessel'); v = A.leer(); eq([T.conocimiento('umbra/vivero', v), A.estado('umbra/vivero', v), A.requisito('umbra/vivero', v)], ['descubierto', 'cerrado', 'Supera antes Camino a Ferrum.'], 'se ve, pero no se pasa');
	eq(T.nombre('umbra/claro', v), 'un lugar que aún no has visto');
});

prueba('un secreto no existe para el mapa, las flechas, el destino ni la lista hasta que se abre; entonces se despeja su sitio', () => {
	limpio(); let v = A.leer(); v.superados = A.ids('umbra').filter(id => !A.nodo(id).abre); T.revisar(v);
	for (const s of SECRETOS) { eq(T.conocimiento(s, v), 'nada', s); cierto(!T.marcar(s, v) && v.destino === '', s); for (const id of A.ids('umbra')) for (const k of [37, 38, 39, 40]) cierto(U.haciaDonde(id, k, v) !== s, s); cierto(T.claros('umbra', v).nuevos.concat(T.claros('umbra', v).viejos).every(c => c.x !== A.nodo(s).x || c.y !== A.nodo(s).y), 'claro sobre ' + s); }
	const d = U.htmlDiario(v) + A.ids('umbra').filter(id => !A.nodo(id).abre).map(id => U.htmlPanel(id, v)).join(''); for (const s of SECRETOS) cierto(d.indexOf(A.nodo(s).nombre) < 0, 'se filtra ' + s);
	v.hitos.push('tam_contrarreloj'); eq(T.revisar(v), ['umbra/quemado']); cierto(T.claros('umbra', v).nuevos.some(c => c.x === A.nodo('umbra/quemado').x) && T.conocimiento('umbra/quemado', v) === 'descubierto');
});

prueba('lo descubierto no vuelve a cubrirse: ni al recargar, ni al perder, ni en otra travesía', () => {
	limpio(); let v = A.leer(), antes = []; const orden = [['molen', 'milo'], ['faroles', 'tam'], ['molino_greta', 'greta'], ['pozas', 'paso_curioso'], ['cruce', 'bram_kessel'], ['camino', 'rhea_vorn']];
	for (const [n, q] of orden) { gana('umbra/' + n, q, {ganador: -1}); gana('umbra/' + n, q); v = A.leer(); const s = sabe('descubierto', v); cierto(antes.every(x => s.indexOf(x) >= 0), 'se perdió algo en ' + n); antes = s; eq(A.limpiar(JSON.parse(JSON.stringify(v))), v, 'recargar'); }
	v.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(v)); v = A.leer(); cierto(antes.every(x => sabe('descubierto', v).indexOf(x) >= 0) && v.zonas.length === 6 && v.superados.length === 0, 'otra travesía');
	eq(A.estado('umbra/cruce', v), 'cerrado'); cierto(/Cruce de caminos/.test(U.htmlMapa('umbra', v, 'umbra/molen')), 'se ve aunque esté cerrado');
});

prueba('guardado formato 2: se conserva todo y lo que ya se veía queda descubierto, sin animarlo; quien no pisó Umbra la encuentra entre nubes', () => {
	const v2 = {formato: 2, superados: ['umbra/molen'], previos: [], lugar: 'umbra/molen', nudos: 77, hitos: [], vistas: {'t1_c1_convocatoria:antes': 1}, npcs: {milo: {v: 1}}, codice: ['astilla'], travesia: 1};
	let v = guardado(v2); eq([v.formato, v.nudos, v.superados, v.lugar, v.codice, v.nuevos], [3, 77, ['umbra/molen'], 'umbra/molen', ['astilla'], []]); eq(sabe('descubierto', v), A.ids('umbra').filter(id => !A.nodo(id).abre).map(id => id.slice(6)).sort()); eq(T.claros('umbra', v).nuevos, []); cierto(v.zonas.length >= 6);
	A.guardar(v); eq(JSON.parse(almacen['trika.aventura']).formato, 3); const w = A.leer(); eq(w.descubiertos.slice().sort(), v.descubiertos.slice().sort(), 'segunda lectura');
	v = guardado({formato: 2, superados: ['agua'], nudos: 5}); eq([v.superados, sabe('descubierto', v), v.descubiertos], [['agua'], ['molen'], []]);
	v = guardado({formato: 3, descubiertos: ['zz', 'umbra/faroles', 'umbra/faroles', 4], zonas: ['umbra/claro', 'umbra/molen'], nuevos: ['umbra/cruce', 'umbra/faroles'], destino: 'umbra/claro'}); eq([v.descubiertos, v.zonas, v.nuevos, v.destino], [['umbra/faroles'], ['umbra/molen'], ['umbra/faroles'], '']);
	v = guardado({vencidos: ['bosque', 'agua'], lugar: 'agua'}); eq([v.formato, v.superados], [3, ['agua']], 'formato 1');
	eq(guardado({formato: 9, superados: ['agua']}).superados, [], 'formato desconocido');
});

prueba('victoria: premio, duelo y nubes en un solo guardado; repetir la llamada no cambia nada; lo nuevo espera hasta que el mapa lo enseña', () => {
	limpio(); A.guardar(A.leer()); let escrituras = 0; const real = G.__ls.setItem; G.__ls.setItem = (k, x) => { if (k === 'trika.aventura') escrituras++; real(k, x); };
	const r = {id: 'uno', nodo: 'umbra/molen', npc: 'milo', ganador: 1, motivo: 'vida', turnosPropios: 14, vidaFinal: 5, exhumaciones: 1}; A.alTerminar(r); G.__ls.setItem = real; eq(escrituras, 1, 'escrituras');
	const antes = almacen['trika.aventura'], v = A.leer(); eq(A.alTerminar(r), null); eq(almacen['trika.aventura'], antes); cierto(v.superados.indexOf('umbra/molen') >= 0 && v.nudos > 0 && v.nuevos.indexOf('umbra/faroles') >= 0);
	eq(T.porEnsenar('umbra', v), ['umbra/molen', 'umbra/faroles']); eq(T.claros('umbra', v).viejos.length + T.claros('umbra', v).nuevos.length, 3); { const w = A.leer(); w.nuevos = w.nuevos.filter(x => x !== 'umbra/molen'); eq(T.claros('umbra', w).viejos, [{x: 230, y: 700, r: 170}], 'Molen no se vuelve a cubrir'); eq(A.limpiar(JSON.parse(JSON.stringify(w))).nuevos.slice().sort(), ['umbra/faroles', 'zona:umbra/molen']); } cierto(/porver/.test(U.htmlMapa('umbra', v, 'umbra/molen')), 'el lugar espera bajo las nubes');
	cierto(T.ensenado('umbra', v) && !T.ensenado('umbra', v) && v.nuevos.length === 0); eq([T.claros('umbra', v).viejos.length, T.claros('umbra', v).nuevos.length], [3, 0]); cierto(!/porver/.test(U.htmlMapa('umbra', v, 'umbra/molen')));
});

prueba('pantalla: las nubes se abren cuando no hay escena delante, se anuncian una vez y se guarda; con el mapa cerrado a mitad no se pierde nada', () => {
	limpio(); let v = A.leer(); v.vistas = {'prologo:antes': 1, 't1_c1_convocatoria:antes': 1, 't1_c1_convocatoria:victoria': 1}; A.guardar(v); G.Titulo.mostrar(); const llamadas = [], N = G.Nubes, r0 = N.revelar; let fin = null;
	N.revelar = (c, f) => { llamadas.push(c.length); fin = f; }; const s0 = N.saltar, q0 = N.quitar; N.saltar = () => { const f = fin; fin = null; if (f) f(); return !!f; }; N.quitar = () => { N.saltar(); };
	cierto(U.abrir()); eq(llamadas, [], 'en el mundo no hay nubes'); U.accion('entrar'); eq(llamadas, [1], 'Molen'); cierto(A.leer().nuevos.length === 1, 'guardado antes de terminar'); U.tecla(27); eq([U.region, A.leer().nuevos], ['umbra', []], 'la tecla solo termina el revelado');
	gana('umbra/molen', 'milo'); v = A.leer(); v.pendiente = null; A.guardar(v); U.cerrar(true); U.abrir(); eq(llamadas, [1, 2]); cierto(/Se abren las nubes: Sendero de los faroles\./.test(els['av-panel'].innerHTML), 'se anuncia'); U.cerrar(true); eq(A.leer().nuevos, []); U.abrir(); eq(llamadas, [1, 2], 'no se repite');
	U.elegir('umbra/molino_greta'); let h = els['av-panel'].innerHTML; cierto(/Unas aspas quietas/.test(h) && /Marcar como destino/.test(h) && !/Greta|Cap/.test(h), h); U.accion('marcar'); eq(A.leer().destino, 'umbra/molino_greta'); cierto(/Quitar la marca/.test(els['av-panel'].innerHTML) && / destino/.test(els['av-mapa'].innerHTML)); eq(A.leer().lugar, 'umbra/molen', 'la lechuza no se mueve');
	U.accion('combatir', 'greta'); cierto(U.abierto() && A.actual === null, 'no se juega en lo avistado');
	gana('umbra/faroles', 'tam'); v = A.leer(); v.pendiente = null; v.vistas['t1_c2_faroles:victoria'] = 1; A.guardar(v); U.cerrar(true); U.abrir(); cierto(/Ya se ve el lugar que marcaste/.test(els['av-panel'].innerHTML), 'aviso del destino');
	gana('umbra/molino_greta', 'greta'); eq(A.leer().destino, '', 'al superarlo se quita la marca'); N.revelar = r0; N.saltar = s0; N.quitar = q0; U.cerrar(true);
});

prueba('nubes: sin pantalla no fallan; con movimiento reducido se abren de golpe y avisan una sola vez; nada queda en marcha', () => {
	const N = G.Nubes; let n = 0; N.quitar(); N.poner(null, null, {clave: 'x', ancho: 10, alto: 10, claros: []}); N.revelar([{x: 5, y: 5, r: 3}], () => n++); N.saltar(); N.quitar(); eq(n, 1); eq([N.saltar(), N.revelando()], [false, false]);
	const src = fs.readFileSync(path.join(raiz, 'js/grafica/nubes.js'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); cierto(!/\b(let|const)\b|=>|`/.test(src), 'ES5'); cierto(!/setInterval/.test(src), 'sin temporizadores permanentes'); cierto(/destination-out/.test(src) && /destination-in/.test(src));
});

prueba('nunca se dice cuántos lugares hay ni cuántos faltan', () => {
	limpio(); const v = A.leer(); T.revisar(v); const s = U.htmlMapa('umbra', v, 'umbra/molen') + U.htmlPanel('umbra/faroles', v) + U.htmlPanel('umbra/molen', v); cierto(!/undefined|NaN|\d+ ?(de|\/) ?\d+ lugares|faltan? \d|%\s*(del mapa|descubierto)/.test(s.replace(/style="[^"]*"/g, '')));
});

console.log('Atlas: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : ''));
process.exit(fallas ? 1 : 0);
