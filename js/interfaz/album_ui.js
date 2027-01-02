"use strict";

/**
 * PANTALLA DEL ÁLBUM COLECCIONADOR (24-dic-2026): códice a pantalla completa (#album) con las colecciones, los filtros, la ficha de cada carta y
 * la ceremonia de revelado de las nuevas. Los datos son de Game.Album (js/juego/album.js); aquí solo se pintan.
 * Reglas de contenido: NUNCA se muestra el número de carta, de set o de criatura, ni totales (ni en title, aria-label o alt).
 * Empieza sencillo (30-dic-2026): estadísticas, leyendas y familias se compran en las tiendas de la Aventura (AlbumUI.tiene); jugar nunca depende de ellas.
 * Las funciones html* devuelven texto (sin DOM) para poder probarlas en Node (test/prueba_album_ui.js).
 * AlbumUI.abrir({todo: true}) = «Vista de pruebas»: todo obtenido y estados simulados, solo en memoria.
 */
Game.AlbumUI = {
	ESTADISTICAS: [["jugadas", "Veces jugada"], ["victorias", "Victorias en las que participó"], ["dominadas", "Cartas dominadas"],
		["capturada", "Veces capturada"], ["lineas", "Líneas formadas"], ["sacrificada", "Veces sacrificada"], ["exhumada", "Veces exhumada"],
		["desterrada", "Veces desterrada"], ["nexos", "Nexos sostenidos al ganar"], ["mejorCombo", "Mayor combo en juego"]],
	ORDENES: [["coleccion", "Por colección"], ["nombre", "Por nombre"], ["rareza", "Por rareza"], ["nivel", "Por nivel"], ["usadas", "Más usadas"], ["recientes", "Más recientes"]],
	ESTADOS: {obtenida: "Obtenida", vista: "Vista", perdida: "Perdida", rota: "Rota", "": "No descubierta"},
	MESES: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],

	abiertoYa: false,
	todo: false,       // vista de pruebas
	datos: null,       // datos del Álbum que se están mostrando
	col: [],           // Game.Album.colecciones(datos)
	filtros: null,
	compras: null,     // Game.Album.compras(): lo que se ha ampliado
	espacio: null,     // Game.Album.espacio(datos): sitio y cartas en depósito
	familias: null,    // Game.Album.familias(datos), solo mientras se miran
	porFamilia: false, // capítulos por familia en vez de por colección
	abiertos: {},      // capítulos desplegados (por nombre de colección)
	recien: {},        // ids recién revelados: conservan la insignia «Nueva» hasta cerrar
	masFiltros: false,
	ficha_: 0,         // id de la ficha abierta (0 = ninguna)
	revelado: null,    // {ids, i, vuelta, todas, volver}
	_foco: null,
	_listo: false,

	// ---------------------------------------------------------------- texto (sin DOM)

	esc: function(t) {
		return String(t === undefined || t === null ? "" : t).replace(/[&<>"']/g, function(c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]; });
	},

	/** Sin mayúsculas ni acentos (para buscar y ordenar por nombre). */
	normal: function(t) {
		t = String(t || "").toLowerCase();
		return t.normalize ? t.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : t;
	},

	fecha: function(ms) {
		if (!ms) return "—";
		var d = new Date(ms);
		return d.getDate() + " de " + Game.AlbumUI.MESES[d.getMonth()] + " de " + d.getFullYear();
	},

	rarezaNombre: function(n) {
		var r = Game.ALBUM && Game.ALBUM.RAREZAS && Game.ALBUM.RAREZAS[n];
		return r ? r.nombre : ((Game.Mazos && Game.Mazos.RAREZAS[n]) || "");
	},
	rarezaColor: function(n) {
		var r = Game.ALBUM && Game.ALBUM.RAREZAS && Game.ALBUM.RAREZAS[n];
		return r ? r.color : "#8d93a6";
	},
	estiloRz: function(f) { return ' style="--rz:' + Game.AlbumUI.esc(f.color || Game.AlbumUI.rarezaColor(f.rareza)) + '"'; },

	mini: function(criatura, clase) {
		return '<img' + (clase ? ' class="' + clase + '"' : '') + ' loading="lazy" decoding="async" draggable="false" alt="" src="basico/img/c/' + (+criatura || 0) +
			'.jpg" onerror="this.onerror=null;this.src=\'basico/img/c/0.jpg\'">';
	},
	grande: function(criatura, clase) {
		var archivo = Game.CARD_IMAGES && Game.CARD_IMAGES[criatura];
		if (!archivo) return Game.AlbumUI.mini(criatura, clase);
		return '<img' + (clase ? ' class="' + clase + '"' : '') + ' decoding="async" draggable="false" alt="" src="' + Game.cardImagePath(archivo) +
			'" onerror="this.onerror=null;this.src=\'basico/img/c/' + (+criatura || 0) + '.jpg\'">';
	},

	/** ¿Se tiene esa función del Álbum ("cronica", "leyendas" o "familias")? En la vista de pruebas, todas. */
	tiene: function(id) { var U = Game.AlbumUI; return U.todo || !!U.compras && U.compras.f.indexOf(id) >= 0; },
	/** Capítulos que se están mirando: colecciones o familias. */
	capitulos: function() { var U = Game.AlbumUI; return U.porFamilia && U.familias || U.col; },

	esNueva: function(f) { return !!(f.nueva || Game.AlbumUI.recien[f.id]); },

	/** Una carta de la rejilla. `quieta` = no se abre (rejilla del revelado). */
	htmlCarta: function(f, quieta) {
		var U = Game.AlbumUI, est = f.estado, nombre, pie, clase, tag;
		if (!est)
			return '<div class="al-carta nada" role="img" aria-label="Carta no descubierta"><span class="al-sello" aria-hidden="true">???</span></div>';
		nombre = est === "vista" ? "" : f.nombre;
		clase = "al-carta " + est + " rz" + f.rareza + (est === "obtenida" && f.foil ? " foil" : "");
		tag = quieta ? "div" : "button";
		pie = est === "vista" ? '<b class="al-nombre al-oculto">Vista</b>' : '<b class="al-nombre">' + U.esc(nombre) + '</b>';
		return '<' + tag + ' class="' + clase + '"' + U.estiloRz(f) + (quieta ? '' : ' type="button" data-acc="ficha"') + ' data-id="' + f.id + '" aria-label="' +
			U.esc((nombre || "Carta avistada") + ", " + f.rarezaNombre + (est === "perdida" ? ", perdida" : est === "rota" ? ", partida en dos" : f.cosida ? ", cosida" : "") + (f.deposito ? ", en depósito" : "") + (U.esNueva(f) ? ", nueva" : "")) + '">' +
			'<span class="al-arte">' + (est === "rota" ? Game.Costura.mitades(U.mini(f.criatura)) : U.mini(f.criatura) + U.htmlCostura(f)) + '</span>' +
			'<span class="al-placa">' + pie + '<small class="al-rz">' + U.esc(f.rarezaNombre) + '</small></span>' +
			(est === "perdida" ? '<span class="al-grieta" aria-hidden="true"></span><i class="al-marca">Perdida</i>' : est === "rota" ? '<i class="al-marca rota">Rota</i>' : '') +
			(est === "obtenida" && f.foil ? '<span class="al-brillo" aria-hidden="true"></span>' : '') +
			(U.esNueva(f) && est === "obtenida" ? '<i class="al-nueva">Nueva</i>' : '') +
			(f.deposito ? '<i class="al-guardada">En depósito</i>' : '') +
			'</' + tag + '>';
	},

	/** La costura dorada de una carta que estuvo rota (la misma línea que Card.drawCostura). */
	htmlCostura: function(f) { return f.cosida ? '<svg class="al-costura" viewBox="0 0 100 100" aria-hidden="true"><path d="M' + Game.Costura.LINEA.map(function(p) { return p.join(" "); }).join("L") + '"/></svg>' : ""; },

	filtrosNuevos: function() { return {texto: "", rareza: "", elemento: "", nivel: "", familia: "", estado: "", orden: "coleccion"}; },

	/** ¿Hay algún filtro (no cuenta el orden)? Con filtros no se enseñan siluetas. */
	filtrando: function() {
		var f = Game.AlbumUI.filtros;
		return !!(f && (f.texto || f.rareza !== "" || f.elemento !== "" || f.nivel !== "" || f.familia !== "" || f.estado !== ""));
	},

	/** ¿La carta (conocida) pasa los filtros? De las vistas no se sabe nombre, elemento ni nivel. */
	pasa: function(x) {
		var U = Game.AlbumUI, f = U.filtros;
		if (!x.estado) return !U.filtrando();
		if ((f.texto || f.elemento !== "" || f.nivel !== "" || f.familia !== "") && x.estado === "vista") return false;
		if (f.texto && U.normal(x.nombre).indexOf(U.normal(f.texto)) < 0) return false;
		if (f.rareza !== "" && x.rareza !== +f.rareza) return false;
		if (f.elemento !== "" && x.elementoId !== +f.elemento) return false;
		if (f.nivel !== "" && x.nivel !== +f.nivel) return false;
		if (f.familia !== "" && x.familias.indexOf(+f.familia) < 0) return false;
		return !f.estado || x.estado === f.estado;
	},

	/** Las cartas conocidas que pasan los filtros, en el orden elegido (sin siluetas). Es la lista por la que se mueve la ficha. */
	lista: function() {
		var U = Game.AlbumUI, orden = U.filtros.orden, out = [], n = 0, ya = {};
		(orden === "coleccion" ? U.capitulos() : U.col).forEach(function(c) {   // por familias, una carta puede salir dos veces: cuenta una
			c.fichas.forEach(function(x) { if (x.estado && !ya[x.id] && U.pasa(x)) { ya[x.id] = 1; out.push({f: x, i: n++}); } });
		});
		if (orden !== "coleccion") {
			var clave = {
				nombre: function(x) { return 0; },
				rareza: function(x) { return x.rareza || 0; },
				nivel: function(x) { return x.nivel || 0; },
				usadas: function(x) { return (x.stats && x.stats.jugadas) || 0; },
				recientes: function(x) { return x.obtenida || x.vista || 0; }
			}[orden];
			out.sort(function(a, b) {
				var d = clave(b.f) - clave(a.f), x, y;
				if (d) return d;
				x = a.f.nombre ? U.normal(a.f.nombre) : "\uffff";   // las vistas, sin nombre, al final
				y = b.f.nombre ? U.normal(b.f.nombre) : "\uffff";
				return x < y ? -1 : (x > y ? 1 : a.i - b.i);
			});
		}
		return out.map(function(o) { return o.f; });
	},

	htmlResumen: function(r) {
		var U = Game.AlbumUI, h = "";
		var dato = function(valor, texto, extra) { return '<div class="al-dato"' + (extra || "") + '><dt>' + texto + '</dt><dd>' + valor + '</dd></div>'; };
		h += dato(r.obtenidas, "Obtenidas") + dato(r.avistadas, "Avistadas");
		if (r.rotas) h += dato(r.rotas, "Rotas");
		if (r.perdidas) h += dato(r.perdidas, "Perdidas");
		h += dato(r.colecciones, "Colecciones");
		// cuántas se tienen de cada rareza; las que aún no se tienen no se nombran (decisión del usuario, 26-dic-2026)
		Object.keys(r.porRareza || {}).map(Number).sort(function(a, b) { return a - b; }).forEach(function(n) {
			h += dato(r.porRareza[n], U.esc(U.rarezaNombre(n)), ' style="--rz:' + U.esc(U.rarezaColor(n)) + '"');
		});
		return '<dl class="al-resumen">' + h + '</dl>' + U.htmlSitio();
	},

	/** Cuánto sitio queda y qué hay en depósito. En la vista de pruebas no hay límite. */
	htmlSitio: function() {
		var U = Game.AlbumUI, e = U.espacio;
		if (U.todo || !e) return "";
		if (e.guardadas) return '<p class="al-sitio lleno">' + (e.guardadas === 1 ? "Hay 1 carta tuya en depósito: Nell te la guarda" : "Hay " + e.guardadas + " cartas tuyas en depósito: Nell te las guarda") + " hasta que tengas páginas nuevas. Se venden en las tiendas del modo Historia.</p>";
		return '<p class="al-sitio">' + (e.libres ? "Te " + (e.libres === 1 ? "queda sitio para 1 carta" : "queda sitio para " + e.libres + " cartas") + "." : "No queda sitio: la próxima carta esperará en depósito hasta que tengas páginas nuevas.") + "</p>";
	},

	htmlFiltros: function() {
		var U = Game.AlbumUI, f = U.filtros, i, M = Game.Mazos;
		var sel = function(clave, etiqueta, opciones) {
			return '<label class="al-sel"><span>' + etiqueta + '</span><select data-f="' + clave + '">' + opciones.map(function(o) {
				return '<option value="' + o[0] + '"' + (String(f[clave]) === String(o[0]) ? ' selected' : '') + '>' + U.esc(o[1]) + '</option>';
			}).join("") + '</select></label>';
		};
		var rz = [["", "Todas"]], el = [["", "Todos"]], nv = [["", "Todos"]];
		Object.keys(Game.Album.resumen(U.datos || undefined).porRareza).map(Number).sort(function(a, b) { return a - b; }).forEach(function(n) { rz.push([n, U.rarezaNombre(n)]); });   // solo las que se tienen
		["NEUTRAL", "FUEGO", "AGUA", "TIERRA", "RAYO", "HIELO", "VIENTO", "VENENO", "BOSQUE"].forEach(function(e, k) { el.push([k, M.ELEM_NOMBRE[e]]); });
		for (i = 1; i <= 5; i++) nv.push([i, new Array(i + 1).join("★")]);
		return '<div class="al-filtros' + (U.masFiltros ? ' mas' : '') + '">' +
			'<div class="al-busca"><input type="search" data-f="texto" placeholder="Buscar por nombre" aria-label="Buscar por nombre" autocomplete="off" spellcheck="false" value="' + U.esc(f.texto) + '">' +
			'<button type="button" class="al-b al-toggle" data-acc="filtros" aria-expanded="' + (U.masFiltros ? "true" : "false") + '">Filtros</button></div>' +
			'<div class="al-sels">' + sel("rareza", "Rareza", rz) + sel("elemento", "Elemento", el) + sel("nivel", "Nivel", nv) +
			(U.tiene("familias") ? sel("familia", "Familia", [["", "Todas"]].concat(U.familiasMias())) : "") +
			sel("estado", "Estado", [["", "Todos"], ["obtenida", "Obtenidas"], ["vista", "Vistas"], ["perdida", "Perdidas"]].concat(Game.Album.resumen(U.datos || undefined).rotas ? [["rota", "Rotas"]] : [])) +
			sel("orden", "Orden", U.ORDENES.filter(function(o) { return o[0] !== "usadas" || U.tiene("cronica"); }).map(function(o) { return o[0] === "coleccion" && U.porFamilia ? [o[0], "Por familia"] : o; })) +
			'<button type="button" class="al-b al-limpiar" data-acc="limpiar">Limpiar</button></div></div>' +
			(U.tiene("familias") ? '<div class="al-modo" role="group" aria-label="Cómo se agrupan"><button type="button" class="al-b' + (U.porFamilia ? "" : " activo") + '" data-acc="agrupar" data-arg="" aria-pressed="' + !U.porFamilia + '">Colecciones</button>' +
				'<button type="button" class="al-b' + (U.porFamilia ? " activo" : "") + '" data-acc="agrupar" data-arg="1" aria-pressed="' + !!U.porFamilia + '">Familias</button></div>' : "");
	},
	/** Familias de las cartas que ya se tienen (o se tuvieron): [[n, nombre]], por orden alfabético. */
	familiasMias: function() {
		var hay = {};
		Game.AlbumUI.col.forEach(function(c) { c.fichas.forEach(function(x) { if (x.estado && x.estado !== "vista") x.familias.forEach(function(n) { hay[n] = 1; }); }); });
		return Object.keys(hay).map(function(n) { return [+n, Game.Album.familiaNombre(+n)]; }).sort(function(a, b) { return a[1] < b[1] ? -1 : 1; });
	},

	/** Un capítulo (colección). Cerrado no pinta sus cartas. */
	htmlCapitulo: function(c) {
		var U = Game.AlbumUI, abierto = !!U.abiertos[c.nombre] || U.filtrando(), cartas = c.fichas.filter(U.pasa), nuevas;
		if (!cartas.length) return "";
		nuevas = cartas.some(function(x) { return x.estado === "obtenida" && U.esNueva(x); });
		return '<section class="al-cap' + (abierto ? ' abierto' : '') + (c.medidor >= 1 ? ' completa' : '') + '">' +
			'<h2><button type="button" class="al-cap-cab" data-acc="capitulo" data-col="' + U.esc(c.nombre) + '" aria-expanded="' + (abierto ? "true" : "false") + '">' +
			'<span class="al-anillo" style="--p:' + (+c.medidor || 0) + '" aria-hidden="true"></span>' +
			'<span class="al-cap-txt"><span class="al-cap-n">' + U.esc(c.nombre) + (nuevas ? ' <i class="al-aviso" title="Hay cartas nuevas">✦</i>' : '') + '</span>' +
			'<small>' + U.esc(c.grado) + '</small></span><span class="al-flecha" aria-hidden="true"></span></button></h2>' +
			(abierto ? '<div class="al-rejilla">' + cartas.map(function(x) { return U.htmlCarta(x); }).join("") + '</div>' : '') + '</section>';
	},

	/** Lo que cambia al filtrar: capítulos (orden por colección) o una sola rejilla. */
	htmlCuerpo: function() {
		var U = Game.AlbumUI, h;
		if (!U.col.length)
			return '<div class="al-vacio"><p class="al-vacio-t">Las páginas aún están en blanco.</p><p>Juega una partida contra la CPU o en red: las cartas que veas y ganes quedarán escritas aquí.</p></div>';
		if (U.filtros.orden === "coleccion") h = U.capitulos().map(U.htmlCapitulo).join("");
		else {
			h = U.lista().map(function(x) { return U.htmlCarta(x); }).join("");
			if (h) h = '<div class="al-rejilla">' + h + '</div>';
		}
		return h || '<div class="al-vacio"><p class="al-vacio-t">Ninguna carta responde a esa búsqueda.</p></div>';
	},

	/** Pantalla entera (portada, filtros, colecciones y la capa de ficha / revelado). */
	htmlPantalla: function() {
		var U = Game.AlbumUI;
		return '<div class="al-base"><div class="al-cantos" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="al-barra"><button type="button" class="al-b al-volver" data-acc="cerrar">‹ Volver</button>' +
			(U.todo ? '<span class="al-pruebas">Vista de pruebas</span>' : '') +
			'<button type="button" class="al-b al-x" data-acc="cerrar" aria-label="Cerrar el Álbum">✕</button></div>' +
			'<header class="al-portada"><h1>Álbum</h1><div class="al-orla" aria-hidden="true">◆</div>' + U.htmlResumen(Game.Album.resumen(U.datos)) + '</header>' +
			U.htmlFiltros() + '<div id="al-cuerpo">' + U.htmlCuerpo() + '</div></div><div class="al-capa" id="al-capa" hidden></div>';
	},

	// ---------------------------------------------------------------- ficha (sin DOM)

	htmlSimular: function(actual) {
		var U = Game.AlbumUI, h = "";
		["obtenida", "vista", "perdida", ""].forEach(function(e) {
			h += '<button type="button" class="al-b' + (e === actual ? ' activo' : '') + '" data-acc="simular" data-arg="' + e + '" aria-pressed="' + (e === actual) + '">' + U.ESTADOS[e] + '</button>';
		});
		return '<div class="al-simular"><span>Simular estado (solo en pantalla)</span><div>' + h + '<button type="button" class="al-b" data-acc="probar">Probar revelado</button></div></div>';
	},

	htmlNavegacion: function() {
		return '<div class="al-nav"><button type="button" class="al-b" data-acc="mover" data-arg="-1" aria-label="Carta anterior">‹ Anterior</button>' +
			'<button type="button" class="al-b al-oro" data-acc="cerrarFicha">Cerrar</button>' +
			'<button type="button" class="al-b" data-acc="mover" data-arg="1" aria-label="Carta siguiente">Siguiente ›</button></div>';
	},

	/** Lo que necesita una carta rota para volver a un mazo. */
	textoRota: function(id) {
		var v = Game.Aventura.leer(), x = Game.Costura.pendientes(v).filter(function(p) { return p.id === id; })[0];
		return "Está partida en dos y no puede ir en un mazo. " + (x ? Game.Costura.falta(x) + " " : "") + (Game.Nombres.sabe("tabitha", v) ? "Tabitha sabe coserla." : "Hará falta alguien que cosa.");
	},

	/** La ficha de una carta. Las no descubiertas no se abren (salvo en la vista de pruebas, para poder volver a cambiarles el estado). */
	htmlDetalle: function(f, todo) {
		var U = Game.AlbumUI, M = Game.Mazos, est, h, i, v, stats = "", pips = "", elem, rz;
		if (!f || (!f.estado && !todo)) return "";
		est = f.estado;
		if (!est)
			return '<div class="al-ficha nada" role="dialog" aria-modal="true" aria-label="Carta no descubierta"><div class="al-ficha-cuerpo"><div class="al-ficha-info">' +
				'<h2>???</h2><p class="al-col">No descubierta: fuera de las pruebas, esta ficha no se abre.</p>' + U.htmlSimular(est) + '</div></div>' + U.htmlNavegacion() + '</div>';
		rz = '<p class="al-ficha-rz"><span aria-hidden="true">◆</span> ' + U.esc(f.rarezaNombre) + '</p>';
		h = '<div class="al-ficha ' + est + (est === "obtenida" && f.foil ? ' foil' : '') + '"' + U.estiloRz(f) + ' role="dialog" aria-modal="true" aria-label="' +
			U.esc(est === "vista" ? "Carta avistada" : f.nombre) + '"><div class="al-ficha-cuerpo"><figure class="al-lamina"><span class="al-arte">' + (est === "rota" ? Game.Costura.mitades(U.grande(f.criatura)) : U.grande(f.criatura) + U.htmlCostura(f)) + '</span>' +
			(est === "perdida" ? '<span class="al-grieta" aria-hidden="true"></span><i class="al-marca">Perdida</i>' : '') +
			(est === "obtenida" && f.foil ? '<span class="al-brillo" aria-hidden="true"></span>' : '') + '</figure><div class="al-ficha-info">';
		if (est === "vista")
			return h + '<h2 class="al-oculto">Carta avistada</h2>' + rz + '<p class="al-col">Colección <b>' + U.esc(f.coleccion) + '</b></p>' +
				'<p class="al-col">Vista el <b>' + U.fecha(f.vista) + '</b></p>' +
				'<p class="al-lore">La has contemplado sobre el tablero, pero su nombre aún se te niega. Consíguela para abrir su página.</p>' +
				(todo ? U.htmlSimular(est) : '') + '</div></div>' + U.htmlNavegacion() + '</div>';
		v = f.valores || [];
		elem = '<span class="al-elem">' + (f.elementoId ? '<img alt="" src="basico/img/e/' + f.elementoId + '.png">' : '<i class="al-neutro" aria-hidden="true">◇</i>') +
			U.esc(M.ELEM_NOMBRE[f.elemento] || f.elemento) + '</span>';
		h += '<h2>' + U.esc(f.nombre) + '</h2>' + rz + '<p class="al-col">' + U.esc(f.coleccion) + (U.tiene("familias") ? " · " + f.familias.map(function(n) { return U.esc(Game.Album.familiaNombre(n)); }).join(" · ") : "") + '</p>' +
			(f.deposito ? '<p class="al-sitio lleno">En depósito: Nell te la guarda. Es tuya, pero no puede viajar contigo hasta que tengas páginas nuevas.</p>' : '') +
			(est === "rota" ? '<p class="al-sitio lleno">' + U.esc(U.textoRota(f.id)) + '</p>' : f.cosida ? '<p class="al-sitio">La cosió Tabitha. La costura no se quita: por ahí ya no se rompe.</p>' : '') +
			'<div class="al-atributos"><span class="al-estrellas" role="img" aria-label="Nivel ' + f.nivel + '">' + new Array(f.nivel + 1).join("★") +
			'<i>' + new Array(6 - f.nivel).join("★") + '</i></span>' + elem + '</div>' +
			'<div class="al-numeros"><div class="al-cruz" role="img" aria-label="Arriba ' + M.rank(v[0]).replace(/<[^>]*>/g, "") + ', derecha ' + M.rank(v[1]).replace(/<[^>]*>/g, "") +
			', abajo ' + M.rank(v[2]).replace(/<[^>]*>/g, "") + ', izquierda ' + M.rank(v[3]).replace(/<[^>]*>/g, "") + '">';
		for (i = 0; i < 4; i++) h += '<b class="al-v' + i + '">' + M.rank(v[i]) + '</b>';
		h += '<i aria-hidden="true"></i></div><div class="al-coste"><b>' + f.coste + '</b><small>Coste de maná</small></div></div>';
		if (U.tiene("leyendas")) h += '<p class="al-lore">' + U.esc(f.lore || "Su historia aún no se ha escrito.") + '</p>';
		if (U.tiene("cronica")) { U.ESTADISTICAS.forEach(function(s) {
			var n = (f.stats && f.stats[s[0]]) || 0;
			stats += '<div><dt>' + s[1] + '</dt><dd>' + (n || "—") + '</dd></div>';
		});
		for (i = 0; i < 5; i++) pips += '<i' + (i < f.afinidad ? ' class="si"' : '') + '></i>';
		h += '<h3 class="al-sec">Crónica</h3><div class="al-afinidad"><span>Afinidad</span><span class="al-pips" role="img" aria-label="Afinidad ' +
			(f.afinidad ? "marcada " + ["", "muy baja", "baja", "media", "alta", "muy alta"][f.afinidad] : "sin despertar") + '">' + pips + '</span></div>' +
			'<dl class="al-stats">' + stats + '</dl>'; }
		if (U.tiene("leyendas")) h += '<dl class="al-stats al-fechas"><div><dt>Primera vez vista</dt><dd>' + U.fecha(f.vista || f.obtenida) + '</dd></div>' +
			'<div><dt>Obtenida</dt><dd>' + U.fecha(f.obtenida) + '</dd></div>' + (f.origen ? '<div><dt>Dónde</dt><dd>' + U.esc(f.origen) + '</dd></div>' : '') + '</dl>';
		return h + (todo ? U.htmlSimular(est) : '') + '</div></div>' + U.htmlNavegacion() + '</div>';
	},

	// ---------------------------------------------------------------- revelado (sin DOM)

	sonidoRareza: function(r) { return r >= 5 ? "LEGENDARY_REVEAL" : (r >= 4 ? "RARE_REVEAL" : (r >= 3 ? "TALLY_TOTAL" : "MANA_GAIN")); },

	quieto: function() { return !!(Game.settings && Game.settings.REDUCED_FX); },

	/** Ceremonia: una carta boca abajo (o ya revelada), o la rejilla de todas. */
	htmlRevelado: function(r) {
		var U = Game.AlbumUI, f, brasas = "", i, ultima, h;
		if (r.todas)
			return '<div class="al-revelado todas" role="dialog" aria-modal="true" aria-label="Cartas nuevas"><h2>Cartas nuevas</h2><div class="al-rejilla">' +
				r.ids.map(function(id) { return U.htmlCarta(U.fichaDe(id), true); }).join("") + '</div>' +
				'<div class="al-nav"><button type="button" class="al-b al-oro" data-acc="finRevelado">Continuar</button></div></div>';
		f = U.fichaDe(r.ids[r.i]);
		ultima = r.i >= r.ids.length - 1;
		if (!U.quieto())
			for (i = 0; i < 14; i++)
				brasas += '<i style="--x:' + ((i * 37 + 11) % 100) + '%;--d:' + ((i * 29) % 90) / 100 + 's;--t:' + (1.6 + ((i * 17) % 12) / 10) + 's"></i>';
		h = '<div class="al-revelado' + (r.vuelta ? ' vuelta' : '') + '"' + U.estiloRz(f) + ' role="dialog" aria-modal="true" aria-label="Carta nueva">' +
			'<h2>Una carta nueva</h2><div class="al-escena"><span class="al-destello" aria-hidden="true"></span><span class="al-brasas" aria-hidden="true">' + brasas + '</span>' +
			'<button type="button" class="al-giro" data-acc="voltear" aria-label="' + (r.vuelta ? U.esc(f.nombre + ", " + f.rarezaNombre) : "Revelar la carta") + '">' +
			'<span class="al-cara al-dorso" aria-hidden="true"><i></i></span>' +
			'<span class="al-cara al-frente' + (f.foil ? ' foil' : '') + '" aria-hidden="true"><span class="al-arte">' + U.grande(f.criatura) + '</span>' +
			(f.foil ? '<span class="al-brillo"></span>' : '') + '</span></button></div>' +
			'<div class="al-leyenda" aria-live="polite"><p class="al-pista">Toca la carta para revelarla</p>' +
			'<p class="al-nom">' + (r.vuelta ? U.esc(f.nombre) : "") + '</p><p class="al-ficha-rz">' + (r.vuelta ? '◆ ' + U.esc(f.rarezaNombre) : "") + '</p></div>' +
			'<div class="al-nav"><button type="button" class="al-b al-oro al-sig" data-acc="siguiente"' + (r.vuelta ? '' : ' hidden') + '>' + (ultima ? "Continuar" : "Siguiente") + '</button>' +
			(r.ids.length > 1 && !ultima ? '<button type="button" class="al-b" data-acc="todas">Revelar todas</button>' : '') + '</div></div>';
		return h;
	},

	/** Línea de la pantalla de fin de partida ("" si la partida no dio cartas nuevas). */
	htmlFin: function() {
		var u = Game.Album && Game.Album.ultimo, n = (u && u.nuevas && u.nuevas.length) || 0;
		if (!n) return "";
		return '<div class="fin-album"><span>✦ ' + n + (n === 1 ? " carta nueva" : " cartas nuevas") + ' en tu Álbum</span><button type="button" data-fin="album">Ver en el Álbum</button></div>';
	},

	// ---------------------------------------------------------------- datos

	fichaDe: function(id) { return Game.Album.ficha(id, Game.AlbumUI.datos); },

	/** Vuelve a leer los datos (al abrir, tras revelar o simular). */
	cargar: function() {
		var U = Game.AlbumUI;
		if (!U.todo) U.datos = Game.Album.leer();
		U.compras = Game.Album.compras();
		U.espacio = Game.Album.espacio(U.datos, U.compras);
		U.col = Game.Album.colecciones(U.datos);
		if (!U.tiene("familias")) U.porFamilia = false;
		U.familias = U.porFamilia ? Game.Album.familias(U.datos) : null;
	},

	/** Cambia el estado de una carta en los datos ficticios de la vista de pruebas (nada se guarda). */
	simular: function(id, estado) {
		var U = Game.AlbumUI, c;
		if (!U.todo) return false;
		c = U.datos.cartas[id] || {vista: Date.now()};
		if (!estado) delete U.datos.cartas[id];
		else {
			c.e = estado.charAt(0);
			if (!c.vista) c.vista = Date.now();
			if (estado !== "vista" && !c.obtenida) c.obtenida = Date.now();
			U.datos.cartas[id] = c;
		}
		U.cargar();
		return true;
	},

	// ---------------------------------------------------------------- pantalla

	el: function(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id || "album") : null; },
	abierto: function() { return Game.AlbumUI.abiertoYa; },
	sonar: function(clave) { if (Game.Sound && Game.Sound.play) Game.Sound.play(clave); },

	/** @param {{todo: boolean}=} opciones  todo = vista de pruebas */
	abrir: function(opciones) {
		var U = Game.AlbumUI, el = U.el(), nuevas;
		if (!Game.Album) return false;
		U.setup();
		U.todo = !!(opciones && opciones.todo);
		U.datos = U.todo ? Game.Album.todas() : null;
		U.filtros = U.filtrosNuevos();
		U.masFiltros = false; U.porFamilia = false; U.ficha_ = 0; U.revelado = null; U.recien = {}; U.abiertos = {};
		U.cargar();
		nuevas = U.todo ? [] : Game.Album.nuevas().filter(function(id) { var f = U.fichaDe(id); return f && f.estado === "obtenida"; });
		U.col.forEach(function(c, i) {
			if (i === 0 || c.fichas.some(function(x) { return nuevas.indexOf(x.id) >= 0; })) U.abiertos[c.nombre] = true;
		});
		U._foco = (typeof document !== "undefined") ? document.activeElement : null;
		U.abiertoYa = true;
		if (nuevas.length) U.revelado = {ids: nuevas, i: 0, vuelta: false, todas: false, volver: 0};
		U.sonar("PANEL_OPEN");
		if (el) {
			el.className = U.quieto() ? "al-quieto" : "";
			el.innerHTML = U.htmlPantalla();
			el.hidden = false;
			U.pintarCapa();
			if (!U.revelado) { U.enfocar(".al-volver"); U.tapa(); }
		}
		return true;
	},

	/** La cubierta pintada que se lleva puesta: se ve cerrada un momento y se abre. Un toque la salta; con «Reducir efectos» no sale. */
	tapa: function() {
		var U = Game.AlbumUI, e = U.el(), f = Game.Adornos ? Game.Adornos.archivo(Game.Adornos.puesto("album")) : "", t;
		if (!f || U.quieto() || !e || !e.appendChild || typeof document === "undefined" || !document.createElement) return;
		t = document.createElement("div");
		t.className = "al-tapa";
		t.setAttribute("aria-hidden", "true");
		t.innerHTML = '<img src="' + f + '" alt="">';
		t.onclick = function() { if (t.parentNode) t.parentNode.removeChild(t); };
		e.appendChild(t);
		setTimeout(t.onclick, 1500);
	},
	cerrar: function() {
		var U = Game.AlbumUI, el = U.el();
		if (!U.abiertoYa) return;
		U.abiertoYa = false;
		U.revelado = null; U.ficha_ = 0; U.datos = null; U.col = []; U.familias = null; U.todo = false;
		if (el) { el.innerHTML = ""; el.hidden = true; }
		U.sonar("PANEL_CLOSE");
		if (U._foco && U._foco.focus) U._foco.focus();
		U._foco = null;
		if (Game.Titulo && Game.Titulo.visible && Game.Titulo.visible()) Game.Titulo.marcar();
	},

	nodo: function(selector) {
		var el = Game.AlbumUI.el();
		return (el && el.querySelector) ? el.querySelector(selector) : null;
	},
	enfocar: function(selector) {
		var n = Game.AlbumUI.nodo(selector);
		if (n && n.focus) n.focus({preventScroll: true});
	},

	/** Repinta solo las colecciones (el buscador conserva el foco). */
	pintarCuerpo: function() {
		var c = Game.AlbumUI.nodo("#al-cuerpo");
		if (c) c.innerHTML = Game.AlbumUI.htmlCuerpo();
	},
	/** Repinta portada, filtros y colecciones sin mover el desplazamiento. */
	repintar: function() {
		var U = Game.AlbumUI, el = U.el(), base = U.nodo(".al-base"), y;
		if (!el || !base) return;
		y = base.scrollTop;
		el.innerHTML = U.htmlPantalla();
		U.nodo(".al-base").scrollTop = y;
		U.pintarCapa();
	},

	/** La capa de encima: revelado o ficha. Lo de debajo queda inerte. */
	pintarCapa: function() {
		var U = Game.AlbumUI, capa = U.nodo("#al-capa"), base = U.nodo(".al-base"), h = "";
		if (!capa) return;
		if (U.revelado) h = U.htmlRevelado(U.revelado);
		else if (U.ficha_) h = U.htmlDetalle(U.fichaDe(U.ficha_), U.todo);
		capa.innerHTML = h;
		capa.hidden = !h;
		if (base) base.inert = !!h;
		if (U.revelado) U.enfocar(U.revelado.todas ? ".al-oro" : ".al-giro");
		else if (h) U.enfocar(".al-nav .al-oro");
	},

	abrirFicha: function(id) {
		var U = Game.AlbumUI, f = U.fichaDe(id);
		if (!f || (!f.estado && !U.todo)) return false;
		U.ficha_ = id;
		U.sonar("BUTTON");
		U.pintarCapa();
		return true;
	},

	cerrarFicha: function() {
		var U = Game.AlbumUI, id = U.ficha_;
		U.ficha_ = 0;
		if (U.todo) U.repintar(); else U.pintarCapa();
		U.enfocar('.al-carta[data-id="' + id + '"]');
	},

	/** Anterior / siguiente dentro de lo filtrado. @return {number} id mostrado */
	mover: function(paso) {
		var U = Game.AlbumUI, l, i;
		if (!U.ficha_) return 0;
		l = U.lista().map(function(f) { return f.id; });
		if (!l.length) return U.ficha_;
		i = l.indexOf(U.ficha_);
		U.ficha_ = l[i < 0 ? 0 : (i + paso + l.length) % l.length];
		U.sonar("HOVER");
		U.pintarCapa();
		U.enfocar('.al-nav [data-arg="' + paso + '"]');
		return U.ficha_;
	},

	/** Voltea la carta del revelado sin rehacerla (para que se vea el giro). */
	voltear: function() {
		var U = Game.AlbumUI, r = U.revelado, f, caja, n;
		if (!r || r.vuelta || r.todas) return false;
		r.vuelta = true;
		f = U.fichaDe(r.ids[r.i]);
		U.sonar(U.sonidoRareza(f.rareza));
		caja = U.nodo(".al-revelado");
		if (caja) {
			caja.className += " vuelta";
			U.nodo(".al-leyenda .al-nom").textContent = f.nombre;
			U.nodo(".al-leyenda .al-ficha-rz").textContent = "◆ " + f.rarezaNombre;
			n = U.nodo(".al-giro");
			n.setAttribute("aria-label", f.nombre + ", " + f.rarezaNombre);
			U.nodo(".al-sig").hidden = false;
			U.enfocar(".al-sig");
		}
		return true;
	},

	/** Fin de la ceremonia: fuera la marca de nuevas (la insignia se conserva mientras el Álbum siga abierto). */
	finRevelado: function() {
		var U = Game.AlbumUI, r = U.revelado;
		if (!r) return;
		U.revelado = null;
		if (U.todo) { U.ficha_ = r.volver; U.pintarCapa(); return; }
		r.ids.forEach(function(id) { U.recien[id] = true; });
		Game.Album.marcarVista(r.ids);
		U.cargar();
		U.repintar();
		U.enfocar(".al-volver");
	},

	accion: function(acc, n) {
		var U = Game.AlbumUI, r = U.revelado, arg = n ? n.getAttribute("data-arg") : null, id = n ? parseInt(n.getAttribute("data-id"), 10) : 0, c, sec;
		switch (acc) {
		case "cerrar": U.cerrar(); break;
		case "ficha": U.abrirFicha(id); break;
		case "cerrarFicha": U.sonar("PANEL_CLOSE"); U.cerrarFicha(); break;
		case "mover": U.mover(parseInt(arg, 10)); break;
		case "capitulo":
			c = n.getAttribute("data-col");
			U.abiertos[c] = !U.abiertos[c];
			U.sonar("BUTTON");
			sec = n.parentNode.parentNode;   // solo se rehace este capítulo
			U.capitulos().forEach(function(x) { if (x.nombre === c) sec.outerHTML = U.htmlCapitulo(x); });
			Array.prototype.some.call(U.el().querySelectorAll(".al-cap-cab"), function(b) {
				if (b.getAttribute("data-col") !== c) return false;
				b.focus({preventScroll: true});
				return true;
			});
			break;
		case "filtros":
			U.masFiltros = !U.masFiltros;
			U.sonar("BUTTON");
			n.setAttribute("aria-expanded", String(U.masFiltros));
			U.nodo(".al-filtros").className = "al-filtros" + (U.masFiltros ? " mas" : "");
			break;
		case "limpiar":
			U.filtros = U.filtrosNuevos();
			U.sonar("BUTTON");
			U.repintar();
			break;
		case "agrupar":
			U.porFamilia = !!arg;
			U.filtros.orden = "coleccion";
			U.sonar("BUTTON");
			U.cargar();
			U.repintar();
			U.enfocar('.al-modo [aria-pressed="true"]');
			break;
		case "voltear": U.voltear(); break;
		case "siguiente":
			if (!r) break;
			if (r.i >= r.ids.length - 1) { U.sonar("BUTTON"); U.finRevelado(); break; }
			r.i++; r.vuelta = false;
			U.sonar("BUTTON");
			U.pintarCapa();
			break;
		case "todas":
			if (!r) break;
			r.todas = true;
			U.sonar(U.sonidoRareza(Math.max.apply(null, r.ids.map(function(x) { return U.fichaDe(x).rareza; }))));
			U.pintarCapa();
			break;
		case "finRevelado": U.sonar("BUTTON"); U.finRevelado(); break;
		case "simular":
			if (U.simular(U.ficha_, arg)) { U.sonar("BUTTON"); U.pintarCapa(); }
			break;
		case "probar":
			if (!U.todo || !U.ficha_) break;
			c = U.fichaDe(U.ficha_);
			if (c.estado !== "obtenida") U.simular(U.ficha_, "obtenida");
			U.revelado = {ids: [U.ficha_], i: 0, vuelta: false, todas: false, volver: U.ficha_};
			U.sonar("BUTTON");
			U.pintarCapa();
			break;
		default: return false;
		}
		return true;
	},

	cambiarFiltro: function(clave, valor) {
		var U = Game.AlbumUI;
		if (!U.filtros || U.filtros[clave] === undefined || U.filtros[clave] === valor) return false;
		U.filtros[clave] = String(valor);
		U.pintarCuerpo();
		return true;
	},

	/** Esc: cierra lo de encima. */
	atras: function() {
		var U = Game.AlbumUI;
		if (U.revelado) U.finRevelado();
		else if (U.ficha_) { U.sonar("PANEL_CLOSE"); U.cerrarFicha(); }
		else U.cerrar();
	},

	setup: function() {
		var U = Game.AlbumUI, el = U.el();
		if (U._listo || !el || !el.addEventListener || typeof window === "undefined" || !window.addEventListener) return;
		U._listo = true;
		el.addEventListener("click", function(e) {
			var n = e.target;
			while (n && n !== el && !(n.getAttribute && n.getAttribute("data-acc"))) n = n.parentNode;
			if (n && n !== el) U.accion(n.getAttribute("data-acc"), n);
		}, false);
		var alCambiar = function(e) {
			var t = e.target, f = t && t.getAttribute ? t.getAttribute("data-f") : null;
			if (f) U.cambiarFiltro(f, t.value);
		};
		el.addEventListener("input", alCambiar, false);
		el.addEventListener("change", alCambiar, false);
		var parar = function(e) { e.stopPropagation(); };
		el.addEventListener("mousedown", parar, false);
		el.addEventListener("wheel", parar, false);
		// en la fase de captura de window: con el Álbum abierto ninguna tecla llega al juego, a Mazos ni al título (jaws además bloquearía las de escribir)
		window.addEventListener("keydown", function(e) {
			if (!U.abiertoYa) return;
			e.stopPropagation();
			if (e.keyCode === 27) { e.preventDefault(); U.atras(); }
			else if (U.ficha_ && !U.revelado && (e.keyCode === 37 || e.keyCode === 39)) { e.preventDefault(); U.mover(e.keyCode === 37 ? -1 : 1); }
		}, true);
	}
};
