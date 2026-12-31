// Nubes del atlas de la Aventura con ChatGPT (Codex): un mar de nubes visto desde arriba, para cubrir un mapa. Solo si el usuario lo pide (regla de Codex).
// Uso: node tools/arte/chatgpt/nubes.js umbra    Original: ../originales/nubes/<id>.png. Aprobada, se reduce a img/aventura/nubes/<id>.webp.
'use strict';
const fs = require('fs'), path = require('path'), C = require('./comun.js');
const RAIZ = path.join(__dirname, '../../..').replace(/\\/g, '/'), SALIDA = RAIZ + '/tools/arte/originales/nubes';
const TONO = {umbra: 'a forest where it is always dusk: warm cream and pale gold light on the tops coming from the upper left, lavender and muted violet in the folds, deep plum only in the narrow gaps',
	mundo: 'the high open sky above a whole world on a clear early morning: soft ivory and pale gold tops lit from the upper left, light blue-grey and faint teal in the folds, airy and luminous, a sense of vast distance; smaller billows than usual because everything is very far below',
	ferrum: 'a clockwork city stopped at seven o\'clock: cool blue-grey storm vapour mixed with steam, muted brass and copper light on the tops coming from the upper left, slate blue in the folds, a few straight wisps of steam; calm, not threatening'};
const MAPA = {mundo: 'mundo.jpg'};
const id = process.argv[2];
if (!TONO[id]) { console.log('Uso: nubes.js ' + Object.keys(TONO).join(' | ')); process.exit(1); }
const texto = `$imagegen Generate exactly ONE landscape image, 1536x1024, opaque. Do not read the repository and do not create, copy or edit any file: only generate the image, then stop.
WHAT IT IS: a cloud cover texture for a fantasy adventure map. The game lays it over the attached map and opens holes in it as places are discovered.
SCENE: a calm, unbroken sea of clouds seen from high above with the same tilted bird's-eye view as the attached map, filling the whole frame edge to edge. Mood and colour: ${TONO[id]}.
COMPOSITION: even density everywhere, no focal point, no horizon, no sky, no ground, no gaps that show land. Billows of varied size, medium and small, soft volumetric edges, a few long wisps. It must still read as clouds when any part of it is cut away.
STYLE: the attached map was painted for this game and is approved: match its hand, brushwork and finish. Semi-realistic hand-painted fantasy digital painting.
AVOID: any text, letters, runes, logos, watermark, frame or border; islands, mountains, trees, birds, sun or moon; photograph, 3D render look, flat cartoon; strong contrast or dark storm clouds.`;
fs.mkdirSync(SALIDA, {recursive: true});
C.ocupar('nubes_' + id);
(async () => {   // si se acabó el cupo, espera y sigue
	for (let k = 0; k < 4; k++) {
		const r = await C.pintar(texto, [RAIZ + '/img/aventura/mapas/' + (MAPA[id] || id + '.webp')], 'nubes_' + id);
		if (r.img) { fs.copyFileSync(r.img, SALIDA + '/' + id + '.png'); console.log('OK ' + id + ' uso ' + r.pct); return; }
		console.log('SIN IMAGEN ' + id + (r.hasta ? ': espero hasta ' + new Date(r.hasta).toTimeString().slice(0, 5) : ' ' + r.error));
		while (r.hasta && Date.now() < r.hasta) await C.espera(10000);
	}
	process.exitCode = 1;
})();
