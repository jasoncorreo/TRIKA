// Pruebas de la puerta con contraseña (functions/_middleware.js) y de la comprobación previa a subir, sin red.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const {mirar, exigirCerrado} = require('./publicar.js');
const CLAVE = 'clave-solo-de-prueba', B = 'https://sitio.pages.dev';

(async () => {
	const {onRequest} = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(__dirname, 'functions/_middleware.js')).toString('base64'));
	let servidos = 0, n = 0;
	const pedir = (ruta, op, env) => onRequest({request: new Request(B + ruta, op), env: env || {CLAVE_TESTERS: CLAVE},
		next: async () => { servidos++; return new Response('JUEGO', {headers: {'content-type': 'text/html', 'cache-control': 'public'}}); }});
	const entrar = clave => pedir('/entrar', {method: 'POST', body: new URLSearchParams({clave})});
	const prueba = async (nombre, f) => { try { await f(); n++; } catch (e) { console.log('FALLO ' + nombre + ': ' + e.message); process.exitCode = 1; } };
	const galleta = async () => (await entrar(CLAVE)).headers.get('set-cookie').split(';')[0];

	await prueba('sin sesión no sirve nada', async () => {
		for (const ruta of ['/', '/index.html', '/codigo-fuente.zip', '/js/motor/engine.js', '/img/0.png', '/%2e%2e/js/x.js', '/entrar'])
			for (const method of ['GET', 'HEAD', 'POST', 'PUT']) if (!(ruta === '/entrar' && method === 'POST')) assert.strictEqual((await pedir(ruta, {method})).status, 401, method + ' ' + ruta);
		assert.strictEqual(servidos, 0);
	});
	await prueba('página para personas, texto para lo demás', async () => {
		const r = await pedir('/', {headers: {accept: 'text/html'}});
		assert(/<form/.test(await r.text()) && /noindex/.test(r.headers.get('x-robots-tag')) && r.headers.get('cache-control') === 'no-store');
		assert(!/<form/.test(await (await pedir('/js/a.js')).text()));
	});
	await prueba('contraseña equivocada', async () => {
		for (const r of await Promise.all(['', 'otra', CLAVE + ' ', CLAVE.toUpperCase()].map(entrar))) assert(r.status === 401 && !r.headers.get('set-cookie'));
	});
	await prueba('contraseña correcta', async () => {
		const r = await entrar(CLAVE), c = r.headers.get('set-cookie');
		assert(r.status === 303 && r.headers.get('location') === '/' && /HttpOnly; Secure; SameSite=Lax/.test(c) && !c.includes(CLAVE));
	});
	await prueba('con sesión sirve el juego, en caché solo privada', async () => {
		const cookie = await galleta(), a = await pedir('/', {headers: {cookie}}), b = await pedir('/img/0.png', {headers: {cookie: 'x=1; ' + cookie}});
		assert(await a.text() === 'JUEGO' && a.headers.get('cache-control') === 'private, no-cache' && b.headers.get('cache-control') === 'private, max-age=86400');
	});
	await prueba('sesión falsificada, caducada o con la contraseña cambiada', async () => {
		const cookie = await galleta(), [nombre, valor] = cookie.split('='), [fecha, firma] = valor.split('.');
		for (const c of [nombre + '=' + (Number(fecha) + 1) + '.' + firma, nombre + '=1000000000000.' + firma, nombre + '=' + fecha + '.' + '0'.repeat(64), nombre + '='])
			assert.strictEqual((await pedir('/', {headers: {cookie: c}})).status, 401);
		assert.strictEqual((await pedir('/', {headers: {cookie}}, {CLAVE_TESTERS: 'otra-clave-de-prueba'})).status, 401);
		const ahora = Date.now; Date.now = () => ahora() + 31 * 86400000;
		try { assert.strictEqual((await pedir('/', {headers: {cookie}})).status, 401); } finally { Date.now = ahora; }
	});
	await prueba('sin contraseña configurada, o corta, queda cerrado', async () => {
		for (const env of [{}, {CLAVE_TESTERS: 'corta'}]) assert.strictEqual((await pedir('/', {}, env)).status, 503);
	});
	await prueba('publicar solo sube si el sitio ya pide la contraseña', async () => {
		const real = globalThis.fetch, log = console.log; console.log = () => {};
		const sube = async f => { globalThis.fetch = async (u, op) => f(String(u), op); try { await exigirCerrado(B); return true; } catch (e) { return false; } };
		try {
			assert.strictEqual(await sube((u, op) => pedir(new URL(u).pathname, op)), true, 'cerrado');
			assert.strictEqual(await sube((u, op) => pedir(new URL(u).pathname, op, {})), false, 'sin contraseña');
			assert.strictEqual(await sube(() => new Response('<title>TRIKA</title>', {headers: {'content-type': 'text/html'}})), false, 'abierto');
			assert.strictEqual(await sube(() => new Response('', {status: 404})), false, '404');
			assert.strictEqual(await sube(() => { throw new Error('ENOTFOUND'); }), false, 'no existe');
			globalThis.fetch = async () => new Response('<title>TRIKA</title>', {headers: {'content-type': 'text/html'}});
			assert.strictEqual((await mirar(B)).estado, 'abierto');
		} finally { globalThis.fetch = real; console.log = log; }
	});
	console.log('acceso con contraseña: ' + n + ' de 8 pruebas correctas');
})();
