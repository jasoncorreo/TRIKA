// Página de revisión que se abre desde Pruebas → Aventura: copia tools/aventura/revisar_aventura.html (solo en la PC de Yei) en revision/index.html.
// Uso: npm run revision   (antes, si cambiaron personajes o historia: node tools/aventura/revisar_aventura.js)
// La copia se publica con el juego, así que no nombra las rarezas reservadas ni usa archivos que no se publican, y solo se abre desde el menú
// de Pruebas (sessionStorage «trika.revisor»). Eso evita entradas sin querer; NO es seguridad: el archivo es público.
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), ORIGEN = path.join(__dirname, 'aventura/revisar_aventura.html'), DESTINO = path.join(RAIZ, 'revision/index.html');
const PUERTA = '<meta name="robots" content="noindex, nofollow">\n<script>\n(function() { var ok = false; try { ok = sessionStorage.getItem("trika.revisor") === "1"; } catch (e) {} if (!ok) location.replace("../index.html"); })();\n</script>\n';

/** Convierte la página de trabajo en la que se publica. */
function convertir(html) {
	const cambia = (de, a) => { if (!html.includes(de)) throw new Error('la plantilla cambió, no encuentro: ' + de); html = html.replace(de, () => a); };
	const m = /var D = (\{[\s\S]*?\});\r?\n/.exec(html);
	if (!m) throw new Error('la página no trae datos');
	const D = JSON.parse(m[1]);
	D.reparto.rarezas[6] = D.reparto.rarezas[7] = 'Reservada';
	Object.keys(D.reparto.sets).forEach(k => D.reparto.sets[k].resto.forEach(c => { if (c.r > 5) c.q = 'Reservada'; }));
	const callar = t => !/rarezas? en secreto|h[ií]per|legendari/i.test(JSON.stringify(t));
	D.hecho = D.hecho.filter(callar); D.estado = D.estado.filter(callar);
	D.P.forEach(p => { p.muestras = (p.muestras || []).filter(f => !/tools\//.test(f)); });
	html = html.replace(m[0], () => 'var D = ' + JSON.stringify(D).replace(/</g, '\\u003c') + ';\n');
	cambia('<meta name="viewport"', PUERTA + '<meta name="viewport"');
	cambia(' Esta página enseña todas las rarezas; el juego, no.', '');
	cambia('$("nav").innerHTML = ', '$("nav").innerHTML = \'<button id="al-juego">← Volver al juego</button>\' + ');
	cambia('if (b.hasAttribute("data-ir"))', 'if (b.id === "al-juego") location.href = "../index.html";\n\telse if (b.hasAttribute("data-ir"))');
	cambia('contar(); ir("inicio");', 'contar(); ir(SEC.some(function(s) { return s[0] === location.hash.slice(1); }) ? location.hash.slice(1) : "inicio");');
	html = html.replace(/\.\.\/\.\.\//g, '../');
	const mal = html.match(/h[ií]per ?rar|legendari|tools\/arte|[A-Z]:\\\\?Users/i);
	const lista = path.join(RAIZ, 'aventura/lore/palabras_reservadas.txt');   // solo en la PC de Yei: aquí nunca se escriben esas palabras
	if (!fs.existsSync(lista)) throw new Error('falta aventura/lore/palabras_reservadas.txt: sin ella no se comprueba el secreto de la saga');
	fs.readFileSync(lista, 'utf8').split(/\s+/).filter(Boolean).forEach(w => { if (new RegExp('\\b' + w + '\\b', 'i').test(html)) throw new Error('la página publicada lleva una palabra reservada'); });
	if (mal) throw new Error('la página publicada no puede llevar: ' + mal[0]);
	return html;
}
module.exports = {convertir};
if (require.main === module) {
	if (!fs.existsSync(ORIGEN)) { console.log('Sin página de trabajo: revision/index.html queda como está.'); process.exit(0); }
	const html = convertir(fs.readFileSync(ORIGEN, 'utf8'));
	fs.mkdirSync(path.dirname(DESTINO), {recursive: true});
	fs.writeFileSync(DESTINO, html);
	console.log('Página de revisión: revision/index.html (' + Math.round(html.length / 1024) + ' KB)');
}
