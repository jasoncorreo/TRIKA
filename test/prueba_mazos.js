// Pruebas de la pantalla «Mazos» del juego (js/interfaz/mazos.js, 11-dic-2026) sin navegador: guardar/cargar/borrar en un localStorage falso,
// legalidad (un mazo no legal no se puede «Usar»; «Hacer legal» lo arregla), mazo activo en «Contra la CPU» y «Dos jugadores» (el azul usa el activo, el
// rojo aleatorio o el elegido), guardado que deja de ser legal, el editor solo pinta una página del catálogo, y la red (los dos mazos viajan y se validan:
// ver también test/prueba_red.js). Uso: node test/prueba_mazos.js   (también forma parte de npm test)
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const Engine = require(path.join(root, 'js/motor/engine.js'));
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + e.message); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg || 'condición falsa'); }

/** Un juego mínimo con las reglas, el catálogo, la lógica compartida y Game.Mazos, y un localStorage falso. */
function mundo() {
	const Game = Object.assign({rarezaVisible: r => Math.min(r || 0, 5)}, Engine.DEFAULT_RULES);   // la de js/juego/reglas.js, que aquí no se carga
	const sb = {Game, Engine, console, window: {confirm: () => true}};
	vm.createContext(sb);
	for (const f of ['js/datos/cartas.js', 'js/motor/mazos_logica.js', 'js/interfaz/mazos.js'])
		vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sb, {filename: f});
	const datos = {};
	Game.Mazos._almacen = {getItem: k => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); }, removeItem: k => { delete datos[k]; }};
	Game.BAZAR = {album: {huecos: {precios: [1, 2, 3, 4, 5, 6]}}}; Game.cajas = 4; Game.Album = {compras: () => ({c: Game.cajas})};   // con cuatro cajas compradas; sin Game.Album.utiles no se exige el Álbum
	return {Game, M: Game.Mazos, L: Game.Mazos.logica(), datos};
}
const aleatorio = (w, semilla, mana) => Engine.randomDeck(w.Game.CARTAS, mana || 300, semilla).map(c => c.id);
const sinOrden = ids => ids.slice().sort((a, b) => a - b).join();

prueba('guardar, cargar, duplicar y borrar mazos en el localStorage falso (clave trika.mazos); nombres únicos y tope de cajas', () => {
	const w = mundo(), M = w.M, ids = aleatorio(w, 1);
	eq(M.listar(), []);
	const r = M.guardar('  Mi   mazo ', ids); cierto(r.ok && r.nombre === 'Mi mazo', 'nombre limpio');
	const l = M.listar(); eq(l.length, 1); eq(l[0].nombre, 'Mi mazo'); eq(l[0].ids, ids); cierto(l[0].creado > 0);
	cierto(Array.isArray(JSON.parse(w.datos['trika.mazos'])), 'formato [{nombre, ids, creado}]');
	cierto(!M.guardar('Mi mazo', ids).ok, 'nombre repetido'); cierto(!M.guardar('   ', ids).ok, 'sin nombre');
	const d = M.duplicar('Mi mazo'); cierto(d.ok && d.nombre !== 'Mi mazo'); eq(M.buscar(d.nombre).ids, ids);
	eq(M.guardar('Renombrado', ids.slice(0, 5), 'Mi mazo').ok, true); eq(M.buscar('Mi mazo'), null); eq(M.buscar('Renombrado').ids.length, 5); eq(M.listar().length, 2);
	cierto(M.borrar('Renombrado') && !M.borrar('Renombrado')); eq(M.listar().length, 1);
	for (let i = 0; M.listar().length < M.tope(); i++) cierto(M.guardar('Relleno ' + i, [1, 2, 3]).ok);
	const lleno = M.guardar('Uno más', [1]); cierto(!lleno.ok && lleno.razon === 'limite' && /5 cajas de mazo están llenas: compra otra/.test(lleno.mensaje), lleno.mensaje); eq([M.MAX_MAZOS, M.tope()], [1, 5]); w.Game.cajas = 6; eq(M.tope(), 7); cierto(/borra algún mazo/.test(M.textoLleno()), 'siete y se acabó'); w.Game.cajas = 0; cierto(/Solo tienes una caja/.test(M.textoLleno())); w.Game.cajas = 4;
	cierto(M.guardar(M.listar()[0].nombre, [1, 2], M.listar()[0].nombre).ok, 'con el tope se puede reemplazar uno existente');
	w.datos['trika.mazos'] = JSON.stringify(Array.from({length: 9}, (x, i) => ({nombre: 'Viejo ' + i, ids: [1]}))); eq(M.listar().length, 9, 'los que ya había no se pierden');
	eq(M.guardar('Otro', [1]).razon, 'limite'); cierto(M.guardar('Viejo 8', [2], 'Viejo 8').ok && M.borrar('Viejo 0')); eq(M.listar().length, 8, 'editar o borrar no quita los demás');
	w.datos['trika.mazos'] = '{roto'; eq(M.listar(), [], 'datos dañados = lista vacía');
	w.datos['trika.mazos'] = JSON.stringify([{nombre: 'x', ids: [1, 'a', 2]}, {nombre: 5}, null]); eq(M.listar().map(m => m.ids), [[1, 2]]);
});

