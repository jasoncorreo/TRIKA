// Recorta el tablero de img/board-mat.jpg con el exterior transparente (y una sombra suave) para ponerlo encima de los fondos pintados.
// Uso: node tools/arte/tablero_suelto.js   -> img/tablero.webp (cuadrado de 1680 px, centro del tapete). Requiere ffmpeg.
// Geometría: la de tools/arte/tapete_nexo.py; la imagen conserva el alto del tapete, así que se coloca con el mismo tamaño (fitBoardMat, js/juego/main.js).
'use strict';
const cp = require('child_process'), path = require('path');
const raiz = path.join(__dirname, '..', '..'), W = 2880, H = 1680;
const MARCO = 744, RADIO = 34;        // semilado del marco dorado (desde el centro) y radio de sus esquinas
const ADORNO = 56, SOMBRA = 92;       // los adornos sobresalen hasta aquí; alcance de la sombra
const px = cp.execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(raiz, 'img/board-mat.jpg'), '-vf', `crop=${H}:${H}:${(W - H) / 2}:0`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], {maxBuffer: 1e9});
const rampa = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
	const i = (y * H + x) * 4, dx = Math.abs(x + 0.5 - H / 2) - (MARCO - RADIO), dy = Math.abs(y + 0.5 - H / 2) - (MARCO - RADIO);
	const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - RADIO;   // distancia al borde del marco (negativa = dentro)
	if (d <= -1) { px[i + 3] = 255; continue; }
	const luz = Math.max(px[i], px[i + 1], px[i + 2]);
	const oro = d < ADORNO ? rampa(luz, 46, 120) : 0;                       // adornos dorados fuera del marco
	const dentro = rampa(-d, -1, 1), sombra = 0.62 * Math.pow(1 - rampa(d, 0, SOMBRA), 2);
	const a = Math.max(oro, dentro), total = a + sombra * (1 - a);
	for (let k = 0; k < 3; k++) px[i + k] = total ? Math.round(px[i + k] * a / total) : 0;
	px[i + 3] = Math.round(total * 255);
}
cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${H}x${H}`, '-i', '-', '-c:v', 'libwebp', '-quality', '88', path.join(raiz, 'img/tablero.webp')], {input: px, maxBuffer: 1e9});
console.log('img/tablero.webp');
