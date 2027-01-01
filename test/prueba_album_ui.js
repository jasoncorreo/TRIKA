// PANTALLA DEL ÁLBUM (js/interfaz/album_ui.js): HTML por estado, que nunca se vea el número de carta / set ni totales, filtros y orden, revelado,
// línea del fin de partida, enganches (Mazos, Pruebas) y que la «Vista de pruebas» no guarde nada. Uso: node test/prueba_album_ui.js
'use strict';
const fs = require('fs'), path = require('path');
const cargar = require('./entorno.js');
let ok = 0, fallas = 0;
function prueba(nombre, fn) { try { fn(); ok++; } catch (e) { fallas++; console.log('FALLA: ' + nombre + '\n   ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   ')); } }
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' esperado ' + JSON.stringify(b) + ', obtenido ' + JSON.stringify(a)); }
function cierto(c, msg) { if (!c) throw new Error(msg); }

const t = cargar(), G = t.global('Game'), U = G.AlbumUI, A = G.Album;
const almacen = {};
t.sb.window.localStorage = {getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }};

// #album falso: guarda lo pintado y los manejadores
const manejadores = {};
let teclas = null;
const album = {hidden: true, innerHTML: '', className: '', addEventListener: (n, f) => { manejadores[n] = f; }, querySelector: () => null, querySelectorAll: () => []};
const getPrevio = t.sb.document.getElementById;
t.sb.document.getElementById = id => (id === 'album' ? album : getPrevio(id));
t.sb.window.addEventListener = (n, f) => { if (n === 'keydown') teclas = f; };

// cuatro cartas disponibles de ids altos (para reconocer el número si se escapara) y un Álbum con los cuatro estados
const libres = G.CARTAS.filter(c => G.cartaDisponible(c.id) && c.id > 100 && c.id < 1900);
const obtenida = libres[0], vista = libres.find(c => c.set !== obtenida.set), perdida = libres.filter(c => c !== obtenida && c !== vista)[0],
	oculta = libres.find(c => c.set === obtenida.set && c !== obtenida && c !== perdida && c !== vista);
const ahora = new Date(2026, 11, 24, 12).getTime();
function datosPrueba() {
	const d = {formato: 1, creado: ahora, cartas: {}};
	d.cartas[obtenida.id] = {e: 'o', vista: ahora, obtenida: ahora, nueva: 1, n: {j: 3, do: 2}};
	d.cartas[vista.id] = {e: 'v', vista: ahora};
	d.cartas[perdida.id] = {e: 'p', vista: ahora, obtenida: ahora};
	return d;
}
function guardarPrueba() { almacen['trika.album'] = JSON.stringify(datosPrueba()); }
function preparar() { guardarPrueba(); U.todo = false; U.filtros = U.filtrosNuevos(); U.abiertos = {}; U.recien = {}; U.cargar(); U.col.forEach(c => { U.abiertos[c.nombre] = true; }); }

