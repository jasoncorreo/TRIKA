"use strict";

/**
 * CONTRASEÑA DE PRUEBAS (15-dic-2026, decisión del usuario): todo el apartado «Pruebas» (partida de pruebas, estadísticas y «Bonos y combos»
 * editable) pide Game.settings.CLAVE_PRUEBAS. Solo evita que los testeadores entren sin querer: el código es público y la clave se lee en él.
 * `abierta` vale mientras se está en el menú de Pruebas; al volver al título o empezar otro modo se cierra.
 */
Game.Clave = {
	abierta: false,
	alEntrar: null,
	el: function(id) { return document.getElementById(id); },

	/** Pide la clave y, si es correcta, llama a `fn`. */
	pedir: function(fn) {
		var C = Game.Clave, d = C.el("clave"), c = C.el("clave-campo");
		if (!d || !c) return;
		C.alEntrar = fn;
		if (Game.Menu) Game.Menu.close();
		c.value = "";
		C.el("clave-error").textContent = "";
		d.hidden = false;
		c.focus();
	},
	probar: function(v) {
		var C = Game.Clave, fn = C.alEntrar;
		if (String(v) !== String(Game.settings.CLAVE_PRUEBAS)) {
			Game.Sound.play("INVALID");
			C.el("clave-error").textContent = "Contraseña incorrecta";
			if (C.el("clave-campo").select) C.el("clave-campo").select();
			return false;
		}
		C.cancelar();
		Game.Sound.play("BUTTON");
		if (fn) fn();
		return true;
	},
	cancelar: function() {
		var d = Game.Clave.el("clave");
		if (d) d.hidden = true;
		Game.Clave.alEntrar = null;
	},
	visible: function() { var d = Game.Clave.el("clave"); return !!d && d.hidden === false; },

	/** Entra en el menú «Pruebas» del título. */
	entrar: function() {
		Game.Clave.pedir(function() {
			Game.Clave.abierta = true;
			Game.recuperarBonosPropios();   // tras una lección o una partida en red las reglas en uso no son las del jugador
			Game.Titulo.irA("pruebas");
		});
	},

	setup: function() {
		var C = Game.Clave, U = Game.EstadisticasUI;
		var en = function(id, fn) { var b = C.el(id); if (b && b.addEventListener) b.addEventListener("click", fn, false); };
		en("clave-ok", function() { C.probar(C.el("clave-campo").value); });
		en("clave-no", C.cancelar);
		["clave", "estadisticas"].forEach(function(id) {   // los clics no llegan al tablero (main.js escucha en window)
			var d = C.el(id);
			if (d && d.addEventListener) ["mousedown", "mouseup", "mousemove"].forEach(function(t) { d.addEventListener(t, function(e) { e.stopPropagation(); }, false); });
		});
		if (typeof window === "undefined" || !window.addEventListener) return;
		window.addEventListener("keydown", function(e) {   // en la captura: con la clave o las estadísticas abiertas el juego no ve las teclas
			if (e.ctrlKey && e.shiftKey && e.keyCode === 72) {   // Ctrl+Mayús+H: estadísticas desde cualquier sitio
				e.preventDefault(); e.stopPropagation();
				if (!C.visible() && !U.visible()) C.pedir(U.abrir);
				return;
			}
			if (C.visible()) {
				if (e.keyCode === 13 && e.target && e.target.tagName !== "BUTTON") { e.preventDefault(); C.probar(C.el("clave-campo").value); }
				else if (e.keyCode === 27) { e.preventDefault(); C.cancelar(); }
				if (e.keyCode !== 116) e.stopPropagation();
			} else if (U.visible()) {
				if (e.keyCode === 27) { e.preventDefault(); U.atras(); }
				else if (e.keyCode === 13 && e.target && e.target.id === "es-clave") { e.preventDefault(); U.cargarCentral(e.target.value); }
				if (e.keyCode !== 116) e.stopPropagation();
			}
		}, true);
	}
};

