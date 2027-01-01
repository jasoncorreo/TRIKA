/**
 * Iconos de TRIKA a partir del logo que entregó Yei el 29-dic-2026 (tools/arte/logo_trika.webp: la T de seis piezas de bronce, 1024x1024,
 * fondo transparente). Sustituye a La Tríada, el emblema del 27-dic.
 *
 *   favicon.png (32), favicon-128.png               pestaña del navegador; el de 32 va sin marco, más grande y más claro para que se lea
 *   img/iconos/trika-192.png, trika-512.png         "any": esquinas redondeadas transparentes y marco dorado
 *   img/iconos/trika-maskable-192.png y -512.png    "maskable": fondo a sangre, sin marco, logo dentro del círculo del 80 %
 *   Al cambiar el dibujo, cambia también el nombre de estos cuatro archivos aquí y en manifest.json: con el mismo nombre, las apps instaladas conservan el icono anterior.
 *   img/iconos/apple-touch-icon.png (180)           opaco, a sangre (iOS redondea las esquinas)
 *
 * Uso:  node tools/arte/iconos_pwa.js [carpeta de prueba]      Necesita Microsoft Edge (dibuja el SVG) y ffmpeg (lo reduce).
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), {execFile} = require('child_process');
const RAIZ = path.join(__dirname, '..', '..'), SALIDA = process.argv[2] ? path.resolve(process.argv[2]) : RAIZ, L = 1024, LOGO = path.join(__dirname, 'logo_trika.webp');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
if (!EDGE) { console.error('Falta Microsoft Edge.'); process.exit(1); }

/** r: radio de las esquinas (0 = a sangre). marco: con filo dorado. s: lado del logo. luz: brillo (los iconos pequeños lo necesitan). */
const icono = (r, marco, s, luz) => logo => `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${L}" viewBox="0 0 ${L} ${L}"><defs><linearGradient id="cielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2270"/><stop offset="1" stop-color="#0c1233"/></linearGradient><radialGradient id="luz"><stop offset="0" stop-color="#7a5ad0" stop-opacity=".55"/><stop offset="1" stop-color="#7a5ad0" stop-opacity="0"/></radialGradient></defs>` +
	`<rect width="${L}" height="${L}" rx="${r}" fill="url(#cielo)"/><circle cx="512" cy="512" r="470" fill="url(#luz)"/>` + (marco ? `<rect x="22" y="22" width="980" height="980" rx="${r - 20}" fill="none" stroke="#e9c98a" stroke-width="26"/>` : '') +
	`<image href="${logo}" x="${512 - s / 2}" y="${512 - s / 2}" width="${s}" height="${s}" style="filter:brightness(${luz}) saturate(1.08) drop-shadow(0 6px 10px rgba(0,0,0,.55))"/></svg>`;
const HOJAS = {
	marco: [icono(190, true, 800, 1.22), [['img/iconos/trika-512.png', 512], ['img/iconos/trika-192.png', 192], ['favicon-128.png', 128]]],
	mini: [icono(170, false, 1060, 1.6), [['favicon.png', 32]]],
	sangre: [icono(0, false, 780, 1.22), [['img/iconos/trika-maskable-512.png', 512], ['img/iconos/trika-maskable-192.png', 192]]],
	apple: [icono(0, false, 880, 1.22), [['img/iconos/apple-touch-icon.png', 180]]]
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'trika-iconos-'));
const corre = (prog, args, ms) => new Promise(ok => execFile(prog, args, {timeout: ms}, e => ok(e)));
const ffmpeg = async args => { const e = await corre('ffmpeg', ['-v', 'error', '-y'].concat(args), 15000); if (e) throw e; };
const destino = f => { const d = path.join(SALIDA, f); fs.mkdirSync(path.dirname(d), {recursive: true}); return d; };

/** El logo sin las motas casi transparentes del fondo. */
async function limpiar() {
	const png = path.join(tmp, 'logo.png');
	await ffmpeg(['-i', LOGO, '-vf', "format=rgba,lutrgb=a='if(lt(val,24),0,val)'", '-frames:v', '1', png]);
	return 'data:image/png;base64,' + fs.readFileSync(png).toString('base64');
}
/** Cada hoja con su propio perfil de Edge (compartirlo lo deja colgado); si falla, un segundo intento. */
async function dibujar(n, logo) {
	const html = path.join(tmp, n + '.html'), png = path.join(tmp, n + '.png');
	fs.writeFileSync(html, `<!DOCTYPE html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}</style>${HOJAS[n][0](logo)}`);
	for (let v = 1; v < 3 && !fs.existsSync(png); v++) await corre(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', '--user-data-dir=' + path.join(tmp, 'perfil_' + n + v), '--window-size=' + L + ',' + L, '--screenshot=' + png, 'file:///' + html.replace(/\\/g, '/')], 25000);
	if (!fs.existsSync(png)) throw new Error('Edge no dibujó ' + n);
	for (const [f, lado] of HOJAS[n][1]) await ffmpeg(['-i', png, '-vf', `scale=${lado}:${lado}:flags=lanczos,format=${/^(marco|mini)$/.test(n) ? 'rgba' : 'rgb24'}`, '-frames:v', '1', destino(f)]);
}
limpiar().then(logo => Promise.all(Object.keys(HOJAS).map(n => dibujar(n, logo)))).then(() => console.log('Iconos generados en ' + SALIDA), e => { console.error(String(e)); process.exitCode = 1; })
	.finally(() => { try { fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch (e) { /* Edge aún suelta su perfil */ } });
