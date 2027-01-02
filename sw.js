"use strict";

/*
 * Service worker de TRIKA (PWA: instalable y sin conexión). Solo empaquetado: no sabe nada del juego.
 * Cachés: "trika-<versión>" (armazón: PRECACHE, se baja al instalar) y "trika-medios-<huella>" (ilustraciones y sonidos, bajo demanda).
 * Una versión nueva queda EN ESPERA hasta que la página manda {tipo: "activar"} (js/interfaz/pwa.js) o se cierran todas las pestañas:
 * activarla con una página vieja abierta mezclaría versiones.
 * Prueba: test/prueba_pwa.js.
 */

// <generado por tools/pwa.js (npm run pwa): no editar a mano>
var VERSION = "010127.2359";
var HUELLA_MEDIOS = "8ff6af1e99f9";
var PRECACHE = [
	"basico/basico.css",
	"basico/datos/ajustes.js",
	"basico/datos/catalogo.js",
	"basico/datos/criaturas.js",
	"basico/img/e/1.png",
	"basico/img/e/2.png",
	"basico/img/e/3.png",
	"basico/img/e/4.png",
	"basico/img/e/5.png",
	"basico/img/e/6.png",
	"basico/img/e/7.png",
	"basico/img/e/8.png",
	"basico/img/logo.png",
	"basico/img/reverso.jpg",
	"basico/index.html",
	"basico/js/adaptador.js",
	"basico/js/catalogo.js",
	"basico/js/cola.js",
	"basico/js/diag.js",
	"basico/js/ia.js",
	"basico/js/ia_worker.js",
	"basico/js/imagenes.js",
	"basico/js/inicio.js",
	"basico/js/partida.js",
	"basico/js/sonido.js",
	"basico/js/vista.js",
	"favicon-128.png",
	"favicon.png",
	"fonts/opensans-light-webfont.woff",
	"img/aventura/acabados/aca_gemas_1.webp",
	"img/aventura/acabados/aca_gemas_2.webp",
	"img/aventura/acabados/aca_gemas_3.webp",
	"img/aventura/acabados/aca_gemas_4.webp",
	"img/aventura/acabados/aca_oro.webp",
	"img/aventura/acabados/aca_plata.webp",
	"img/aventura/cajas/caj_cordel.webp",
	"img/aventura/dorso.webp",
	"img/aventura/mentores/ulu.webp",
	"img/board-mat.jpg",
	"img/bonus-num.png",
	"img/bonus-text.png",
	"img/card-back.png",
	"img/cards/0.png",
	"img/crystal.png",
	"img/cursor-anim.png",
	"img/cursor.png",
	"img/element.png",
	"img/iconos/apple-touch-icon.png",
	"img/iconos/trika-192.png",
	"img/iconos/trika-512.png",
	"img/iconos/trika-maskable-192.png",
	"img/iconos/trika-maskable-512.png",
	"img/logo.webp",
	"img/portal.png",
	"img/special.png",
	"img/tablero.webp",
	"img/ulu/adornos/ulu_bufanda.webp",
	"img/ulu/adornos/ulu_gafas.webp",
	"img/ulu/adornos/ulu_gorro.webp",
	"img/ulu/adornos/ulu_sombrero.webp",
	"img/ulu/azul_canta.webp",
	"img/ulu/azul_celebra.webp",
	"img/ulu/azul_duda.webp",
	"img/ulu/azul_habla.webp",
	"img/ulu/azul_parpadea.webp",
	"img/ulu/violeta_canta.webp",
	"img/ulu/violeta_celebra.webp",
	"img/ulu/violeta_duda.webp",
	"img/ulu/violeta_habla.webp",
	"img/ulu/violeta_parpadea.webp",
	"index.html",
	"js/ajustes/niveles_ia.js",
	"js/ajustes/settings.js",
	"js/ajustes/version.js",
	"js/datos/acertijos.js",
	"js/datos/aventura.js",
	"js/datos/cartas.js",
	"js/datos/chips.js",
	"js/datos/colecciones.js",
	"js/datos/creditos.js",
	"js/datos/criaturas.js",
	"js/datos/deck1.js",
	"js/datos/deck2.js",
	"js/datos/escenas.js",
	"js/datos/imagenes_cartas.js",
	"js/datos/musica.js",
	"js/datos/npcs.js",
	"js/datos/personajes.js",
	"js/datos/personajes_arte.js",
	"js/datos/sonido_lugares.js",
	"js/datos/tutorial.js",
	"js/grafica/adornos.js",
	"js/grafica/ambiente.js",
	"js/grafica/card.js",
	"js/grafica/dibujo.js",
	"js/grafica/fx.js",
	"js/grafica/gauge.js",
	"js/grafica/images.js",
	"js/grafica/nubes.js",
	"js/grafica/pantalla.js",
	"js/grafica/pila_mano.js",
	"js/grafica/victorias.js",
	"js/grafica/vida.js",
	"js/interfaz/album_ui.js",
	"js/interfaz/ayuda_reglas.js",
	"js/interfaz/banco_ui.js",
	"js/interfaz/chips_ui.js",
	"js/interfaz/codice_ui.js",
	"js/interfaz/consejos.js",
	"js/interfaz/estadisticas_ui.js",
	"js/interfaz/fin_partida.js",
	"js/interfaz/globos.js",
	"js/interfaz/lector_ui.js",
	"js/interfaz/mapa.js",
	"js/interfaz/mazos.js",
	"js/interfaz/mis_estadisticas.js",
	"js/interfaz/mochila.js",
	"js/interfaz/murales.js",
	"js/interfaz/nfc_ui.js",
	"js/interfaz/novela_ui.js",
	"js/interfaz/pista.js",
	"js/interfaz/premios.js",
	"js/interfaz/pwa.js",
	"js/interfaz/tienda.js",
	"js/interfaz/titulo.js",
	"js/interfaz/torneo_ui.js",
	"js/interfaz/trika.js",
	"js/interfaz/viewer.js",
	"js/juego/actividades.js",
	"js/juego/album.js",
	"js/juego/atlas.js",
	"js/juego/aventura.js",
	"js/juego/banco.js",
	"js/juego/bazar.js",
	"js/juego/central.js",
	"js/juego/costura.js",
	"js/juego/de_paso.js",
	"js/juego/economia.js",
	"js/juego/espejo.js",
	"js/juego/estadisticas.js",
	"js/juego/fichas.js",
	"js/juego/historial.js",
	"js/juego/hitos.js",
	"js/juego/ia_trama.js",
	"js/juego/inicio.js",
	"js/juego/main.js",
	"js/juego/medallas.js",
	"js/juego/mercaderes.js",
	"js/juego/nombres.js",
	"js/juego/novela.js",
	"js/juego/perfil.js",
	"js/juego/postura.js",
	"js/juego/progreso.js",
	"js/juego/reglas.js",
	"js/juego/tension.js",
	"js/juego/torneo.js",
	"js/juego/trama.js",
	"js/juego/tutorial.js",
	"js/juego/tutorial_logica.js",
	"js/lib/howler.js",
	"js/lib/jaws.js",
	"js/lib/jaws_extend.js",
	"js/motor/ai.js",
	"js/motor/engine.js",
	"js/motor/ia_niveles.js",
	"js/motor/mazos_logica.js",
	"js/motor/vinculos.js",
	"js/nfc/chips.js",
	"js/nfc/lector.js",
	"js/nfc/nfc.js",
	"js/red/peerjs.min.js",
	"js/red/red.js",
	"js/red/red_ui.js",
	"js/red/transporte_peerjs.js",
	"js/sonido/ambiente_sonoro.js",
	"js/sonido/sound.js",
	"manifest.json",
	"styles.css"
];
// </generado>

