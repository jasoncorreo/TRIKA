// Prueba del transporte PeerJS (js/red/transporte_peerjs.js) con un Peer FALSO (sin red ni la biblioteca real):
// anfitrión e invitado se enlazan, intercambian objetos, el cierre avisa a los dos, y los errores de PeerJS se traducen.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const salas = {};   // id de PeerJS -> peer anfitrión
function Emisor() { this.h = {}; }
Emisor.prototype.on = function(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); };
Emisor.prototype.emit = function(ev, a) { (this.h[ev] || []).slice().forEach(function(fn) { fn(a); }); };

function Conn(peerId) { Emisor.call(this); this.peer = peerId; this.open = false; this.otra = null; }
Conn.prototype = Object.create(Emisor.prototype);
Conn.prototype.send = function(obj) { const o = this.otra; setImmediate(function() { o.emit('data', JSON.parse(JSON.stringify(obj))); }); };
Conn.prototype.close = function() {
	if (!this.open) return;
	this.open = false; const o = this.otra; o.open = false;
	const self = this; setImmediate(function() { self.emit('close'); o.emit('close'); });
};

function Peer(id) {
	Emisor.call(this);
	this.id = id || ('al-azar-' + Math.random());
	this.destroyed = false;
	const self = this;
	setImmediate(function() {
		if (id && salas[id] && !salas[id].destroyed) { self.emit('error', {type: 'unavailable-id'}); return; }
		if (id) salas[id] = self;
		self.emit('open', self.id);
	});
}
Peer.prototype = Object.create(Emisor.prototype);
Peer.prototype.connect = function(destino) {
	const a = new Conn(destino), self = this;
	setImmediate(function() {
		const host = salas[destino];
		if (!host || host.destroyed) { self.emit('error', {type: 'peer-unavailable'}); return; }
		const b = new Conn(self.id);
		a.otra = b; b.otra = a;
		host.emit('connection', b);
		setImmediate(function() { a.open = b.open = true; b.emit('open'); a.emit('open'); });
	});
	return a;
};
Peer.prototype.destroy = function() { this.destroyed = true; if (salas[this.id] === this) delete salas[this.id]; };
Peer.prototype.reconnect = function() {};

const sb = {Game: {Red: {}}, window: {Peer: Peer}, document: {}, navigator: {onLine: true}, setTimeout: setTimeout, clearTimeout: clearTimeout, console: console};
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'red', 'transporte_peerjs.js'), 'utf8'), sb, {filename: 'transporte_peerjs.js'});

let ok = 0, fallos = 0;
function prueba(nombre, fn) {
	return fn().then(function() { ok++; }, function(e) { fallos++; console.log('FALLA: ' + nombre + '\n   ' + (e && e.message || e)); });
}
function esperar(cond, ms) {
	return new Promise(function(res, rej) {
		const t0 = Date.now();
		(function mirar() { if (cond()) res(); else if (Date.now() - t0 > (ms || 2000)) rej(new Error('tiempo agotado')); else setTimeout(mirar, 5); })();
	});
}
function nuevo() { return sb.Game.Red.crearTransporte(); }