/** Lo que una persona puede leer u oír: texto y atributos title / aria-label / alt / placeholder. */
function visible(html) {
	const atr = [];
	html.replace(/\s(?:title|aria-label|alt|placeholder)="([^"]*)"/g, (m, v) => { atr.push(v); return m; });
	return html.replace(/<option[^>]*>/g, ' ').replace(/<[^>]*>/g, ' ') + ' ' + atr.join(' ');
}
function sinNumeros(html, donde) {
	const v = visible(html);
	[obtenida, vista, perdida, oculta].forEach(c => cierto(!new RegExp('(^|\\D)' + c.id + '(\\D|$)').test(v), donde + ': se ve el número de carta ' + c.id));
	cierto(!/\d\s*(\/|de)\s*\d/.test(v) && v.indexOf('%') < 0, donde + ': parece un total («x de y», %)');
	cierto(!/\bset\b|faltan|#\s*\d/i.test(v), donde + ': set, «faltan» o número con #');
	cierto(!/undefined|null|NaN/.test(v), donde + ': valor sin pintar');
}

prueba('cartas de prueba disponibles', () => cierto(obtenida && vista && perdida && oculta, 'faltan cartas'));

prueba('los cuatro estados se pintan distintos y sin números', () => {
	preparar();
	const f = id => U.htmlCarta(U.fichaDe(id)), o = f(obtenida.id), v = f(vista.id), p = f(perdida.id), n = f(oculta.id);
	cierto(/al-carta obtenida/.test(o) && /data-acc="ficha"/.test(o) && />Nueva</.test(o) && o.indexOf('basico/img/c/') > 0 && /loading="lazy"/.test(o), 'obtenida');
	cierto(/al-carta vista/.test(v) && />Vista</.test(v), 'vista');
	cierto(visible(v).indexOf(U.fichaDe(obtenida.id).nombre) < 0, 'la vista no dice nombre de otra');
	const nombreVista = A.ficha(vista.id, A.todas()).nombre;
	cierto(v.indexOf(U.esc(nombreVista)) < 0, 'la vista no lleva su nombre');
	cierto(/al-carta perdida/.test(p) && />Perdida</.test(p) && /al-grieta/.test(p), 'perdida');
	cierto(/al-carta nada/.test(n) && n.indexOf('???') > 0 && !/data-acc|data-id|<img|--rz/.test(n), 'sin descubrir: ni imagen, ni rareza, ni id');
	[o, v, p, n].forEach((h, i) => sinNumeros(h, 'carta ' + i));
});

prueba('pantalla: portada, resumen (perdidas solo si hay), capítulos plegables y sin totales', () => {
	preparar();
	const h = U.htmlPantalla();
	cierto(/<h1>Álbum<\/h1>/.test(h) && />Obtenidas</.test(h) && />Avistadas</.test(h) && />Perdidas</.test(h) && !/Rareza más alta|Con brillo/.test(h), 'resumen');
	U.col.forEach(c => cierto(h.indexOf(U.esc(c.nombre)) > 0 && h.indexOf(c.grado) > 0, 'capítulo ' + c.nombre));
	cierto(/al-carta nada/.test(h), 'hay siluetas sin filtros');
	sinNumeros(h, 'pantalla');
	const r = U.htmlResumen({obtenidas: 3, avistadas: 0, perdidas: 0, colecciones: 1, porRareza: {1: 2, 3: 1}});
	cierto(r.indexOf('Perdidas') < 0, 'sin perdidas no se nombran'); cierto(/Común<\/dt><dd>2</.test(r) && /Infrecuente<\/dt><dd>1</.test(r) && !/Poco común|Rara|rara/.test(r), 'solo las rarezas que se tienen');
	const suyas = Object.keys(A.resumen(U.datos).porRareza).map(Number); cierto(suyas.length > 0); for (let n = 1; n <= 5; n++) cierto((U.htmlFiltros().indexOf('>' + U.rarezaNombre(n) + '</option>') > 0) === (suyas.indexOf(n) >= 0), 'filtro ' + n);
	U.abiertos = {};
	cierto(U.htmlCuerpo().indexOf('al-rejilla') < 0, 'capítulo cerrado: no pinta cartas');
});

prueba('ficha de cada estado', () => {
	preparar(); U.compras = {f: ['cronica', 'leyendas', 'familias'], p: 0, m: 0};   // con todo comprado; lo sencillo, en prueba_ampliaciones.js
	const o = U.htmlDetalle(U.fichaDe(obtenida.id)), p = U.htmlDetalle(U.fichaDe(perdida.id)), v = U.htmlDetalle(U.fichaDe(vista.id));
	U.ESTADISTICAS.forEach(s => cierto(o.indexOf(s[1]) > 0, 'estadística ' + s[1]));
	cierto(o.indexOf('Habilidad') > 0 && o.indexOf('Coste de maná') > 0 && o.indexOf('Afinidad') > 0 && /24 de diciembre de 2026/.test(o) && />—</.test(o), 'ficha completa');
	cierto(/al-cruz/.test(o) && /Nivel \d/.test(o) && /data-acc="mover"/.test(o), 'cruz, nivel y flechas');
	cierto(p.indexOf('Perdida') > 0 && p.indexOf('Coste de maná') > 0, 'perdida con datos');
	cierto(v.indexOf('Carta avistada') > 0 && v.indexOf('Coste') < 0 && v.indexOf('al-cruz') < 0 && v.indexOf('Vista el') > 0, 'vista sin datos');
	eq(U.htmlDetalle(U.fichaDe(oculta.id)), '', 'la no descubierta no se abre');
	eq(U.abrirFicha(oculta.id), false, 'abrirFicha de una no descubierta');
	cierto(o.indexOf('Simular') < 0, 'sin botones de simulación fuera de Pruebas');
	sinNumeros(o, 'ficha obtenida'); sinNumeros(p, 'ficha perdida'); sinNumeros(v, 'ficha vista');
});

prueba('filtros: nombre sin acentos, nunca por número; elemento / nivel / nombre dejan fuera las vistas; sin siluetas', () => {
	preparar();
	const ids = () => U.lista().map(f => f.id).sort((a, b) => a - b), todas = [obtenida.id, vista.id, perdida.id].sort((a, b) => a - b);
	eq(ids(), todas, 'sin filtros');
	const fo = U.fichaDe(obtenida.id);
	U.filtros.texto = U.normal(fo.nombre).toUpperCase();
	cierto(ids().indexOf(obtenida.id) >= 0 && ids().indexOf(vista.id) < 0, 'por nombre');
	for (const n of ['645', String(obtenida.id), String(vista.id)]) { U.filtros.texto = n; eq(ids(), [], 'búsqueda por número ' + n); }
	cierto(U.htmlCuerpo().indexOf('Ninguna carta') > 0, 'mensaje sin resultados');
	U.filtros = U.filtrosNuevos(); U.filtros.nivel = String(fo.nivel);
	cierto(ids().indexOf(obtenida.id) >= 0 && ids().indexOf(vista.id) < 0, 'nivel');
	cierto(U.htmlCuerpo().indexOf('al-carta nada') < 0, 'con filtro no hay siluetas');
	U.filtros = U.filtrosNuevos(); U.filtros.elemento = String(fo.elementoId);
	cierto(ids().indexOf(obtenida.id) >= 0 && ids().indexOf(vista.id) < 0, 'elemento');
	U.filtros = U.filtrosNuevos(); U.filtros.rareza = String(U.fichaDe(vista.id).rareza);
	cierto(ids().indexOf(vista.id) >= 0, 'rareza incluye las vistas');
	for (const e of [['obtenida', obtenida.id], ['vista', vista.id], ['perdida', perdida.id]]) { U.filtros = U.filtrosNuevos(); U.filtros.estado = e[0]; eq(ids(), [e[1]], 'estado ' + e[0]); }
	U.filtros = U.filtrosNuevos();
	eq(U.cambiarFiltro('noexiste', 'x'), false);
});

prueba('órdenes: nombre, rareza, nivel, usadas y recientes (las sin nombre al final)', () => {
	U.todo = true; U.datos = A.todas(); U.filtros = U.filtrosNuevos(); U.cargar();
	const usada = U.col[1].fichas[0].id;
	U.datos.cartas[usada].n = {j: 9}; U.cargar();
	const por = o => { U.filtros.orden = o; return U.lista(); };
	const n = por('nombre').map(f => U.normal(f.nombre));
	eq(n, n.slice().sort(), 'nombre');
	for (const par of [['rareza', 'rareza'], ['nivel', 'nivel']]) { const l = por(par[0]); cierto(l.every((f, i) => !i || l[i - 1][par[1]] >= f[par[1]]), par[0]); }
	eq(por('usadas')[0].id, usada, 'más usadas');
	cierto(por('recientes').length === Object.keys(U.datos.cartas).length, 'recientes: todas');
	cierto(U.htmlCuerpo().indexOf('al-cap') < 0 && U.htmlCuerpo().indexOf('al-rejilla') > 0, 'orden distinto de colección: una sola rejilla');
	U.todo = false; preparar(); U.filtros.orden = 'nombre';
	eq(U.lista()[2].id, vista.id, 'la vista, al final');
});

prueba('revelado: boca abajo sin nombre, volteada con nombre; rejilla de todas; sonido por rareza', () => {
	preparar();
	const f = U.fichaDe(obtenida.id), r = {ids: [obtenida.id, perdida.id], i: 0, vuelta: false, todas: false};
	const atras = U.htmlRevelado(r);
	cierto(atras.indexOf('al-dorso') > 0 && /#album \.al-dorso i \{[^}]*--dorso, url\("img\/card-back\.png"\)/.test(require('fs').readFileSync(require('path').join(__dirname, '../styles.css'), 'utf8')) && atras.indexOf('Revelar todas') > 0 && atras.indexOf(U.esc(f.nombre)) < 0, 'boca abajo');
	cierto((atras.match(/<i style="--x/g) || []).length <= 14, 'pocas brasas');
	r.vuelta = true;
	cierto(U.htmlRevelado(r).indexOf(U.esc(f.nombre)) > 0, 'volteada');
	r.todas = true;
	cierto(U.htmlRevelado(r).indexOf('al-rejilla') > 0 && U.htmlRevelado(r).indexOf('data-acc="ficha"') < 0, 'todas, sin abrirse');
	sinNumeros(atras, 'revelado'); sinNumeros(U.htmlRevelado(r), 'todas');
	G.settings.REDUCED_FX = true; r.todas = false; r.vuelta = false;
	cierto(U.htmlRevelado(r).indexOf('<i style="--x') < 0, 'REDUCED_FX: sin partículas');
	G.settings.REDUCED_FX = false;
	eq([1, 3, 4, 5].map(U.sonidoRareza), ['MANA_GAIN', 'TALLY_TOTAL', 'RARE_REVEAL', 'LEGENDARY_REVEAL']);
});

prueba('abrir con cartas nuevas: ceremonia, marcarVista al acabar, Esc cierra y las teclas no pasan', () => {
	guardarPrueba();
	eq(U.abrir(), true);
	cierto(!album.hidden && U.abierto() && U.revelado && U.revelado.ids.indexOf(obtenida.id) >= 0, 'abre con la ceremonia');
	let parado = 0;
	const tecla = c => teclas({keyCode: c, stopPropagation: () => parado++, preventDefault: () => {}});
	eq(U.accion('voltear'), true); eq(U.revelado.vuelta, true);
	U.accion('siguiente');
	eq(U.revelado, null, 'última carta: termina'); eq(A.nuevas(), [], 'sin marca de nueva');
	cierto(U.esNueva(U.fichaDe(obtenida.id)), 'la insignia sigue mientras el Álbum está abierto');
	U.abrirFicha(obtenida.id);
	const primera = U.ficha_;
	tecla(39); cierto(U.ficha_ !== primera, 'flecha derecha'); tecla(37); eq(U.ficha_, primera, 'flecha izquierda');
	tecla(27); eq(U.ficha_, 0, 'Esc cierra la ficha'); cierto(U.abierto(), 'sigue abierto');
	tecla(90); tecla(27); cierto(!U.abierto() && album.hidden, 'Esc cierra el Álbum');
	eq(parado, 5, 'ninguna tecla sigue hacia el juego');
	tecla(90); eq(parado, 5, 'cerrado no intercepta');
});

prueba('vista de pruebas: todo obtenido, simular y probar revelado sin guardar nada', () => {
	guardarPrueba();
	const antes = almacen['trika.album'];
	U.abrir({todo: true});
	cierto(album.innerHTML.indexOf('Vista de pruebas') > 0 && !U.revelado, 'rótulo y sin ceremonia');
	sinNumeros(album.innerHTML, 'vista de pruebas');
	U.abrirFicha(obtenida.id);
	cierto(U.htmlDetalle(U.fichaDe(obtenida.id), true).indexOf('Probar revelado') > 0, 'botones de simulación');
	for (const e of ['vista', 'perdida', '', 'obtenida']) {
		U.accion('simular', {getAttribute: a => (a === 'data-arg' ? e : null)});
		eq(U.fichaDe(obtenida.id).estado, e, 'simular ' + e);
		const h = U.htmlDetalle(U.fichaDe(obtenida.id), true);
		cierto(h.indexOf('data-acc="simular"') > 0, 'siempre se puede volver a cambiar'); sinNumeros(h, 'simulada ' + e);
	}
	U.accion('probar'); cierto(U.revelado, 'revelado de prueba');
	U.accion('voltear'); U.accion('siguiente');
	eq(U.ficha_, obtenida.id, 'vuelve a la ficha');
	U.cerrar();
	eq(almacen['trika.album'], antes, 'nada guardado');
	eq(U.simular(obtenida.id, 'vista'), false, 'fuera de Pruebas no se simula');
});

prueba('fin de partida: línea y botón solo si hubo cartas nuevas (CPU y red)', () => {
	A.ultimo = null;
	eq(U.htmlFin(), '');
	cierto(G.FinPartida.html({ganador: 1, nuevos: []}, 'APRENDIZ').indexOf('data-fin="album"') < 0, 'sin nuevas');
	A.ultimo = {nuevas: [obtenida.id, perdida.id]};
	for (const h of [G.FinPartida.html({ganador: 1, nuevos: []}, 'APRENDIZ'), G.FinPartida.htmlPersonas('', false, '')]) {
		cierto(h.indexOf('2 cartas nuevas en tu Álbum') > 0 && h.indexOf('data-fin="album"') > 0, 'con nuevas');
		cierto(h.indexOf(String(obtenida.id)) < 0, 'sin número');
	}
	A.ultimo = {nuevas: [obtenida.id]};
	cierto(U.htmlFin().indexOf('1 carta nueva en') > 0, 'singular');
	guardarPrueba();
	G.FinPartida.accion('album'); cierto(U.abierto(), 'el botón lo abre encima'); U.cerrar();
	A.ultimo = null;
});

prueba('entradas: botón en «Mis mazos», en el editor y en Invocador; el de muestra, solo en el Banco de pruebas', () => {
	cierto(G.Mazos.htmlLista().indexOf('data-acc="album"') > 0, 'lista de mazos');
	G.Mazos.ed = {nombre: 'x', original: null, ids: [], f: G.Mazos.filtrosNuevos(), pagina: 0, msg: '', sucio: true, ver: 0};
	cierto(G.Mazos.htmlMazo().indexOf('data-acc="album"') > 0, 'editor');
	G.Mazos.accion('album', null); cierto(U.abierto() && G.Mazos.ed.sucio, 'abre sin perder el editor'); U.cerrar(); G.Mazos.ed = null;
	const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
	cierto(html.split('data-album').length === 2 && G.BancoUI.html.arte().indexOf('data-bp="muestra"') > 0, 'un solo botón en el título: el de Invocador');
	G.Titulo.accion({disabled: false, getAttribute: a => (a === 'data-album' ? '' : null)});
	cierto(U.abierto() && !U.todo, 'abre el de la persona'); U.cerrar();
	G.BancoUI.accion('muestra', ''); cierto(U.abierto() && U.todo, 'el de muestra'); U.cerrar();
});

console.log('álbum (pantalla): ' + ok + ' OK, ' + fallas + ' fallidas');
process.exit(fallas ? 1 : 0);