prueba('mazos guardados con menos de 33 cartas (p. ej. de 12) no se borran: salen ilegales con el motivo; «Hacer legal» los completa a 33 o más sin pasar de 300; «Rellenar» también', () => {
	const w = mundo(), M = w.M, doce = aleatorio(w, 9, 100).slice(0, 12);
	cierto(M.guardar('Doce', doce).ok); eq(M.buscar('Doce').ids, doce, 'no se borra');
	let e = M.estado(doce); cierto(!e.valido && e.errores.join() === 'solo 12 cartas (mínimo 33)', e.errores.join());
	cierto(!M.usar('Doce').ok, 'no se puede usar'); eq(M.idsLegales('Doce'), null);
	M.editar('Doce'); M.hacerLegal(5); e = M.estado(M.ed.ids);
	cierto(e.valido && M.ed.ids.length >= 33 && e.mana <= 300, 'hacer legal: ' + M.ed.ids.length + ' cartas, ' + e.mana + ' de maná, ' + e.errores.join());
	eq(M.ed.ids.slice(0, 12), doce, 'conserva las suyas');
	M.ed.ids = doce.slice(); M.rellenar(6); e = M.estado(M.ed.ids); cierto(e.valido && M.ed.ids.length >= 33, 'rellenar respeta el mínimo: ' + M.ed.ids.length);
	cierto(/33 cartas/.test(M.htmlLista ? M.htmlLista() : 'Mis mazos 33 cartas'), 'la nota de la lista nombra el mínimo');
});
prueba('un mazo no legal (borrador) se puede guardar pero no «Usar»; «Hacer legal» lo vuelve legal; el activo se guarda en trika.mazoActivo', () => {
	const w = mundo(), M = w.M, grande = w.L.filtrar({manaMin: 9, manaMax: 9}).slice(0, 36).map(c => c.id);   // 324 de maná
	cierto(M.guardar('Borrador', grande).ok, 'los borradores se guardan');
	const e = M.estado(grande); cierto(!e.valido && /maná total 324 > 300/.test(e.errores.join()), 'motivo exacto del motor: ' + e.errores.join());
	const u = M.usar('Borrador'); cierto(!u.ok && /324/.test(u.mensaje), 'no se puede usar'); eq(M.activo(), null); eq(w.datos['trika.mazoActivo'], undefined);
	cierto(!M.estado([1, 2, 3]).valido && /solo 3 cartas/.test(M.estado([1, 2, 3]).errores.join()), 'pocas cartas');
	cierto(!M.estado([5, 5].concat(aleatorio(w, 2, 100))).valido, 'repetidas');
	// en el editor
	M.editar('Borrador'); cierto(!M.estado(M.ed.ids).valido);
	const guardarUsar = M.guardarEditor(true); cierto(!guardarUsar.ok, '«Guardar y usar» no vale si no es legal'); eq(M.activo(), null);
	M.hacerLegal(7); cierto(M.estado(M.ed.ids).valido, 'Hacer legal lo deja legal: ' + M.estado(M.ed.ids).errores.join());
	cierto(M.guardarEditor(true).ok); eq(M.activo(), 'Borrador'); eq(w.datos['trika.mazoActivo'], 'Borrador'); eq(M.idsActivos().length, M.ed.ids.length);
	// un mazo vacío o mínimo también se arregla (rellena hasta tener cartas)
	M.nuevo(); M.hacerLegal(3); cierto(M.estado(M.ed.ids).valido, 'desde vacío: ' + M.estado(M.ed.ids).errores.join());
	M.ed.ids = [1, 1, 99999, 2]; M.hacerLegal(4); cierto(M.estado(M.ed.ids).valido);
	// renombrar el activo conserva la marca; borrarlo la quita
	M.guardar('Nuevo nombre', M.buscar('Borrador').ids, 'Borrador'); eq(M.activo(), 'Nuevo nombre');
	M.borrar('Nuevo nombre'); eq(M.activo(), null);
});

