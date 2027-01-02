// Medallas, medallero, vitrina y adornos pintados (js/juego/medallas.js, aventura/medallas.json). Uso: node test/prueba_medallas.js   (solo imprime el resumen y los fallos)
'use strict';
const fs = require('fs'), path = require('path'), cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(n, f) { try { f(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + n + '\n   ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, m) { if (!c) throw new Error(m || 'no se cumple'); }
const raiz = path.join(__dirname, '..'), t = cargar(raiz), G = t.global('Game'), A = G.Aventura, M = G.Medallas, P = G.Premios, W = G.Adornos, almacen = {};
G.__ls = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};
t.global('window.localStorage = Game.__ls');
const limpio = () => { for (const k in almacen) delete almacen[k]; A.salir(); W.cargar(); return A.vacio(); };
const gana = (v, o) => { A.guardar(v); const id = A.todos().find(x => /abierto|superado/.test(A.estado(x, v)) && A.npcDe(x, v) && !G.Actividades.de(x)); return A.alTerminar(Object.assign({nodo: id, npc: A.npcDe(id, v), ganador: 1, motivo: 'vida', turnosPropios: 12, segundosActivos: 300, vidaFinal: 5, exhumaciones: 1}, o)); };

prueba('datos: cada medalla se mide, tiene su grabado y sus tres metales existen', () => {
	eq(G.MEDALLAS.map(m => m.id).sort(), Object.keys(M.MIDE).sort(), 'medidas'); eq(Object.keys(M.GRABADO).sort(), Object.keys(M.MIDE).sort(), 'grabados');
	[1, 2, 3].forEach(n => cierto(fs.existsSync(path.join(raiz, M.imagen(n))), M.imagen(n))); cierto(G.MEDALLAS.length <= 20, 'en el medallero caben 20');
	const v = limpio(); G.MEDALLAS.forEach(m => eq(M.nivel(m, v), 0, 'quien empieza no tiene ' + m.id));
});
prueba('se ganan jugando, suben de metal, no se pierden y se guardan', () => {
	let v = limpio(); v.contadores.ganadas = 4; let r = gana(v, {}); eq(r.medallas.map(x => x.id + ':' + x.metal), ['duelos:bronce']); eq(A.leer().medallas.duelos, 1);
	v = A.leer(); v.contadores.ganadas = 19; r = gana(v, {motivo: 'nexos', exhumaciones: 0}); eq(r.medallas.map(x => x.id + ':' + x.metal), ['duelos:plata', 'nexos:bronce']); v = A.leer(); eq([v.contadores.nexos, v.contadores.triadas], [1, 0]);
	eq(gana(v, {ganador: -1}).medallas, [], 'una derrota suelta, nada'); v = A.leer(); v.contadores.ganadas = 0; eq(M.revisar(v), []); eq(v.medallas.duelos, 2, 'lo ganado se queda');
	v.adornos = ['fun_trigo', 'fun_olas', 'bor_hiedra']; eq(M.revisar(v).map(x => x.id), ['adornos'], 'los cosméticos también cuentan');
	eq(A.limpiar(Object.assign(A.vacio(), {medallas: {duelos: 3, nada: 2, nexos: 9, paz: 'x'}})).medallas, {duelos: 3}, 'lo raro se descarta');
});
prueba('no dan coronas; la otra travesía las conserva', () => {
	const v = limpio(); v.contadores.ganadas = 4; const a = gana(v, {}), w = limpio(); w.contadores.ganadas = 5; w.medallas.duelos = 1; const b = gana(w, {}); eq(a.premio.total, b.premio.total, 'la medalla no suma');
	const x = A.vacio(); x.medallas = {paz: 2}; x.vistas['cierre_t1:antes'] = 1; cierto(A.nuevaTravesia(x)); eq(x.medallas.paz, 2); cierto(M.revisar(x).some(q => q.id === 'travesia'));
});
prueba('se anuncian: una a una, y juntas si llegan muchas', () => {
	eq(M.frases([]), []); eq(M.frases(undefined), []); eq(M.frases([{nombre: 'Mano firme', metal: 'plata'}]), ['Medalla de plata: Mano firme']); eq(M.frases([1, 2, 3].map(() => ({nombre: 'x', metal: 'oro'}))).length, 1);
});
prueba('Premios: sin muebles, sueltas y con pocas siluetas; con ellos, en la vitrina y el medallero; nunca totales', () => {
	const v = limpio(); cierto(/Aún no tienes ninguna/.test(P.html.medallas(v)) && !/sombra/.test(P.html.medallas(v))); v.medallas = {duelos: 1, paz: 3}; v.codice = ['copa', 'llave', 'mapa', 'farol'].filter(x => G.Codice.buscar(x)); P.medalla = 'paz';
	let h = P.html.medallas(v); eq((h.match(/data-av="medalla"/g) || []).length, 2); eq((h.match(/sombra/g) || []).length, M.SOMBRAS); cierto(/Que descansen/.test(h) && /Medalla de oro/.test(h) && !/cambiará de metal/.test(h));
	v.adornos = ['vit_nogal', 'med_terciopelo']; A.guardar(v); cierto(W.poner('vit_nogal', v.adornos) && W.poner('med_terciopelo', v.adornos));
	h = P.html.medallas(v); cierto(/muebles\/med_terciopelo/.test(h) && !/sombra/.test(h), 'colgadas'); h = P.html.trofeos(v); cierto(/muebles\/vit_nogal/.test(h) && !/vista|\?\?\?/.test(h), 'solo lo ganado'); eq((h.match(/vt-pieza/g) || []).length, v.codice.length);
	for (const q of [P.html.medallas(v), h]) cierto(!/\d+ ?(\/|de) ?\d+/.test(q.replace(/style="[^"]*"|<svg.*?<\/svg>/g, '')), 'sin totales'); P.medalla = ''; W.alternar(); cierto(!/muebles/.test(P.html.trofeos(v)), 'apagados, como siempre'); W.alternar();
	cierto(G.CODICE.length <= G.Vitrina.BALDAS.length * G.Vitrina.POR_BALDA, 'caben todos los trofeos');
});
prueba('al ganar medallas suena una sola vez, la del metal más alto', () => {
	const l = [{id: 'a', nombre: 'A', metal: 'bronce'}, {id: 'b', nombre: 'B', metal: 'oro'}, {id: 'c', nombre: 'C', metal: 'plata'}];
	eq([M.sonido(l), M.sonido(l), M.sonido([]), M.sonido(null), M.sonido([{metal: 'bronce'}])], ['MEDALLA_ORO', '', '', '', 'MEDALLA_BRONCE']);
});
prueba('adornos pintados: cada uno con su archivo y ningún archivo de más; los tableros, lo más caro entre lo de diario', () => {
	const L = G.BAZAR.adornos.filter(a => W.archivo(a.id)), usados = L.map(a => W.archivo(a.id)); usados.forEach(f => cierto(fs.existsSync(path.join(raiz, f)), f));
	for (const d of ['fundas', 'albumes', 'tableros', 'muebles', 'cajas']) eq(fs.readdirSync(path.join(raiz, 'img/aventura', d)).filter(f => f !== W.CAJA + '.webp' && usados.indexOf('img/aventura/' + d + '/' + f) < 0), [], d);
	cierto(L.some(a => a.tipo === 'tablero') && L.some(a => a.tipo === 'album')); eq(W.tablero({drawImage() { throw new Error('sin tablero puesto no se dibuja'); }}), undefined);
	const css = fs.readFileSync(path.join(raiz, 'styles.css'), 'utf8'); cierto(/prefers-reduced-motion: reduce\) \{ #album \.al-tapa \{ display: none/.test(css), 'la cubierta no se mueve con menos efectos');
});
console.log('Medallas y vitrinas: ' + ok + ' OK' + (fallas ? ', ' + fallas + ' FALLAS' : '')); process.exitCode = fallas ? 1 : 0;
