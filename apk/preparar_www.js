// Copia la versión web a apk/www y le añade los dos scripts que hacen falta para usar el NFC (Capacitor y su plugin).
// La versión web no cambia: esas dos líneas solo existen en la copia. Uso: npm run preparar   (desde apk/)
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.resolve(__dirname, '..'), WWW = path.join(__dirname, 'www');
const COPIAR = ['index.html', 'styles.css', 'favicon.png', 'favicon-128.png', 'manifest.json', 'sw.js', 'LICENSE', 'CREDITOS.md', 'js', 'img', 'sounds', 'fonts', 'basico'];
const NATIVOS = [['@capacitor/core/dist/capacitor.js', 'capacitor.js'], ['@capgo/capacitor-nfc/dist/plugin.js', 'capacitor-nfc.js']];

fs.rmSync(WWW, {recursive: true, force: true});   // carpeta generada: se rehace entera
fs.mkdirSync(path.join(WWW, 'nativo'), {recursive: true});
for (const n of COPIAR) fs.cpSync(path.join(RAIZ, n), path.join(WWW, n), {recursive: true});
for (const [origen, destino] of NATIVOS) fs.copyFileSync(path.join(__dirname, 'node_modules', origen), path.join(WWW, 'nativo', destino));

const indice = path.join(WWW, 'index.html'), html = fs.readFileSync(indice, 'utf8'), marca = html.search(/[ \t]*<script /);
if (marca < 0) throw new Error('index.html no tiene ningún <script>');
fs.writeFileSync(indice, html.slice(0, marca) + NATIVOS.map(n => '\t\t<script src="nativo/' + n[1] + '" type="text/javascript"></script>\n').join('') + html.slice(marca));

const version = (fs.readFileSync(path.join(WWW, 'js/ajustes/version.js'), 'utf8').match(/\d{6}\.\d{4}/) || ['?'])[0];
console.log('apk/www lista (ver ' + version + ')');
