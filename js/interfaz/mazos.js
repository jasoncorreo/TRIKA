"use strict";

/**
 * PANTALLA «MAZOS» (11-dic-2026): el jugador arma su propio mazo LEGAL y juega con él. Superposición HTML (#mazos en index.html) que se abre desde el
 * título. La lógica de cartas (filtros, legalidad, «Hacer legal», relleno al azar) es la de la herramienta tools/creadores/creador_mazos.html:
 * js/motor/mazos_logica.js (`CreadorMazos`); la legalidad para jugar es la del motor (Engine.validateDeck, vía CreadorMazos.legalidad).
 *
 * Guardado (localStorage): `trika.mazos` = [{nombre, ids, creado, caja?}] (uno, y uno más por cada caja comprada en la Historia, hasta siete; los que se guardaron cuando cabían más se conservan; se admiten borradores no legales) y `trika.mazoActivo` = nombre.
 * Uso en partida: Game.Mazos.seleccionPartida(modo) → {player, opponent, avisos}; main.js lo pasa a Engine.createGame como `mazosIds`.
 * MAZOS HECHOS (22-dic-2026): los 100 de la base TRIKA, uno por set (Engine.mazoHecho). No se guardan: se nombran con la clave «set:N», que vale en
 * buscar, usar, trika.mazoActivo y rojoLocal como el nombre de un mazo propio. No se editan: «Copiar» abre el editor con sus cartas.
 * LOS MAZOS SON SUBCONJUNTOS DEL ÁLBUM (Yei, 1-ene-2027): el editor solo ofrece cartas del Álbum (mias), sin repetir ninguna dentro de un mazo; la misma carta puede
 * ir en varios mazos. Un mazo de antes con otras cartas se conserva y se puede usar: solo se le quitan si se pide.
 * Las funciones html* devuelven texto (sin DOM) para poder probarlas en Node; el catálogo se pinta de PAGINA en PAGINA, nunca entero.
 */
