// Corta las hojas de pasos y sellos del mapa (../originales/piezas/pasos_a.png y pasos_b.png: 4 columnas; fila de arriba = cerrado, de abajo = abierto) en
// img/aventura/atlas/<tipo>_0.webp y _1.webp. Las dos mitades de un par se recortan con la misma caja para que no salten al cambiar.
// Uso: node tools/arte/chatgpt/cortar_atlas.js [pasos_a pasos_b]
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const RAIZ = path.join(__dirname, '../../..').replace(/\\/g, '/'), DE = RAIZ + '/tools/arte/originales/piezas/', A = RAIZ + '/img/aventura/atlas/';
const HOJAS = {pasos_a: ['puente', 'tronco', 'alud', 'vado'], pasos_b: ['giratorio', 'esclusa', 'corriente', 'sello']}, W = 1536, H = 1024, CW = W / 4, CH = H / 2, ANCHO = 208;
fs.mkdirSync(A, {recursive: true});
(process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(HOJAS)).forEach(h => {
	const f = DE + h + '.png', b = cp.execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], {maxBuffer: 1e8});
	let claro = 0; for (let i = 3; i < b.length; i += 4) if (b[i] < 10) claro++;
	console.log(h + ': transparente el ' + Math.round(claro * 400 / b.length) + ' %');
	HOJAS[h].forEach((tipo, c) => {
		let x0 = CW, x1 = 0, y0 = CH, y1 = 0;
		for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (b[((y) * W + c * CW + x) * 4 + 3] > 40 || b[((y + CH) * W + c * CW + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
		const toca = x0 < 2 || x1 > CW - 3 || y0 < 2 || y1 > CH - 3;
		x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(CW - 1, x1 + 4); y1 = Math.min(CH - 1, y1 + 4);
		for (const k of [0, 1]) cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-vf', `scale=${W}:${H},crop=${x1 - x0 + 1}:${y1 - y0 + 1}:${c * CW + x0}:${k * CH + y0},scale=${ANCHO}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', A + tipo + '_' + k + '.webp']);
		console.log('  ' + tipo + ' ' + (x1 - x0 + 1) + 'x' + (y1 - y0 + 1) + (toca ? '  AVISO: toca el borde de su celda' : ''));
	});
});
