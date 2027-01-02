"use strict";

/* LÓGICA PURA del creador de mazos de TRIKA. La comparten la herramienta tools/creadores/creador_mazos.html y la pantalla «Mazos»
 * del juego (js/interfaz/mazos.js). Sin DOM: funciona igual en el navegador (queda como global `CreadorMazos`) y en Node
 * (`require('../js/motor/mazos_logica.js')`, ver test/prueba_creador.js). Movida desde tools/creadores/ el 11-dic-2026.
 *
 * Uso:   var C = CreadorMazos.crear(Engine, Game.CARTAS);
 *        C.validar(ids) · C.anadir(ids, id) · C.quitar(ids, id) · C.rellenarAlAzar(ids, semilla) · C.estadisticas(ids)
 *        C.filtrar(criterios) · C.exportar(ids, 1|2) · C.importar(texto)
 * Un mazo es una lista de ids del catálogo (puede traer repetidas si se importó así: se avisa, no se oculta).
 * Reglas (las del motor): sin cartas repetidas, maná total <= Engine.DEFAULT_RULES.MAX_DECK_MANA (300; es un máximo, no una cantidad exacta)
 * y al menos Engine.DEFAULT_RULES.MIN_DECK_CARDS (33) cartas (21-dic-2026);
 * con opciones.disponible(id) (el juego: Game.cartaDisponible) solo se ofrecen, añaden, rellenan y son legales esas cartas;
 * maná de una carta = Engine.manaCost = floor(suma de sus 4 valores / 4); el relleno usa Engine.randomDeck.
 */