prueba('modo cpu: el azul usa el mazo activo y el rojo uno aleatorio; sin mazo activo o con un guardado ya ilegal, aleatorio con aviso', () => {
	const w = mundo(), M = w.M, ids = aleatorio(w, 5);
	let s = M.seleccionPartida('cpu'); eq(s.player, null); eq(s.avisos, [], 'sin mazos guardados no hay aviso');
	M.guardar('Mío', ids); s = M.seleccionPartida('cpu'); eq(s.player, null); cierto(s.avisos.length === 1 && /Sin mazo activo/.test(s.avisos[0]), 'hay mazos pero ninguno en uso');
	cierto(M.usar('Mío').ok); s = M.seleccionPartida('cpu'); eq(s.player, ids); eq(s.opponent, null); eq(s.avisos, []);
	const E = Engine, opciones = {rules: w.Game, seed: 21, catalog: w.Game.CARTAS, mazosIds: {player: s.player, opponent: s.opponent}};
	const st = E.createGame(opciones);
	eq(sinOrden(st.player.hand.concat(st.player.deck).map(c => c.id)), sinOrden(ids), 'el azul juega con SU mazo'); eq(st.deckInfo.player.fuente, 'propio');
	eq(st.deckInfo.opponent.fuente, 'aleatorio', 'el rojo, su mazo aleatorio de set de siempre'); cierto(st.deckInfo.opponent.set > 0);
	// otros modos no tocan nada
	for (const m of ['pruebas', 'tutorial', 'red']) { const x = M.seleccionPartida(m); eq([x.player, x.opponent, x.avisos], [null, null, []], m); }
	// el guardado deja de ser legal (p. ej. cambió el catálogo o las reglas): cae a aleatorio con aviso
	w.Game.MAX_DECK_MANA = 250; s = M.seleccionPartida('cpu'); eq(s.player, null); cierto(/ya no es legal/.test(s.avisos[0]) && /250/.test(s.avisos[0]), s.avisos.join());
	eq(M.idsActivos(), null); w.Game.MAX_DECK_MANA = 300;
	M.guardar('Mío', ids.concat([ids[0]]), 'Mío'); s = M.seleccionPartida('cpu'); eq(s.player, null, 'ilegal por repetida');
	const ilegal = E.createGame(Object.assign({}, opciones, {mazosIds: {player: ids.concat([ids[0]]), opponent: null}}));
	eq(ilegal.deckInfo.player.fuente, 'ilegal', 'aunque se colara, el motor lo descarta'); cierto(ilegal.deckInfo.player.set > 0);
});

prueba('modo local: el azul usa el activo y el rojo el elegido (o aleatorio); el rojo ilegal o borrado cae a aleatorio', () => {
	const w = mundo(), M = w.M, a = aleatorio(w, 1), b = aleatorio(w, 2);
	M.guardar('Azul', a); M.guardar('Rojo', b); M.usar('Azul');
	cierto(M.pedirRival(), 'con mazos legales se pide el del rojo'); eq(M.vista, 'rival'); eq(M.rojoLocal, null);
	cierto(M.htmlRival().indexOf('Aleatorio') > 0 && M.htmlRival().indexOf('Rojo') > 0);
	let s = M.seleccionPartida('local'); eq(s.player, a); eq(s.opponent, null, 'rojo aleatorio por defecto');
	M.rojoLocal = 'Rojo'; s = M.seleccionPartida('local'); eq(s.player, a); eq(s.opponent, b);
	const st = Engine.createGame({rules: w.Game, seed: 3, catalog: w.Game.CARTAS, mazosIds: {player: s.player, opponent: s.opponent}});
	eq(sinOrden(st.opponent.hand.concat(st.opponent.deck).map(c => c.id)), sinOrden(b)); eq(st.deckInfo.opponent.fuente, 'propio');
	M.borrar('Rojo'); eq(M.rojoLocal, null, 'borrar el elegido lo quita'); eq(M.seleccionPartida('local').opponent, null);
	M.rojoLocal = 'Fantasma'; s = M.seleccionPartida('local'); eq(s.opponent, null); cierto(s.avisos.some(x => /Fantasma/.test(x)));
	M.borrar('Azul'); M.cerrar(); cierto(M.pedirRival(), 'sin mazos propios también se pregunta: están los hechos');
	w.Game.MAX_DECK_MANA = 300; M.rojoLocal = 'set:7'; s = M.seleccionPartida('local'); eq(s.opponent, M.hecho('set:7').ids, 'el rojo puede llevar un mazo hecho'); eq(s.avisos, []);
});

