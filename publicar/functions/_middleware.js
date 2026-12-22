// Puerta del sitio privado (Cloudflare Pages Functions): nada se sirve sin la contraseña de los testers.
// La contraseña es el secreto CLAVE_TESTERS del proyecto de Cloudflare; nunca se escribe aquí.
// Sin secreto, o si es corto, el sitio queda CERRADO para todos. Cambiarla echa a todo el mundo.
const COOKIE = '__Host-trika', DIAS = 30, MINIMO = 12;
const texto = new TextEncoder();

async function firmar(clave, mensaje) {
	const k = await crypto.subtle.importKey('raw', texto.encode(clave), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
	const b = new Uint8Array(await crypto.subtle.sign('HMAC', k, texto.encode(mensaje)));
	return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

/** Compara dos firmas de igual longitud sin delatar en qué carácter difieren. */
function iguales(a, b) {
	if (a.length !== b.length) return false;
	let d = 0;
	for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return d === 0;
}

async function tieneSesion(request, clave) {
	const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=(\\d{10,13})\\.([0-9a-f]{64})(?:;|$)').exec(request.headers.get('Cookie') || '');
	return !!m && Number(m[1]) > Date.now() && iguales(m[2], await firmar(clave, 'sesion:' + m[1]));
}

function cerrar(cabeceras) {
	cabeceras.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
	cabeceras.set('Referrer-Policy', 'no-referrer');
	cabeceras.set('X-Content-Type-Options', 'nosniff');
	return cabeceras;
}

function responder(estado, cuerpo, tipo, acceso) {
	return new Response(cuerpo, {status: estado, headers: cerrar(new Headers({
		'Content-Type': tipo + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Trika-Acceso': acceso, 'X-Frame-Options': 'DENY',
		'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
	}))});
}

const pagina = aviso => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>TRIKA · acceso</title><style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0d0f14;color:#d9d3c4;font:18px/1.4 Georgia,"Times New Roman",serif}
form{width:100%;max-width:340px;text-align:center}
h1{margin:0;font-size:46px;letter-spacing:8px;text-indent:8px;color:#d8b25a}
p{margin:6px 0 26px}label{display:block;text-align:left;margin-bottom:6px}
input,button{width:100%;padding:13px;font:inherit;border-radius:4px}
input{background:#171a22;color:#f3eee0;border:1px solid #6b6048}
button{margin-top:14px;background:#d8b25a;color:#14110a;border:0;cursor:pointer}
input:focus,button:focus{outline:2px solid #f3eee0;outline-offset:2px}
.aviso{margin:14px 0 0;color:#ff9b8a}
</style></head><body><form method="post" action="/entrar">
<h1>TRIKA</h1><p>Una carta puede cambiarlo todo.</p>
<label for="clave">Contraseña</label>
<input id="clave" name="clave" type="password" autocomplete="current-password" maxlength="200" required autofocus>
<button type="submit">Entrar</button>${aviso ? '<p class="aviso" role="alert">' + aviso + '</p>' : ''}
</form></body></html>`;

export async function onRequest({request, env, next}) {
	const clave = env.CLAVE_TESTERS || '', url = new URL(request.url);
	if (clave.length < MINIMO) return responder(503, 'Sitio cerrado: falta configurar la contraseña.', 'text/plain', 'sin-clave');

	if (url.pathname === '/entrar' && request.method === 'POST') {
		let intento = '';
		if (Number(request.headers.get('Content-Length') || 0) <= 2000)
			try { intento = String((await request.formData()).get('clave') || ''); } catch (e) { intento = ''; }
		if (!iguales(await firmar(clave, 'clave:' + intento), await firmar(clave, 'clave:' + clave))) {
			await new Promise(s => setTimeout(s, 1000));   // frena los intentos en serie
			return responder(401, pagina('Contraseña incorrecta.'), 'text/html', 'clave');
		}
		const caduca = Date.now() + DIAS * 86400000;
		return new Response(null, {status: 303, headers: cerrar(new Headers({
			'Location': '/', 'Cache-Control': 'no-store',
			'Set-Cookie': `${COOKIE}=${caduca}.${await firmar(clave, 'sesion:' + caduca)}; Path=/; Max-Age=${DIAS * 86400}; HttpOnly; Secure; SameSite=Lax`
		}))});
	}

	if (!(await tieneSesion(request, clave)))
		return /text\/html/.test(request.headers.get('Accept') || '') ? responder(401, pagina(''), 'text/html', 'clave') : responder(401, 'Acceso con contraseña.', 'text/plain', 'clave');
	if (url.pathname === '/entrar') return Response.redirect(url.origin + '/', 303);

	// con sesión: el archivo tal cual; el código se revalida siempre y las imágenes y sonidos se guardan un día en ese navegador
	const r = await next(), salida = new Response(r.body, r);
	cerrar(salida.headers).set('Cache-Control', (r.ok || r.status === 304) && /^\/(img|sounds)\//.test(url.pathname) ? 'private, max-age=86400' : 'private, no-cache');
	return salida;
}
