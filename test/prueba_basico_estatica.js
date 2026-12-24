// Modo básico, revisión estática (Firefox 52): todo lo que carga basico/ se analiza como ES5 estricto con un analizador propio (sin
// dependencias), sin API posteriores a Firefox 52 ni CSS/formatos prohibidos; scripts, temporizadores, localStorage, imágenes y rutas.
// Uso: node test/prueba_basico_estatica.js [carpeta raíz]   (con otra raíz, p. ej. publicar/dist, se omiten las comprobaciones del
// código fuente —temporizadores, localStorage, claves—, que el ofuscado hace irreconocibles).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..');

// ---------------------------------------------------------------- léxico

const PUNTOS = ['>>>=', '...', '===', '!==', '>>>', '<<=', '>>=', '**=', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||',
	'??', '?.', '++', '--', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**',
	'{', '}', '(', ')', '[', ']', ';', ',', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '!', '~', '?', ':', '=', '.'];
const MODERNOS = {'...': 'spread/rest (...)', '=>': 'función flecha', '**': 'operador **', '**=': 'operador **=', '??': 'operador ??',
	'?.': 'encadenado opcional ?.', '&&=': '&&=', '||=': '||=', '??=': '??='};
const RESERVADAS = new Set(('break case catch continue debugger default delete do else finally for function if in instanceof new return ' +
	'switch this throw try typeof var void while with class const enum export extends import super null true false let yield').split(' '));