/** Panel de ESTADÍSTICAS (Banco de pruebas → Mecánicas, menú de la partida de pruebas o Ctrl+Mayús+H): datos de Game.Estadisticas con filtros, y el detalle de cada partida. */
Game.EstadisticasUI = {
	filtro: {modo: "personas", rival: "", jugador: "", version: "", reglas: "", motivo: ""},
	orden: "usos",
	todas: false,       // tabla de cartas entera
	detalle: null,      // partida abierta
	aviso: "",
	central: null,      // partidas de todos los jugadores, ya descargadas (js/juego/central.js); solo en memoria
	fuente: "equipo",   // "equipo" = las de este navegador | "central"
	cargando: false,
	MODOS: {cpu: "Contra la CPU", local: "Dos jugadores", red: "En red", pruebas: "Pruebas"},
	RIVALES: {BALANCED: "Balanceada", OFFENSIVE: "Ofensiva", DEFENSIVE: "Defensiva", RANDOM: "Aleatoria", STRATEGIST: "Estratega", MONTECARLO: "Montecarlo", NOVATO: "Novato", INICIADO: "Iniciado", APRENDIZ: "Aprendiz", GUARDIAN: "Guardián", HECHICERO: "Hechicero", LEYENDA: "Leyenda",
		red: "Persona (en red)", persona: "Persona (mismo equipo)"},
	MOTIVOS: {vida: "Vida a 0", life: "Vida a 0", mana: "Sin maná", deck: "Mazo vacío", moves: "Sin jugadas", hand: "Mano vacía", cards: "Sin cartas", rendicion: "Rendición", nexos: "Conquista de Nexos", triada: "Tríada perfecta"},

	visible: function() { var d = document.getElementById("estadisticas"); return !!d && d.hidden === false; },
	abrir: function() {
		var U = Game.EstadisticasUI, d = document.getElementById("estadisticas");
		if (!d) return;
		if (Game.Viewer) Game.Viewer.close();
		if (Game.Menu) Game.Menu.close();
		U.detalle = null;
		U.aviso = "";
		d.hidden = false;
		Game.Sound.play("PANEL_OPEN");
		U.pintar(true);
		if (Game.Central.activo() && Game.Central.clave()) U.cargarCentral(Game.Central.clave());
	},
	cerrar: function() {
		var d = document.getElementById("estadisticas");
		if (d) { d.hidden = true; d.innerHTML = ""; }
		Game.Sound.play("PANEL_CLOSE");
	},
	atras: function() {
		var U = Game.EstadisticasUI;
		if (U.detalle) { U.detalle = null; U.pintar(true); } else U.cerrar();
	},

	// ---- textos
	num: function(v, d) { return (Number(v) || 0).toFixed(d === undefined ? 1 : d).replace(".", ","); },
	pct: function(a) { return a[1] ? Math.round(100 * a[0] / a[1]) + " %" : "—"; },
	deN: function(a) { return a[1] ? a[0] + " de " + a[1] : "sin datos"; },
	mayus: function(t) { t = String(t || "—"); return t.charAt(0).toUpperCase() + t.substring(1); },
	fecha: function(f) {
		var d = new Date(f);
		return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("es", {day: "2-digit", month: "2-digit", year: "2-digit"}) + " " + d.toLocaleTimeString("es", {hour: "2-digit", minute: "2-digit"});
	},
	ELEMENTOS: ["Neutra", "Fuego", "Agua", "Tierra", "Rayo", "Hielo", "Viento", "Veneno", "Bosque"],
	/** Datos de una carta del catálogo por su id (null si no existe). */
	carta: function(id) {
		var U = Game.EstadisticasUI;
		if (!U._cat) {
			U._cat = {};
			(Game.CARTAS || []).forEach(function(c) { U._cat[Number(c.id)] = c; });
		}
		var c = U._cat[id], e = c && c.element;
		return c ? {ranks: c.ranks, coste: Engine.manaCost(c.ranks), elemento: U.ELEMENTOS[typeof e === "string" ? Engine.ELEMENTS[e] : (e || 0)] || U.ELEMENTOS[0], nivel: Number(c.level) || 1} : null;
	},
	valores: function(id) {   // los cuatro lados: arriba, derecha, abajo, izquierda
		var c = Game.EstadisticasUI.carta(id);
		return c ? c.ranks.map(function(v) { return v === 10 ? "X" : v; }).join(" ") : "—";
	},
	bono: function(t) { return String((Game.BONUS_TEXT && Game.BONUS_TEXT[t]) || t).replace(/[¡!]/g, ""); },

	// ---- piezas
	ficha: function(nombre, valor, nota) {
		var e = Game.Viewer.esc;
		return '<div class="es-ficha"><div class="es-nom">' + e(nombre) + '</div><div class="es-val">' + e(valor) + '</div><div class="es-nota">' + e(nota || "") + '</div></div>';
	},
	/** Barras horizontales de un solo tono: filas [texto, valor, texto del valor, ayuda]. */
	barras: function(filas) {
		var e = Game.Viewer.esc, max = 0;
		if (!filas.length) return '<p class="es-vacio">Sin datos todavía</p>';
		filas.forEach(function(f) { max = Math.max(max, f[1]); });
		return '<div class="es-barras">' + filas.map(function(f) {
			return '<div class="es-fila" title="' + e(f[3] || f[0] + ": " + f[2]) + '"><span class="es-eti">' + e(f[0]) + '</span><span class="es-pista"><i style="width:' +
				(max ? 100 * f[1] / max : 0).toFixed(1) + '%"></i></span><span class="es-num">' + e(f[2]) + '</span></div>';
		}).join("") + '</div>';
	},
	/** Calor de un solo tono, de oscuro (0) a intenso (máximo). */
	tablero: function(a) {
		var max = Math.max.apply(null, a), tot = a.reduce(function(x, y) { return x + y; }, 0);
		return '<div class="es-tablero">' + a.map(function(v, i) {
			var k = max ? v / max : 0, p = tot ? Math.round(100 * v / tot) : 0;
			return '<div style="background:rgba(57,135,229,' + (0.06 + 0.74 * k).toFixed(2) + ')" title="Casilla ' + (i + 1) + ': ' + v + ' (' + p + ' %)">' + v + '</div>';
		}).join("") + '</div>';
	},
	caja: function(titulo, nota, cuerpo, ancha) {
		return '<section class="es-caja' + (ancha ? ' ancha' : '') + '"><h3>' + titulo + '</h3>' + (nota ? '<p class="es-nota">' + nota + '</p>' : '') + cuerpo + '</section>';
	},
	tabla: function(cabecera, filas) {   // celdas ya escapadas; cabecera: [texto, numérica]
		return '<div class="es-desliza"><table><tr>' + cabecera.map(function(c) { return '<th' + (c[1] ? ' class="n"' : '') + '>' + c[0] + '</th>'; }).join("") + '</tr>' + filas.map(function(f) {
			return '<tr>' + f.map(function(x, i) { return '<td' + (cabecera[i][1] ? ' class="n"' : '') + '>' + x + '</td>'; }).join("") + '</tr>';
		}).join("") + '</table></div>';
	},

	/** Los datos guardados y los que pasan el filtro (cada partida en red, una vez). */
	datos: function() {
		var U = Game.EstadisticasUI, d = U.fuente === "central" && U.central ? U.central : Game.Historial.leer(), f = {propio: d.jugador}, k;
		for (k in U.filtro) f[k] = U.filtro[k];
		return {d: d, elegidas: Game.Estadisticas.unir(Game.Estadisticas.filtrar(d.partidas, f))};
	},

	/** Apodos conocidos de cada jugador (el último que usó): código → apodo. */
	apodos: function(d) {
		var o = {}, rec = {};
		d.partidas.forEach(function(p) {
			var k = "_" + (p.jugador || d.jugador);
			if (p.apodo && (!rec[k] || p.fecha > rec[k])) { rec[k] = p.fecha; o[k] = p.apodo; }
		});
		return o;
	},

	/** De quién son los datos que se ven, y cómo pedir los de todos. */
	origen: function(todos) {
		var U = Game.EstadisticasUI, C = Game.Central, faltan = C.activo() ? C.pendientes(C.crudo()).length : 0, h = '<div class="es-origen"><span>';
		if (!C.activo()) return "";
		h += (todos ? "Datos de todos los jugadores" : "Datos de este equipo" + (faltan ? " (" + faltan + (faltan === 1 ? " partida" : " partidas") + " sin enviar todavía)" : "")) + '</span>';
		if (U.cargando) return h + '</div>';
		if (todos) return h + '<button data-es="recargar">Actualizar</button><button data-es="equipo">Ver los de este equipo</button><button data-es="olvidar">Olvidar la clave</button></div>';
		if (U.central) return h + '<button data-es="todos">Ver los de todos los jugadores</button></div>';
		if (C.clave()) return h + '<button data-es="recargar">Ver los de todos los jugadores</button><button data-es="olvidar">Olvidar la clave</button></div>';
		return h + '<label>Clave de lectura <input type="password" id="es-clave" autocomplete="off" maxlength="40"></label><button data-es="cargar">Ver los de todos los jugadores</button></div>';
	},
	ERRORES: {clave: "La clave de lectura no es correcta.", ocupado: "La hoja está ocupada. Prueba de nuevo en un momento.", tiempo: "La hoja tardó demasiado en responder. Prueba de nuevo."},
	cargarCentral: function(clave) {
		var U = Game.EstadisticasUI, C = Game.Central;
		clave = String(clave || "").replace(/\s/g, "");
		if (U.cargando) return;
		if (!clave) { U.aviso = "Escribe la clave de lectura."; U.pintar(); return; }
		U.cargando = true;
		U.aviso = "Descargando las partidas…";
		U.pintar();
		C.leer(clave, function(n, total) {
			U.aviso = "Descargando las partidas: " + n + " de " + total + "…";
			if (U.visible() && !U.detalle) U.pintar();
		}).then(function(d) {
			C.fijarClave(clave);
			U.central = d;
			U.fuente = "central";
			U.filtro.jugador = U.filtro.rival = U.filtro.version = "";   // las listas son otras
			U.aviso = "";
		}, function(e) {
			if (e && e.message === "clave") C.fijarClave("");
			U.aviso = U.ERRORES[e && e.message] || "No se pudieron descargar las partidas. Revisa la conexión y prueba de nuevo.";
		}).then(function() {
			U.cargando = false;
			if (U.visible()) U.pintar();
		});
	},

	/** Las medidas de equilibrio que pidió el usuario, con lo que vigila cada una. */
	medidas: function(r) {
		var U = Game.EstadisticasUI, S = Game.Estadisticas, e = Game.Viewer.esc, b = r.mejor, t = r.turnosPersona;
		var rango = function(a) { var i = S.intervalo(a[0], a[1]); return U.deN(a) + (a[1] ? "; entre " + Math.round(i[0]) + " y " + Math.round(i[1]) + " %" : ""); };
		var filas = [
			["Maná al terminar el turno", r.manaFin.length ? U.num(S.media(r.manaFin)) : "—", "media de " + r.manaFin.length + " turnos", "Que sobren recursos"],
			["Turnos con sacrificio", U.pct([r.conSacrificio, t]), U.deN([r.conSacrificio, t]), "Que sacrificar deje de hacer falta"],
			["Turnos con Exhumar", U.pct([r.conExhumar, t]), "lo usa alguna vez el " + U.pct([r.ladosExhuman, r.lados]) + " de las personas", "Que Exhumar sobre o domine"],
			["Mayor bonificación en una jugada", b ? b.valor + " de maná" : "—", b ? Object.keys(b.bonos).filter(function(k) { return k !== "PRIMER_GOLPE" && k !== "RETORNO"; }).map(U.bono).join(" + ") + "; lo normal son " + U.num(S.mediana(r.sumas), 0) : "ninguna", "Combinaciones desproporcionadas"],
			["Gana tras activar Resiliencia", U.pct(r.resiliencia), rango(r.resiliencia), "Remontadas excesivas o escasas"],
			["Gana tras ir " + S.DETRAS + " o más de vida por detrás", U.pct(r.detras), rango(r.detras), "Lo mismo, con o sin Resiliencia"],
			["Turnos que encadenan otra línea", U.pct([r.seguidas, t]), U.deN([r.seguidas, t]), "Bola de nieve por Racha"],
			["Gana quien encadena 2 líneas o más", U.pct(r.rachaGana), rango(r.rachaGana), "Lo mismo: cuánto decide"],
			["Gana quien empieza", U.pct(r.inicia), rango(r.inicia), "Ventaja de apertura"]];
		return '<div class="es-medidas">' + U.tabla([["Medida"], ["Resultado", 1], ["Detalle"], ["Qué detecta"]], filas.map(function(f) { return f.map(function(x) { return e(x); }); })) + '</div>' +
			(b ? '<button data-ver="' + e(Game.Historial.clave(b.partida, U.datos().d.jugador)) + '">Ver la partida de la mayor bonificación</button>' : '');
	},

	cabecera: function(d) {
		var U = Game.EstadisticasUI, e = Game.Viewer.esc, apodos = U.apodos(d), todos = d === U.central;
		var op = function(campo, nombre, lista) {
			return '<label>' + nombre + ' <select data-filtro="' + campo + '">' + lista.map(function(l) {
				return '<option value="' + e(l[0]) + '"' + (U.filtro[campo] === l[0] ? ' selected' : '') + '>' + e(l[1]) + '</option>';
			}).join("") + '</select></label>';
		};
		var lista = function(todos, valor, texto) {
			var v = {};
			d.partidas.forEach(function(p) { v["_" + valor(p)] = 1; });
			return [["", todos]].concat(Object.keys(v).sort().map(function(k) { k = k.substring(1); return [k, texto(k)]; }));
		};
		return '<header class="es-cab"><h2>Estadísticas de las pruebas</h2><div class="es-acc">' + (todos ? '<button data-es="guardar">Descargar todo</button>' :
			'<button data-es="importar">Añadir archivos…</button><button data-es="guardar">Guardar archivo</button><button data-es="borrar">Borrar datos</button>') + '<button data-es="cerrar" title="Cerrar (Esc)">Cerrar</button></div><input type="file" id="es-archivos" accept=".json,application/json" multiple hidden></header>' + U.origen(todos) +
			'<div class="es-filtros">' + op("modo", "Modo", [["personas", "Todos menos Pruebas"], ["", "Todos"], ["cpu", "Contra la CPU"], ["red", "En red"], ["local", "Dos jugadores"], ["pruebas", "Pruebas"]]) +
			op("rival", "Rival", lista("Todos", function(p) { return p.rival; }, function(v) { return U.RIVALES[v] || v; })) +
			op("jugador", "Jugador", lista("Todos", function(p) { return p.jugador || d.jugador; }, function(v) { return v + (apodos["_" + v] ? " · " + apodos["_" + v] : "") + (v === d.jugador ? " (este equipo)" : ""); })) +
			op("version", "Versión", lista("Todas", function(p) { return p.version; }, String)) +
			op("reglas", "Reglas", [["", "Todas"], ["defecto", "Por defecto"], ["cambiadas", "Cambiadas"]]) +
			op("motivo", "Final", [["", "Todos"], ["alternativa", "Nexos o Tríada"], ["nexos", "Conquista de Nexos"], ["triada", "Tríada perfecta"], ["vida", "Vida a 0"]]) + '</div><p class="es-nota">Las partidas contra Novato se juegan sin elementos: no cuentan aquí, salvo que elijas ese rival o «Cambiadas».</p>';
	},

	html: function() {
		var U = Game.EstadisticasUI, S = Game.Estadisticas, H = Game.Historial, e = Game.Viewer.esc, x = U.datos(), d = x.d, r = S.calcular(x.elegidas, U.carta, !!U.filtro.jugador), uso = d === U.central ? 0 : H.uso(d);
		var aviso = function(t) { return '<p class="es-aviso">' + e(t) + '</p>'; };
		var h = U.cabecera(d) + (U.aviso ? aviso(U.aviso) : "");
		if (uso >= H.AVISO) h += aviso("Queda poco espacio (" + Math.round(100 * uso) + " % usado): guarda el archivo y borra los datos. Si se llena, se borran solas las partidas más antiguas.");
		if (d.perdidas) h += aviso("Por falta de espacio se borraron " + Number(d.perdidas) + " partidas antiguas.");
		if (!r.n) return h + '<p class="es-vacio grande">' + (d.partidas.length ? "Ninguna partida con estos filtros" : "Aún no hay partidas terminadas") + '</p>' + U.pie();
		if (r.n < S.MINIMO) h += aviso("Solo " + r.n + (r.n === 1 ? " partida" : " partidas") + ": los porcentajes son orientativos. Hacen falta al menos " + S.MINIMO + ", y unas 200 para comparar con precisión.");

		var iv = S.intervalo(r.inicia[0], r.inicia[1]), media = function(v) { return U.num(v / r.lados); };
		h += '<div class="es-fichas">' +
			U.ficha("Partidas terminadas", r.n, (r.empates ? r.empates + " empates" : "") + (r.empates && r.ayuda ? " · " : "") + (r.ayuda ? r.ayuda + " con F1, no cuentan" : "")) +
			U.ficha("Gana quien empieza", U.pct(r.inicia), "entre " + Math.round(iv[0]) + " y " + Math.round(iv[1]) + " % (95 % de confianza)") +
			U.ficha("La persona gana a la CPU", U.pct(r.cpu.total), U.deN(r.cpu.total)) +
			U.ficha("Duración", U.num(S.mediana(r.minutos)) + " min", "mediana; media " + U.num(S.media(r.minutos)) + " min. " + U.num(S.mediana(r.turnos), 0) + " turnos entre los dos") +
			U.ficha("Tiempo por jugada", r.ms.length ? U.num(S.mediana(r.ms) / 1000) + " s" : "—", "mediana") + '</div><div class="es-rejilla">';

		h += U.caja("Medidas de equilibrio", "Solo cuentan las personas, no la CPU.", U.medidas(r), true);
		h += U.caja("Duración y apertura por modo", "Minutos por partida: mediana y media. La media sube si alguien deja la partida abierta.", U.tabla([["Modo"], ["Partidas", 1], ["Mediana", 1], ["Media", 1], ["Turnos", 1], ["Gana quien empieza", 1]], Object.keys(r.modos).map(function(k) {
			var m = r.modos[k];
			return [e(U.MODOS[k] || k), m.minutos.length, U.num(S.mediana(m.minutos)), U.num(S.media(m.minutos)), U.num(S.mediana(m.turnos), 0), '<span title="' + U.deN(m.inicia) + '">' + U.pct(m.inicia) + '</span>'];
		})), true);
		h += U.caja("Maná según el turno", "Media con la que cada persona acaba su turno 1, 2, 3…", U.barras(r.manaTurno.slice(0, 20).map(function(a, i) {
			var v = S.media(a || []);
			return ["Turno " + (i + 1), Math.max(0, v), U.num(v), "Turno " + (i + 1) + ": " + U.num(v) + " de maná (" + (a || []).length + " turnos)"];
		})));
		h += U.caja("Líneas en turnos seguidos", "La cadena más larga de cada persona en la partida", U.barras(Object.keys(r.rachas).sort(function(a, b) { return a - b; }).map(function(k) {
			return [k === "0" ? "Sin líneas" : (k === "1" ? "Sin cadena" : k + " seguidos"), r.rachas[k], U.pct([r.rachas[k], r.lados]), r.rachas[k] + " de " + r.lados];
		})));

		// resultados
		h += U.caja("Victorias contra la CPU", "", U.tabla([["Caso"], ["Gana", 1], ["Partidas", 1]], [["Empezando", r.cpu.iniciando], ["Respondiendo", r.cpu.respondiendo]].concat(
			Object.keys(r.cpu.rival).map(function(k) { return ["Contra " + (U.RIVALES[k] || k), r.cpu.rival[k]]; })).map(function(f) { return [e(f[0]), U.pct(f[1]), f[1][1]]; })));
		h += U.caja("Cómo terminan", "", U.barras(Object.keys(r.motivos).sort(function(a, b) { return r.motivos[b] - r.motivos[a]; }).map(function(k) {
			return [U.MOTIVOS[k] || k, r.motivos[k], r.motivos[k] + " (" + Math.round(100 * r.motivos[k] / r.n) + " %)"];
		})));
		h += U.caja("Media por persona y partida", "", U.tabla([["Qué"], ["Media", 1]], [["Cartas colocadas", media(r.jugadas)], ["Capturas", media(r.capturas)], ["Líneas", media(r.lineas)],
			["Daño con líneas", media(r.danio)], ["Maná de bonos", media(r.manaBonos)], ["Cartas sacrificadas", media(r.sacrificios)], ["Cartas exhumadas", media(r.exhumados)],
			["Oferta en la subasta", r.ofertas.length ? U.num(r.ofertas.reduce(function(a, b) { return a + b; }, 0) / r.ofertas.length) : "—"]]));

		// bonos
		var bonos = Object.keys(r.bonos).map(function(k) { return r.bonos[k]; }).sort(function(a, b) { return b.veces - a.veces; });
		h += U.caja("Bonos y multiplicadores", U.pct([r.conBono, r.jugadas]) + " de las jugadas dieron alguno. «Gana si sale»: victorias de quien lo consiguió en esa partida.", bonos.length ?
			U.tabla([["Bono"], ["Veces", 1], ["Por partida", 1], ["Total dado", 1], ["Gana si sale", 1]], bonos.map(function(b) {
				return [e(U.bono(b.tipo)), b.veces, U.num(b.veces / r.n), b.valor + (b.tipo === "PRIMER_GOLPE" ? " de daño" : b.tipo === "RETORNO" ? " cartas" : " de maná"), '<span title="' + U.deN([b.gana, b.lados]) + '">' + U.pct([b.gana, b.lados]) + '</span>'];
			})) : U.barras([]), true);
		h += U.caja("Bonos que salen juntos", "En la misma jugada; los 10 más frecuentes", U.barras(Object.keys(r.combos).sort(function(a, b) { return r.combos[b] - r.combos[a]; }).slice(0, 10).map(function(k) {
			return [k.split("+").map(U.bono).join(" + "), r.combos[k], String(r.combos[k])];
		})));

		// tablero y tipo de cartas
		h += U.caja("Casillas más usadas", "Cartas colocadas en cada casilla", U.tablero(r.casillas));
		h += U.caja("Primera carta", "Dónde coloca cada persona su primera carta", U.tablero(r.primera));
		var reparto = function(o, texto, orden) {
			return U.barras(Object.keys(o).sort(orden).map(function(k) { return [texto(k), o[k], U.pct([o[k], r.jugadas]), texto(k) + ": " + o[k] + " cartas"]; }));
		}, numerico = function(a, b) { return a - b; };
		h += U.caja("Coste", "Cartas colocadas según su maná", reparto(r.coste, String, numerico));
		h += U.caja("Elemento", "Cartas colocadas", reparto(r.elemento, String, function(a, b) { return r.elemento[b] - r.elemento[a]; }));
		h += U.caja("Nivel", "Cartas colocadas", reparto(r.nivel, function(k) { return "Nivel " + k; }, numerico));

		// cartas
		var cs = Object.keys(r.cartas).map(function(k) { return r.cartas[k]; }), valor = function(c) { return U.orden === "gana" ? (c.lados ? c.gana / c.lados : -1) : c[U.orden]; };
		cs.sort(function(a, b) { return valor(b) - valor(a) || b.usos - a.usos || a.id - b.id; });
		var cols = [["usos", "Colocada"], ["gana", "Gana si se usa"], ["cap", "Capturas"], ["dan", "Daño"], ["mana", "Maná de bonos"], ["sac", "Sacrificada"], ["exh", "Exhumada"]];
		h += U.caja("Cartas usadas", cs.length + (cs.length === 1 ? " carta" : " cartas distintas") + ". Valores: arriba, derecha, abajo, izquierda. Pulsa una columna para ordenar.",
			U.tabla([["Carta"], ["Valores"], ["Elemento"], ["Nivel", 1], ["Coste", 1]].concat(cols.map(function(c) {
				return ['<button data-orden="' + c[0] + '"' + (U.orden === c[0] ? ' class="sel"' : '') + '>' + c[1] + (U.orden === c[0] ? ' ▾' : '') + '</button>', 1];
			})), cs.slice(0, U.todas ? cs.length : 25).map(function(c) {
				var k = U.carta(c.id) || {elemento: "—", nivel: "—", coste: "—"};
				return [c.id, '<span class="es-valores">' + U.valores(c.id) + '</span>', e(k.elemento), k.nivel, k.coste].concat(cols.map(function(q) {
					return q[0] === "gana" ? '<span title="' + U.deN([c.gana, c.lados]) + '">' + U.pct([c.gana, c.lados]) + '</span>' : c[q[0]];
				}));
			})) + (cs.length > 25 ? '<button data-es="todas">' + (U.todas ? "Ver solo 25" : "Ver las " + cs.length) + '</button>' : ''), true);

		// partidas
		h += U.caja("Partidas", "Las 50 más recientes. «Ver» enseña la partida jugada a jugada.",
			U.tabla([["Fecha"], ["Modo"], ["Rival"], ["Jugador"], ["Empieza"], ["Gana"], ["Final"], ["Turnos", 1], [""]], r.partidas.slice().sort(function(a, b) { return a.fecha < b.fecha ? 1 : -1; }).slice(0, 50).map(function(p) {
				return [e(U.fecha(p.fecha)), e(U.MODOS[p.modo] || p.modo), e(U.RIVALES[p.rival] || p.rival), e((p.jugador || d.jugador) + (p.apodo ? " · " + p.apodo : "")), e(U.mayus(p.inicia)), e(U.mayus(p.gana)), e(U.MOTIVOS[p.motivo] || p.motivo),
					Number(p.turnos), '<button data-ver="' + e(H.clave(p, d.jugador)) + '">Ver</button>'];
			})), true);
		return h + '</div>' + U.pie();
	},

	pie: function() {
		return '<p class="es-pie">Solo cuentan las partidas que terminan con un ganador, en empate o por rendición. Las abandonadas, reiniciadas o con la conexión caída no se guardan. ' +
			(Game.Central.activo() ? 'Cada partida se envía sola a la hoja central, sin el apodo.' : '«Añadir archivos» suma los que guardaron otras personas, sin repetir partidas.') + '</p>';
	},

	/** Una partida, jugada a jugada. */
	detalleHtml: function(p) {
		var U = Game.EstadisticasUI, e = Game.Viewer.esc, quien = {humano: "Persona", ia: "CPU", f1: "F1"}, hecho = {coloca: "Coloca", sacrifica: "Sacrifica", exhuma: "Exhuma", "se rinde": "Se rinde"};
		var s = p.subasta, cambios = Object.keys(p.reglas || {}), set = function(l) { return (l && l.set) ? "set " + l.set : (l && l.propio ? "mazo propio" : "aleatorio"); };
		var nombre = function(c) { return (p.local === c ? p.apodo : p.apodoRival) || U.mayus(c); };
		var par = function(a) { return !a || a[0] === undefined ? "—" : Number(a[0]) + " / " + Number(a[1]); };
		return '<header class="es-cab"><h2>Partida del ' + e(U.fecha(p.fecha)) + '</h2><div class="es-acc"><button data-es="atras">Volver</button></div></header><div class="es-fichas">' +
			U.ficha("Gana", U.mayus(p.gana), U.MOTIVOS[p.motivo] || p.motivo) +
			U.ficha("Empieza", U.mayus(p.inicia), s ? "Subasta: azul " + s.azul + ", rojo " + s.rojo + (s.empate ? " (empate, sorteo)" : "") : "Sin subasta") +
			U.ficha("Duración", U.num(p.segundos / 60) + " min", p.turnos + " turnos entre los dos") + U.ficha("Modo", U.MODOS[p.modo] || p.modo, p.modo === "red" && (p.apodo || p.apodoRival) ? nombre("azul") + " contra " + nombre("rojo") : "Rival: " + (U.RIVALES[p.rival] || p.rival)) + '</div>' +
			'<p class="es-nota">Versión ' + e(p.version) + ' · semilla ' + Number(p.semilla) + ' · azul: ' + e(set(p.azul)) + ' · rojo: ' + e(set(p.rojo)) + ' · reglas ' +
			(cambios.length ? "cambiadas: " + e(cambios.map(function(k) { return k + " = " + p.reglas[k]; }).join(", ")) : "por defecto") + '</p>' +
			U.tabla([["N.º", 1], ["Jugador"], ["Quién"], ["Acción"], ["Carta"], ["Casilla", 1], ["Capturas", 1], ["Daño", 1], ["Bonos"], ["Vida azul / rojo", 1], ["Maná azul / rojo", 1], ["Tiempo", 1]], p.jugadas.map(function(x, i) {
				return [i + 1, e(U.mayus(x.j)), e(quien[x.por] || x.por), e(hecho[x.a] || x.a), x.c === undefined ? "—" : Number(x.c) + ' <span class="es-valores">(' + U.valores(x.c) + ')</span>', x.p === undefined ? "" : Number(x.p) + 1,
					Number(x.cap) || "", Number(x.dan) || "", e(Object.keys(x.bon || {}).map(function(t) { return U.bono(t) + " +" + x.bon[t]; }).join(", ")), par(x.v), par(x.m), U.num(x.ms / 1000) + " s"];
			}));
	},

	pintar: function(arriba) {
		var U = Game.EstadisticasUI, d = document.getElementById("estadisticas"), y;
		if (!d) return;
		y = arriba ? 0 : d.scrollTop;
		d.innerHTML = '<div class="es-hoja">' + (U.detalle ? U.detalleHtml(U.detalle) : U.html()) + '</div>';
		d.scrollTop = y;
	},

	/** Suma a este navegador las partidas de los archivos elegidos. */
	importar: function(archivos) {
		var U = Game.EstadisticasUI, faltan = archivos.length, textos = [];
		Array.prototype.forEach.call(archivos, function(a) {
			var l = new FileReader();
			l.onloadend = function() {
				textos.push(typeof l.result === "string" ? l.result : "");
				if (--faltan) return;
				U.aviso = U.sumar(textos);
				U.pintar(true);
			};
			l.readAsText(a);
		});
	},
	sumar: function(textos) {
		var malos = 0, r = {nuevas: 0, repetidas: 0, descartadas: 0}, guardado = true;
		textos.forEach(function(t) {
			var d = null, q = null;
			try { d = JSON.parse(t); } catch (e) { /* no es JSON */ }
			if (d && Array.isArray(d.partidas)) q = Game.Historial.importar(d);
			if (!q) { malos++; return; }
			r.nuevas += q.nuevas; r.repetidas += q.repetidas; r.descartadas += q.descartadas;
			guardado = guardado && q.guardado;
		});
		return "Partidas añadidas: " + r.nuevas + (r.repetidas ? " · ya estaban: " + r.repetidas : "") + (r.descartadas ? " · sin terminar o dañadas: " + r.descartadas : "") +
			(malos ? " · archivos no válidos: " + malos : "") + (guardado ? "" : " · no se pudieron guardar en este navegador");
	},

	accion: function(b) {
		var U = Game.EstadisticasUI, a = b.getAttribute("data-es"), o = b.getAttribute("data-orden"), v = b.getAttribute("data-ver"), d;
		if (o) { U.orden = o; U.pintar(); }
		else if (v) {
			d = U.datos();
			U.detalle = d.elegidas.filter(function(p) { return Game.Historial.clave(p, d.d.jugador) === v; })[0] || null;
			U.pintar(true);
		}
		else if (a === "cerrar") U.cerrar();
		else if (a === "atras") U.atras();
		else if (a === "todas") { U.todas = !U.todas; U.pintar(); }
		else if (a === "guardar") Game.Historial.guardarArchivo(U.fuente === "central" ? U.central : null);
		else if (a === "cargar") U.cargarCentral(document.getElementById("es-clave").value);
		else if (a === "recargar") U.cargarCentral(Game.Central.clave());
		else if (a === "equipo" || a === "todos" || a === "olvidar") {
			if (a === "olvidar") { Game.Central.fijarClave(""); U.central = null; }
			U.fuente = a === "todos" ? "central" : "equipo";
			U.filtro.jugador = U.filtro.rival = U.filtro.version = "";
			U.aviso = "";
			U.pintar(true);
		}
		else if (a === "importar") document.getElementById("es-archivos").click();
		else if (a === "borrar" && window.confirm("¿Borrar todas las partidas guardadas en este navegador? No se puede deshacer: guarda antes el archivo si lo necesitas.")) {
			Game.Historial.borrar();
			U.aviso = "";
			U.pintar(true);
		}
	},

	setup: function() {
		var U = Game.EstadisticasUI, d = document.getElementById("estadisticas");
		if (!d || !d.addEventListener) return;
		d.addEventListener("click", function(e) {
			var n = e.target;
			while (n && n !== d && n.tagName !== "BUTTON") n = n.parentNode;
			if (n && n !== d) U.accion(n);
		}, false);
		d.addEventListener("change", function(e) {
			var c = e.target.getAttribute("data-filtro");
			if (c) { U.filtro[c] = e.target.value; U.pintar(); }
			else if (e.target.id === "es-archivos") U.importar(e.target.files);
		}, false);
	}
};
