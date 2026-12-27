/**
 * Genera todos los iconos de TRIKA con el emblema de tools/arte/emblemas.js (La Tríada) sobre un degradado de violeta a azul noche:
 *
 *   favicon.png (32), favicon-128.png               pestaña del navegador; el de 32 va sin marco y con trazos más gruesos para que se lea
 *   img/iconos/icono-192.png, icono-512.png         "any": esquinas redondeadas transparentes y marco dorado
 *   img/iconos/icono-maskable-192.png y -512.png    "maskable": fondo a sangre, sin marco, emblema dentro del círculo del 80 %
 *   img/iconos/apple-touch-icon.png (180)           opaco, a sangre (iOS redondea las esquinas)
 *
 * Uso:  node tools/arte/iconos_pwa.js [carpeta de prueba]      Necesita Microsoft Edge (dibuja el SVG) y ffmpeg (lo reduce).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), {execFile} = require('child_process'), EM = require('./emblemas.js');
const RAIZ = path.join(__dirname, '..', '..'), SALIDA = process.argv[2] ? path.resolve(process.argv[2]) : RAIZ, L = 1024;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
if (!EDGE) { console.error('Falta Microsoft Edge.'); process.exit(1); }

/** r: radio de las esquinas (0 = a sangre). marco: con filo dorado. k: escala del emblema (4,1 = alto entero). g: grosor. */
const icono = (r, marco, k, g) => `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${L}" viewBox="0 0 ${L} ${L}"><defs>${EM.DEFS}<linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2270"/><stop offset="1" stop-color="#1c1648"/></linearGradient><radialGradient id="luz"><stop offset="0" stop-color="#6a7be0" stop-opacity=".55"/><stop offset="1" stop-color="#6a7be0" stop-opacity="0"/></radialGradient></defs>` +
	`<rect width="${L}" height="${L}" rx="${r}" fill="url(#cielo)"/><circle cx="512" cy="512" r="430" fill="url(#luz)"/>` + (marco ? `<rect x="22" y="22" width="980" height="980" rx="${r - 20}" fill="none" stroke="#e9c98a" stroke-width="26"/>` : '') + `<g transform="translate(512 512) scale(${k})">${EM.dibujo(g)}</g></svg>`;
const HOJAS = {
	marco: [icono(190, true, 4.05, 1.15), [['img/iconos/icono-512.png', 512], ['img/iconos/icono-192.png', 192], ['favicon-128.png', 128]]],
	mini: [icono(170, false, 4.9, 1.7), [['favicon.png', 32]]],
	sangre: [icono(0, false, 3.85, 1.15), [['img/iconos/icono-maskable-512.png', 512], ['img/iconos/icono-maskable-192.png', 192]]],
	apple: [icono(0, false, 4.4, 1.15), [['img/iconos/apple-touch-icon.png', 180]]]
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trika-iconos-'));
const corre = (prog, args, ms) => new Promise(ok => execFile(prog, args, {timeout: ms}, e => ok(e)));

/** Cada hoja con su propio perfil de Edge (compartirlo lo deja colgado); si falla, un segundo intento. */
async function dibujar(n) {
	const html = path.join(tmp, n + '.html'), png = path.join(tmp, n + '.png');
	fs.writeFileSync(html, `<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}${EM.CSS}</style>${HOJAS[n][0]}`);
	for (let v = 1; v < 3 && !fs.existsSync(png); v++) await corre(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', '--user-data-dir=' + path.join(tmp, 'perfil_' + n + v), `--window-size=${L},${L}`, '--screenshot=' + png, 'file:///' + html.replace(/\\/g, '/')], 15000);
	if (!fs.existsSync(png)) throw new Error('Edge no dibujó ' + n);
	for (const [f, lado] of HOJAS[n][1]) {
		const d = path.join(SALIDA, f); fs.mkdirSync(path.dirname(d), {recursive: true});
		const e = await corre('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', `scale=${lado}:${lado}:flags=lanczos,format=${/^(marco|mini)$/.test(n) ? 'rgba' : 'rgb24'}`, '-frames:v', '1', d], 15000);
		if (e) throw e;
	}
}
Promise.all(Object.keys(HOJAS).map(dibujar)).then(() => console.log('Iconos generados en ' + SALIDA), e => { console.error(String(e)); process.exitCode = 1; })
	.finally(() => { try { fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch (e) { /* Edge aún suelta su perfil */ } });