function lexico(codigo) {
	const re = {
		blanco: /(?:[\s\uFEFF\u00A0]|\/\/[^\n\r\u2028\u2029]*|\/\*[\s\S]*?\*\/)+/y,
		id: /[A-Za-z_$\u00AA-\uFFDC][A-Za-z0-9_$\u00AA-\uFFDC]*/y,
		num: /(?:0[xX][0-9a-fA-F]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/y,
		cadena: /"(?:[^"\\\n\r]|\\(?:\r\n|[\s\S]))*"|'(?:[^'\\\n\r]|\\(?:\r\n|[\s\S]))*'/y,
		regex: /\/((?:[^\\\/\[\n\r]|\\.|\[(?:[^\]\\\n\r]|\\.)*\])+)\/([A-Za-z]*)/y
	};
	let pos = 0, linea = 1;
	const probar = (r, p) => { r.lastIndex = p; const m = r.exec(codigo); return m; };
	const error = (msg, l) => { const e = new Error(msg); e.linea = l || linea; throw e; };
	function siguiente() {
		let nl = false;
		const b = probar(re.blanco, pos);
		if (b) {
			const saltos = b[0].split('\n').length - 1;
			nl = saltos > 0 || /[\r\u2028\u2029]/.test(b[0]);
			linea += saltos;
			pos = re.blanco.lastIndex;
		}
		const t = {tipo: 'fin', v: '', nl, pos, linea};
		if (pos >= codigo.length) return t;
		const c = codigo[pos];
		let m;
		if (c === '`') error('plantilla de cadena (`)');
		if (c === '"' || c === "'") {
			m = probar(re.cadena, pos);
			if (!m) error('cadena sin cerrar');
			t.tipo = 'str';
			t.v = m[0].slice(1, -1).replace(/\\(["'\\\/])/g, '$1');
			if (/(^|[^\\])(\\\\)*\\u\{/.test(m[0])) error('escape \\u{...}');
			pos += m[0].length;
			linea += m[0].split('\n').length - 1;
			return t;
		}
		if ((m = probar(re.num, pos)) && (c !== '.' || /\d/.test(codigo[pos + 1]))) {
			pos += m[0].length;
			if (/[A-Za-z_$0-9]/.test(codigo[pos] || '')) error('número no válido en ES5 (binario, octal ES6, separador o BigInt)');
			t.tipo = 'num';
			t.v = m[0];
			return t;
		}
		if ((m = probar(re.id, pos))) {
			pos += m[0].length;
			t.tipo = 'id';
			t.v = m[0];
			return t;
		}
		for (const p of PUNTOS) {
			if (codigo.startsWith(p, pos) && !(p === '?.' && /\d/.test(codigo[pos + 2] || ''))) {
				if (MODERNOS[p]) error(MODERNOS[p]);
				pos += p.length;
				t.tipo = 'p';
				t.v = p;
				return t;
			}
		}
		return error('carácter inesperado ' + JSON.stringify(c));
	}
	function regex(t) {
		const m = probar(re.regex, t.pos);
		if (!m) error('expresión regular no válida', t.linea);
		if (!/^(?!.*(.).*\1)[gim]*$/.test(m[2])) error('bandera de expresión regular no ES5: ' + m[2], t.linea);
		if (/\(\?<|\\[pP]\{|\\k</.test(m[1])) error('lookbehind, grupo con nombre o \\p{} en expresión regular', t.linea);
		pos = t.pos + m[0].length;
		return {tipo: 'regex', v: m[0], nl: t.nl, pos: t.pos, linea: t.linea};
	}
	return {siguiente, regex, error};
}

// ---------------------------------------------------------------- sintaxis ES5 (descendente recursivo)

const PRECEDENCIA = {'||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '===': 6, '!==': 6, '<': 7, '>': 7, '<=': 7, '>=': 7,
	instanceof: 7, in: 7, '<<': 8, '>>': 8, '>>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10};
const ASIGNA = new Set('= += -= *= /= %= <<= >>= >>>= &= |= ^='.split(' '));

/** Analiza un .js como ES5. Devuelve lo que usa: {error, miembros, globales, cadenas, llamadas, almacen, varLiteral}. */
function analizar(codigo) {
	const u = {error: null, miembros: [], globales: [], cadenas: [], llamadas: [], varLiteral: {}};
	const lx = lexico(codigo);
	let tok, intentos = 0, funcion = null, enReloj = 0;
	const avanzar = () => { const t = tok; tok = lx.siguiente(); return t; };
	const es = v => (tok.tipo === 'p' || tok.tipo === 'id') && tok.v === v;
	const si = v => { if (es(v)) { avanzar(); return true; } return false; };
	const fallo = msg => lx.error(msg || ('sintaxis no ES5 cerca de ' + JSON.stringify(tok.v || 'fin')), tok.linea);
	const exigir = v => { if (!si(v)) fallo('se esperaba ' + v + ' y hay ' + JSON.stringify(tok.v || 'fin') + ' (sintaxis no ES5)'); };
	const nombre = () => {
		if (tok.tipo !== 'id' || RESERVADAS.has(tok.v)) fallo('nombre no válido en ES5: ' + JSON.stringify(tok.v) + ' (destructuring, let/const/class...)');
		return avanzar().v;
	};
	const puntoYComa = () => { if (!si(';') && !es('}') && tok.tipo !== 'fin' && !tok.nl) fallo(); };
	const uso = extra => Object.assign({linea: tok.linea, enTry: intentos > 0, fn: funcion, enReloj: enReloj > 0}, extra);

	function sentencia() {
		if (tok.tipo === 'p') {
			if (es('{')) return bloque();
			if (si(';')) return;
		} else if (tok.tipo === 'id') {
			switch (tok.v) {
				case 'var': avanzar(); declaraciones(false); return puntoYComa();
				case 'function': avanzar(); return cuerpoFuncion(nombre());
				case 'if': avanzar(); parentesis(); sentencia(); if (si('else')) sentencia(); return;
				case 'for': avanzar(); return bucleFor();
				case 'while': avanzar(); parentesis(); return sentencia();
				case 'do': avanzar(); sentencia(); exigir('while'); parentesis(); si(';'); return;
				case 'continue': case 'break':
					avanzar();
					if (tok.tipo === 'id' && !tok.nl && !RESERVADAS.has(tok.v)) avanzar();
					return puntoYComa();
				case 'return':
					avanzar();
					if (!es(';') && !es('}') && tok.tipo !== 'fin' && !tok.nl) expresion();
					return puntoYComa();
				case 'throw': avanzar(); expresion(); return puntoYComa();
				case 'with': return fallo('with (prohibido en modo estricto)');
				case 'switch':
					avanzar(); parentesis(); exigir('{');
					while (!si('}')) {
						if (si('case')) expresion(); else exigir('default');
						exigir(':');
						while (!es('case') && !es('default') && !es('}')) sentencia();
					}
					return;
				case 'try': {
					avanzar();
					intentos++; bloque(); intentos--;
					let algo = false;
					if (si('catch')) { exigir('('); nombre(); exigir(')'); bloque(); algo = true; }
					if (si('finally')) { bloque(); algo = true; }
					if (!algo) fallo('try sin catch ni finally');
					return;
				}
				case 'debugger': avanzar(); return puntoYComa();
			}
		}
		const e = expresion();
		if (e.k === 'id' && si(':')) return sentencia();
		puntoYComa();
	}
	function bloque() { exigir('{'); while (!si('}')) { if (tok.tipo === 'fin') fallo('falta }'); sentencia(); } }
	function parentesis() { exigir('('); expresion(); exigir(')'); }
	function declaraciones(sinIn) {
		do {
			const n = nombre();
			if (si('=')) {
				const e = asignacion(sinIn);
				if (e.k === 'str') u.varLiteral[n] = e.lit;
			}
		} while (si(','));
	}
	function bucleFor() {
		exigir('(');
		if (si('var')) declaraciones(true);
		else if (!es(';')) expresion(true);
		if (si('in')) expresion();
		else {
			exigir(';');
			if (!es(';')) expresion();
			exigir(';');
			if (!es(')')) expresion();
		}
		exigir(')');
		sentencia();
	}
	function cuerpoFuncion(n) {
		const antes = [intentos, funcion];
		intentos = 0;
		funcion = n;
		exigir('(');
		if (!es(')')) {
			do nombre(); while (si(','));
		}
		exigir(')');
		bloque();
		intentos = antes[0];
		funcion = antes[1];
	}
	function expresion(sinIn) {
		let e = asignacion(sinIn);
		while (si(',')) e = asignacion(sinIn);
		return e;
	}
	function asignacion(sinIn) {
		const e = condicional(sinIn);
		if (tok.tipo === 'p' && ASIGNA.has(tok.v)) {
			if (e.k !== 'id' && e.k !== 'miembro') fallo('destino de asignación no válido (¿destructuring?)');
			avanzar();
			const reloj = e.k === 'miembro' && e.nombre === 'reloj' && e.obj === 'BASICO';
			if (reloj) enReloj++;
			asignacion(sinIn);
			if (reloj) enReloj--;
			return {k: 'otro'};
		}
		return e;
	}
	function condicional(sinIn) {
		let e = binaria(0, sinIn);
		if (si('?')) {
			asignacion();
			exigir(':');
			asignacion(sinIn);
			e = {k: 'otro'};
		}
		return e;
	}
	function binaria(minimo, sinIn) {
		let e = unaria();
		for (;;) {
			const p = (tok.tipo === 'p' || tok.tipo === 'id') && Object.prototype.hasOwnProperty.call(PRECEDENCIA, tok.v) ? PRECEDENCIA[tok.v] : 0;
			if (!p || p <= minimo || (sinIn && tok.v === 'in')) return e;
			const mas = avanzar().v === '+';
			binaria(p, sinIn);
			e = {k: 'otro', lit: mas ? e.lit : undefined};   // "a" + x conserva el prefijo literal
		}
	}
	function unaria() {
		if ((tok.tipo === 'p' && /^(\+|-|!|~|\+\+|--)$/.test(tok.v)) || es('typeof') || es('void') || es('delete')) {
			avanzar();
			unaria();
			return {k: 'otro'};
		}
		let e = sufijos();
		if ((es('++') || es('--')) && !tok.nl) { avanzar(); e = {k: 'otro'}; }
		return e;
	}
	function argumentos() {
		const lista = [];
		exigir('(');
		if (!es(')')) {
			do lista.push(asignacion()); while (si(','));   // coma final: falla en el siguiente argumento
		}
		exigir(')');
		return lista;
	}
	function sufijos() {
		let e;
		if (si('new')) {
			e = sufijosDe(es('new') ? sufijos() : primaria(), false);
			if (es('(')) argumentos();
			e = {k: 'otro'};
		} else {
			e = primaria();
		}
		return sufijosDe(e, true);
	}
	function sufijosDe(e, llamadas) {
		for (;;) {
			if (si('.')) {
				if (tok.tipo !== 'id') fallo();
				const n = tok.v;
				e = miembro(e, n);
				avanzar();
			} else if (si('[')) {
				const i = expresion();
				e = (i.k === 'str') ? miembro(e, i.lit) : {k: 'miembro', nombre: null, obj: e.nombre};
				exigir(']');
			} else if (llamadas && es('(')) {
				const registro = uso({nombre: e.nombre, miembro: e.k === 'miembro', obj: e.obj});
				const args = argumentos();
				registro.arg = args[0];
				u.llamadas.push(registro);
				e = {k: 'otro'};
			} else {
				return e;
			}
		}
	}
	function miembro(objeto, n) {
		u.miembros.push(uso({nombre: n, obj: objeto.nombre}));
		return {k: 'miembro', nombre: n, obj: objeto.nombre};
	}
	function primaria() {
		if (tok.tipo === 'p' && (tok.v === '/' || tok.v === '/=')) {
			lx.regex(tok);
			tok = lx.siguiente();
			return {k: 'otro'};
		}
		if (tok.tipo === 'num') { avanzar(); return {k: 'otro'}; }
		if (tok.tipo === 'str') {
			u.cadenas.push({v: tok.v, linea: tok.linea});
			return {k: 'str', lit: avanzar().v};
		}
		if (si('(')) {
			const e = expresion();
			exigir(')');
			return e;
		}
		if (si('[')) {
			while (!si(']')) {
				if (si(',')) continue;
				asignacion();
				if (!es(']')) exigir(',');
			}
			return {k: 'otro'};
		}
		if (si('{')) return objeto();
		if (tok.tipo !== 'id') return fallo();
		if (si('function')) {
			const n = tok.tipo === 'id' ? nombre() : null;
			cuerpoFuncion(n);
			return {k: 'otro'};
		}
		if (tok.v === 'this' || tok.v === 'null' || tok.v === 'true' || tok.v === 'false') return {k: 'otro', nombre: avanzar().v};
		if (!RESERVADAS.has(tok.v)) u.globales.push(uso({nombre: tok.v}));
		const n = nombre();
		return {k: 'id', nombre: n};
	}
	function objeto() {
		while (!si('}')) {
			if (tok.tipo !== 'id' && tok.tipo !== 'str' && tok.tipo !== 'num') fallo('clave de objeto no ES5 (¿propiedad calculada?)');
			const clave = avanzar();
			if (si(':')) asignacion();
			else if ((clave.v === 'get' || clave.v === 'set') && tok.tipo !== 'p') {
				avanzar();
				cuerpoFuncion(null);
			} else fallo('propiedad abreviada o método en un objeto (' + clave.v + ')');
			if (!es('}')) exigir(',');
		}
		return {k: 'otro'};
	}

	try {
		tok = lx.siguiente();
		while (tok.tipo !== 'fin') sentencia();
	} catch (e) {
		if (e.linea === undefined) throw e;
		u.error = {linea: e.linea, msg: e.message};
	}
	return u;
}

// ---------------------------------------------------------------- API posteriores a Firefox 52 (y lo que basico/ no puede usar)

const API_MIEMBROS = new Set(('flat flatMap replaceAll matchAll fromEntries trimStart trimEnd finally allSettled hasOwn replaceChildren ' +
	'toggleAttribute getRootNode findLast findLastIndex toSorted toReversed toSpliced groupBy clipboard randomUUID requestSubmit ' +
	'setPointerCapture releasePointerCapture').split(' '));
const API_GLOBALES = new Set(('AbortController AbortSignal IntersectionObserver ResizeObserver PointerEvent structuredClone globalThis ' +
	'queueMicrotask requestIdleCallback BigInt WeakRef FinalizationRegistry AggregateError ReadableStream customElements').split(' '));
const PROPIO_PROHIBIDO = new Set(('Promise fetch XMLHttpRequest WebSocket sendBeacon setInterval FontFace getContext CanvasRenderingContext2D ' +
	'AudioContext webkitAudioContext').split(' '));
const ESTILOS_PROHIBIDOS = new Set('filter backdropFilter boxShadow textShadow mixBlendMode willChange animation aspectRatio gap grid'.split(' '));
const TEMPORIZADORES = new Set('setTimeout setInterval requestAnimationFrame'.split(' '));
const CLAVES_LECTURA = new Set('trika.mazos trika.mazoActivo trika.nivelIA trika.bonos trika.progreso trika.opciones'.split(' '));
const SCRIPTS_PROHIBIDOS = /(^js\/lib\/|jaws|howler|\/main\.js$|\/fx\.js$|gauge|\/card\.js$|images\.js$|pantalla|viewer|\/sound\.js$|settings\.js$|tutorial|^js\/red\/|peerjs|transporte|nfc|historial|estadistic|central|lector|chips)/i;

// en el código compartido: usos comprobados antes de llamar y en rutas que el modo básico no ejecuta -> aviso, no fallo
const COMPARTIDO_PROTEGIDO = [
	{archivo: 'js/interfaz/mazos.js', api: 'clipboard', motivo: 'protegido con if (navigator.clipboard) y solo al exportar mazos, pantalla que el modo básico no tiene'}
];

// ---------------------------------------------------------------- CSS

/** Reglas de una hoja: [{selector, fotogramas, decls: [[prop, valor]]}] y las reglas @ encontradas. */
function partirCSS(css) {
	const reglas = [], arrobas = [];
	css = css.replace(/\/\*[\s\S]*?\*\//g, '');
	(function nivel(texto, fotogramas) {
		let i = 0;
		while (i < texto.length) {
			const abre = texto.indexOf('{', i);
			if (abre < 0) { texto.slice(i).split(';').forEach(s => { if (s.trim()[0] === '@') arrobas.push(s.trim()); }); return; }
			let cabeza = texto.slice(i, abre);
			cabeza.split(';').slice(0, -1).forEach(s => { if (s.trim()) arrobas.push(s.trim()); });
			cabeza = cabeza.split(';').pop().trim();
			let n = 1, j = abre + 1;
			for (; j < texto.length && n; j++) n += texto[j] === '{' ? 1 : texto[j] === '}' ? -1 : 0;
			const cuerpo = texto.slice(abre + 1, j - 1);
			if (cabeza[0] === '@') arrobas.push(cabeza);
			if (cuerpo.indexOf('{') >= 0) nivel(cuerpo, fotogramas || /keyframes/.test(cabeza));
			else reglas.push({selector: cabeza, fotogramas, decls: declaraciones(cuerpo)});
			i = j;
		}
	})(css, false);
	return {reglas, arrobas};
}
function declaraciones(cuerpo) {
	return cuerpo.split(';').map(d => d.indexOf(':') < 0 ? null : [d.slice(0, d.indexOf(':')).trim().toLowerCase(), d.slice(d.indexOf(':') + 1).trim()]).filter(Boolean);
}

/** Motivos por los que una hoja de estilos no vale. */
function analizarCSS(css) {
	const fallos = [], {reglas, arrobas} = partirCSS(css);
	arrobas.forEach(a => { if (/^@(font-face|import)/i.test(a)) fallos.push('regla ' + a.split(/\s/)[0]); });
	reglas.forEach(r => {
		const donde = ' en «' + r.selector + '»';
		const mal = m => fallos.push(m + donde);
		if (/:(is|has|where|focus-visible)\b/.test(r.selector)) mal('selector moderno');
		r.decls.forEach(([p, v]) => {
			const prop = p.replace(/^-(webkit|moz|ms|o)-/, ''), bajo = v.toLowerCase();
			if (/^(inset|aspect-ratio|gap|row-gap|column-gap|grid(-.*)?|filter|backdrop-filter|text-shadow|mix-blend-mode|background-blend-mode|place-(items|content|self))$/.test(prop)) mal('propiedad prohibida ' + p);
			if (/(^|[^-\w])(min|max|clamp|env)\(/.test(bajo)) mal('función CSS prohibida ' + p + ': ' + v);
			if (/\d(dvh|dvw|svh|lvh)\b/.test(bajo)) mal('unidad prohibida ' + p + ': ' + v);
			if (prop === 'display' && /grid|contents/.test(bajo)) mal('display: ' + v);
			if (prop === 'box-shadow') {
				bajo.replace(/(rgb|hsl)a?\([^)]*\)/g, '').replace(/#[0-9a-f]+/g, '').split(',').forEach(capa => {
					const largos = capa.match(/(^|\s)-?[\d.]+[a-z%]*/g) || [];
					if (largos.length > 2 && parseFloat(largos[2]) > 0) mal('box-shadow difuso');
				});
			}
			if (/^animation/.test(prop) && /infinite/.test(bajo)) mal('animación infinita');
			if (prop === 'will-change' && !/\.anim\b/.test(r.selector)) mal('will-change permanente');
			if (/gradient\(/.test(bajo) && (r.fotogramas || r.decls.some(d => /^(-\w+-)?(animation|transition)/.test(d[0])))) mal('degradado animado');
			if (r.fotogramas && !/^(transform|opacity|animation-timing-function)$/.test(prop)) mal('se anima ' + p);
			if (prop === 'transition' && bajo !== 'none') {
				bajo.split(/,(?![^(]*\))/).forEach(parte => {
					const palabras = parte.trim().split(/\s+/);
					if (!/^(transform|opacity)$/.test(palabras[0])) mal('transición de ' + palabras[0]);
					const t = palabras.find(x => /^[\d.]+m?s$/.test(x));
					const ms = t ? (/ms$/.test(t) ? parseFloat(t) : parseFloat(t) * 1000) : 0;
					if (ms < 120 || ms > 250) mal('transición de ' + ms + ' ms (120-250)');
				});
			}
		});
	});
	return fallos;
}

// ---------------------------------------------------------------- imágenes

function medidas(archivo) {
	const b = fs.readFileSync(archivo);
	if (b.length > 24 && b.toString('hex', 0, 4) === '89504e47') return [b.readUInt32BE(16), b.readUInt32BE(20)];
	if (b.length > 4 && b.readUInt16BE(0) === 0xFFD8) {
		for (let i = 2; i + 9 < b.length && b[i] === 0xFF; i += 2 + b.readUInt16BE(i + 2))
			if (b[i + 1] >= 0xC0 && b[i + 1] <= 0xC2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
	}
	return null;
}

function listar(dir) {
	if (!fs.existsSync(dir)) return [];
	return [].concat(...fs.readdirSync(dir, {withFileTypes: true}).map(e => e.isDirectory() ? listar(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

// ---------------------------------------------------------------- la revisión

/** Revisa el Modo básico de la carpeta `raiz`. @return {{fallos: string[], avisos: string[], resumen: string}} */
function revisar(raiz) {
	raiz = path.resolve(raiz || RAIZ);
	const fuente = raiz === path.resolve(RAIZ);
	const fallos = [], avisos = [], basico = path.join(raiz, 'basico');
	const rel = f => path.relative(raiz, f).split(path.sep).join('/');
	const leer = r => fs.readFileSync(path.join(raiz, r), 'utf8');
	const hay = r => fs.existsSync(path.join(raiz, r));
	const scripts = new Set(listar(path.join(basico, 'js')).concat(listar(path.join(basico, 'datos'))).map(rel).filter(r => /\.js$/.test(r)));
	const enBasico = s => path.posix.normalize('basico/' + s);
	const inline = [], referencias = [];
	let orden = null;

	if (!hay('basico/js/adaptador.js')) return {fallos: ['falta basico/js/adaptador.js en ' + raiz], avisos, resumen: ''};
	{
		const sb = {};
		vm.createContext(sb);
		sb.self = vm.runInContext('this', sb);
		vm.runInContext(leer('basico/js/adaptador.js'), sb);
		orden = Array.from(vm.runInContext('BASICO.SCRIPTS', sb)).map(enBasico);
		orden.forEach(s => scripts.add(s));
	}

	// index.html: estilos, scripts, rutas
	let html = null;
	if (!hay('basico/index.html')) fallos.push('falta basico/index.html (pendiente de escribir)');
	else {
		html = leer('basico/index.html').replace(/<!--[\s\S]*?-->/g, '');
		const srcs = [];
		html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (todo, atributos, cuerpo) => {
			const m = /\bsrc\s*=\s*["']([^"']+)["']/.exec(atributos);
			if (m) { srcs.push(m[1]); referencias.push(['basico/index.html', m[1], ['basico']]); }
			else inline.push(cuerpo);
			return '';
		});
		srcs.forEach(s => scripts.add(enBasico(s.split('?')[0])));
		const cargados = srcs.map(enBasico);
		let n = 0;
		cargados.forEach(s => { if (s === orden[n]) n++; });
		if (n < orden.length) fallos.push('index.html no carga BASICO.SCRIPTS en orden: se corta en ' + orden[n]);
		html = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (todo, css) => { analizarCSS(css).forEach(f => fallos.push('index.html: ' + f)); return ''; });
		html.replace(/\bstyle\s*=\s*"([^"]*)"/gi, (todo, css) => analizarCSS('x{' + css + '}').forEach(f => fallos.push('index.html (style): ' + f)));
		if (/<canvas\b/i.test(html)) fallos.push('index.html: <canvas>');
		html.replace(/\b(?:src|href)\s*=\s*["']([^"']*)["']/gi, (todo, v) => referencias.push(['basico/index.html', v, ['basico']]));
	}

	// hojas de estilos
	listar(basico).map(rel).filter(r => /\.css$/.test(r)).forEach(r => {
		const css = leer(r);
		analizarCSS(css).forEach(f => fallos.push(r + ': ' + f));
		css.replace(/url\(\s*["']?([^"')]*)["']?\s*\)/g, (todo, v) => referencias.push([r, v, [path.posix.dirname(r)]]));
	});
	if (!listar(basico).some(f => /basico\.css$/.test(f))) fallos.push('falta basico/basico.css (pendiente de escribir)');

	// JavaScript
	const lista = Array.from(scripts).sort();
	let analizados = 0;
	const todos = lista.map(r => {
		if (!hay(r)) { fallos.push('falta ' + r); return null; }
		return [r, leer(r)];
	}).filter(Boolean).concat(inline.map((c, i) => ['basico/index.html#script' + (i + 1), c]));

	todos.forEach(([r, codigo]) => {
		const propio = /^basico\//.test(r), quien = propio ? r : 'COMPARTIDO ' + r;
		const u = analizar(codigo);
		analizados++;
		if (!propio && SCRIPTS_PROHIBIDOS.test(r)) fallos.push('script prohibido cargado: ' + r);
		if (u.error) {
			fallos.push(quien + ':' + u.error.linea + ': ' + u.error.msg);
			return;
		}
		const mal = (x, t) => fallos.push(quien + ':' + x.linea + ': ' + t);
		u.miembros.forEach(m => {
			const protegido = COMPARTIDO_PROTEGIDO.find(x => x.archivo === r && x.api === m.nombre);
			if (protegido) {
				const texto = 'aviso: COMPARTIDO ' + r + ': .' + m.nombre + ' (' + protegido.motivo + ')';
				if (avisos.indexOf(texto) < 0) avisos.push(texto);
			} else if (API_MIEMBROS.has(m.nombre)) mal(m, 'API posterior a Firefox 52: .' + m.nombre);
			if (propio && PROPIO_PROHIBIDO.has(m.nombre)) mal(m, 'no permitido en basico/: .' + m.nombre);
			if (propio && m.obj === 'style' && ESTILOS_PROHIBIDOS.has(m.nombre)) mal(m, 'estilo prohibido desde JS: style.' + m.nombre);
		});
		u.globales.forEach(g => {
			if (API_GLOBALES.has(g.nombre)) mal(g, 'API posterior a Firefox 52: ' + g.nombre);
			if (propio && PROPIO_PROHIBIDO.has(g.nombre)) mal(g, 'no permitido en basico/: ' + g.nombre);
		});
		u.cadenas.forEach(c => {
			if (API_GLOBALES.has(c.v) || (!fuente && API_MIEMBROS.has(c.v) && /[A-Z]/.test(c.v))) mal(c, 'nombre de API posterior a Firefox 52 en una cadena: ' + c.v);
			if (/^pointer(down|up|move|cancel|enter|leave)$/.test(c.v)) mal(c, 'Pointer Events: ' + c.v);
			if (!propio) return;
			if (/\.(webp|woff2?|ttf|otf)\b/i.test(c.v)) mal(c, 'formato prohibido: ' + c.v);
			if (/^(https?:|wss?:|\/\/)/i.test(c.v) && c.v !== 'http://www.w3.org/2000/svg') mal(c, 'URL externa: ' + c.v);
			if (c.v === 'canvas' || /<canvas/i.test(c.v)) mal(c, 'canvas');
			if (/^\/[\w.-]+/.test(c.v)) mal(c, 'ruta absoluta: ' + c.v);
			if (/^[\w.\/-]+\.(js|png|jpg|wav|css|html)$/.test(c.v) && !/^\.[^.\/]/.test(c.v) && c.v[0] !== '-')
				referencias.push([r, c.v, ['basico', 'basico/js', 'sounds']]);
			else if (/^(\.\.\/)?(img|sounds)\/([\w-]+\/)*$/.test(c.v)) referencias.push([r, c.v, ['basico']]);
		});
		if (!propio || !fuente || /^basico\/datos\//.test(r)) return;

		// temporizadores: solo dentro de BASICO.reloj (diag.js y los demás pasan por él)
		u.llamadas.filter(x => TEMPORIZADORES.has(x.nombre) && !x.enReloj).forEach(x => mal(x, x.nombre + ' fuera de BASICO.reloj'));
		u.miembros.filter(x => TEMPORIZADORES.has(x.nombre) && !x.enReloj && !(r === 'basico/js/adaptador.js' && x.nombre === 'requestAnimationFrame'))
			.forEach(x => mal(x, x.nombre + ' fuera de BASICO.reloj'));
		u.globales.filter(x => TEMPORIZADORES.has(x.nombre) && !x.enReloj).forEach(x => mal(x, x.nombre + ' fuera de BASICO.reloj'));

		// localStorage: dentro de try (o en una función que solo se llama dentro de try) y solo las claves permitidas
		const protegido = x => x.enTry || (x.fn !== null && u.llamadas.some(l => l.nombre === x.fn) &&
			u.llamadas.filter(l => l.nombre === x.fn && !l.miembro).every(l => l.enTry));
		u.miembros.filter(x => x.nombre === 'localStorage' && !protegido(x)).forEach(x => mal(x, 'localStorage fuera de try/catch'));
		u.globales.filter(x => x.nombre === 'localStorage' && !protegido(x)).forEach(x => mal(x, 'localStorage fuera de try/catch'));
		u.llamadas.filter(x => x.miembro && /^(get|set|remove)Item$/.test(x.nombre)).forEach(x => {
			if (!protegido(x)) mal(x, x.nombre + ' fuera de try/catch');
			if (x.nombre === 'getItem') return;
			const a = x.arg, clave = a && (a.lit !== undefined ? a.lit : u.varLiteral[a.nombre]);
			if (typeof clave !== 'string' || clave.indexOf('trika.basico.') !== 0) mal(x, x.nombre + ' con una clave que no es claramente trika.basico.*');
		});
		u.cadenas.filter(c => /^trika\./.test(c.v)).forEach(c => {
			if (c.v.indexOf('trika.basico.') !== 0 && !CLAVES_LECTURA.has(c.v)) mal(c, 'clave no permitida: ' + c.v);
		});
	});

	// rutas relativas y existentes
	referencias.forEach(([desde, ref, bases]) => {
		const limpia = ref.split(/[?#]/)[0];
		if (!limpia || /^(data:|#)/.test(ref)) return;
		if (/^(https?:|\/\/)/i.test(ref)) { fallos.push(desde + ': URL externa ' + ref); return; }
		if (limpia[0] === '/') { fallos.push(desde + ': ruta absoluta ' + ref); return; }
		if (/\.webp$/i.test(limpia)) fallos.push(desde + ': WebP ' + ref);
		if (!bases.some(b => hay(path.posix.normalize(b + '/' + limpia)))) fallos.push(desde + ': no existe ' + ref);
		else if (/\.(png|jpe?g)$/i.test(limpia) && /\.(css|html)$/.test(desde)) {
			const m = medidas(path.join(raiz, path.posix.normalize(bases[0] + '/' + limpia)));
			if (m && (m[0] > 1280 || m[1] > 800)) fallos.push(desde + ': ' + limpia + ' mide ' + m.join('x'));
		}
	});

	// imágenes propias
	let imagenes = 0, peso = 0;
	listar(path.join(basico, 'img')).forEach(f => {
		const r = rel(f);
		if (/manifiesto\.json$/.test(r)) return;
		const bytes = fs.statSync(f).size, m = /\.(png|jpg)$/.test(r) ? medidas(f) : null;
		imagenes++;
		peso += bytes;
		if (!m) fallos.push(r + ': formato no permitido o no legible');
		else if (m[0] > 1024 || m[1] > 1024) fallos.push(r + ': mide ' + m.join('x'));
		if (bytes > 100 * 1024) fallos.push(r + ': pesa ' + Math.round(bytes / 1024) + ' KB');
	});

	return {fallos, avisos, resumen: analizados + ' scripts ES5, ' + imagenes + ' imágenes (' + (peso / 1048576).toFixed(1) + ' MB)'};
}

module.exports = {analizar, analizarCSS, revisar};

if (require.main === module) {
	const t0 = Date.now(), r = revisar(process.argv[2]);
	console.log('Modo básico (estática): ' + (r.fallos.length ? r.fallos.length + ' FALLOS' : 'OK') + ' · ' + r.resumen + ' · ' +
		((Date.now() - t0) / 1000).toFixed(1) + ' s');
	r.avisos.concat(r.fallos.slice(0, 30)).forEach(f => console.log('  ' + f));
	process.exitCode = r.fallos.length ? 1 : 0;
}
