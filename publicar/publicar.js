// Publica TRIKA en el servidor privado (Cloudflare Pages): versión registrada -> construir -> probar -> exigir que esté cerrado -> subir -> comprobar que está cerrado.
// Se detiene en el primer fallo, sin subir nada.
//   npm run publicar                 (desde publicar/)
//   npm run publicar -- --seco       todo menos subir
//   npm run puerta                   sube solo la página de contraseña, sin el juego (una sola vez)
//   npm run comprobar -- <url>       solo pregunta si el sitio está abierto a cualquiera
'use strict';
const fs = require('fs'), path = require('path');
const {spawn} = require('child_process');
const {construir, versionActual, RAIZ} = require('./construir.js');

const CABECERA = 'x-trika-acceso';   // la pone functions/_middleware.js en todo lo que no deja pasar

function leerConfig() {
	const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
	if (!/^[a-z0-9][a-z0-9-]{0,57}$/.test(c.proyecto || '')) throw new Error('config.json: "proyecto" no es un nombre de proyecto de Pages válido');
	if (!/^[A-Za-z0-9._\/-]+$/.test(c.rama || '') || c.rama[0] === '-') throw new Error('config.json: falta "rama" (la rama de producción)');
	if (!/^https:\/\/[a-z0-9-]+\.pages\.dev$/.test(c.direccion || '')) throw new Error('config.json: "direccion" debe ser https://<algo>.pages.dev');
	return c;
}

function comprobarRegistro() {
	const version = versionActual();
	const fila = /^\|\s*(\d{6}\.\d{4})\s*\|/m.exec(fs.readFileSync(path.join(RAIZ, 'docs/VERSIONES.md'), 'utf8'));
	if (!fila || fila[1] !== version)
		throw new Error('js/ajustes/version.js dice ' + version + ' y la primera fila de docs/VERSIONES.md dice ' + (fila ? fila[1] : 'nada') + ': compila antes la versión (npm run compilar, en la raíz)');
	return version;
}

/** Ejecuta un script de Node mostrando su salida; devuelve el texto. Falla si termina con error. */
function ejecutar(args, env) {
	return new Promise((resolver, rechazar) => {
		let salida = '';
		const p = spawn(process.execPath, args, {cwd: __dirname, env: Object.assign({}, process.env, env), stdio: ['inherit', 'pipe', 'pipe']});
		p.stdout.on('data', d => { salida += d; process.stdout.write(d); });
		p.stderr.on('data', d => { salida += d; process.stderr.write(d); });
		p.on('error', rechazar);
		p.on('close', codigo => codigo === 0 ? resolver(salida) : rechazar(new Error(path.basename(args[0]) + ' terminó con error ' + codigo)));
	});
}