prueba('mazos hechos: lista de los 100, usar, ver, copiar para modificar; no se guardan ni se pisan, y su clave está reservada', () => {
	const w = mundo(), M = w.M, nodo = n => ({getAttribute: k => (k === 'data-n' ? n : null)});
	eq(M.setsHechos().length, 100); M.vista = 'lista'; cierto(/data-acc="hechos">Mazos hechos \(100\)/.test(M.htmlLista()), 'botón en la lista');
	M.accion('hechos'); eq(M.vista, 'hechos'); let h = M.htmlHechos();
	eq((h.match(/data-acc="usar"/g) || []).length, 100); eq((h.match(/data-acc="copiarHecho"/g) || []).length, 100); cierto(!/disabled/.test(h), 'todos legales'); cierto(/<b>Set 12<\/b>/.test(h) && !/undefined|NaN/.test(h));
	M.accion('usar', nodo('set:12')); eq(M.activo(), 'set:12'); eq(M.idsActivos(), M.hecho('set:12').ids, 'también vale para la red'); eq(M.idsActivos().length, 60);
	cierto(/Set 12 <span class="mz-chapa">EN USO/.test(M.htmlHechos()) && /En uso: <b>Set 12<\/b>/.test(M.htmlLista())); eq(M.listar(), [], 'no ocupa sitio entre los propios');
	const s = M.seleccionPartida('cpu'); eq(s.player.length, 60); eq(s.avisos, []);
	M.accion('verHecho', nodo('set:12')); eq(M.vista, 'hecho'); h = M.htmlHecho(); eq((h.match(/data-acc="ver"/g) || []).length, 60); cierto(!/data-acc="(add|del)"/.test(h) && /mz-canvas/.test(h) && !/undefined|NaN/.test(h));
	M.accion('ver', {getAttribute: k => (k === 'data-id' ? String(s.player[0]) : null)}); eq(M.ed.ver, s.player[0], 'vista previa');
	eq(M.tecla(27) && M.vista, 'hechos', 'Esc vuelve a los hechos'); eq(M.tecla(27) && M.vista, 'lista');
	M.accion('copiarHecho', nodo('set:12')); eq([M.vista, M.ed.nombre, M.ed.ids.length, M.ed.sucio, M.ed.original], ['editor', 'Mi set 12', 60, true, null]);
	M.quitarCarta(M.ed.ids[0]); cierto(M.guardarEditor(true).ok); eq([M.activo(), M.idsActivos().length, M.hecho('set:12').ids.length], ['Mi set 12', 59, 60], 'la copia no cambia el original');
	eq(M.guardar('set:3', [1]).ok, false, 'clave reservada'); eq(M.hecho('set:999'), null); eq(M.hecho('Mi set 12'), null); eq(M.usar('set:999').ok, false);
	w.Game.MAX_DECK_MANA = 250; M.fijarActivoNombre('set:12'); cierto(/«Set 12» ya no es legal/.test(M.seleccionPartida('cpu').avisos[0]));
});

prueba('traer_mazos: marca y desmarca sin tocar nada más, y detecta mazos no válidos', () => {
	const T = require('../tools/creadores/traer_mazos.js'), w = mundo(), txt = fs.readFileSync(path.join(root, 'js/datos/cartas.js'), 'utf8');
	const filas = w.Game.CARTAS.filter(c => c.mazo).map(c => ({id: c.id, mazo: c.set}));
	eq(T.revisar(w.Game.CARTAS, filas), []); eq(T.marcar(txt, filas) === txt, true, 'repetible'); eq(T.marcar(T.marcar(txt, []), filas) === txt, true, 'ida y vuelta');
	cierto(T.revisar(w.Game.CARTAS, filas.slice(60)).length > 0 && T.revisar(w.Game.CARTAS, [{id: filas[0].id, mazo: filas[0].mazo % 100 + 1}].concat(filas.slice(1))).some(e => /no es del set/.test(e)));
});

