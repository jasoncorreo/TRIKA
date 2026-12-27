/**
 * EMBLEMA DE TRIKA: La Tríada, elegida por Yei el 27-dic-2026 (sustituye al nudo de tres arcos). Dibujada por código, sin símbolos ajenos: tres hojas (la línea de
 * pie, la acostada y la cruzada) entre cuatro gemas (las esquinas del tablero, los Nexos). Son las dos victorias propias de TRIKA.
 * La usan los iconos (tools/arte/iconos_pwa.js) y la página de decisiones (tools/aventura/arte_decisiones.js). Lienzo de -100 a 100.
 */
'use strict';
const r2 = v => Math.round(v * 100) / 100, pt = l => l.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L');

/** Hoja biselada de `a` a `b`: `w` = medio ancho; los hombros van en t1 y t2 (iguales = rombo). La mitad que mira a la luz va clara. */
function hoja(a, b, w, t1, t2) {
	if (t1 === undefined) t1 = 0.5; if (t2 === undefined) t2 = t1;
	const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), n = [-dy / L, dx / L], s = (t, k) => [a[0] + dx * t + n[0] * w * k, a[1] + dy * t + n[1] * w * k];
	const lado = k => (t1 === t2 ? [a, s(t1, k), b] : [a, s(t1, k), s(t2, k), b]), luz = n[0] * -0.45 + n[1] * -0.9 > 0 ? 1 : -1;
	return '<path class="b" d="M' + pt(lado(1).concat(lado(-1).slice(1, -1).reverse())) + 'Z"/><path fill="url(#oroC)" d="M' + pt(lado(luz)) + 'Z"/><path fill="url(#oroO)" d="M' + pt(lado(-luz)) + 'Z"/><path class="f" d="M' + pt([a, b]) + '"/>';
}
/** Gema en rombo con cuatro caras y engaste. */
function gema(x, y, w, h) {
	const k = 1 + 3.2 / w, p = (a, b) => [x + a, y + b], cara = (l, c) => '<path fill="' + c + '" d="M' + pt(l) + 'Z"/>';
	return '<path class="b" d="M' + pt([p(0, -h * k), p(w * k, 0), p(0, h * k), p(-w * k, 0)]) + 'Z"/><path fill="url(#oroC)" d="M' + pt([p(0, -h * k), p(w * k, 0), p(0, h * k), p(-w * k, 0)]) + 'Z"/>' +
		cara([p(0, -h), p(0, 0), p(-w, 0)], '#b8fbff') + cara([p(0, -h), p(w, 0), p(0, 0)], '#4fd6ec') + cara([p(-w, 0), p(0, 0), p(0, h)], '#28a9cc') + cara([p(w, 0), p(0, h), p(0, 0)], '#0c6a94');
}
const espejoX = s => s + '<g transform="scale(-1 1)">' + s + '</g>', espejoY = s => s + '<g transform="scale(1 -1)">' + s + '</g>';
/** g: grosor (1 = el dibujo elegido; los iconos pequeños lo engordan para que se lea). */
const dibujo = g => hoja([-92, 0], [92, 0], 10 * g, 0.3, 0.7) + hoja([-58, 58], [58, -58], 9 * g, 0.24, 0.76) + espejoY(hoja([0, -100], [0, 4], 11 * g, 0.3) + (g > 1.3 ? '' : espejoX(hoja([2, -52], [-24, -76], 4.5, 0.4)))) +
	[[-62, -62], [62, -62], [-62, 62], [62, 62]].map(p => gema(p[0], p[1], 9 * g, 14 * g)).join('') + gema(0, 0, 17 * g, 25 * g);
const DEFS = '<linearGradient id="oroC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".45" stop-color="#e6b54a"/><stop offset="1" stop-color="#b87f22"/></linearGradient><linearGradient id="oroO" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b98228"/><stop offset="1" stop-color="#5a3a0e"/></linearGradient>';
const CSS = 'svg .b { fill: #241604; stroke: #241604; stroke-width: 2.4; stroke-linejoin: round; } svg .f { fill: none; stroke: #fff3cc; stroke-width: .7; opacity: .75; }';
/** El emblema suelto, para una página que ya lleve DEFS en un <svg> y CSS. */
const svg = clase => '<svg class="' + (clase || '') + '" viewBox="-104 -104 208 208" aria-hidden="true" focusable="false">' + dibujo(1) + '</svg>';
module.exports = {dibujo, svg, DEFS, CSS};