function wranglerLocal() {
	const ruta = path.join(__dirname, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
	if (!fs.existsSync(ruta)) throw new Error('falta wrangler en publicar/ (ver LEEME.md, «Una sola vez»)');
	return ruta;
}

// ---------- ¿está cerrado el sitio? ----------
/** Pide una URL sin sesión ni cookies y dice qué ve cualquiera: {estado: 'protegido' | 'abierto' | 'dudoso', detalle, noindex}. */
async function mirar(url) {
	let actual = url;
	for (let salto = 0; salto < 5; salto++) {
		let r;
		try {
			r = await fetch(actual, {redirect: 'manual', signal: AbortSignal.timeout(15000)});
		} catch (e) {
			return {estado: 'dudoso', detalle: 'sin respuesta (' + (e.cause && e.cause.code || e.message) + ')'};
		}
		const acceso = r.headers.get(CABECERA);
		if (r.status === 401 && acceso === 'clave') return {estado: 'protegido', detalle: 'pide la contraseña'};
		if (acceso === 'sin-clave') return {estado: 'dudoso', detalle: 'cerrado para todos: falta la contraseña o tiene menos de 12 caracteres'};
		const destino = r.headers.get('location');
		if (r.status >= 300 && r.status < 400 && destino) {
			actual = new URL(destino, actual).href;
			continue;
		}
		if (r.status !== 200) return {estado: 'dudoso', detalle: 'HTTP ' + r.status};
		const cabecera = /noindex/i.test(r.headers.get('x-robots-tag') || '');
		let cuerpo = '', tipo = r.headers.get('content-type') || '';
		if (/html/i.test(tipo)) cuerpo = await r.text();
		else await r.body.cancel();
		const noindex = cabecera || /<meta[^>]+name="robots"[^>]+noindex/i.test(cuerpo);
		const juego = /id="gameCanvas"|<title>TRIKA<\/title>/.test(cuerpo) || (/\.zip$/.test(new URL(actual).pathname) && /zip|octet-stream/i.test(tipo));
		return {estado: juego ? 'abierto' : 'dudoso', detalle: 'HTTP 200' + (juego ? '' : ', pero no parece el juego'), noindex};
	}
	return {estado: 'dudoso', detalle: 'demasiadas redirecciones'};
}

/** Comprueba la portada y el zip del código de cada dirección. Devuelve 0 (cerrado), 1 (no se sabe) o 2 (ABIERTO). */
async function comprobar(urls, reintentos) {
	let peor = 0;
	for (const base of urls) {
		for (const url of [new URL('/', base).href, new URL('/codigo-fuente.zip', base).href]) {
			let r = await mirar(url);
			for (let i = 0; i < (reintentos || 0) && r.estado === 'dudoso'; i++) {   // recién subido puede tardar en responder
				await new Promise(s => setTimeout(s, 5000));
				r = await mirar(url);
			}
			console.log((r.estado === 'protegido' ? 'Cerrado   ' : r.estado === 'abierto' ? 'ABIERTO   ' : 'Sin saber ') + url + ' (' + r.detalle + ')');
			if (r.noindex === false) console.log('  AVISO: responde sin noindex (los buscadores podrían indexarlo)');
			peor = Math.max(peor, r.estado === 'abierto' ? 2 : r.estado === 'dudoso' ? 1 : 0);
		}
	}
	if (peor === 2) {
		const raya = '!'.repeat(72);
		console.log('\n' + [raya, raya, '!!  EL SITIO ESTÁ ABIERTO: cualquiera con la dirección puede jugar.',
			'!!  Revisa «Fail closed» y la contraseña (LEEME.md, «Preparar', '!!  Cloudflare») y vuelve a ejecutar: npm run comprobar -- <url>', raya, raya].join('\n'));
	} else if (peor === 1)
		console.log('No se ha podido confirmar que el sitio esté cerrado: ábrelo en una ventana privada del navegador y vuelve a comprobar.');
	else
		console.log('El sitio pide la contraseña: correcto.');
	return peor;
}

/** Direcciones que hay que comprobar: las que imprime wrangler, la de producción de cada una y la del proyecto. */
function direcciones(salida, direccion) {
	const lista = new Set([direccion]);
	for (const u of salida.match(/https:\/\/[a-z0-9.-]+\.pages\.dev/gi) || []) {
		const partes = new URL(u).hostname.split('.');
		if (partes.length > 3) lista.add('https://' + partes.slice(-3).join('.'));
		lista.add(u);
	}
	return [...lista];
}

/** Antes de subir: la dirección ya tiene que pedir la contraseña y rechazar una equivocada. Así el juego nunca queda abierto. */
async function exigirCerrado(direccion) {
	const r = await mirar(direccion + '/');
	console.log((r.estado === 'protegido' ? 'Cerrado   ' : 'SIN PROTEGER ') + direccion + '/ (' + r.detalle + ')');
	if (r.estado !== 'protegido') throw new Error('el sitio no pide todavía la contraseña. No se ha subido nada (LEEME.md, «Preparar Cloudflare»)');
	const mala = await fetch(direccion + '/entrar', {method: 'POST', redirect: 'manual', body: new URLSearchParams({clave: 'esta-no-es-la-clave'}), signal: AbortSignal.timeout(15000)});
	if (mala.status !== 401 || mala.headers.get('set-cookie')) throw new Error('el sitio acepta una contraseña equivocada (HTTP ' + mala.status + '). No se ha subido nada');
}

async function principal() {
	const args = process.argv.slice(2);
	if (args[0] === '--comprobar') {
		if (!/^https?:\/\//.test(args[1] || '')) throw new Error('uso: npm run comprobar -- https://<proyecto>.pages.dev');
		return comprobar(args.slice(1));
	}
	// «npm run publicar --seco» (sin los dos guiones) no pasa --seco al programa sino a npm: se respeta igual, para no subir por error
	if (args[0] === '--puerta') {
		const c = leerConfig();
		const texto = await ejecutar([wranglerLocal(), 'pages', 'deploy', 'puerta', '--project-name', c.proyecto, '--branch', c.rama, '--commit-dirty=true', '--commit-message', 'Puerta sin juego'], {WRANGLER_SEND_METRICS: 'false'});
		return comprobar(direcciones(texto, c.direccion), 6);
	}
	const seco = args.includes('--seco') || !!process.env.npm_config_seco || !!process.env.npm_config_dry_run;
	const raros = args.filter(a => a !== '--seco');
	if (raros.length) throw new Error('opción desconocida: ' + raros.join(' ') + ' (solo existe --seco)');
	const config = leerConfig(), version = comprobarRegistro(), wrangler = wranglerLocal(), env = {WRANGLER_SEND_METRICS: 'false'};
	await ejecutar([path.join(__dirname, 'prueba_acceso.js')]);
	construir();
	await ejecutar([path.join(__dirname, 'probar.js')]);
	const subir = [wrangler, 'pages', 'deploy', 'dist', '--project-name', config.proyecto, '--branch', config.rama,
		'--commit-dirty=true', '--commit-message', 'TRIKA ver ' + version];
	if (seco) {
		await ejecutar([wrangler, '--version'], env);
		console.log('EN SECO: no se ha subido nada. Se habría ejecutado: wrangler ' + subir.slice(1).map(a => /\s/.test(a) ? '"' + a + '"' : a).join(' '));
		return 0;
	}
	await exigirCerrado(config.direccion);
	const salida = await ejecutar(subir, env);
	console.log('\nSubida TRIKA ver ' + version + '. Comprobando que el sitio está cerrado...');
	return comprobar(direcciones(salida, config.direccion), 3);
}

if (require.main === module)
	principal().then(c => { process.exitCode = c; }, e => { console.error('PUBLICACIÓN DETENIDA: ' + e.message); process.exitCode = 1; });
module.exports = {exigirCerrado, comprobar, mirar, direcciones};