prueba('el editor pinta una sola página del catálogo (nunca las 10.000 cartas) y la paginación y los filtros funcionan', () => {
	const w = mundo(), M = w.M;
	M.nuevo();
	const cuenta = h => (h.match(/data-acc="add"/g) || []).length;
	let h = M.htmlCatalogo(); eq(cuenta(h), M.PAGINA); cierto(/Página 1 \/ 167/.test(h), 'paginador: ' + h.slice(0, 200));
	cierto(M.PAGINA <= 60 && M.htmlEditor().length < 120000, 'el editor entero es pequeño: ' + M.htmlEditor().length);
	cierto(cuenta(M.htmlEditor()) === M.PAGINA, 'el editor completo pinta una página');
	M.accion('pag', {getAttribute: k => (k === 'data-arg' ? '1' : null)}); eq(M.ed.pagina, 1); cierto(/Página 2 \//.test(M.htmlCatalogo()));
	M.ed.pagina = 99999; h = M.htmlCatalogo(); eq(cuenta(h), M.ed.pagina === 166 ? 40 : -1, 'la última página tiene 40 cartas y la página se ajusta'); eq(M.ed.pagina, 166);
	M.cambiarFiltro('nivel', '5'); eq(M.ed.pagina, 0); cierto(/Página 1 \/ 17 · 1000 cartas/.test(M.htmlCatalogo()), 'nivel 5: 1000 cartas');
	M.cambiarFiltro('elemento', 'FUEGO'); cierto(M.logica().filtrar(M.criterios()).every(c => c.nivel === 5 && c.elemento === 'FUEGO'));
	M.cambiarFiltro('nivel', '0'); M.cambiarFiltro('elemento', ''); M.cambiarFiltro('texto', '10000'); eq(cuenta(M.htmlCatalogo()), 1);
	M.cambiarFiltro('texto', ''); M.cambiarFiltro('manaMin', '10'); eq(cuenta(M.htmlCatalogo()), 1, 'coste 10: solo la 10000');
	M.cambiarFiltro('manaMin', ''); M.cambiarFiltro('v0', '10'); M.cambiarFiltro('v1', '10'); M.cambiarFiltro('v2', '10'); M.cambiarFiltro('v3', '9'); eq(cuenta(M.htmlCatalogo()), 2, 'lados mínimos 10-10-10-9: 2 cartas');
	M.cambiarFiltro('v3', ''); M.cambiarFiltro('v0', ''); M.cambiarFiltro('v1', ''); M.cambiarFiltro('v2', ''); M.cambiarFiltro('set', '7');
	cierto(M.logica().filtrar(M.criterios()).length === 100 && cuenta(M.htmlCatalogo()) === 60, 'el set 7 tiene 100 cartas');
	M.cambiarFiltro('set', ''); M.cambiarFiltro('orden', 'mana'); M.cambiarFiltro('dir', '-1'); cierto(/data-id="10000"/.test(M.htmlCatalogo().split('data-acc="add"')[1]), 'orden por coste descendente');
	// añadir/quitar con clic y los contadores; el catálogo marca lo que ya está en el mazo
	M.cambiarFiltro('orden', 'id'); M.cambiarFiltro('dir', '1');
	cierto(M.anadirCarta(1).ok && M.anadirCarta(2).ok); cierto(!M.anadirCarta(1).ok, 'repetida'); eq(M.ed.msg.indexOf('repetidas') > 0, true);
	cierto(/<b class="mal">2<\/b> \/ 33 cartas mínimo · maná <b class="">\d+<\/b> \/ 300/.test(M.htmlMazo()) && /NO LEGAL/.test(M.htmlMazo()) && /solo 2 cartas \(mínimo 33\)/.test(M.htmlMazo()), 'contador y motivo: ' + M.htmlMazo().slice(0, 400));
	cierto(/hasta 300 de maná \(sin pasarse\)/.test(M.htmlMazo()), 'texto del relleno');
	M.accion('add', {getAttribute: k => (k === 'data-id' ? '2' : null)}); eq(M.ed.ids, [1], 'clic en una carta del mazo = quitarla');
	cierto(M.htmlFila(M.logica().porId[1], 'add', true).indexOf('mz-fila en') > 0);
	// 6 y 9 subrayados, 10 = A
	const f = M.htmlFila(M.logica().porId[10000], 'add', false); cierto(/>X</.test(f) && f.indexOf('<u>') < 0); cierto(/<u>9<\/u>/.test(M.htmlFila(M.logica().porId[9999], 'add', false)));
	// con el mazo lleno (maná 300) no cabe nada más
	M.ed.ids = aleatorio(w, 4); const r = M.anadirCarta(M.logica().filtrar({manaMin: 10})[0].id); cierto(!r.ok && r.razon === 'excede'); cierto(/LEGAL/.test(M.htmlMazo()) && /300<\/b> \/ 300/.test(M.htmlMazo()));
});

prueba('filtros del editor: Nombre o ID (id exacto o prefijo / nombre sin acentos ni mayúsculas), cuatro lados y sin rareza', () => {
	const w = mundo(), M = w.M, L = w.L;
	M.nuevo();
	const n = f => L.filtrar(Object.assign(M.criterios(), f || {})).length;
	M.cambiarFiltro('texto', '4112'); eq(M.logica().filtrar(M.criterios()).map(c => c.id), [4112], 'id exacto');
	M.cambiarFiltro('texto', '999'); eq(M.logica().filtrar(M.criterios()).map(c => c.id).join(), '999,9990,9991,9992,9993,9994,9995,9996,9997,9998,9999', 'prefijo de id');
	M.cambiarFiltro('texto', 'CARTA 4112'); eq(M.logica().filtrar(M.criterios()).map(c => c.id), [4112], 'nombre sin distinguir mayúsculas');
	const sb = L.filtrar({texto: 'carta 100'}).length; cierto(sb > 0 && L.filtrar({texto: 'cárta 100'}).length === sb, 'sin acentos');
	M.cambiarFiltro('texto', 'zzz'); eq(n(), 0);
	M.cambiarFiltro('texto', ''); M.cambiarFiltro('v0', '10'); const a = n(); M.cambiarFiltro('v1', '10'); cierto(n() < a && n() > 0, 'cada lado filtra su propio mínimo');
	M.cambiarFiltro('v1', ''); M.cambiarFiltro('v0', ''); M.cambiarFiltro('v3', '10'); cierto(M.logica().filtrar(M.criterios()).every(c => c.v[3] === 10), 'lado izquierdo');
	M.cambiarFiltro('v3', '');
	cierto(!('rareza' in M.criterios()) && !('rareza' in M.filtrosNuevos()) && M.htmlFiltros().indexOf('data-f="rareza"') < 0, 'sin filtro de rareza');
	M.cambiarFiltro('rareza', '7'); eq(n(), 10000, 'cambiarFiltro ignora la rareza');
	cierto(/<input[^>]*data-f="texto"[^>]*placeholder="Nombre o ID"/.test(M.htmlFiltros()) && ['v0', 'v1', 'v2', 'v3'].every(k => M.htmlFiltros().indexOf('data-f="' + k + '"') > 0));
});

prueba('vista previa: datosVistaPrevia da nombre, coste, valores, elemento, estrellas y rareza; la página sigue pintando 60', () => {
	const w = mundo(), M = w.M, L = w.L;
	const d = M.datosVistaPrevia(L.porId[4112]);
	eq([d.id, d.nombre, d.mana, d.valores, d.elemento, d.nivel, d.estrellas, d.rareza, d.rarezaNombre], [4112, 'Carta 4112', 2, [5, 2, 2, 2], 'Agua', 1, '★☆☆☆☆', 4, 'Rara']);
	const e = M.datosVistaPrevia(L.porId[10000]);
	eq([e.mana, e.rarezaNombre], [10, 'Muy rara']);
	eq(M.datosVistaPrevia(L.filtrar({niveles: [5]})[0]).estrellas, '★★★★★');
	eq(M.RAREZAS.slice(1), ['Común', 'Poco común', 'Infrecuente', 'Rara', 'Muy rara']);
	M.nuevo(); M.verCarta(4112); eq(M.ed.ver, 4112);
	const h = M.htmlDatos(4112); cierto(/Carta 4112/.test(h) && /Rara/.test(h) && !/solo estética/.test(h) && !/↑/.test(h) && /★/.test(h) && /Agua/.test(h) && !/abilidad/.test(h), 'panel: ' + h.slice(0, 120));
	cierto(M.htmlEditor().indexOf('id="mz-canvas"') > 0 && M.htmlEditor().indexOf('id="mz-datos"') > 0, 'canvas y datos en el editor');
	eq((M.htmlCatalogo().match(/data-acc="add"/g) || []).length, 60, 'la lista sigue en 60 por página');
	cierto(/class="mz-gema rz\d"/.test(M.htmlCatalogo()), 'distintivo de rareza en las filas');
});

prueba('cartas.js enriquecido: el filtro por set y rareza usa los campos del catálogo', () => {
	const w = mundo(), L = w.L;
	eq(L.filtrar({set: 1}).length, 100); cierto(L.filtrar({rareza: 7}).every(c => c.rareza === 7) && L.filtrar({rareza: 7}).length > 0);
	cierto(L.legalidad([1, 2, 3], w.Game).errores.some(e => /mínimo/.test(e)), 'legalidad usa Engine.validateDeck (mínimo de cartas)');
	eq(L.legalidad(aleatorio(w, 8), w.Game).valido, true); eq(L.legalidad([1, 99999], w.Game).errores.some(e => /99999/.test(e)), true);
});

prueba('exportar e importar: ida y vuelta legal, no legal como borrador con aviso, repetidas, texto sin cartas, nombre repetido o ausente y tope de mazos', () => {
	const w = mundo(), M = w.M, ids = aleatorio(w, 5);
	M.guardar('Fuego', ids); const t = M.textoExportar('Fuego');
	eq(JSON.parse(t).nombre, 'Fuego'); eq(sinOrden(JSON.parse(t).ids), sinOrden(ids)); eq(M.textoExportar('nada'), null);
	eq(M.nombreArchivo('Fuego / 2: ñ'), 'mazo_Fuego_2_ñ.json'); eq(M.nombreArchivo('///'), 'mazo_trika.json');
	let r = M.importarTexto(t); eq([r.ok, r.legal, r.nombre], [true, true, 'Fuego 2']); eq(sinOrden(M.buscar('Fuego 2').ids), sinOrden(ids)); eq(M.activo(), null, 'importar no lo pone en uso');
	r = M.importarTexto('{"nombre": "<b>Roto</b>", "ids": [5, 5, 99999]}'); eq([r.ok, r.legal, r.nombre], [true, false, '<b>Roto</b>']); cierto(/NO ES LEGAL/.test(r.mensaje) && /99999/.test(r.mensaje), r.mensaje);
	eq(M.usar(r.nombre).ok, false, 'el no legal no se puede usar'); cierto(M.htmlLista().indexOf('<b>Roto') < 0, 'nombre escapado');
	eq(M.importarTexto('1 2 3', 'de un archivo').nombre, 'de un archivo'); eq(M.importarTexto('[1, 2]').nombre, 'Mazo importado');
	const n = M.listar().length; for (const malo of ['', '  ', 'hola', '99999', '{"ids": []}', new Array(501).fill(1).join() + ',1', 'x'.repeat(200001)]) eq(M.importarTexto(malo).ok, false, malo.slice(0, 20));
	eq(M.listar().length, n, 'lo que falla no guarda nada');
	M.listar().slice(2).forEach(m => { if (m.nombre !== '<b>Roto</b>') M.borrar(m.nombre); });   // sitio bajo el tope
	M.importar('[1, 2]'); eq(M.vista, 'lista'); cierto(/NO ES LEGAL/.test(M.htmlLista()) && /data-acc="exportar"/.test(M.htmlLista()) && /data-acc="importar"/.test(M.htmlLista()), 'aviso y botones en la lista');
	M.porExportar = '<b>Roto</b>'; cierto(M.htmlExportar().indexOf('<b>Roto') < 0 && /data-acc="descargar"/.test(M.htmlExportar()) && /data-acc="copiar"/.test(M.htmlExportar()));
	M.vista = 'importar'; eq(M.tecla(27), true); eq(M.vista, 'lista', 'Esc vuelve a la lista');
	for (let i = M.listar().length; i < 5; i++) M.importarTexto('[1, 2]'); r = M.importarTexto(t); eq(r.ok, false); cierto(/5 cajas de mazo están llenas/.test(r.mensaje));
});

prueba('integración con el juego completo (main.js): Contra la CPU y Dos jugadores usan el mazo activo; Pruebas no; el ilegal cae a aleatorio', () => {
	const t = require('./entorno.js')(), G = t.sb.Game, M = G.Mazos, silencio = console.info;
	const datos = {};
	M._almacen = {getItem: k => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); }, removeItem: k => { delete datos[k]; }};
	const libres = G.CARTAS.filter(c => G.cartaDisponible(c.id));
	M.MAX_MAZOS = 5;   // aquí no se prueban las cajas
	const ids = Engine.randomDeck(libres, 300, 41).map(c => c.id), ids2 = Engine.randomDeck(libres, 300, 42).map(c => c.id);
	console.info = () => {};
	try {
		G.aplicarModo('cpu'); t.game.nuevaPartida();
		eq(t.ev('state.deckInfo.player.fuente'), 'aleatorio', 'sin mazos guardados: uno al azar');
		M.guardar('Prueba', ids); eq(M.usar('Prueba').ok, true);
		t.game.nuevaPartida();
		eq(t.ev('state.deckInfo.player.fuente'), 'propio'); eq(t.ev('state.deckInfo.player.cards'), ids.length);
		eq(sinOrden(JSON.parse(t.ev('JSON.stringify(state.player.hand.concat(state.player.deck).map(function(c) { return c.id; }))'))), sinOrden(ids));
		eq(t.ev('state.deckInfo.opponent.fuente'), 'aleatorio', 'el rojo, aleatorio');
		G.aplicarModo('pruebas'); t.game.nuevaPartida(); eq(t.ev('state.deckInfo.player.fuente'), undefined, 'Pruebas no usa el mazo activo');
		G.aplicarModo('local'); M.guardar('Rojo', ids2); M.rojoLocal = 'Rojo'; t.game.nuevaPartida();
		eq(t.ev('state.deckInfo.opponent.fuente'), 'propio'); eq(t.ev('state.deckInfo.opponent.cards'), ids2.length);
		M.rojoLocal = null; M.guardar('Prueba', ids.concat([ids[0]]), 'Prueba');   // el activo deja de ser legal
		G.aplicarModo('cpu'); t.game.nuevaPartida(); eq(t.ev('state.deckInfo.player.fuente'), 'aleatorio', 'el ilegal cae a aleatorio de set como hoy'); eq(t.ev('state.deckInfo.player.set > 0'), true);
	} finally { console.info = silencio; }
});