var PREFIJO = "trika-";
var ARMAZON = PREFIJO + VERSION;
var MEDIOS = PREFIJO + "medios-" + HUELLA_MEDIOS;
var RAIZ = new URL("./", self.location.href).href;   // el scope: en GitHub Pages, .../TRIKA/
var LIMITE_RED_MS = 3000;
var PAGINAS = {"": "index.html", "index.html": "index.html", "basico/": "basico/index.html", "basico/index.html": "basico/index.html"};

var EN_ARMAZON = {};
PRECACHE.forEach(function(r) { EN_ARMAZON[absoluta(r)] = true; });

function absoluta(ruta) { return new URL(ruta, RAIZ).href; }

/** La dirección sin ?parámetros ni #. */
function sinConsulta(url) { return String(url).split("#")[0].split("?")[0]; }

/** Ruta relativa al juego ("js/...", "" = raíz), o null si es de otro origen o de fuera del scope. */
function rutaDe(url) {
	var u = sinConsulta(url);
	return u.indexOf(RAIZ) === 0 ? u.slice(RAIZ.length) : null;
}

/** "fuera" (no se toca), "sw", "armazon", "medio" u "otro". */
function tipoDe(url) {
	var r = rutaDe(url);
	if (r === null) return "fuera";
	if (r === "sw.js") return "sw";
	if (EN_ARMAZON[sinConsulta(url)]) return "armazon";
	if (/^(img\/cards|img\/fondos|sounds|basico\/img\/c)\//.test(r)) return "medio";
	return "otro";
}

/** Trozo pedido por una cabecera Range: {inicio, fin}; null = no cabe (416); undefined = no se entiende (se deja pasar). */
function trozo(rango, total) {
	var m = /^bytes=(\d*)-(\d*)$/.exec(rango || ""), inicio, fin, n;
	if (!m || (m[1] === "" && m[2] === "")) return undefined;
	if (m[1] === "") {   // los últimos n
		n = Number(m[2]);
		if (!n || !total) return null;
		return {inicio: Math.max(total - n, 0), fin: total - 1};
	}
	inicio = Number(m[1]);
	fin = m[2] === "" ? total - 1 : Math.min(Number(m[2]), total - 1);
	if (m[2] !== "" && Number(m[2]) < inicio) return undefined;
	if (inicio >= total) return null;
	return {inicio: inicio, fin: fin};
}

function revalidar(url) { return new Request(url, {cache: "no-cache", credentials: "same-origin"}); }

/** Una respuesta que llegó por redirección no vale para una navegación: se rehace. */
function limpia(res) {
	if (!res.redirected) return Promise.resolve(res);
	return res.blob().then(function(cuerpo) { return new Response(cuerpo, {status: res.status, statusText: res.statusText, headers: res.headers}); });
}

// ---------------------------------------------------------------- instalación y activación

self.addEventListener("install", function(evento) {
	// todo o nada: primero se baja y se comprueba, y solo entonces se escribe la caché
	evento.waitUntil(Promise.all(PRECACHE.map(function(r) {
		return fetch(revalidar(absoluta(r))).then(function(res) {
			if (!res.ok) throw new Error("no se pudo bajar " + r + " (" + res.status + ")");
			return limpia(res).then(function(buena) {
				if (r !== "js/ajustes/version.js") return {url: absoluta(r), res: buena};
				return buena.clone().text().then(function(texto) {
					if (texto.indexOf('"' + VERSION + '"') < 0) throw new Error("despliegue a medias: js/ajustes/version.js no es la " + VERSION);
					return {url: absoluta(r), res: buena};
				});
			});
		});
	})).then(function(bajados) {
		return caches.open(ARMAZON).then(function(cache) {
			return Promise.all(bajados.map(function(b) { return cache.put(b.url, b.res); }));
		});
	}));
});

self.addEventListener("activate", function(evento) {
	evento.waitUntil(caches.keys().then(function(claves) {
		return Promise.all(claves.filter(function(k) {
			return k.indexOf(PREFIJO) === 0 && k !== ARMAZON && k !== MEDIOS;   // nunca otras cachés del dominio
		}).map(function(k) { return caches.delete(k); }));
	}).then(function() { return self.clients.claim(); }));
});

// ---------------------------------------------------------------- peticiones

self.addEventListener("fetch", function(evento) {
	var req = evento.request, url = req.url, tipo, ruta;
	if (req.method !== "GET") return;
	tipo = tipoDe(url);
	if (tipo === "fuera" || tipo === "sw") return;
	if (req.mode === "navigate") {
		ruta = rutaDe(url);
		if (PAGINAS.hasOwnProperty(ruta)) evento.respondWith(pagina(evento, PAGINAS[ruta]));
		return;   // otras páginas (tools/*.html...): sin tocar
	}
	if (tipo === "armazon") evento.respondWith(deArmazon(req));
	else if (tipo === "medio") {
		if (req.headers.get("range")) evento.respondWith(porTrozos(evento));
		else evento.respondWith(medio(evento));
	}
});

/** Red primero; si el HTML de la red no es el guardado, hay versión nueva: se sirve el guardado (coherente con sus scripts). */
function pagina(evento, clave) {
	var url = evento.request.url;
	return caches.open(ARMAZON).then(function(cache) { return cache.match(absoluta(clave)); }).then(function(guardado) {
		var red = fetch(revalidar(url));
		if (!guardado) return red;
		return new Promise(function(resolver) {
			var reloj = setTimeout(function() { resolver(guardado); }, LIMITE_RED_MS);
			function fin(r) { clearTimeout(reloj); resolver(r); }
			red.then(function(res) {
				if (!res.ok) return fin(guardado);
				return Promise.all([res.clone().text(), guardado.clone().text()]).then(function(t) {
					if (t[0] === t[1]) return fin(res);
					if (self.registration && self.registration.update) {
						var p = self.registration.update();
						if (p && p["catch"]) p["catch"](function() {});
					}
					fin(guardado);
				});
			})["catch"](function() { fin(guardado); });
		});
	});
}

function deArmazon(req) {
	return caches.open(ARMAZON).then(function(cache) { return cache.match(req.url, {ignoreSearch: true}); })
		.then(function(res) { return res || fetch(req); });
}

/** Guarda una respuesta completa; la falta de espacio no es un error. */
function guardar(url, res) {
	return caches.open(MEDIOS).then(function(cache) { return cache.put(sinConsulta(url), res); })["catch"](function() {});
}

function enMedios(url) {
	return caches.open(MEDIOS).then(function(cache) { return cache.match(url, {ignoreSearch: true}); });
}

function medio(evento) {
	var req = evento.request;
	return enMedios(req.url).then(function(hay) {
		if (hay) return hay;
		return fetch(revalidar(req.url)).then(function(res) {
			if (res.status === 200) evento.waitUntil(guardar(req.url, res.clone()));
			return res;
		});
	});
}

/** Audio con cabecera Range. */
function porTrozos(evento) {
	var req = evento.request, rango = req.headers.get("range");
	return enMedios(req.url).then(function(hay) {
		if (hay) return recortar(hay, rango, req);
		if (rango !== "bytes=0-") return fetch(req);
		return fetch(revalidar(req.url)).then(function(res) {
			var largo = res.headers.get("content-length"), cabeceras;
			if (res.status !== 200) return res;
			evento.waitUntil(guardar(req.url, res.clone()));
			if (!largo || res.headers.get("content-encoding") || !res.body) return res;
			cabeceras = new Headers(res.headers);
			cabeceras.set("Content-Range", "bytes 0-" + (Number(largo) - 1) + "/" + largo);
			cabeceras.set("Accept-Ranges", "bytes");
			return new Response(res.body, {status: 206, statusText: "Partial Content", headers: cabeceras});
		});
	});
}

function recortar(res, rango, req) {
	return res.arrayBuffer().then(function(datos) {
		var total = datos.byteLength, t = trozo(rango, total);
		if (t === undefined) return fetch(req);
		if (t === null) return new Response(null, {status: 416, statusText: "Range Not Satisfiable", headers: {"Content-Range": "bytes */" + total}});
		return new Response(datos.slice(t.inicio, t.fin + 1), {status: 206, statusText: "Partial Content", headers: {
			"Content-Range": "bytes " + t.inicio + "-" + t.fin + "/" + total,
			"Content-Length": String(t.fin - t.inicio + 1),
			"Accept-Ranges": "bytes",
			"Content-Type": res.headers.get("content-type") || "application/octet-stream"
		}});
	});
}

// ---------------------------------------------------------------- mensajes de la página

self.addEventListener("message", function(evento) {
	var d = evento.data || {};
	if (d.tipo === "activar") self.skipWaiting();
	else if (d.tipo === "guardar" && d.urls) evento.waitUntil(guardarVarios(d.urls));
});

/** Lo que la página bajó antes de que hubiera service worker (primera visita): medios sin la música, de 4 en 4. */
function guardarVarios(urls) {
	var vistos = {}, cola = [];
	Array.prototype.forEach.call(urls, function(u) {
		var limpio = sinConsulta(u);
		if (vistos[limpio] || tipoDe(limpio) !== "medio" || rutaDe(limpio).indexOf("sounds/musica/") === 0) return;
		vistos[limpio] = true;
		cola.push(limpio);
	});
	function siguiente() {
		var url = cola.shift();
		if (!url) return Promise.resolve();
		return enMedios(url).then(function(hay) {
			if (hay) return;
			return fetch(revalidar(url)).then(function(res) { if (res.status === 200) return guardar(url, res); });
		})["catch"](function() {}).then(siguiente);
	}
	return Promise.all([siguiente(), siguiente(), siguiente(), siguiente()]);
}