(async function() {
	await prueba('crearTransporte asignado y enLinea', async function() {
		if (typeof sb.Game.Red.crearTransporte !== 'function') throw new Error('sin crearTransporte');
		if (!nuevo().enLinea()) throw new Error('enLinea debería ser true');
	});
	await prueba('anfitrión e invitado se enlazan e intercambian objetos', async function() {
		const h = nuevo(), g = nuevo(), rh = [], rg = [];
		let abiertos = 0, cbUnirse = null;
		h.alAbrir = g.alAbrir = function() { abiertos++; };
		h.alRecibir = function(m) { rh.push(m); }; g.alRecibir = function(m) { rg.push(m); };
		let codigo = null;
		h.crearSala('ABCDE', function(err, c) { if (err) throw new Error(err); codigo = c; });
		await esperar(function() { return codigo === 'ABCDE'; });
		g.unirse('ABCDE', function(err) { cbUnirse = err === null ? 'ok' : err; });
		await esperar(function() { return abiertos === 2 && cbUnirse === 'ok'; });
		if (!g.enviar({tipo: 'hola', v: 1})) throw new Error('enviar devolvió false');
		h.enviar({tipo: 'config', n: 2});
		await esperar(function() { return rh.length === 1 && rg.length === 1; });
		if (rh[0].tipo !== 'hola' || rg[0].n !== 2) throw new Error('mensajes distintos');
		let cerr = 0; h.alCerrar = g.alCerrar = function() { cerr++; };
		g.cerrar();
		await esperar(function() { return cerr >= 1; });
		if (h.enviar({tipo: 'x'})) throw new Error('enviar tras cerrar debería ser false');
		h.cerrar();
	});
	await prueba('sala inexistente y sala ocupada', async function() {
		let e1 = null, e2 = null;
		nuevo().unirse('ZZZZZ', function(err) { e1 = err; });
		await esperar(function() { return e1 !== null; });
		if (e1 !== 'sala inexistente') throw new Error('unirse: ' + e1);
		const a = nuevo(); let listo = false;
		a.crearSala('QQQQQ', function(err) { listo = !err; });
		await esperar(function() { return listo; });
		nuevo().crearSala('QQQQQ', function(err) { e2 = err; });
		await esperar(function() { return e2 !== null; });
		if (e2 !== 'sala ocupada') throw new Error('crearSala: ' + e2);
		a.cerrar();
	});
	await prueba('una conexión nueva sustituye a la anterior (reconexión del invitado)', async function() {
		const h = nuevo(); let listo = false, recibidos = [];
		h.alRecibir = function(m) { recibidos.push(m.de); };
		h.crearSala('RRRRR', function(err) { listo = !err; });
		await esperar(function() { return listo; });
		const g1 = nuevo(), g2 = nuevo(); let a1 = false, a2 = false;
		g1.unirse('RRRRR', function(err) { a1 = !err; });
		await esperar(function() { return a1; });
		g2.unirse('RRRRR', function(err) { a2 = !err; });
		await esperar(function() { return a2; });
		g1.enviar({de: 1}); g2.enviar({de: 2});
		await esperar(function() { return recibidos.indexOf(2) >= 0; });
		if (recibidos.indexOf(1) >= 0) throw new Error('llegó un mensaje de la conexión vieja');
		h.cerrar(); g1.cerrar(); g2.cerrar();
	});
	await prueba('sala llena: el tercero espera aparte, recibe el rechazo y la conexión actual sigue; el mismo jugador puede volver', async function() {
		const h = nuevo(); let listo = false, cerr = 0, recibidos = [];
		h.alRecibir = function(m) { recibidos.push(m); }; h.alCerrar = function() { cerr++; };
		h.alCandidato = function(m, c) { if (m.clave === 'A') c.aceptar(); else c.rechazar({tipo: 'rechazo', motivo: 'llena'}); };
		h.crearSala('SSSSS', function(err) { listo = !err; });
		await esperar(function() { return listo; });
		const entra = async function(clave) { const t = nuevo(); t.msgs = []; t.alRecibir = function(m) { t.msgs.push(m); }; let ok1 = false; t.unirse('SSSSS', function(err) { ok1 = !err; }); await esperar(function() { return ok1; }); t.enviar({tipo: 'hola', clave: clave}); return t; };
		const a = await entra('A'); await esperar(function() { return recibidos.length === 1; });
		const c = await entra('C'); await esperar(function() { return c.msgs.length === 1; });
		if (c.msgs[0].motivo !== 'llena') throw new Error('sin motivo');
		c.enviar({tipo: 'propuesta'}); h.enviar({tipo: 'x'}); a.enviar({tipo: 'y'});
		await esperar(function() { return a.msgs.length === 1 && recibidos.length === 2; });
		if (cerr || c.msgs.length !== 1 || recibidos[1].tipo !== 'y') throw new Error('el tercero afectó a la conexión actual');
		const a2 = await entra('A'); await esperar(function() { return recibidos.length === 3; });
		h.enviar({tipo: 'z'}); await esperar(function() { return a2.msgs.length === 1; });
		if (cerr) throw new Error('sustituir la conexión no debe verse como una desconexión');
		h.cerrar(); a.cerrar(); a2.cerrar(); c.cerrar();
	});
	console.log('transporte PeerJS: ' + ok + ' pruebas correctas, ' + fallos + ' fallidas');
	process.exit(fallos ? 1 : 0);
})();