Game.Mazos = {
	CLAVE: "trika.mazos",
	CLAVE_ACTIVO: "trika.mazoActivo",
	MAX_MAZOS: 1,        // decisión del usuario, 1-ene-2027 (antes 5): se empieza con una caja y las demás, hasta siete, se compran en la Historia (Mazos.tope)
	MAX_LEIDOS: 20,      // quien ya tenía más de MAX_MAZOS no pierde ninguno: puede usarlos, editarlos y borrarlos, pero no añadir
	MAX_NOMBRE: 30,
	PAGINA: 60,
	RAREZAS: ["", "Común", "Poco común", "Infrecuente", "Rara", "Muy rara"],   // las que se pueden nombrar (Game.rarezaVisible)
	ELEM_COLOR: {NEUTRAL: "#8d93a6", FUEGO: "#e0662e", AGUA: "#3f8fd8", TIERRA: "#a07844", RAYO: "#e8d24a", HIELO: "#8fd8ee", VIENTO: "#8fcf9f", VENENO: "#9a62c8", BOSQUE: "#4f9a50"},
	ELEM_NOMBRE: {NEUTRAL: "Neutral", FUEGO: "Fuego", AGUA: "Agua", TIERRA: "Tierra", RAYO: "Rayo", HIELO: "Hielo", VIENTO: "Viento", VENENO: "Veneno", BOSQUE: "Bosque"},
	VISTA_LADO: 440,    // lado de la carta de la vista previa (px del canvas; se muestra a la mitad: nítida en pantallas densas)
	VISTA_MARGEN: 36,

	vista: null,        // null (cerrada) | "lista" | "editor" | "rival" | "hechos" | "hecho" | "exportar" | "importar"
	porExportar: null,  // nombre del mazo de la vista «exportar»
	msgLista: "",       // resultado de la última importación (se ve en la lista)
	msgMal: false,
	MAX_IMPORTAR: 200000,   // caracteres del texto que se importa
	ed: null,           // editor: {nombre, original, ids, f, pagina, msg, sucio}
	cajaDe: null,       // nombre del mazo del que se está eligiendo la caja
	rojoLocal: null,    // nombre del mazo del rojo en «Dos jugadores» (null = aleatorio)
	_almacen: null,     // almacenamiento inyectable (pruebas); por defecto localStorage
	_logica: null,
	_temporizador: null,
	_raf: null,         // animación de la vista previa (solo mientras el editor está abierto)
	_vistaClave: "",

	// ---------------------------------------------------------------- almacenamiento

	/** Mazos que se pueden guardar: el primero y uno más por cada caja comprada (Game.BAZAR.album.huecos). */
	tope: function() { return Game.Mazos.MAX_MAZOS + (Game.Album && Game.Album.compras ? Game.Album.compras().c : 0); },
	lleno: function() { return Game.Mazos.listar().length >= Game.Mazos.tope(); },
	/** Por qué no cabe otro mazo y qué se puede hacer. */
	textoLleno: function() {
		var M = Game.Mazos, n = M.tope(), B = Game.BAZAR, mas = B && n < M.MAX_MAZOS + B.album.huecos.precios.length;
		return (n === 1 ? "Solo tienes una caja de mazo" : "Tus " + n + " cajas de mazo están llenas") + ": " + (mas ? "compra otra en las tiendas de la Historia o cambia el mazo que ya tienes." : "borra algún mazo para guardar otro.");
	},
	/** Cartas con las que se puede armar un mazo: las del Álbum que no están en depósito ({id: true}); null = todas (sin Álbum: pruebas y herramientas). */
	mias: function() { return Game.Album && Game.Album.utiles ? Game.Album.utiles() : null; },
	/** Hace f() con la lógica limitada a las cartas del Álbum. */
	conMias: function(f) { return Game.Mazos.logica().con(Game.Mazos.mias(), f); },
	/** Cajas de mazo que se tienen (ids de adornos), con la de cartón y cordel delante. */
	cajas: function() {
		var v = Game.Adornos && Game.Aventura ? Game.Aventura.leer().adornos : [];
		return Game.Adornos ? [Game.Adornos.CAJA].concat(v.filter(function(id) { var a = Game.Adornos.buscar(id); return !!a && a.tipo === "caja"; })) : [];
	},
	/** Guarda con qué caja se ve un mazo (solo cambia el dibujo). */
	ponerCaja: function(nombre, caja) {
		var M = Game.Mazos, l = M.listar(), m = l.filter(function(x) { return x.nombre === nombre; })[0];
		if (!m || M.cajas().indexOf(caja) < 0) return false;
		m.caja = caja;
		return M._escribir(l);
	},

	almacen: function() {
		if (Game.Mazos._almacen) return Game.Mazos._almacen;
		try { return window.localStorage; } catch (e) { return null; }
	},

	/** Lógica pura compartida con la herramienta (se crea una vez: enriquece las 10.000 cartas). */
	logica: function() {
		var M = Game.Mazos;
		if (!M._logica && typeof CreadorMazos !== "undefined" && Game.CARTAS && Game.CARTAS.length)
			M._logica = CreadorMazos.crear(Engine, Game.CARTAS, {disponible: Game.cartaDisponible});
		return M._logica;
	},

	/** Mazos guardados (se descartan las entradas dañadas). */
	listar: function() {
		var M = Game.Mazos, a = M.almacen(), crudo, out = [];
		try { crudo = JSON.parse(a ? a.getItem(M.CLAVE) : "null"); } catch (e) { crudo = null; }
		if (!Array.isArray(crudo)) return out;
		for (var i = 0; i < crudo.length && out.length < M.MAX_LEIDOS; i++) {
			var m = crudo[i];
			if (!m || typeof m.nombre !== "string" || !m.nombre || !Array.isArray(m.ids)) continue;
			out.push({nombre: m.nombre.slice(0, M.MAX_NOMBRE), ids: m.ids.filter(function(x) { return typeof x === "number"; }), creado: +m.creado || 0});
			if (/^caj_[a-z]+$/.test(m.caja)) out[out.length - 1].caja = m.caja;
		}
		return out;
	},

	_escribir: function(lista) {
		var M = Game.Mazos, a = M.almacen();
		try { if (a) a.setItem(M.CLAVE, JSON.stringify(lista)); return true; } catch (e) { return false; }
	},

	buscar: function(nombre) {
		var l = Game.Mazos.listar();
		for (var i = 0; i < l.length; i++) if (l[i].nombre === nombre) return l[i];
		return Game.Mazos.hecho(nombre);
	},

	// ---------------------------------------------------------------- mazos hechos (uno por set)

	/** Sets que traen su mazo hecho y que una persona puede usar (todas sus cartas disponibles: Game.cartaDisponible). */
	setsHechos: function() {
		var s = (Game.CARTAS && Engine.setsConMazo) ? Engine.setsConMazo(Game.CARTAS) : [];
		if (!Game.cartasLimitadas || !Game.cartasLimitadas()) return s;
		return s.filter(function(set) { return Engine.mazoHecho(Game.CARTAS, set).every(function(c) { return Game.cartaDisponible(c.id); }); });
	},

	/** Mazo hecho de la clave «set:N» ({nombre: clave, ids, creado, set}), o null. */
	hecho: function(clave) {
		var m = /^set:(\d+)$/.exec(String(clave)), cartas = (m && Game.CARTAS) ? Engine.mazoHecho(Game.CARTAS, +m[1]) : [];
		return cartas.length ? {nombre: m[0], ids: cartas.map(function(c) { return c.id; }), creado: 0, set: +m[1]} : null;
	},

	/** Nombre para mostrar: «set:12» → «Set 12»; el de un mazo propio no cambia. */
	titulo: function(nombre) { return String(nombre).replace(/^set:(\d+)$/, "Set $1"); },

	/** Nombre libre a partir de `base` ("Mazo", "Mazo 2"...). */
	nombreLibre: function(base) {
		var M = Game.Mazos, l = M.listar(), usados = {}, i;
		for (i = 0; i < l.length; i++) usados[l[i].nombre] = true;
		base = (base || "Mazo").slice(0, M.MAX_NOMBRE - 4);
		if (!usados[base]) return base;
		for (i = 2; i < 1000; i++) if (!usados[base + " " + i]) return base + " " + i;
		return base + " " + Date.now();
	},

	/**
	 * Guarda un mazo (también borradores no legales). `anterior` = nombre con el que estaba guardado (renombrar). Con un nombre ya usado por otro mazo
	 * se rechaza. @return {{ok: boolean, razon?: string, mensaje?: string, nombre?: string}}
	 */
	guardar: function(nombre, ids, anterior) {
		var M = Game.Mazos, l = M.listar(), i, pos = -1;
		nombre = String(nombre === undefined ? "" : nombre).replace(/\s+/g, " ").replace(/^ | $/g, "").slice(0, M.MAX_NOMBRE);
		if (!nombre) return {ok: false, razon: "nombre", mensaje: "Ponle un nombre al mazo."};
		if (/^set:\d+$/.test(nombre)) return {ok: false, razon: "nombre", mensaje: "Ese nombre está reservado para los mazos hechos."};
		if (!Array.isArray(ids)) return {ok: false, razon: "ids", mensaje: "Mazo no válido."};
		for (i = 0; i < l.length; i++) {
			if (anterior !== undefined && anterior !== null && l[i].nombre === anterior) pos = i;
			else if (l[i].nombre === nombre) return {ok: false, razon: "nombre", mensaje: "Ya hay un mazo llamado «" + nombre + "»."};
		}
		if (pos < 0 && l.length >= M.tope()) return {ok: false, razon: "limite", mensaje: M.textoLleno()};
		var entrada = {nombre: nombre, ids: ids.slice(), creado: pos >= 0 ? l[pos].creado : Date.now()};
		if (pos >= 0 && l[pos].caja) entrada.caja = l[pos].caja;
		if (pos >= 0) l[pos] = entrada; else l.push(entrada);
		if (!M._escribir(l)) return {ok: false, razon: "almacen", mensaje: "No se pudo guardar (almacenamiento no disponible)."};
		if (pos >= 0 && anterior !== nombre && M.activo() === anterior) M.fijarActivoNombre(nombre);   // renombrar el activo
		return {ok: true, nombre: nombre};
	},

	borrar: function(nombre) {
		var M = Game.Mazos, l = M.listar(), n = l.filter(function(m) { return m.nombre !== nombre; });
		if (n.length === l.length) return false;
		M._escribir(n);
		if (M.activo() === nombre) M.quitarActivo();
		if (M.rojoLocal === nombre) M.rojoLocal = null;
		return true;
	},

	/** «Borrar progreso»: fuera todos los mazos propios y el que estaba en uso. */
	borrarTodos: function() {
		var M = Game.Mazos, a = M.almacen();
		try { if (a) a.removeItem(M.CLAVE); } catch (e) { /* sin almacenamiento */ }
		M.quitarActivo();
		M.rojoLocal = null;
	},

	duplicar: function(nombre) {
		var M = Game.Mazos, m = M.buscar(nombre);
		if (!m) return {ok: false, razon: "nombre", mensaje: "No existe ese mazo."};
		return M.guardar(M.nombreLibre(nombre + " copia"), m.ids, null);
	},

	// ---------------------------------------------------------------- exportar e importar (15-dic-2026)

	/** Texto JSON de un mazo guardado ({"nombre", "ids"}), o null. */
	textoExportar: function(nombre) {
		var M = Game.Mazos, m = M.buscar(nombre), L = M.logica();
		return (m && L) ? L.exportar(m.ids, {nombre: m.nombre}) : null;
	},

	nombreArchivo: function(nombre) {
		return "mazo_" + (String(nombre).replace(/[^0-9A-Za-zÀ-ÖØ-öø-ÿ_-]+/g, "_").replace(/^_+|_+$/g, "") || "trika") + ".json";
	},

	/**
	 * Guarda como mazo nuevo el texto de un archivo o pegado (CreadorMazos.importar). Un mazo no legal se guarda como borrador y se avisa.
	 * @param {string} texto
	 * @param {string=} base  nombre si el texto no trae ninguno (el del archivo)
	 * @return {{ok: boolean, mensaje: string, legal?: boolean, nombre?: string}}
	 */
	importarTexto: function(texto, base) {
		var M = Game.Mazos, L = M.logica(), r, g, e, nombre, mias = M.mias(), fuera;
		texto = String(texto || "");
		if (!L) return {ok: false, mensaje: "El catálogo no está disponible."};
		if (!texto.replace(/\s/g, "")) return {ok: false, mensaje: "Pega el texto de un mazo o elige un archivo."};
		if (texto.length > M.MAX_IMPORTAR) return {ok: false, mensaje: "El texto es demasiado largo para ser un mazo."};
		r = L.importar(texto);
		if (!r.ids.length) return {ok: false, mensaje: "No se encontró ninguna carta del catálogo en el texto."};
		if (r.ids.length > 500) return {ok: false, mensaje: "Son demasiadas cartas para un mazo (" + r.ids.length + ")."};
		fuera = mias ? r.ids.filter(function(id) { return !!L.porId[id] && !mias[id]; }).length : 0;
		if (fuera) r.ids = r.ids.filter(function(id) { return !L.porId[id] || !!mias[id]; });
		if (!r.ids.length) return {ok: false, mensaje: "Ninguna de esas cartas está en tu Álbum."};
		nombre = String(r.nombre || base || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").replace(/^ | $/g, "");
		g = M.guardar(M.nombreLibre(nombre || "Mazo importado"), r.ids, null);
		if (!g.ok) return {ok: false, mensaje: g.mensaje};
		e = M.estado(r.ids);
		return {ok: true, legal: e.valido, nombre: g.nombre, mensaje: "Importado «" + g.nombre + "» (" + r.ids.length + " cartas)." + (fuera ? " Se quedaron fuera " + fuera + " que no están en tu Álbum." : "") +
			(e.valido ? " Es legal." : " NO ES LEGAL: " + e.errores.join("; ") + ". Queda como borrador; ábrelo con «Editar» y usa «Hacer legal».") +
			(r.avisos.length ? " Avisos: " + r.avisos.slice(0, 3).join(" ") + (r.avisos.length > 3 ? " Y " + (r.avisos.length - 3) + " más." : "") : "")};
	},

	/** Importa y vuelve a la lista con el resultado; si falla, el aviso sale en la misma pantalla y el texto pegado se conserva. */
	importar: function(texto, base) {
		var M = Game.Mazos, r = M.importarTexto(texto, base), p;
		if (r.ok) { M.msgLista = r.mensaje; M.msgMal = !r.legal; M.vista = "lista"; M.pintar(); }
		else { p = M.el("mz-io-msg"); if (p) { p.textContent = r.mensaje; p.className = "mz-msg ilegal"; } }
		if (Game.Sound) Game.Sound.play(r.ok ? "DECK_SAVE" : "INVALID");
		return r;
	},

	leerArchivo: function(archivo) {
		var M = Game.Mazos, l;
		if (!archivo) return;
		if (archivo.size > M.MAX_IMPORTAR * 2) { M.importar(new Array(M.MAX_IMPORTAR + 2).join("x")); return; }
		l = new FileReader();
		l.onloadend = function() { if (M.vista === "importar") M.importar(typeof l.result === "string" ? l.result : "", archivo.name.replace(/\.[^.]*$/, "").replace(/^mazo_/, "").replace(/_/g, " ")); };
		l.readAsText(archivo);
	},

	descargar: function(nombre) {
		var M = Game.Mazos, t = M.textoExportar(nombre), url, a;
		if (t === null) return false;
		url = URL.createObjectURL(new Blob([t], {type: "application/json"}));
		a = document.createElement("a");
		a.href = url;
		a.download = M.nombreArchivo(nombre);
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
		return true;
	},

	/** Copia el texto del mazo; si el navegador no lo permite, queda seleccionado para copiarlo a mano. */
	copiar: function(nombre) {
		var M = Game.Mazos, t = M.textoExportar(nombre), campo = M.el("mz-io-texto");
		var decir = function(x) { var p = M.el("mz-io-msg"); if (p) p.textContent = x; };
		var aMano = function() {
			var ok = false;
			if (campo) { campo.focus(); campo.select(); }
			try { ok = document.execCommand("copy"); } catch (e) { /* no permitido */ }
			decir(ok ? "Copiado." : "Selecciona el texto y cópialo con Ctrl+C.");
		};
		if (t === null) return;
		if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function() { decir("Copiado."); }, aMano);
		else aMano();
	},

	htmlExportar: function() {
		var M = Game.Mazos, n = M.porExportar, m = M.buscar(n), e = m ? M.estado(m.ids) : null;
		if (!m) return "";
		return '<div class="mz-cab"><h2>Exportar «' + M.esc(n) + '»</h2><button class="mz-x" data-acc="volver" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-nota">Guarda el archivo o copia el texto para pasárselo a otra persona, que lo añade con «Importar».' + (e.valido ? '' : ' <span class="ilegal">Este mazo aún no es legal.</span>') + '</div>' +
			'<textarea id="mz-io-texto" class="mz-texto" readonly spellcheck="false" aria-label="Texto del mazo">' + M.esc(M.textoExportar(n)) + '</textarea><div class="mz-msg" id="mz-io-msg"></div>' +
			'<div class="mz-botones"><button data-acc="descargar" data-n="' + M.esc(n) + '">Descargar archivo</button><button data-acc="copiar" data-n="' + M.esc(n) + '">Copiar texto</button><button data-acc="volver">Volver</button></div>';
	},

	htmlImportar: function() {
		return '<div class="mz-cab"><h2>Importar un mazo</h2><button class="mz-x" data-acc="volver" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-nota">Elige un archivo de mazo o pega aquí su texto. También vale una lista de números de carta. Se guarda como un mazo nuevo.</div>' +
			'<textarea id="mz-io-texto" class="mz-texto" spellcheck="false" placeholder="Pega aquí el texto del mazo" aria-label="Texto del mazo"></textarea><div class="mz-msg" id="mz-io-msg"></div>' +
			'<input type="file" id="mz-archivo" accept=".json,.js,.txt,application/json,text/plain" hidden>' +
			'<div class="mz-botones"><button data-acc="importarTexto">Importar texto</button><button data-acc="elegirArchivo">Elegir archivo…</button><button data-acc="volver">Volver</button></div>';
	},

	// ---------------------------------------------------------------- mazo activo y legalidad

	activo: function() {
		var a = Game.Mazos.almacen(), v;
		try { v = a ? a.getItem(Game.Mazos.CLAVE_ACTIVO) : null; } catch (e) { v = null; }
		return v || null;
	},

	fijarActivoNombre: function(nombre) {
		var a = Game.Mazos.almacen();
		try { if (a) a.setItem(Game.Mazos.CLAVE_ACTIVO, nombre); } catch (e) { /* sin almacenamiento */ }
	},

	quitarActivo: function() {
		var a = Game.Mazos.almacen();
		try { if (a) a.removeItem(Game.Mazos.CLAVE_ACTIVO); } catch (e) { /* sin almacenamiento */ }
	},

	/** Legalidad con las reglas del juego (Engine.validateDeck): {valido, errores[], cartas, mana, maxMana}. */
	estado: function(ids) {
		var L = Game.Mazos.logica();
		if (!L) return {valido: false, errores: ["catálogo no disponible"], cartas: ids.length, mana: 0, maxMana: 300};
		return L.legalidad(ids, Game);
	},

	/** «Usar»: lo pone como mazo activo solo si es legal. */
	usar: function(nombre) {
		var M = Game.Mazos, m = M.buscar(nombre);
		if (!m) return {ok: false, mensaje: "No existe ese mazo."};
		var e = M.estado(m.ids);
		if (!e.valido) return {ok: false, mensaje: "No se puede usar: " + e.errores.join("; ") + "."};
		M.fijarActivoNombre(m.nombre);
		return {ok: true, nombre: m.nombre};
	},

	/** Ids de un mazo guardado si es legal (null si no existe o ya no lo es). */
	idsLegales: function(nombre) {
		var M = Game.Mazos, m = nombre ? M.buscar(nombre) : null;
		return (m && M.estado(m.ids).valido) ? m.ids.slice() : null;
	},

	/** Ids del mazo activo si es legal, si no null (lo usa la red al mandar el «hola» / la configuración). */
	idsActivos: function() {
		var M = Game.Mazos;
		return M.idsLegales(M.activo());
	},

	/**
	 * Mazos para una partida local. cpu: azul = activo; local: azul = activo y rojo = el elegido (rojoLocal). null = uno de los 100 hechos al azar (DECK_MODE).
	 * Avisos discretos: el activo ya no es legal, o hay mazos guardados pero ninguno activo.
	 * @return {{player: ?number[], opponent: ?number[], avisos: string[]}}
	 */
	seleccionPartida: function(modo) {
		var M = Game.Mazos, out = {player: null, opponent: null, avisos: []};
		if (modo !== "cpu" && modo !== "local") return out;
		if (modo === "cpu" && Game.Aventura && Game.Aventura.actual) return M.seleccionAventura(out);
		var act = M.activo(), m = act ? M.buscar(act) : null;
		if (m) {
			var e = M.estado(m.ids);
			if (e.valido) out.player = m.ids.slice();
			else out.avisos.push("Tu mazo «" + M.titulo(m.nombre) + "» ya no es legal (" + e.errores.join("; ") + "): se usa uno aleatorio.");
		} else if (M.listar().length)
			out.avisos.push("Sin mazo activo: se usa uno aleatorio (elige uno en «Mazos»).");
		if (modo === "local" && M.rojoLocal) {
			var r = M.buscar(M.rojoLocal);
			if (r && M.estado(r.ids).valido) out.opponent = r.ids.slice();
			else out.avisos.push("El mazo rojo «" + M.titulo(M.rojoLocal) + "» no es legal: se usa uno aleatorio.");
		}
		return out;
	},

	/** Cartas del mazo con el que empieza todo el mundo (Game.ALBUM.INICIALES), o null. También es el del examen de Aprender. */
	mazoInicial: function() {
		var M = Game.Mazos, m = Game.ALBUM.INICIALES.map(function(s) { return M.hecho("set:" + s); }).filter(function(x) { return x && M.estado(x.ids).valido; })[0];
		return m ? m.ids.slice() : null;
	},
	/**
	 * AVENTURA (25-dic-2026): solo se juega con cartas obtenidas (Game.Album). Con un mazo activo legal y todo tuyo, ese; si no, el mazo inicial.
	 * El rival lleva el mazo hecho de su set (Game.Aventura.mazoRival) o uno al azar.
	 */
	seleccionAventura: function(out) {
		var M = Game.Mazos, act = M.activo(), m = act ? M.buscar(act) : null, faltan, ini;
		out.opponent = Game.Aventura.mazoRival();
		if (m && M.estado(m.ids).valido) {
			faltan = M.sinObtener(m.ids);
			if (!faltan) { out.player = m.ids.slice(); return M.espejo(out); }
			out.avisos.push("En la Historia solo viajan las cartas que caben en tu Álbum. A «" + M.titulo(m.nombre) + "» le " + (faltan === 1 ? "falta 1" : "faltan " + faltan) + ": juegas con tu mazo inicial.");
		}
		ini = M.mazoInicial();
		if (ini) out.player = ini;
		return M.espejo(out);
	},
	/** Moxy lleva siempre tu mismo mazo (js/juego/espejo.js). */
	espejo: function(out) { if (out.player && Game.Espejo.es(Game.Aventura.rival)) out.opponent = out.player.slice(); return out; },
	/** Cuántas cartas de la lista no pueden viajar en Aventura: sin obtener, o en depósito porque no caben en el Álbum. */
	sinObtener: function(ids) {
		var u = Game.Album.utiles();
		return ids.filter(function(id) { return !u[id]; }).length;
	},

	/** Fuerza de un mazo en números: cartas, maná, suma de los lados, lados de 8 o más y cartas con elemento. */
	fuerzaMazo: function(ids) {
		var L = Game.Mazos.logica(), f = [0, 0, 0, 0, 0];
		ids.forEach(function(id) {
			var c = L.porId[id];
			if (!c) return;
			f[0]++; f[1] += c.mana; f[2] += c.suma;
			c.v.forEach(function(v) { if (Number(v) >= 8) f[3]++; });
			if (c.elemento !== "NEUTRAL") f[4]++;
		});
		return f;
	},

	/** Diferencia de fuerza entre dos mazos (0 = iguales). */
	distancia: function(a, b) {
		var x = Game.Mazos.fuerzaMazo(a), y = Game.Mazos.fuerzaMazo(b), peso = [1, 1, 0.25, 1, 1], d = 0;
		for (var i = 0; i < peso.length; i++) d += peso[i] * Math.abs(x[i] - y[i]);
		return d;
	},

	/** La mitad de los sets con el mazo hecho más parecido a `ids` (24-dic-2026, decisión del usuario: mazos al azar equilibrados y parecidos). */
	masParecidos: function(sets, ids) {
		var M = Game.Mazos;
		return sets.map(function(s) { return {s: s, d: M.distancia(M.hecho("set:" + s).ids, ids)}; })
			.sort(function(a, b) { return a.d - b.d || a.s - b.s; })
			.slice(0, Math.ceil(sets.length / 2)).map(function(x) { return x.s; });
	},

	/**
	 * MAZO AL AZAR DE LAS PERSONAS (23-dic-2026): con cartas reservadas a la IA, cada lado sin mazo recibe uno de los mazos hechos disponibles (distintos
	 * entre sí y, si el otro lado ya tiene mazo, de los más parecidos al suyo: masParecidos); si no hay ninguno entero, uno al azar con las cartas disponibles. Sale solo de la semilla: en red los dos clientes calculan lo mismo.
	 * Sin cartas reservadas no toca nada (reparte el motor, DECK_MODE).
	 * @param {number} semilla
	 * @param {{player: ?number[], opponent: ?number[]}} mazos  se completan aquí
	 * @param {string[]} lados  "player" / "opponent": los que juega una persona
	 * @return {Object}  {lado: set del mazo (0 = sin set)} de los lados completados
	 */
	completarAzar: function(semilla, mazos, lados) {
		var M = Game.Mazos, puestos = {}, sets, azar = {rngState: (semilla ^ 0x3C6EF372) >>> 0};
		if (!Game.cartasLimitadas()) return puestos;
		sets = M.setsHechos().filter(function(s) { return M.estado(M.hecho("set:" + s).ids).valido; });
		lados.forEach(function(lado) {
			var i, r, rival, cerca;
			if (mazos[lado]) return;
			if (sets.length) {
				rival = mazos[lado === "player" ? "opponent" : "player"];
				cerca = rival ? M.masParecidos(sets, rival) : sets;   // el otro lado ya tiene mazo: uno de fuerza parecida
				i = cerca[Engine.randomInt(azar, cerca.length)];
				puestos[lado] = i; mazos[lado] = M.hecho("set:" + i).ids;
				if (sets.length > 1) sets.splice(sets.indexOf(i), 1);
				return;
			}
			r = M.logica().rellenarAlAzar([], Engine.randomInt(azar, 0x7fffffff), Game).ids;
			if (M.estado(r).valido) { puestos[lado] = 0; mazos[lado] = r; }
		});
		return puestos;
	},

	// ---------------------------------------------------------------- aviso discreto

	avisar: function(texto) {
		var M = Game.Mazos, el = M.el("mazos-aviso");
		if (!el) return;
		el.textContent = texto; el.hidden = false;
		if (M._temporizador && typeof clearTimeout === "function") clearTimeout(M._temporizador);
		if (typeof setTimeout === "function") M._temporizador = setTimeout(function() { el.hidden = true; }, 7000);
	},

	// ---------------------------------------------------------------- texto (sin DOM)

	esc: function(t) {
		return String(t === undefined ? "" : t).replace(/[&<>"']/g, function(c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]; });
	},

	/** Valor de un lado: A para el 10 y el 6 y el 9 subrayados (como Viewer.rank). */
	rank: function(v) {
		if (Game.Viewer && Game.Viewer.rank) return Game.Viewer.rank(v);
		return v == 10 ? "X" : ((v == 6 || v == 9) ? "<u>" + v + "</u>" : String(v));
	},

	/** Una carta en una fila: coste, los cuatro lados (↑ → ↓ ←), nombre, nivel, elemento, set y rareza. */
	htmlFila: function(c, accion, enMazo) {
		var M = Game.Mazos, v = c.v;
		return '<div class="mz-fila' + (enMazo ? ' en' : '') + '" tabindex="0" data-acc="' + accion + '" data-id="' + c.id + '" title="' + (accion === "ver" ? "Ver la carta" : "Clic: ") + (accion === "ver" ? "" : accion === "add" ? (enMazo ? "quitar del mazo" : "añadir al mazo") : "quitar del mazo") + '">' +
			'<b class="mz-mana">' + c.mana + '</b>' +
			'<span class="mz-v"><em>↑</em>' + M.rank(v[0]) + ' <em>→</em>' + M.rank(v[1]) + ' <em>↓</em>' + M.rank(v[2]) + ' <em>←</em>' + M.rank(v[3]) + '</span>' +
			'<span class="mz-n">' + M.esc(c.nombre) + ' <small>#' + c.id + '</small></span>' +
			'<i class="mz-meta el-' + c.elemento + '">N' + c.nivel + ' · ' + (c.elemento === "NEUTRAL" ? "neutral" : c.elemento.toLowerCase()) + (c.set ? ' · set ' + c.set : '') + '</i>' +
			(c.rareza ? '<i class="mz-gema rz' + c.rareza + '" title="Rareza: ' + M.esc(M.RAREZAS[c.rareza] || "") + '"></i>' : '') + '</div>';
	},

	/** Criterios de filtrado del editor → argumento de CreadorMazos.filtrar. */
	criterios: function() {
		var f = Game.Mazos.ed.f;
		return {texto: f.texto, niveles: f.nivel ? [f.nivel] : [], elemento: f.elemento, manaMin: f.manaMin, manaMax: f.manaMax, set: f.set,
			lado: f.lado.map(function(x) { return x ? {min: x} : null; }), orden: f.orden, dir: f.dir};
	},

	/** Una página del catálogo (PAGINA cartas como mucho) con su paginador. */
	htmlCatalogo: function() {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return "";
		var res = M.conMias(function() { return L.filtrar(M.criterios()); });
		var paginas = Math.max(1, Math.ceil(res.length / M.PAGINA));
		if (ed.pagina >= paginas) ed.pagina = paginas - 1;
		if (ed.pagina < 0) ed.pagina = 0;
		var en = {}, i;
		for (i = 0; i < ed.ids.length; i++) en[ed.ids[i]] = true;
		var trozo = res.slice(ed.pagina * M.PAGINA, (ed.pagina + 1) * M.PAGINA), h = "";
		for (i = 0; i < trozo.length; i++) h += M.htmlFila(trozo[i], "add", !!en[trozo[i].id]);
		if (!trozo.length) h = '<div class="mz-vacio">Ninguna carta cumple los filtros.</div>';
		return '<div class="mz-pager"><button data-acc="pag" data-arg="-1"' + (ed.pagina <= 0 ? ' disabled' : '') + '>‹</button>' +
			'<span>Página ' + (ed.pagina + 1) + ' / ' + paginas + ' · ' + res.length + ' cartas</span>' +
			'<button data-acc="pag" data-arg="1"' + (ed.pagina >= paginas - 1 ? ' disabled' : '') + '>›</button></div>' + h;
	},

	/** Panel del mazo en construcción: contadores, estado legal y botones. */
	htmlMazo: function() {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return "";
		var v = L.validar(ed.ids), e = M.estado(ed.ids), mias = M.mias(), i;
		var fuera = mias ? ed.ids.filter(function(id) { return !!L.porId[id] && !mias[id]; }).length : 0;
		var orden = ed.ids.map(function(id) { return L.porId[id]; }).filter(function(c) { return !!c; })
			.sort(function(a, b) { return (b.mana - a.mana) || (a.id - b.id); });
		var filas = "";
		for (i = 0; i < orden.length; i++) filas += M.htmlFila(orden[i], "del", true);
		if (!filas) filas = '<div class="mz-vacio">Mazo vacío: pulsa tus cartas para añadirlas.</div>';
		var pct = Math.min(100, Math.round(100 * v.mana / v.maxMana));
		var minC = e.minimo || L.minimoDe(Game);
		return '<div class="mz-cont"><b class="' + (v.cartas < minC ? 'mal' : '') + '">' + v.cartas + '</b> / ' + minC + ' cartas mínimo · maná <b class="' + (v.excede ? 'mal' : '') + '">' + v.mana + '</b> / ' + v.maxMana +
			'<div class="mz-barra"><i style="width:' + pct + '%"></i></div></div>' +
			'<div class="mz-estado ' + (e.valido ? 'legal' : 'ilegal') + '">' + (e.valido ? 'LEGAL' : 'NO LEGAL') +
			(e.valido ? '' : ' · ' + M.esc(e.errores.join("; "))) + '</div>' +
			(v.repetidas.length ? '<div class="mz-aviso">Repetidas: ' + v.repetidas.join(", ") + '</div>' : '') +
			(fuera ? '<div class="mz-aviso">' + fuera + (fuera === 1 ? ' carta no está' : ' cartas no están') + ' en tu Álbum. El mazo las conserva; si las quitas, no podrás volver a ponerlas desde aquí.</div>' : '') +
			(ed.msg ? '<div class="mz-msg">' + M.esc(ed.msg) + '</div>' : '') +
			'<div class="mz-botones">' +
			'<button data-acc="hacerLegal"' + (e.valido ? ' disabled' : '') + ' title="Quita repetidas y las últimas cartas hasta que quepa; si faltan cartas, rellena al azar hasta el mínimo sin pasar del maná">Hacer legal</button>' +
			'<button data-acc="rellenar" title="Añade cartas al azar hasta ' + v.maxMana + ' de maná (sin pasarte) y al menos ' + minC + ' cartas">Rellenar al azar hasta ' + v.maxMana + ' de maná (sin pasarse)</button>' +
			(Game.LectorUI && Game.Lector.disponible() ? '<button data-acc="lector" title="Añade tus cartas físicas con la aplicación TRIKA Lector">Leer cartas con el teléfono</button>' : '') +
			'<button data-acc="vaciar"' + (ed.ids.length ? '' : ' disabled') + '>Vaciar</button>' +
			'<button data-acc="guardar">Guardar</button>' +
			'<button data-acc="guardarUsar"' + (e.valido ? '' : ' disabled') + ' title="' + (e.valido ? 'Guarda y lo usa en tus partidas' : 'Solo un mazo legal se puede usar') + '">Guardar y usar</button>' +
			(Game.AlbumUI ? '<button data-acc="album">Álbum</button>' : '') +
			'<button data-acc="volver">Volver</button></div>' +
			'<div class="mz-lista">' + filas + '</div>';
	},

	htmlFiltros: function() {
		var M = Game.Mazos, f = M.ed.f, L = M.logica(), i, h;
		var opt = function(val, txt, sel) { return '<option value="' + val + '"' + (sel ? ' selected' : '') + '>' + M.esc(txt) + '</option>'; };
		var num = function(clave, ph, v) { return '<input type="number" data-f="' + clave + '" placeholder="' + ph + '" value="' + (v === null || v === undefined || v === 0 ? '' : v) + '">'; };
		h = '<input type="text" data-f="texto" placeholder="Nombre o ID" value="' + M.esc(f.texto) + '">' +
			'<select data-f="nivel">' + opt(0, "Nivel: todos", !f.nivel);
		for (i = 1; i <= 5; i++) h += opt(i, "Nivel " + i, f.nivel === i);
		h += '</select><select data-f="elemento">' + opt("", "Elemento: todos", !f.elemento);
		for (i = 0; i < L.elementos.length; i++) h += opt(L.elementos[i], L.elementos[i].toLowerCase(), f.elemento === L.elementos[i]);
		h += '</select>' +
			'<label>Coste ' + num("manaMin", "mín", f.manaMin) + '–' + num("manaMax", "máx", f.manaMax) + '</label>' +
			'<label>Set ' + num("set", "1-100", f.set) + '</label>' +
			'<label title="Valor mínimo de cada lado (1-10; X = 10): arriba, derecha, abajo, izquierda">Lado mín. ↑' + num("v0", "", f.lado[0]) + '→' + num("v1", "", f.lado[1]) + '↓' + num("v2", "", f.lado[2]) + '←' + num("v3", "", f.lado[3]) + '</label>' +
			'<label>Orden <select data-f="orden">' + opt("id", "id", f.orden === "id") + opt("mana", "coste", f.orden === "mana") + '</select>' +
			'<select data-f="dir">' + opt(1, "↑ asc.", f.dir === 1) + opt(-1, "↓ desc.", f.dir === -1) + '</select></label>' +
			'<button data-acc="limpiarFiltros">Limpiar filtros</button>';
		return h;
	},

	htmlEditor: function() {
		var M = Game.Mazos, ed = M.ed;
		return '<div class="mz-cab"><h2>Editar mazo</h2><input type="text" class="mz-nombre" data-f="nombre" maxlength="' + M.MAX_NOMBRE + '" placeholder="Nombre del mazo" value="' + M.esc(ed.nombre) + '">' +
			'<button class="mz-x" data-acc="volver" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-ed"><div class="mz-izq"><div class="mz-filtros">' + M.htmlFiltros() + '</div><div id="mz-cat">' + M.htmlCatalogo() + '</div></div>' +
			'<div class="mz-der" id="mz-mazo">' + M.htmlMazo() + '</div>' +
			M.htmlPrevia() + '</div>';
	},

	/** Panel de la vista previa: la carta en grande y sus datos. */
	htmlPrevia: function() {
		var M = Game.Mazos;
		return '<div class="mz-prev" id="mz-prev"><canvas id="mz-canvas" width="' + (M.VISTA_LADO + 2 * M.VISTA_MARGEN) + '" height="' + (M.VISTA_LADO + 2 * M.VISTA_MARGEN) + '"></canvas>' +
			'<div id="mz-datos">' + M.htmlDatos(M.ed.ver) + '</div></div>';
	},

	// ---------------------------------------------------------------- vista previa de carta (11-dic-2026)

	/**
	 * Datos de una carta para el panel de vista previa (función pura). Acepta la carta enriquecida del catálogo (CreadorMazos) o los datos crudos.
	 * @return {{id, nombre, mana, valores, elemento, elementoId, nivel, estrellas, set, rareza, rarezaNombre}}
	 */
	datosVistaPrevia: function(carta) {
		var M = Game.Mazos, d = (carta && carta.datos) ? carta.datos : (carta || {}), v = (d.ranks || [1, 1, 1, 1]).slice(0, 4);
		var el = (typeof d.element === "string" && d.element) ? d.element : "NEUTRAL";
		var nivel = Math.min(Math.max(parseInt(d.level, 10) || 1, 1), 5), rz = Game.rarezaVisible(d.rarity);
		var k = (Game.CRIATURA_DE && Game.CRIATURA_DE[d.id]) || null;
		return {id: d.id, criatura: k ? Vinculos.TIPOS[k.tipo] : "", descripcion: k ? k.descrip : "", nombre: (d.name === undefined || d.name === null || d.name === "") ? "Carta " + d.id : String(d.name), mana: Engine.manaCost(v), valores: v,
			elemento: M.ELEM_NOMBRE[el] || el, elementoId: el, nivel: nivel, estrellas: new Array(nivel + 1).join("★") + new Array(6 - nivel).join("☆"),
			set: parseInt(d.set, 10) || 0, rareza: rz, rarezaNombre: rz ? M.RAREZAS[rz] : "Sin rareza"};
	},

	/** Texto del panel de datos de la carta `id` (o la indicación inicial si no hay ninguna). */
	htmlDatos: function(id) {
		var M = Game.Mazos, L = M.logica(), c = (id && L) ? L.porId[id] : null;
		if (!c) return '<div class="mz-vacio">Pasa el cursor (o selecciona con el teclado) una carta para verla en grande.</div>';
		var d = M.datosVistaPrevia(c), v = d.valores, col = M.ELEM_COLOR[d.elementoId] || M.ELEM_COLOR.NEUTRAL;
		return '<div class="mz-pn"><b>' + M.esc(d.nombre) + '</b> <small>#' + d.id + (d.set ? ' · set ' + d.set : '') + '</small></div>' +
			'<div class="mz-pd"><span class="mz-mana">' + d.mana + '</span> maná · <span class="mz-est" title="Nivel ' + d.nivel + '">' + d.estrellas + '</span></div>' +
			'<div class="mz-pd"><i class="mz-pto" style="background:' + col + '"></i>' + M.esc(d.elemento) + '</div>' +
			'<div class="mz-pd"><i class="mz-gema rz' + d.rareza + '"></i>' + M.esc(d.rarezaNombre) + '</div>' +
			(d.criatura ? '<div class="mz-pd">' + M.esc(d.criatura) + (d.descripcion ? ' · <small>' + M.esc(d.descripcion) + '</small>' : '') + '</div>' : '');
	},

	/** Muestra la carta `id` en el panel de vista previa (la lista no se redibuja: solo este panel). */
	verCarta: function(id) {
		var M = Game.Mazos, ed = M.ed;
		if (!ed || !id || ed.ver === id) return;
		ed.ver = id;
		var d = M.el("mz-datos");
		if (d) d.innerHTML = M.htmlDatos(id);
		M._vistaClave = "";
		M.dibujarVista();
	},

	/** Dibuja la carta mostrada en el canvas del panel con el mismo código que la partida (Card.dibujarVistaPrevia). */
	dibujarVista: function() {
		var M = Game.Mazos, ed = M.ed, cv = M.el("mz-canvas"), L = M.logica();
		if (!ed || !ed.ver || !cv || !cv.getContext || !L || typeof Card === "undefined" || !Card.dibujarVistaPrevia) return false;
		var c = L.porId[ed.ver], ctx = cv.getContext("2d");
		if (!c || !ctx) return false;
		Card.dibujarVistaPrevia(ctx, c.datos, M.VISTA_LADO, M.VISTA_MARGEN);
		return true;
	},

	/** Bucle de la vista previa: redibuja cada fotograma solo si la carta tiene foil animado o acaba de llegar su ilustración. Se detiene al salir del editor. */
	animarVista: function() {
		var M = Game.Mazos, raf = (typeof window !== "undefined" && window.requestAnimationFrame) ? window.requestAnimationFrame.bind(window) : null;
		M.detenerVista();
		M._vistaClave = "";
		if (!raf) { M.dibujarVista(); return; }
		var paso = function() {
			M._raf = null;
			var ed = M.ed, L = M.logica();
			if ((M.vista !== "editor" && M.vista !== "hecho") || !ed || !M.el("mz-canvas")) return;
			var c = (ed.ver && L) ? L.porId[ed.ver] : null;
			if (c && !(typeof document !== "undefined" && document.hidden)) {
				var art = Game.Image && Game.Image.artCache && Game.Image.artCache[Game.getCardImageFile(c.id)], clave = c.id + "|" + (art && art.ok ? 1 : 0);
				var anima = c.rareza >= 2 && Card.foilActivo() && !Game.settings.REDUCED_FX;
				if (anima || clave !== M._vistaClave) { M._vistaClave = clave; M.dibujarVista(); }
			}
			M._raf = raf(paso);
		};
		M._raf = raf(paso);
	},

	detenerVista: function() {
		var M = Game.Mazos;
		if (M._raf !== null && typeof window !== "undefined" && window.cancelAnimationFrame) window.cancelAnimationFrame(M._raf);
		M._raf = null;
	},

	htmlLista: function() {
		var M = Game.Mazos, l = M.listar(), act = M.activo(), h = "", i, mias = M.mias(), lleno = M.lleno();
		for (i = 0; i < l.length; i++) {
			var m = l[i], e = M.estado(m.ids), n = M.esc(m.nombre);
			h += '<div class="mz-mazo' + (m.nombre === act ? ' activo' : '') + '">' + M.htmlCaja(m) + '<div class="mz-info"><b>' + n + '</b>' + (m.nombre === act ? ' <span class="mz-chapa">EN USO</span>' : '') +
				'<small>' + m.ids.length + ' cartas · ' + e.mana + ' de maná</small>' +
				'<small class="' + (e.valido ? 'legal' : 'ilegal') + '">' + (e.valido ? 'LEGAL' : 'BORRADOR (no legal): ' + M.esc(e.errores.join("; "))) + '</small></div>' +
				'<div class="mz-acc"><button data-acc="usar" data-n="' + n + '"' + (e.valido ? '' : ' disabled title="Solo un mazo legal se puede usar"') + '>Usar</button>' +
				'<button data-acc="editar" data-n="' + n + '">Editar</button>' + (lleno ? '' : '<button data-acc="duplicar" data-n="' + n + '">Duplicar</button>') +
				'<button data-acc="exportar" data-n="' + n + '">Exportar</button><button data-acc="borrar" data-n="' + n + '">Borrar</button></div>' + (M.cajaDe === m.nombre ? M.htmlCajas(m) : '') + '</div>';
		}
		if (!l.length) h = '<div class="mz-vacio">Aún no tienes mazos. Crea el tuyo con «Nuevo mazo» o elige uno de los mazos hechos. Sin mazo en uso juegas con uno de ellos al azar.</div>';
		return '<div class="mz-cab"><h2>Mis mazos</h2><button class="mz-x" data-acc="cerrar" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-nota">Un mazo legal: sin cartas repetidas, hasta ' + (Game.MAX_DECK_MANA || 300) + ' de maná y al menos ' + (Game.MIN_DECK_CARDS || 33) + ' cartas. ' +
			(mias ? 'Se arma con las cartas de tu Álbum, y la misma carta puede ir en varios mazos. ' : '') +
			(act ? 'En uso: <b>' + M.esc(M.titulo(act)) + '</b>.' : 'Ningún mazo en uso (se juega con un mazo hecho al azar).') + '</div>' +
			(lleno && l.length ? '<div class="mz-nota mz-lleno">' + M.textoLleno() + '</div>' : '') +
			(M.msgLista ? '<div class="mz-msg' + (M.msgMal ? ' ilegal' : '') + '">' + M.esc(M.msgLista) + '</div>' : '') +
			'<div class="mz-lista-mazos">' + h + '</div>' +
			'<div class="mz-botones">' + (M.setsHechos().length ? '<button data-acc="hechos">Mazos hechos (' + M.setsHechos().length + ')</button>' : '') + (lleno ? '' : '<button data-acc="nuevo">Nuevo mazo</button><button data-acc="importar">Importar</button>') +   // sin caja libre no se ofrece: la nota de arriba dice por qué
			(Game.AlbumUI ? '<button data-acc="album">Álbum</button>' : '') +
			(act ? '<button data-acc="quitarActivo">Dejar de usar el mazo en uso</button>' : '') + '<button data-acc="cerrar">Volver</button></div>';
	},

	/** La caja de un mazo guardado; con más de una para elegir, se puede cambiar. */
	htmlCaja: function(m) {
		var M = Game.Mazos, c = M.cajas(), img;
		if (!c.length) return '';
		img = '<img src="' + Game.Adornos.caja(m.caja, c) + '" alt="" width="76" height="76">';
		return c.length > 1 ? '<button class="mz-caja" data-acc="verCajas" data-n="' + M.esc(m.nombre) + '" aria-expanded="' + (M.cajaDe === m.nombre) + '" title="Cambiar la caja" aria-label="Cambiar la caja de ' + M.esc(m.nombre) + '">' + img + '</button>' : '<span class="mz-caja">' + img + '</span>';
	},
	/** Las cajas que se tienen, para elegir la de ese mazo. */
	htmlCajas: function(m) {
		var M = Game.Mazos, c = M.cajas(), puesta = Game.Adornos.caja(m.caja, c);
		return '<div class="mz-cajas">' + c.map(function(id) {
			var a = Game.Adornos.buscar(id), t = a ? a.nombre : 'Caja de cartón y cordel', src = 'img/aventura/cajas/' + id + '.webp';
			return '<button data-acc="ponerCaja" data-n="' + M.esc(m.nombre) + '" data-arg="' + id + '" aria-pressed="' + (src === puesta) + '" title="' + M.esc(t) + '"><img src="' + src + '" alt="' + M.esc(t) + '" width="64" height="64"></button>';
		}).join('') + (Game.Adornos.activos() ? '' : '<small>Los adornos están apagados en Opciones.</small>') + '</div>';
	},

	/** Cartas de cada elemento de un mazo: un punto de color y el número (0 = neutral, al final). */
	htmlElementos: function(ids) {
		var M = Game.Mazos, L = M.logica(), n = {}, h = "";
		ids.forEach(function(id) { var e = L.porId[id].elemento; n[e] = (n[e] || 0) + 1; });
		["FUEGO", "AGUA", "TIERRA", "RAYO", "HIELO", "VIENTO", "VENENO", "BOSQUE", "NEUTRAL"].forEach(function(e) {
			h += '<span title="' + M.ELEM_NOMBRE[e] + '"><i class="mz-pto" style="background:' + M.ELEM_COLOR[e] + '"></i>' + (n[e] || 0) + '</span>';
		});
		return '<small class="mz-elems">' + h + '</small>';
	},

	/** Los mazos hechos (uno por set): resumen y botones. */
	htmlHechos: function() {
		var M = Game.Mazos, act = M.activo(), lleno = M.lleno(), h = "";
		M.setsHechos().forEach(function(set) {
			var m = M.hecho("set:" + set), e = M.estado(m.ids), n = m.nombre;
			h += '<div class="mz-mazo' + (n === act ? ' activo' : '') + '"><div class="mz-info"><b>' + M.titulo(n) + (n === act ? ' <span class="mz-chapa">EN USO</span>' : '') + '</b>' +
				'<small>' + m.ids.length + ' cartas · ' + e.mana + ' de maná</small>' + M.htmlElementos(m.ids) + '</div>' +
				'<div class="mz-acc"><button data-acc="usar" data-n="' + n + '"' + (e.valido ? '' : ' disabled title="No es legal con las reglas actuales"') + '>Usar</button>' +
				'<button data-acc="verHecho" data-n="' + n + '">Ver</button>' +
				(lleno ? '' : '<button data-acc="copiarHecho" data-n="' + n + '">Copiar y modificar</button>') + '</div></div>';
		});
		return '<div class="mz-cab"><h2>Mazos hechos</h2><button class="mz-x" data-acc="volver" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-nota">Uno por cada set, con los 8 elementos y el mismo reparto de niveles. Úsalos tal cual o copia uno para cambiarle cartas.</div>' +
			'<div class="mz-lista-mazos">' + h + '</div><div class="mz-botones"><button data-acc="volver">Volver</button></div>';
	},

	/** Las cartas de un mazo hecho (por coste), con la vista previa; no se edita. */
	htmlHecho: function() {
		var M = Game.Mazos, ed = M.ed, L = M.logica(), n = ed.nombre, e = M.estado(ed.ids);
		var filas = ed.ids.map(function(id) { return L.porId[id]; }).sort(function(a, b) { return a.mana - b.mana || a.id - b.id; });
		return '<div class="mz-cab"><h2>' + M.titulo(n) + '</h2><button class="mz-x" data-acc="volver" title="Volver (Esc)">✕</button></div>' +
			'<div class="mz-nota">' + ed.ids.length + ' cartas · ' + e.mana + ' de maná ' + M.htmlElementos(ed.ids) + '</div>' +
			'<div class="mz-botones"><button data-acc="usar" data-n="' + n + '"' + (e.valido ? '' : ' disabled') + '>' + (M.activo() === n ? 'En uso' : 'Usar') + '</button>' +
			(M.lleno() ? '' : '<button data-acc="copiarHecho" data-n="' + n + '">Copiar y modificar</button>') + '<button data-acc="volver">Volver</button></div>' +
			'<div class="mz-ed"><div class="mz-izq">' + filas.map(function(c) { return M.htmlFila(c, "ver", false); }).join("") + '</div>' + M.htmlPrevia() + '</div>';
	},

	htmlRival: function() {
		var M = Game.Mazos, l = M.listar().filter(function(m) { return M.estado(m.ids).valido; }), h = "";
		h += '<div class="mz-mazo' + (!M.rojoLocal ? ' activo' : '') + '"><div class="mz-info"><b>Aleatorio</b><small>Uno de los mazos hechos, al azar</small></div><div class="mz-acc"><button data-acc="rival" data-n="">Elegir</button></div></div>';
		for (var i = 0; i < l.length; i++)
			h += '<div class="mz-mazo' + (M.rojoLocal === l[i].nombre ? ' activo' : '') + '"><div class="mz-info"><b>' + M.esc(l[i].nombre) + '</b><small>' + l[i].ids.length + ' cartas</small></div>' +
				'<div class="mz-acc"><button data-acc="rival" data-n="' + M.esc(l[i].nombre) + '">Elegir</button></div></div>';
		M.setsHechos().forEach(function(set) {
			var m = M.hecho("set:" + set);
			if (!M.estado(m.ids).valido) return;
			h += '<div class="mz-mazo' + (M.rojoLocal === m.nombre ? ' activo' : '') + '"><div class="mz-info"><b>' + M.titulo(m.nombre) + '</b>' + M.htmlElementos(m.ids) + '</div>' +
				'<div class="mz-acc"><button data-acc="rival" data-n="' + m.nombre + '">Elegir</button></div></div>';
		});
		return '<div class="mz-cab"><h2>Mazo del jugador ROJO</h2><button class="mz-x" data-acc="cerrar" title="Cancelar (Esc)">✕</button></div>' +
			'<div class="mz-nota">El jugador azul usa ' + (M.idsActivos() ? 'tu mazo en uso (<b>' + M.esc(M.titulo(M.activo())) + '</b>)' : 'un mazo hecho al azar') + '. Elige el del rojo:</div>' +
			'<div class="mz-lista-mazos">' + h + '</div>';
	},

	// ---------------------------------------------------------------- pantalla

	el: function(id) { return (typeof document !== "undefined" && document.getElementById) ? document.getElementById(id) : null; },

	abierto: function() { return !!Game.Mazos.vista; },

	/** Dibuja la vista actual completa. */
	pintar: function() {
		var M = Game.Mazos, el = M.el("mazos");
		if (!el || !M.vista) return;
		var h = ({editor: M.htmlEditor, rival: M.htmlRival, hechos: M.htmlHechos, hecho: M.htmlHecho, exportar: M.htmlExportar, importar: M.htmlImportar}[M.vista] || M.htmlLista)();
		el.innerHTML = '<div class="mz-panel mz-' + M.vista + '">' + h + '</div>';
		el.hidden = false;
		if (M.vista === "editor" || M.vista === "hecho") M.animarVista(); else M.detenerVista();
	},

	/** Repinta solo el catálogo y el panel del mazo (los filtros y el nombre conservan el foco). */
	pintarEditor: function() {
		var M = Game.Mazos, c = M.el("mz-cat"), m = M.el("mz-mazo");
		if (c) c.innerHTML = M.htmlCatalogo();
		if (m) m.innerHTML = M.htmlMazo();
	},

	abrir: function() {
		var M = Game.Mazos;
		if (!M.logica()) return false;
		M.vista = "lista"; M.ed = null; M.cajaDe = null;
		M.pintar();
		return true;
	},

	cerrar: function() {
		var M = Game.Mazos, el = M.el("mazos");
		M.vista = null; M.ed = null; M.msgLista = "";
		M.detenerVista();
		if (el) { el.innerHTML = ""; el.hidden = true; }
		if (Game.Titulo && Game.Titulo.marcar) Game.Titulo.marcar();
	},

	/** Antes de «Dos jugadores»: pide el mazo del rojo si hay mazos hechos o legales guardados. true = se mostró la pantalla (la partida empieza al elegir). */
	pedirRival: function() {
		var M = Game.Mazos;
		M.rojoLocal = null;
		if (!M.logica()) return false;
		var hay = M.setsHechos().length > 0 || M.listar().some(function(m) { return M.estado(m.ids).valido; });
		if (!hay) return false;
		M.vista = "rival"; M.ed = null;
		M.pintar();
		return true;
	},

	filtrosNuevos: function() {
		return {texto: "", nivel: 0, elemento: "", manaMin: null, manaMax: null, set: 0, lado: [null, null, null, null], orden: "id", dir: 1};
	},

	nuevo: function() {
		var M = Game.Mazos;
		M.ed = {nombre: M.nombreLibre("Mi mazo"), original: null, ids: [], f: M.filtrosNuevos(), pagina: 0, msg: "", sucio: false, ver: 0};
		M.vista = "editor";
		M.pintar();
	},

	editar: function(nombre) {
		var M = Game.Mazos, m = M.buscar(nombre);
		if (!m) return false;
		M.ed = {nombre: m.nombre, original: m.nombre, ids: m.ids.slice(), f: M.filtrosNuevos(), pagina: 0, msg: "", sucio: false, ver: 0};
		M.vista = "editor";
		M.pintar();
		return true;
	},

	/** Pantalla de las cartas de un mazo hecho. */
	verHecho: function(clave) {
		var M = Game.Mazos, m = M.hecho(clave);
		if (!m) return false;
		M.ed = {nombre: m.nombre, original: null, ids: m.ids, f: M.filtrosNuevos(), pagina: 0, msg: "", sucio: false, ver: 0};
		M.vista = "hecho";
		M.pintar();
		return true;
	},

	/** «Copiar y modificar»: el editor con las cartas del mazo hecho, como mazo propio aún sin guardar. */
	copiarHecho: function(clave) {
		var M = Game.Mazos, m = M.hecho(clave), mias = M.mias();
		if (!m) return false;
		M.nuevo();
		M.ed.nombre = M.nombreLibre("Mi " + M.titulo(m.nombre).toLowerCase()); M.ed.ids = mias ? m.ids.filter(function(id) { return !!mias[id]; }) : m.ids; M.ed.sucio = true;
		if (M.ed.ids.length < m.ids.length) M.ed.msg = (M.ed.ids.length ? "Solo se copiaron las " + M.ed.ids.length + " que están en tu Álbum." : "Ninguna de sus cartas está todavía en tu Álbum.");
		M.pintar();
		return true;
	},

	/** Añade una carta al mazo del editor. fisica: leída con el teléfono; quien la tiene en la mano no necesita tenerla en el Álbum. */
	anadirCarta: function(id, fisica) {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return {ok: false};
		var r = fisica ? L.anadir(ed.ids, id) : M.conMias(function() { return L.anadir(ed.ids, id); });
		ed.msg = r.ok ? "" : r.mensaje;
		if (r.ok) { ed.ids = r.ids; ed.sucio = true; }
		M.pintarEditor();
		return r;
	},

	quitarCarta: function(id) {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return;
		ed.ids = L.quitar(ed.ids, id); ed.sucio = true; ed.msg = "";
		M.pintarEditor();
	},

	hacerLegal: function(semilla) {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return null;
		var r = M.conMias(function() { return L.hacerLegal(ed.ids, semilla === undefined ? (Date.now() & 0x7fffffff) : semilla, Game); });
		ed.ids = r.ids; ed.msg = r.mensaje; ed.sucio = true;
		M.pintarEditor();
		return r;
	},

	rellenar: function(semilla) {
		var M = Game.Mazos, ed = M.ed, L = M.logica();
		if (!ed || !L) return null;
		var r = M.conMias(function() { return L.rellenarAlAzar(ed.ids, semilla, Game); });
		ed.ids = r.ids; ed.msg = r.mensaje; ed.sucio = true;
		M.pintarEditor();
		return r;
	},

	guardarEditor: function(usar) {
		var M = Game.Mazos, ed = M.ed;
		if (!ed) return {ok: false};
		if (usar && !M.estado(ed.ids).valido) { ed.msg = "Solo un mazo legal se puede usar."; M.pintarEditor(); return {ok: false, mensaje: ed.msg}; }
		var r = M.guardar(ed.nombre, ed.ids, ed.original);
		if (!r.ok) { ed.msg = r.mensaje; M.pintarEditor(); return r; }
		ed.original = r.nombre; ed.nombre = r.nombre; ed.sucio = false;
		ed.msg = "Guardado como «" + r.nombre + "»" + (M.estado(ed.ids).valido ? "." : " (borrador: aún no es legal).");
		if (usar) { M.fijarActivoNombre(r.nombre); ed.msg = "Guardado y en uso: «" + r.nombre + "»."; }
		M.pintarEditor();
		return r;
	},

	confirmar: function(texto) {
		return (typeof window !== "undefined" && typeof window.confirm === "function") ? window.confirm(texto) : true;
	},

	/** Vuelve de una vista a la anterior (Esc): del editor a la lista (pregunta si hay cambios sin guardar), de la lista al título. */
	volver: function() {
		var M = Game.Mazos;
		if (M.vista === "editor") {
			if (M.ed && M.ed.sucio && !M.confirmar("Hay cambios sin guardar: se perderán. ¿Volver a la lista?")) return false;
			M.vista = "lista"; M.ed = null; M.pintar();
			return true;
		}
		if (M.vista === "hecho") { M.vista = "hechos"; M.ed = null; M.pintar(); return true; }
		if (M.vista === "hechos" || M.vista === "exportar" || M.vista === "importar") { M.vista = "lista"; M.pintar(); return true; }
		M.cerrar();
		return true;
	},

	/** Cambia un filtro (o el nombre) del editor. */
	cambiarFiltro: function(clave, valor) {
		var M = Game.Mazos, ed = M.ed;
		if (!ed) return;
		var f = ed.f, n = parseInt(valor, 10);
		if (isNaN(n)) n = null;
		if (clave === "nombre") { ed.nombre = String(valor); ed.sucio = true; return; }
		if (clave === "texto") f.texto = String(valor);
		else if (clave === "nivel") f.nivel = n || 0;
		else if (clave === "elemento") f.elemento = String(valor);
		else if (clave === "set") f.set = n || 0;
		else if (clave === "manaMin" || clave === "manaMax") f[clave] = n;
		else if (/^v[0-3]$/.test(clave)) f.lado[+clave.charAt(1)] = n;
		else if (clave === "orden") f.orden = (valor === "mana") ? "mana" : "id";
		else if (clave === "dir") f.dir = (n === -1) ? -1 : 1;
		else return;
		ed.pagina = 0;
		M.pintarEditor();
	},

	/** Ejecuta una acción de un botón o fila (data-acc / data-arg / data-n / data-id). */
	accion: function(acc, nodo) {
		var M = Game.Mazos, arg = nodo ? nodo.getAttribute("data-arg") : null, n = nodo ? nodo.getAttribute("data-n") : null, id = nodo ? parseInt(nodo.getAttribute("data-id"), 10) : NaN;
		if (acc !== "importarTexto" && acc !== "elegirArchivo") M.msgLista = "";   // el resultado de importar se ve hasta la siguiente acción
		switch (acc) {
		case "exportar": M.porExportar = n; M.vista = "exportar"; M.pintar(); break;
		case "descargar": M.descargar(n); break;
		case "copiar": M.copiar(n); break;
		case "importar": M.vista = "importar"; M.pintar(); break;
		case "importarTexto": var campo = M.el("mz-io-texto"); M.importar(campo ? campo.value : ""); break;
		case "elegirArchivo": var fa = M.el("mz-archivo"); if (fa) { fa.value = ""; fa.click(); } break;
		case "nuevo": M.nuevo(); break;
		case "editar": M.editar(n); break;
		case "hechos": M.vista = "hechos"; M.ed = null; M.pintar(); break;
		case "verHecho": M.verHecho(n); break;
		case "copiarHecho": M.copiarHecho(n); break;
		case "ver": M.verCarta(id); break;
		case "duplicar": var du = M.duplicar(n); if (!du.ok) { M.msgLista = du.mensaje; M.msgMal = true; } M.pintar(); break;
		case "verCajas": M.cajaDe = M.cajaDe === n ? null : n; M.pintar(); break;
		case "ponerCaja": if (M.ponerCaja(n, arg) && Game.Sound && Game.Sound.play) Game.Sound.play("DECK_SAVE"); M.cajaDe = null; M.pintar(); break;
		case "borrar": if (M.confirmar("¿Borrar el mazo «" + n + "»? No se puede deshacer.")) { M.borrar(n); M.pintar(); } break;
		case "usar": var u = M.usar(n); if (!u.ok) M.avisar(u.mensaje); M.pintar(); break;
		case "quitarActivo": M.quitarActivo(); M.pintar(); break;
		case "cerrar": M.cerrar(); break;
		case "volver": M.volver(); break;
		case "rival": M.rojoLocal = n || null; M.cerrar(); Game.elegirModo("local"); break;
		case "add":
			M.verCarta(id);
			if (M.ed && M.ed.ids.indexOf(id) >= 0) M.quitarCarta(id); else M.anadirCarta(id);
			break;
		case "del": M.quitarCarta(id); break;
		case "pag": if (M.ed) { M.ed.pagina += parseInt(arg, 10) || 0; M.pintarEditor(); } break;
		case "limpiarFiltros": if (M.ed) { M.ed.f = M.filtrosNuevos(); M.ed.pagina = 0; M.pintar(); } break;
		case "hacerLegal": M.hacerLegal(); break;
		case "rellenar": M.rellenar(); break;
		case "lector": Game.LectorUI.abrir(); break;
		case "album": Game.AlbumUI.abrir(); break;   // encima de «Mazos»: al cerrarlo, el editor sigue como estaba
		case "vaciar": if (M.ed) { M.ed.ids = []; M.ed.sucio = true; M.ed.msg = ""; M.pintarEditor(); } break;
		case "guardar": M.guardarEditor(false); break;
		case "guardarUsar": M.guardarEditor(true); break;
		default: return false;
		}
		return true;
	},

	/** Lo mismo que accion, con su sonido: añadir, quitar, guardar, salir o un botón cualquiera. */
	accionConSonido: function(acc, nodo) {
		var M = Game.Mazos, n = M.ed ? M.ed.ids.length : 0, r = M.accion(acc, nodo), ahora = M.ed ? M.ed.ids.length : 0, s = "BUTTON";
		if (acc === "add" || acc === "del") s = ahora > n ? "PICK" : (ahora < n ? "DECK_REMOVE" : "INVALID");
		else if (acc === "guardar" || acc === "guardarUsar") s = (M.ed && M.ed.sucio) ? "INVALID" : "DECK_SAVE";
		else if (acc === "usar") s = "DECK_SAVE";
		else if (acc === "cerrar") s = "PANEL_CLOSE";
		if (Game.Sound && acc !== "importarTexto" && acc !== "album") Game.Sound.play(s);   // (importar y el Álbum ponen el suyo)
		return r;
	},

	/** Esc: vuelve. true si se usó la tecla. */
	tecla: function(codigo) {
		var M = Game.Mazos;
		if (!M.vista) return false;
		if (codigo === 27) { M.volver(); return true; }
		return false;
	},

	setup: function() {
		var M = Game.Mazos, el = M.el("mazos");
		if (!el || !el.addEventListener) return;
		var conAcc = function(n) {
			while (n && n !== el) { if (n.getAttribute && n.getAttribute("data-acc")) return n; n = n.parentNode; }
			return null;
		};
		el.addEventListener("click", function(e) {
			var n = conAcc(e.target);
			if (n && !n.disabled) M.accionConSonido(n.getAttribute("data-acc"), n);
		}, false);
		var conFila = function(n) {
			while (n && n !== el) { if (n.getAttribute && n.getAttribute("data-id") && n.getAttribute("data-acc")) return n; n = n.parentNode; }
			return null;
		};
		var verFila = function(e) { var f = conFila(e.target); if (f) M.verCarta(parseInt(f.getAttribute("data-id"), 10)); };
		el.addEventListener("mouseover", verFila, false);
		el.addEventListener("focusin", verFila, false);
		el.addEventListener("keydown", function(e) {   // teclado: Intro o espacio sobre una fila = añadir / quitar
			var f = (e.keyCode === 13 || e.keyCode === 32) ? conFila(e.target) : null;
			if (f && f.tagName !== "BUTTON") { e.preventDefault(); M.accionConSonido(f.getAttribute("data-acc"), f); }
			// escribiendo en un campo: jaws no debe ver la tecla (bloquea z, x, retroceso, supr, flechas e Intro en toda la página)
			var tg = e.target && e.target.tagName;
			if ((tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") && e.keyCode !== 27 && e.keyCode !== 116) e.stopPropagation();
		}, false);
		var alCambiar = function(e) {
			var t = e.target, f = t && t.getAttribute ? t.getAttribute("data-f") : null;
			if (f) M.cambiarFiltro(f, t.value);
			else if (e.type === "change" && t && t.id === "mz-archivo" && t.files && t.files[0]) M.leerArchivo(t.files[0]);
		};
		el.addEventListener("input", alCambiar, false);
		el.addEventListener("change", alCambiar, false);
		document.addEventListener("keydown", function(e) {
			if (M.vista && M.tecla(e.keyCode)) { e.preventDefault(); e.stopPropagation(); }
		}, true);
	}
};