(function(raiz, fabrica) {
	if (typeof module === "object" && module.exports) module.exports = fabrica();
	else raiz.CreadorMazos = fabrica();
})(typeof self !== "undefined" ? self : this, function() {

	var NOMBRES_MAZO = {1: "Mazo 1: jugador AZUL (tú, lado derecho)", 2: "Mazo 2: jugador ROJO (rival, lado izquierdo)"};

	function crear(Engine, catalogo, opciones) {
		opciones = opciones || {};
		var maxMana = opciones.maxMana || (Engine.DEFAULT_RULES && Engine.DEFAULT_RULES.MAX_DECK_MANA) || 300;
		var existe = opciones.disponible || function() { return true; }, solo = null;
		function disponible(id) { return existe(id) && (!solo || !!solo[id]); }
		/** Hace f() como si solo existieran las cartas de `set` ({id: true}; null = todas): un mazo propio sale del Álbum (Yei, 1-ene-2027). */
		function con(set, f) { var antes = solo; solo = set || null; try { return f(); } finally { solo = antes; } }
		var elementos = Object.keys(Engine.ELEMENTS);   // NEUTRAL, FUEGO, AGUA...
		/** Mínimo de cartas de un mazo legal con esas reglas (por defecto las del motor: MIN_DECK_CARDS, 33). */
		function minimoDe(reglas) {
			var v = (reglas && reglas.MIN_DECK_CARDS !== undefined) ? reglas.MIN_DECK_CARDS : (Engine.DEFAULT_RULES && Engine.DEFAULT_RULES.MIN_DECK_CARDS);
			return v >= 0 ? v : 33;
		}

		/** Minúsculas y sin acentos (la búsqueda por nombre no distingue). */
		function normalizar(t) {
			t = String(t === undefined || t === null ? "" : t).toLowerCase();
			return (typeof t.normalize === "function") ? t.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : t;
		}

		// catálogo enriquecido (una vez): maná, suma, nivel y elemento
		var cartas = [], porId = {};
		for (var i = 0; i < catalogo.length; i++) {
			var c = catalogo[i], suma = 0;
			for (var k = 0; k < c.ranks.length; k++) suma += Number(c.ranks[k]) || 0;
			var e = {
				id: c.id, nombre: c.name || ("Carta " + c.id), v: c.ranks, suma: suma, mana: Engine.manaCost(c.ranks),
				nivel: c.level || 1, set: c.set | 0, rareza: c.rarity | 0, elemento: (typeof c.element === "string" && c.element) ? c.element : "NEUTRAL",
				datos: c,
				buscar: (c.id + " " + (c.name || "Carta " + c.id)).toLowerCase(), nombreNorm: normalizar(c.name || ("Carta " + c.id)), idTexto: String(c.id)
			};
			cartas.push(e); porId[c.id] = e;
		}

		function manaDe(id) { return porId[id] ? porId[id].mana : 0; }

		/** Estado de un mazo frente a las reglas. */
		function validar(ids) {
			var vistos = {}, repetidas = [], desconocidas = [], mana = 0;
			for (var i = 0; i < ids.length; i++) {
				var id = ids[i];
				if (!porId[id]) { desconocidas.push(id); continue; }
				if (vistos[id]) { if (vistos[id] === 1) repetidas.push(id); vistos[id]++; }
				else vistos[id] = 1;
				mana += porId[id].mana;
			}
			var excede = mana > maxMana, mensajes = [];
			if (repetidas.length) mensajes.push("Cartas repetidas: " + repetidas.join(", ") + " (el mazo no admite repetidas).");
			if (excede) mensajes.push("El maná total (" + mana + ") supera el máximo de " + maxMana + " por " + (mana - maxMana) + ".");
			if (desconocidas.length) mensajes.push("Ids que no están en el catálogo: " + desconocidas.join(", ") + ".");
			return {cartas: ids.length, mana: mana, maxMana: maxMana, restante: maxMana - mana, minimo: minimoDe(), faltan: Math.max(0, minimoDe() - ids.length), repetidas: repetidas,
				desconocidas: desconocidas, excede: excede, valido: !repetidas.length && !excede && !desconocidas.length, mensajes: mensajes};
		}

		/**
		 * Legalidad para JUGAR (la misma que aplica el motor al empezar: Engine.validateDeck con las reglas dadas: maná <= máximo, sin
		 * repetidas y mínimo de cartas, MIN_DECK_CARDS) más los ids que no existen. `errores` son los motivos exactos del motor.
		 * @return {{valido: boolean, errores: string[], cartas: number, mana: number, maxMana: number}}
		 */
		function legalidad(ids, reglas) {
			var desconocidas = ids.filter(function(id) { return !porId[id]; });
			var datos = ids.filter(function(id) { return !!porId[id]; }).map(function(id) { return porId[id].datos; });
			var v = Engine.validateDeck(datos, reglas || Engine.DEFAULT_RULES), errores = v.errors.slice();
			if (desconocidas.length) errores.push("ids que no existen en el catálogo: " + desconocidas.join(", "));
			var cerradas = ids.filter(function(id) { return !!porId[id] && !disponible(id); });
			if (cerradas.length) errores.push(cerradas.length + (cerradas.length === 1 ? " carta aún no disponible" : " cartas aún no disponibles") + " (sin criatura o sin ilustración): " +
				cerradas.slice(0, 6).join(", ") + (cerradas.length > 6 ? "…" : ""));
			return {valido: !errores.length, errores: errores, cartas: ids.length, mana: v.mana, maxMana: v.maxMana, minimo: minimoDe(reglas)};
		}

		/** «Hacer legal»: legalizar y, si quedan menos cartas que el mínimo (MIN_DECK_CARDS, 33), rellenar al azar sin pasar de 300 de maná. @return {{ids, mensaje}} */
		function hacerLegal(ids, semilla, reglas) {
			var l = legalizar(ids), msg = l.mensaje, r = l.ids;
			if (!legalidad(r, reglas).valido) {
				var f = rellenarAlAzar(r, semilla, reglas);
				r = f.ids; msg += " " + f.mensaje;
			}
			return {ids: r, mensaje: msg};
		}

		/** ¿Se puede añadir la carta? {ok, razon: "repetida"|"excede"|"desconocida"|"noDisponible", mensaje} */
		function puedeAnadir(ids, id) {
			var c = porId[id];
			if (!c) return {ok: false, razon: "desconocida", mensaje: "La carta " + id + " no existe en el catálogo."};
			if (!existe(id)) return {ok: false, razon: "noDisponible", mensaje: "La carta " + id + " aún no está disponible: todavía no tiene criatura."};
			if (!disponible(id)) return {ok: false, razon: "album", mensaje: "La carta " + id + " no está en tu Álbum: los mazos salen de las cartas que tienes."};
			if (ids.indexOf(id) >= 0) return {ok: false, razon: "repetida", mensaje: "La carta " + id + " ya está en el mazo: no se admiten repetidas."};
			var mana = validar(ids).mana;
			if (mana + c.mana > maxMana)
				return {ok: false, razon: "excede", mensaje: "No cabe: la carta " + id + " cuesta " + c.mana + " y solo quedan " + (maxMana - mana) + " de " + maxMana + " de maná."};
			return {ok: true};
		}

		/** Devuelve {ok, ids (nuevo array), razon, mensaje}; si no se puede añadir, ids es el mismo mazo. */
		function anadir(ids, id) {
			var p = puedeAnadir(ids, id);
			if (!p.ok) return {ok: false, ids: ids, razon: p.razon, mensaje: p.mensaje};
			return {ok: true, ids: ids.concat([id])};
		}

		/** Quita UNA aparición del id. */
		function quitar(ids, id) {
			var p = ids.indexOf(id);
			if (p < 0) return ids;
			var r = ids.slice(); r.splice(p, 1);
			return r;
		}

		function quitarRepetidas(ids) {
			var vistos = {}, r = [];
			for (var i = 0; i < ids.length; i++)
				if (!vistos[ids[i]]) { vistos[ids[i]] = true; r.push(ids[i]); }
			return r;
		}

		/**
		 * Hace legal un mazo: quita los ids desconocidos, las cartas no disponibles (o fuera del Álbum, dentro de `con`) y las repetidas y, si aún pasa del maná máximo, quita las últimas
		 * cartas añadidas hasta que quepa. @return {{ids: number[], quitadas: number, mensaje: string}}
		 */
		function legalizar(ids) {
			var r = quitarRepetidas(ids.filter(function(id) { return !!porId[id] && disponible(id); }));
			var mana = validar(r).mana, n = r.length;
			while (mana > maxMana && r.length) mana -= porId[r.pop()].mana;
			var quitadas = ids.length - r.length;
			return {ids: r, quitadas: quitadas, mensaje: quitadas ? "Se quitaron " + quitadas + " cartas (" + (ids.length - n) + " repetidas, desconocidas o que no puedes usar y " +
				(n - r.length) + " por exceso de maná): " + r.length + " cartas, " + mana + " de " + maxMana + "." : "El mazo ya era legal."};
		}

		/** Las `n` cartas más caras del mazo, como texto «id (coste)», para decir cuáles conviene cambiar. */
		function masCaras(ids, n) {
			return ids.filter(function(id) { return !!porId[id]; }).sort(function(a, b) { return (porId[b].mana - porId[a].mana) || (a - b); })
				.slice(0, n).map(function(id) { return id + " (" + porId[id].mana + ")"; }).join(", ");
		}

		/**
		 * Elige `falta` cartas al azar de `libre` cuyo coste total no pase de `presupuesto` (siempre que quepan las más baratas) y luego
		 * sigue con Engine.randomDeck con lo que sobre. null si ni las más baratas caben. Solo se usa cuando el relleno normal no llega al mínimo.
		 */
		function completarMinimo(libre, presupuesto, falta, semilla) {
			var coste = function(c) { return Engine.manaCost(c.ranks); };
			var baratas = libre.slice().sort(function(a, b) { return (coste(a) - coste(b)) || (a.id - b.id); }), suma = 0, i;
			for (i = 0; i < falta; i++) { if (!baratas[i]) return null; suma += coste(baratas[i]); }
			if (suma > presupuesto) return null;
			var r = {rngState: (semilla | 0) ^ 0x2545F491}, orden = libre.slice(), n = orden.length;
			for (i = 0; i < n; i++) {   // Fisher-Yates con el azar del motor
				var j = i + Math.floor(Engine.random(r) * (n - i)), t = orden[i]; orden[i] = orden[j]; orden[j] = t;
			}
			var elegidas = [], usadas = {}, gastado = 0;
			for (var k = falta; k > 0; k--) {
				var tomada = null;
				for (var c = 0; c < n && !tomada; c++) {
					var cand = orden[c];
					if (usadas[cand.id]) continue;
					var resto = 0, cnt = 0;   // lo más barato que aún se podría poner en las k-1 plazas siguientes
					for (var b = 0; b < baratas.length && cnt < k - 1; b++)
						if (!usadas[baratas[b].id] && baratas[b] !== cand) { resto += coste(baratas[b]); cnt++; }
					if (cnt === k - 1 && gastado + coste(cand) + resto <= presupuesto) tomada = cand;
				}
				if (!tomada) return null;
				usadas[tomada.id] = true; elegidas.push(tomada); gastado += coste(tomada);
			}
			var sobrante = libre.filter(function(c) { return !usadas[c.id]; });
			if (presupuesto - gastado > 0) elegidas = elegidas.concat(Engine.randomDeck(sobrante, presupuesto - gastado, (semilla | 0) ^ 0x1B873593));
			return elegidas;
		}

		/**
		 * Rellena al azar sin repetir hasta el maná máximo (sin pasarse: 300 es un tope, no hay que llegar exacto), partiendo de lo que ya
		 * hay, y respetando el mínimo de cartas (33). Usa Engine.randomDeck sobre el catálogo sin las cartas del mazo; si así no se llega al
		 * mínimo, escoge cartas más baratas (completarMinimo); si ni así cabe, lo dice y nombra las cartas caras que conviene cambiar.
		 * @param {number[]} ids
		 * @param {number} [semilla]
		 * @param {Object} [reglas]  reglas del juego (para MIN_DECK_CARDS); por defecto las del motor
		 * @return {{ids: number[], anadidas: number, mana: number, mensaje: string}}
		 */
		function rellenarAlAzar(ids, semilla, reglas) {
			var v = validar(ids), min = minimoDe(reglas);
			if (v.excede || v.repetidas.length)
				return {ids: ids, anadidas: 0, mana: v.mana, mensaje: "Corrige antes el mazo (exceso de maná o repetidas)."};
			if (v.restante <= 0 && ids.length >= min)
				return {ids: ids, anadidas: 0, mana: v.mana, mensaje: "El mazo ya está completo (" + v.mana + " de " + maxMana + ")."};
			var usados = {};
			for (var i = 0; i < ids.length; i++) usados[ids[i]] = true;
			var libre = [];
			for (var j = 0; j < catalogo.length; j++) if (!usados[catalogo[j].id] && disponible(catalogo[j].id)) libre.push(catalogo[j]);
			var sem = (semilla === undefined) ? (Date.now() & 0x7fffffff) : semilla;
			var extra = (v.restante > 0) ? Engine.randomDeck(libre, v.restante, sem) : [];
			if (ids.length + extra.length < min) {
				var alt = completarMinimo(libre, v.restante, min - ids.length, sem);
				if (!alt)
					return {ids: ids, anadidas: 0, mana: v.mana, mensaje: "No caben " + min + " cartas dentro de " + maxMana + " de maná con estas cartas: cambia las más caras por otras baratas (" + masCaras(ids, 5) + ")."};
				extra = alt;
			}
			var nuevo = ids.slice();
			for (var k = 0; k < extra.length; k++) nuevo.push(extra[k].id);
			var f = validar(nuevo);
			return {ids: nuevo, anadidas: extra.length, mana: f.mana,
				mensaje: "Se añadieron " + extra.length + " cartas: " + nuevo.length + " cartas, maná " + f.mana + " de " + maxMana + (f.mana === maxMana ? " (exacto)." : " (sin pasarse).")};
		}

		/** Estadísticas del mazo (ids desconocidos se ignoran; las repetidas cuentan cada vez). */
		function estadisticas(ids) {
			var porNivel = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}, porElemento = {}, curva = {}, mana = 0, n = 0;
			elementos.forEach(function(e) { porElemento[e] = 0; });
			for (var m = 1; m <= 10; m++) curva[m] = 0;
			for (var i = 0; i < ids.length; i++) {
				var c = porId[ids[i]];
				if (!c) continue;
				n++; mana += c.mana;
				porNivel[Math.min(5, Math.max(1, c.nivel))]++;
				porElemento[c.elemento] = (porElemento[c.elemento] || 0) + 1;
				curva[c.mana] = (curva[c.mana] || 0) + 1;
			}
			return {cartas: n, mana: mana, manaMedio: n ? mana / n : 0, porNivel: porNivel, porElemento: porElemento, curva: curva};
		}

		/**
		 * Filtra y ordena el catálogo. Todos los campos son opcionales:
		 * {texto (número = id exacto o prefijo; si no, el nombre contiene el texto, sin acentos ni mayúsculas), idMin, idMax, lado: [{min,max} x4 (arriba, derecha, abajo, izquierda)], sumaMin, sumaMax, manaMin, manaMax,
		 *  niveles: [1..5] (vacío = todos), elemento: "" | "NEUTRAL" | "FUEGO"..., set: 0 | 1..100, rareza: 0 | 1..7,
		 *  excluir: {id: true}, orden: "id"|"mana"|"nivel"|"suma", dir: 1|-1}
		 * @return {Array} cartas enriquecidas ({id, nombre, v, suma, mana, nivel, elemento, ...})
		 */
		function filtrar(f) {
			f = f || {};
			var texto = normalizar(String(f.texto || "").trim()), soloId = /^[0-9]+$/.test(texto), lado = f.lado || [];
			var niveles = (f.niveles && f.niveles.length) ? f.niveles : null;
			var out = [];
			for (var i = 0; i < cartas.length; i++) {
				var c = cartas[i];
				if (!disponible(c.id)) continue;
				if (f.idMin != null && c.id < f.idMin) continue;
				if (f.idMax != null && c.id > f.idMax) continue;
				if (f.manaMin != null && c.mana < f.manaMin) continue;
				if (f.manaMax != null && c.mana > f.manaMax) continue;
				if (f.sumaMin != null && c.suma < f.sumaMin) continue;
				if (f.sumaMax != null && c.suma > f.sumaMax) continue;
				if (niveles && niveles.indexOf(c.nivel) < 0) continue;
				if (f.elemento && c.elemento !== f.elemento) continue;
				if (f.set && c.set !== f.set) continue;
				if (f.rareza && c.rareza !== f.rareza) continue;
				if (f.excluir && f.excluir[c.id]) continue;
				var ok = true;
				for (var s = 0; s < 4 && ok; s++) {
					var r = lado[s];
					if (!r) continue;
					if (r.min != null && c.v[s] < r.min) ok = false;
					else if (r.max != null && c.v[s] > r.max) ok = false;
				}
				if (!ok) continue;
				if (texto && (soloId ? c.idTexto.indexOf(texto) !== 0 : c.nombreNorm.indexOf(texto) < 0)) continue;
				out.push(c);
			}
			var clave = f.orden || "id", dir = (f.dir === -1) ? -1 : 1;
			if (clave !== "id" || dir === -1)
				out.sort(function(a, b) {
					var d = (clave === "id") ? a.id - b.id : (a[clave] - b[clave]);
					return (d !== 0 ? d : a.id - b.id) * dir;
				});
			return out;
		}

		/**
		 * Mazo como texto. Con un objeto {nombre}, el JSON que comparte la pantalla «Mazos» ({"nombre", "ids"}); con 1 o 2,
		 * el archivo del proyecto: js/datos/deck1.js (n = 1) o js/datos/deck2.js (n = 2) con su cabecera. 10 ids por línea, orden ascendente.
		 */
		function exportar(ids, n) {
			if (n && typeof n === "object") {
				var filas = [], o = ids.slice().sort(function(a, b) { return a - b; });
				for (var j = 0; j < o.length; j += 10) filas.push("    " + o.slice(j, j + 10).join(", "));
				return "{\n  \"nombre\": " + JSON.stringify(String(n.nombre || "Mazo")) + ",\n  \"ids\": [" + (filas.length ? "\n" + filas.join(",\n") + "\n  " : "") + "]\n}\n";
			}
			n = (n === 2) ? 2 : 1;
			var orden = ids.slice().sort(function(a, b) { return a - b; });
			var lineas = [];
			for (var i = 0; i < orden.length; i += 10) lineas.push("\t" + orden.slice(i, i + 10).join(", ") + ",");
			var v = validar(ids);
			return "\"use strict\";\n\n" +
				"/* " + NOMBRES_MAZO[n] + "\n" +
				" * Es una LISTA DE IDS del catálogo maestro (Game.CARTAS en js/datos/cartas.js, que se carga antes): cada número es el id\n" +
				" * de una carta del catálogo (sus valores, elemento y nivel están allí). MAZO LEGAL: cada id una sola vez\n" +
				" * (sin repetidas; la misma carta sí puede estar en deck1 y en deck2). El orden no importa: al empezar la partida el\n" +
				" * mazo se baraja y el jugador roba de él al azar.\n" +
				" * Una entrada también puede ser un OBJETO de carta completo, con el formato de cartas.js ({\"id\": ..., \"name\": ...,\n" +
				" * \"ranks\": [...], \"element\": ..., \"level\": ...}): se usa tal cual y\n" +
				" * sobrescribe al catálogo (útil para probar una carta modificada sin tocar el catálogo).\n" +
				" * Un id que no existe en el catálogo da un error en la consola y esa carta se omite.\n" +
				" * Regla de mazo (Game.MAX_DECK_MANA): sin cartas repetidas y " + maxMana + " de maná como máximo en total.\n" +
				" * (Generado con tools/creadores/creador_mazos.html: " + ids.length + " cartas, " + v.mana + " de maná.)\n" +
				" */\n" +
				"Game.deck" + n + " = [\n" + lineas.join("\n") + (lineas.length ? "\n" : "") + "];\n";
		}

		/**
		 * Lee un mazo de texto: el JSON {"nombre", "ids"} de la pantalla «Mazos», un deck1.js/datos/deck2.js completo (con comentarios y `Game.deckN = [...]`), una lista JSON/JS de ids
		 * o de objetos de carta (se usa su "id"), o simplemente números separados por comas, espacios o saltos de línea.
		 * @return {{ids: number[], avisos: string[], numero: number|null, nombre: string|null}}  numero = 1/2 si el texto era Game.deck1/Game.deck2
		 */
		function importar(texto) {
			var avisos = [], ids = [];
			var limpio = quitarComentarios(String(texto || ""));
			var nombre = null, objeto = null;
			try { objeto = JSON.parse(String(texto || "").replace(/^\ufeff/, "")); } catch (e) { /* no es JSON */ }
			if (objeto && Array.isArray(objeto.ids)) {
				if (typeof objeto.nombre === "string") nombre = objeto.nombre;
				limpio = JSON.stringify(objeto.ids);
			}
			var numero = null, m = /Game\s*\.\s*deck([12])\b/.exec(limpio);
			if (m) numero = parseInt(m[1], 10);
			var a = limpio.indexOf("["), b = limpio.lastIndexOf("]"), entradas = null;
			if (a >= 0 && b > a) {
				var cuerpo = limpio.slice(a, b + 1).replace(/,\s*([\]}])/g, "$1");
				try { entradas = JSON.parse(cuerpo); } catch (err) { avisos.push("No se pudo leer la lista (" + err.message + "); se buscan solo números."); }
			}
			if (!Array.isArray(entradas)) {
				entradas = (limpio.match(/\d+/g) || []).map(Number);
				if (!entradas.length) avisos.push("No se encontró ningún id en el texto.");
			}
			entradas.forEach(function(e, i) {
				var id = (typeof e === "number") ? e : (e && typeof e === "object" && typeof e.id === "number") ? e.id : null;
				if (id === null) { avisos.push("Entrada " + i + " no válida: se omite."); return; }
				if (!porId[id]) { avisos.push("El id " + id + " no existe en el catálogo: se omite."); return; }
				if (e && typeof e === "object") avisos.push("La entrada " + id + " era un objeto de carta: se usa la del catálogo (sin sus cambios).");
				ids.push(id);
			});
			return {ids: ids, avisos: avisos, numero: numero, nombre: nombre};
		}

		return {
			maxMana: maxMana, minimoDe: minimoDe, elementos: elementos, cartas: cartas, porId: porId, manaDe: manaDe, validar: validar, legalidad: legalidad, hacerLegal: hacerLegal, puedeAnadir: puedeAnadir,
			anadir: anadir, quitar: quitar, quitarRepetidas: quitarRepetidas, legalizar: legalizar, rellenarAlAzar: rellenarAlAzar, estadisticas: estadisticas,
			filtrar: filtrar, con: con, exportar: exportar, importar: importar
		};
	}

	/** Quita comentarios /* *\/ y // respetando las cadenas entre comillas. */
	function quitarComentarios(s) {
		var out = "", i = 0, n = s.length;
		while (i < n) {
			var c = s[i], d = s[i + 1];
			if (c === "\"" || c === "'") {
				var j = i + 1;
				while (j < n && s[j] !== c) { if (s[j] === "\\") j++; j++; }
				out += s.slice(i, j + 1); i = j + 1;
			} else if (c === "/" && d === "*") {
				var f = s.indexOf("*/", i + 2);
				i = (f < 0) ? n : f + 2; out += " ";
			} else if (c === "/" && d === "/") {
				while (i < n && s[i] !== "\n") i++;
			} else { out += c; i++; }
		}
		return out;
	}

	return {crear: crear, quitarComentarios: quitarComentarios};
});