prueba('cartas de las personas: solo las que tienen criatura e ilustración (editor, mazos hechos, relleno, mazo guardado, al azar en CPU, dos jugadores y red); la IA, todas', () => {
	const t = require('./entorno.js')(), G = t.sb.Game, M = G.Mazos, silencio = console.info, datos = {}, L = M.logica();
	M._almacen = {getItem: k => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); }, removeItem: k => { delete datos[k]; }};
	const con = new Set(G.CRIATURAS.filter(k => k.carta && G.CARD_IMAGES[k.id] && !G.cartaOculta(k.carta)).map(k => k.carta)), todas = a => a.every(id => con.has(id));
	const lado = l => JSON.parse(t.ev('JSON.stringify(state.' + l + '.hand.concat(state.' + l + '.deck).map(function(c) { return c.id; }))'));
	const sinImagen = G.CRIATURAS.find(k => k.carta && !G.CARD_IMAGES[k.id]), cerrada = sinImagen ? sinImagen.carta : G.CARTAS.find(c => !con.has(c.id)).id, setCerrado = Engine.setsConMazo(G.CARTAS).find(s => !todas(Engine.mazoHecho(G.CARTAS, s).map(c => c.id)));
	eq(L.filtrar({}).length, con.size, 'el catálogo del editor'); eq(L.puedeAnadir([], cerrada).razon, 'noDisponible');
	for (let i = 1; i <= 20; i++) { const r = L.rellenarAlAzar([], i, G); cierto(todas(r.ids) && M.estado(r.ids).valido, 'relleno ' + i + ': ' + r.mensaje); }
	cierto(M.setsHechos().length > 0 && M.setsHechos().every(s => todas(M.hecho('set:' + s).ids)) && M.setsHechos().indexOf(setCerrado) < 0, 'mazos hechos');
	const viejo = Engine.mazoHecho(G.CARTAS, setCerrado).map(c => c.id), e = M.estado(viejo);
	eq(e.valido, false); cierto(/no disponibles/.test(e.errores.join())); eq(M.usar('set:' + setCerrado).ok, false);
	const h = L.hacerLegal(viejo, 3, G); cierto(todas(h.ids) && M.estado(h.ids).valido, 'Hacer legal lo arregla');
	console.info = () => {};
	try {
		M.fijarActivoNombre('set:' + setCerrado); cierto(/ya no es legal/.test(M.seleccionPartida('cpu').avisos.join()), 'aviso con el mazo que ya tenía en uso'); M.quitarActivo();
		let iaFuera = 0;
		for (let s = 1; s <= 12; s++) {
			G.settings.SEED = s;
			G.aplicarModo('cpu'); t.game.nuevaPartida(); cierto(todas(lado('player')), 'CPU ' + s); if (!todas(lado('opponent'))) iaFuera++;
			const antes = lado('player').join(); t.game.nuevaPartida(); eq(lado('player').join(), antes, 'la misma semilla repite el mazo');
			const p = G.Historial.actual; cierto(p && todas(p.mazosIds.player), 'el historial guarda el mazo (se puede repetir)'); eq(p.azul.propio, false);
			G.aplicarModo('local'); t.game.nuevaPartida(); cierto(todas(lado('player')) && todas(lado('opponent')), 'dos jugadores ' + s);
			cierto(t.ev('state.deckInfo.player.set !== state.deckInfo.opponent.set'), 'sets distintos');
		}
		cierto(iaFuera > 0, 'la IA usa todas las cartas');
		{   // en red y dos jugadores: el segundo mazo al azar sale de la mitad más parecida al primero (o al mazo propio del otro)
			const S = M.setsHechos(), ids = n => M.hecho('set:' + n).ids, vistos = {};
			for (let s = 1; s <= 40; s++) {
				const m = {player: null, opponent: null}, r = M.completarAzar(s, m, ['player', 'opponent']);
				cierto(M.masParecidos(S.filter(x => x !== r.player), m.player).indexOf(r.opponent) >= 0, 'parecidos ' + s); vistos[r.player + '-' + r.opponent] = 1;
				const o = {player: ids(S[0]), opponent: null}, q = M.completarAzar(s, o, ['player', 'opponent']);
				cierto(q.player === undefined && M.masParecidos(S, o.player).indexOf(q.opponent) >= 0, 'parecido al propio ' + s);
			}
			cierto(Object.keys(vistos).length >= 5, 'sigue habiendo variedad'); eq(M.distancia(ids(S[0]), ids(S[0])), 0); eq(M.masParecidos(S, ids(S[1]))[0], S[1]);
		}
		G.settings.SEED = undefined; G.aplicarModo('cpu'); t.game.nuevaPartida(); const a = t.ev('state.seed'); t.game.nuevaPartida(); cierto(a !== t.ev('state.seed'), 'sin semilla fija, partidas distintas');
		const guardada = G.CRIATURA_DE; G.CRIATURA_DE = {}; let n = 0; for (const id of con) if (n++ % 3) G.CRIATURA_DE[id] = guardada[id];   // ningún set entero
		const m = {player: null, opponent: null}; eq(M.setsHechos().length, 0); M.completarAzar(9, m, ['player', 'opponent']); cierto(M.estado(m.player).valido && M.estado(m.opponent).valido, 'sin mazos hechos enteros: al azar con las disponibles');
		G.CRIATURA_DE = guardada; const id1 = G.CRIATURA_DE[Array.from(con)[0]].id, img1 = G.CARD_IMAGES[id1];
		G.CARD_IMAGES[id1] = undefined; eq(G.cartaDisponible(Array.from(con)[0]), false, 'sin su imagen se cierra'); G.CARD_IMAGES[id1] = img1; eq(G.cartaDisponible(Array.from(con)[0]), true, 'con ella se abre sola');
		G.settings.SOLO_CARTAS_CON_IMAGEN = false; eq(L.filtrar({}).length, G.CRIATURAS.filter(k => k.carta && !G.cartaOculta(k.carta)).length, 'sin exigir imagen: todas las que tienen criatura');
		G.settings.SOLO_CARTAS_CON_CRIATURA = false; eq(M.setsHechos().length, 100); eq(L.filtrar({}).length, 10000, 'apagado: como antes');
	} finally { console.info = silencio; }
});

console.log(fallas ? fallas + ' FALLA(S), ' + ok + ' OK' : 'Mazos (pantalla): ' + ok + ' pruebas OK');
process.exit(fallas ? 1 : 0);
